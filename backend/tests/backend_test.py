"""Backend test suite for Study Copilot AI.

Covers: auth, profile, subjects, study sessions, assignments,
attendance, dashboard, AI plan + chat, google session rejection.
"""

import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://copilot-learn.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# Use a fresh test user each run
TEST_EMAIL = f"qa-{int(time.time())}-{uuid.uuid4().hex[:6]}@studycopilot.app"
TEST_PASSWORD = "Test@1234"
TEST_NAME = "QA Tester"


@pytest.fixture(scope="session")
def state():
    return {}


# ---------- AUTH ----------
def test_health(state):
    r = requests.get(f"{API}/", timeout=15)
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


def test_register(state):
    r = requests.post(f"{API}/auth/register", json={
        "email": TEST_EMAIL, "password": TEST_PASSWORD, "display_name": TEST_NAME
    }, timeout=20)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "token" in data and data["user"]["email"] == TEST_EMAIL
    assert data["user"]["onboarded"] is False
    state["token"] = data["token"]
    state["user_id"] = data["user"]["user_id"]


def test_register_duplicate(state):
    r = requests.post(f"{API}/auth/register", json={
        "email": TEST_EMAIL, "password": TEST_PASSWORD, "display_name": TEST_NAME
    }, timeout=15)
    assert r.status_code == 400


def test_login_wrong(state):
    r = requests.post(f"{API}/auth/login", json={
        "email": TEST_EMAIL, "password": "wrong-pass"
    }, timeout=15)
    assert r.status_code == 401


def test_login_correct(state):
    r = requests.post(f"{API}/auth/login", json={
        "email": TEST_EMAIL, "password": TEST_PASSWORD
    }, timeout=15)
    assert r.status_code == 200
    state["token"] = r.json()["token"]


def auth_headers(state):
    return {"Authorization": f"Bearer {state['token']}"}


def test_me(state):
    r = requests.get(f"{API}/auth/me", headers=auth_headers(state), timeout=15)
    assert r.status_code == 200
    assert r.json()["user"]["email"] == TEST_EMAIL


def test_me_bad_token(state):
    r = requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer bad.token.x"}, timeout=15)
    assert r.status_code == 401


def test_google_session_invalid(state):
    r = requests.post(f"{API}/auth/google/session", json={"session_token": "invalid-token-xxx"}, timeout=20)
    assert r.status_code == 401


# ---------- PROFILE ----------
def test_update_profile(state):
    r = requests.put(f"{API}/profile", headers=auth_headers(state), json={
        "college": "KL University", "branch": "CSE", "semester": "5",
        "goals": ["GATE", "Internship"], "onboarded": True,
    }, timeout=15)
    assert r.status_code == 200
    u = r.json()["user"]
    assert u["college"] == "KL University"
    assert u["onboarded"] is True
    # verify persisted
    r2 = requests.get(f"{API}/profile", headers=auth_headers(state), timeout=15)
    assert r2.json()["user"]["branch"] == "CSE"


# ---------- SUBJECTS ----------
def test_subjects_crud(state):
    r = requests.post(f"{API}/subjects", headers=auth_headers(state),
                      json={"name": "TEST_DSA", "code": "CS301", "target_attendance": 80}, timeout=15)
    assert r.status_code == 200
    sid = r.json()["item"]["subject_id"]
    state["subject_id"] = sid

    r = requests.get(f"{API}/subjects", headers=auth_headers(state), timeout=15)
    names = [s["name"] for s in r.json()["items"]]
    assert "TEST_DSA" in names

    # second subject for variety
    r2 = requests.post(f"{API}/subjects", headers=auth_headers(state),
                       json={"name": "TEST_OS"}, timeout=15)
    state["subject_id_2"] = r2.json()["item"]["subject_id"]


# ---------- STUDY SESSIONS ----------
def test_study_sessions(state):
    r = requests.post(f"{API}/study-sessions", headers=auth_headers(state), json={
        "subject_id": state["subject_id"], "subject_name": "TEST_DSA",
        "duration_minutes": 25, "focus_score": 8,
    }, timeout=15)
    assert r.status_code == 200
    state["session_id"] = r.json()["item"]["session_id"]

    r = requests.get(f"{API}/study-sessions", headers=auth_headers(state), timeout=15)
    assert any(s["session_id"] == state["session_id"] for s in r.json()["items"])

    r = requests.get(f"{API}/study-sessions/analytics", headers=auth_headers(state), timeout=15)
    a = r.json()
    assert len(a["days"]) == 7
    assert a["total_minutes"] >= 25


# ---------- ASSIGNMENTS ----------
def test_assignments_crud(state):
    r = requests.post(f"{API}/assignments", headers=auth_headers(state), json={
        "title": "TEST_Assignment", "subject_id": state["subject_id"],
        "subject_name": "TEST_DSA", "due_date": "2026-02-01",
        "priority": "high", "status": "pending",
    }, timeout=15)
    assert r.status_code == 200
    aid = r.json()["item"]["assignment_id"]
    state["assignment_id"] = aid

    # toggle
    r = requests.post(f"{API}/assignments/{aid}/toggle", headers=auth_headers(state), timeout=15)
    assert r.json()["item"]["status"] == "done"
    # toggle back
    r = requests.post(f"{API}/assignments/{aid}/toggle", headers=auth_headers(state), timeout=15)
    assert r.json()["item"]["status"] == "pending"

    # update
    r = requests.put(f"{API}/assignments/{aid}", headers=auth_headers(state), json={
        "title": "TEST_Assignment_v2", "subject_id": state["subject_id"],
        "subject_name": "TEST_DSA", "due_date": "2026-02-05",
        "priority": "medium", "status": "pending",
    }, timeout=15)
    assert r.json()["item"]["title"] == "TEST_Assignment_v2"


# ---------- ATTENDANCE ----------
def test_attendance(state):
    r = requests.post(f"{API}/attendance/mark", headers=auth_headers(state), json={
        "subject_id": state["subject_id"], "date": "2026-01-15", "status": "present",
    }, timeout=15)
    assert r.status_code == 200

    r = requests.post(f"{API}/attendance/mark", headers=auth_headers(state), json={
        "subject_id": state["subject_id"], "date": "2026-01-16", "status": "absent",
    }, timeout=15)
    assert r.status_code == 200

    r = requests.get(f"{API}/attendance/summary", headers=auth_headers(state), timeout=15)
    items = r.json()["items"]
    target = next((x for x in items if x["subject_id"] == state["subject_id"]), None)
    assert target and target["total"] == 2 and target["percentage"] == 50.0


# ---------- DASHBOARD ----------
def test_dashboard_summary(state):
    r = requests.get(f"{API}/dashboard/summary", headers=auth_headers(state), timeout=15)
    assert r.status_code == 200
    d = r.json()
    for key in ["study_score", "focus_score", "life_score", "attendance_pct",
                "assignments_pending", "upcoming_assignments", "study_minutes_week"]:
        assert key in d
    assert d["study_minutes_week"] >= 25


# ---------- AI Plan ----------
def test_ai_generate_plan(state):
    r = requests.post(f"{API}/ai/generate-plan", headers=auth_headers(state),
                      json={"date": "2026-01-20"}, timeout=90)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["date"] == "2026-01-20"
    assert isinstance(body["plan"], str) and len(body["plan"].strip()) > 20

    # GET
    r = requests.get(f"{API}/ai/plan?date=2026-01-20", headers=auth_headers(state), timeout=15)
    assert r.status_code == 200 and r.json()["plan"]["plan"]


# ---------- AI Chat multi-turn ----------
def test_ai_chat_multiturn(state):
    sid = f"qa-{uuid.uuid4().hex[:6]}"
    state["chat_sid"] = sid

    r = requests.post(f"{API}/ai/chat", headers=auth_headers(state),
                      json={"message": "My favorite subject is Algorithms. Remember that.",
                            "session_id": sid}, timeout=90)
    assert r.status_code == 200, r.text
    assert r.json()["ai_message"]["content"]

    r2 = requests.post(f"{API}/ai/chat", headers=auth_headers(state),
                       json={"message": "What did I tell you my favorite subject was?",
                             "session_id": sid}, timeout=90)
    assert r2.status_code == 200, r2.text
    reply = r2.json()["ai_message"]["content"].lower()
    # Should reference Algorithms — confirms multi-turn context
    assert "algorithm" in reply, f"AI lost context: {reply[:200]}"

    # history
    r3 = requests.get(f"{API}/ai/chat/history?session_id={sid}", headers=auth_headers(state), timeout=15)
    msgs = r3.json()["messages"]
    assert len(msgs) == 4  # 2 user + 2 assistant

    # clear
    r4 = requests.delete(f"{API}/ai/chat/history?session_id={sid}", headers=auth_headers(state), timeout=15)
    assert r4.status_code == 200
    r5 = requests.get(f"{API}/ai/chat/history?session_id={sid}", headers=auth_headers(state), timeout=15)
    assert r5.json()["messages"] == []


# ---------- Logout ----------
def test_logout(state):
    r = requests.post(f"{API}/auth/logout", headers=auth_headers(state), timeout=15)
    assert r.status_code == 200
    # JWT still valid by design — confirm
    r2 = requests.get(f"{API}/auth/me", headers=auth_headers(state), timeout=15)
    assert r2.status_code == 200


# ---------- Cleanup ----------
def test_cleanup_delete(state):
    # delete assignment
    aid = state.get("assignment_id")
    if aid:
        r = requests.delete(f"{API}/assignments/{aid}", headers=auth_headers(state), timeout=15)
        assert r.status_code == 200
    # delete subjects
    for k in ("subject_id", "subject_id_2"):
        sid = state.get(k)
        if sid:
            requests.delete(f"{API}/subjects/{sid}", headers=auth_headers(state), timeout=15)

"""Iteration 2 backend tests — Placement Hub, Notes+Flashcards, Habits,
Sleep, Focus, Memory injection, Gamification."""

import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://copilot-learn.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

TEST_EMAIL = f"qa2-{int(time.time())}-{uuid.uuid4().hex[:6]}@studycopilot.app"
TEST_PASSWORD = "Test@1234"
TEST_NAME = "QA Iter2"


@pytest.fixture(scope="module")
def state():
    return {}


def _auth(state):
    return {"Authorization": f"Bearer {state['token']}"}


# ---------- BOOT ----------
def test_00_register_and_onboard(state):
    r = requests.post(f"{API}/auth/register", json={
        "email": TEST_EMAIL, "password": TEST_PASSWORD, "display_name": TEST_NAME,
    }, timeout=20)
    assert r.status_code == 200, r.text
    state["token"] = r.json()["token"]
    state["user_id"] = r.json()["user"]["user_id"]

    r2 = requests.put(f"{API}/profile", headers=_auth(state), json={
        "college": "KL Univ", "branch": "CSE", "semester": "5",
        "goals": ["Placement"], "onboarded": True,
    }, timeout=15)
    assert r2.status_code == 200


# ---------- GAMIFICATION ----------
def test_10_gamification_initial(state):
    r = requests.get(f"{API}/gamification/summary", headers=_auth(state), timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    for k in ("xp", "level", "next_level_xp", "level_progress", "streak", "active_today"):
        assert k in data, f"missing key {k}"
    assert data["level"] >= 1
    assert data["active_today"] is False
    state["xp_before"] = data["xp"]


def test_11_gamification_after_study_session(state):
    r = requests.post(f"{API}/study-sessions", headers=_auth(state), json={
        "subject_name": "TEST_DSA_iter2", "duration_minutes": 25, "focus_score": 8,
    }, timeout=15)
    assert r.status_code == 200

    r2 = requests.get(f"{API}/gamification/summary", headers=_auth(state), timeout=15)
    assert r2.status_code == 200
    data = r2.json()
    assert data["xp"] > state["xp_before"], f"XP did not increase: {state['xp_before']} -> {data['xp']}"
    assert data["active_today"] is True


# ---------- RESUME ----------
def test_20_resume_empty_then_save(state):
    r = requests.get(f"{API}/resume", headers=_auth(state), timeout=15)
    assert r.status_code == 200
    # Empty doc — accept {} or {resume: {}} shapes
    body = r.json()
    assert isinstance(body, dict)

    payload = {
        "headline": "CS junior, GATE 2026 aspirant",
        "summary": "Building Study Copilot",
        "skills": ["Python", "FastAPI", "React Native"],
        "links": {"github": "https://github.com/qa"},
    }
    r2 = requests.put(f"{API}/resume", headers=_auth(state), json=payload, timeout=15)
    assert r2.status_code == 200, r2.text

    r3 = requests.get(f"{API}/resume", headers=_auth(state), timeout=15)
    assert r3.status_code == 200
    got = r3.json()
    # Resume body may be wrapped or flat — handle both
    flat = got.get("resume", got)
    assert flat.get("headline") == payload["headline"]
    assert "Python" in flat.get("skills", [])


# ---------- CODING LOGS ----------
def test_30_coding_logs_crud_and_stats(state):
    r = requests.post(f"{API}/coding-logs", headers=_auth(state), json={
        "title": "TEST_TwoSum", "platform": "leetcode", "difficulty": "medium",
        "url": "https://leetcode.com/problems/two-sum",
    }, timeout=15)
    assert r.status_code == 200, r.text
    log_id = r.json().get("item", {}).get("log_id") or r.json().get("item", {}).get("id")
    assert log_id, r.text
    state["log_id"] = log_id

    r2 = requests.get(f"{API}/coding-logs", headers=_auth(state), timeout=15)
    assert r2.status_code == 200
    items = r2.json().get("items", [])
    assert any(i.get("title") == "TEST_TwoSum" for i in items)

    r3 = requests.get(f"{API}/coding-logs/stats", headers=_auth(state), timeout=15)
    assert r3.status_code == 200, r3.text
    stats = r3.json()
    assert stats  # truthy

    r4 = requests.delete(f"{API}/coding-logs/{log_id}", headers=_auth(state), timeout=15)
    assert r4.status_code == 200

    r5 = requests.get(f"{API}/coding-logs", headers=_auth(state), timeout=15)
    items = r5.json().get("items", [])
    assert not any(i.get("log_id") == log_id or i.get("id") == log_id for i in items)


# ---------- MOCK INTERVIEW ----------
def test_40_mock_interview_multi_turn(state):
    sid = f"mock-{uuid.uuid4().hex[:6]}"
    state["mock_sid"] = sid
    r = requests.post(f"{API}/ai/mock-interview", headers=_auth(state), json={
        "topic": "DSA", "message": "Hi, I want to practice arrays.", "session_id": sid,
    }, timeout=90)
    if r.status_code == 502:
        # transient Emergent gateway, retry once
        time.sleep(3)
        r = requests.post(f"{API}/ai/mock-interview", headers=_auth(state), json={
            "topic": "DSA", "message": "Hi, I want to practice arrays.", "session_id": sid,
        }, timeout=90)
    assert r.status_code == 200, r.text
    body = r.json()
    reply = (body.get("ai_message") or {}).get("content") or body.get("reply") or ""
    assert reply.strip(), f"empty AI reply: {body}"

    # second turn — should retain context
    r2 = requests.post(f"{API}/ai/mock-interview", headers=_auth(state), json={
        "topic": "DSA", "message": "Give me a hint on the previous problem.", "session_id": sid,
    }, timeout=90)
    assert r2.status_code == 200, r2.text
    reply2 = (r2.json().get("ai_message") or {}).get("content") or r2.json().get("reply") or ""
    assert reply2.strip()


# ---------- NOTES ----------
def test_50_notes_crud(state):
    r = requests.post(f"{API}/notes", headers=_auth(state), json={
        "title": "TEST_OS_Notes", "content": "Process vs Thread differences. Context switching cost.",
    }, timeout=15)
    assert r.status_code == 200, r.text
    note_id = r.json().get("item", {}).get("note_id") or r.json().get("item", {}).get("id")
    assert note_id
    state["note_id"] = note_id

    r2 = requests.get(f"{API}/notes", headers=_auth(state), timeout=15)
    assert any((n.get("note_id") == note_id or n.get("id") == note_id) for n in r2.json().get("items", []))

    r3 = requests.get(f"{API}/notes/{note_id}", headers=_auth(state), timeout=15)
    assert r3.status_code == 200
    body = r3.json()
    n = body.get("item", body.get("note", body))
    assert n.get("title") == "TEST_OS_Notes"

    r4 = requests.put(f"{API}/notes/{note_id}", headers=_auth(state),
                      json={"title": "TEST_OS_Notes_v2", "content": "updated"}, timeout=15)
    assert r4.status_code == 200

    r5 = requests.get(f"{API}/notes/{note_id}", headers=_auth(state), timeout=15)
    n2 = r5.json().get("item", r5.json().get("note", r5.json()))
    assert n2.get("title") == "TEST_OS_Notes_v2"


# ---------- FLASHCARDS ----------
def test_60_flashcards_manual_create(state):
    r = requests.post(f"{API}/flashcards", headers=_auth(state), json={
        "note_id": state["note_id"], "front": "What is a thread?",
        "back": "A lightweight unit of execution within a process.",
    }, timeout=15)
    assert r.status_code == 200, r.text
    item = r.json().get("item", {})
    card_id = item.get("card_id") or item.get("id")
    assert card_id
    state["card_id"] = card_id


def test_61_flashcards_generate_from_note(state):
    r = requests.post(f"{API}/flashcards/generate", headers=_auth(state),
                      json={"note_id": state["note_id"]}, timeout=90)
    if r.status_code == 502:
        time.sleep(3)
        r = requests.post(f"{API}/flashcards/generate", headers=_auth(state),
                         json={"note_id": state["note_id"]}, timeout=90)
    assert r.status_code == 200, r.text
    items = r.json().get("items") or r.json().get("cards") or []
    assert len(items) >= 1, f"no cards generated: {r.text[:300]}"


def test_62_flashcards_list_by_note(state):
    r = requests.get(f"{API}/flashcards", headers=_auth(state),
                     params={"note_id": state["note_id"]}, timeout=15)
    assert r.status_code == 200
    items = r.json().get("items", [])
    assert len(items) >= 1


def test_63_flashcards_review_sm2(state):
    # snapshot the card before review
    cid = state["card_id"]
    r = requests.post(f"{API}/flashcards/{cid}/review", headers=_auth(state),
                      json={"rating": 3}, timeout=15)
    assert r.status_code == 200, r.text
    body = r.json()
    item = body.get("item", body)
    # SM-2-lite: interval should be >= 1 day, next_review set
    assert item.get("interval", 0) >= 1, f"interval not bumped: {item}"
    assert item.get("next_review"), f"next_review missing: {item}"


def test_64_flashcards_due_only(state):
    r = requests.get(f"{API}/flashcards", headers=_auth(state),
                     params={"due_only": "true"}, timeout=15)
    assert r.status_code == 200
    # Just ensure key exists; list may be empty since we just reviewed
    assert "items" in r.json()


# ---------- HABITS ----------
def test_70_habits_crud_and_checkin(state):
    r = requests.post(f"{API}/habits", headers=_auth(state),
                      json={"name": "TEST_DrinkWater", "emoji": "💧"}, timeout=15)
    assert r.status_code == 200, r.text
    item = r.json().get("item", {})
    hid = item.get("habit_id") or item.get("id")
    assert hid
    state["habit_id"] = hid

    r2 = requests.get(f"{API}/habits", headers=_auth(state), timeout=15)
    items = r2.json().get("items", [])
    me = next((h for h in items if (h.get("habit_id") == hid or h.get("id") == hid)), None)
    assert me, "habit not in list"
    assert "done_today" in me and "streak" in me

    # check-in
    r3 = requests.post(f"{API}/habits/checkin", headers=_auth(state),
                       json={"habit_id": hid}, timeout=15)
    assert r3.status_code == 200, r3.text

    r4 = requests.get(f"{API}/habits", headers=_auth(state), timeout=15)
    me2 = next((h for h in r4.json().get("items", [])
                if (h.get("habit_id") == hid or h.get("id") == hid)), None)
    assert me2["done_today"] is True
    assert me2["streak"] >= 1

    # toggle off
    r5 = requests.post(f"{API}/habits/checkin", headers=_auth(state),
                       json={"habit_id": hid}, timeout=15)
    assert r5.status_code == 200
    r6 = requests.get(f"{API}/habits", headers=_auth(state), timeout=15)
    me3 = next((h for h in r6.json().get("items", [])
                if (h.get("habit_id") == hid or h.get("id") == hid)), None)
    assert me3["done_today"] is False

    # delete
    r7 = requests.delete(f"{API}/habits/{hid}", headers=_auth(state), timeout=15)
    assert r7.status_code == 200


# ---------- SLEEP ----------
def test_80_sleep_upsert_and_summary(state):
    from datetime import date
    today = date.today().isoformat()
    r = requests.post(f"{API}/sleep", headers=_auth(state),
                      json={"date": today, "hours": 7.0, "quality": 8}, timeout=15)
    assert r.status_code == 200, r.text

    # upsert (same date) — should not duplicate
    r2 = requests.post(f"{API}/sleep", headers=_auth(state),
                       json={"date": today, "hours": 7.5, "quality": 7}, timeout=15)
    assert r2.status_code == 200

    r3 = requests.get(f"{API}/sleep", headers=_auth(state), timeout=15)
    items = r3.json().get("items", [])
    same = [i for i in items if i.get("date") == today]
    assert len(same) == 1, f"expected upsert, got {len(same)} rows for {today}"
    assert same[0].get("hours") == 7.5

    r4 = requests.get(f"{API}/sleep/summary", headers=_auth(state), timeout=15)
    assert r4.status_code == 200
    s = r4.json()
    # 7-day arrays + averages
    assert "days" in s or "dates" in s or "labels" in s
    has_avg = any(k in s for k in ("avg_hours", "average_hours", "averages"))
    assert has_avg, f"no averages in sleep summary: {list(s.keys())}"


# ---------- FOCUS SESSIONS ----------
def test_90_focus_sessions(state):
    r = requests.post(f"{API}/focus-sessions", headers=_auth(state),
                      json={"duration_minutes": 25, "mode": "pomodoro", "ambient": "rain"},
                      timeout=15)
    assert r.status_code == 200, r.text
    r2 = requests.get(f"{API}/focus-sessions", headers=_auth(state), timeout=15)
    assert r2.status_code == 200
    items = r2.json().get("items", [])
    assert any(i.get("duration_minutes") == 25 for i in items)


# ---------- MEMORY ----------
def test_a0_memory_crud(state):
    r = requests.get(f"{API}/memory", headers=_auth(state), timeout=15)
    assert r.status_code == 200
    body = r.json()
    assert "items" in body and "memory_enabled" in body

    r2 = requests.post(f"{API}/memory", headers=_auth(state),
                       json={"content": "I prefer evening study"}, timeout=15)
    assert r2.status_code == 200, r2.text
    item = r2.json().get("item", {})
    mid = item.get("memory_id") or item.get("id")
    assert mid
    state["memory_id"] = mid

    # add a 2nd
    r3 = requests.post(f"{API}/memory", headers=_auth(state),
                       json={"content": "Goal: GATE 2026 top 100"}, timeout=15)
    state["memory_id_2"] = (r3.json().get("item") or {}).get("memory_id") or (r3.json().get("item") or {}).get("id")

    r4 = requests.delete(f"{API}/memory/{mid}", headers=_auth(state), timeout=15)
    assert r4.status_code == 200

    # bulk clear
    r5 = requests.delete(f"{API}/memory", headers=_auth(state), timeout=15)
    assert r5.status_code == 200
    r6 = requests.get(f"{API}/memory", headers=_auth(state), timeout=15)
    assert r6.json()["items"] == []


def test_a1_memory_injection_into_chat(state):
    """With memory_enabled=true, /api/ai/chat reply should reference an
    explicitly-stored memory.

    NOTE: This was flagged as a bug in chat_send (line 723 of server.py) —
    _build_ai_context is called WITHOUT memory_items, so memories are NOT
    injected into the chat system_message. This test verifies the
    end-to-end expected behaviour."""
    # store memory
    r = requests.post(f"{API}/memory", headers=_auth(state),
                      json={"content": "I prefer evening study and dislike mornings."},
                      timeout=15)
    assert r.status_code == 200

    sid = f"meminj-{uuid.uuid4().hex[:6]}"
    r2 = requests.post(f"{API}/ai/chat", headers=_auth(state), json={
        "session_id": sid,
        "message": "When should I schedule my heaviest study block today?",
    }, timeout=90)
    if r2.status_code == 502:
        time.sleep(3)
        r2 = requests.post(f"{API}/ai/chat", headers=_auth(state), json={
            "session_id": sid,
            "message": "When should I schedule my heaviest study block today?",
        }, timeout=90)
    assert r2.status_code == 200, r2.text
    reply = r2.json()["ai_message"]["content"].lower()
    # The reply should reference evening / night preference
    assert any(k in reply for k in ("evening", "night", "later in the day", "afternoon")), (
        f"AI did not reference memory preference. Reply: {reply[:300]}"
    )


def test_a2_memory_disable_via_profile(state):
    r = requests.put(f"{API}/profile", headers=_auth(state),
                     json={"memory_enabled": False}, timeout=15)
    assert r.status_code == 200, r.text
    u = r.json().get("user", {})
    assert u.get("memory_enabled") is False

    r2 = requests.get(f"{API}/memory", headers=_auth(state), timeout=15)
    assert r2.json()["memory_enabled"] is False

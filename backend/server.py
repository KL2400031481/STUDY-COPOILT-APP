"""Study Copilot AI — backend.

FastAPI + MongoDB + Claude Sonnet 4.5 (via emergentintegrations).
Supports both email/password JWT auth and Emergent-managed Google Auth.
"""

import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import bcrypt
import httpx
import jwt
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, status
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))

EMERGENT_SESSION_DATA_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"
CLAUDE_MODEL = "claude-sonnet-4-5-20250929"

# ----------------------------------------------------------------------------
# DB & app setup
# ----------------------------------------------------------------------------
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Study Copilot AI")
api = APIRouter(prefix="/api")


# ----------------------------------------------------------------------------
# Models
# ----------------------------------------------------------------------------
class RegisterPayload(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    display_name: str = Field(min_length=1)


class LoginPayload(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionPayload(BaseModel):
    session_token: str  # the session_token returned by Emergent's session-data API


class ProfilePayload(BaseModel):
    display_name: Optional[str] = None
    photo: Optional[str] = None  # base64 data URL
    age: Optional[int] = None
    education: Optional[str] = None
    college: Optional[str] = None
    branch: Optional[str] = None
    semester: Optional[str] = None
    goals: Optional[List[str]] = None
    interests: Optional[List[str]] = None
    study_preferences: Optional[Dict[str, Any]] = None
    placement_goals: Optional[List[str]] = None
    health_goals: Optional[List[str]] = None
    onboarded: Optional[bool] = None
    memory_enabled: Optional[bool] = None


class SubjectPayload(BaseModel):
    name: str
    code: Optional[str] = None
    target_attendance: int = 75
    color: Optional[str] = None


class StudySessionPayload(BaseModel):
    subject_id: Optional[str] = None
    subject_name: Optional[str] = None
    duration_minutes: int
    notes: Optional[str] = None
    focus_score: Optional[int] = None  # 1-10
    started_at: Optional[str] = None  # ISO


class AssignmentPayload(BaseModel):
    title: str
    description: Optional[str] = None
    subject_id: Optional[str] = None
    subject_name: Optional[str] = None
    due_date: str  # ISO
    priority: str = "medium"  # low | medium | high
    status: str = "pending"  # pending | done


class AttendanceMarkPayload(BaseModel):
    subject_id: str
    date: str  # ISO date
    status: str  # present | absent


class ChatPayload(BaseModel):
    message: str
    session_id: Optional[str] = None  # group multi-turn


class PlanPayload(BaseModel):
    date: Optional[str] = None  # ISO date — defaults to tomorrow


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------
def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_jwt(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": int(utcnow().timestamp()),
        "exp": int((utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)).timestamp()),
        "type": "jwt",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_jwt(token: str) -> Optional[str]:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload.get("sub")
    except jwt.PyJWTError:
        return None


def public_user(user: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "user_id": user["user_id"],
        "email": user["email"],
        "display_name": user.get("display_name"),
        "photo": user.get("photo"),
        "age": user.get("age"),
        "education": user.get("education"),
        "college": user.get("college"),
        "branch": user.get("branch"),
        "semester": user.get("semester"),
        "goals": user.get("goals") or [],
        "interests": user.get("interests") or [],
        "study_preferences": user.get("study_preferences") or {},
        "placement_goals": user.get("placement_goals") or [],
        "health_goals": user.get("health_goals") or [],
        "onboarded": bool(user.get("onboarded")),
        "auth_providers": user.get("auth_providers") or [],
        "memory_enabled": user.get("memory_enabled", True),
        "created_at": user.get("created_at"),
    }


# ----------------------------------------------------------------------------
# Auth dependency
# ----------------------------------------------------------------------------
async def current_user(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()

    # JWT path (email/password)
    user_id = decode_jwt(token)
    if user_id:
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if user:
            return user

    # Emergent session token path (Google)
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if session:
        expires_at = session.get("expires_at")
        if isinstance(expires_at, datetime):
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at > utcnow():
                user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
                if user:
                    return user

    raise HTTPException(status_code=401, detail="Invalid or expired token")


# ----------------------------------------------------------------------------
# Startup
# ----------------------------------------------------------------------------
@app.on_event("startup")
async def on_startup() -> None:
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("user_id")
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.subjects.create_index([("user_id", 1), ("name", 1)])
    await db.study_sessions.create_index([("user_id", 1), ("started_at", -1)])
    await db.assignments.create_index([("user_id", 1), ("due_date", 1)])
    await db.attendance.create_index([("user_id", 1), ("subject_id", 1), ("date", 1)], unique=True)
    await db.chat_messages.create_index([("user_id", 1), ("session_id", 1), ("created_at", 1)])
    await db.notes.create_index([("user_id", 1), ("updated_at", -1)])
    await db.flashcards.create_index([("user_id", 1), ("next_review", 1)])
    await db.habits.create_index("user_id")
    await db.habit_checkins.create_index([("user_id", 1), ("habit_id", 1), ("date", 1)], unique=True)
    await db.sleep_logs.create_index([("user_id", 1), ("date", 1)], unique=True)
    await db.focus_sessions.create_index([("user_id", 1), ("started_at", -1)])
    await db.coding_logs.create_index([("user_id", 1), ("solved_at", -1)])
    await db.memory_items.create_index([("user_id", 1), ("created_at", -1)])
    await db.xp_events.create_index([("user_id", 1), ("created_at", -1)])
    await db.resumes.create_index("user_id", unique=True)


@app.on_event("shutdown")
async def on_shutdown() -> None:
    client.close()


# ----------------------------------------------------------------------------
# Health
# ----------------------------------------------------------------------------
@api.get("/")
async def root():
    return {"app": "Study Copilot AI", "status": "ok"}


# ----------------------------------------------------------------------------
# AUTH — email/password
# ----------------------------------------------------------------------------
@api.post("/auth/register")
async def register(payload: RegisterPayload):
    existing = await db.users.find_one({"email": payload.email.lower()}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user_id = new_id("user")
    now = utcnow()
    user = {
        "user_id": user_id,
        "email": payload.email.lower(),
        "display_name": payload.display_name,
        "password_hash": hash_password(payload.password),
        "auth_providers": ["email"],
        "onboarded": False,
        "created_at": now,
        "updated_at": now,
    }
    await db.users.insert_one(user)
    token = create_jwt(user_id)
    return {"token": token, "user": public_user(user)}


@api.post("/auth/login")
async def login(payload: LoginPayload):
    user = await db.users.find_one({"email": payload.email.lower()}, {"_id": 0})
    if not user or not user.get("password_hash") or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_jwt(user["user_id"])
    return {"token": token, "user": public_user(user)}


# ----------------------------------------------------------------------------
# AUTH — Emergent Google
# ----------------------------------------------------------------------------
@api.post("/auth/google/session")
async def google_session(payload: GoogleSessionPayload):
    """Take the session_token from Emergent's session-data endpoint (already
    fetched on the client) and create a server-side session + user record."""
    # Validate the session_token with Emergent (server-side) to be safe.
    async with httpx.AsyncClient(timeout=15.0) as http:
        resp = await http.get(
            EMERGENT_SESSION_DATA_URL,
            headers={"X-Session-ID": payload.session_token},
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid Google session")
        data = resp.json()

    email = (data.get("email") or "").lower()
    if not email:
        raise HTTPException(status_code=400, detail="No email returned by Google session")

    now = utcnow()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if user:
        providers = list(set((user.get("auth_providers") or []) + ["google"]))
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"auth_providers": providers, "updated_at": now,
                       "photo": user.get("photo") or data.get("picture")}}
        )
        user["auth_providers"] = providers
        if not user.get("photo"):
            user["photo"] = data.get("picture")
    else:
        user_id = new_id("user")
        user = {
            "user_id": user_id,
            "email": email,
            "display_name": data.get("name") or email.split("@")[0],
            "photo": data.get("picture"),
            "auth_providers": ["google"],
            "onboarded": False,
            "created_at": now,
            "updated_at": now,
        }
        await db.users.insert_one(user)

    # Persist session
    expires_at = now + timedelta(days=7)
    await db.user_sessions.update_one(
        {"session_token": payload.session_token},
        {"$set": {
            "session_token": payload.session_token,
            "user_id": user["user_id"],
            "expires_at": expires_at,
            "created_at": now,
        }},
        upsert=True,
    )
    return {"token": payload.session_token, "user": public_user(user)}


@api.get("/auth/me")
async def me(user: Dict[str, Any] = Depends(current_user)):
    return {"user": public_user(user)}


@api.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(default=None),
                 user: Dict[str, Any] = Depends(current_user)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# ----------------------------------------------------------------------------
# Profile
# ----------------------------------------------------------------------------
@api.get("/profile")
async def get_profile(user: Dict[str, Any] = Depends(current_user)):
    return {"user": public_user(user)}


@api.put("/profile")
async def update_profile(payload: ProfilePayload, user: Dict[str, Any] = Depends(current_user)):
    updates = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    updates["updated_at"] = utcnow()
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return {"user": public_user(fresh)}


# ----------------------------------------------------------------------------
# Subjects
# ----------------------------------------------------------------------------
@api.get("/subjects")
async def list_subjects(user: Dict[str, Any] = Depends(current_user)):
    items = await db.subjects.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    return {"items": items}


@api.post("/subjects")
async def create_subject(payload: SubjectPayload, user: Dict[str, Any] = Depends(current_user)):
    item = {
        "subject_id": new_id("sub"),
        "user_id": user["user_id"],
        "name": payload.name,
        "code": payload.code,
        "target_attendance": payload.target_attendance,
        "color": payload.color,
        "created_at": utcnow(),
    }
    await db.subjects.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.delete("/subjects/{subject_id}")
async def delete_subject(subject_id: str, user: Dict[str, Any] = Depends(current_user)):
    await db.subjects.delete_one({"subject_id": subject_id, "user_id": user["user_id"]})
    return {"ok": True}


# ----------------------------------------------------------------------------
# Study sessions
# ----------------------------------------------------------------------------
@api.get("/study-sessions")
async def list_study_sessions(user: Dict[str, Any] = Depends(current_user)):
    items = await db.study_sessions.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("started_at", -1).to_list(200)
    return {"items": items}


@api.post("/study-sessions")
async def create_study_session(payload: StudySessionPayload, user: Dict[str, Any] = Depends(current_user)):
    started = payload.started_at or utcnow().isoformat()
    item = {
        "session_id": new_id("ses"),
        "user_id": user["user_id"],
        "subject_id": payload.subject_id,
        "subject_name": payload.subject_name,
        "duration_minutes": payload.duration_minutes,
        "notes": payload.notes,
        "focus_score": payload.focus_score,
        "started_at": started,
        "created_at": utcnow(),
    }
    await db.study_sessions.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.get("/study-sessions/analytics")
async def study_analytics(user: Dict[str, Any] = Depends(current_user)):
    # Last 7 days
    today = utcnow().date()
    days = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    sessions = await db.study_sessions.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(2000)
    by_day = {d: 0 for d in days}
    by_subject: Dict[str, int] = {}
    total_minutes = 0
    for s in sessions:
        started = s.get("started_at") or ""
        day = started[:10]
        if day in by_day:
            by_day[day] += int(s.get("duration_minutes") or 0)
        total_minutes += int(s.get("duration_minutes") or 0)
        sname = s.get("subject_name") or "General"
        by_subject[sname] = by_subject.get(sname, 0) + int(s.get("duration_minutes") or 0)
    return {
        "days": days,
        "minutes_by_day": [by_day[d] for d in days],
        "total_minutes": total_minutes,
        "by_subject": by_subject,
    }


# ----------------------------------------------------------------------------
# Assignments
# ----------------------------------------------------------------------------
@api.get("/assignments")
async def list_assignments(user: Dict[str, Any] = Depends(current_user)):
    items = await db.assignments.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("due_date", 1).to_list(500)
    return {"items": items}


@api.post("/assignments")
async def create_assignment(payload: AssignmentPayload, user: Dict[str, Any] = Depends(current_user)):
    item = {
        "assignment_id": new_id("asg"),
        "user_id": user["user_id"],
        **payload.model_dump(),
        "created_at": utcnow(),
    }
    await db.assignments.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.put("/assignments/{assignment_id}")
async def update_assignment(assignment_id: str, payload: AssignmentPayload,
                             user: Dict[str, Any] = Depends(current_user)):
    res = await db.assignments.update_one(
        {"assignment_id": assignment_id, "user_id": user["user_id"]},
        {"$set": payload.model_dump()},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Assignment not found")
    item = await db.assignments.find_one({"assignment_id": assignment_id}, {"_id": 0})
    return {"item": item}


@api.post("/assignments/{assignment_id}/toggle")
async def toggle_assignment(assignment_id: str, user: Dict[str, Any] = Depends(current_user)):
    item = await db.assignments.find_one({"assignment_id": assignment_id, "user_id": user["user_id"]}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Assignment not found")
    new_status = "done" if item.get("status") != "done" else "pending"
    await db.assignments.update_one({"assignment_id": assignment_id}, {"$set": {"status": new_status}})
    item["status"] = new_status
    return {"item": item}


@api.delete("/assignments/{assignment_id}")
async def delete_assignment(assignment_id: str, user: Dict[str, Any] = Depends(current_user)):
    await db.assignments.delete_one({"assignment_id": assignment_id, "user_id": user["user_id"]})
    return {"ok": True}


# ----------------------------------------------------------------------------
# Attendance
# ----------------------------------------------------------------------------
@api.post("/attendance/mark")
async def mark_attendance(payload: AttendanceMarkPayload, user: Dict[str, Any] = Depends(current_user)):
    key = {"user_id": user["user_id"], "subject_id": payload.subject_id, "date": payload.date}
    await db.attendance.update_one(key, {"$set": {**key, "status": payload.status, "updated_at": utcnow()}}, upsert=True)
    return {"ok": True}


@api.get("/attendance/summary")
async def attendance_summary(user: Dict[str, Any] = Depends(current_user)):
    subjects = await db.subjects.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    records = await db.attendance.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(5000)
    by_subject: Dict[str, Dict[str, int]] = {}
    for r in records:
        sid = r["subject_id"]
        by_subject.setdefault(sid, {"present": 0, "absent": 0})
        if r["status"] == "present":
            by_subject[sid]["present"] += 1
        else:
            by_subject[sid]["absent"] += 1
    out = []
    for s in subjects:
        sid = s["subject_id"]
        bucket = by_subject.get(sid, {"present": 0, "absent": 0})
        total = bucket["present"] + bucket["absent"]
        pct = (bucket["present"] / total * 100) if total else 0
        out.append({
            **s,
            "present": bucket["present"],
            "absent": bucket["absent"],
            "total": total,
            "percentage": round(pct, 1),
        })
    return {"items": out}


# ----------------------------------------------------------------------------
# Dashboard summary
# ----------------------------------------------------------------------------
@api.get("/dashboard/summary")
async def dashboard_summary(user: Dict[str, Any] = Depends(current_user)):
    uid = user["user_id"]
    now = utcnow()
    today_str = now.date().isoformat()

    # Study minutes today + last 7 days
    sessions = await db.study_sessions.find({"user_id": uid}, {"_id": 0}).to_list(2000)
    minutes_today = 0
    minutes_week = 0
    focus_scores: List[int] = []
    for s in sessions:
        started = s.get("started_at") or ""
        d = started[:10]
        mins = int(s.get("duration_minutes") or 0)
        if d == today_str:
            minutes_today += mins
        try:
            day = datetime.fromisoformat(d).date() if d else None
        except Exception:
            day = None
        if day and (now.date() - day).days < 7:
            minutes_week += mins
            if s.get("focus_score"):
                focus_scores.append(int(s["focus_score"]))

    # Assignments
    assignments = await db.assignments.find({"user_id": uid}, {"_id": 0}).to_list(500)
    pending = [a for a in assignments if a.get("status") != "done"]
    done = [a for a in assignments if a.get("status") == "done"]
    upcoming = sorted(pending, key=lambda a: a.get("due_date", ""))[:5]

    # Attendance overall
    att_records = await db.attendance.find({"user_id": uid}, {"_id": 0}).to_list(5000)
    present = sum(1 for r in att_records if r["status"] == "present")
    total_att = len(att_records)
    att_pct = round(present / total_att * 100, 1) if total_att else 0

    # Scores (0-100)
    study_score = min(100, round(minutes_week / (7 * 90) * 100))  # 90min/day target
    focus_score = round(sum(focus_scores) / len(focus_scores) * 10) if focus_scores else 0
    life_score = round((study_score * 0.4) + (focus_score * 0.3) + (att_pct * 0.3))

    return {
        "study_minutes_today": minutes_today,
        "study_minutes_week": minutes_week,
        "study_score": study_score,
        "focus_score": focus_score,
        "life_score": life_score,
        "attendance_pct": att_pct,
        "assignments_pending": len(pending),
        "assignments_done": len(done),
        "upcoming_assignments": upcoming,
        "user_name": user.get("display_name"),
    }


# ----------------------------------------------------------------------------
# AI — Planner
# ----------------------------------------------------------------------------
def _build_ai_context(user: Dict[str, Any], subjects: List[Dict], assignments: List[Dict],
                      sessions: List[Dict], memory_items: Optional[List[Dict]] = None) -> str:
    lines = [
        f"User name: {user.get('display_name')}",
        f"College: {user.get('college') or '—'}; Branch: {user.get('branch') or '—'}; Semester: {user.get('semester') or '—'}",
        f"Goals: {', '.join(user.get('goals') or []) or '—'}",
        f"Subjects: {', '.join(s.get('name') for s in subjects) or '—'}",
    ]
    if memory_items:
        lines.append("Things the user wants you to remember:")
        for m in memory_items[:25]:
            lines.append(f"  - {m['content']}")
    pending = [a for a in assignments if a.get("status") != "done"][:10]
    if pending:
        lines.append("Pending assignments:")
        for a in pending:
            lines.append(f"  - {a['title']} (due {a.get('due_date','?')[:10]}, priority {a.get('priority','medium')})")
    if sessions:
        last = sessions[:5]
        lines.append("Recent study sessions:")
        for s in last:
            lines.append(f"  - {s.get('subject_name','General')} {s.get('duration_minutes')}min on {(s.get('started_at') or '')[:10]}")
    return "\n".join(lines)


async def _fetch_memory(user_id: str, enabled: bool) -> List[Dict[str, Any]]:
    if not enabled:
        return []
    return await db.memory_items.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(50)


@api.post("/ai/generate-plan")
async def generate_plan(payload: PlanPayload, user: Dict[str, Any] = Depends(current_user)):
    target_date = payload.date or (utcnow() + timedelta(days=1)).date().isoformat()
    subjects = await db.subjects.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    assignments = await db.assignments.find({"user_id": user["user_id"]}, {"_id": 0}).sort("due_date", 1).to_list(50)
    sessions = await db.study_sessions.find({"user_id": user["user_id"]}, {"_id": 0}).sort("started_at", -1).to_list(20)
    memory = await _fetch_memory(user["user_id"], user.get("memory_enabled", True))

    context = _build_ai_context(user, subjects, assignments, sessions, memory)
    system_msg = (
        "You are Study Copilot, a thoughtful student productivity coach. "
        "Generate a focused, realistic study plan for the target date. "
        "Output strictly as a numbered list of 4-7 time blocks, each one line: "
        "'HH:MM-HH:MM • Task — short why'. Add a closing one-line motivation."
    )

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"plan-{user['user_id']}-{target_date}",
        system_message=system_msg,
    ).with_model("anthropic", CLAUDE_MODEL)

    prompt = f"Date: {target_date}\n\nContext:\n{context}\n\nGenerate the plan."
    try:
        response = await chat.send_message(UserMessage(text=prompt))
    except Exception as e:
        logging.exception("AI plan failed")
        raise HTTPException(status_code=502, detail=f"AI error: {e}")

    plan_text = response if isinstance(response, str) else str(response)

    # Persist as today's plan
    await db.plans.update_one(
        {"user_id": user["user_id"], "date": target_date},
        {"$set": {"user_id": user["user_id"], "date": target_date, "plan": plan_text, "updated_at": utcnow()}},
        upsert=True,
    )
    return {"date": target_date, "plan": plan_text}


@api.get("/ai/plan")
async def get_plan(date: Optional[str] = None, user: Dict[str, Any] = Depends(current_user)):
    target = date or utcnow().date().isoformat()
    plan = await db.plans.find_one({"user_id": user["user_id"], "date": target}, {"_id": 0})
    return {"plan": plan}


# ----------------------------------------------------------------------------
# AI — Reflection Chat
# ----------------------------------------------------------------------------
@api.get("/ai/chat/history")
async def chat_history(session_id: Optional[str] = None, user: Dict[str, Any] = Depends(current_user)):
    sid = session_id or f"default-{user['user_id']}"
    msgs = await db.chat_messages.find({"user_id": user["user_id"], "session_id": sid}, {"_id": 0}) \
        .sort("created_at", 1).to_list(200)
    return {"session_id": sid, "messages": msgs}


@api.post("/ai/chat")
async def chat_send(payload: ChatPayload, user: Dict[str, Any] = Depends(current_user)):
    """Non-streaming chat endpoint — simpler for the mobile client. Persists
    both the user message and the assistant reply, and reuses the same
    LlmChat session_id so Claude keeps the multi-turn context."""
    sid = payload.session_id or f"default-{user['user_id']}"

    subjects = await db.subjects.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    assignments = await db.assignments.find({"user_id": user["user_id"]}, {"_id": 0}).sort("due_date", 1).to_list(20)
    sessions = await db.study_sessions.find({"user_id": user["user_id"]}, {"_id": 0}).sort("started_at", -1).to_list(20)
    memory = await _fetch_memory(user["user_id"], user.get("memory_enabled", True))
    context = _build_ai_context(user, subjects, assignments, sessions, memory)

    system_msg = (
        "You are Study Copilot — a warm, motivating but realistic AI coach for university students. "
        "Give concise, actionable advice (2-5 short paragraphs max). Use the user's context. "
        "Celebrate wins, name problems clearly, suggest one next step. Never sound robotic."
        f"\n\nUser context:\n{context}"
    )

    # Persist user message
    now = utcnow()
    user_msg = {
        "message_id": new_id("msg"),
        "user_id": user["user_id"],
        "session_id": sid,
        "role": "user",
        "content": payload.message,
        "created_at": now,
    }
    await db.chat_messages.insert_one(user_msg)

    # Pull last 12 messages as history for the LLM (after the new user msg)
    history = await db.chat_messages.find(
        {"user_id": user["user_id"], "session_id": sid}, {"_id": 0}
    ).sort("created_at", 1).to_list(50)
    history = history[-12:]

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"{sid}-{user['user_id']}",
        system_message=system_msg,
    ).with_model("anthropic", CLAUDE_MODEL)

    # Re-prime with prior turns so the model has context (LlmChat is created fresh each request).
    transcript = ""
    for m in history[:-1]:  # exclude the just-added user msg; will be sent below
        role = m["role"].upper()
        transcript += f"\n[{role}]: {m['content']}"
    combined = (
        f"Conversation so far:{transcript}\n\n[USER]: {payload.message}"
        if transcript else payload.message
    )

    try:
        ai_text = await chat.send_message(UserMessage(text=combined))
    except Exception as e:
        logging.exception("AI chat failed")
        raise HTTPException(status_code=502, detail=f"AI error: {e}")

    ai_msg = {
        "message_id": new_id("msg"),
        "user_id": user["user_id"],
        "session_id": sid,
        "role": "assistant",
        "content": ai_text if isinstance(ai_text, str) else str(ai_text),
        "created_at": utcnow(),
    }
    await db.chat_messages.insert_one(ai_msg)
    user_msg.pop("_id", None)
    ai_msg.pop("_id", None)
    return {"session_id": sid, "user_message": user_msg, "ai_message": ai_msg}


@api.delete("/ai/chat/history")
async def clear_chat(session_id: Optional[str] = None, user: Dict[str, Any] = Depends(current_user)):
    sid = session_id or f"default-{user['user_id']}"
    await db.chat_messages.delete_many({"user_id": user["user_id"], "session_id": sid})
    return {"ok": True}


# ============================================================================
# Iteration 2 — Placement Hub, Notes+Flashcards, Habits, Sleep, Focus, Memory,
# Gamification (streak + XP).
# ============================================================================

# ---------------- Resume ----------------
class ResumePayload(BaseModel):
    headline: Optional[str] = None
    summary: Optional[str] = None
    education: Optional[List[Dict[str, Any]]] = None     # [{school, degree, year}]
    experience: Optional[List[Dict[str, Any]]] = None    # [{role, org, dates, bullets}]
    projects: Optional[List[Dict[str, Any]]] = None      # [{name, stack, link, bullets}]
    skills: Optional[List[str]] = None
    links: Optional[Dict[str, str]] = None               # {github, linkedin, portfolio}


@api.get("/resume")
async def get_resume(user: Dict[str, Any] = Depends(current_user)):
    doc = await db.resumes.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return {"resume": doc or {}}


@api.put("/resume")
async def update_resume(payload: ResumePayload, user: Dict[str, Any] = Depends(current_user)):
    updates = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    updates["user_id"] = user["user_id"]
    updates["updated_at"] = utcnow()
    await db.resumes.update_one({"user_id": user["user_id"]}, {"$set": updates}, upsert=True)
    doc = await db.resumes.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return {"resume": doc}


# ---------------- Coding tracker ----------------
class CodingLogPayload(BaseModel):
    title: str
    platform: str = "leetcode"   # leetcode | codeforces | hackerrank | other
    difficulty: str = "medium"   # easy | medium | hard
    status: str = "solved"       # attempted | solved
    link: Optional[str] = None
    notes: Optional[str] = None
    solved_at: Optional[str] = None  # ISO


@api.get("/coding-logs")
async def list_coding_logs(user: Dict[str, Any] = Depends(current_user)):
    items = await db.coding_logs.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("solved_at", -1).to_list(500)
    return {"items": items}


@api.post("/coding-logs")
async def create_coding_log(payload: CodingLogPayload, user: Dict[str, Any] = Depends(current_user)):
    item = {
        "log_id": new_id("clog"),
        "user_id": user["user_id"],
        **payload.model_dump(),
        "solved_at": payload.solved_at or utcnow().isoformat(),
        "created_at": utcnow(),
    }
    await db.coding_logs.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.delete("/coding-logs/{log_id}")
async def delete_coding_log(log_id: str, user: Dict[str, Any] = Depends(current_user)):
    await db.coding_logs.delete_one({"log_id": log_id, "user_id": user["user_id"]})
    return {"ok": True}


@api.get("/coding-logs/stats")
async def coding_stats(user: Dict[str, Any] = Depends(current_user)):
    items = await db.coding_logs.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(2000)
    solved = [i for i in items if i.get("status") == "solved"]
    by_diff = {"easy": 0, "medium": 0, "hard": 0}
    for s in solved:
        d = s.get("difficulty", "medium")
        if d in by_diff:
            by_diff[d] += 1
    return {"total": len(items), "solved": len(solved), "by_difficulty": by_diff}


# ---------------- Mock interview ----------------
class MockInterviewPayload(BaseModel):
    topic: str  # e.g. "DSA", "System Design", "HR", "Behavioural"
    message: str
    session_id: Optional[str] = None


@api.post("/ai/mock-interview")
async def mock_interview(payload: MockInterviewPayload, user: Dict[str, Any] = Depends(current_user)):
    sid = payload.session_id or f"mock-{user['user_id']}-{payload.topic.lower().replace(' ', '-')}"
    now = utcnow()

    system_msg = (
        f"You are a senior {payload.topic} interviewer at a top product company. "
        "Conduct a realistic mock interview with the student. "
        "Rules: ask one question at a time; if they answer, score it (1-10) with one line of feedback, "
        "then ask the next question. After 5 questions, give a final assessment with strengths, "
        "weaknesses and what to study next. Keep replies tight (under 120 words)."
    )

    user_msg = {
        "message_id": new_id("msg"),
        "user_id": user["user_id"],
        "session_id": sid,
        "role": "user",
        "content": payload.message,
        "created_at": now,
    }
    await db.chat_messages.insert_one(user_msg)

    history = await db.chat_messages.find(
        {"user_id": user["user_id"], "session_id": sid}, {"_id": 0}
    ).sort("created_at", 1).to_list(40)
    history = history[-16:]

    transcript = ""
    for m in history[:-1]:
        transcript += f"\n[{m['role'].upper()}]: {m['content']}"
    combined = (f"Conversation so far:{transcript}\n\n[USER]: {payload.message}" if transcript else payload.message)

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"{sid}-{user['user_id']}",
        system_message=system_msg,
    ).with_model("anthropic", CLAUDE_MODEL)

    try:
        ai_text = await chat.send_message(UserMessage(text=combined))
    except Exception as e:
        logging.exception("Mock interview AI failed")
        raise HTTPException(status_code=502, detail=f"AI error: {e}")

    ai_msg = {
        "message_id": new_id("msg"),
        "user_id": user["user_id"],
        "session_id": sid,
        "role": "assistant",
        "content": ai_text if isinstance(ai_text, str) else str(ai_text),
        "created_at": utcnow(),
    }
    await db.chat_messages.insert_one(ai_msg)
    user_msg.pop("_id", None)
    ai_msg.pop("_id", None)
    return {"session_id": sid, "user_message": user_msg, "ai_message": ai_msg}


# ---------------- Notes ----------------
class NotePayload(BaseModel):
    title: str
    content: str = ""
    subject_id: Optional[str] = None
    subject_name: Optional[str] = None


@api.get("/notes")
async def list_notes(user: Dict[str, Any] = Depends(current_user)):
    items = await db.notes.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("updated_at", -1).to_list(500)
    return {"items": items}


@api.post("/notes")
async def create_note(payload: NotePayload, user: Dict[str, Any] = Depends(current_user)):
    now = utcnow()
    item = {
        "note_id": new_id("note"),
        "user_id": user["user_id"],
        **payload.model_dump(),
        "created_at": now,
        "updated_at": now,
    }
    await db.notes.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.get("/notes/{note_id}")
async def get_note(note_id: str, user: Dict[str, Any] = Depends(current_user)):
    item = await db.notes.find_one({"note_id": note_id, "user_id": user["user_id"]}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Note not found")
    return {"item": item}


@api.put("/notes/{note_id}")
async def update_note(note_id: str, payload: NotePayload, user: Dict[str, Any] = Depends(current_user)):
    res = await db.notes.update_one(
        {"note_id": note_id, "user_id": user["user_id"]},
        {"$set": {**payload.model_dump(), "updated_at": utcnow()}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Note not found")
    item = await db.notes.find_one({"note_id": note_id}, {"_id": 0})
    return {"item": item}


@api.delete("/notes/{note_id}")
async def delete_note(note_id: str, user: Dict[str, Any] = Depends(current_user)):
    await db.notes.delete_one({"note_id": note_id, "user_id": user["user_id"]})
    await db.flashcards.delete_many({"note_id": note_id, "user_id": user["user_id"]})
    return {"ok": True}


# ---------------- Flashcards (SM-2 lite spaced repetition) ----------------
class FlashcardPayload(BaseModel):
    front: str
    back: str
    note_id: Optional[str] = None


class FlashcardReviewPayload(BaseModel):
    rating: int  # 0..3 (again | hard | good | easy)


class FlashcardGeneratePayload(BaseModel):
    note_id: str
    count: int = 6


def _sm2_lite(card: Dict[str, Any], rating: int) -> Dict[str, Any]:
    """Very small SM-2 variant: rating 0=again, 1=hard, 2=good, 3=easy."""
    interval = int(card.get("interval", 0))
    ease = float(card.get("ease", 2.5))
    if rating == 0:
        interval = 0
        ease = max(1.3, ease - 0.2)
    elif rating == 1:
        interval = max(1, int(interval * 1.2))
        ease = max(1.3, ease - 0.05)
    elif rating == 2:
        interval = 1 if interval == 0 else int(interval * ease)
        # ease unchanged
    else:  # easy
        interval = 4 if interval == 0 else int(interval * ease * 1.3)
        ease = min(3.0, ease + 0.1)
    next_review = (utcnow() + timedelta(days=max(0, interval))).date().isoformat()
    return {"interval": interval, "ease": round(ease, 2), "next_review": next_review,
            "last_reviewed": utcnow().isoformat()}


@api.get("/flashcards")
async def list_flashcards(note_id: Optional[str] = None, due_only: bool = False,
                          user: Dict[str, Any] = Depends(current_user)):
    q: Dict[str, Any] = {"user_id": user["user_id"]}
    if note_id:
        q["note_id"] = note_id
    if due_only:
        q["next_review"] = {"$lte": utcnow().date().isoformat()}
    items = await db.flashcards.find(q, {"_id": 0}).sort("created_at", 1).to_list(500)
    return {"items": items}


@api.post("/flashcards")
async def create_flashcard(payload: FlashcardPayload, user: Dict[str, Any] = Depends(current_user)):
    today = utcnow().date().isoformat()
    item = {
        "card_id": new_id("card"),
        "user_id": user["user_id"],
        **payload.model_dump(),
        "interval": 0,
        "ease": 2.5,
        "next_review": today,
        "last_reviewed": None,
        "created_at": utcnow(),
    }
    await db.flashcards.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.delete("/flashcards/{card_id}")
async def delete_flashcard(card_id: str, user: Dict[str, Any] = Depends(current_user)):
    await db.flashcards.delete_one({"card_id": card_id, "user_id": user["user_id"]})
    return {"ok": True}


@api.post("/flashcards/{card_id}/review")
async def review_flashcard(card_id: str, payload: FlashcardReviewPayload,
                            user: Dict[str, Any] = Depends(current_user)):
    card = await db.flashcards.find_one({"card_id": card_id, "user_id": user["user_id"]}, {"_id": 0})
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found")
    updates = _sm2_lite(card, max(0, min(3, payload.rating)))
    await db.flashcards.update_one({"card_id": card_id}, {"$set": updates})
    # XP event
    await db.xp_events.insert_one({
        "user_id": user["user_id"],
        "kind": "flashcard_review",
        "amount": 2,
        "created_at": utcnow(),
    })
    fresh = await db.flashcards.find_one({"card_id": card_id}, {"_id": 0})
    return {"item": fresh}


@api.post("/flashcards/generate")
async def generate_flashcards(payload: FlashcardGeneratePayload,
                               user: Dict[str, Any] = Depends(current_user)):
    note = await db.notes.find_one({"note_id": payload.note_id, "user_id": user["user_id"]}, {"_id": 0})
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")

    system_msg = (
        "You are a study assistant. Given a note, generate concise flashcards. "
        "Output ONLY valid JSON of shape: "
        '{"cards":[{"front":"...","back":"..."}, ...]} — no prose, no markdown fences. '
        "Keep fronts as short questions and backs as 1-2 sentence answers."
    )
    prompt = (
        f"Note title: {note['title']}\n\nNote content:\n{note.get('content','')}\n\n"
        f"Generate {max(3, min(15, payload.count))} flashcards."
    )
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"fc-{user['user_id']}-{payload.note_id}",
        system_message=system_msg,
    ).with_model("anthropic", CLAUDE_MODEL)

    try:
        ai_text = await chat.send_message(UserMessage(text=prompt))
    except Exception as e:
        logging.exception("Flashcard generation failed")
        raise HTTPException(status_code=502, detail=f"AI error: {e}")

    raw = ai_text if isinstance(ai_text, str) else str(ai_text)
    # Try strict JSON, then extract first {...}
    import json
    import re
    parsed: Dict[str, Any] = {}
    try:
        parsed = json.loads(raw)
    except Exception:
        m = re.search(r"\{[\s\S]*\}", raw)
        if m:
            try:
                parsed = json.loads(m.group(0))
            except Exception:
                parsed = {}
    cards = parsed.get("cards", []) if isinstance(parsed, dict) else []
    today = utcnow().date().isoformat()
    inserted = []
    for c in cards[:15]:
        front = (c.get("front") or "").strip()
        back = (c.get("back") or "").strip()
        if not front or not back:
            continue
        item = {
            "card_id": new_id("card"),
            "user_id": user["user_id"],
            "note_id": payload.note_id,
            "front": front,
            "back": back,
            "interval": 0,
            "ease": 2.5,
            "next_review": today,
            "last_reviewed": None,
            "created_at": utcnow(),
        }
        await db.flashcards.insert_one(item)
        item.pop("_id", None)
        inserted.append(item)
    return {"items": inserted, "count": len(inserted)}


# ---------------- Habits ----------------
class HabitPayload(BaseModel):
    name: str
    icon: Optional[str] = None
    color: Optional[str] = None
    target_per_week: Optional[int] = 7  # default daily


class HabitCheckinPayload(BaseModel):
    habit_id: str
    date: Optional[str] = None  # YYYY-MM-DD


@api.get("/habits")
async def list_habits(user: Dict[str, Any] = Depends(current_user)):
    habits = await db.habits.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(200)
    today = utcnow().date().isoformat()
    out = []
    for h in habits:
        checkins = await db.habit_checkins.find(
            {"user_id": user["user_id"], "habit_id": h["habit_id"]}, {"_id": 0}
        ).to_list(1000)
        dates = sorted({c["date"] for c in checkins}, reverse=True)
        # Streak: consecutive days from today (or yesterday if today not done)
        streak = 0
        cursor = utcnow().date()
        date_set = set(dates)
        if cursor.isoformat() not in date_set:
            # allow one day grace — but easier: streak counts only consecutive ending today
            pass
        while cursor.isoformat() in date_set:
            streak += 1
            cursor -= timedelta(days=1)
        out.append({
            **h,
            "checkins_count": len(checkins),
            "done_today": today in date_set,
            "streak": streak,
        })
    return {"items": out}


@api.post("/habits")
async def create_habit(payload: HabitPayload, user: Dict[str, Any] = Depends(current_user)):
    item = {
        "habit_id": new_id("hab"),
        "user_id": user["user_id"],
        **payload.model_dump(),
        "created_at": utcnow(),
    }
    await db.habits.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.delete("/habits/{habit_id}")
async def delete_habit(habit_id: str, user: Dict[str, Any] = Depends(current_user)):
    await db.habits.delete_one({"habit_id": habit_id, "user_id": user["user_id"]})
    await db.habit_checkins.delete_many({"habit_id": habit_id, "user_id": user["user_id"]})
    return {"ok": True}


@api.post("/habits/checkin")
async def checkin_habit(payload: HabitCheckinPayload, user: Dict[str, Any] = Depends(current_user)):
    date = payload.date or utcnow().date().isoformat()
    key = {"user_id": user["user_id"], "habit_id": payload.habit_id, "date": date}
    existing = await db.habit_checkins.find_one(key, {"_id": 0})
    if existing:
        # Toggle off
        await db.habit_checkins.delete_one(key)
        return {"checked": False}
    await db.habit_checkins.insert_one({**key, "created_at": utcnow()})
    await db.xp_events.insert_one({
        "user_id": user["user_id"], "kind": "habit_checkin", "amount": 5, "created_at": utcnow(),
    })
    return {"checked": True}


# ---------------- Sleep ----------------
class SleepLogPayload(BaseModel):
    date: str  # YYYY-MM-DD
    hours: float
    quality: int = 7  # 1-10
    notes: Optional[str] = None


@api.get("/sleep")
async def list_sleep(user: Dict[str, Any] = Depends(current_user)):
    items = await db.sleep_logs.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("date", -1).to_list(200)
    return {"items": items}


@api.post("/sleep")
async def add_sleep(payload: SleepLogPayload, user: Dict[str, Any] = Depends(current_user)):
    key = {"user_id": user["user_id"], "date": payload.date}
    await db.sleep_logs.update_one(
        key,
        {"$set": {**key, "hours": payload.hours, "quality": payload.quality,
                  "notes": payload.notes, "updated_at": utcnow()}},
        upsert=True,
    )
    item = await db.sleep_logs.find_one(key, {"_id": 0})
    return {"item": item}


@api.delete("/sleep/{date}")
async def delete_sleep(date: str, user: Dict[str, Any] = Depends(current_user)):
    await db.sleep_logs.delete_one({"user_id": user["user_id"], "date": date})
    return {"ok": True}


@api.get("/sleep/summary")
async def sleep_summary(user: Dict[str, Any] = Depends(current_user)):
    items = await db.sleep_logs.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("date", -1).to_list(30)
    today = utcnow().date()
    days = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    by_day = {d: 0.0 for d in days}
    quality = []
    for it in items:
        if it["date"] in by_day:
            by_day[it["date"]] = float(it.get("hours", 0))
        if it.get("quality"):
            quality.append(int(it["quality"]))
    hours = [by_day[d] for d in days]
    avg_hours = round(sum(hours) / max(1, sum(1 for h in hours if h > 0)), 1) if any(hours) else 0
    avg_quality = round(sum(quality[:7]) / max(1, len(quality[:7])), 1) if quality else 0
    return {"days": days, "hours_by_day": hours, "avg_hours": avg_hours, "avg_quality": avg_quality}


# ---------------- Focus sessions ----------------
class FocusSessionPayload(BaseModel):
    duration_minutes: int
    mode: str = "deep"   # deep | pomodoro | quick
    ambient: Optional[str] = None  # rain | cafe | forest | silence
    started_at: Optional[str] = None


@api.get("/focus-sessions")
async def list_focus(user: Dict[str, Any] = Depends(current_user)):
    items = await db.focus_sessions.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("started_at", -1).to_list(100)
    return {"items": items}


@api.post("/focus-sessions")
async def create_focus(payload: FocusSessionPayload, user: Dict[str, Any] = Depends(current_user)):
    item = {
        "focus_id": new_id("foc"),
        "user_id": user["user_id"],
        **payload.model_dump(),
        "started_at": payload.started_at or utcnow().isoformat(),
        "created_at": utcnow(),
    }
    await db.focus_sessions.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


# ---------------- Memory items (Privacy Center) ----------------
class MemoryItemPayload(BaseModel):
    content: str
    category: Optional[str] = "general"  # study | habit | placement | general


@api.get("/memory")
async def list_memory(user: Dict[str, Any] = Depends(current_user)):
    items = await db.memory_items.find({"user_id": user["user_id"]}, {"_id": 0}) \
        .sort("created_at", -1).to_list(200)
    return {"items": items, "memory_enabled": user.get("memory_enabled", True)}


@api.post("/memory")
async def add_memory(payload: MemoryItemPayload, user: Dict[str, Any] = Depends(current_user)):
    item = {
        "memory_id": new_id("mem"),
        "user_id": user["user_id"],
        **payload.model_dump(),
        "created_at": utcnow(),
    }
    await db.memory_items.insert_one(item)
    item.pop("_id", None)
    return {"item": item}


@api.delete("/memory/{memory_id}")
async def delete_memory(memory_id: str, user: Dict[str, Any] = Depends(current_user)):
    await db.memory_items.delete_one({"memory_id": memory_id, "user_id": user["user_id"]})
    return {"ok": True}


@api.delete("/memory")
async def clear_memory(user: Dict[str, Any] = Depends(current_user)):
    await db.memory_items.delete_many({"user_id": user["user_id"]})
    return {"ok": True}


# ---------------- Gamification: streak + XP ----------------
def _xp_for_session_minutes(mins: int) -> int:
    return 10 + max(0, mins // 10)


@api.get("/gamification/summary")
async def gamification_summary(user: Dict[str, Any] = Depends(current_user)):
    uid = user["user_id"]
    today = utcnow().date()

    sessions = await db.study_sessions.find({"user_id": uid}, {"_id": 0}).to_list(2000)
    focus = await db.focus_sessions.find({"user_id": uid}, {"_id": 0}).to_list(2000)
    assignments_done = await db.assignments.find(
        {"user_id": uid, "status": "done"}, {"_id": 0}).to_list(500)
    habit_checkins = await db.habit_checkins.find({"user_id": uid}, {"_id": 0}).to_list(2000)
    flashcard_reviews = await db.xp_events.find(
        {"user_id": uid, "kind": "flashcard_review"}, {"_id": 0}).to_list(2000)

    xp = 0
    activity_days: set = set()

    for s in sessions:
        xp += _xp_for_session_minutes(int(s.get("duration_minutes", 0)))
        d = (s.get("started_at") or "")[:10]
        if d:
            activity_days.add(d)
    for f in focus:
        xp += _xp_for_session_minutes(int(f.get("duration_minutes", 0)))
        d = (f.get("started_at") or "")[:10]
        if d:
            activity_days.add(d)
    xp += 25 * len(assignments_done)
    for a in assignments_done:
        # mark activity on a guess: the due_date counts if no completed_at; reasonable
        d = (a.get("due_date") or "")[:10]
        if d:
            activity_days.add(d)
    xp += 5 * len(habit_checkins)
    for c in habit_checkins:
        activity_days.add(c["date"])
    xp += sum(int(e.get("amount", 0)) for e in flashcard_reviews)
    for e in flashcard_reviews:
        ts = e.get("created_at")
        if isinstance(ts, datetime):
            activity_days.add(ts.date().isoformat())

    # Streak — consecutive days ending today (or yesterday as grace start)
    cursor = today
    if cursor.isoformat() not in activity_days:
        # If today missing, allow yesterday to be the start
        cursor = today - timedelta(days=1)
    streak = 0
    while cursor.isoformat() in activity_days:
        streak += 1
        cursor -= timedelta(days=1)

    level = 1 + xp // 100
    next_level_xp = level * 100
    progress = max(0, min(1.0, (xp - (level - 1) * 100) / 100))

    return {
        "xp": xp,
        "level": level,
        "next_level_xp": next_level_xp,
        "level_progress": round(progress, 2),
        "streak": streak,
        "active_today": today.isoformat() in activity_days,
    }



# ----------------------------------------------------------------------------
# Mount
# ----------------------------------------------------------------------------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("study-copilot")

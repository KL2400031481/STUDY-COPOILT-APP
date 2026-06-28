# Study Copilot AI — Product Requirements Document

**Owner:** Nikhil Kumar (KL University, 2400031481)
**Tagline:** "Your second brain for study, focus and placements."
**Stack:** Expo (React Native) + FastAPI + MongoDB + Claude Sonnet 4.5

---

## Vision
Build the world's best AI-powered Student Life Operating System — a polished,
scalable, privacy-first AI companion that students open every day because it
genuinely improves their lives.

## Shipped in v1 — Core Student OS
- **Auth** — Email/password (JWT, bcrypt) + Emergent Google login (shared user record).
- **Onboarding** — 3-step flow (college/branch → semester → goals).
- **Dashboard** — Life/Study/Focus animated score rings, weekly minutes, attendance %, AI plan, upcoming tasks, quick actions.
- **AI Daily Planner** — Claude generates a focused 4–7 block plan.
- **Study Tracker** — Subjects CRUD + Pomodoro timer + 7-day chart.
- **Assignment Manager** — Add/toggle/delete + priority + filters.
- **Attendance Tracker** — Per-subject %, target threshold, present/absent.
- **AI Reflection Chat** — Multi-turn Claude with full user context.
- **Profile & Privacy summary** — editable goals, sign-out.

## Shipped in v2 — Growth, Gamification & Placement
- **Streak + XP/Level** on dashboard — counts consecutive activity days; XP from study/focus sessions (10 + 1 per 10 min), completed assignments (25), habit check-ins (5), flashcard reviews (2). Levels = 1 + XP/100.
- **Placement Hub** (`/placement`) with three segments:
  - **Resume** — headline, summary, skills, GitHub, LinkedIn, persisted server-side.
  - **Coding Tracker** — log problems by platform/difficulty/status with stat tiles.
  - **Mock Interview** — multi-turn Claude interviewer with topic chips (DSA, System Design, HR, Behavioural) — separate chat session per topic.
- **Notes + AI Flashcards** (`/notes`, `/notes/[id]`) — auto-save markdown notes; one-tap "AI Generate" produces flashcards via Claude; SM-2-lite spaced repetition (Again/Hard/Good/Easy buttons) updates interval, ease and `next_review`.
- **Habits** (`/habits`) — add habits, daily toggle, per-habit streaks (consecutive ending today), delete.
- **Sleep** (`/sleep`) — date+hours+quality 1-10 log, 7-night bar chart, avg hours & quality stats.
- **Focus Mode** (`/focus`) — minimal 25 / 50 / 90 min presets with ambient choice (silence/rain/cafe/forest); large counter + progress bar; saves a focus session and earns XP.
- **AI Memory / Privacy Center** (`/memory`) — toggle memory on/off, add/delete custom items, 4 quick-add presets, "Clear all". Memory items are **now actually injected** into both `/ai/chat` and `/ai/generate-plan` system context (verified live).

## Modules deferred (post-v2 roadmap)
Resume PDF export & ATS scoring; LeetCode auto-sync; deep analytics heat-maps; calendar integration; documents vault; gamified XP rewards/badges; weekly review email; widgets & on-device notifications.

---

## Tech notes
- **Backend** — single `/app/backend/server.py`. New collections: `resumes`, `coding_logs`, `notes`, `flashcards`, `habits`, `habit_checkins`, `sleep_logs`, `focus_sessions`, `memory_items`, `xp_events`. Streak/XP computed live in `GET /api/gamification/summary` (no precomputed counters to keep things simple).
- **AI** — Claude Sonnet 4.5 (`claude-sonnet-4-5-20250929`) via emergentintegrations. Memory items + subjects + assignments + recent sessions are merged into the system prompt on every AI call.
- **Frontend** — Expo Router v3. New nested screens added: `/placement`, `/notes`, `/notes/[id]`, `/habits`, `/sleep`, `/focus`, `/memory`, all linked from a 6-tile **Explore** grid on the Profile tab plus a streak/XP pill row on the Home dashboard.

## Smart business enhancement
The streak flame + level/XP bar on every dashboard load creates a Duolingo-grade retention loop. AI Memory + Mock Interview turn the app from "another timetable" into a personal mentor — the moat is the data the student gives Copilot.

## Roadmap (next iterations)
1. Resume PDF export with ATS-friendly layout.
2. LeetCode/Codeforces handle sync (auto-pull recent submissions).
3. Calendar import (iCal/Google) for timetable.
4. Documents vault (base64 PDF/image uploads, biometric lock).
5. Weekly review email — Claude composes a Sunday digest.

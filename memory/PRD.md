# Study Copilot AI — Product Requirements Document

**Owner:** Nikhil Kumar (KL University, 2400031481)
**Tagline:** "Your second brain for study, focus and placements."
**Stack:** Expo (React Native) + FastAPI + MongoDB + Claude Sonnet 4.5

---

## Vision
Build the world's best AI-powered Student Life Operating System — a polished,
scalable, privacy-first AI companion that students open every day because it
genuinely improves their lives.

## MVP scope (v1)
The MVP focuses on the **Core Student OS** — a tight, ship-quality core that
students can use end-to-end on day one.

### Modules shipped in v1
1. **Authentication** — Email/password (JWT, bcrypt) **and** Emergent-managed Google login. Both methods share one user record.
2. **Onboarding** — 3-step flow: college + branch, semester, goals.
3. **Dashboard** — Life / Study / Focus score rings, study minutes today & this week, attendance %, AI plan banner, upcoming assignments, quick actions.
4. **AI Daily Planner** — Claude Sonnet 4.5 generates a 4-7 block plan using subjects, pending assignments and recent sessions.
5. **Study Tracker** — Subjects CRUD, Pomodoro-style timer (25/45/60 min presets), session history, last-7-days bar chart, total minutes.
6. **Assignment Manager** — Title / subject / due / priority / status. Pending/Done filter, toggle, delete.
7. **Attendance Tracker** — Per-subject %, configurable target (default 75%), present/absent marking per day, progress bar.
8. **AI Reflection Chat** — Multi-turn chat with Claude Sonnet 4.5 that remembers user goals, subjects, assignments and recent sessions.
9. **Profile & Privacy** — User info, editable goals, privacy summary, sign-out.

### Modules deferred (post-MVP, mentioned for roadmap)
Habit Tracker, Sleep Tracker, Focus Mode (blockers), Notes, Calendar, Placement Hub (resume/coding tracker), Finance, Health, Documents Vault, Analytics deep-dive, Gamification, Developer Center, Privacy Center deep controls, Memory editor.

---

## Tech notes
- **Backend** lives in `/app/backend/server.py` (single file, all endpoints under `/api`).
- **Frontend** lives in `/app/frontend/app` (Expo Router file-based routes).
- **AI** — Claude Sonnet 4.5 (`claude-sonnet-4-5-20250929`) via `emergentintegrations` + Emergent Universal LLM key. Multi-turn context recomposed from MongoDB on every chat call (LlmChat is recreated per request — context replayed in the prompt).
- **Auth** — Both JWT and Emergent session tokens validated by a single `current_user` dependency.
- **MongoDB collections:** `users`, `user_sessions`, `subjects`, `study_sessions`, `assignments`, `attendance`, `chat_messages`, `plans`.

## Design system
Custom Performance-Pro dark theme — Obsidian (#0A0A0A) base, Electric Blaze (#FF3B30) primary, athletic accents (Volt Blue #007AFF, Volt Green #34C759, Amber #FFB703). Fonts: **Outfit** (heading) + **DM Sans** (body) loaded from Google Fonts CDN via `expo-font`. All visuals follow `/app/design_guidelines.json`.

## Smart business enhancement
A daily streak + "Life Score" surfaces in onboarding & dashboard — the rings + week totals create the same dopamine loop that drives 30+ day retention in Duolingo/Strava. The streak is what brings the student back; AI Coach is what keeps them.

## Roadmap (Next iterations)
1. **Notes + Flashcards** — Markdown notes per subject, AI flashcard generation, spaced repetition.
2. **Placement Hub** — Resume builder, coding tracker (LeetCode submissions), mock-interview chat.
3. **Habits + Sleep + Focus Mode** — Daily habits, sleep log, screen-time aware focus blocks.
4. **Analytics deep dive** — Heat maps, monthly review email, life-score history.
5. **AI Memory editor** — Visible, editable, exportable user memory with toggle.

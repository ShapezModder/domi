# domi

**AI-powered spoken mock interviews and zero-login enterprise candidate screening.**

Live platform: [realdomi.cv](https://realdomi.cv)

[![domi launch demo](./brag.webp)](https://raw.githubusercontent.com/ShapezModder/domi/main/brag.mp4)

> Auto-playing continuous preview (`brag.webp`). Click the preview or open [brag.mp4](https://github.com/ShapezModder/domi/blob/main/brag.mp4) to watch with audio (`1920x1080`, 23s).

---

## Overview

**domi** runs realistic 1-on-1 spoken technical, behavioral, and ethical interviews tailored to each candidate's resume, with browser-side edge AI for privacy and low latency, structured six-signal scoring, and tamper-evident QR-verified readiness reports.

### Two Tracks

1. **Students & Candidates**
   - **On-Device Resume OCR:** Drop a PDF or image resume in the browser; `@llamaindex/liteparse-wasm` (`OCRia-nano-1`) parses layout in a dedicated Web Worker and normalizes it into a compact Resume JSON.
   - **Live Voice Loop with Maya:** Hands-free spoken cross-questioning powered by Groq Orpheus TTS (`canopylabs/orpheus-v1-english`) and on-device speech transcription (`@huggingface/transformers` via Web Workers) plus Web Audio fluency telemetry (WPM, pauses, filler words, disfluencies).
   - **Coaching & Exam Modes:** Get turn-by-turn feedback and rewrite guidance in Coaching Mode, or defer scoring until completion in Realistic Exam Mode.
   - **First Interview Free + BYO Groq Key:** Practice your first session free, then connect your own free Groq API key (encrypted at rest) with live quota and token usage tracking.
   - **Shareable Profile & QR Credentials:** Publish a verified candidate profile at `/u/[username]` and export crisp printable reports verifiable at `/verify/[code]`.

2. **Enterprise Hiring**
   - **Co-Branded No-Sign-In Invites:** Generate single- or two-attempt interview links (`/invite/[token]`) with your company name and logo so candidates can start immediately without creating an account.
   - **IST Schedule Locks & Controls:** Configure role, difficulty, question count, notes, and optional `UTC+05:30` (IST) unlock windows.
   - **Proctored Assessment Dossiers:** Review complete turn-by-turn transcripts, fluency metrics, six-signal scores, fullscreen/tab-switch audit logs, and intrusion snapshots in one recruiter dossier.

---

## Architecture

| Layer | Stack | Deployment | Role |
| --- | --- | --- | --- |
| Frontend | Next.js 15 (App Router), TypeScript, Tailwind CSS | Vercel | Landing, Auth, Candidate Workspace, Enterprise Desk, Public Profiles (`/u/[username]`), Report Verifier (`/verify/[code]`) |
| Edge OCR | `@llamaindex/liteparse-wasm` (`OCRia-nano-1`) | Browser Web Worker | Zero-upload PDF/image parsing into structured text |
| Edge STT & Proctoring | `@huggingface/transformers`, `@mediapipe/tasks-vision`, Web Audio API | Browser Web Worker | Live speech-to-text, WPM/pause/filler/stutter telemetry, camera framing & proctor event detection |
| Authentication | Firebase Authentication (Google + Email/Password) | Firebase | Identity and short-lived ID token issuance |
| Backend API | FastAPI (Python 3.12), Pydantic v2, Firebase Admin, Groq SDK, Cryptography | Render | Token verification, adaptive interview & rubric orchestration, HMAC report signing, encrypted Groq key storage |
| Database & Storage | Supabase PostgreSQL + Storage | Supabase | Users, resumes, interviews, turns, proctor events, intrusion WebP snapshots, enterprise invites |
| LLM & TTS | Groq (`openai/gpt-oss-120b` with automatic fallbacks + `canopylabs/orpheus-v1-english`) | Groq | Question generation, multi-signal rubric evaluation, final report synthesis, and voice output |

---

## Project Structure

```text
.
├── brag.jpg                # Launch video poster frame
├── brag.mp4                # Domi platform launch video (1080p with audio)
├── brag.webp               # Auto-playing looping README preview of brag.mp4
├── render.yaml             # Render backend service blueprint
├── backend/
│   ├── app/
│   │   ├── core/           # Config, Firebase auth, security helpers
│   │   ├── routers/        # health, profile, resume, interviews, enterprise, public_invites, reports, tts
│   │   └── services/       # Groq orchestration, Supabase queries, signing, quota checks
│   └── tests/              # Pytest API & evaluation suite
├── frontend/
│   ├── vercel.json         # Vercel headers and install config
│   └── src/
│       ├── app/            # Public pages, /auth, /dashboard, /enterprise, /interview, /invite, /u/[username], /verify/[code]
│       ├── components/     # UI primitives, Audio/Voice controls, Proctoring gate, Spatial 3D cards
│       ├── lib/            # API client, Firebase auth, STT, OCR, proctoring, SEO helpers
│       └── workers/        # Browser Web Workers for OCR and STT
└── supabase/
    └── migrations/         # SQL schema migrations 001_init.sql -> 008_enterprise_invites.sql
```

---

## Local Setup

### 1. Database (Supabase)

Run the SQL migrations in `supabase/migrations/` in numeric order (`001_init.sql` through `008_enterprise_invites.sql`) inside your Supabase SQL Editor.

### 2. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### 3. Frontend (Next.js)

```bash
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Required frontend environment variables for production builds (Vercel):

- `NEXT_PUBLIC_SITE_URL=https://realdomi.cv`
- `NEXT_PUBLIC_API_BASE_URL=https://domi-interview-api.onrender.com`
- `NEXT_PUBLIC_FIREBASE_*` keys from your Firebase web app config

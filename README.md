# domi — AI Powered Interview Assistant

Mock interview platform for students featuring client-side resume extraction (**OCRia-nano-1** via WebAssembly), on-device speech-to-text & fluency telemetry (**Moonshine / Whisper** via Transformers.js), local camera preview, **Firebase Authentication**, **FastAPI** on Render, **Supabase PostgreSQL**, and **Groq** structured evaluation.

## Architecture

- `frontend/` — Next.js App Router + Tailwind CSS (100% Light Mode), deployed on **Vercel Free Tier**.
- `backend/` — FastAPI + Pydantic v2 + Firebase Admin + Groq SDK + Supabase client, deployed on **Render Free Tier**.
- `supabase/migrations/001_init.sql` — PostgreSQL schema for `users`, `resume_profiles`, `interviews`, and `interview_turns`.

## Local Setup

### 1. Database (Supabase)
Run the SQL in `supabase/migrations/001_init.sql` inside your Supabase SQL Editor.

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

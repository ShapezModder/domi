AI-Powered Interview Assistant — Product & Engineering Spec Sheet

IMPORTANT

This specification covers the end-to-end architecture, user flow, edge AI pipelines (OCR + STT), prompt engineering & evaluation rubrics, database schema, deployment topology (Vercel + Render + Supabase + Firebase + Groq free tiers), security model, and verification suite prior to implementation.

1. Product Vision & UX Principles

Product Name (Working): PrepBench (or user-defined brand)
Target Users: University students and early-career engineers preparing for technical, behavioral, and situational job interviews.

Design & Copy Standard
Clean SaaS Interface: Calm, high-contrast neutral palette (light mode primary, optional subtle dark mode for the live interview room), crisp typography (Inter + JetBrains Mono for code/technical terms), clear spacing, zero decorative AI clutter.
No Visual Noise: No gratuitous gradients, glowing blobs, unnecessary icons on every label, idle animations, or redundant subheadings.
Student-Friendly SaaS Microcopy: Direct, encouraging, action-oriented language (e.g., "Verify extracted details", "Check mic & camera", "Submit response").
Responsive & Accessible: Mobile-first grid (320px to 1920px+), keyboard-navigable controls, visible focus rings, prefers-reduced-motion support, and a typed-answer fallback alongside voice input for accessibility or noisy environments.
2. System Architecture & Free-Tier Stack
Layer	Technology	Hosting / Runtime	Role
Frontend	Next.js (App Router), TypeScript, Tailwind CSS	Vercel (Free Tier)	Auth UI, profile, resume calibration, live camera/STT interview room, feedback & final reports
Client-Side Edge OCR	@llamaindex/liteparse-wasm + OCRia-nano-1 (8.1M ONNX)	Browser Web Worker (WASM SIMD)	Zero-server PDF/image parsing & layout extraction into structured JSON
Client-Side Edge STT & Telemetry	@huggingface/transformers (onnx-community/moonshine-tiny / whisper-tiny.en) + Web Audio API	Browser Web Worker (WebGPU / WASM)	On-device speech transcription + real-time pause, WPM, filler, and stutter/disfluency detection
Authentication	Firebase Authentication (Google Sign-In + Email/Password)	Firebase (Spark Free Plan)	Student sign-up/login and short-lived ID token issuance
Backend API	FastAPI (Python 3.12), Pydantic v2, firebase-admin, groq, supabase	Render (Free Tier) (512 MB RAM, 0.1 CPU)	Token verification, input validation, prompt orchestration, Groq calls, Supabase persistence
Database	Supabase PostgreSQL	Supabase (Free Tier)	Users, parsed resume profiles, interview sessions, question turns, evaluations, final reports
LLM Inference	Groq API (llama-3.3-70b-versatile primary, llama-3.1-8b-instant fallback)	Groq (Free Tier)	Resume structurer, adaptive question generator, multi-rubric evaluator, final report synthesizer
3. End-to-End User Flow
Step-by-Step Breakdown
Onboarding & Login: Student signs in via Firebase (Google OAuth or Email/Password). Backend verifies Firebase ID token and creates/fetches the users row in Supabase.
Student Profile Setup: One-time setup capturing full name, institution, degree/branch, graduation year, primary target roles, and experience level (can be updated anytime in Settings).
Pre-Interview Calibration:
Targeting: Role (Frontend Developer, Backend Developer, Full Stack Developer, Data / ML Engineer, DevOps / Cloud, Mobile Developer), difficulty (Beginner, Intermediate, Advanced), domain interests (e.g., Distributed Systems, Fintech, Accessibility, GenAI), and question count (5, 8, or 10 questions).
Silent Backend Wake-Up: Entering this screen fires a non-blocking GET /api/health ping to Render so any 30–60s free-tier cold start finishes while the student configures their interview.
On-Device Resume OCR (OCRia-nano-1): Student drops a PDF or image resume. Web Worker 1 runs @llamaindex/liteparse-wasm (LiteParse.withOcriaNano) entirely on the user's machine. Extracted markdown/text is normalized into a compact JSON resume schema (skills, projects, experience, education, hobbies_interests, achievements). Student sees a clean editable summary to verify accuracy before starting.
Device Pre-Flight Check:
Camera permission check + live self-view framing (video stays strictly local in the browser — zero video bandwidth cost, maximum student privacy).
Microphone permission + 16 kHz resampling check + STT model download/cache status indicator (cached in browser IndexedDB/Cache API after first load).
Live Interview Loop:
Question appears cleanly with pillar badge (Resume, Domain, Teamwork, Situational) and a calm timer.
Student looks at camera and speaks. Web Worker 2 produces live transcript + acoustic fluency telemetry (WPM, pause lengths, filler words, stutter/repetition markers).
Student clicks Submit Answer (can optionally fix obvious STT typos before submitting, or toggle typed fallback if mic fails).
Backend evaluates the answer via Groq, stores turn + scores in Supabase, shows structured per-question feedback (or defers detailed feedback until end if student selects "Realistic Exam Mode" vs "Coaching Mode"), and returns the next adaptive question.
Final Report: Comprehensive breakdown across all dimensions, question-by-question drilldown, fluency/confidence trends, ethical reasoning summary, and a concrete preparation roadmap.
4. Edge AI Pipelines (Browser-Side)
4.1 Resume OCR (OCRia-nano-1 via @llamaindex/liteparse-wasm)
Execution: Dedicated Web Worker (ocr.worker.ts) using WASM SIMD so the main UI thread never freezes.
Pipeline:
Accepts PDF, PNG, or JPG file (<= 5 MB, max 4 pages enforced client-side).
Runs LiteParse native text extraction first; activates OCRia-nano-1 ONNX pipeline (OcriaNano.fromUrl()) for scanned pages or non-selectable regions, preserving layout headings/lists via LayoutNet.
JSON Structuring: A deterministic section-chunker extracts candidate sections (Projects, Experience, Skills, Education, Hobbies/Interests, Certifications). Optionally sends the compact raw text (<= 1,500 tokens) once to /api/resume/normalize (Groq) to guarantee clean JSON, then discards raw text and persists only the compact Resume JSON (< 700 tokens).
Compact Resume JSON Contract:
json
{
  "summary": "Final-year CS student focused on web performance and APIs",
  "skills": ["React", "TypeScript", "FastAPI", "PostgreSQL"],
  "projects": [
    {
      "name": "CampusRide",
      "tech": ["Next.js", "Supabase"],
      "highlights": "Built real-time carpool matching for 400 students"
    }
  ],
  "experience": [
    {
      "role": "Backend Intern",
      "org": "Acme Labs",
      "highlights": "Reduced query latency by 35% using composite indexes"
    }
  ],
  "interests_and_hobbies": ["Open-source CLI tools", "Competitive programming", "Chess"],
  "education": "B.Tech CSE, 2026"
}
4.2 On-Device Speech-to-Text & Fluency/Stutter Telemetry
Model: onnx-community/moonshine-tiny (approx. 50 MB quantized ONNX, built specifically for low-latency live transcription) via @huggingface/transformers, with automatic fallback to onnx-community/whisper-tiny.en if needed. Cached automatically via Browser Cache API.
Audio Pipeline: AudioContext (AudioWorkletNode / ScriptProcessor fallback) downsamples microphone input to 16 kHz, mono, Float32 PCM.
Real-Time Fluency & Confidence Telemetry (SpeechMetrics): Because standard STT strips hesitation acoustics, the Web Worker computes objective delivery signals locally alongside the transcript:
json
{
  "duration_seconds": 64.2,
  "speaking_seconds": 49.8,
  "word_count": 118,
  "words_per_minute": 142,
  "short_pauses_800ms_to_2000ms": 4,
  "long_pauses_over_2000ms": 1,
  "filler_word_count": 3,
  "filler_words_detected": ["um", "basically"],
  "stutter_or_repetition_count": 2,
  "stutter_examples": ["I-I used", "the the cache"],
  "volume_stability_score": 0.84
}
Pause detection: Frame-level RMS energy thresholded against calibrated ambient noise floor during pre-flight.
Stutter/disfluency detection: Regex + token-ngram pass on raw unedited decoder chunks detecting consecutive word repetitions (\b(\w+)\s+\1\b), broken hyphenated restarts, and filler markers (um, uh, er, like, you know, sort of).
5. Prompt Engineering & Interview Intelligence
5.1 Question Distribution Strategy (4 Pillars)

For a standard 8-question session (scaled proportionally for 5 or 10 questions):

Resume-Aligned (25–30%): Architecture trade-offs, debugging stories, and hobby/project curiosity drawn directly from resume_json (e.g., "In CampusRide, how did you handle concurrent seat reservations in Supabase?").
Domain & Interest-Aligned (30–35%): Core role concepts + student's declared interests at the chosen difficulty level.
Teamwork & Communication (15–20%): Code reviews, cross-team disagreements, explaining complex technical concepts to non-technical stakeholders.
Situational & Ethical Judgment (20%): Realistic workplace dilemmas testing accountability, user-data privacy, security shortcuts under deadline, plagiarism/IP respect, and honest reporting of production incidents.
5.2 Adaptive Next-Question Logic

After each turn, the backend computes the remaining pillar budget and instructs Groq with:

Target pillar & difficulty shift (+1 challenge if previous score >= 8, step-down/scaffold if score <= 4, same otherwise).
Last question + summary of candidate's gap (e.g., "Candidate missed database transaction isolation"), keeping context compact.
5.3 Multi-Dimensional Evaluation Rubric

Every answer is evaluated by Groq using strict JSON Schema output (response_format: { type: "json_object" }) validated server-side with Pydantic:

Dimension	Range	Evaluated From
technical_correctness	0–10	Accuracy of facts, algorithms, APIs, and engineering trade-offs
conceptual_understanding	0–10	Depth of why things work, not just surface buzzwords
clarity_of_explanation	0–10	Logical structure (e.g., STAR for behavioral, top-down for system questions)
completeness	0–10	Coverage of edge cases, constraints, and follow-through
smoothness_and_confidence	0–10	Derived from SpeechMetrics (WPM stability, low long-pause/stutter rate) + decisive phrasing
ethical_correctness	0–10 or null	Evaluated on Situational/Teamwork questions: integrity, user safety, honesty, accountability
overall_score	0–10	Weighted composite computed deterministically server-side from active dimensions

Structured Evaluation Response Payload:

json
{
  "scores": {
    "technical_correctness": 8,
    "conceptual_understanding": 7,
    "clarity_of_explanation": 8,
    "completeness": 6,
    "smoothness_and_confidence": 7,
    "ethical_correctness": null,
    "overall_score": 7.3
  },
  "strengths": [
    "Clearly explained optimistic locking with version columns.",
    "Used concrete metrics from your CampusRide project."
  ],
  "areas_of_improvement": [
    "Mention how failed retries should back off to avoid thundering herds.",
    "Reduce mid-sentence pauses over 2 seconds when transitioning between ideas."
  ],
  "delivery_feedback": "Steady pace at 138 WPM. Detected 1 long pause (2.4s) and 2 word repetitions while explaining race conditions.",
  "ethical_assessment": null,
  "improved_sample_answer": "To prevent double-booking in CampusRide, I wrapped the seat decrement in a PostgreSQL transaction using `SELECT ... FOR UPDATE`...",
  "next_question": {
    "pillar": "situational_ethics",
    "difficulty": "intermediate",
    "question_text": "Suppose a teammate pushes an unencrypted user-location log to debug a CampusRide issue right before demo day. How do you handle it?",
    "focus_topic": "Data Privacy & Deadline Pressure"
  }
}
5.4 Groq Free-Tier Budget & Rate-Limit Engineering

Groq free tier imposes 8,000 TPM / 30 RPM / 1,000 RPD / 200,000 TPD. To never hit 413 or 429 errors:

Token Budget per Turn: System prompt (~450 tokens) + Compact Resume JSON (~450 tokens) + Summarized Prior History (~250 tokens) + Current Q&A + SpeechMetrics (~500 tokens) + Output (~450 tokens) = ~2,100 tokens total (nearly 4x headroom below the 8,000 TPM cap).
Combined Evaluate + Next-Question Call: Evaluating the current answer AND generating the next adaptive question happens in one single Groq request per turn (halving RPM/RPD usage to ~9–11 API calls per complete 8-question interview).
Resilience: Exponential backoff on 429 (1s, 2s, 4s), automatic fallback to llama-3.1-8b-instant if primary model hits quota, and client-side localStorage turn recovery if a network timeout occurs.
6. Database Schema (Supabase PostgreSQL)

All tables sit behind backend-verified Firebase Auth (firebase_uid indexed).

sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  institution TEXT,
  degree TEXT,
  graduation_year INT,
  preferred_roles TEXT[] DEFAULT '{}',
  experience_level TEXT DEFAULT 'beginner',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE resume_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  parsed_json JSONB NOT NULL,
  ocr_engine TEXT DEFAULT 'ocria-nano-1',
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  resume_profile_id UUID REFERENCES resume_profiles(id) ON DELETE SET NULL,
  role TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  interests TEXT[] DEFAULT '{}',
  mode TEXT DEFAULT 'coaching' CHECK (mode IN ('coaching', 'exam')),
  total_questions INT NOT NULL CHECK (total_questions BETWEEN 3 AND 12),
  status TEXT DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  final_report JSONB,
  overall_score NUMERIC(4,2),
  started_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE TABLE interview_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id UUID REFERENCES interviews(id) ON DELETE CASCADE,
  turn_index INT NOT NULL,
  pillar TEXT NOT NULL CHECK (pillar IN ('resume', 'domain', 'teamwork', 'situational_ethics')),
  question_text TEXT NOT NULL,
  answer_transcript TEXT,
  speech_metrics JSONB,
  evaluation JSONB,
  score NUMERIC(4,2),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (interview_id, turn_index)
);
7. Backend REST API Contract (FastAPI on Render)

All protected routes require Authorization: Bearer <firebase_id_token>.

Method	Endpoint	Purpose	Validation & Behavior
GET	/api/health	Cold-start warm-up & health check	Returns { status: "ok" }, unauthenticated
GET	/api/profile	Fetch current student profile	Auto-provisions minimal user on first login
PUT	/api/profile	Create/update onboarding details	Validates graduation year, role array, strings
POST	/api/resume/normalize	Optional cleanup of OCRia-nano-1 text to Resume JSON	Caps input at 12,000 chars; enforces strict JSON output
POST	/api/interviews	Start interview session	Validates role, difficulty, resume_json, generates Q1
GET	/api/interviews	List student's past & active interviews	Paginated summary list
GET	/api/interviews/{id}	Full interview state + turns + final report	Ownership check (user_id must match)
POST	/api/interviews/{id}/turns	Submit answer + SpeechMetrics, evaluate, get Q(n+1)	Validates transcript (10–8000 chars) & bounds on metrics
POST	/api/interviews/{id}/complete	Generate & persist Final Performance Report	Aggregates scores, calls Groq once for roadmap & summary
8. Security, Privacy & Reliability Controls
Zero Secret Exposure: GROQ_API_KEY, SUPABASE_SERVICE_ROLE_KEY, and FIREBASE_SERVICE_ACCOUNT_JSON exist exclusively in Render environment variables. Only public Firebase client config (NEXT_PUBLIC_FIREBASE_*) and backend base URL exist on Vercel.
Privacy by Edge Compute: Candidate webcam stream never leaves the browser; resume PDF files are parsed locally via OCRia-nano-1 WASM and never uploaded; raw audio never leaves the device.
Prompt Injection Defense: Parsed resume_json and answer_transcript are sanitized for control sequences, truncated to strict length limits, and wrapped in XML boundary tags (<candidate_resume>, <candidate_answer>) with explicit system instructions treating inner content strictly as untrusted data.
Input & State Validation: Pydantic enforces enum constraints on role, difficulty, pillar, score ranges (0–10), and rejects duplicate turn_index submissions or submissions to completed sessions.
Render Cold-Start UX: Frontend fires /api/health immediately on dashboard/setup mount and displays a transparent "Waking interview engine..." state only if cold start isn't finished by the time the user clicks Start.
9. Verification & Test Plan (Minimum 5+ Automated Test Cases)

We will build a comprehensive pytest backend suite (plus frontend worker/component checks) covering at least 8 concrete test cases:

ID	Test Case	Expected Result
T1	Auth Guard Enforcement	Requests to /api/interviews without or with invalid Firebase JWT return 401 Unauthorized.
T2	Cross-User Isolation	Student A requesting Student B's /api/interviews/{id} returns 403 Forbidden.
T3	Input Validation & Bounds	Empty/too-short transcript, invalid role/difficulty enum, or out-of-range SpeechMetrics returns 422 Unprocessable Entity.
T4	Structured AI Response Parsing	Mocked Groq response with malformed JSON or missing rubric keys triggers retry/repair and never crashes or leaks raw stack traces.
T5	Adaptive Pillar & Difficulty Progression	High score (>= 8) in Q1 escalates difficulty or advances pillar quota cleanly; low score (<= 4) adapts Q2 accordingly.
T6	Fluency & Ethical Rubric Scoring	Situational/ethical question returns populated ethical_correctness & ethical_assessment; SpeechMetrics with high stutters/long pauses lowers smoothness_and_confidence and surfaces delivery feedback.
T7	Final Report Generation & Idempotency	Completing an interview computes deterministic aggregate scores, generates structured preparation recommendations, and rejects extra turn submissions (409 Conflict).
T8	Groq Rate-Limit (429) Fallback	Simulated 429 RateLimitError on primary model automatically backs off and falls back to secondary Groq model cleanly.
10. Proposed Repository Structure
text
ai-interview-assistant/
├── frontend/                  # Next.js (App Router, TypeScript, Tailwind) -> Vercel
│   ├── src/
│   │   ├── app/               # Landing, Onboarding, Dashboard, Setup, Room, Report
│   │   ├── components/        # Reusable UI primitives, CameraPreview, TranscriptBox, RubricCard
│   │   ├── workers/           # ocr.worker.ts (OCRia-nano-1), stt.worker.ts (Moonshine/Whisper + VAD)
│   │   └── lib/               # Firebase client, API client, speech metrics calculator, types
│   └── package.json
├── backend/                   # FastAPI (Python 3.12) -> Render
│   ├── app/
│   │   ├── core/              # Config, Firebase Admin verifier, Supabase client
│   │   ├── schemas/           # Pydantic models (Profile, ResumeJSON, Evaluation, Report)
│   │   ├── services/          # Groq client (retry/fallback), prompt templates, scoring
│   │   └── routers/           # health, profile, resume, interviews
│   ├── tests/                 # Pytest suite (T1–T8+)
│   ├── requirements.txt
│   └── render.yaml
└── supabase/
    └── migrations/001_init.sql
11. Open Decisions Before Implementation
Interview Feedback Timing Mode: Would you like Coaching Mode (immediate score + sample answer after every question, great for learning) as the default, with a toggle for Realistic Exam Mode (all feedback revealed together in the Final Report)?
TTS Voice for Interviewer: Should the AI interviewer read questions aloud using the browser's built-in Web Speech Synthesis (window.speechSynthesis, zero API cost) with a mute toggle, or remain text-on-screen?
Resume Raw Text vs. Client-Only Normalization: Should /api/resume/normalize use one quick Groq call to turn OCRia-nano-1 output into clean JSON (recommended for messy PDFs), or keep normalization 100% regex/heuristic on-device?
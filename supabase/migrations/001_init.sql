CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  institution TEXT DEFAULT '',
  degree TEXT DEFAULT '',
  graduation_year INT,
  preferred_roles TEXT[] DEFAULT '{}',
  experience_level TEXT NOT NULL DEFAULT 'beginner' CHECK (experience_level IN ('beginner', 'intermediate', 'advanced')),
  bio TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS resume_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parsed_json JSONB NOT NULL,
  ocr_engine TEXT NOT NULL DEFAULT 'ocria-nano-1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_profile_id UUID REFERENCES resume_profiles(id) ON DELETE SET NULL,
  role TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  interests TEXT[] NOT NULL DEFAULT '{}',
  mode TEXT NOT NULL DEFAULT 'coaching' CHECK (mode IN ('coaching', 'exam')),
  total_questions INT NOT NULL CHECK (total_questions BETWEEN 3 AND 12),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  resume_snapshot JSONB NOT NULL DEFAULT '{}',
  final_report JSONB,
  overall_score NUMERIC(4,2),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS interview_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id UUID NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  turn_index INT NOT NULL,
  pillar TEXT NOT NULL CHECK (pillar IN ('resume', 'domain', 'teamwork', 'situational_ethics')),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  focus_topic TEXT NOT NULL DEFAULT '',
  question_text TEXT NOT NULL,
  answer_transcript TEXT,
  speech_metrics JSONB,
  evaluation JSONB,
  score NUMERIC(4,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (interview_id, turn_index)
);
CREATE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid);
CREATE INDEX IF NOT EXISTS idx_resume_profiles_user_id ON resume_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_interviews_user_id ON interviews(user_id);
CREATE INDEX IF NOT EXISTS idx_interview_turns_interview_id ON interview_turns(interview_id);

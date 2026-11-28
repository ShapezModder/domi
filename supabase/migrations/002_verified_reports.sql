CREATE TABLE IF NOT EXISTS verified_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_code TEXT UNIQUE NOT NULL,
  interview_id UUID UNIQUE NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  candidate_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  questions_answered INT NOT NULL DEFAULT 0,
  overall_score NUMERIC(4,2) NOT NULL DEFAULT 0,
  report_json JSONB NOT NULL,
  signature TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_verified_reports_code ON verified_reports(verification_code);
CREATE INDEX IF NOT EXISTS idx_verified_reports_interview_id ON verified_reports(interview_id);

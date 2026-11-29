ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'candidate' CHECK (account_type IN ('candidate', 'enterprise')),
  ADD COLUMN IF NOT EXISTS company_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_logo_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_website TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_industry TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_size TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS enterprise_onboarding_completed BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS enterprise_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_token TEXT UNIQUE NOT NULL,
  enterprise_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  candidate_name TEXT NOT NULL,
  candidate_email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  interests TEXT[] NOT NULL DEFAULT '{}',
  total_questions INT NOT NULL DEFAULT 6 CHECK (total_questions BETWEEN 3 AND 12),
  scheduled_at TIMESTAMPTZ NOT NULL,
  enforce_schedule BOOLEAN NOT NULL DEFAULT false,
  max_attempts INT NOT NULL DEFAULT 1 CHECK (max_attempts BETWEEN 1 AND 2),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE interviews
  ADD COLUMN IF NOT EXISTS invite_id UUID REFERENCES enterprise_invites(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS attempt_number INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS candidate_name TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_enterprise_invites_token ON enterprise_invites(invite_token);
CREATE INDEX IF NOT EXISTS idx_enterprise_invites_owner ON enterprise_invites(enterprise_user_id);
CREATE INDEX IF NOT EXISTS idx_interviews_invite_id ON interviews(invite_id);

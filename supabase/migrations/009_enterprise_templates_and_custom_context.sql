CREATE TABLE IF NOT EXISTS enterprise_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  interests TEXT[] NOT NULL DEFAULT '{}',
  total_questions INT NOT NULL DEFAULT 6 CHECK (total_questions BETWEEN 3 AND 12),
  max_attempts INT NOT NULL DEFAULT 1 CHECK (max_attempts BETWEEN 1 AND 2),
  session_prompt TEXT NOT NULL DEFAULT '',
  context_json JSONB NOT NULL DEFAULT '{}',
  context_file_names TEXT[] NOT NULL DEFAULT '{}',
  evaluate_candidate BOOLEAN NOT NULL DEFAULT true,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE enterprise_invites
  ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES enterprise_templates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS domain TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS session_prompt TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS context_json JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS context_file_names TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS evaluate_candidate BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE interviews
  ADD COLUMN IF NOT EXISTS domain TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS session_prompt TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS context_json JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS evaluate_candidate BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_enterprise_templates_owner ON enterprise_templates(enterprise_user_id);
CREATE INDEX IF NOT EXISTS idx_enterprise_invites_template_id ON enterprise_invites(template_id);

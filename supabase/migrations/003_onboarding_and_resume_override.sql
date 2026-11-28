ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE resume_profiles
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
DELETE FROM resume_profiles a
USING resume_profiles b
WHERE a.user_id = b.user_id
  AND a.created_at < b.created_at;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'resume_profiles_user_id_key'
  ) THEN
    ALTER TABLE resume_profiles ADD CONSTRAINT resume_profiles_user_id_key UNIQUE (user_id);
  END IF;
END $$;

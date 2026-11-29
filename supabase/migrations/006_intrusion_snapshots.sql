ALTER TABLE interviews
  ADD COLUMN IF NOT EXISTS proctoring_captures JSONB NOT NULL DEFAULT '[]';
ALTER TABLE proctoring_events
  ADD COLUMN IF NOT EXISTS snapshot_url TEXT NOT NULL DEFAULT '';
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('proctor-snapshots', 'proctor-snapshots', true, 102400, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
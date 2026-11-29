ALTER TABLE interviews
  ADD COLUMN IF NOT EXISTS proctoring_summary JSONB NOT NULL DEFAULT '{}';
ALTER TABLE interview_turns
  ADD COLUMN IF NOT EXISTS authenticity JSONB,
  ADD COLUMN IF NOT EXISTS proctoring_snapshot JSONB;
CREATE TABLE IF NOT EXISTS proctoring_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id UUID NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  turn_index INT NOT NULL DEFAULT 0,
  event_type TEXT NOT NULL CHECK (event_type IN ('look_away', 'head_turn', 'device_detected', 'multiple_faces', 'no_face', 'tab_switch', 'clipboard_paste', 'fullscreen_exit', 'screen_overlay')),
  severity TEXT NOT NULL DEFAULT 'low' CHECK (severity IN ('low', 'medium', 'high')),
  confidence NUMERIC(4,3) NOT NULL DEFAULT 1.0,
  detail TEXT NOT NULL DEFAULT '',
  metrics JSONB NOT NULL DEFAULT '{}',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proctoring_events_interview_id ON proctoring_events(interview_id, occurred_at);

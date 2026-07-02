-- Migration: create scan_feedback table for user labels/feedback
CREATE TABLE IF NOT EXISTS scan_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid REFERENCES url_scans(id) ON DELETE SET NULL,
  url text NOT NULL,
  reported_label text NOT NULL, -- 'false_positive' | 'false_negative' | 'correct' | 'other'
  comment text,
  created_at timestamptz DEFAULT now(),
  user_agent text
);

CREATE INDEX IF NOT EXISTS idx_scan_feedback_scan_id ON scan_feedback(scan_id);

ALTER TABLE scan_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public insert feedback"
  ON scan_feedback FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow public read feedback"
  ON scan_feedback FOR SELECT
  TO anon, authenticated
  USING (true);

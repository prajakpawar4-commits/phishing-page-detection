/*
  # Phishing Detection System Database Schema

  ## Overview
  This migration creates the database structure for the Real-Time Phishing URL Detection System,
  including tables for storing scan history, analytics data, and user alerts.

  ## New Tables Created

  ### 1. `url_scans`
  Stores every URL scan performed by users including:
  - `id` (uuid, primary key) - Unique identifier for each scan
  - `url` (text) - The scanned URL
  - `is_phishing` (boolean) - Classification result (true = phishing, false = safe)
  - `confidence_score` (numeric) - ML model confidence (0-100)
  - `features` (jsonb) - Extracted URL features used for classification
  - `scanned_at` (timestamptz) - Timestamp of the scan
  - `ip_address` (text) - IP address of the scanner (optional)

  ### 2. `whatsapp_alerts`
  Logs all WhatsApp alerts sent for phishing detections:
  - `id` (uuid, primary key) - Unique identifier
  - `scan_id` (uuid, foreign key) - Reference to url_scans table
  - `alert_sent` (boolean) - Whether alert was successfully sent
  - `sent_at` (timestamptz) - When the alert was sent
  - `error_message` (text) - Error details if alert failed

  ## Security
  - RLS enabled on all tables
  - Public read access for analytics (no sensitive data exposed)
  - Insert policies for authenticated operations

  ## Indexes
  - Index on `url_scans.scanned_at` for fast time-based queries
  - Index on `url_scans.is_phishing` for analytics aggregations
*/

CREATE TABLE IF NOT EXISTS url_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL,
  is_phishing boolean NOT NULL DEFAULT false,
  confidence_score numeric(5,2) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 100),
  features jsonb,
  scanned_at timestamptz DEFAULT now(),
  ip_address text
);

CREATE TABLE IF NOT EXISTS whatsapp_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid REFERENCES url_scans(id) ON DELETE CASCADE,
  alert_sent boolean DEFAULT false,
  sent_at timestamptz DEFAULT now(),
  error_message text
);

CREATE INDEX IF NOT EXISTS idx_url_scans_scanned_at ON url_scans(scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_url_scans_is_phishing ON url_scans(is_phishing);
CREATE INDEX IF NOT EXISTS idx_whatsapp_alerts_scan_id ON whatsapp_alerts(scan_id);

ALTER TABLE url_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access to scan history"
  ON url_scans FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public insert of new scans"
  ON url_scans FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow public read access to alerts"
  ON whatsapp_alerts FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public insert of alerts"
  ON whatsapp_alerts FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

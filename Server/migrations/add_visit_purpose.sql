-- =======================================================
-- Migration: Add visit_purpose to patients table
-- Purpose: Distinguish Consultation vs Service-Only visits
-- =======================================================

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS visit_purpose VARCHAR(20) NOT NULL DEFAULT 'consultation'
  AFTER visit_type;

-- =======================================================
-- Migration: Add vital_status to patients table
-- Purpose: Track patient triage / queue priority ('normal', 'urgent', 'critical')
--          so critical & urgent patients advance ahead of regular waiting patients.
-- =======================================================

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS vital_status ENUM('normal', 'urgent', 'critical') NOT NULL DEFAULT 'normal'
  AFTER status;

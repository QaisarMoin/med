-- =======================================================
-- Migration: Add previous_visit_date to patients table
-- Purpose: Support historical/previous patient registration
-- Date: 2026-10-02
-- =======================================================

-- Add previous_visit_date (optional, separate from date_of_birth)
ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS previous_visit_date DATE NULL DEFAULT NULL
  AFTER date_of_birth;

-- Add patient_clinic_type to track patient specialty type
ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS patient_clinic_type VARCHAR(100) NULL DEFAULT NULL
  AFTER previous_visit_date;

-- Note: 'historical' is used as a new status value in patients.status (VARCHAR)
-- No schema change needed for status column.

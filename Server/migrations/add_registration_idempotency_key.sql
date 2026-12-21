-- =======================================================
-- Migration: Add registration_idempotency_key to patients table
-- Purpose: Prevent duplicate patient + service-bill creation on retries/double-submit
-- =======================================================

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS registration_idempotency_key VARCHAR(64) NULL
  AFTER patient_code;

ALTER TABLE patients
  ADD UNIQUE INDEX IF NOT EXISTS uq_patients_clinic_reg_idem
  (clinic_id, registration_idempotency_key);

-- =======================================================
-- Migration: Add height_cm to patients table
-- Purpose: Store optional patient height (1 - 250 cm) from registration
-- =======================================================

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS height_cm DECIMAL(5,2) NULL DEFAULT NULL
  AFTER head_circumference_cm;


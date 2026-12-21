-- ============================================================================
-- Migration: Extend clinic_medicines with Generic/Salt Name, Type, Strength,
--            Category, Manufacturer & Generic lookup index
-- Safe to run once in MySQL / phpMyAdmin (run migrate_medicine_catalog.js
-- if you need an idempotent runner that skips already-existing columns).
-- ============================================================================

ALTER TABLE clinic_medicines
  ADD COLUMN generic_name VARCHAR(255) NOT NULL DEFAULT '' AFTER name,
  ADD COLUMN medicine_type ENUM('Tablet','Syrup','Injection','Capsule','Ointment','Drops','Powder','Inhaler','Other') DEFAULT 'Tablet' AFTER generic_name,
  ADD COLUMN strength VARCHAR(100) DEFAULT NULL AFTER medicine_type,
  ADD COLUMN category ENUM('OTC','Prescription Required') DEFAULT 'Prescription Required' AFTER strength,
  ADD COLUMN manufacturer VARCHAR(255) DEFAULT NULL AFTER category;

CREATE INDEX idx_clinic_medicines_generic ON clinic_medicines(clinic_id, generic_name);

-- ============================================================================
-- Soft Delete Migration (patients, consultations, patient_audit)
-- Safe to run on production MariaDB / MySQL (phpMyAdmin SQL tab)
-- ============================================================================

-- 1. Add soft-delete columns, FK, and composite indexes to `patients`
ALTER TABLE `patients`
  ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN `deleted_at` DATETIME DEFAULT NULL,
  ADD COLUMN `deleted_by` INT DEFAULT NULL,
  ADD INDEX `idx_patients_clinic_deleted` (`clinic_id`, `is_deleted`),
  ADD INDEX `idx_patients_code_deleted` (`patient_code`, `is_deleted`),
  ADD CONSTRAINT `fk_patients_deleted_by`
    FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL;

-- 2. Add soft-delete columns, FK, and composite index to `consultations`
ALTER TABLE `consultations`
  ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN `deleted_at` DATETIME DEFAULT NULL,
  ADD COLUMN `deleted_by` INT DEFAULT NULL,
  ADD INDEX `idx_consultations_patient_deleted` (`patient_id`, `is_deleted`),
  ADD CONSTRAINT `fk_consultations_deleted_by`
    FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL;

-- 3. Extend `patient_audit` with 'RESTORED' action_type + indexed `target_patient_id` FK
ALTER TABLE `patient_audit`
  ADD COLUMN `target_patient_id` INT DEFAULT NULL AFTER `patient_id`,
  MODIFY COLUMN `action_type` ENUM('VIEWED', 'LIST_VIEWED', 'CREATED', 'UPDATED', 'DELETED', 'RESTORED') NOT NULL,
  ADD INDEX `idx_audit_target_patient` (`target_patient_id`),
  ADD CONSTRAINT `fk_audit_target_patient`
    FOREIGN KEY (`target_patient_id`) REFERENCES `patients`(`id`) ON DELETE SET NULL;

-- Backfill target_patient_id for existing single-ID numeric audit rows (optional)
UPDATE `patient_audit`
SET `target_patient_id` = CAST(`patient_id` AS UNSIGNED)
WHERE `patient_id` REGEXP '^[0-9]+$'
  AND `target_patient_id` IS NULL
  AND CAST(`patient_id` AS UNSIGNED) IN (SELECT `id` FROM `patients`);

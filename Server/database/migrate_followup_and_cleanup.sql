-- ============================================================================
-- Phase 1 Migration: Dead Index Cleanup, Safe FK Restrict & Follow-Up Columns
-- Safe to run on production MariaDB / MySQL (phpMyAdmin SQL tab)
-- ============================================================================

-- 1. Drop dead encrypted-column indexes on `patients`
ALTER TABLE `patients`
  DROP INDEX `idx_patient_name`,
  DROP INDEX `idx_patient_phone`;

-- 2. Replace `ON DELETE CASCADE` with `ON DELETE RESTRICT` on `consultations.patient_id`
--    (Split into two ALTER statements with a dedicated constraint name to avoid MariaDB errno 121)
ALTER TABLE `consultations`
  DROP FOREIGN KEY `consultations_ibfk_1`;

ALTER TABLE `consultations`
  ADD CONSTRAINT `fk_consultations_patient`
    FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE RESTRICT;

-- 3. Add structured follow-up reminder columns + composite index on `consultations`
--    (Preserves existing `follow_up_days` VARCHAR column for free-text flexibility)
ALTER TABLE `consultations`
  ADD COLUMN `follow_up_value` INT DEFAULT NULL AFTER `follow_up_days`,
  ADD COLUMN `follow_up_unit` ENUM('days','weeks','months') DEFAULT NULL AFTER `follow_up_value`,
  ADD COLUMN `follow_up_date` DATE DEFAULT NULL AFTER `follow_up_unit`,
  ADD COLUMN `follow_up_reminder_sent` TINYINT(1) NOT NULL DEFAULT 0 AFTER `follow_up_date`,
  ADD INDEX `idx_consultations_followup_reminder` (`follow_up_date`, `follow_up_reminder_sent`, `follow_up_status`);

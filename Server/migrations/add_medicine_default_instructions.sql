-- ============================================================================
-- Migration: Add default_instructions column to clinic_medicines
-- Idempotent: safe to run in live phpMyAdmin / MySQL / MariaDB without errors
-- ============================================================================

SET @col_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'clinic_medicines'
    AND COLUMN_NAME = 'default_instructions'
);

SET @ddl := IF(
  @col_exists = 0,
  'ALTER TABLE clinic_medicines ADD COLUMN default_instructions TEXT DEFAULT NULL AFTER default_food_relation',
  'SELECT ''default_instructions column already exists'' AS info'
);

PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

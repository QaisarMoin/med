/**
 * Migration Script: Billing Audit & Column Verification
 *
 * Ensures:
 * 1. `clinic_services.doctor_id` exists (with index/FK if missing)
 * 2. `bill_items.doctor_id` exists (with FK if missing)
 * 3. `billing_audit` table exists for bill/payment/cancel/service audit logging
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { executeQuery, pool } = require('../config/db');

async function runMigration() {
  console.log('--- STARTING MIGRATION: Billing Audit & Doctor Column Verification ---');
  try {
    // 1. Verify clinic_services.doctor_id
    const csCols = await executeQuery('SHOW COLUMNS FROM clinic_services');
    const csColNames = new Set(csCols.map((c) => c.Field));
    if (!csColNames.has('doctor_id')) {
      console.log('➕ Adding `doctor_id` to `clinic_services`...');
      await executeQuery(
        'ALTER TABLE `clinic_services` ADD COLUMN `doctor_id` INT NULL AFTER `clinic_id`, ADD CONSTRAINT `fk_cs_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users`(`id`)'
      );
      console.log('✅ Added `clinic_services.doctor_id`.');
    } else {
      console.log('ℹ️ `clinic_services.doctor_id` already exists.');
    }

    // 2. Verify bill_items.doctor_id
    const biCols = await executeQuery('SHOW COLUMNS FROM bill_items');
    const biColNames = new Set(biCols.map((c) => c.Field));
    if (!biColNames.has('doctor_id')) {
      console.log('➕ Adding `doctor_id` to `bill_items`...');
      await executeQuery(
        'ALTER TABLE `bill_items` ADD COLUMN `doctor_id` INT NULL AFTER `service_id`, ADD CONSTRAINT `fk_bi_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users`(`id`)'
      );
      console.log('✅ Added `bill_items.doctor_id`.');
    } else {
      console.log('ℹ️ `bill_items.doctor_id` already exists.');
    }

    // 3. Create billing_audit table
    await executeQuery(`
      CREATE TABLE IF NOT EXISTS billing_audit (
        id INT AUTO_INCREMENT PRIMARY KEY,
        clinic_id INT NOT NULL,
        entity_type ENUM('BILL', 'SERVICE') NOT NULL,
        entity_id INT NOT NULL,
        action_type ENUM(
          'BILL_CREATED',
          'PAYMENT_ADDED',
          'BILL_CANCELLED',
          'SERVICE_CREATED',
          'SERVICE_UPDATED',
          'SERVICE_DELETED'
        ) NOT NULL,
        user_id INT NOT NULL,
        details JSON NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_billing_audit_clinic (clinic_id),
        INDEX idx_billing_audit_entity (entity_type, entity_id),
        INDEX idx_billing_audit_date (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Table `billing_audit` verified/created.');

    console.log('--- MIGRATION COMPLETED SUCCESSFULLY ---');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runMigration();


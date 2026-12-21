/**
 * Migration Script: Clinic Notification Settings
 *
 * Adds clinic-wise notification toggle columns to `clinics`:
 * 1. `email_notifications_enabled` TINYINT(1) NOT NULL DEFAULT 1
 * 2. `whatsapp_notifications_enabled` TINYINT(1) NOT NULL DEFAULT 1
 *
 * Existing clinics default to 1 (enabled), preserving current behavior.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { executeQuery, pool } = require('../config/db');

async function runMigration() {
  console.log('--- STARTING MIGRATION: Clinic Notification Settings ---');
  try {
    const cols = await executeQuery('SHOW COLUMNS FROM clinics');
    const colNames = new Set(cols.map((c) => c.Field));

    if (!colNames.has('email_notifications_enabled')) {
      console.log('➕ Adding `email_notifications_enabled` to `clinics`...');
      await executeQuery(
        'ALTER TABLE `clinics` ADD COLUMN `email_notifications_enabled` TINYINT(1) NOT NULL DEFAULT 1 AFTER `show_history_portal_qr_on_rx`'
      );
      console.log('✅ Added `clinics.email_notifications_enabled`.');
    } else {
      console.log('ℹ️ `clinics.email_notifications_enabled` already exists.');
    }

    if (!colNames.has('whatsapp_notifications_enabled')) {
      console.log('➕ Adding `whatsapp_notifications_enabled` to `clinics`...');
      await executeQuery(
        'ALTER TABLE `clinics` ADD COLUMN `whatsapp_notifications_enabled` TINYINT(1) NOT NULL DEFAULT 1 AFTER `email_notifications_enabled`'
      );
      console.log('✅ Added `clinics.whatsapp_notifications_enabled`.');
    } else {
      console.log('ℹ️ `clinics.whatsapp_notifications_enabled` already exists.');
    }

    console.log('--- MIGRATION COMPLETED SUCCESSFULLY ---');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runMigration();


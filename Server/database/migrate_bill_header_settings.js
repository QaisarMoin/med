/**
 * Migration Script: Clinic Bill Print Header Settings
 *
 * Adds independent billing receipt print columns to `clinics`:
 * 1. `bill_header_image` VARCHAR(255) NULL
 * 2. `bill_header_mode` ENUM('with_header','without_header') NOT NULL DEFAULT 'with_header'
 * 3. `bill_header_height` INT NULL (mm blank space for without_header)
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { executeQuery, pool } = require('../config/db');

async function runMigration() {
  console.log('--- STARTING MIGRATION: Clinic Bill Print Header Settings ---');
  try {
    const cols = await executeQuery('SHOW COLUMNS FROM clinics');
    const colNames = new Set(cols.map((c) => c.Field));

    if (!colNames.has('bill_header_image')) {
      console.log('➕ Adding `bill_header_image` to `clinics`...');
      await executeQuery(
        'ALTER TABLE `clinics` ADD COLUMN `bill_header_image` VARCHAR(255) NULL AFTER `footer_image`'
      );
      console.log('✅ Added `clinics.bill_header_image`.');
    } else {
      console.log('ℹ️ `clinics.bill_header_image` already exists.');
    }

    if (!colNames.has('bill_header_mode')) {
      console.log('➕ Adding `bill_header_mode` to `clinics`...');
      await executeQuery(
        "ALTER TABLE `clinics` ADD COLUMN `bill_header_mode` ENUM('with_header','without_header') NOT NULL DEFAULT 'with_header' AFTER `bill_header_image`"
      );
      console.log('✅ Added `clinics.bill_header_mode`.');
    } else {
      console.log('ℹ️ `clinics.bill_header_mode` already exists.');
    }

    if (!colNames.has('bill_header_height')) {
      console.log('➕ Adding `bill_header_height` to `clinics`...');
      await executeQuery(
        'ALTER TABLE `clinics` ADD COLUMN `bill_header_height` INT NULL AFTER `bill_header_mode`'
      );
      console.log('✅ Added `clinics.bill_header_height`.');
    } else {
      console.log('ℹ️ `clinics.bill_header_height` already exists.');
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


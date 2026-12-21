/**
 * Migration Script: Billing Phase 1 Schema Extensions (Idempotent)
 *
 * Adds:
 * 1. `bills`: revision_count, revised_at, revised_by, bill_type, opd_patient_id, idempotency_key
 *    + UNIQUE(opd_patient_id), UNIQUE(clinic_id, idempotency_key), INDEX(clinic_id, patient_code)
 * 2. `bill_items`: gst_percent, gst_amount + backfill from clinic_services
 * 3. `billing_audit`: extend action_type ENUM with 'BILL_REVISED', 'ITEMS_ADDED'
 * 4. `patients`: opd_bill_id + INDEX(opd_bill_id) + FK -> bills(id) ON DELETE SET NULL
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { executeQuery, pool } = require('../config/db');

async function getColumnSet(tableName) {
  const cols = await executeQuery(`SHOW COLUMNS FROM \`${tableName}\``);
  return {
    rows: cols,
    names: new Set(cols.map((c) => c.Field)),
  };
}

async function getIndexSet(tableName) {
  const idxs = await executeQuery(`SHOW INDEX FROM \`${tableName}\``);
  return new Set(idxs.map((i) => i.Key_name));
}

async function runMigration() {
  console.log('--- STARTING MIGRATION: Billing Phase 1 Schema ---');
  try {
    // 1. `bills` columns & indexes
    const billsCols = await getColumnSet('bills');
    const billAlterSpecs = [
      ['revision_count', 'ADD COLUMN `revision_count` INT NOT NULL DEFAULT 0 AFTER `status`'],
      ['revised_at', 'ADD COLUMN `revised_at` DATETIME NULL AFTER `revision_count`'],
      ['revised_by', 'ADD COLUMN `revised_by` INT NULL AFTER `revised_at`'],
      ['bill_type', "ADD COLUMN `bill_type` ENUM('OPD','SERVICE') NOT NULL DEFAULT 'SERVICE' AFTER `revised_by`"],
      ['opd_patient_id', 'ADD COLUMN `opd_patient_id` INT NULL AFTER `bill_type`'],
      ['idempotency_key', 'ADD COLUMN `idempotency_key` VARCHAR(64) NULL AFTER `opd_patient_id`'],
    ];

    for (const [colName, ddl] of billAlterSpecs) {
      if (!billsCols.names.has(colName)) {
        console.log(`➕ Adding \`bills.${colName}\`...`);
        await executeQuery(`ALTER TABLE \`bills\` ${ddl}`);
      } else {
        console.log(`ℹ️ \`bills.${colName}\` already exists.`);
      }
    }

    const billsIndexes = await getIndexSet('bills');
    const billIndexSpecs = [
      ['uq_bills_opd_patient', 'CREATE UNIQUE INDEX `uq_bills_opd_patient` ON `bills` (`opd_patient_id`)'],
      ['uq_clinic_idempotency', 'CREATE UNIQUE INDEX `uq_clinic_idempotency` ON `bills` (`clinic_id`, `idempotency_key`)'],
      ['idx_clinic_patient_code', 'CREATE INDEX `idx_clinic_patient_code` ON `bills` (`clinic_id`, `patient_code`)'],
    ];
    for (const [idxName, ddl] of billIndexSpecs) {
      if (!billsIndexes.has(idxName)) {
        console.log(`➕ Creating index \`${idxName}\` on \`bills\`...`);
        await executeQuery(ddl);
      } else {
        console.log(`ℹ️ Index \`${idxName}\` on \`bills\` already exists.`);
      }
    }

    // 2. `bill_items` GST snapshot columns & backfill
    const biCols = await getColumnSet('bill_items');
    let addedBiGst = false;
    if (!biCols.names.has('gst_percent')) {
      console.log('➕ Adding `bill_items.gst_percent`...');
      await executeQuery('ALTER TABLE `bill_items` ADD COLUMN `gst_percent` DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER `net_price`');
      addedBiGst = true;
    } else {
      console.log('ℹ️ `bill_items.gst_percent` already exists.');
    }

    if (!biCols.names.has('gst_amount')) {
      console.log('➕ Adding `bill_items.gst_amount`...');
      await executeQuery('ALTER TABLE `bill_items` ADD COLUMN `gst_amount` DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER `gst_percent`');
      addedBiGst = true;
    } else {
      console.log('ℹ️ `bill_items.gst_amount` already exists.');
    }

    if (addedBiGst) {
      console.log('🔄 Backfilling `bill_items.gst_percent` and `gst_amount` from `clinic_services`...');
      const backfillRes = await executeQuery(`
        UPDATE \`bill_items\` bi
        JOIN \`clinic_services\` cs ON bi.service_id = cs.id
        SET bi.gst_percent = COALESCE(cs.gst_percent, 0),
            bi.gst_amount = ROUND(bi.net_price * COALESCE(cs.gst_percent, 0) / 100, 2)
        WHERE bi.service_id IS NOT NULL
      `);
      console.log(`✅ Backfilled ${backfillRes.affectedRows || 0} row(s) in \`bill_items\`.`);
    }

    // 3. `billing_audit` action_type ENUM
    const baCols = await getColumnSet('billing_audit');
    const actionCol = baCols.rows.find((c) => c.Field === 'action_type');
    const actionTypeDef = String(actionCol?.Type || '');
    if (!actionTypeDef.includes("'BILL_REVISED'") || !actionTypeDef.includes("'ITEMS_ADDED'")) {
      console.log("➕ Extending `billing_audit.action_type` ENUM with 'BILL_REVISED', 'ITEMS_ADDED'...");
      await executeQuery(`
        ALTER TABLE \`billing_audit\`
        MODIFY COLUMN \`action_type\` ENUM(
          'BILL_CREATED',
          'PAYMENT_ADDED',
          'BILL_CANCELLED',
          'SERVICE_CREATED',
          'SERVICE_UPDATED',
          'SERVICE_DELETED',
          'BILL_REVISED',
          'ITEMS_ADDED'
        ) NOT NULL
      `);
    } else {
      console.log('ℹ️ `billing_audit.action_type` ENUM already includes BILL_REVISED and ITEMS_ADDED.');
    }

    // 4. `patients.opd_bill_id` + index + FK
    const patCols = await getColumnSet('patients');
    if (!patCols.names.has('opd_bill_id')) {
      console.log('➕ Adding `patients.opd_bill_id`...');
      await executeQuery('ALTER TABLE `patients` ADD COLUMN `opd_bill_id` INT NULL AFTER `consultation_fees`');
    } else {
      console.log('ℹ️ `patients.opd_bill_id` already exists.');
    }

    const patIndexes = await getIndexSet('patients');
    if (!patIndexes.has('idx_patients_opd_bill')) {
      console.log('➕ Creating index `idx_patients_opd_bill` on `patients`...');
      await executeQuery('CREATE INDEX `idx_patients_opd_bill` ON `patients` (`opd_bill_id`)');
    } else {
      console.log('ℹ️ Index `idx_patients_opd_bill` already exists.');
    }

    const fkRows = await executeQuery(
      `SELECT CONSTRAINT_NAME
       FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'patients'
         AND CONSTRAINT_TYPE = 'FOREIGN KEY'
         AND CONSTRAINT_NAME = 'fk_patients_opd_bill'`
    );
    if (!fkRows || fkRows.length === 0) {
      console.log('➕ Adding FK `fk_patients_opd_bill` on `patients(opd_bill_id)`...');
      await executeQuery(
        'ALTER TABLE `patients` ADD CONSTRAINT `fk_patients_opd_bill` FOREIGN KEY (`opd_bill_id`) REFERENCES `bills`(`id`) ON DELETE SET NULL'
      );
    } else {
      console.log('ℹ️ FK `fk_patients_opd_bill` already exists.');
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


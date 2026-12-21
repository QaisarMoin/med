const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

/**
 * Idempotent migration script for soft-delete support on `patients`, `consultations`, and `patient_audit`.
 * Usage: node Server/database/migrate_soft_delete.js
 */
async function runMigration() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'audio_doctor'
  });

  console.log(`Connected to database: ${process.env.DB_NAME || 'audio_doctor'}`);

  const ensureColumnsAndIndexes = async (table, colDefs, indexDefs, fkDefs) => {
    const [cols] = await connection.query(`SHOW COLUMNS FROM \`${table}\``);
    const existingCols = new Set(cols.map(r => r.Field));
    for (const [col, sql] of colDefs) {
      if (!existingCols.has(col)) {
        console.log(`Adding ${col} to ${table}...`);
        await connection.query(sql);
      }
    }

    const [indexes] = await connection.query(`SHOW INDEX FROM \`${table}\``);
    const existingIdx = new Set(indexes.map(r => r.Key_name));
    for (const [idxName, sql] of indexDefs) {
      if (!existingIdx.has(idxName)) {
        console.log(`Adding index ${idxName} to ${table}...`);
        await connection.query(sql);
      }
    }

    const [fks] = await connection.query(
      `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
      [table]
    );
    const existingFks = new Set(fks.map(r => r.CONSTRAINT_NAME));
    for (const [fkName, sql] of fkDefs) {
      if (!existingFks.has(fkName)) {
        console.log(`Adding FK ${fkName} to ${table}...`);
        await connection.query(sql);
      }
    }
  };

  try {
    await ensureColumnsAndIndexes(
      'patients',
      [
        ['is_deleted', 'ALTER TABLE `patients` ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0'],
        ['deleted_at', 'ALTER TABLE `patients` ADD COLUMN `deleted_at` DATETIME DEFAULT NULL'],
        ['deleted_by', 'ALTER TABLE `patients` ADD COLUMN `deleted_by` INT DEFAULT NULL'],
      ],
      [
        ['idx_patients_clinic_deleted', 'ALTER TABLE `patients` ADD INDEX `idx_patients_clinic_deleted` (`clinic_id`, `is_deleted`)'],
        ['idx_patients_code_deleted', 'ALTER TABLE `patients` ADD INDEX `idx_patients_code_deleted` (`patient_code`, `is_deleted`)'],
      ],
      [
        ['fk_patients_deleted_by', 'ALTER TABLE `patients` ADD CONSTRAINT `fk_patients_deleted_by` FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL'],
      ]
    );

    await ensureColumnsAndIndexes(
      'consultations',
      [
        ['is_deleted', 'ALTER TABLE `consultations` ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0'],
        ['deleted_at', 'ALTER TABLE `consultations` ADD COLUMN `deleted_at` DATETIME DEFAULT NULL'],
        ['deleted_by', 'ALTER TABLE `consultations` ADD COLUMN `deleted_by` INT DEFAULT NULL'],
      ],
      [
        ['idx_consultations_patient_deleted', 'ALTER TABLE `consultations` ADD INDEX `idx_consultations_patient_deleted` (`patient_id`, `is_deleted`)'],
      ],
      [
        ['fk_consultations_deleted_by', 'ALTER TABLE `consultations` ADD CONSTRAINT `fk_consultations_deleted_by` FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL'],
      ]
    );

    await ensureColumnsAndIndexes(
      'patient_audit',
      [
        ['target_patient_id', 'ALTER TABLE `patient_audit` ADD COLUMN `target_patient_id` INT DEFAULT NULL AFTER `patient_id`'],
      ],
      [
        ['idx_audit_target_patient', 'ALTER TABLE `patient_audit` ADD INDEX `idx_audit_target_patient` (`target_patient_id`)'],
      ],
      [
        ['fk_audit_target_patient', 'ALTER TABLE `patient_audit` ADD CONSTRAINT `fk_audit_target_patient` FOREIGN KEY (`target_patient_id`) REFERENCES `patients`(`id`) ON DELETE SET NULL'],
      ]
    );

    const [auditCols] = await connection.query("SHOW COLUMNS FROM `patient_audit` LIKE 'action_type'");
    const actionTypeDef = String(auditCols[0]?.Type || '');
    if (!actionTypeDef.includes('RESTORED')) {
      console.log("Updating patient_audit.action_type ENUM to include 'RESTORED'...");
      await connection.query(
        "ALTER TABLE `patient_audit` MODIFY COLUMN `action_type` ENUM('VIEWED', 'LIST_VIEWED', 'CREATED', 'UPDATED', 'DELETED', 'RESTORED') NOT NULL"
      );
    }

    console.log('✅ Soft delete migration completed successfully!');
  } catch (err) {
    console.error('❌ Soft delete migration failed:', err);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

runMigration();

const { executeQuery, pool } = require('../config/db');

async function runMigration() {
  console.log('--- STARTING MIGRATION: Future Appointment Feature ---');
  try {
    // 1. Check existing columns in patients table
    const cols = await executeQuery('SHOW COLUMNS FROM patients');
    const colMap = new Map(cols.map(c => [c.Field, c]));

    // Check appointment_date column
    if (!colMap.has('appointment_date')) {
      console.log('Adding column `appointment_date` to `patients` table...');
      await executeQuery(
        'ALTER TABLE `patients` ADD COLUMN `appointment_date` DATE DEFAULT NULL AFTER `date_of_birth`'
      );
      console.log('✅ Column `appointment_date` added successfully.');
    } else {
      console.log('ℹ️ Column `appointment_date` already exists in `patients` table.');
    }

    // 2. Check status ENUM definition
    const statusCol = colMap.get('status');
    const currentStatusType = statusCol ? statusCol.Type : '';
    console.log('Current status definition:', currentStatusType);

    if (!currentStatusType.includes("'scheduled'")) {
      console.log("Adding 'scheduled' to `status` ENUM...");
      await executeQuery(
        "ALTER TABLE `patients` MODIFY COLUMN `status` ENUM('in','in progress','hold','completed','cancelled','historical','scheduled') DEFAULT 'in'"
      );
      console.log("✅ `status` ENUM modified to include 'scheduled'.");
    } else {
      console.log("ℹ️ `status` ENUM already includes 'scheduled'.");
    }

    // 3. Backfill appointment_date for existing rows where null
    const updateResult = await executeQuery(
      'UPDATE `patients` SET `appointment_date` = DATE(`created_at`) WHERE `appointment_date` IS NULL'
    );
    console.log(`✅ Backfilled appointment_date for ${updateResult.affectedRows || 0} existing records.`);

    // 4. Verify final schema
    const updatedCols = await executeQuery("SHOW COLUMNS FROM patients WHERE Field IN ('appointment_date', 'status')");
    console.log('--- VERIFICATION ---');
    updatedCols.forEach(c => console.log(`${c.Field}: Type=${c.Type}, Null=${c.Null}, Default=${c.Default}`));

    console.log('--- MIGRATION COMPLETED SUCCESSFULLY ---');
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigration();


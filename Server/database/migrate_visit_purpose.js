const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

async function runMigration() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'dilkeris_medbrainix'
  });

  try {
    const [columns] = await connection.query("SHOW COLUMNS FROM patients LIKE 'visit_purpose'");
    if (columns.length === 0) {
      console.log('Adding patients.visit_purpose...');
      await connection.query(
        "ALTER TABLE `patients` ADD COLUMN `visit_purpose` VARCHAR(20) NOT NULL DEFAULT 'consultation' AFTER `visit_type`"
      );
      console.log('Added patients.visit_purpose successfully.');
    } else {
      console.log('Column patients.visit_purpose already exists, skipping.');
    }
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  runMigration().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}

module.exports = { runMigration };

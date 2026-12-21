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

  console.log(`Connected to database: ${process.env.DB_NAME || 'dilkeris_medbrainix'}`);

  try {
    const [columns] = await connection.query('SHOW COLUMNS FROM clinic_services');
    const existingColumns = new Set(columns.map((column) => column.Field));

    if (!existingColumns.has('priority')) {
      console.log('Adding clinic_services.priority...');
      await connection.query(
        "ALTER TABLE `clinic_services` ADD COLUMN `priority` ENUM('none','1-High','2-Medium','3-Low') NOT NULL DEFAULT 'none' AFTER `category`"
      );
    } else {
      console.log('Column clinic_services.priority already exists, skipping.');
    }

    console.log('Clinic service priority migration completed successfully.');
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

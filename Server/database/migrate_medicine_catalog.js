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
    const [cols] = await connection.query('SHOW COLUMNS FROM clinic_medicines');
    const existingCols = new Set(cols.map((r) => r.Field));

    const columnAlters = [
      {
        name: 'generic_name',
        sql: "ALTER TABLE `clinic_medicines` ADD COLUMN `generic_name` VARCHAR(255) NOT NULL DEFAULT '' AFTER `name`"
      },
      {
        name: 'medicine_type',
        sql: "ALTER TABLE `clinic_medicines` ADD COLUMN `medicine_type` ENUM('Tablet','Syrup','Injection','Capsule','Cream','Ointment','Drops','Powder','Inhaler','Other') DEFAULT 'Tablet' AFTER `generic_name`"
      },
      {
        name: 'strength',
        sql: 'ALTER TABLE `clinic_medicines` ADD COLUMN `strength` VARCHAR(100) DEFAULT NULL AFTER `medicine_type`'
      },
      {
        name: 'category',
        sql: "ALTER TABLE `clinic_medicines` ADD COLUMN `category` ENUM('OTC','Prescription Required') DEFAULT 'Prescription Required' AFTER `strength`"
      },
      {
        name: 'manufacturer',
        sql: 'ALTER TABLE `clinic_medicines` ADD COLUMN `manufacturer` VARCHAR(255) DEFAULT NULL AFTER `category`'
      }
    ];

    for (const col of columnAlters) {
      if (!existingCols.has(col.name)) {
        console.log(`Adding clinic_medicines.${col.name}...`);
        await connection.query(col.sql);
      } else {
        console.log(`Column clinic_medicines.${col.name} already exists, skipping.`);
      }
    }

    const medicineTypeColumn = cols.find((column) => column.Field === 'medicine_type');
    if (medicineTypeColumn && !String(medicineTypeColumn.Type || '').includes("'Cream'")) {
      console.log('Adding Cream to clinic_medicines.medicine_type...');
      await connection.query(
        "ALTER TABLE `clinic_medicines` MODIFY COLUMN `medicine_type` ENUM('Tablet','Syrup','Injection','Capsule','Cream','Ointment','Drops','Powder','Inhaler','Other') DEFAULT 'Tablet'"
      );
    }

    if (existingCols.has('stock_quantity')) {
      console.log('Dropping unused clinic_medicines.stock_quantity...');
      await connection.query('ALTER TABLE `clinic_medicines` DROP COLUMN `stock_quantity`');
    }

    const [indexes] = await connection.query('SHOW INDEX FROM clinic_medicines');
    const existingIndexes = new Set(indexes.map((r) => r.Key_name));
    if (!existingIndexes.has('idx_clinic_medicines_generic')) {
      console.log('Creating index idx_clinic_medicines_generic...');
      await connection.query(
        'CREATE INDEX idx_clinic_medicines_generic ON clinic_medicines(clinic_id, generic_name)'
      );
    } else {
      console.log('Index idx_clinic_medicines_generic already exists, skipping.');
    }

    console.log('Medicine catalog migration completed successfully.');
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

const mysql = require('mysql2/promise');
require('dotenv').config({ path: '../.env' });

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
    // 1. Check patients columns
    const [pCols] = await connection.query('SHOW COLUMNS FROM patients');
    const existingPatientCols = new Set(pCols.map(r => r.Field));

    console.log('Checking patients table...');
    if (!existingPatientCols.has('date_of_birth')) {
      console.log('Adding date_of_birth to patients...');
      await connection.query('ALTER TABLE `patients` ADD COLUMN `date_of_birth` DATE DEFAULT NULL AFTER `visit_type`');
    }
    if (!existingPatientCols.has('reports')) {
      console.log('Adding reports to patients...');
      await connection.query('ALTER TABLE `patients` ADD COLUMN `reports` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL AFTER `consent_given`');
    }
    if (!existingPatientCols.has('birth_history')) {
      console.log('Adding birth_history to patients...');
      await connection.query('ALTER TABLE `patients` ADD COLUMN `birth_history` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL');
    }
    if (!existingPatientCols.has('head_circumference_cm')) {
      console.log('Adding head_circumference_cm to patients...');
      await connection.query('ALTER TABLE `patients` ADD COLUMN `head_circumference_cm` DECIMAL(5,2) DEFAULT NULL');
    }
    if (!existingPatientCols.has('hc_z_score')) {
      console.log('Adding hc_z_score to patients...');
      await connection.query('ALTER TABLE `patients` ADD COLUMN `hc_z_score` DECIMAL(5,2) DEFAULT NULL AFTER `head_circumference_cm`');
    }
    if (!existingPatientCols.has('height_cm')) {
      console.log('Adding height_cm to patients...');
      await connection.query('ALTER TABLE `patients` ADD COLUMN `height_cm` DECIMAL(5,2) DEFAULT NULL AFTER `head_circumference_cm`');
    }

    // 2. Check clinics columns
    const [cCols] = await connection.query('SHOW COLUMNS FROM clinics');
    const existingClinicCols = new Set(cCols.map(r => r.Field));

    console.log('Checking clinics table...');
    if (!existingClinicCols.has('watermark_image')) {
      console.log('Adding watermark_image to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `watermark_image` VARCHAR(255) DEFAULT NULL AFTER `logo`');
    }
    if (!existingClinicCols.has('sidebar_heading')) {
      console.log('Adding sidebar_heading to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `sidebar_heading` VARCHAR(255) DEFAULT \'उपचार\'');
    }
    if (!existingClinicCols.has('sidebar_points')) {
      console.log('Adding sidebar_points to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `sidebar_points` LONGTEXT DEFAULT NULL');
    }
    if (!existingClinicCols.has('primary_color')) {
      console.log('Adding primary_color to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `primary_color` VARCHAR(20) DEFAULT \'#2b6cb0\'');
    }
    if (!existingClinicCols.has('secondary_color')) {
      console.log('Adding secondary_color to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `secondary_color` VARCHAR(20) DEFAULT \'#2d3748\'');
    }
    if (!existingClinicCols.has('prescription_timing_slots')) {
      console.log('Adding prescription_timing_slots to clinics...');
      await connection.query("ALTER TABLE `clinics` ADD COLUMN `prescription_timing_slots` LONGTEXT DEFAULT NULL");
    }
    if (!existingClinicCols.has('preprinted_sidebar_position')) {
      console.log('Adding preprinted_sidebar_position to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `preprinted_sidebar_position` VARCHAR(10) DEFAULT \'left\'');
    }
    if (!existingClinicCols.has('preprinted_header_height')) {
      console.log('Adding preprinted_header_height to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `preprinted_header_height` INT(11) DEFAULT 56');
    }
    if (!existingClinicCols.has('preprinted_footer_height')) {
      console.log('Adding preprinted_footer_height to clinics...');
      await connection.query('ALTER TABLE `clinics` ADD COLUMN `preprinted_footer_height` INT(11) DEFAULT 30');
    }

    // 3. Check consultations
    const [consCols] = await connection.query('SHOW COLUMNS FROM consultations');
    const existingConsCols = new Set(consCols.map(r => r.Field));
    if (!existingConsCols.has('development_history')) {
      console.log('Adding development_history to consultations...');
      await connection.query('ALTER TABLE `consultations` ADD COLUMN `development_history` TEXT DEFAULT NULL AFTER `diagnosis_notes`');
    }
    const followUpCol = consCols.find(r => r.Field === 'follow_up_days');
    if (followUpCol && !String(followUpCol.Type || '').toLowerCase().includes('varchar')) {
      console.log('Updating consultations.follow_up_days to VARCHAR(100)...');
      await connection.query("ALTER TABLE `consultations` MODIFY COLUMN `follow_up_days` VARCHAR(100) DEFAULT '0'");
    }
    if (!existingConsCols.has('examination')) {
      console.log('Adding examination to consultations...');
      await connection.query('ALTER TABLE `consultations` ADD COLUMN `examination` TEXT DEFAULT NULL AFTER `development_history`');
    }

    console.log('✅ Migration completed successfully!');
    
    const [finalPCols] = await connection.query('SHOW COLUMNS FROM patients');
    console.log('Final patients columns:', finalPCols.map(r => r.Field).join(', '));
  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    await connection.end();
  }
}

runMigration();

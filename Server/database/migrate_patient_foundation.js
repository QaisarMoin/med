/**
 * Migration Script: Phase 1 Database Foundation
 * 
 * Scope:
 * 1. Add `phone_hash VARCHAR(64)` and `patient_code VARCHAR(50)` to `patients` table (with indexes).
 * 2. Create `patient_conflict_reviews` table for audit/review of shared phone numbers (different name/DOB).
 * 3. Group by `clinic_id` (strict clinic isolation):
 *    - Decrypt and normalize names to clean Title Case.
 *    - Generate deterministic salted `phone_hash`.
 *    - Assign `patient_code`:
 *      * Same clinic + exact match (Phone + Name + DOB) => SAME patient_code.
 *      * Same phone + different Name/DOB => DIFFERENT patient_code (safe default, no accidental merge).
 *      * Shared phone conflicts are logged to DB table + CSV review list.
 * 4. Resave normalized name, phone_hash, and patient_code.
 */

const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { executeQuery, pool } = require('../config/db');
const { decrypt, encrypt } = require('../utils/encryption.util');
const {
  normalizePhone,
  hashPhone,
  normalizePatientName,
  normalizeDob,
  generatePatientCode,
  arePatientsExactMatch
} = require('../utils/patient.util');

const CSV_OUTPUT_PATH = path.resolve(__dirname, 'phone_match_review_list.csv');

async function runMigration() {
  console.log('\n======================================================');
  console.log('🚀 RUNNING MIGRATION: Phase 1 Database Foundation');
  console.log('======================================================\n');

  try {
    // -------------------------------------------------------------
    // Step 1: Ensure columns exist in `patients` table
    // -------------------------------------------------------------
    console.log('--- Step 1: Checking and Adding Columns & Indexes ---');
    const cols = await executeQuery('SHOW COLUMNS FROM patients');
    const colNames = new Set(cols.map(c => c.Field));

    if (!colNames.has('phone_hash')) {
      console.log('➕ Adding column `phone_hash` VARCHAR(64) to `patients`...');
      await executeQuery('ALTER TABLE `patients` ADD COLUMN `phone_hash` VARCHAR(64) DEFAULT NULL AFTER `phone`');
      console.log('✅ Column `phone_hash` added.');
    } else {
      console.log('ℹ️ Column `phone_hash` already exists.');
    }

    if (!colNames.has('patient_code')) {
      console.log('➕ Adding column `patient_code` VARCHAR(50) to `patients`...');
      await executeQuery('ALTER TABLE `patients` ADD COLUMN `patient_code` VARCHAR(50) DEFAULT NULL AFTER `clinic_id`');
      console.log('✅ Column `patient_code` added.');
    } else {
      console.log('ℹ️ Column `patient_code` already exists.');
    }

    // Check & Add Indexes
    const indexes = await executeQuery('SHOW INDEX FROM patients');
    const indexNames = new Set(indexes.map(i => i.Key_name));

    if (!indexNames.has('idx_patient_phone_hash')) {
      console.log('➕ Creating index `idx_patient_phone_hash`...');
      await executeQuery('CREATE INDEX `idx_patient_phone_hash` ON `patients` (`phone_hash`)');
      console.log('✅ Index `idx_patient_phone_hash` created.');
    } else {
      console.log('ℹ️ Index `idx_patient_phone_hash` already exists.');
    }

    if (!indexNames.has('idx_patient_code')) {
      console.log('➕ Creating index `idx_patient_code`...');
      await executeQuery('CREATE INDEX `idx_patient_code` ON `patients` (`patient_code`)');
      console.log('✅ Index `idx_patient_code` created.');
    } else {
      console.log('ℹ️ Index `idx_patient_code` already exists.');
    }

    // -------------------------------------------------------------
    // Step 2: Create `patient_conflict_reviews` Table
    // -------------------------------------------------------------
    console.log('\n--- Step 2: Creating Conflict Review Table ---');
    await executeQuery(`
      CREATE TABLE IF NOT EXISTS \`patient_conflict_reviews\` (
        \`id\` int(11) NOT NULL AUTO_INCREMENT,
        \`clinic_id\` int(11) NOT NULL,
        \`phone_normalized\` varchar(20) NOT NULL,
        \`patient_id_1\` int(11) NOT NULL,
        \`patient_name_1\` varchar(255) NOT NULL,
        \`patient_dob_1\` date DEFAULT NULL,
        \`patient_code_1\` varchar(50) NOT NULL,
        \`patient_id_2\` int(11) NOT NULL,
        \`patient_name_2\` varchar(255) NOT NULL,
        \`patient_dob_2\` date DEFAULT NULL,
        \`patient_code_2\` varchar(50) NOT NULL,
        \`review_reason\` text NOT NULL,
        \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
        PRIMARY KEY (\`id\`),
        KEY \`idx_review_clinic\` (\`clinic_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Table `patient_conflict_reviews` verified/created.');

    // -------------------------------------------------------------
    // Step 3: Clinic-Isolated Data Backfill & Code Assignment
    // -------------------------------------------------------------
    console.log('\n--- Step 3: Backfilling Normalized Data & Assigning Patient Codes ---');
    
    // Fetch distinct clinics from patients table
    const clinics = await executeQuery('SELECT DISTINCT clinic_id FROM patients WHERE clinic_id IS NOT NULL');
    console.log(`Found ${clinics.length} active clinic(s) in patients table.`);

    const reviewList = [];

    for (const { clinic_id } of clinics) {
      console.log(`\n🏥 Processing Clinic ID: ${clinic_id}...`);

      const clinicPatients = await executeQuery(`
        SELECT id, clinic_id, name, phone, date_of_birth, patient_code, phone_hash, created_at 
        FROM patients 
        WHERE clinic_id = ? 
        ORDER BY created_at ASC, id ASC
      `, [clinic_id]);

      console.log(`   Found ${clinicPatients.length} patient record(s) for Clinic ${clinic_id}.`);

      // Decrypt and normalize all patients in this clinic
      const decryptedList = clinicPatients.map(p => {
        const plainName = decrypt(p.name);
        const plainPhone = decrypt(p.phone);
        const normName = normalizePatientName(plainName);
        const normPhone = normalizePhone(plainPhone);
        const phoneH = hashPhone(normPhone);
        const normDobStr = normalizeDob(p.date_of_birth);

        return {
          id: p.id,
          clinic_id: p.clinic_id,
          originalName: plainName,
          normalizedName: normName,
          originalPhone: plainPhone,
          normalizedPhone: normPhone,
          phoneHash: phoneH,
          date_of_birth: normDobStr,
          existingCode: p.patient_code,
          assignedCode: null
        };
      });

      // Group patients within this clinic by exact match (phoneHash + normalizedName.toLowerCase() + DOB)
      // Map key: `${phoneHash}::${normalizedName.toLowerCase()}::${date_of_birth}`
      const exactMatchGroups = new Map();
      let codeSeq = 1;

      for (const p of decryptedList) {
        if (!p.phoneHash) {
          // If no phone number provided, assign unique patient_code
          p.assignedCode = p.existingCode || generatePatientCode(clinic_id, codeSeq++);
          continue;
        }

        const matchKey = `${p.phoneHash}::${p.normalizedName.toLowerCase()}::${p.date_of_birth || 'NODOB'}`;
        
        if (exactMatchGroups.has(matchKey)) {
          // Exact match with earlier patient in SAME clinic!
          p.assignedCode = exactMatchGroups.get(matchKey);
        } else {
          // First time seeing this exact identity in this clinic
          p.assignedCode = p.existingCode || generatePatientCode(clinic_id, codeSeq++);
          exactMatchGroups.set(matchKey, p.assignedCode);
        }
      }

      // Detect Shared-Phone conflicts (Same phone, but different Name/DOB) for review
      const phoneBuckets = new Map();
      for (const p of decryptedList) {
        if (!p.normalizedPhone) continue;
        if (!phoneBuckets.has(p.normalizedPhone)) {
          phoneBuckets.set(p.normalizedPhone, []);
        }
        phoneBuckets.get(p.normalizedPhone).push(p);
      }

      for (const [phone, patientsWithSamePhone] of phoneBuckets.entries()) {
        if (patientsWithSamePhone.length > 1) {
          // Check if any two have different assignedCode (means different name/dob)
          for (let i = 0; i < patientsWithSamePhone.length; i++) {
            for (let j = i + 1; j < patientsWithSamePhone.length; j++) {
              const pA = patientsWithSamePhone[i];
              const pB = patientsWithSamePhone[j];

              if (pA.assignedCode !== pB.assignedCode) {
                const reason = `Shared phone (${phone}) with different name or DOB: "${pA.normalizedName}" (DOB: ${pA.date_of_birth || 'N/A'}) vs "${pB.normalizedName}" (DOB: ${pB.date_of_birth || 'N/A'})`;
                
                reviewList.push({
                  clinic_id,
                  phone_normalized: phone,
                  patient_id_1: pA.id,
                  patient_name_1: pA.normalizedName,
                  patient_dob_1: pA.date_of_birth || null,
                  patient_code_1: pA.assignedCode,
                  patient_id_2: pB.id,
                  patient_name_2: pB.normalizedName,
                  patient_dob_2: pB.date_of_birth || null,
                  patient_code_2: pB.assignedCode,
                  review_reason: reason
                });
              }
            }
          }
        }
      }

      // Update patients in DB with normalized name, phone_hash, and patient_code
      for (const p of decryptedList) {
        const encryptedNormName = encrypt(p.normalizedName);
        await executeQuery(`
          UPDATE patients 
          SET name = ?, phone_hash = ?, patient_code = ? 
          WHERE id = ?
        `, [encryptedNormName, p.phoneHash, p.assignedCode, p.id]);
      }

      console.log(`   ✅ Clinic ${clinic_id}: ${decryptedList.length} patient(s) updated.`);
    }

    // -------------------------------------------------------------
    // Step 4: Write Review List to Table and CSV File
    // -------------------------------------------------------------
    console.log('\n--- Step 4: Saving Shared-Phone Conflict Review Entries ---');
    console.log(`Total conflict pair(s) found across clinics: ${reviewList.length}`);

    // Clear old migration review logs
    await executeQuery('TRUNCATE TABLE patient_conflict_reviews');

    for (const r of reviewList) {
      await executeQuery(`
        INSERT INTO patient_conflict_reviews (
          clinic_id, phone_normalized, 
          patient_id_1, patient_name_1, patient_dob_1, patient_code_1,
          patient_id_2, patient_name_2, patient_dob_2, patient_code_2,
          review_reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
      `, [
        r.clinic_id, r.phone_normalized,
        r.patient_id_1, r.patient_name_1, r.patient_dob_1, r.patient_code_1,
        r.patient_id_2, r.patient_name_2, r.patient_dob_2, r.patient_code_2,
        r.review_reason
      ]);
    }

    // Write to CSV
    let csvContent = 'Clinic_ID,Phone_Normalized,Patient_ID_1,Name_1,DOB_1,Code_1,Patient_ID_2,Name_2,DOB_2,Code_2,Review_Reason\n';
    reviewList.forEach(r => {
      const escape = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
      csvContent += `${r.clinic_id},${escape(r.phone_normalized)},${r.patient_id_1},${escape(r.patient_name_1)},${escape(r.patient_dob_1)},${escape(r.patient_code_1)},${r.patient_id_2},${escape(r.patient_name_2)},${escape(r.patient_dob_2)},${escape(r.patient_code_2)},${escape(r.review_reason)}\n`;
    });
    fs.writeFileSync(CSV_OUTPUT_PATH, csvContent, 'utf8');
    console.log(`✅ Review list CSV written to: ${CSV_OUTPUT_PATH}`);

    console.log('\n======================================================');
    console.log('🎉 PHASE 1 MIGRATION EXECUTED SUCCESSFULLY!');
    console.log('======================================================\n');
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  runMigration();
}

module.exports = { runMigration };


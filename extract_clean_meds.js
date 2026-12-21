const fs = require('fs');

const content = fs.readFileSync('e:/AIDoctorAssist/dilkeris_medbrainix.sql', 'utf8');

const medIdx = content.indexOf('INSERT INTO `clinic_medicines`');
const testIdx = content.indexOf('INSERT INTO `clinic_tests`');

// Med chunk
const medChunkEnd = content.indexOf('CREATE TABLE', medIdx);
const medChunk = content.substring(medIdx, medChunkEnd > 0 ? medChunkEnd : medIdx + 50000);

// Test chunk
const testChunkEnd = content.indexOf('CREATE TABLE', testIdx);
const testChunk = content.substring(testIdx, testChunkEnd > 0 ? testChunkEnd : testIdx + 50000);

// Strip ID: replaces (123, 30, 37, with (30, 37,
const medTuples = [];
const medLines = medChunk.split(/\r?\n/);
for (const line of medLines) {
  if (line.includes(', 30, 37,')) {
    let clean = line.trim().replace(/,$/, '').replace(/;$/, '');
    clean = clean.replace(/^\(\d+,\s*30,\s*37,/, '(30, 37,');
    medTuples.push(clean);
  }
}
console.log('Med tuples found:', medTuples.length);

const testTuples = [];
const testLines = testChunk.split(/\r?\n/);
for (const line of testLines) {
  if (line.includes(', 30, 37,')) {
    let clean = line.trim().replace(/,$/, '').replace(/;$/, '');
    clean = clean.replace(/^\(\d+,\s*30,\s*37,/, '(30, 37,');
    testTuples.push(clean);
  }
}
console.log('Test tuples found:', testTuples.length);

// Generate clean SQL file
const sql = [
  '-- ==============================================================================',
  '-- Bal Gopal Children\'s Neuro Clinic (Clinic ID: 30) - Medicines & Tests Migration',
  '-- Target Database: jyvflirl_medbrainix',
  '-- ==============================================================================',
  'SET FOREIGN_KEY_CHECKS = 0;',
  '',
  '-- 1. Remove auto-seeded placeholder defaults for clinic 30',
  'DELETE FROM `clinic_medicines` WHERE `clinic_id` = 30;',
  'DELETE FROM `clinic_tests` WHERE `clinic_id` = 30;',
  '',
  '-- 2. Insert 82 Custom Neurological Medicines for Bal Gopal Clinic',
  'INSERT INTO `clinic_medicines` (`clinic_id`, `user_id`, `name`, `default_dosage`, `default_duration`, `default_food_relation`, `is_active`, `created_at`, `updated_at`) VALUES',
  medTuples.join(',\n') + ';',
  '',
  '-- 3. Insert 48 Diagnostic Tests (EEG, BERA, MRI, NCV, etc.) for Bal Gopal Clinic',
  'INSERT INTO `clinic_tests` (`clinic_id`, `user_id`, `name`, `category`, `is_active`, `created_at`, `updated_at`) VALUES',
  testTuples.join(',\n') + ';',
  '',
  'SET FOREIGN_KEY_CHECKS = 1;',
  ''
].join('\n');

fs.writeFileSync('e:/AIDoctorAssist/bal_gopal_meds_and_tests.sql', sql, 'utf8');
console.log('Successfully wrote e:/AIDoctorAssist/bal_gopal_meds_and_tests.sql');



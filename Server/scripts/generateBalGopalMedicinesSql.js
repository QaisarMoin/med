const fs = require('fs');
const path = require('path');
const { sqlEscape } = require('./generateLiveImportSql');

const VALID_TYPES = new Set([
  'Tablet',
  'Syrup',
  'Injection',
  'Capsule',
  'Ointment',
  'Drops',
  'Powder',
  'Inhaler',
  'Other',
]);
const VALID_CATEGORIES = new Set(['OTC', 'Prescription Required']);
const VALID_FOOD_RELATIONS = new Set(['Before Food', 'After Food', 'With Food', 'No Relation']);

/**
 * Curated medicine catalog for Bal Gopal Children's Neuro Clinic (clinic_id = 30, user_id = 37).
 * Includes verified spelling/strength/dosage cleanups and default_instructions for special notes.
 */
const BAL_GOPAL_MEDICINES = [
  { name: 'Syp Valprol 200mg/5ml', generic_name: 'Sodium Valproate', medicine_type: 'Syrup', strength: '200mg/5ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Levetiracetam 100mg/1ml', generic_name: 'Levetiracetam', medicine_type: 'Syrup', strength: '100mg/1ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Methylphenidate 10mg', generic_name: 'Methylphenidate', medicine_type: 'Tablet', strength: '10 mg', category: 'Prescription Required', default_dosage: 'Morning (9-10 AM) & Evening (4:00 PM)', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Omnacortil 15mg/5ml', generic_name: 'Prednisolone', medicine_type: 'Syrup', strength: '15mg/5ml', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: 'Monitor BP and blood sugar regularly' },
  { name: 'Tab Lanzol Jr 15mg', generic_name: 'Lansoprazole', medicine_type: 'Tablet', strength: '15 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'Before Food', default_instructions: 'Take on empty stomach' },
  { name: 'Vit D Shot 60,000 IU', generic_name: 'Cholecalciferol (Vitamin D3)', medicine_type: 'Injection', strength: '60,000 IU', category: 'OTC', default_dosage: 'Every week', default_duration: '4 Weeks', default_food_relation: 'After Food', default_instructions: null },
  { name: 'Vit E 400mg', generic_name: 'Vitamin E (Tocopherol)', medicine_type: 'Capsule', strength: '400 mg', category: 'OTC', default_dosage: 'OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Vit C 500mg', generic_name: 'Ascorbic Acid (Vitamin C)', medicine_type: 'Tablet', strength: '500 mg', category: 'OTC', default_dosage: 'OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Risperidone 0.5mg', generic_name: 'Risperidone', medicine_type: 'Tablet', strength: '0.5 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Clonidine 100mcg', generic_name: 'Clonidine', medicine_type: 'Tablet', strength: '100 microgram', category: 'Prescription Required', default_dosage: '1/2 HS', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Autinorm', generic_name: 'Levomefolic Acid (Quatrefolic)', medicine_type: 'Syrup', strength: null, category: 'OTC', default_dosage: '5 ml', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp L-Carnosine 400mg/5ml', generic_name: 'L-Carnosine', medicine_type: 'Syrup', strength: '400mg/5ml', category: 'OTC', default_dosage: '5 ml', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Calibrain', generic_name: 'DHA + EPA + Vitamin D3', medicine_type: 'Syrup', strength: null, category: 'OTC', default_dosage: '5 ml', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Vitamin D Drop 800IU/1ml', generic_name: 'Cholecalciferol (Vitamin D3)', medicine_type: 'Drops', strength: '800IU/1ml', category: 'OTC', default_dosage: '1 ml OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Calibrain Neo Drops', generic_name: 'DHA + EPA + Vitamin D3', medicine_type: 'Drops', strength: null, category: 'OTC', default_dosage: 'OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Biq', generic_name: 'Omega-3 (EPA + DHA) + Omega-6 + Omega-9', medicine_type: 'Syrup', strength: null, category: 'OTC', default_dosage: '5 ml', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Esomeprazole 40mg', generic_name: 'Esomeprazole', medicine_type: 'Tablet', strength: '40 mg', category: 'Prescription Required', default_dosage: 'OD', default_duration: null, default_food_relation: 'Before Food', default_instructions: 'Take on empty stomach' },
  { name: 'Syp Oxcarbazepine 300mg/5ml', generic_name: 'Oxcarbazepine', medicine_type: 'Syrup', strength: '300mg/5ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: 'Stop immediately and report if skin rash or allergy occurs' },
  { name: 'Syp Phenobarb 20mg/5ml', generic_name: 'Phenobarbital', medicine_type: 'Syrup', strength: '20mg/5ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Phenytoin 30mg/5ml', generic_name: 'Phenytoin', medicine_type: 'Syrup', strength: '30mg/5ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Lacosamide 15mg/1ml', generic_name: 'Lacosamide', medicine_type: 'Syrup', strength: '15mg/1ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Sodium Valproate 200mg', generic_name: 'Sodium Valproate', medicine_type: 'Tablet', strength: '200 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Sodium Valproate 300mg', generic_name: 'Sodium Valproate', medicine_type: 'Tablet', strength: '300 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Sodium Valproate 400mg', generic_name: 'Sodium Valproate', medicine_type: 'Tablet', strength: '400 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Sodium Valproate 500mg', generic_name: 'Sodium Valproate', medicine_type: 'Tablet', strength: '500 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Lacosamide 50mg', generic_name: 'Lacosamide', medicine_type: 'Tablet', strength: '50 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Lacosamide 100mg', generic_name: 'Lacosamide', medicine_type: 'Tablet', strength: '100 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Oxcarbazepine 150mg', generic_name: 'Oxcarbazepine', medicine_type: 'Tablet', strength: '150 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: 'Stop immediately and report if skin rash or allergy occurs' },
  { name: 'Tab Oxcarbazepine 300mg', generic_name: 'Oxcarbazepine', medicine_type: 'Tablet', strength: '300 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: 'Stop immediately and report if skin rash or allergy occurs' },
  { name: 'Tab Oxcarbazepine 450mg', generic_name: 'Oxcarbazepine', medicine_type: 'Tablet', strength: '450 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: 'Stop immediately and report if skin rash or allergy occurs' },
  { name: 'Tab Cognicare', generic_name: 'L-Carnosine', medicine_type: 'Tablet', strength: null, category: 'OTC', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Leucovorin 15mg', generic_name: 'Leucovorin (Folinic Acid)', medicine_type: 'Tablet', strength: '15 mg', category: 'Prescription Required', default_dosage: '1/2 tab', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Samiron', generic_name: 'Ferrous Ascorbate + Folic Acid', medicine_type: 'Syrup', strength: null, category: 'OTC', default_dosage: 'OD', default_duration: null, default_food_relation: 'After Food', default_instructions: 'Do not consume with milk. Dark/black stool pigmentation may occur' },
  { name: 'Tab Thiamine 100mg', generic_name: 'Thiamine (Vitamin B1)', medicine_type: 'Tablet', strength: '100 mg', category: 'OTC', default_dosage: 'BD / TDS', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Biotin 5mg', generic_name: 'Biotin', medicine_type: 'Tablet', strength: '5 mg', category: 'OTC', default_dosage: 'OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Biotin 10mg', generic_name: 'Biotin', medicine_type: 'Tablet', strength: '10 mg', category: 'OTC', default_dosage: 'OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Midazolam Nasal Spray 1.25mg/puff', generic_name: 'Midazolam', medicine_type: 'Other', strength: '1.25mg/puff', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'No Relation', default_instructions: 'Give in recovery position as explained; use if seizure lasts > 2 min' },
  { name: 'Tab Clobazam 5mg', generic_name: 'Clobazam', medicine_type: 'Tablet', strength: '5 mg', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Cloba 2.5mg/1ml', generic_name: 'Clobazam', medicine_type: 'Syrup', strength: '2.5 mg/1ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Clobium 5mg/5ml', generic_name: 'Clobazam', medicine_type: 'Syrup', strength: '5mg/5ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Clonazepam 0.25mg', generic_name: 'Clonazepam', medicine_type: 'Tablet', strength: '0.25 mg', category: 'Prescription Required', default_dosage: 'BD or TDS', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Melatonin 3mg/5ml', generic_name: 'Melatonin', medicine_type: 'Syrup', strength: '3mg/5ml', category: 'Prescription Required', default_dosage: 'HS', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Melatonin 3mg', generic_name: 'Melatonin', medicine_type: 'Tablet', strength: '3 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Triclofos 500mg/5ml', generic_name: 'Triclofos Sodium', medicine_type: 'Syrup', strength: '500mg/5ml', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'No Relation', default_instructions: 'For oral sedation only (EEG purpose)' },
  { name: 'Syp L-Carnitine 500mg/5ml', generic_name: 'L-Carnitine', medicine_type: 'Syrup', strength: '500mg/5ml', category: 'OTC', default_dosage: 'OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Methylcobalamin', generic_name: 'Methylcobalamin', medicine_type: 'Tablet', strength: null, category: 'OTC', default_dosage: '1 tab OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Piracetam', generic_name: 'Piracetam', medicine_type: 'Syrup', strength: null, category: 'Prescription Required', default_dosage: '5 ml OD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Brivaracetam 10mg/1ml', generic_name: 'Brivaracetam', medicine_type: 'Syrup', strength: '10mg/1ml', category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Methylcobalamine', generic_name: 'Methylcobalamin', medicine_type: 'Syrup', strength: null, category: 'OTC', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Simyl MCT Oil', generic_name: 'Medium Chain Triglycerides (MCT Oil)', medicine_type: 'Other', strength: null, category: 'OTC', default_dosage: null, default_duration: null, default_food_relation: 'With Food', default_instructions: null },
  { name: 'Nasoclear Nasal Drops', generic_name: 'Sodium Chloride (Saline Nasal)', medicine_type: 'Drops', strength: null, category: 'OTC', default_dosage: null, default_duration: null, default_food_relation: 'No Relation', default_instructions: null },
  { name: 'Nebulization Budesonide', generic_name: 'Budesonide', medicine_type: 'Inhaler', strength: null, category: 'Prescription Required', default_dosage: 'BD', default_duration: null, default_food_relation: 'No Relation', default_instructions: null },
  { name: 'Nebulization Salbutamol', generic_name: 'Salbutamol', medicine_type: 'Inhaler', strength: null, category: 'Prescription Required', default_dosage: 'TDS', default_duration: null, default_food_relation: 'No Relation', default_instructions: null },
  { name: 'Tab Pyridoxine 100mg', generic_name: 'Pyridoxine (Vitamin B6)', medicine_type: 'Tablet', strength: '100 mg', category: 'OTC', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Betahistine 16mg', generic_name: 'Betahistine', medicine_type: 'Tablet', strength: '16 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Domperidone 5mg/5ml', generic_name: 'Domperidone', medicine_type: 'Syrup', strength: '5mg/5ml', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'Before Food', default_instructions: null },
  { name: 'Syp Ondansetron 2mg/5ml', generic_name: 'Ondansetron', medicine_type: 'Syrup', strength: '2mg/5 ml', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Pyridostigmine 60mg', generic_name: 'Pyridostigmine', medicine_type: 'Tablet', strength: '60mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Glycopyrrolate 1mg', generic_name: 'Glycopyrrolate', medicine_type: 'Tablet', strength: '1 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Trihexyphenidyl 2mg', generic_name: 'Trihexyphenidyl', medicine_type: 'Tablet', strength: '2 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Gabapentin 100mg', generic_name: 'Gabapentin', medicine_type: 'Tablet', strength: '100 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Pramipexole 0.125mg', generic_name: 'Pramipexole', medicine_type: 'Tablet', strength: '0.125 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Albendazole 200mg/5ml', generic_name: 'Albendazole', medicine_type: 'Syrup', strength: '200mg/5ml', category: 'Prescription Required', default_dosage: 'Bedtime', default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Albendazole 200mg', generic_name: 'Albendazole', medicine_type: 'Tablet', strength: '200 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Albendazole 400mg', generic_name: 'Albendazole', medicine_type: 'Tablet', strength: '400 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Pregabalin 75mg', generic_name: 'Pregabalin', medicine_type: 'Tablet', strength: '75mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Naproxen 500mg', generic_name: 'Naproxen', medicine_type: 'Tablet', strength: '500mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Amitriptyline 10mg', generic_name: 'Amitriptyline', medicine_type: 'Tablet', strength: '10 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Fluoxetine 20mg', generic_name: 'Fluoxetine', medicine_type: 'Tablet', strength: '20 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Syp Fluoxetine 20mg/5ml', generic_name: 'Fluoxetine', medicine_type: 'Syrup', strength: '20mg/5ml', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Levodopa Carbidopa 125mg', generic_name: 'Levodopa + Carbidopa', medicine_type: 'Tablet', strength: '125 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
  { name: 'Tab Amantadine 100mg', generic_name: 'Amantadine', medicine_type: 'Tablet', strength: '100 mg', category: 'Prescription Required', default_dosage: null, default_duration: null, default_food_relation: 'After Food', default_instructions: null },
];

function validateBalGopalMedicines(medicines = BAL_GOPAL_MEDICINES) {
  const seenNames = new Set();
  for (const med of medicines) {
    if (!med.name || med.name.length > 255) {
      throw new Error(`Invalid medicine name: ${med.name}`);
    }
    if (!med.generic_name || med.generic_name.length > 255) {
      throw new Error(`Invalid generic_name for ${med.name}`);
    }
    if (!VALID_TYPES.has(med.medicine_type)) {
      throw new Error(`Invalid medicine_type "${med.medicine_type}" for ${med.name}`);
    }
    if (!VALID_CATEGORIES.has(med.category)) {
      throw new Error(`Invalid category "${med.category}" for ${med.name}`);
    }
    if (!VALID_FOOD_RELATIONS.has(med.default_food_relation)) {
      throw new Error(`Invalid food relation "${med.default_food_relation}" for ${med.name}`);
    }
    const key = med.name.trim().toLowerCase();
    if (seenNames.has(key)) {
      throw new Error(`Duplicate medicine name found: ${med.name}`);
    }
    seenNames.add(key);
  }
  return medicines;
}

function buildBalGopalMedicinesSql({ clinicId = 30, userId = 37, medicines = BAL_GOPAL_MEDICINES } = {}) {
  validateBalGopalMedicines(medicines);

  const lines = [
    '-- ============================================================================',
    `-- Live Import & Verified Cleanup: clinic_medicines (${medicines.length} rows) for clinic_id = ${clinicId} (Bal Gopal Children's Neuro Clinic)`,
    `-- Admin user_id = ${userId} (Payal Keswani)`,
    '-- Strictly scoped to clinic_id = 30; clinic_id = 31 (Dr Alok Bansal) is untouched.',
    '-- Includes idempotent default_instructions column check.',
    '-- ============================================================================',
    'SET NAMES utf8mb4;',
    '',
    'SET @col_exists := (',
    '  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS',
    '  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = \'clinic_medicines\' AND COLUMN_NAME = \'default_instructions\'',
    ');',
    'SET @ddl := IF(',
    '  @col_exists = 0,',
    '  \'ALTER TABLE clinic_medicines ADD COLUMN default_instructions TEXT DEFAULT NULL AFTER default_food_relation\',',
    '  \'SELECT \'\'default_instructions already exists\'\' AS info\'',
    ');',
    'PREPARE stmt FROM @ddl;',
    'EXECUTE stmt;',
    'DEALLOCATE PREPARE stmt;',
    '',
    'START TRANSACTION;',
    '',
    `-- Safe rename/typo cleanup strictly scoped to clinic_id = ${clinicId} (if earlier draft was already imported)`,
    `UPDATE clinic_medicines SET name = 'Tab Lanzol Jr 15mg' WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER('Tab Rebate Jr 15mg');`,
    `UPDATE clinic_medicines SET name = 'Tab Biotin 5mg' WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER('Tab Botin 5mg');`,
    `UPDATE clinic_medicines SET name = 'Tab Biotin 10mg' WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER('Tab Botin 10mg');`,
    `UPDATE clinic_medicines SET name = 'Tab Leucovorin 15mg' WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER('Tab Leucorin 15mg');`,
    `UPDATE clinic_medicines SET name = 'Tab Methylcobalamin' WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER('Tab Methylconalamine');`,
    `UPDATE clinic_medicines SET name = 'Tab Pyridoxine 100mg' WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER('Tab Pyridoxine 500mg');`,
    `UPDATE clinic_medicines SET name = 'Tab Amantadine 100mg' WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER('Tab Amantadine 129mg');`,
    '',
  ];

  for (const m of medicines) {
    lines.push(
      `UPDATE clinic_medicines SET generic_name = ${sqlEscape(m.generic_name)}, medicine_type = ${sqlEscape(m.medicine_type)}, strength = ${sqlEscape(m.strength)}, category = ${sqlEscape(m.category)}, default_dosage = ${sqlEscape(m.default_dosage)}, default_duration = ${sqlEscape(m.default_duration)}, default_food_relation = ${sqlEscape(m.default_food_relation)}, default_instructions = ${sqlEscape(m.default_instructions)}, is_active = 1 WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER(${sqlEscape(m.name)});`
    );
    lines.push(
      `INSERT INTO clinic_medicines (clinic_id, user_id, name, generic_name, medicine_type, strength, category, default_dosage, default_duration, default_food_relation, default_instructions, is_active) SELECT ${clinicId}, ${userId}, ${sqlEscape(m.name)}, ${sqlEscape(m.generic_name)}, ${sqlEscape(m.medicine_type)}, ${sqlEscape(m.strength)}, ${sqlEscape(m.category)}, ${sqlEscape(m.default_dosage)}, ${sqlEscape(m.default_duration)}, ${sqlEscape(m.default_food_relation)}, ${sqlEscape(m.default_instructions)}, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM clinic_medicines WHERE clinic_id = ${clinicId} AND LOWER(TRIM(name)) = LOWER(${sqlEscape(m.name)}));`
    );
  }

  lines.push('', 'COMMIT;', '');
  return lines.join('\n');
}

function generateBalGopalSqlFile({
  clinicId = 30,
  userId = 37,
  outPath = path.resolve(__dirname, '../migrations/live_import/04_balgopal_clinic_medicines.sql'),
} = {}) {
  const sql = buildBalGopalMedicinesSql({ clinicId, userId });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, sql, 'utf8');
  return { count: BAL_GOPAL_MEDICINES.length, outPath };
}

if (require.main === module) {
  const res = generateBalGopalSqlFile();
  console.log('Generated Bal Gopal SQL:', res);
}

module.exports = {
  BAL_GOPAL_MEDICINES,
  validateBalGopalMedicines,
  buildBalGopalMedicinesSql,
  generateBalGopalSqlFile,
};

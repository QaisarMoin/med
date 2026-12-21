const { executeQuery } = require('../config/db');

const VALID_MEDICINE_TYPES = [
  'Tablet',
  'Syrup',
  'Injection',
  'Capsule',
  'Cream',
  'Ointment',
  'Drops',
  'Powder',
  'Inhaler',
  'Other',
];

const VALID_MEDICINE_CATEGORIES = ['OTC', 'Prescription Required'];

const createValidationError = (message) => {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
};

const normalizeMedicinePayload = (medicineData = {}) => {
  const name = String(medicineData.name || '').trim();
  if (!name) {
    throw createValidationError('Medicine name is required');
  }

  const generic_name = String(medicineData.generic_name || '').trim();
  if (!generic_name) {
    throw createValidationError('Generic name is required');
  }

  const medicine_type = String(medicineData.medicine_type || '').trim();
  if (!medicine_type || !VALID_MEDICINE_TYPES.includes(medicine_type)) {
    throw createValidationError(
      `Invalid or missing medicine_type. Must be one of: ${VALID_MEDICINE_TYPES.join(', ')}`
    );
  }

  const category = String(medicineData.category || '').trim();
  if (!category || !VALID_MEDICINE_CATEGORIES.includes(category)) {
    throw createValidationError(
      `Invalid or missing category. Must be one of: ${VALID_MEDICINE_CATEGORIES.join(', ')}`
    );
  }

  const rawStrength = medicineData.strength !== undefined && medicineData.strength !== null
    ? String(medicineData.strength).trim().slice(0, 100)
    : '';
  const strength = rawStrength || null;

  const rawManufacturer = medicineData.manufacturer !== undefined && medicineData.manufacturer !== null
    ? String(medicineData.manufacturer).trim().slice(0, 255)
    : '';
  const manufacturer = rawManufacturer || null;

  const default_dosage = medicineData.default_dosage ? String(medicineData.default_dosage).trim() : null;
  const default_duration = medicineData.default_duration ? String(medicineData.default_duration).trim() : null;
  const default_food_relation = medicineData.default_food_relation || 'After Food';
  const rawInstructions = medicineData.default_instructions !== undefined && medicineData.default_instructions !== null
    ? String(medicineData.default_instructions).trim()
    : '';
  const default_instructions = rawInstructions || null;

  return {
    name: name.slice(0, 255),
    generic_name: generic_name.slice(0, 255),
    medicine_type,
    strength,
    category,
    manufacturer,
    default_dosage,
    default_duration,
    default_food_relation,
    default_instructions,
  };
};

// ─── Default medicines ────────────────────────────────────────────────────────
const DEFAULT_MEDICINES = [
  { name: 'Paracetamol 650mg',   generic_name: 'Paracetamol',                 medicine_type: 'Tablet',  strength: '650mg',    category: 'OTC',                   default_dosage: '1 Tablet',  default_duration: '5 Days',  default_food_relation: 'After Food' },
  { name: 'Ibuprofen 400mg',     generic_name: 'Ibuprofen',                   medicine_type: 'Tablet',  strength: '400mg',    category: 'OTC',                   default_dosage: '1 Tablet',  default_duration: '5 Days',  default_food_relation: 'After Food' },
  { name: 'Amoxicillin 500mg',   generic_name: 'Amoxicillin',                 medicine_type: 'Capsule', strength: '500mg',    category: 'Prescription Required', default_dosage: '1 Capsule', default_duration: '5 Days',  default_food_relation: 'After Food' },
  { name: 'Azithromycin 500mg',  generic_name: 'Azithromycin',                medicine_type: 'Tablet',  strength: '500mg',    category: 'Prescription Required', default_dosage: '1 Tablet',  default_duration: '3 Days',  default_food_relation: 'After Food' },
  { name: 'Cetirizine 10mg',     generic_name: 'Cetirizine',                  medicine_type: 'Tablet',  strength: '10mg',     category: 'OTC',                   default_dosage: '1 Tablet',  default_duration: '5 Days',  default_food_relation: 'After Food' },
  { name: 'Omeprazole 20mg',     generic_name: 'Omeprazole',                  medicine_type: 'Capsule', strength: '20mg',     category: 'Prescription Required', default_dosage: '1 Capsule', default_duration: '14 Days', default_food_relation: 'Before Food' },
  { name: 'Pantoprazole 40mg',   generic_name: 'Pantoprazole',                medicine_type: 'Tablet',  strength: '40mg',     category: 'Prescription Required', default_dosage: '1 Tablet',  default_duration: '14 Days', default_food_relation: 'Before Food' },
  { name: 'Metformin 500mg',     generic_name: 'Metformin',                   medicine_type: 'Tablet',  strength: '500mg',    category: 'Prescription Required', default_dosage: '1 Tablet',  default_duration: '30 Days', default_food_relation: 'After Food' },
  { name: 'Amlodipine 5mg',      generic_name: 'Amlodipine',                  medicine_type: 'Tablet',  strength: '5mg',      category: 'Prescription Required', default_dosage: '1 Tablet',  default_duration: '30 Days', default_food_relation: 'After Food' },
  { name: 'Atenolol 50mg',       generic_name: 'Atenolol',                    medicine_type: 'Tablet',  strength: '50mg',     category: 'Prescription Required', default_dosage: '1 Tablet',  default_duration: '30 Days', default_food_relation: 'After Food' },
  { name: 'Aspirin 75mg',        generic_name: 'Aspirin',                     medicine_type: 'Tablet',  strength: '75mg',     category: 'OTC',                   default_dosage: '1 Tablet',  default_duration: '30 Days', default_food_relation: 'After Food' },
  { name: 'Vitamin D3',          generic_name: 'Cholecalciferol',             medicine_type: 'Tablet',  strength: '60000 IU', category: 'OTC',                   default_dosage: '1 Tablet',  default_duration: '90 Days', default_food_relation: 'After Food' },
  { name: 'Calcium Tablets',     generic_name: 'Calcium Carbonate + Vit D3',  medicine_type: 'Tablet',  strength: '500mg',    category: 'OTC',                   default_dosage: '1 Tablet',  default_duration: '30 Days', default_food_relation: 'After Food' },
  { name: 'Multivitamin',        generic_name: 'Multivitamin & Multiminerals',medicine_type: 'Tablet',  strength: null,       category: 'OTC',                   default_dosage: '1 Tablet',  default_duration: '30 Days', default_food_relation: 'After Food' },
  { name: 'Diclofenac 50mg',     generic_name: 'Diclofenac Sodium',           medicine_type: 'Tablet',  strength: '50mg',     category: 'Prescription Required', default_dosage: '1 Tablet',  default_duration: '5 Days',  default_food_relation: 'After Food' },
  { name: 'Ciprofloxacin 500mg', generic_name: 'Ciprofloxacin',               medicine_type: 'Tablet',  strength: '500mg',    category: 'Prescription Required', default_dosage: '1 Tablet',  default_duration: '5 Days',  default_food_relation: 'After Food' },
];

const DEFAULT_TESTS = [
  { name: 'Complete Blood Count (CBC)',      category: 'Blood' },
  { name: 'Lipid Profile',                   category: 'Blood' },
  { name: 'Blood Sugar Fasting (FBS)',        category: 'Blood' },
  { name: 'HbA1c',                           category: 'Blood' },
  { name: 'Thyroid Profile (T3, T4, TSH)',   category: 'Blood' },
  { name: 'Liver Function Test (LFT)',        category: 'Blood' },
  { name: 'Kidney Function Test (KFT)',       category: 'Blood' },
  { name: 'Chest X-Ray (PA View)',            category: 'Imaging' },
  { name: 'USG Abdomen & Pelvis',             category: 'Imaging' },
  { name: 'MRI Brain',                        category: 'Imaging' },
  { name: 'CT Scan Head',                     category: 'Imaging' },
  { name: 'Urine Routine & Microscopy',       category: 'Laboratory' },
  { name: 'Stool Routine',                    category: 'Laboratory' },
  { name: 'Sputum AFB',                       category: 'Laboratory' },
  { name: 'ECG',                              category: 'Cardiac' },
  { name: 'Echocardiogram (2D Echo)',         category: 'Cardiac' },
  { name: 'Treadmill Test (TMT)',             category: 'Cardiac' },
  { name: 'Vitamin D3 Level',                 category: 'Other' },
  { name: 'Vitamin B12 Level',                category: 'Other' },
];

const DEFAULT_PACKAGES = [
  {
    package_name: 'Typhoid 7-Day Care Protocol',
    disease_keywords: 'Typhoid, Enteric Fever, Motijhara',
    target_age_group: 'ADULT',
    min_age: 12,
    max_age: 65,
    doctor_advice: 'Drink boiled water, eat soft non-spicy diet, take adequate rest, complete full antibiotic course',
    follow_up_days: 7,
    medicines: [
      { name: 'Cefixime 200mg', dosage: '1 Tablet', timing: ['morning', 'night'], food_relation: 'After Food', medium_instructions: 'With water', duration: '7 Days' },
      { name: 'Paracetamol 650mg', dosage: '1 Tablet', timing: ['morning', 'afternoon', 'night'], food_relation: 'After Food', medium_instructions: 'With warm water if fever > 100°F', duration: '5 Days' },
      { name: 'Pantoprazole 40mg', dosage: '1 Tablet', timing: ['morning'], food_relation: 'Before Food', medium_instructions: 'Empty stomach with water', duration: '7 Days' }
    ],
    tests: [
      { name: 'Complete Blood Count (CBC)', category: 'Blood' },
      { name: 'Widal Test', category: 'Blood' }
    ]
  },
  {
    package_name: 'Pediatric Fever & URTI Course',
    disease_keywords: 'Fever, Viral Fever, Cold, Cough, URTI',
    target_age_group: 'PEDIATRIC',
    min_age: 0,
    max_age: 12,
    doctor_advice: 'Frequent lukewarm sponge baths for high fever, warm fluids, keep hydrated, monitor temperature',
    follow_up_days: 3,
    medicines: [
      { name: 'Paracetamol Suspension 250mg/5ml', dosage: '5ml', timing: ['morning', 'afternoon', 'night'], food_relation: 'After Food', medium_instructions: 'SOS with water', duration: '3 Days' },
      { name: 'Cetirizine Syrup', dosage: '2.5ml', timing: ['night'], food_relation: 'After Food', medium_instructions: 'At bedtime', duration: '5 Days' },
      { name: 'Normal Saline Nasal Drops', dosage: '2 drops', timing: ['morning', 'afternoon', 'night'], food_relation: 'No Relation', medium_instructions: '2 drops in each nostril before feeds', duration: '5 Days' }
    ],
    tests: [
      { name: 'Complete Blood Count (CBC)', category: 'Blood' }
    ]
  },
  {
    package_name: 'Adult Acute Gastritis / Acidity Course',
    disease_keywords: 'Gastritis, Acidity, GERD, Heartburn, Stomach Pain',
    target_age_group: 'ALL',
    min_age: 12,
    max_age: 100,
    doctor_advice: 'Avoid spicy, oily and fried foods, avoid empty stomach tea/coffee, small frequent meals',
    follow_up_days: 14,
    medicines: [
      { name: 'Pantoprazole 40mg + Domperidone 30mg', dosage: '1 Capsule', timing: ['morning'], food_relation: 'Before Food', medium_instructions: '30 mins before breakfast with water', duration: '14 Days' },
      { name: 'Antacid Gel', dosage: '10ml', timing: ['morning', 'afternoon', 'night'], food_relation: 'After Food', medium_instructions: 'Take 1 hour after meals', duration: '7 Days' }
    ],
    tests: [
      { name: 'USG Abdomen & Pelvis', category: 'Imaging' }
    ]
  }
];

// ─────────────────────────────────────────────────────────────────────────────
// Medicines & Tests are stored per-CLINIC (clinic_id).
// Only admins can write (enforced at route level).
// All doctors within a clinic share the same list.
// ─────────────────────────────────────────────────────────────────────────────

class ClinicSettingService {

  // ─── MEDICINES ──────────────────────────────────────────────────────────────

  async getMedicines(clinicId, userId) {
    let rows = await executeQuery(
      `SELECT * FROM clinic_medicines WHERE clinic_id = ? ORDER BY name ASC`,
      [clinicId]
    );
    // Auto-seed defaults for new clinics
    if (rows.length === 0) {
      await this.seedDefaultMedicines(clinicId, userId);
      rows = await executeQuery(
        `SELECT * FROM clinic_medicines WHERE clinic_id = ? ORDER BY name ASC`,
        [clinicId]
      );
    }
    return rows;
  }

  async resolveSeedUserId(clinicId, userId) {
    if (userId) return userId;
    const rows = await executeQuery(
      'SELECT id FROM users WHERE clinic_id = ? ORDER BY id ASC LIMIT 1',
      [clinicId]
    );
    return rows?.[0]?.id || 1;
  }

  async seedDefaultMedicines(clinicId, userId) {
    const effectiveUserId = await this.resolveSeedUserId(clinicId, userId);
    for (const med of DEFAULT_MEDICINES) {
      await executeQuery(
        `INSERT INTO clinic_medicines (
           clinic_id, user_id, name, generic_name, medicine_type, strength, category,
           default_dosage, default_duration, default_food_relation, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          clinicId,
          effectiveUserId,
          med.name,
          med.generic_name || '',
          med.medicine_type || 'Tablet',
          med.strength ?? null,
          med.category || 'Prescription Required',
          med.default_dosage ?? null,
          med.default_duration ?? null,
          med.default_food_relation ?? null,
        ]
      );
    }
  }

  async getMedicineById(id, clinicId) {
    const rows = await executeQuery(
      `SELECT * FROM clinic_medicines WHERE id = ? AND clinic_id = ?`,
      [id, clinicId]
    );
    return rows[0] || null;
  }

  async addMedicine(clinicId, userId, medicineData) {
    const normalized = normalizeMedicinePayload(medicineData);
    const result = await executeQuery(
      `INSERT INTO clinic_medicines (
         clinic_id, user_id, name, generic_name, medicine_type, strength, category,
         manufacturer, default_dosage, default_duration, default_food_relation,
         default_instructions, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        clinicId,
        userId,
        normalized.name,
        normalized.generic_name,
        normalized.medicine_type,
        normalized.strength,
        normalized.category,
        normalized.manufacturer,
        normalized.default_dosage,
        normalized.default_duration,
        normalized.default_food_relation,
        normalized.default_instructions,
      ]
    );
    return { id: result.insertId, clinic_id: clinicId, user_id: userId, ...normalized, is_active: 1 };
  }

  async updateMedicine(id, clinicId, medicineData) {
    const normalized = normalizeMedicinePayload(medicineData);
    const is_active = medicineData.is_active !== undefined ? medicineData.is_active : true;
    const result = await executeQuery(
      `UPDATE clinic_medicines
       SET name = ?, generic_name = ?, medicine_type = ?, strength = ?, category = ?,
           manufacturer = ?, default_dosage = ?, default_duration = ?,
           default_food_relation = ?, default_instructions = ?, is_active = ?
       WHERE id = ? AND clinic_id = ?`,
      [
        normalized.name,
        normalized.generic_name,
        normalized.medicine_type,
        normalized.strength,
        normalized.category,
        normalized.manufacturer,
        normalized.default_dosage,
        normalized.default_duration,
        normalized.default_food_relation,
        normalized.default_instructions,
        is_active,
        id,
        clinicId,
      ]
    );
    if (result.affectedRows === 0) return null;
    return this.getMedicineById(id, clinicId);
  }

  async getMedicineSubstitutes(id, clinicId) {
    const target = await this.getMedicineById(id, clinicId);
    if (!target) return null;
    const genericName = String(target.generic_name || '').trim();
    if (!genericName) return [];
    return await executeQuery(
      `SELECT * FROM clinic_medicines
       WHERE clinic_id = ? AND generic_name = ? AND id != ? AND is_active = 1
       ORDER BY name ASC`,
      [clinicId, genericName, id]
    );
  }

  async deleteMedicine(id, clinicId) {
    const result = await executeQuery(
      `DELETE FROM clinic_medicines WHERE id = ? AND clinic_id = ?`,
      [id, clinicId]
    );
    return result.affectedRows > 0;
  }

  // ─── TESTS ──────────────────────────────────────────────────────────────────

  async getTests(clinicId, userId) {
    let rows = await executeQuery(
      `SELECT * FROM clinic_tests WHERE clinic_id = ? ORDER BY category ASC, name ASC`,
      [clinicId]
    );
    if (rows.length === 0) {
      await this.seedDefaultTests(clinicId, userId);
      rows = await executeQuery(
        `SELECT * FROM clinic_tests WHERE clinic_id = ? ORDER BY category ASC, name ASC`,
        [clinicId]
      );
    }
    return rows;
  }

  async seedDefaultTests(clinicId, userId) {
    const effectiveUserId = await this.resolveSeedUserId(clinicId, userId);
    for (const test of DEFAULT_TESTS) {
      await executeQuery(
        `INSERT INTO clinic_tests (clinic_id, user_id, name, category, is_active) VALUES (?, ?, ?, ?, 1)`,
        [clinicId, effectiveUserId, test.name, test.category]
      );
    }
  }

  async seedDefaultPackages(clinicId, userId = 1) {
    try {
      for (const pkg of DEFAULT_PACKAGES) {
        await this.addPackage(clinicId, userId, pkg);
      }
    } catch (e) {
      console.error('Failed to seed default packages:', e);
    }
  }

  async getTestById(id, clinicId) {
    const rows = await executeQuery(
      `SELECT * FROM clinic_tests WHERE id = ? AND clinic_id = ?`,
      [id, clinicId]
    );
    return rows[0] || null;
  }

  async addTest(clinicId, userId, testData) {
    const cleanName = String(testData?.name || '').trim();
    const cleanCategory = String(testData?.category || 'Blood').trim().slice(0, 100) || 'Blood';
    const result = await executeQuery(
      `INSERT INTO clinic_tests (clinic_id, user_id, name, category, is_active) VALUES (?, ?, ?, ?, 1)`,
      [clinicId, userId, cleanName, cleanCategory]
    );
    return { id: result.insertId, clinic_id: clinicId, user_id: userId, name: cleanName, category: cleanCategory, is_active: 1 };
  }

  async updateTest(id, clinicId, testData) {
    const cleanName = String(testData?.name || '').trim();
    const cleanCategory = String(testData?.category || 'Blood').trim().slice(0, 100) || 'Blood';
    const is_active = testData?.is_active !== undefined ? testData.is_active : true;
    const result = await executeQuery(
      `UPDATE clinic_tests SET name = ?, category = ?, is_active = ? WHERE id = ? AND clinic_id = ?`,
      [cleanName, cleanCategory, is_active, id, clinicId]
    );
    if (result.affectedRows === 0) return null;
    return this.getTestById(id, clinicId);
  }

  async deleteTest(id, clinicId) {
    const result = await executeQuery(
      `DELETE FROM clinic_tests WHERE id = ? AND clinic_id = ?`,
      [id, clinicId]
    );
    return result.affectedRows > 0;
  }

  // ─── MEDICINE PACKAGES (ORDER SETS / PROTOCOLS) ─────────────────────────────

  async getPackages(clinicId, userId = 1) {
    let packages = await executeQuery(
      `SELECT p.*, 
              DATEDIFF(NOW(), p.last_reviewed_at) AS days_since_review,
              CASE WHEN DATEDIFF(NOW(), p.last_reviewed_at) >= 30 THEN 1 ELSE 0 END AS is_review_due
       FROM clinic_medicine_packages p 
       WHERE p.clinic_id = ? AND p.is_active = 1
       ORDER BY p.package_name ASC`,
      [clinicId]
    );

    if (!packages.length) {
      await this.seedDefaultPackages(clinicId, userId);
      packages = await executeQuery(
        `SELECT p.*, 
                DATEDIFF(NOW(), p.last_reviewed_at) AS days_since_review,
                CASE WHEN DATEDIFF(NOW(), p.last_reviewed_at) >= 30 THEN 1 ELSE 0 END AS is_review_due
         FROM clinic_medicine_packages p 
         WHERE p.clinic_id = ? AND p.is_active = 1
         ORDER BY p.package_name ASC`,
        [clinicId]
      );
    }

    if (!packages.length) return [];

    const packageIds = packages.map(p => p.id);
    const placeholders = packageIds.map(() => '?').join(',');
    const items = await executeQuery(
      `SELECT * FROM clinic_package_items 
       WHERE package_id IN (${placeholders}) 
       ORDER BY display_order ASC, id ASC`,
      packageIds
    );

    const itemsMap = {};
    for (const item of items) {
      if (!itemsMap[item.package_id]) itemsMap[item.package_id] = [];
      let parsedTiming = ['morning'];
      if (item.timing_json) {
        try {
          parsedTiming = typeof item.timing_json === 'string' ? JSON.parse(item.timing_json) : item.timing_json;
        } catch (e) {
          parsedTiming = ['morning'];
        }
      }
      itemsMap[item.package_id].push({
        ...item,
        timing: parsedTiming
      });
    }

    return packages.map(pkg => ({
      ...pkg,
      days_since_review: Number(pkg.days_since_review) || 0,
      is_review_due: Boolean(Number(pkg.is_review_due) === 1 || pkg.is_review_due === true),
      medicines: (itemsMap[pkg.id] || []).filter(i => i.item_type === 'MEDICINE'),
      tests: (itemsMap[pkg.id] || []).filter(i => i.item_type === 'TEST'),
      items: itemsMap[pkg.id] || []
    }));
  }

  async getPackageById(id, clinicId) {
    const pkgs = await executeQuery(
      `SELECT p.*, 
              DATEDIFF(NOW(), p.last_reviewed_at) AS days_since_review,
              CASE WHEN DATEDIFF(NOW(), p.last_reviewed_at) >= 30 THEN 1 ELSE 0 END AS is_review_due
       FROM clinic_medicine_packages p 
       WHERE p.id = ? AND p.clinic_id = ?`,
      [id, clinicId]
    );
    if (!pkgs.length) return null;
    const pkg = pkgs[0];
    const items = await executeQuery(
      `SELECT * FROM clinic_package_items WHERE package_id = ? ORDER BY display_order ASC, id ASC`,
      [id]
    );
    const mappedItems = items.map(item => {
      let parsedTiming = ['morning'];
      if (item.timing_json) {
        try {
          parsedTiming = typeof item.timing_json === 'string' ? JSON.parse(item.timing_json) : item.timing_json;
        } catch (e) {
          parsedTiming = ['morning'];
        }
      }
      return { ...item, timing: parsedTiming };
    });

    return {
      ...pkg,
      days_since_review: Number(pkg.days_since_review) || 0,
      is_review_due: Boolean(Number(pkg.is_review_due) === 1 || pkg.is_review_due === true),
      medicines: mappedItems.filter(i => i.item_type === 'MEDICINE'),
      tests: mappedItems.filter(i => i.item_type === 'TEST'),
      items: mappedItems
    };
  }

  async addPackage(clinicId, userId, packageData) {
    const {
      package_name,
      disease_keywords = '',
      target_age_group = 'ALL',
      min_age = 0,
      max_age = 120,
      doctor_advice = '',
      follow_up_days = 7,
      medicines = [],
      tests = []
    } = packageData;

    const result = await executeQuery(
      `INSERT INTO clinic_medicine_packages 
       (clinic_id, user_id, package_name, disease_keywords, target_age_group, min_age, max_age, doctor_advice, follow_up_days, last_reviewed_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), 1)`,
      [clinicId, userId, package_name, disease_keywords, target_age_group, min_age, max_age, doctor_advice, follow_up_days]
    );

    const packageId = result.insertId;

    let order = 1;
    for (const med of medicines) {
      if (!med.name) continue;
      const timingJson = JSON.stringify(med.timing || ['morning']);
      await executeQuery(
        `INSERT INTO clinic_package_items 
         (package_id, item_type, name, dosage, timing_json, food_relation, medium_instructions, duration, display_order)
         VALUES (?, 'MEDICINE', ?, ?, ?, ?, ?, ?, ?)`,
        [
          packageId,
          med.name,
          med.dosage || '1 Tablet',
          timingJson,
          med.food_relation || med.foodRelation || 'After Food',
          med.medium_instructions || med.instructions || '',
          med.duration || '5 Days',
          order++
        ]
      );
    }

    for (const test of tests) {
      if (!test.name) continue;
      await executeQuery(
        `INSERT INTO clinic_package_items 
         (package_id, item_type, name, test_category, display_order)
         VALUES (?, 'TEST', ?, ?, ?)`,
        [packageId, test.name, test.category || 'Blood', order++]
      );
    }

    return this.getPackageById(packageId, clinicId);
  }

  async updatePackage(id, clinicId, packageData) {
    const {
      package_name,
      disease_keywords,
      target_age_group = 'ALL',
      min_age = 0,
      max_age = 120,
      doctor_advice = '',
      follow_up_days = 7,
      is_active = 1,
      medicines = [],
      tests = []
    } = packageData;

    const result = await executeQuery(
      `UPDATE clinic_medicine_packages 
       SET package_name = ?, disease_keywords = ?, target_age_group = ?, min_age = ?, max_age = ?, 
           doctor_advice = ?, follow_up_days = ?, is_active = ?, last_reviewed_at = NOW()
       WHERE id = ? AND clinic_id = ?`,
      [package_name, disease_keywords, target_age_group, min_age, max_age, doctor_advice, follow_up_days, is_active, id, clinicId]
    );

    if (result.affectedRows === 0) return null;

    await executeQuery(`DELETE FROM clinic_package_items WHERE package_id = ?`, [id]);

    let order = 1;
    for (const med of medicines) {
      if (!med.name) continue;
      const timingJson = JSON.stringify(med.timing || ['morning']);
      await executeQuery(
        `INSERT INTO clinic_package_items 
         (package_id, item_type, name, dosage, timing_json, food_relation, medium_instructions, duration, display_order)
         VALUES (?, 'MEDICINE', ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          med.name,
          med.dosage || '1 Tablet',
          timingJson,
          med.food_relation || med.foodRelation || 'After Food',
          med.medium_instructions || med.instructions || '',
          med.duration || '5 Days',
          order++
        ]
      );
    }

    for (const test of tests) {
      if (!test.name) continue;
      await executeQuery(
        `INSERT INTO clinic_package_items 
         (package_id, item_type, name, test_category, display_order)
         VALUES (?, 'TEST', ?, ?, ?)`,
        [id, test.name, test.category || 'Blood', order++]
      );
    }

    return this.getPackageById(id, clinicId);
  }

  async verifyPackageReview(id, clinicId) {
    const result = await executeQuery(
      `UPDATE clinic_medicine_packages SET last_reviewed_at = NOW() WHERE id = ? AND clinic_id = ?`,
      [id, clinicId]
    );
    if (result.affectedRows === 0) return null;
    return this.getPackageById(id, clinicId);
  }

  async deletePackage(id, clinicId) {
    const result = await executeQuery(
      `DELETE FROM clinic_medicine_packages WHERE id = ? AND clinic_id = ?`,
      [id, clinicId]
    );
    return result.affectedRows > 0;
  }
}

module.exports = new ClinicSettingService();

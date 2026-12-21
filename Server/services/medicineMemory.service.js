const { executeQuery } = require('../config/db');

const AMBIGUOUS_MATCH = Symbol('AMBIGUOUS_MATCH');
const ALLOWED_PRESCRIBER_ROLES = ['doctor', 'admin'];

const normalizeMedText = (val) =>
  String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const normalizeMedIdentityKey = (med = {}) => {
  const name = normalizeMedText(med.name || med.medicine_name);
  if (!name) return '';
  const strength = normalizeMedText(med.strength);
  const type = normalizeMedText(med.medicine_type || med.medicineType);
  return `${name}|${strength}|${type}`;
};

const parseMedicationsJson = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string') {
        const inner = JSON.parse(parsed);
        return Array.isArray(inner) ? inner : [];
      }
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

/**
 * Build catalog lookups by ID and by normalized (name, strength, medicine_type).
 * Legacy rows without medicine_id match ONLY when exactly one catalog item shares that identity.
 */
const buildUniqueCatalogIndex = (catalogRows = []) => {
  const byId = new Map();
  const byIdentity = new Map();

  for (const row of catalogRows) {
    if (!row || row.id == null) continue;
    const idNum = Number(row.id);
    if (!Number.isInteger(idNum) || idNum <= 0) continue;
    byId.set(idNum, row);

    const key = normalizeMedIdentityKey(row);
    if (key) {
      if (!byIdentity.has(key)) {
        byIdentity.set(key, row);
      } else {
        byIdentity.set(key, AMBIGUOUS_MATCH);
      }
    }
  }

  return { byId, byIdentity };
};

const resolveCatalogMedicine = (med, byId, byIdentity) => {
  const rawId = med?.medicine_id;
  if (rawId !== undefined && rawId !== null && rawId !== '') {
    const idNum = Number(rawId);
    if (Number.isInteger(idNum) && idNum > 0) {
      const match = byId.get(idNum);
      return match ? { catalogRow: match, medicineId: idNum } : { catalogRow: null, medicineId: null };
    }
  }

  const key = normalizeMedIdentityKey(med);
  if (!key) {
    return { catalogRow: null, medicineId: null };
  }
  const unique = byIdentity.get(key);
  if (unique && unique !== AMBIGUOUS_MATCH) {
    return { catalogRow: unique, medicineId: Number(unique.id) };
  }
  return { catalogRow: null, medicineId: null };
};

/**
 * Verify a doctor/prescriber belongs to the given clinic and is active.
 */
const validateClinicDoctor = async (doctorId, clinicId, queryFn = executeQuery) => {
  const idNum = Number(doctorId);
  if (!Number.isInteger(idNum) || idNum <= 0 || !clinicId) return null;

  const rows = await queryFn(
    `SELECT id, role FROM users WHERE id = ? AND clinic_id = ? AND status = 'active' LIMIT 1`,
    [idNum, clinicId]
  );
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const user = rows[0];
  if (!ALLOWED_PRESCRIBER_ROLES.includes(String(user.role || '').toLowerCase())) {
    return null;
  }
  return user;
};

/**
 * Validate medicine_id values against clinic_medicines for clinicId (discarding cross-clinic/invalid IDs).
 * Optionally strips client-supplied prescribed_by_doctor_id so attribution remains server-owned.
 */
const sanitizeClinicMedicineIds = async (meds = [], clinicId, queryFn = executeQuery, options = {}) => {
  if (!Array.isArray(meds) || meds.length === 0) return [];
  const { stripPrescriberAttribution = false } = options || {};

  const normalizeMedObject = (med, allowedIds = null) => {
    if (!med || typeof med !== 'object') return med;
    const copy = { ...med };
    if (stripPrescriberAttribution) {
      delete copy.prescribed_by_doctor_id;
    }
    const medId = Number(copy.medicine_id);
    if (allowedIds && Number.isInteger(medId) && medId > 0 && allowedIds.has(medId)) {
      copy.medicine_id = medId;
    } else {
      delete copy.medicine_id;
    }
    return copy;
  };

  const candidateIds = Array.from(
    new Set(
      meds
        .map((m) => Number(m?.medicine_id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );

  if (candidateIds.length === 0) {
    return meds.map((m) => normalizeMedObject(m, null));
  }

  const placeholders = candidateIds.map(() => '?').join(',');
  const rows = await queryFn(
    `SELECT id FROM clinic_medicines WHERE clinic_id = ? AND id IN (${placeholders})`,
    [clinicId, ...candidateIds]
  );
  const allowedIds = new Set((rows || []).map((r) => Number(r.id)));

  return meds.map((m) => normalizeMedObject(m, allowedIds));
};

const extractLastPrescription = (med = {}) => ({
  dosage: med.dosage ?? '',
  dose_unit: med.dose_unit ?? '',
  route: med.route ?? '',
  frequency: med.frequency ?? '',
  timing: Array.isArray(med.timing) ? med.timing : (med.timing || []),
  pattern: med.pattern ?? '',
  duration: med.duration ?? '',
  foodRelation: med.foodRelation !== undefined ? med.foodRelation : (med.food_relation ?? ''),
  quantity: med.quantity ?? '',
  sos_reason: med.sos_reason ?? '',
  minimum_interval: med.minimum_interval ?? '',
  minimum_interval_unit: med.minimum_interval_unit || 'Hours',
  maximum_dose_per_day: med.maximum_dose_per_day ?? '',
});

const toTimestampMs = (val) => {
  if (!val) return 0;
  const t = new Date(val).getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * Derive smart medicine memory from saved consultations for (clinicId, targetDoctorId).
 * Never exposes patient data and never maintains separate counters.
 */
const getMedicineMemory = async ({ clinicId, targetDoctorId }) => {
  const docId = Number(targetDoctorId);
  if (!clinicId || !Number.isInteger(docId) || docId <= 0) {
    return { doctor_id: null, items: [] };
  }

  const [catalogRows, consultations] = await Promise.all([
    executeQuery(
      `SELECT id, name, generic_name, medicine_type, strength, category, manufacturer,
              default_dosage, default_duration, default_food_relation, default_instructions, is_active
       FROM clinic_medicines
       WHERE clinic_id = ?`,
      [clinicId]
    ),
    executeQuery(
      `SELECT c.id, c.doctor_id, c.medications, c.created_at, c.updated_at
       FROM consultations c
       JOIN patients p ON c.patient_id = p.id
       WHERE p.clinic_id = ?
         AND c.is_deleted = 0
         AND p.is_deleted = 0
         AND c.medications IS NOT NULL
       ORDER BY COALESCE(c.created_at, c.updated_at) DESC, c.id DESC`,
      [clinicId]
    ),
  ]);

  const { byId, byIdentity } = buildUniqueCatalogIndex(catalogRows || []);
  const memoryMap = new Map();

  for (const row of consultations || []) {
    const meds = parseMedicationsJson(row.medications);
    if (!Array.isArray(meds) || meds.length === 0) continue;

    const rowDate = row.created_at || row.updated_at || null;
    const rowTs = toTimestampMs(rowDate);
    const seenKeysInConsult = new Set();

    for (const med of meds) {
      if (!med || typeof med !== 'object') continue;
      if (String(med.status || 'ACTIVE').toUpperCase() === 'CANCELLED') continue;

      const rawName = String(med.name || med.medicine_name || '').trim();
      if (!rawName) continue;

      const prescriberId =
        med.prescribed_by_doctor_id !== undefined && med.prescribed_by_doctor_id !== null
          ? Number(med.prescribed_by_doctor_id)
          : (row.doctor_id !== undefined && row.doctor_id !== null ? Number(row.doctor_id) : null);

      if (prescriberId !== docId) continue;

      const { catalogRow, medicineId } = resolveCatalogMedicine(med, byId, byIdentity);
      const entryKey = medicineId
        ? `cat:${medicineId}`
        : `custom:${normalizeMedIdentityKey(med)}`;

      if (seenKeysInConsult.has(entryKey)) continue;
      seenKeysInConsult.add(entryKey);

      let entry = memoryMap.get(entryKey);
      if (!entry) {
        entry = {
          key: entryKey,
          medicine_id: medicineId,
          name: catalogRow?.name || rawName,
          generic_name: catalogRow?.generic_name || String(med.generic_name || '').trim(),
          medicine_type: catalogRow?.medicine_type || String(med.medicine_type || med.medicineType || '').trim(),
          strength: catalogRow?.strength ?? (String(med.strength || '').trim() || null),
          usage_count: 0,
          last_used_date: rowDate,
          _lastTs: rowTs,
          _lastConsultId: Number(row.id) || 0,
          last_prescription: extractLastPrescription(med),
          _instructionsMap: new Map(),
        };
        memoryMap.set(entryKey, entry);
      }

      entry.usage_count += 1;

      const isNewer =
        rowTs > entry._lastTs ||
        (rowTs === entry._lastTs && (Number(row.id) || 0) > entry._lastConsultId);

      if (isNewer) {
        entry.last_used_date = rowDate;
        entry._lastTs = rowTs;
        entry._lastConsultId = Number(row.id) || 0;
        entry.last_prescription = extractLastPrescription(med);
      }

      const instrText = String(med.instructions || '').trim();
      if (instrText) {
        const instrKey = instrText.replace(/\s+/g, ' ').toLowerCase();
        const existingInstr = entry._instructionsMap.get(instrKey);
        if (!existingInstr) {
          entry._instructionsMap.set(instrKey, {
            text: instrText,
            count: 1,
            last_used_date: rowDate,
            _lastTs: rowTs,
          });
        } else {
          existingInstr.count += 1;
          if (rowTs > existingInstr._lastTs) {
            existingInstr.text = instrText;
            existingInstr.last_used_date = rowDate;
            existingInstr._lastTs = rowTs;
          }
        }
      }
    }
  }

  const items = Array.from(memoryMap.values())
    .map((entry) => {
      const instructions = Array.from(entry._instructionsMap.values())
        .sort((a, b) => b.count - a.count || b._lastTs - a._lastTs || a.text.localeCompare(b.text))
        .map((ins) => ({
          text: ins.text,
          count: ins.count,
          frequent: ins.count >= 2,
          last_used_date: ins.last_used_date,
        }));

      return {
        key: entry.key,
        medicine_id: entry.medicine_id,
        name: entry.name,
        generic_name: entry.generic_name,
        medicine_type: entry.medicine_type,
        strength: entry.strength,
        usage_count: entry.usage_count,
        last_used_date: entry.last_used_date,
        last_prescription: entry.last_prescription,
        instructions,
      };
    })
    .sort((a, b) =>
      b.usage_count - a.usage_count ||
      toTimestampMs(b.last_used_date) - toTimestampMs(a.last_used_date) ||
      a.name.localeCompare(b.name)
    );

  return {
    doctor_id: docId,
    items,
  };
};

/**
 * Derive smart test memory from saved consultations for (clinicId, targetDoctorId).
 * Mirrors getMedicineMemory without duplicating patient data or separate counters.
 */
const ALLOWED_TEST_URGENCIES = new Set(['routine', 'urgent', 'stat']);

const getTestMemory = async ({ clinicId, targetDoctorId }) => {
  const docId = Number(targetDoctorId);
  if (!clinicId || !Number.isInteger(docId) || docId <= 0) {
    return { doctor_id: null, items: [] };
  }

  const [catalogRows, consultations] = await Promise.all([
    executeQuery(
      `SELECT id, name, category, is_active
       FROM clinic_tests
       WHERE clinic_id = ?`,
      [clinicId]
    ),
    executeQuery(
      `SELECT c.id, c.doctor_id, c.tests_recommended, c.created_at, c.updated_at
       FROM consultations c
       JOIN patients p ON c.patient_id = p.id
       WHERE p.clinic_id = ?
         AND c.is_deleted = 0
         AND p.is_deleted = 0
         AND c.tests_recommended IS NOT NULL
       ORDER BY COALESCE(c.created_at, c.updated_at) DESC, c.id DESC`,
      [clinicId]
    ),
  ]);

  const catalogByName = new Map();
  for (const row of catalogRows || []) {
    const key = normalizeMedText(row?.name);
    if (key && !catalogByName.has(key)) {
      catalogByName.set(key, row);
    }
  }

  const memoryMap = new Map();

  for (const row of consultations || []) {
    const rawTests = parseMedicationsJson(row.tests_recommended);
    if (!Array.isArray(rawTests) || rawTests.length === 0) continue;

    const rowDate = row.created_at || row.updated_at || null;
    const rowTs = toTimestampMs(rowDate);
    const seenKeysInConsult = new Set();

    for (const item of rawTests) {
      const testObj = typeof item === 'string' ? { name: item } : item;
      if (!testObj || typeof testObj !== 'object') continue;
      if (String(testObj.status || 'ACTIVE').toUpperCase() === 'CANCELLED') continue;

      const rawName = String(testObj.name || testObj.test_name || '').trim();
      if (!rawName) continue;

      const prescriberId =
        testObj.prescribed_by_doctor_id !== undefined && testObj.prescribed_by_doctor_id !== null
          ? Number(testObj.prescribed_by_doctor_id)
          : (row.doctor_id !== undefined && row.doctor_id !== null ? Number(row.doctor_id) : null);

      if (prescriberId !== docId) continue;

      const normName = normalizeMedText(rawName);
      const catalogRow = catalogByName.get(normName) || null;
      const testId = catalogRow ? Number(catalogRow.id) : null;
      const entryKey = testId ? `cat:${testId}` : `custom:${normName}`;

      if (seenKeysInConsult.has(entryKey)) continue;
      seenKeysInConsult.add(entryKey);

      const rawUrgency = String(testObj.urgency || '').trim().toLowerCase();
      const urgency = ALLOWED_TEST_URGENCIES.has(rawUrgency) ? rawUrgency : 'routine';
      const instrText = String(testObj.instructions || '').trim();
      const category = String(catalogRow?.category || testObj.category || 'other').trim() || 'other';

      let entry = memoryMap.get(entryKey);
      if (!entry) {
        entry = {
          key: entryKey,
          test_id: testId,
          name: catalogRow?.name || rawName,
          category,
          usage_count: 0,
          last_used_date: rowDate,
          _lastTs: rowTs,
          _lastConsultId: Number(row.id) || 0,
          last_urgency: urgency,
          last_instructions: instrText,
        };
        memoryMap.set(entryKey, entry);
      }

      entry.usage_count += 1;

      const isNewer =
        rowTs > entry._lastTs ||
        (rowTs === entry._lastTs && (Number(row.id) || 0) > entry._lastConsultId);

      if (isNewer) {
        entry.last_used_date = rowDate;
        entry._lastTs = rowTs;
        entry._lastConsultId = Number(row.id) || 0;
        entry.last_urgency = urgency;
        if (instrText) entry.last_instructions = instrText;
      } else if (!entry.last_instructions && instrText) {
        entry.last_instructions = instrText;
      }
    }
  }

  const items = Array.from(memoryMap.values())
    .map((entry) => ({
      key: entry.key,
      test_id: entry.test_id,
      name: entry.name,
      category: entry.category,
      usage_count: entry.usage_count,
      frequent: entry.usage_count >= 2,
      last_used_date: entry.last_used_date,
      last_urgency: entry.last_urgency,
      last_instructions: entry.last_instructions,
    }))
    .sort((a, b) =>
      b.usage_count - a.usage_count ||
      toTimestampMs(b.last_used_date) - toTimestampMs(a.last_used_date) ||
      a.name.localeCompare(b.name)
    );

  return {
    doctor_id: docId,
    items,
  };
};

/**
 * Derive smart text memory for Diagnosis, Clinical Notes, Examination, and History
 * from saved consultations for (clinicId, targetDoctorId).
 * Splits multi-line / bullet entries into clean reusable suggestions with frequency counts.
 */
const stripLeadingBullet = (line) =>
  String(line ?? '')
    .replace(/^\s*[•*-]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

const getClinicalTextMemory = async ({ clinicId, targetDoctorId }) => {
  const docId = Number(targetDoctorId);
  const empty = {
    doctor_id: null,
    diagnosisProvisional: [],
    diagnosisNotes: [],
    examination: [],
    history: [],
    developmentHistory: [],
  };
  if (!clinicId || !Number.isInteger(docId) || docId <= 0) {
    return empty;
  }

  const consultations = await executeQuery(
    `SELECT c.id, c.doctor_id, c.diagnosis_provisional, c.diagnosis_notes,
            c.examination, c.history, c.development_history, c.created_at, c.updated_at
     FROM consultations c
     JOIN patients p ON c.patient_id = p.id
     WHERE p.clinic_id = ?
       AND c.doctor_id = ?
       AND c.is_deleted = 0
       AND p.is_deleted = 0
     ORDER BY COALESCE(c.created_at, c.updated_at) DESC, c.id DESC`,
    [clinicId, docId]
  );

  const fieldDefs = [
    { key: 'diagnosisProvisional', col: 'diagnosis_provisional' },
    { key: 'diagnosisNotes', col: 'diagnosis_notes' },
    { key: 'examination', col: 'examination' },
    { key: 'history', col: 'history' },
    { key: 'developmentHistory', col: 'development_history' },
  ];
  const maps = Object.fromEntries(fieldDefs.map((f) => [f.key, new Map()]));

  for (const row of consultations || []) {
    const rowDate = row.created_at || row.updated_at || null;
    const rowTs = toTimestampMs(rowDate);

    for (const { key, col } of fieldDefs) {
      const rawVal = row[col];
      if (!rawVal) continue;
      const seenInConsult = new Set();
      const lines = String(rawVal).split(/\r?\n/);

      for (const rawLine of lines) {
        const clean = stripLeadingBullet(rawLine);
        if (!clean || clean.length < 2) continue;
        const normKey = clean.toLowerCase();
        if (seenInConsult.has(normKey)) continue;
        seenInConsult.add(normKey);

        const fieldMap = maps[key];
        const existing = fieldMap.get(normKey);
        if (!existing) {
          fieldMap.set(normKey, {
            text: clean,
            count: 1,
            last_used_date: rowDate,
            _lastTs: rowTs,
          });
        } else {
          existing.count += 1;
          if (rowTs > existing._lastTs) {
            existing.text = clean;
            existing.last_used_date = rowDate;
            existing._lastTs = rowTs;
          }
        }
      }
    }
  }

  const finalize = (fieldMap) =>
    Array.from(fieldMap.values())
      .sort((a, b) => b.count - a.count || b._lastTs - a._lastTs || a.text.localeCompare(b.text))
      .slice(0, 100)
      .map((entry) => ({
        text: entry.text,
        count: entry.count,
        frequent: entry.count >= 2,
        last_used_date: entry.last_used_date,
      }));

  return {
    doctor_id: docId,
    diagnosisProvisional: finalize(maps.diagnosisProvisional),
    diagnosisNotes: finalize(maps.diagnosisNotes),
    examination: finalize(maps.examination),
    history: finalize(maps.history),
    developmentHistory: finalize(maps.developmentHistory),
  };
};

module.exports = {
  AMBIGUOUS_MATCH,
  normalizeMedText,
  normalizeMedIdentityKey,
  parseMedicationsJson,
  buildUniqueCatalogIndex,
  resolveCatalogMedicine,
  validateClinicDoctor,
  sanitizeClinicMedicineIds,
  getMedicineMemory,
  getTestMemory,
  getClinicalTextMemory,
};


const { executeQuery, executeTransaction } = require('../config/db');
const auditService = require('./audit.service');
const mailerService = require('./mailer.service');
const whatsappService = require('./whatsapp.service');
const { getClinicNotificationSettings } = require('./notification.service');
const { decrypt } = require('../utils/encryption.util');
const moment = require('moment-timezone');
const { CLINIC_TIMEZONE, getClinicTodayDate, getClinicNowDateTime } = require('../utils/clinicDate.util');
const { maskPhone, safeErrorMeta } = require('../utils/logRedactor.util');
const {
  validateClinicDoctor,
  sanitizeClinicMedicineIds,
} = require('./medicineMemory.service');
const { buildFileTokens } = require('../utils/fileAccess.util');

// Helper: safely parse a value that may already be a parsed object (MySQL JSON columns auto-parse)
const safeJsonParse = (value) => {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object') return value; // already parsed by MySQL driver
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === 'string') {
        try { return JSON.parse(parsed); } catch (e) { return parsed; }
      }
      return parsed;
    } catch (e) { return value; }
  }
  return value;
};

const parseDegreesField = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return String(raw).split(',').map(d => d.trim()).filter(Boolean);
  }
};

// Helper: format consultation object by parsing JSON fields
const formatConsultation = (consultation) => {
  if (!consultation) return null;
  const formatted = { ...consultation };
  const jsonFields = ['tests_recommended', 'medications', 'doctor_advice', 'ai_analysis', 'vitals'];
  jsonFields.forEach(field => {
    if (formatted[field] !== undefined) {
      formatted[field] = safeJsonParse(formatted[field]);
    }
  });
  if (formatted.doctor_degree !== undefined) {
    formatted.doctor_degrees = parseDegreesField(formatted.doctor_degree);
  }
  return formatted;
};

// Helper: compare two JSON-serialisable values by stringified form
const jsonEqual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// [DOSE-UNIT-2] Inline pattern validator for progressive medications
const isValidPatternString = (p) => typeof p === 'string' && /^[01](-[01]){1,3}$/.test(p.trim()) && p.includes('1');

const VALID_TIMING_SLOTS = ['morning', 'afternoon', 'evening', 'night'];

const normalizeSavedTiming = (rawTiming) => {
  let timingVal = rawTiming;
  if (typeof timingVal === 'string') {
    const trimmed = timingVal.trim();
    if (!trimmed) return [];
    try {
      timingVal = JSON.parse(trimmed);
    } catch {
      const lower = trimmed.toLowerCase();
      return VALID_TIMING_SLOTS.filter((slot) => lower.includes(slot));
    }
  }
  if (Array.isArray(timingVal)) {
    return timingVal
      .map((v) => String(v).toLowerCase().trim())
      .filter((v) => VALID_TIMING_SLOTS.includes(v));
  }
  if (timingVal && typeof timingVal === 'object') {
    return VALID_TIMING_SLOTS.filter((slot) => Boolean(timingVal[slot]));
  }
  return [];
};

// Helper: Normalize progressive medications to guarantee sequence order and status
const processProgressiveMedications = (meds = []) => {
  if (!Array.isArray(meds)) return [];
  return meds.map((med, index) => {
    const timingVal = normalizeSavedTiming(med.timing);
    const rawMedId = med.medicine_id;
    const parsedMedId =
      rawMedId !== undefined && rawMedId !== null && rawMedId !== '' && Number.isInteger(Number(rawMedId)) && Number(rawMedId) > 0
        ? Number(rawMedId)
        : null;
    return {
      id: med.id || `med_${Date.now()}_${index}`,
      ...(parsedMedId !== null ? { medicine_id: parsedMedId } : {}),
      name: med.name || '',
      generic_name: med.generic_name || '',
      medicine_type: med.medicine_type || med.medicineType || '',
      strength: med.strength || '',
      composition: med.composition || '',
      route: med.route || 'Oral',
      dosage: med.dosage ?? '',
      ...(med.dose_unit ? { dose_unit: String(med.dose_unit).trim().slice(0, 30) } : {}), // [DOSE-UNIT]
      ...(isValidPatternString(med.pattern) ? { pattern: med.pattern.trim() } : {}), // [DOSE-UNIT-2]
      frequency: med.frequency || '',
      quantity: med.quantity ?? '',
      sos_reason: med.sos_reason || '',
      minimum_interval: med.minimum_interval ?? '',
      minimum_interval_unit: med.minimum_interval_unit || 'Hours',
      maximum_dose_per_day: med.maximum_dose_per_day ?? '',
      timing: timingVal,
      duration: med.duration ?? '',
      foodRelation: med.foodRelation === '' ? '' : (med.foodRelation || 'afterFood'), // [DOSE-UNIT-2]
      instructions: med.instructions || '',
      status: med.status || 'ACTIVE', // 'ACTIVE' | 'CANCELLED' | 'COMPLETED'
      display_order: typeof med.display_order === 'number' ? med.display_order : (index + 1)
    };
  }).sort((a, b) => a.display_order - b.display_order);
};

// Helper: Compare two normalized medication prescriptions (ignoring display_order / server attribution)
const MEDICATION_CONTENT_FIELDS = [
  'medicine_id',
  'name',
  'generic_name',
  'medicine_type',
  'strength',
  'composition',
  'route',
  'dosage',
  'dose_unit',
  'pattern',
  'frequency',
  'quantity',
  'sos_reason',
  'minimum_interval',
  'minimum_interval_unit',
  'maximum_dose_per_day',
  'timing',
  'duration',
  'foodRelation',
  'instructions',
  'status',
];

const pickMedContent = (med = {}) => {
  const out = {};
  for (const key of MEDICATION_CONTENT_FIELDS) {
    if (med[key] !== undefined && med[key] !== null) {
      out[key] = med[key];
    }
  }
  return out;
};

const areMedicationPrescriptionsEqual = (a, b) => {
  const normA = processProgressiveMedications([a])[0] || a;
  const normB = processProgressiveMedications([b])[0] || b;
  return jsonEqual(pickMedContent(normA), pickMedContent(normB));
};

const applyMedicationAttributionOnUpdate = (normalizedMeds = [], existingMeds = [], actingDoctorId) => {
  const existingById = new Map();
  for (const item of existingMeds) {
    if (item && item.id !== undefined && item.id !== null) {
      existingById.set(String(item.id), item);
    }
  }
  const docIdNum = Number(actingDoctorId);
  return normalizedMeds.map((med) => {
    const prev = med?.id !== undefined && med?.id !== null ? existingById.get(String(med.id)) : null;
    if (!prev || !areMedicationPrescriptionsEqual(prev, med)) {
      return Number.isInteger(docIdNum) && docIdNum > 0
        ? { ...med, prescribed_by_doctor_id: docIdNum }
        : med;
    }
    if (prev.prescribed_by_doctor_id !== undefined && prev.prescribed_by_doctor_id !== null) {
      return { ...med, prescribed_by_doctor_id: Number(prev.prescribed_by_doctor_id) };
    }
    return med;
  });
};

const applyMedicationAttributionOnInsert = (normalizedMeds = [], actingDoctorId) => {
  const docIdNum = Number(actingDoctorId);
  if (!Number.isInteger(docIdNum) || docIdNum <= 0) return normalizedMeds;
  return normalizedMeds.map((med) => ({
    ...med,
    prescribed_by_doctor_id: docIdNum,
  }));
};

// Helper: Normalize progressive tests
const processProgressiveTests = (tests = []) => {
  if (!Array.isArray(tests)) return [];
  return tests.map((test, index) => ({
    id: test.id || `test_${Date.now()}_${index}`,
    name: typeof test === 'string' ? test : (test.name || ''),
    category: test.category || 'General',
    urgency: test.urgency || 'routine',
    instructions: test.instructions || '',
    status: test.status || 'ACTIVE', // 'ACTIVE' | 'CANCELLED'
    display_order: typeof test.display_order === 'number' ? test.display_order : (index + 1)
  })).sort((a, b) => a.display_order - b.display_order);
};

// Helper: Normalize progressive advice
const processProgressiveAdvice = (adviceInput) => {
  if (!adviceInput) return [];
  let adviceArray = [];
  if (typeof adviceInput === 'string') {
    try {
      const parsed = JSON.parse(adviceInput);
      if (Array.isArray(parsed)) {
        adviceArray = parsed;
      } else {
        adviceArray = [{ id: `adv_${Date.now()}_0`, text: String(adviceInput), status: 'ACTIVE', display_order: 1 }];
      }
    } catch(e) {
      adviceArray = [{ id: `adv_${Date.now()}_0`, text: adviceInput, status: 'ACTIVE', display_order: 1 }];
    }
  } else if (Array.isArray(adviceInput)) {
    adviceArray = adviceInput;
  }

  return adviceArray.map((adv, index) => ({
    id: adv.id || `adv_${Date.now()}_${index}`,
    text: adv.text || '',
    status: adv.status || 'ACTIVE', // 'ACTIVE' | 'CANCELLED'
    display_order: typeof adv.display_order === 'number' ? adv.display_order : (index + 1)
  })).sort((a, b) => a.display_order - b.display_order);
};

// Helper: compute structured YYYY-MM-DD follow-up date using IST calendar arithmetic
const computeFollowUpDate = (baseDate, value, unit) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || !unit) return null;
  const cleanUnit = String(unit).trim().toLowerCase();
  if (!['days', 'weeks', 'months'].includes(cleanUnit)) return null;

  const m = baseDate ? moment(baseDate).tz(CLINIC_TIMEZONE) : moment().tz(CLINIC_TIMEZONE);
  if (!m.isValid()) return null;

  return m.add(num, cleanUnit).format('YYYY-MM-DD');
};

let followUpVarcharEnsured = false;

const ensureFollowUpVarcharColumn = async () => {
  if (followUpVarcharEnsured) return;
  try {
    const cols = await executeQuery("SHOW COLUMNS FROM consultations LIKE 'follow_up_days'");
    if (cols.length > 0 && !String(cols[0].Type || '').toLowerCase().includes('varchar')) {
      await executeQuery("ALTER TABLE `consultations` MODIFY COLUMN `follow_up_days` VARCHAR(100) DEFAULT '0'");
    }
    followUpVarcharEnsured = true;
  } catch (err) {
    console.warn('Could not verify/alter consultations.follow_up_days:', err.message);
  }
};

// Upsert consultation — UPDATE today's existing row if different, INSERT if new day, no-op if same
const saveConsultation = async (consultationData, doctorId, clinic_id) => {
  try {
    const {
      patientId,
      vitals,
      diagnosisProvisional,
      diagnosisNotes,
      history,
      developmentHistory,
      examination,
      chiefComplaint,
      testsRecommended,
      medications,
      doctorAdvice,
      doctorAdviceStatus = 'ACTIVE',
      followUpDays,
      followUpValue,
      followUpUnit,
      followUpInstructions,
      followUpStatus = 'ACTIVE',
      aiAnalysis,
      voiceTranscript
    } = consultationData;

    const requestedDoctorId = consultationData.doctorId !== undefined && consultationData.doctorId !== null
      ? Number(consultationData.doctorId)
      : null;

    if (requestedDoctorId !== null) {
      if (!Number.isInteger(requestedDoctorId) || requestedDoctorId <= 0) {
        const err = new Error('Invalid doctorId');
        err.statusCode = 400;
        throw err;
      }
      const validDoc = await validateClinicDoctor(requestedDoctorId, clinic_id);
      if (!validDoc) {
        const err = new Error('Selected doctor not found or does not belong to your clinic');
        err.statusCode = 403;
        throw err;
      }
    }

    const effectiveDoctorId = requestedDoctorId !== null ? requestedDoctorId : doctorId;
    const normalizedDiagnosisProvisional = String(diagnosisProvisional || '').trim();

    if (!patientId) throw new Error('Patient ID is required');

    // Confirm active patient exists and belongs to the user's clinic
    const patientResult = await executeQuery(
      'SELECT id, doctor_id, assigned_from_doctor_id, status FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
      [patientId, clinic_id]
    );
    if (patientResult.length === 0) throw new Error('Patient not found or unauthorized for your clinic');
    const patientRecord = patientResult[0];

    // Backend Lock: If patient is assigned out to another doctor and not completed yet,
    // assigning doctor cannot edit or save the consultation!
    if (
      patientRecord.doctor_id &&
      Number(patientRecord.doctor_id) !== Number(effectiveDoctorId) &&
      Number(patientRecord.assigned_from_doctor_id) === Number(effectiveDoctorId) &&
      patientRecord.status !== 'completed'
    ) {
      throw new Error('This patient is currently assigned to another doctor. You cannot save or edit clinical notes until the assigned doctor completes the consultation.');
    }

    const normalizedMeds = await sanitizeClinicMedicineIds(
      processProgressiveMedications(medications),
      clinic_id
    );
    const normalizedTests = processProgressiveTests(testsRecommended);
    const normalizedAdvice = processProgressiveAdvice(doctorAdvice);
    const normalizedFollowUp =
      followUpDays !== undefined && followUpDays !== null && String(followUpDays).trim() !== ''
        ? String(followUpDays).trim()
        : '0';

    const parsedFollowUpVal =
      followUpValue !== undefined && followUpValue !== null && String(followUpValue).trim() !== ''
        ? parseInt(followUpValue, 10)
        : null;
    const normalizedFollowUpValue = Number.isInteger(parsedFollowUpVal) && parsedFollowUpVal > 0 ? parsedFollowUpVal : null;
    const rawUnit = followUpUnit ? String(followUpUnit).trim().toLowerCase() : null;
    const normalizedFollowUpUnit =
      normalizedFollowUpValue && ['days', 'weeks', 'months'].includes(rawUnit)
        ? rawUnit
        : null;

    await ensureFollowUpVarcharColumn();

    // Prepare JSON strings for comparison and storage
    const testsJson     = normalizedTests.length ? JSON.stringify(normalizedTests) : null;
    const adviceJson    = normalizedAdvice.length ? JSON.stringify(normalizedAdvice) : null;
    const aiJson        = aiAnalysis               ? JSON.stringify(aiAnalysis)       : null;
    const vitalsJson    = vitals ? (typeof vitals === 'string' ? vitals : JSON.stringify(vitals)) : null;

    const requestedConsultationId = consultationData.consultationId === undefined || consultationData.consultationId === null
      ? null
      : Number(consultationData.consultationId);
    if (requestedConsultationId !== null && (!Number.isInteger(requestedConsultationId) || requestedConsultationId < 1)) {
      throw new Error('Invalid consultation ID');
    }

    // Historical edits target their exact row; regular saves retain today's upsert behavior.
    const existingRows = requestedConsultationId
      ? await executeQuery(
          'SELECT * FROM consultations WHERE id = ? AND patient_id = ? AND is_deleted = 0 LIMIT 1',
          [requestedConsultationId, patientId]
        )
      : await executeQuery(
          `SELECT * FROM consultations WHERE patient_id = ? AND is_deleted = 0 AND DATE(created_at) = ? ORDER BY created_at DESC LIMIT 1`,
          [patientId, getClinicTodayDate()]
        );

    if (requestedConsultationId && existingRows.length === 0) {
      throw new Error('Consultation not found for this patient');
    }

    if (existingRows.length > 0) {
      const existing = existingRows[0];

      // Parse existing JSON fields for comparison (treat SQL NULL as empty [] to match normalized arrays)
      const existingTests = Array.isArray(safeJsonParse(existing.tests_recommended)) ? safeJsonParse(existing.tests_recommended) : [];
      const existingMeds  = Array.isArray(safeJsonParse(existing.medications)) ? safeJsonParse(existing.medications) : [];
      const medsWithAttribution = applyMedicationAttributionOnUpdate(normalizedMeds, existingMeds, effectiveDoctorId);
      const medsJson = medsWithAttribution.length ? JSON.stringify(medsWithAttribution) : null;

      const parsedExistingAdvice = safeJsonParse(existing.doctor_advice);
      const existingAdvice = Array.isArray(parsedExistingAdvice)
        ? parsedExistingAdvice
        : (parsedExistingAdvice ? processProgressiveAdvice(parsedExistingAdvice) : []);
      const nextFollowUpDate = computeFollowUpDate(existing.created_at || new Date(), normalizedFollowUpValue, normalizedFollowUpUnit);
      const existingFollowUpVal = existing.follow_up_value !== null && existing.follow_up_value !== undefined ? Number(existing.follow_up_value) : null;
      const existingFollowUpUnit = existing.follow_up_unit || null;

      // Compare every field that the doctor can edit
      const hasChanges =
        (existing.diagnosis_provisional  || '') !== normalizedDiagnosisProvisional ||
        (existing.diagnosis_notes        || '') !== (diagnosisNotes        || '') ||
        (existing.history                || '') !== (history               || '') ||
        (chiefComplaint !== undefined && (existing.chief_complaint || '') !== (chiefComplaint || '')) ||
        (existing.development_history    || '') !== (developmentHistory    || '') ||
        (existing.examination            || '') !== (examination            || '') ||
        String(existing.follow_up_days ?? '0') !== normalizedFollowUp ||
        existingFollowUpVal !== normalizedFollowUpValue ||
        existingFollowUpUnit !== normalizedFollowUpUnit ||
        (existing.follow_up_instructions || '') !== (followUpInstructions  || '') ||
        (existing.follow_up_status       || 'ACTIVE') !== (followUpStatus  || 'ACTIVE') ||
        (existing.voice_transcript       || '') !== (voiceTranscript       || '') ||
        (vitalsJson && vitalsJson !== existing.vitals) ||
        !jsonEqual(existingTests, normalizedTests) ||
        !jsonEqual(existingMeds,  medsWithAttribution)  ||
        !jsonEqual(existingAdvice, normalizedAdvice);

      if (!hasChanges) {
        // Nothing changed — return existing row with a no_changes flag
        const parsed = { ...existing };
        parsed.tests_recommended = existingTests;
        parsed.medications       = existingMeds;
        parsed.ai_analysis       = safeJsonParse(existing.ai_analysis);
        parsed.vitals            = safeJsonParse(existing.vitals);
        return { ...parsed, _action: 'no_changes' };
      }

      // Data changed — UPDATE the existing row and reset follow_up_reminder_sent = 0 so edited dates trigger reminders.
      // Preserve the original consultations.doctor_id on edit (falling back to effectiveDoctorId only if NULL);
      // per-medication prescribed_by_doctor_id records new/changed prescriber attribution.
      const nowIst = getClinicNowDateTime();
      await executeQuery(
        `UPDATE consultations SET
          diagnosis_provisional   = ?,
          diagnosis_notes         = ?,
          history                 = ?,
          chief_complaint         = COALESCE(?, chief_complaint),
          development_history     = ?,
          examination             = ?,
          tests_recommended       = ?,
          medications             = ?,
          doctor_advice           = ?,
          follow_up_days          = ?,
          follow_up_value         = ?,
          follow_up_unit          = ?,
          follow_up_date          = ?,
          follow_up_reminder_sent = 0,
          follow_up_instructions  = ?,
          follow_up_status        = ?,
          voice_transcript        = ?,
          ai_analysis             = ?,
          doctor_id               = COALESCE(doctor_id, ?),
          vitals                  = COALESCE(?, vitals),
          updated_at              = ?
         WHERE id = ?`,
        [
          normalizedDiagnosisProvisional,
          diagnosisNotes      || null,
          history             || null,
          chiefComplaint      || null,
          developmentHistory  || null,
          examination         || null,
          testsJson,
          medsJson,
          adviceJson,
          normalizedFollowUp,
          normalizedFollowUpValue,
          normalizedFollowUpUnit,
          nextFollowUpDate,
          followUpInstructions|| null,
          followUpStatus,
          voiceTranscript     || '',
          aiJson,
          effectiveDoctorId,
          vitalsJson,
          nowIst,
          existing.id
        ]
      );

      if (history || chiefComplaint) {
        await executeQuery(
          `UPDATE patients SET 
            history = COALESCE(?, history),
            chief_complaint = COALESCE(?, chief_complaint)
           WHERE id = ? AND clinic_id = ?`,
          [history || null, chiefComplaint || null, patientId, clinic_id]
        ).catch(() => {});
      }

      const updated = await getConsultationById(existing.id, clinic_id);
      return { ...updated, _action: 'updated' };
    }

    // No consultation today — INSERT new row
    const medsWithAttribution = applyMedicationAttributionOnInsert(normalizedMeds, effectiveDoctorId);
    const medsJson = medsWithAttribution.length ? JSON.stringify(medsWithAttribution) : null;
    
    // First, fetch the most recent vitals and chief complaint across all time to carry them forward
    const lastVisit = await executeQuery(
      `SELECT vitals, chief_complaint, history FROM consultations WHERE patient_id = ? AND is_deleted = 0 ORDER BY created_at DESC LIMIT 1`,
      [patientId]
    );
    const lastVitals = lastVisit.length > 0 ? lastVisit[0].vitals : null;
    const lastChiefComp = lastVisit.length > 0 ? lastVisit[0].chief_complaint : 'Patient consultation';
    const lastHistory = lastVisit.length > 0 ? lastVisit[0].history : null;

    const computedFollowUpDate = computeFollowUpDate(new Date(), normalizedFollowUpValue, normalizedFollowUpUnit);
    const nowIst = getClinicNowDateTime();

    const result = await executeQuery(
      `INSERT INTO consultations (
          patient_id, chief_complaint, history, vitals,
          diagnosis_provisional, diagnosis_notes, development_history, examination,
          tests_recommended, medications,
          doctor_advice, follow_up_days, follow_up_value, follow_up_unit, follow_up_date, follow_up_instructions, follow_up_status,
          voice_transcript, ai_analysis, doctor_id, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        patientId,
        chiefComplaint || lastChiefComp,
        history || lastHistory || null,
        vitalsJson || lastVitals,
        normalizedDiagnosisProvisional,
        diagnosisNotes      || null,
        developmentHistory  || null,
        examination         || null,
        testsJson,
        medsJson,
        adviceJson,
        normalizedFollowUp,
        normalizedFollowUpValue,
        normalizedFollowUpUnit,
        computedFollowUpDate,
        followUpInstructions|| null,
        followUpStatus,
        '',               // voice_transcript redacted
        aiJson,
        effectiveDoctorId,
        'active',
        nowIst,
        nowIst
      ]
    );

    if (history || chiefComplaint) {
      await executeQuery(
        `UPDATE patients SET 
          history = COALESCE(?, history),
          chief_complaint = COALESCE(?, chief_complaint)
         WHERE id = ? AND clinic_id = ?`,
        [history || null, chiefComplaint || null, patientId, clinic_id]
      ).catch(() => {});
    }

    const consultationId = result.insertId;
    await auditService.createConsultationAudit({ consultationId, ...consultationData }, effectiveDoctorId);

    const inserted = await getConsultationById(consultationId, clinic_id);
    return { ...inserted, _action: 'inserted' };
  } catch (error) {
    console.error('Error saving consultation:', error);
    throw error;
  }
};

/**
 * Helper to fetch all patient IDs linked by the same patient_code within a clinic.
 * Ensures clinic isolation: only returns IDs belonging to the given clinic_id.
 */
const getLinkedPatientIds = async (patientId, clinicId) => {
  if (!patientId || !clinicId) return [patientId];
  
  const [patient] = await executeQuery(
    'SELECT patient_code FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [patientId, clinicId]
  );

  if (!patient || !patient.patient_code) {
    return [patientId];
  }

  const rows = await executeQuery(
    'SELECT id FROM patients WHERE patient_code = ? AND clinic_id = ? AND is_deleted = 0',
    [patient.patient_code, clinicId]
  );

  const ids = rows.map(r => r.id);
  return ids.length > 0 ? ids : [patientId];
};

// Get consultations by patient ID with pagination (across all linked visits of patient_code)
const getConsultationsByPatientId = async (patientId, clinic_id, options = {}) => {
  try {
    const { page = 1, limit = 10, startDate, endDate } = options;
    // Parse as integers — MySQL 5.7 cannot use ? placeholders for LIMIT/OFFSET
    const safeLimit = Math.max(1, parseInt(limit, 10) || 10);
    const safePage  = Math.max(1, parseInt(page, 10)  || 1);
    const offset    = (safePage - 1) * safeLimit;

    // Phase 5: Fetch all linked patient IDs sharing same patient_code within clinic
    const linkedIds = await getLinkedPatientIds(patientId, clinic_id);
    const placeholders = linkedIds.map(() => '?').join(',');

    let whereClause = `WHERE c.patient_id IN (${placeholders}) AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0`;
    let params = [...linkedIds, clinic_id];

    if (startDate) {
      whereClause += ' AND DATE(c.created_at) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(c.created_at) <= ?';
      params.push(endDate);
    }

    // Get total count
    const countQuery = `SELECT COUNT(*) as total FROM consultations c JOIN patients p ON c.patient_id = p.id ${whereClause}`;
    const countResult = await executeQuery(countQuery, params);
    const total = countResult[0].total;

    // Get consultations with new schema
    const query = `
      SELECT 
        c.id, c.patient_id, c.chief_complaint, c.history, c.vitals,
        c.diagnosis_provisional, c.diagnosis_notes, c.development_history, c.examination,
        c.tests_recommended, c.medications,
        c.doctor_advice, c.doctor_advice_status, c.follow_up_days, c.follow_up_value, c.follow_up_unit, DATE_FORMAT(c.follow_up_date, '%Y-%m-%d') AS follow_up_date, c.follow_up_reminder_sent, c.follow_up_instructions, c.follow_up_status,
        c.voice_transcript, c.ai_analysis, c.doctor_id, u.name as doctor_name, c.status, c.created_at, c.updated_at
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      LEFT JOIN users u ON c.doctor_id = u.id
      ${whereClause}
      ORDER BY c.created_at DESC, c.id DESC
      LIMIT ${safeLimit} OFFSET ${offset}
    `;

    const consultations = await executeQuery(query, params);

    return {
      consultations: consultations.map(formatConsultation),
      pagination: {
        currentPage: safePage,
        totalPages: Math.ceil(total / safeLimit),
        totalRecords: total,
        recordsPerPage: safeLimit
      }
    };
  } catch (error) {
    console.error('Error getting consultations:', error);
    throw error;
  }
};

// Get latest consultation for patient across all linked visits
const getLatestConsultation = async (patientId, clinic_id) => {
  try {
    const linkedIds = await getLinkedPatientIds(patientId, clinic_id);
    const placeholders = linkedIds.map(() => '?').join(',');

    const query = `
      SELECT 
        c.id, c.patient_id, c.chief_complaint, c.history, c.vitals,
        c.diagnosis_provisional, c.diagnosis_notes, c.development_history, c.examination,
        c.tests_recommended, c.medications,
        c.doctor_advice, c.doctor_advice_status, c.follow_up_days, c.follow_up_value, c.follow_up_unit, DATE_FORMAT(c.follow_up_date, '%Y-%m-%d') AS follow_up_date, c.follow_up_reminder_sent, c.follow_up_instructions, c.follow_up_status,
        c.voice_transcript, c.ai_analysis, c.doctor_id, u.name as doctor_name, c.status, c.created_at, c.updated_at
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      LEFT JOIN users u ON c.doctor_id = u.id
      WHERE c.patient_id IN (${placeholders}) AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0
      ORDER BY c.created_at DESC, c.id DESC 
      LIMIT 1
    `;

    const consultations = await executeQuery(query, [...linkedIds, clinic_id]);
    
    if (consultations.length === 0) {
      return null;
    }

    const formatted = formatConsultation(consultations[0]);
    if (clinic_id && formatted.doctor_signature) {
      formatted.file_tokens = buildFileTokens([formatted.doctor_signature], clinic_id);
    }
    return formatted;
  } catch (error) {
    console.error('Error getting latest consultation:', error);
    throw error;
  }
};

// Get specific consultation by ID (clinic_id is optional for internal calls)
const getConsultationById = async (consultationId, clinic_id) => {
  try {
    let query;
    let params;

    if (clinic_id) {
      query = `
        SELECT 
          c.id, c.patient_id, c.chief_complaint, c.history, c.vitals,
          c.diagnosis_provisional, c.diagnosis_notes, c.development_history, c.examination,
          c.tests_recommended, c.medications,
          c.doctor_advice, c.doctor_advice_status, c.follow_up_days, c.follow_up_value, c.follow_up_unit, DATE_FORMAT(c.follow_up_date, '%Y-%m-%d') AS follow_up_date, c.follow_up_reminder_sent, c.follow_up_instructions, c.follow_up_status,
          c.voice_transcript, c.ai_analysis, COALESCE(c.doctor_id, p.doctor_id) as doctor_id,
          COALESCE(u.name, u_pat_doc.name) as doctor_name,
          dp.designation as doctor_designation,
          dp.degree as doctor_degree,
          dp.registration_number as doctor_registration_number,
          dp.signature as doctor_signature,
          c.status, c.created_at, c.updated_at
        FROM consultations c
        JOIN patients p ON c.patient_id = p.id
        LEFT JOIN users u ON c.doctor_id = u.id
        LEFT JOIN users u_pat_doc ON p.doctor_id = u_pat_doc.id
        LEFT JOIN doctor_profiles dp ON dp.user_id = COALESCE(c.doctor_id, p.doctor_id)
        WHERE c.id = ? AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0
      `;
      params = [consultationId, clinic_id];
    } else {
      // Internal call without clinic context (e.g. after INSERT)
      query = `
        SELECT 
          c.id, c.patient_id, c.chief_complaint, c.history, c.vitals,
          c.diagnosis_provisional, c.diagnosis_notes, c.development_history, c.examination,
          c.tests_recommended, c.medications,
          c.doctor_advice, c.doctor_advice_status, c.follow_up_days, c.follow_up_value, c.follow_up_unit, DATE_FORMAT(c.follow_up_date, '%Y-%m-%d') AS follow_up_date, c.follow_up_reminder_sent, c.follow_up_instructions, c.follow_up_status,
          c.voice_transcript, c.ai_analysis, COALESCE(c.doctor_id, p.doctor_id) as doctor_id,
          COALESCE(u.name, u_pat_doc.name) as doctor_name,
          dp.designation as doctor_designation,
          dp.degree as doctor_degree,
          dp.registration_number as doctor_registration_number,
          dp.signature as doctor_signature,
          c.status, c.created_at, c.updated_at
        FROM consultations c
        LEFT JOIN patients p ON c.patient_id = p.id
        LEFT JOIN users u ON c.doctor_id = u.id
        LEFT JOIN users u_pat_doc ON p.doctor_id = u_pat_doc.id
        LEFT JOIN doctor_profiles dp ON dp.user_id = COALESCE(c.doctor_id, p.doctor_id)
        WHERE c.id = ? AND c.is_deleted = 0 AND (p.id IS NULL OR p.is_deleted = 0)
      `;
      params = [consultationId];
    }

    const consultations = await executeQuery(query, params);
    
    if (consultations.length === 0) {
      return null;
    }

    const formatted = formatConsultation(consultations[0]);
    if (clinic_id && formatted.doctor_signature) {
      formatted.file_tokens = buildFileTokens([formatted.doctor_signature], clinic_id);
    }
    return formatted;
  } catch (error) {
    console.error('Error getting consultation by ID:', error);
    throw error;
  }
};

// NOTE: createPatient was removed from here (Bug #6).
// All patient creation must go through patient.service.createPatient which properly handles clinic_id.

/**
 * Delivers the prescription via WhatsApp and Email in the background.
 * @param {string} patientId - The patient ID
 * @param {string} clinicId - The clinic ID
 * @param {object} fileData - The file object from multer ({ path, filename })
 * @param {string} doctorName - The name of the doctor
 */
const deliverPrescription = async (patientId, clinicId, fileData, doctorName) => {
  let whatsappSent = false;
  let whatsappError = null;
  let whatsappDisabled = false;
  let emailSent = false;
  let emailError = null;
  let emailDisabled = false;

  try {
    const settings = await getClinicNotificationSettings(clinicId);
    whatsappDisabled = !settings.whatsapp;
    emailDisabled = !settings.email;

    if (whatsappDisabled && emailDisabled) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: whatsapp)`);
      console.log(`Notification skipped (disabled by clinic ${clinicId}: email)`);
      return {
        whatsappSent,
        whatsappError,
        whatsappDisabled,
        emailSent,
        emailError,
        emailDisabled
      };
    }

    // 1. Fetch Patient and Clinic in parallel
    const [patRes, clRes] = await Promise.all([
      executeQuery('SELECT name, phone, email FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0', [patientId, clinicId]),
      executeQuery('SELECT name FROM clinics WHERE id = ?', [clinicId])
    ]);

    const patient = patRes[0];
    const clinicName = clRes[0]?.name || 'Medical Clinic';

    if (!patient) throw new Error('Patient not found');

    const patientName = decrypt(patient.name);
    const patientPhone = decrypt(patient.phone);
    const patientEmail = decrypt(patient.email);

    // 2. Deliver via WhatsApp
    if (whatsappDisabled) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: whatsapp)`);
    } else {
      try {
        await whatsappService.sendPrescriptionNotification(
          patientPhone,
          patientName,
          clinicName,
          doctorName || 'Your Doctor',
          fileData.path
        );
        whatsappSent = true;
      } catch (waErr) {
        console.error(`WhatsApp prescription delivery FAILED for patient ${patientId} (${maskPhone(patientPhone)}):`, waErr.message);
        whatsappError = waErr.message || 'WhatsApp delivery failed';
      }
    }

    // 3. Deliver via Email with attachment
    if (emailDisabled) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: email)`);
    } else if (!patientEmail) {
      emailSent = false;
    } else {
      try {
        const attachment = {
          filename: `Prescription_${String(patientName || 'Patient').trim().replace(/\s+/g, '_')}.pdf`,
          path: fileData.path,
          contentType: 'application/pdf'
        };
        const delivered = await mailerService.sendStatusChangeEmail(patientId, clinicId, 'completed', [attachment]);
        emailSent = Boolean(delivered);
        if (!emailSent) {
          emailError = 'Email delivery failed (verify SMTP settings or recipient email)';
        }
      } catch (mailErr) {
        console.error(`Email prescription delivery FAILED for patient ${patientId}:`, mailErr.message);
        emailSent = false;
        emailError = mailErr.message || 'Email delivery failed';
      }
    }
  } catch (error) {
    console.error('Prescription delivery failed:', safeErrorMeta(error));
    whatsappError = whatsappError || error.message;
  }

  return {
    whatsappSent,
    whatsappError,
    whatsappDisabled,
    emailSent,
    emailError,
    emailDisabled
  };
};

module.exports = {
  computeFollowUpDate,
  processProgressiveMedications,
  saveConsultation,
  getConsultationsByPatientId,
  getLatestConsultation,
  getConsultationById,
  deliverPrescription
};

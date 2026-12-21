const crypto = require('crypto');
const db = require('../config/db');
const { executeQuery } = db;
const {
  CRITICAL_VITAL_THRESHOLDS,
  evaluateCriticalVitals,
  normalizeVitalStatus,
  resolveEffectiveVitalStatus,
  attachCriticalVitalsStatus,
} = require('../utils/vitals.util');

const runInTransaction = async (fn) => {
  if (typeof db.withTransaction === 'function') {
    return db.withTransaction(fn);
  }
  return fn(executeQuery, null);
};

// In-process per-identity async mutex (complements MySQL GET_LOCK across processes)
const localRegistrationLocks = new Map();
const withLocalRegistrationLock = async (lockKey, fn) => {
  const prev = localRegistrationLocks.get(lockKey) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const queued = prev.then(() => current);
  localRegistrationLocks.set(lockKey, queued);
  try {
    await prev;
    return await fn();
  } finally {
    release();
    if (localRegistrationLocks.get(lockKey) === queued) {
      localRegistrationLocks.delete(lockKey);
    }
  }
};
const fs = require('fs');
const path = require('path');
const { encrypt, decrypt } = require('../utils/encryption.util');
const { calculateHCZScore } = require('./hcZScore.service');
const notificationService = require('./notification.service');
const billingService = require('./billing.service');
const auditService = require('./audit.service');
const { sanitizeClinicMedicineIds, validateClinicDoctor } = require('./medicineMemory.service');
const {
  normalizePhone,
  hashPhone,
  normalizePatientName,
  stripNameSalutation,
  normalizeDob,
  generatePatientCode
} = require('../utils/patient.util');
const {
  getClinicTodayDate,
  getClinicNowDateTime,
  toClinicDateParts,
  toClinicIsoString
} = require('../utils/clinicDate.util');

const logToFile = (msg) => {
  if (process.env.NODE_ENV === 'production') return; // Optimized: No debug logging in production
  const logPath = path.join(__dirname, '../debug.log');
  const timestamp = new Date().toISOString();
  fs.appendFile(logPath, `[${timestamp}] ${msg}\n`, (err) => {
    if (err) console.error('Error writing to debug.log:', err);
  });
};

const calculateBmi = (weightKg, heightCm) => {
  const weight = Number.parseFloat(weightKg);
  const height = Number.parseFloat(heightCm);
  if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(height) || height <= 0) return null;
  return Number((weight / ((height / 100) ** 2)).toFixed(1));
};

let heightColumnChecked = false;
const ensureHeightColumn = async () => {
  if (heightColumnChecked) return;
  try {
    const cols = await executeQuery("SHOW COLUMNS FROM patients LIKE 'height_cm'");
    if (Array.isArray(cols) && cols.length === 0) {
      await executeQuery('ALTER TABLE `patients` ADD COLUMN `height_cm` DECIMAL(5,2) DEFAULT NULL');
    }
    heightColumnChecked = true;
  } catch (err) {
    // Non-blocking: e.g. mocked DB in unit tests or restricted DB user
    heightColumnChecked = true;
  }
};

let vitalStatusColumnChecked = false;
const ensureVitalStatusColumn = async () => {
  if (vitalStatusColumnChecked) return;
  try {
    const cols = await executeQuery("SHOW COLUMNS FROM patients LIKE 'vital_status'");
    if (Array.isArray(cols) && cols.length === 0) {
      await executeQuery("ALTER TABLE `patients` ADD COLUMN `vital_status` ENUM('normal', 'urgent', 'critical') NOT NULL DEFAULT 'normal' AFTER `status`");
    }
    vitalStatusColumnChecked = true;
  } catch (err) {
    // Non-blocking: e.g. mocked DB in unit tests or restricted DB user
    vitalStatusColumnChecked = true;
  }
};

// Create new patient
const createPatient = async (patientData, execOverride = null) => {
  const exec = execOverride || executeQuery;
  logToFile('createPatient START (sanitized)');
  try {
    if (!execOverride) {
      await ensureHeightColumn();
      await ensureVitalStatusColumn();
    }
    const {
      name, age, gender, phone, email, address, status, chief_complaint, clinic_id, doctor_id, registered_by, consent_given
    } = patientData;

    if (!clinic_id) throw new Error('Clinic ID is required to create a patient');

    const registrationIdempotencyKey = patientData.registration_idempotency_key
      ? String(patientData.registration_idempotency_key).trim().slice(0, 64) || null
      : null;

    if (!execOverride && registrationIdempotencyKey) {
      const existingIdem = await exec(
        'SELECT id FROM patients WHERE clinic_id = ? AND registration_idempotency_key = ? LIMIT 1',
        [clinic_id, registrationIdempotencyKey]
      );
      if (existingIdem && existingIdem.length > 0) {
        return await getPatientById(existingIdem[0].id, clinic_id);
      }
    }

    if (!gender || !['male', 'female', 'other'].includes(String(gender).toLowerCase())) {
      throw new Error('Gender is compulsory to register a patient');
    }

    // Prepare date_of_birth — required for new patients
    const dateOfBirth = patientData.date_of_birth || null;
    if (!dateOfBirth) throw new Error('Date of Birth is required to register a patient');

    // Auto-calculate age in years from DOB (single source of truth)
    const calcAge = (dob) => {
      const today = new Date();
      const birth = new Date(dob);
      let years = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) years--;
      return Math.max(0, years);
    };
    const parsedAge = calcAge(dateOfBirth);

    // Prepare head_circumference_cm (optional)
    const hcCm = patientData.head_circumference_cm !== undefined && patientData.head_circumference_cm !== '' && patientData.head_circumference_cm !== null
      ? parseFloat(patientData.head_circumference_cm)
      : null;

    // Prepare optional height_cm (1 - 250 cm)
    const rawHeightVal = patientData.height_cm !== undefined && patientData.height_cm !== null && patientData.height_cm !== ''
      ? patientData.height_cm
      : patientData.height;
    const parsedHeightCm = rawHeightVal !== undefined && rawHeightVal !== '' && rawHeightVal !== null
      ? parseFloat(rawHeightVal)
      : null;
    const heightCm = (parsedHeightCm !== null && !Number.isNaN(parsedHeightCm)) ? parsedHeightCm : null;

    // Calculate WHO Z-score if DOB + HC + gender available
    let hcZScore = null;
    if (dateOfBirth && hcCm && gender) {
      const result = calculateHCZScore(gender, dateOfBirth, hcCm);
      hcZScore = result.zScore;
    }

    // Determine appointment_date & status logic (IST)
    const todayStr = getClinicTodayDate();
    const nowIst = getClinicNowDateTime();
    const appointmentDate = patientData.appointment_date
      ? (normalizeDob(patientData.appointment_date) || todayStr)
      : todayStr;

    const previousVisitDate = patientData.previous_visit_date || null;
    const isLiveVisit = patientData.isLiveVisit === true || patientData.isLiveVisit === 'true';

    // Disambiguate historical record vs live revisit:
    // If explicitly marked as 'historical', or if it's an offline past record entry (previousVisitDate or status='historical')
    let isHistorical = false;
    if (status === 'historical') {
      isHistorical = true;
    } else if (isLiveVisit) {
      isHistorical = false; // Live visits (including live revisits) enter the active queue
    } else if (previousVisitDate) {
      isHistorical = true;
    } else if (patientData.visit_type === 'revisit' && !isLiveVisit) {
      // Backward compatibility for offline data entry without isLiveVisit
      isHistorical = Boolean(status === 'historical' || previousVisitDate);
    }

    let finalStatus = status || 'in';
    let queueEnteredAt = nowIst;

    if (isHistorical) {
      finalStatus = 'historical';
      queueEnteredAt = null;
    } else if (appointmentDate > todayStr) {
      // Future appointment: set to 'scheduled' and queue_entered_at = NULL (not in today's live queue)
      finalStatus = 'scheduled';
      queueEnteredAt = null;
    } else {
      finalStatus = status || 'in';
      queueEnteredAt = nowIst;
    }

    // Normalize patient name & phone
    const normalizedName = normalizePatientName(name);
    const normalizedPhone = normalizePhone(phone);
    const phoneHash = hashPhone(normalizedPhone);
    const normalizedDobStr = normalizeDob(dateOfBirth);
    const normPrevVisit = previousVisitDate ? normalizeDob(previousVisitDate) : null;
    const visitPurpose = patientData.visit_purpose === 'service' ? 'service' : 'consultation';

    const identityFingerprint = crypto
      .createHash('sha256')
      .update(`${clinic_id}:${phoneHash || ''}:${stripNameSalutation(normalizedName)}:${normalizedDobStr || ''}`)
      .digest('hex')
      .slice(0, 48);
    const lockName = `mbx_reg_${identityFingerprint}`;

    const executeLockedCreate = async (txExec, txConnection) => {
      let mysqlLockAcquired = false;
      if (txConnection && typeof txConnection.execute === 'function') {
        const [lockRows] = await txConnection.execute('SELECT GET_LOCK(?, 10) AS locked', [lockName]);
        if (Array.isArray(lockRows) && lockRows[0]) {
          if (Number(lockRows[0].locked) !== 1) {
            const busyErr = new Error('Another registration for this patient is currently in progress. Please wait a moment.');
            busyErr.statusCode = 409;
            throw busyErr;
          }
          mysqlLockAcquired = true;
        }
      }

      try {
        if (registrationIdempotencyKey) {
          const existingIdem = await txExec(
            'SELECT id FROM patients WHERE clinic_id = ? AND registration_idempotency_key = ? LIMIT 1',
            [clinic_id, registrationIdempotencyKey]
          );
          if (existingIdem && existingIdem.length > 0) {
            return { existingIdempotencyPatientId: existingIdem[0].id };
          }
        }

        let patientCode = patientData.patient_code || null;
        let visitType = patientData.visit_type || 'new';

        // Auto-detect exact match in clinic inside the lock so concurrent requests share patient_code
        if (!patientCode && normalizedPhone && normalizedName && dateOfBirth) {
          const matchResult = await findMatchingPatients(
            clinic_id,
            normalizedPhone,
            {
              name: normalizedName,
              date_of_birth: dateOfBirth,
              age: parsedAge,
              age_mode: Boolean(patientData.age_mode),
              age_unit: patientData.age_unit || 'years'
            },
            txExec
          );
          if (matchResult.hasExactMatch && matchResult.exactMatch?.patient_code) {
            patientCode = matchResult.exactMatch.patient_code;
            visitType = 'revisit';
          }
        } else if (!patientCode && !normalizedPhone && normalizedName && normalizedDobStr) {
          const sameDobRows = await txExec(
            `SELECT id, name, patient_code FROM patients
             WHERE clinic_id = ? AND phone_hash IS NULL AND DATE_FORMAT(date_of_birth, '%Y-%m-%d') = ? AND is_deleted = 0
             ORDER BY created_at DESC`,
            [clinic_id, normalizedDobStr]
          );
          const targetKey = stripNameSalutation(normalizedName);
          const matchedPhoneless = (sameDobRows || []).find(
            (r) => r.patient_code && stripNameSalutation(normalizePatientName(decrypt(r.name))) === targetKey
          );
          if (matchedPhoneless) {
            patientCode = matchedPhoneless.patient_code;
            visitType = 'revisit';
          }
        }

        if (!patientCode) {
          patientCode = generatePatientCode(clinic_id);
        }

        // 1. Prevent duplicate active live queue entry for the same patient on the same day
        if (finalStatus !== 'completed' && finalStatus !== 'historical' && (isLiveVisit || appointmentDate === todayStr)) {
          const existingActive = await txExec(
            `SELECT id, status, queue_entered_at, appointment_date FROM patients 
             WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0 AND status IN ('in', 'in progress', 'scheduled')
             AND (appointment_date = ? OR DATE(created_at) = ?) LIMIT 1`,
            [clinic_id, patientCode, todayStr, todayStr]
          );
          if (existingActive && existingActive.length > 0) {
            const dupErr = new Error(
              `Patient is already active in today's live queue (Patient ID: ${existingActive[0].id}, Status: ${existingActive[0].status}). Duplicate active entry is blocked.`
            );
            dupErr.statusCode = 409;
            throw dupErr;
          }
        }

        // 2. Prevent duplicate scheduled appointment for the same future date
        if (!isHistorical && appointmentDate > todayStr && finalStatus === 'scheduled') {
          const existingScheduled = await txExec(
            `SELECT id, status FROM patients
             WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0
               AND status IN ('scheduled', 'in', 'in progress')
               AND appointment_date = ? LIMIT 1`,
            [clinic_id, patientCode, appointmentDate]
          );
          if (existingScheduled && existingScheduled.length > 0) {
            const schedErr = new Error(
              `Patient already has an active appointment scheduled for ${appointmentDate} (Patient ID: ${existingScheduled[0].id}). Duplicate appointment is blocked.`
            );
            schedErr.statusCode = 409;
            throw schedErr;
          }
        }

        // 3. Prevent duplicate historical patient registration on the exact same visit date (or duplicate undated historical entry),
        // while preserving legitimate repeat historical visits on different past dates.
        if (isHistorical) {
          if (normPrevVisit) {
            const existingHistDated = await txExec(
              `SELECT id FROM patients
               WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0
                 AND (DATE_FORMAT(previous_visit_date, '%Y-%m-%d') = ? OR (status = 'historical' AND DATE_FORMAT(appointment_date, '%Y-%m-%d') = ?))
               LIMIT 1`,
              [clinic_id, patientCode, normPrevVisit, normPrevVisit]
            );
            if (existingHistDated && existingHistDated.length > 0) {
              const histErr = new Error(
                `A historical record for this patient on ${normPrevVisit} already exists (Patient ID: ${existingHistDated[0].id}). Duplicate historical entry is blocked.`
              );
              histErr.statusCode = 409;
              throw histErr;
            }
          } else {
            const existingHistUndated = await txExec(
              `SELECT id FROM patients
               WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0
                 AND status = 'historical' AND previous_visit_date IS NULL
               LIMIT 1`,
              [clinic_id, patientCode]
            );
            if (existingHistUndated && existingHistUndated.length > 0) {
              const histErr = new Error(
                `A historical record for this patient already exists (Patient ID: ${existingHistUndated[0].id}). Please specify a distinct previous visit date for another past visit or edit the existing record.`
              );
              histErr.statusCode = 409;
              throw histErr;
            }
          }
        }

        const query = `
          INSERT INTO patients (
            name, age, gender, phone, phone_hash, email, address, status, vital_status, visit_type, visit_purpose, clinic_id, patient_code, registration_idempotency_key, doctor_id, consultation_fees, registered_by, consent_given, reports, birth_history, date_of_birth, appointment_date, previous_visit_date, patient_clinic_type, head_circumference_cm, hc_z_score, height_cm, queue_entered_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const vitalsPreview = {
          ...(patientData.vitals && typeof patientData.vitals === 'object' ? patientData.vitals : {}),
          bp: patientData.bp,
          temperature: patientData.temperature,
          weight: patientData.weight,
          height: patientData.height,
          height_cm: heightCm,
          pulse_rate: patientData.pulse_rate,
          spo2: patientData.spo2,
          sugar: patientData.sugar,
        };
        const effectiveVitalStatus = resolveEffectiveVitalStatus(vitalsPreview, patientData.vital_status);

        let feeToStore;
        const rawFee = patientData.consultation_fees;
        if (rawFee !== undefined && rawFee !== null && rawFee !== '') {
          feeToStore = Number(rawFee);
        } else {
          const [clinicRow] = await txExec('SELECT consultation_fees FROM clinics WHERE id = ?', [clinic_id]);
          feeToStore = clinicRow?.consultation_fees ?? 0;
        }

        let reportsToStore = null;
        if (patientData.reports) {
          reportsToStore = typeof patientData.reports === 'string' ? patientData.reports : JSON.stringify(patientData.reports);
        }

        let birthHistoryToStore = null;
        if (patientData.birth_history) {
          birthHistoryToStore = typeof patientData.birth_history === 'string' ? patientData.birth_history : JSON.stringify(patientData.birth_history);
        }

        const patientClinicType = patientData.patient_clinic_type || null;

        const params = [
          encrypt(normalizedName),
          parsedAge,
          gender,
          encrypt(phone) || null,
          phoneHash,
          encrypt(email) || null,
          encrypt(address) || null,
          finalStatus,
          effectiveVitalStatus,
          visitType,
          visitPurpose,
          clinic_id,
          patientCode,
          registrationIdempotencyKey,
          doctor_id || null,
          feeToStore,
          registered_by || null,
          consent_given ? 1 : 0,
          reportsToStore,
          birthHistoryToStore,
          dateOfBirth,
          appointmentDate,
          previousVisitDate,
          patientClinicType,
          hcCm,
          hcZScore,
          heightCm,
          queueEnteredAt,
          nowIst,
          nowIst
        ];

        const result = await txExec(query, params);
        logToFile('Patient Inserted: ID ' + result.insertId);
        const patientId = result.insertId;

        const complaintText = chief_complaint
          ? chief_complaint.trim()
          : (patientData.diagnosis ? patientData.diagnosis.trim() : (visitPurpose === 'service' ? '' : 'Patient consultation'));

        // Build vitals JSON if any vital was provided
        const vitalsObj = {};
        if (patientData.bp) vitalsObj.bp = String(patientData.bp);
        if (patientData.temperature) vitalsObj.temperature = String(patientData.temperature);
        if (patientData.weight) vitalsObj.weight = String(patientData.weight);
        if (patientData.height !== undefined && patientData.height !== null && patientData.height !== '') {
          vitalsObj.height = String(patientData.height);
        } else if (heightCm !== null) {
          vitalsObj.height = String(heightCm);
        }
        if (patientData.pulse_rate) vitalsObj.pulse_rate = String(patientData.pulse_rate);
        if (patientData.spo2) vitalsObj.spo2 = String(patientData.spo2);
        if (patientData.sugar) vitalsObj.sugar = String(patientData.sugar);
        const bmi = calculateBmi(vitalsObj.weight, vitalsObj.height);
        if (bmi !== null) vitalsObj.bmi = bmi;
        const vitalsJson = Object.keys(vitalsObj).length > 0 ? JSON.stringify(vitalsObj) : null;

        // Build medications JSON
        let medsJson = null;
        if (patientData.medications && Array.isArray(patientData.medications)) {
          const sanitizedMeds = await sanitizeClinicMedicineIds(
            patientData.medications,
            clinic_id,
            txExec,
            { stripPrescriberAttribution: true }
          );
          medsJson = JSON.stringify(sanitizedMeds);
        } else if (patientData.medications_history) {
          const medLines = String(patientData.medications_history).split('\n').map(l => l.trim()).filter(Boolean);
          const formattedMeds = medLines.map((m, idx) => ({
            id: idx + 1,
            name: m,
            dosage: '',
            timing: { morning: false, afternoon: false, evening: false, night: false },
            duration: '',
            foodRelation: 'After Food',
            instructions: '',
            status: 'ACTIVE',
            display_order: idx + 1
          }));
          medsJson = formattedMeds.length > 0 ? JSON.stringify(formattedMeds) : null;
        }

        // Build tests_recommended JSON
        let testsJson = null;
        if (patientData.tests_recommended && Array.isArray(patientData.tests_recommended)) {
          testsJson = JSON.stringify(patientData.tests_recommended);
        } else if (patientData.tests_recommended && typeof patientData.tests_recommended === 'string') {
          const testLines = String(patientData.tests_recommended).split('\n').map(l => l.trim()).filter(Boolean);
          const formattedTests = testLines.map((t, idx) => ({
            id: `test_${idx + 1}`,
            name: t,
            category: 'General',
            urgency: 'routine',
            instructions: '',
            status: 'ACTIVE',
            display_order: idx + 1
          }));
          testsJson = formattedTests.length > 0 ? JSON.stringify(formattedTests) : null;
        }

        const consultStatus = isHistorical ? 'completed' : (status === 'completed' ? 'completed' : 'active');
        const consultCreatedAt = normPrevVisit ? `${normPrevVisit} 00:00:00` : nowIst;

        const consultQuery = `
          INSERT INTO consultations (
            patient_id, doctor_id, chief_complaint, history, vitals,
            diagnosis_provisional, diagnosis_notes, development_history, examination,
            tests_recommended, medications, doctor_advice, consultation_fees, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        await txExec(consultQuery, [
          patientId,
          doctor_id || null,
          complaintText,
          patientData.allergies || patientData.history || null,
          vitalsJson,
          patientData.diagnosis || patientData.diagnosis_provisional || null,
          patientData.doctor_notes || patientData.diagnosis_notes || null,
          patientData.milestones || patientData.development_history || null,
          patientData.examination || patientData.neuro_notes || null,
          testsJson,
          medsJson,
          patientData.doctor_advice || patientData.doctor_notes || null,
          feeToStore,
          consultStatus,
          consultCreatedAt,
          consultCreatedAt
        ]);

        return {
          createdPatient: attachCriticalVitalsStatus({
            id: patientId,
            name: normalizedName,
            patient_code: patientCode,
            phone_hash: phoneHash,
            age: parsedAge,
            gender,
            phone: phone || null,
            email: email || null,
            address: address || null,
            status: finalStatus,
            vital_status: effectiveVitalStatus,
            vitals: vitalsObj,
            ...vitalsObj,
            appointment_date: appointmentDate,
            clinic_id,
            doctor_id: doctor_id || null,
            consultation_fees: feeToStore,
            visit_type: visitType,
            visit_purpose: visitPurpose,
            chief_complaint: complaintText,
            consent_given: consent_given ? 1 : 0,
            reports: patientData.reports || [],
            birth_history: patientData.birth_history || null,
            date_of_birth: dateOfBirth,
            previous_visit_date: previousVisitDate,
            patient_clinic_type: patientClinicType,
            head_circumference_cm: hcCm,
            hc_z_score: hcZScore,
            height_cm: heightCm,
            height: heightCm !== null ? String(heightCm) : null,
            created_at: toClinicIsoString(nowIst)
          })
        };
      } finally {
        if (mysqlLockAcquired && txConnection && typeof txConnection.execute === 'function') {
          await txConnection.execute('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => {});
        }
      }
    };

    const outcome = await withLocalRegistrationLock(lockName, async () => {
      if (execOverride) {
        return executeLockedCreate(execOverride, null);
      }
      return runInTransaction((txExec, txConnection) => executeLockedCreate(txExec, txConnection));
    });

    if (outcome?.existingIdempotencyPatientId) {
      return await getPatientById(outcome.existingIdempotencyPatientId, clinic_id);
    }

    const { createdPatient } = outcome;

    // Feature 1: Trigger background confirmation for future-dated appointments (after transaction commit)
    if (finalStatus === 'scheduled' && appointmentDate > todayStr) {
      setImmediate(() => {
        notificationService.sendAppointmentConfirmation(createdPatient, appointmentDate).catch(err => {
          console.error('[NOTIFY] ❌ Background appointment confirmation failed:', err.message);
        });
      });
    }

    return createdPatient;
  } catch (error) {
    if (!execOverride && error?.code === 'ER_DUP_ENTRY' && patientData?.registration_idempotency_key) {
      const msg = String(error.sqlMessage || error.message || '');
      if (msg.includes('uq_patients_clinic_reg_idem')) {
        const regKey = String(patientData.registration_idempotency_key).trim().slice(0, 64);
        const dupRows = await executeQuery(
          'SELECT id FROM patients WHERE clinic_id = ? AND registration_idempotency_key = ? LIMIT 1',
          [patientData.clinic_id, regKey]
        );
        if (dupRows && dupRows.length > 0) {
          return await getPatientById(dupRows[0].id, patientData.clinic_id);
        }
      }
    }
    logToFile('ERROR in createPatient: ' + error.message + '\n' + error.stack);
    console.error('Error creating patient:', error);
    throw error;
  }
};

const createPatientWithServiceBill = async (patientData, serviceBillingPayload, userId) => {
  const clinicId = patientData?.clinic_id;
  if (!clinicId) throw new Error('Clinic ID is required to create a patient');

  const registrationIdempotencyKey = patientData.registration_idempotency_key
    ? String(patientData.registration_idempotency_key).trim().slice(0, 64) || null
    : null;

  const connection = await db.pool.getConnection();
  let createdPatient = null;
  let billResult = null;
  let existingPatientId = null;

  try {
    await connection.beginTransaction();
    const exec = async (q, p = []) => {
      const [rows] = await connection.execute(q, p);
      return rows;
    };

    if (registrationIdempotencyKey) {
      const existingRows = await exec(
        'SELECT id FROM patients WHERE clinic_id = ? AND registration_idempotency_key = ? LIMIT 1',
        [clinicId, registrationIdempotencyKey]
      );
      if (existingRows && existingRows.length > 0) {
        existingPatientId = existingRows[0].id;
        await connection.commit();
      }
    }

    if (!existingPatientId) {
      createdPatient = await createPatient(patientData, exec);
      billResult = await billingService.createBillOnConnection(connection, clinicId, userId, {
        patient_id: createdPatient.id,
        doctor_id: null,
        bill_type: 'SERVICE',
        merge_today_bill: true,
        idempotency_key: registrationIdempotencyKey ? `reg-${registrationIdempotencyKey}` : null,
        items: serviceBillingPayload.items,
        payments: serviceBillingPayload.payments || [],
      });
      await connection.commit();
    }
  } catch (err) {
    await connection.rollback();
    if (err?.code === 'ER_DUP_ENTRY' && registrationIdempotencyKey) {
      const msg = String(err.sqlMessage || err.message || '');
      if (msg.includes('uq_patients_clinic_reg_idem')) {
        const dupRows = await executeQuery(
          'SELECT id FROM patients WHERE clinic_id = ? AND registration_idempotency_key = ? LIMIT 1',
          [clinicId, registrationIdempotencyKey]
        );
        if (dupRows && dupRows.length > 0) {
          existingPatientId = dupRows[0].id;
        }
      }
    }
    if (!existingPatientId) {
      throw err;
    }
  } finally {
    connection.release();
  }

  if (existingPatientId) {
    const existingPatient = await getPatientById(existingPatientId, clinicId);
    if (existingPatient && existingPatient.service_bill_id) {
      existingPatient.service_bill = {
        id: existingPatient.service_bill_id,
        bill_number: existingPatient.service_bill_number,
      };
    }
    return existingPatient;
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'BILL',
    entityId: billResult.billId,
    actionType: billResult.isMergeAudit ? 'ITEMS_ADDED' : 'BILL_CREATED',
    userId,
    details: billResult.isMergeAudit ? billResult.auditDetails : billResult.auditPayload,
  });

  return {
    ...createdPatient,
    service_bill_id: billResult.billId,
    service_bill_number: billResult.billNumber,
    service_bill: {
      id: billResult.billId,
      bill_number: billResult.billNumber,
      final_amount: billResult.finalAmount,
      received_amount: billResult.receivedAmount,
      balance_amount: billResult.balanceAmount,
      status: billResult.status,
    },
  };
};

// Get all patients with pagination and search
const getPatientRowPriority = (row, isTodayActive) => {
  if (isTodayActive) return 4;
  if (row.status === 'completed') return 3;
  if (row.status === 'in' || row.status === 'in progress' || row.status === 'scheduled') return 2;
  if (row.status === 'hold' || row.status === 'historical') return 1;
  return 0; // cancelled or unknown
};

const deduplicatePatientsByCode = (rows = []) => {
  const seen = new Map();
  const todayStr = getClinicTodayDate();

  for (const row of rows) {
    const key = row.patient_code ? `code:${row.patient_code}` : `id:${row.id}`;
    const apptDate = row.appointment_date
      ? normalizeDob(row.appointment_date)
      : (row.created_at ? normalizeDob(row.created_at) : null);
    const isTodayActive = row.isTodayActive !== undefined
      ? Boolean(row.isTodayActive)
      : (['in', 'in progress', 'scheduled'].includes(row.status) && apptDate === todayStr);
    const priority = getPatientRowPriority(row, isTodayActive);

    if (!seen.has(key)) {
      seen.set(key, { row, priority });
    } else {
      const existing = seen.get(key);
      // Prefer active today > completed > in/scheduled > hold/historical > cancelled
      if (priority > existing.priority) {
        seen.set(key, { row, priority });
      }
    }
  }

  return Array.from(seen.values()).map(entry => entry.row);
};

const MAX_PATIENTS_PAGE_SIZE = 100;
const DEFAULT_PATIENTS_PAGE_SIZE = 10;

const normalizePagination = (rawPage, rawLimit) => {
  const parsedPage = Number.parseInt(rawPage, 10);
  const parsedLimit = Number.parseInt(rawLimit, 10);

  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const limit = Number.isInteger(parsedLimit) && parsedLimit > 0
    ? Math.min(parsedLimit, MAX_PATIENTS_PAGE_SIZE)
    : DEFAULT_PATIENTS_PAGE_SIZE;

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
};

const getAllPatients = async (options = {}) => {
  try {
    await ensureVitalStatusColumn();
    const { page: rawPage = 1, limit: rawLimit = DEFAULT_PATIENTS_PAGE_SIZE, search, todayOnly, status, registered_by, deduplicate = false, from, to } = options;
    const { page, limit, offset } = normalizePagination(rawPage, rawLimit);
    const shouldDeduplicate = deduplicate === true || deduplicate === 'true';

    // Optimized MySQL 5.7 query using a temporary table or a simple subselect in JOIN
    let query = `
      SELECT p.*, 
             COALESCE(c.vitals, '{}') as latest_vitals,
             c.chief_complaint,
              COALESCE(c.chief_complaint, p.chief_complaint) AS purpose,
             c.created_at as last_visit,
             u.name as doctor_name,
             u_from.name as assigned_from_doctor_name,
             reg.name as registered_by_name,
             reg.role as registered_by_role,
             ob.id as opd_bill_id,
             ob.bill_number as opd_bill_number,
             sb.id as service_bill_id,
             sb.bill_number as service_bill_number
      FROM patients p
      LEFT JOIN consultations c ON c.id = (
          SELECT MAX(id) FROM consultations 
          WHERE patient_id = p.id AND is_deleted = 0
      )
      LEFT JOIN users u ON p.doctor_id = u.id
      LEFT JOIN users u_from ON p.assigned_from_doctor_id = u_from.id
      LEFT JOIN users reg ON p.registered_by = reg.id
      LEFT JOIN bills ob ON p.opd_bill_id = ob.id AND ob.status != 'CANCELLED'
      LEFT JOIN bills sb ON sb.id = (
          SELECT b2.id FROM bills b2
          WHERE b2.patient_id = p.id AND b2.bill_type = 'SERVICE' AND b2.status != 'CANCELLED'
          ORDER BY b2.created_at DESC, b2.id DESC LIMIT 1
      )
    `;
    let params = [];
    let conditions = ['p.clinic_id = ?', 'p.is_deleted = 0'];
    params.push(options.clinic_id);

    if (options.doctor_id) {
      conditions.push('(p.doctor_id = ? OR p.assigned_from_doctor_id = ?)');
      params.push(options.doctor_id, options.doctor_id);
    }

    if (registered_by === 'self') {
      conditions.push('p.registered_by IS NULL');
    } else if (registered_by && registered_by !== 'all') {
      const regById = parseInt(registered_by, 10);
      if (!Number.isNaN(regById) && regById > 0) {
        conditions.push('p.registered_by = ?');
        params.push(regById);
      }
    }

    // Note: Search condition removed from SQL because encrypted columns cannot be searched with LIKE
    // We will perform in-memory filtering below if search is provided
    if (search && search.trim()) {
      // We fetch all records for the clinic first, then filter. 
      // This is a trade-off to keep search working on encrypted data.
    }

    if (status && status !== 'all') {
      if (status === 'in') {
        conditions.push("p.status IN ('in', 'in progress')");
      } else {
        conditions.push("p.status = ?");
        params.push(status);
      }
    }

    const todayIst = getClinicTodayDate();
    const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(String(from || '').trim()) ? String(from).trim() : null;
    const toDate = /^\d{4}-\d{2}-\d{2}$/.test(String(to || '').trim()) ? String(to).trim() : null;

    if (fromDate || toDate) {
      if (fromDate) {
        conditions.push('DATE(COALESCE(p.appointment_date, p.created_at)) >= ?');
        params.push(fromDate);
      }
      if (toDate) {
        conditions.push('DATE(COALESCE(p.appointment_date, p.created_at)) <= ?');
        params.push(toDate);
      }
    } else if (todayOnly === 'true' || todayOnly === true) {
      conditions.push(`(
        (p.created_at >= ? AND p.status NOT IN ('hold', 'historical', 'scheduled'))
        OR 
        (p.created_at < ? AND p.queue_entered_at >= ? AND p.status IN ('in', 'in progress'))
        OR
        (p.transferred_at >= ? AND p.status IN ('in', 'in progress'))
        OR
        (p.appointment_date = ? AND p.status IN ('in', 'in progress', 'scheduled', 'completed'))
      )`);
      params.push(todayIst, todayIst, todayIst, todayIst, todayIst);
    } else if (todayOnly === 'false' || todayOnly === false) {
      conditions.push(`(
        (p.created_at < ? AND NOT (p.queue_entered_at >= ? AND p.status IN ('in', 'in progress')) AND NOT (p.appointment_date = ?))
        OR
        (p.created_at >= ? AND p.status IN ('hold', 'historical'))
        OR
        (p.status = 'scheduled' AND p.appointment_date > ?)
      )`);
      params.push(todayIst, todayIst, todayIst, todayIst, todayIst);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    if (todayOnly === 'true' || todayOnly === true) {
      query += ` ORDER BY
        CASE p.status
          WHEN 'in' THEN 0
          WHEN 'in progress' THEN 1
          WHEN 'hold' THEN 2
          WHEN 'scheduled' THEN 3
          WHEN 'completed' THEN 4
          WHEN 'historical' THEN 5
          WHEN 'cancelled' THEN 6
          ELSE 7
        END ASC,
        CASE WHEN p.status = 'in' THEN
          CASE COALESCE(p.vital_status, 'normal')
            WHEN 'critical' THEN 0
            WHEN 'urgent' THEN 1
            ELSE 2
          END
        END ASC,
        CASE WHEN p.status = 'in' THEN COALESCE(p.queue_entered_at, p.created_at) END ASC,
        CASE
          WHEN p.status = 'scheduled' THEN COALESCE(p.appointment_date, p.created_at)
          WHEN p.status IN ('completed', 'historical') THEN COALESCE(p.previous_visit_date, p.appointment_date, p.created_at)
          ELSE COALESCE(p.queue_entered_at, p.created_at)
        END DESC,
        p.created_at DESC,
        p.id DESC`;
    } else {
      query += ' ORDER BY p.created_at DESC';
    }

    // If searching or deduplicating by patient_code, we remove LIMIT/OFFSET from SQL and handle it in memory
    const useMemorySearch = Boolean(search && search.trim());
    const useMemoryPaging = useMemorySearch || shouldDeduplicate;
    if (!useMemoryPaging) {
      query += ` LIMIT ${limit} OFFSET ${offset}`;
    }

    const patients = await executeQuery(query, params);

    // Decrypt patient data
    let decryptedPatients = patients.map(p => ({
      ...p,
      name: decrypt(p.name),
      phone: decrypt(p.phone),
      email: decrypt(p.email),
      address: decrypt(p.address)
    }));

    // Pre-fetch service item names if searching so service names are searchable
    const serviceItemsByBillId = new Map();
    if (useMemorySearch) {
      const searchServiceBillIds = [...new Set(
        decryptedPatients.map(p => p.service_bill_id).filter(Boolean)
      )];
      if (searchServiceBillIds.length > 0) {
        const sbPlaceholders = searchServiceBillIds.map(() => '?').join(', ');
        const sbItemRows = await executeQuery(
          `SELECT bill_id, service_name
           FROM bill_items
           WHERE bill_id IN (${sbPlaceholders})
           ORDER BY id ASC`,
          searchServiceBillIds
        );
        if (Array.isArray(sbItemRows)) {
          for (const row of sbItemRows) {
            const bId = Number(row.bill_id);
            if (!serviceItemsByBillId.has(bId)) serviceItemsByBillId.set(bId, []);
            if (row.service_name) serviceItemsByBillId.get(bId).push(row.service_name);
          }
        }
      }
    }

    // In-memory filtering & relevance ranking for search (supports partial, token, and fuzzy spelling match)
    if (useMemorySearch) {
      const searchTerm = search.trim().toLowerCase();
      const TITLE_PREFIX_RE = /^(?:mr|mrs|ms|miss|dr|master|baby|smt|shri)\.?\s+/i;
      const normalizedQuery = searchTerm.replace(/[.\s]+/g, ' ').trim();
      const queryWithoutTitle = normalizedQuery.replace(TITLE_PREFIX_RE, '').trim();
      const queryTokens = queryWithoutTitle.split(/\s+/).filter(Boolean);

      const editDistance = (a, b) => {
        const m = a.length;
        const n = b.length;
        if (Math.abs(m - n) > 2) return 3;
        const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
        for (let i = 0; i <= m; i += 1) dp[i][0] = i;
        for (let j = 0; j <= n; j += 1) dp[0][j] = j;
        for (let i = 1; i <= m; i += 1) {
          for (let j = 1; j <= n; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
          }
        }
        return dp[m][n];
      };

      const scoreTokenAgainstWords = (token, words) => {
        let best = Infinity;
        for (const w of words) {
          if (w.startsWith(token)) return 0;
          if (w.includes(token)) { best = Math.min(best, 1); continue; }
          if (token.length >= 3) {
            const maxDist = token.length >= 5 ? 2 : 1;
            const prefix = w.slice(0, token.length);
            const distPrefix = editDistance(token, prefix);
            const distFull = w.length <= token.length + 2 ? editDistance(token, w) : 3;
            const dist = Math.min(distPrefix, distFull);
            if (dist <= maxDist) best = Math.min(best, 2 + dist);
          }
        }
        return best;
      };

      const scored = [];
      for (const p of decryptedPatients) {
        const svcNames = p.service_bill_id
          ? (serviceItemsByBillId.get(Number(p.service_bill_id)) || []).join(', ').toLowerCase()
          : '';
        const rawName = (p.name || '').toLowerCase();
        const normName = rawName.replace(/[.\s]+/g, ' ').trim();
        const nameNoTitle = normName.replace(TITLE_PREFIX_RE, '').trim();
        const nameWords = nameNoTitle.split(/[\s\-/]+/).filter(Boolean);

        let score = Infinity;
        if (normName) {
          if (nameNoTitle.startsWith(queryWithoutTitle || normalizedQuery) || normName.startsWith(normalizedQuery)) {
            score = 0;
          } else if (nameWords.some(w => w.startsWith(queryWithoutTitle || normalizedQuery))) {
            score = 1;
          } else if (
            rawName.includes(searchTerm) ||
            normName.includes(normalizedQuery) ||
            (queryWithoutTitle && normName.includes(queryWithoutTitle))
          ) {
            score = 2;
          } else if (queryTokens.length > 0) {
            let total = 0;
            let allMatched = true;
            for (const tok of queryTokens) {
              const s = scoreTokenAgainstWords(tok, nameWords);
              if (!Number.isFinite(s)) { allMatched = false; break; }
              total += s;
            }
            if (allMatched) {
              score = 2 + total;
            }
          }
        }

        if (!Number.isFinite(score)) {
          const otherMatched =
            (p.phone && p.phone.toLowerCase().includes(searchTerm)) ||
            (p.email && p.email.toLowerCase().includes(searchTerm)) ||
            (p.address && p.address.toLowerCase().includes(searchTerm)) ||
            (p.patient_code && p.patient_code.toLowerCase().includes(searchTerm)) ||
            (p.doctor_name && p.doctor_name.toLowerCase().includes(searchTerm)) ||
            (svcNames && svcNames.includes(searchTerm));
          if (otherMatched) score = 10;
        }

        if (Number.isFinite(score)) {
          scored.push({ p, score });
        }
      }

      scored.sort((a, b) => a.score - b.score);
      decryptedPatients = scored.map(entry => entry.p);
    }

    if (shouldDeduplicate) {
      decryptedPatients = deduplicatePatientsByCode(decryptedPatients);
    }

    // Handle pagination in memory if search or deduplication was used
    let finalPatients = decryptedPatients;
    let finalTotal = decryptedPatients.length;

    if (useMemoryPaging) {
      finalPatients = decryptedPatients.slice(offset, offset + limit);
    }

    const patientCodes = [...new Set(
      finalPatients.map(patient => patient.patient_code).filter(Boolean)
    )];
    const visitCounts = new Map();
    const recentVisitDates = new Map();
    const consultationIdsByCode = new Map();
    if (patientCodes.length > 0) {
      const placeholders = patientCodes.map(() => '?').join(', ');
      const visitCountRows = await executeQuery(
        `SELECT patient_code, COUNT(*) AS visit_count
         FROM patients
         WHERE clinic_id = ?
           AND is_deleted = 0
           AND patient_code IN (${placeholders})
           AND status NOT IN ('cancelled', 'scheduled')
         GROUP BY patient_code`,
        [options.clinic_id, ...patientCodes]
      );
      if (Array.isArray(visitCountRows)) {
        for (const row of visitCountRows) {
          visitCounts.set(row.patient_code, Number(row.visit_count) || 0);
        }
      }

      const consultVisitRows = await executeQuery(
        `SELECT id, patient_code
         FROM patients
         WHERE clinic_id = ?
           AND is_deleted = 0
           AND patient_code IN (${placeholders})
           AND status NOT IN ('cancelled', 'scheduled')
         ORDER BY DATE(COALESCE(previous_visit_date, appointment_date, created_at)) ASC, created_at ASC, id ASC`,
        [options.clinic_id, ...patientCodes]
      );
      if (Array.isArray(consultVisitRows)) {
        for (const row of consultVisitRows) {
          if (!consultationIdsByCode.has(row.patient_code)) {
            consultationIdsByCode.set(row.patient_code, []);
          }
          consultationIdsByCode.get(row.patient_code).push(Number(row.id));
        }
      }

      const currentVisitIds = finalPatients
        .filter(patient => patient.patient_code)
        .map(patient => patient.id);
      const currentVisitPlaceholders = currentVisitIds.map(() => '?').join(', ');
      const previousVisitRows = await executeQuery(
        `SELECT current_visit.id,
                MAX(previous_visit.visit_date) AS recent_visit_date
         FROM (
           SELECT id, clinic_id, patient_code, created_at,
                  DATE(COALESCE(previous_visit_date, appointment_date, created_at)) AS visit_date
           FROM patients
           WHERE clinic_id = ? AND is_deleted = 0 AND id IN (${currentVisitPlaceholders})
         ) AS current_visit
         INNER JOIN (
           SELECT id, clinic_id, patient_code, created_at,
                  DATE(COALESCE(previous_visit_date, appointment_date, created_at)) AS visit_date
           FROM patients
           WHERE clinic_id = ? AND is_deleted = 0
             AND status NOT IN ('cancelled', 'scheduled')
             AND patient_code IN (${placeholders})
         ) AS previous_visit
           ON previous_visit.clinic_id = current_visit.clinic_id
          AND previous_visit.patient_code = current_visit.patient_code
          AND (
            previous_visit.visit_date < current_visit.visit_date
            OR (
              previous_visit.visit_date = current_visit.visit_date
              AND (
                previous_visit.created_at < current_visit.created_at
                OR (previous_visit.created_at = current_visit.created_at AND previous_visit.id < current_visit.id)
              )
            )
          )
         GROUP BY current_visit.id`,
        [options.clinic_id, ...currentVisitIds, options.clinic_id, ...patientCodes]
      );
      if (Array.isArray(previousVisitRows)) {
        for (const row of previousVisitRows) {
          recentVisitDates.set(row.id, row.recent_visit_date);
        }
      }
    }

    const serviceBillIds = [...new Set(
      finalPatients.map(patient => patient.service_bill_id).filter(Boolean)
    )];
    if (!useMemorySearch && serviceBillIds.length > 0) {
      const sbPlaceholders = serviceBillIds.map(() => '?').join(', ');
      const sbItemRows = await executeQuery(
        `SELECT bill_id, service_name
         FROM bill_items
         WHERE bill_id IN (${sbPlaceholders})
         ORDER BY id ASC`,
        serviceBillIds
      );
      if (Array.isArray(sbItemRows)) {
        for (const row of sbItemRows) {
          const bId = Number(row.bill_id);
          if (!serviceItemsByBillId.has(bId)) serviceItemsByBillId.set(bId, []);
          if (row.service_name) serviceItemsByBillId.get(bId).push(row.service_name);
        }
      }
    }

    finalPatients = finalPatients.map(patient => {
      const consultIds = patient.patient_code ? (consultationIdsByCode.get(patient.patient_code) || []) : [];
      const consultIdx = consultIds.indexOf(Number(patient.id));
      const consultationVisitNumber = patient.visit_purpose === 'service'
        ? null
        : (consultIdx !== -1 ? consultIdx + 1 : (consultIds.length > 0 ? consultIds.length : 1));
      const serviceItemsList = patient.service_bill_id
        ? (serviceItemsByBillId.get(Number(patient.service_bill_id)) || [])
        : [];
      return {
        ...patient,
        visit_count: patient.patient_code
          ? (visitCounts.get(patient.patient_code) || 0)
          : 1,
        recent_visit_date: patient.patient_code
          ? (recentVisitDates.get(patient.id) || null)
          : null,
        consultation_visit_number: consultationVisitNumber,
        service_items: serviceItemsList.length > 0 ? serviceItemsList.join(', ') : null,
      };
    });

    // Get total count separately (only if not using memory paging)
    let total = finalTotal;
    if (!useMemoryPaging) {
      let countQuery = `SELECT COUNT(*) as total FROM patients p`;
      if (conditions.length > 0) countQuery += ' WHERE ' + conditions.join(' AND ');
      const [statsResult] = await executeQuery(countQuery, params);
      total = statsResult?.total || 0;
    }

    // Get today's stats (for sidebar)
    let statsParams = [options.clinic_id, todayIst, todayIst, todayIst, todayIst];
    let statsBaseQuery = `FROM patients p WHERE p.clinic_id = ? AND p.is_deleted = 0 AND ((p.created_at >= ? AND p.status NOT IN ('hold', 'historical', 'scheduled')) OR (p.queue_entered_at >= ? AND p.status IN ('in', 'in progress')) OR (p.transferred_at >= ? AND p.status IN ('in', 'in progress')) OR (p.appointment_date = ? AND p.status IN ('in', 'in progress', 'scheduled', 'completed')))`;
    if (options.doctor_id) {
      statsBaseQuery += ' AND (p.doctor_id = ? OR p.assigned_from_doctor_id = ?)';
      statsParams.push(options.doctor_id, options.doctor_id);
    }
    const overallStatsResult = await executeQuery(`SELECT COUNT(*) as total_today, SUM(status IN ('in', 'in progress')) as waiting, SUM(status = 'completed') as completed, SUM(status = 'scheduled') as scheduled ${statsBaseQuery}`, statsParams);

    // Compute backend critical vitals count across all matching records (not just current page)
    let criticalCount = 0;
    if (useMemoryPaging) {
      for (const row of decryptedPatients) {
        if (evaluateCriticalVitals(row).is_critical) criticalCount += 1;
      }
    } else {
      const criticalWhere = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
      const criticalRows = await executeQuery(
        `SELECT COALESCE(c.vitals, '{}') AS latest_vitals, p.birth_history
         FROM patients p
         LEFT JOIN consultations c ON c.id = (
           SELECT MAX(id) FROM consultations
           WHERE patient_id = p.id AND is_deleted = 0
         )${criticalWhere}`,
        params
      );
      if (Array.isArray(criticalRows)) {
        for (const row of criticalRows) {
          if (evaluateCriticalVitals(row).is_critical) criticalCount += 1;
        }
      }
    }

    const formattedPatients = finalPatients.map(p => {
      let parsedVitals = {};
      if (typeof p.latest_vitals === 'string' && p.latest_vitals !== '{}') {
        try { parsedVitals = JSON.parse(p.latest_vitals); } catch (e) { }
      } else if (typeof p.latest_vitals === 'object') {
        parsedVitals = p.latest_vitals;
      }

      let parsedReports = [];
      if (p.reports) {
        if (typeof p.reports === 'string') {
          try { parsedReports = JSON.parse(p.reports); } catch (e) { parsedReports = []; }
        } else if (Array.isArray(p.reports)) {
          parsedReports = p.reports;
        }
      }

      let parsedBirthHistory = null;
      if (p.birth_history) {
        if (typeof p.birth_history === 'string') {
          try { parsedBirthHistory = JSON.parse(p.birth_history); } catch (e) { parsedBirthHistory = null; }
        } else if (typeof p.birth_history === 'object') {
          parsedBirthHistory = p.birth_history;
        }
      }

      const { latest_vitals, reports, birth_history, ...rest } = p;
      const heightFallback = parsedVitals.height || (p.height_cm !== null && p.height_cm !== undefined ? String(p.height_cm) : null);
      return attachCriticalVitalsStatus({
        ...rest,
        ...parsedVitals,
        ...(heightFallback ? { height: heightFallback } : {}),
        ...(p.date_of_birth ? { date_of_birth: normalizeDob(p.date_of_birth) } : {}),
        ...(p.appointment_date ? { appointment_date: normalizeDob(p.appointment_date) } : {}),
        ...(p.previous_visit_date ? { previous_visit_date: normalizeDob(p.previous_visit_date) } : {}),
        opd_bill_id: rest.opd_bill_id ? Number(rest.opd_bill_id) : null,
        opd_bill_number: rest.opd_bill_number || null,
        service_bill_id: rest.service_bill_id ? Number(rest.service_bill_id) : null,
        service_bill_number: rest.service_bill_number || null,
        reports: parsedReports,
        birth_history: parsedBirthHistory
      });
    });

    return {
      patients: formattedPatients,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      stats: {
        waiting: parseInt(overallStatsResult[0]?.waiting || 0),
        active: parseInt(overallStatsResult[0]?.waiting || 0),
        completed: parseInt(overallStatsResult[0]?.completed || 0),
        scheduled: parseInt(overallStatsResult[0]?.scheduled || 0),
        total_today: parseInt(overallStatsResult[0]?.total_today || 0),
        critical: criticalCount
      }
    };
  } catch (error) {
    console.error('Error getting patients:', error);
    throw error;
  }
};

// Get patient by ID - Optimization for MySQL 5.7
const getPatientById = async (patientId, clinic_id) => {
  try {
    const query = `
      SELECT p.*, 
             COALESCE(c.vitals, '{}') as latest_vitals,
             c.chief_complaint,
             c.history,
             c.examination,
             c.consultation_fees,
             c.created_at as last_visit,
             u.name as doctor_name,
             u_from.name as assigned_from_doctor_name,
             reg.name as registered_by_name,
             reg.role as registered_by_role,
             ob.id as opd_bill_id,
             ob.bill_number as opd_bill_number,
             sb.id as service_bill_id,
             sb.bill_number as service_bill_number
      FROM patients p
      LEFT JOIN consultations c ON c.id = (
          SELECT MAX(id) FROM consultations WHERE patient_id = p.id AND is_deleted = 0
      )
      LEFT JOIN users u ON p.doctor_id = u.id
      LEFT JOIN users u_from ON p.assigned_from_doctor_id = u_from.id
      LEFT JOIN users reg ON p.registered_by = reg.id
      LEFT JOIN bills ob ON p.opd_bill_id = ob.id AND ob.status != 'CANCELLED'
      LEFT JOIN bills sb ON sb.id = (
          SELECT b2.id FROM bills b2
          WHERE b2.patient_id = p.id AND b2.bill_type = 'SERVICE' AND b2.status != 'CANCELLED'
          ORDER BY b2.created_at DESC, b2.id DESC LIMIT 1
      )
      WHERE p.id = ? AND p.clinic_id = ? AND p.is_deleted = 0
    `;
    const patients = await executeQuery(query, [patientId, clinic_id]);
    if (patients.length === 0) return null;

    const p = patients[0];

    // Decrypt patient data
    p.name = decrypt(p.name);
    p.phone = decrypt(p.phone);
    p.email = decrypt(p.email);
    p.address = decrypt(p.address);
    if (p.date_of_birth) p.date_of_birth = normalizeDob(p.date_of_birth);
    if (p.appointment_date) p.appointment_date = normalizeDob(p.appointment_date);
    if (p.previous_visit_date) p.previous_visit_date = normalizeDob(p.previous_visit_date);

    let parsedVitals = {};
    if (typeof p.latest_vitals === 'string' && p.latest_vitals !== '{}') {
      try { parsedVitals = JSON.parse(p.latest_vitals); } catch (e) { }
    } else if (typeof p.latest_vitals === 'object') {
      parsedVitals = p.latest_vitals;
    }

    let parsedReports = [];
    if (p.reports) {
      if (typeof p.reports === 'string') {
        try { parsedReports = JSON.parse(p.reports); } catch (e) { parsedReports = []; }
      } else if (Array.isArray(p.reports)) {
        parsedReports = p.reports;
      }
    }

    let parsedBirthHistory = null;
    if (p.birth_history) {
      if (typeof p.birth_history === 'string') {
        try { parsedBirthHistory = JSON.parse(p.birth_history); } catch (e) { parsedBirthHistory = null; }
      } else if (typeof p.birth_history === 'object') {
        parsedBirthHistory = p.birth_history;
      }
    }

    const bhVitals = parsedBirthHistory?.vitals || {};
    const mergedVitals = {
      bp: parsedVitals.bp || bhVitals.bp || null,
      temperature: parsedVitals.temperature || bhVitals.temperature || null,
      pulse_rate: parsedVitals.pulse_rate || bhVitals.pulse_rate || null,
      spo2: parsedVitals.spo2 || bhVitals.spo2 || null,
      sugar: parsedVitals.sugar || bhVitals.sugar || null,
      weight: parsedVitals.weight || bhVitals.weight || null,
      height: parsedVitals.height || bhVitals.height || (p.height_cm !== null && p.height_cm !== undefined ? String(p.height_cm) : null),
      bmi: parsedVitals.bmi || bhVitals.bmi || null,
      head_circumference_cm: parsedVitals.head_circumference_cm || bhVitals.head_circumference_cm || p.head_circumference_cm || null
    };

    const allergies = p.allergies || parsedBirthHistory?.allergies || p.history || null;
    const examination = p.examination || parsedBirthHistory?.examination || null;
    const { latest_vitals, reports, birth_history, ...rest } = p;
    return attachCriticalVitalsStatus({
      ...rest,
      ...mergedVitals,
      opd_bill_id: rest.opd_bill_id ? Number(rest.opd_bill_id) : null,
      opd_bill_number: rest.opd_bill_number || null,
      service_bill_id: rest.service_bill_id ? Number(rest.service_bill_id) : null,
      service_bill_number: rest.service_bill_number || null,
      vitals: mergedVitals,
      allergies,
      history: p.history || allergies,
      examination,
      reports: parsedReports,
      birth_history: parsedBirthHistory
    });
  } catch (error) {
    console.error('Error getting patient by ID:', error);
    throw error;
  }
};

const parseJsonSafe = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') return value;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch (_) {
      return fallback;
    }
  }
  return fallback;
};

const jsonValuesEqual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const computeAgeFromDob = (dobStr) => {
  if (!dobStr) return null;
  const today = new Date();
  const birth = new Date(dobStr);
  if (Number.isNaN(birth.getTime())) return null;
  let years = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) years--;
  return Math.max(0, years);
};

const mergeVitalsPayload = (existingVitalsObj, patientData) => {
  const vitalKeys = ['bp', 'temperature', 'pulse_rate', 'weight', 'height', 'spo2', 'sugar', 'head_circumference_cm', 'bmi'];
  const merged = { ...(existingVitalsObj || {}) };
  const nestedVitals = (patientData.vitals && typeof patientData.vitals === 'object') ? patientData.vitals : {};

  for (const key of vitalKeys) {
    const hasTop = patientData[key] !== undefined;
    const hasNested = nestedVitals[key] !== undefined;
    if (!hasTop && !hasNested) continue;
    const rawVal = hasTop ? patientData[key] : nestedVitals[key];
    if (rawVal === null || rawVal === '') {
      delete merged[key];
    } else {
      merged[key] = key === 'head_circumference_cm' ? parseFloat(rawVal) : String(rawVal).trim();
    }
  }

  const bmi = calculateBmi(merged.weight, merged.height);
  if (bmi !== null) merged.bmi = bmi;
  else if (merged.height || merged.weight) delete merged.bmi;

  return Object.keys(merged).length > 0 ? merged : null;
};

// Update patient (diff-based; optionally updates consultation & syncs demographics by patient_code)
const updatePatient = async (patientId, clinic_id, patientData) => {
  try {
    const [existing] = await executeQuery('SELECT * FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0', [patientId, clinic_id]);
    if (!existing) return null;

    const preserveStatus = Boolean(patientData.preserve_status);
    const previousStatus = existing.status;

    const currName = decrypt(existing.name) || '';
    const currPhone = decrypt(existing.phone) || null;
    const currEmail = decrypt(existing.email) || null;
    const currAddress = decrypt(existing.address) || null;
    const currDob = normalizeDob(existing.date_of_birth);
    const currPrevVisitDate = normalizeDob(existing.previous_visit_date);
    const currBirthHistory = parseJsonSafe(existing.birth_history, null);
    const currReports = parseJsonSafe(existing.reports, []);

    const updates = {};
    const demographicUpdates = {};

    // Demographics
    if (patientData.name !== undefined && patientData.name !== null) {
      const normalizedName = normalizePatientName(patientData.name);
      if (normalizedName && normalizedName !== currName) {
        const encryptedName = encrypt(normalizedName);
        updates.name = encryptedName;
        demographicUpdates.name = encryptedName;
      }
    }

    if (patientData.gender !== undefined && patientData.gender !== null && patientData.gender !== existing.gender) {
      updates.gender = patientData.gender;
      demographicUpdates.gender = patientData.gender;
    }

    const effectiveDob = patientData.date_of_birth !== undefined ? normalizeDob(patientData.date_of_birth) : currDob;
    if (patientData.date_of_birth !== undefined && effectiveDob !== currDob) {
      updates.date_of_birth = effectiveDob;
      demographicUpdates.date_of_birth = effectiveDob;
      const calcAge = computeAgeFromDob(effectiveDob);
      if (calcAge !== null) {
        demographicUpdates.age = calcAge;
        if (calcAge !== existing.age) updates.age = calcAge;
      }
    } else if (patientData.age !== undefined && patientData.age !== null && patientData.date_of_birth === undefined) {
      const parsedAge = parseInt(patientData.age, 10);
      if (!Number.isNaN(parsedAge) && parsedAge !== existing.age) {
        updates.age = parsedAge;
        demographicUpdates.age = parsedAge;
      }
    }

    if (patientData.phone !== undefined) {
      const nextPhone = patientData.phone ? String(patientData.phone).trim() : null;
      const currPhoneClean = currPhone ? String(currPhone).trim() : null;
      if (nextPhone !== currPhoneClean) {
        updates.phone = nextPhone ? encrypt(nextPhone) : null;
        updates.phone_hash = hashPhone(nextPhone);
        demographicUpdates.phone = updates.phone;
        demographicUpdates.phone_hash = updates.phone_hash;
      }
    }

    if (patientData.email !== undefined) {
      const nextEmail = patientData.email ? String(patientData.email).trim() : null;
      if (nextEmail !== currEmail) {
        updates.email = nextEmail ? encrypt(nextEmail) : null;
        demographicUpdates.email = updates.email;
      }
    }

    if (patientData.address !== undefined) {
      const nextAddr = patientData.address ? String(patientData.address).trim() : null;
      if (nextAddr !== currAddress) {
        updates.address = nextAddr ? encrypt(nextAddr) : null;
        demographicUpdates.address = updates.address;
      }
    }

    // Clinical & visit fields on patients table
    if (patientData.doctor_id !== undefined) {
      const nextDocId = patientData.doctor_id ? Number(patientData.doctor_id) : null;
      const currDocId = existing.doctor_id ? Number(existing.doctor_id) : null;
      if (nextDocId !== currDocId) {
        if (previousStatus === 'in progress') {
          const conflictErr = new Error('Doctor cannot be changed while consultation is currently in progress');
          conflictErr.statusCode = 409;
          throw conflictErr;
        }
        updates.doctor_id = nextDocId;
      }
    }

    if (patientData.patient_clinic_type !== undefined) {
      const nextType = patientData.patient_clinic_type ? String(patientData.patient_clinic_type).trim() : null;
      if (nextType !== (existing.patient_clinic_type || null)) {
        updates.patient_clinic_type = nextType;
      }
    }

    if (patientData.previous_visit_date !== undefined) {
      const nextPrevDate = normalizeDob(patientData.previous_visit_date);
      if (nextPrevDate !== currPrevVisitDate) {
        updates.previous_visit_date = nextPrevDate;
      }
    }

    if (patientData.chief_complaint !== undefined) {
      const nextCC = patientData.chief_complaint ? String(patientData.chief_complaint).trim() : null;
      if (nextCC !== (existing.chief_complaint || null)) {
        updates.chief_complaint = nextCC;
      }
    }

    if (patientData.consultation_fees !== undefined && patientData.consultation_fees !== '' && patientData.consultation_fees !== null) {
      const nextFee = parseFloat(patientData.consultation_fees);
      const currFee = existing.consultation_fees !== null && existing.consultation_fees !== undefined
        ? parseFloat(existing.consultation_fees)
        : null;
      if (!Number.isNaN(nextFee) && nextFee !== currFee) {
        updates.consultation_fees = nextFee;
      }
    }

    if (patientData.patient_code !== undefined && patientData.patient_code !== existing.patient_code) {
      updates.patient_code = patientData.patient_code || null;
    }

    // Preserve status, visit_type, consent_given when preserveStatus is true
    if (!preserveStatus) {
      if (patientData.visit_type !== undefined && patientData.visit_type !== existing.visit_type) {
        updates.visit_type = patientData.visit_type;
      }
      if (patientData.visit_purpose !== undefined) {
        const nextPurpose = patientData.visit_purpose === 'service' ? 'service' : 'consultation';
        if (nextPurpose !== (existing.visit_purpose || 'consultation')) {
          updates.visit_purpose = nextPurpose;
        }
      }
      if (patientData.consent_given !== undefined && Boolean(patientData.consent_given) !== Boolean(existing.consent_given)) {
        updates.consent_given = patientData.consent_given ? 1 : 0;
      }
      if (patientData.status !== undefined && patientData.status !== previousStatus) {
        // Safety guard: If patient is already 'in progress' with doctor, never let an update downgrade them back to 'in'
        updates.status = (previousStatus === 'in progress' && patientData.status === 'in')
          ? 'in progress'
          : patientData.status;
      }
    }

    // Appointment date diff & automatic queue scheduling update
    const nowIst = getClinicNowDateTime();
    if (patientData.appointment_date !== undefined && patientData.appointment_date !== null && patientData.appointment_date !== '') {
      const nextApptDate = normalizeDob(patientData.appointment_date);
      const currApptDate = normalizeDob(existing.appointment_date);
      const todayStr = getClinicTodayDate();
      if (nextApptDate && nextApptDate !== currApptDate) {
        updates.appointment_date = nextApptDate;
        if (!preserveStatus && !['completed', 'historical', 'cancelled', 'in progress'].includes(previousStatus)) {
          if (nextApptDate > todayStr) {
            updates.status = 'scheduled';
            updates.queue_entered_at = null;
          } else if (nextApptDate === todayStr) {
            const currQueueDate = existing.queue_entered_at ? toClinicDateParts(existing.queue_entered_at)?.dateStr : null;
            if (previousStatus === 'scheduled' || previousStatus === 'hold' || (previousStatus === 'in' && currQueueDate !== todayStr)) {
              updates.status = 'in';
              updates.queue_entered_at = nowIst;
            }
          }
        }
      }
    }

    // Head circumference & Z-score diff
    const rawHC = patientData.head_circumference_cm !== undefined
      ? patientData.head_circumference_cm
      : existing.head_circumference_cm;
    const nextHC = (rawHC !== '' && rawHC !== null && rawHC !== undefined) ? parseFloat(rawHC) : null;
    const currHC = (existing.head_circumference_cm !== null && existing.head_circumference_cm !== undefined)
      ? parseFloat(existing.head_circumference_cm)
      : null;
    const effectiveGender = patientData.gender || existing.gender;

    const hcChanged = patientData.head_circumference_cm !== undefined && nextHC !== currHC;
    if (hcChanged) {
      updates.head_circumference_cm = nextHC;
    }

    if (patientData.height_cm !== undefined || patientData.height !== undefined) {
      const rawH = patientData.height_cm !== undefined ? patientData.height_cm : patientData.height;
      const parsedH = (rawH !== '' && rawH !== null && rawH !== undefined) ? parseFloat(rawH) : null;
      const nextH = (parsedH !== null && !Number.isNaN(parsedH)) ? parsedH : null;
      const currH = (existing.height_cm !== null && existing.height_cm !== undefined)
        ? parseFloat(existing.height_cm)
        : null;
      if (nextH !== currH) {
        await ensureHeightColumn();
        updates.height_cm = nextH;
      }
    }

    if (
      hcChanged ||
      updates.date_of_birth !== undefined ||
      updates.gender !== undefined ||
      patientData.hc_z_score !== undefined
    ) {
      let nextZScore = null;
      if (patientData.hc_z_score !== undefined && patientData.hc_z_score !== null && patientData.hc_z_score !== '') {
        nextZScore = parseFloat(patientData.hc_z_score);
      } else if (effectiveDob && nextHC && effectiveGender) {
        const { zScore } = calculateHCZScore(effectiveGender, effectiveDob, nextHC);
        nextZScore = zScore;
      }
      const currZScore = (existing.hc_z_score !== null && existing.hc_z_score !== undefined)
        ? parseFloat(existing.hc_z_score)
        : null;
      if (nextZScore !== currZScore) {
        updates.hc_z_score = nextZScore;
      }
    }

    if (patientData.reports !== undefined) {
      const nextReports = Array.isArray(patientData.reports) ? patientData.reports : parseJsonSafe(patientData.reports, []);
      if (!jsonValuesEqual(currReports, nextReports)) {
        updates.reports = JSON.stringify(nextReports);
      }
    }

    if (patientData.birth_history !== undefined) {
      const nextBirthHistory = parseJsonSafe(patientData.birth_history, null);
      if (!jsonValuesEqual(currBirthHistory, nextBirthHistory)) {
        updates.birth_history = nextBirthHistory !== null ? JSON.stringify(nextBirthHistory) : null;
      }
    }

    const vitalsPreview = mergeVitalsPayload(existing.vitals || {}, patientData);
    const hasVitalsInput = [
      'vitals', 'bp', 'temperature', 'pulse_rate', 'weight', 'height', 'spo2', 'sugar'
    ].some((k) => patientData[k] !== undefined);
    if (patientData.vital_status !== undefined || hasVitalsInput) {
      const nextVitalStatus = resolveEffectiveVitalStatus(
        vitalsPreview,
        patientData.vital_status !== undefined ? patientData.vital_status : existing.vital_status
      );
      if (nextVitalStatus !== normalizeVitalStatus(existing.vital_status)) {
        await ensureVitalStatusColumn();
        updates.vital_status = nextVitalStatus;
      }
    }

    // Apply diff update to target patient row
    const updateKeys = Object.keys(updates);
    if (updateKeys.length > 0) {
      const setSql = updateKeys.map(col => `${col} = ?`).join(', ');
      const updateParams = [...updateKeys.map(col => updates[col]), nowIst, patientId, clinic_id];
      await executeQuery(`UPDATE patients SET ${setSql}, updated_at = ? WHERE id = ? AND clinic_id = ?`, updateParams);
    }

    // Sync changed basic demographic fields across all visits sharing the same patient_code
    const demoKeys = Object.keys(demographicUpdates);
    if (patientData.sync_demographics && existing.patient_code && demoKeys.length > 0) {
      const demoSetSql = demoKeys.map(col => `${col} = ?`).join(', ');
      const demoParams = [...demoKeys.map(col => demographicUpdates[col]), nowIst, clinic_id, existing.patient_code, patientId];
      await executeQuery(
        `UPDATE patients SET ${demoSetSql}, updated_at = ? WHERE clinic_id = ? AND patient_code = ? AND id != ? AND is_deleted = 0`,
        demoParams
      );
    }

    // Handle consultation updates (diff-based, preserving consultation status)
    const hasClinicalPayload = preserveStatus || [
      'consultation_id', 'vitals', 'bp', 'temperature', 'pulse_rate', 'weight', 'height', 'spo2', 'sugar',
      'diagnosis', 'diagnosis_provisional', 'doctor_notes', 'diagnosis_notes',
      'milestones', 'development_history', 'examination', 'medications', 'tests_recommended'
    ].some(k => patientData[k] !== undefined);

    if (hasClinicalPayload || patientData.chief_complaint !== undefined || patientData.consultation_fees !== undefined) {
      let targetConsult = null;
      if (patientData.consultation_id) {
        const rows = await executeQuery(
          `SELECT c.*, p.patient_code as owner_patient_code
           FROM consultations c
           JOIN patients p ON c.patient_id = p.id
           WHERE c.id = ? AND p.clinic_id = ? AND c.is_deleted = 0 AND p.is_deleted = 0`,
          [patientData.consultation_id, clinic_id]
        );
        if (rows.length > 0) {
          const candidate = rows[0];
          const samePatient = Number(candidate.patient_id) === Number(patientId) ||
            (existing.patient_code && candidate.owner_patient_code === existing.patient_code);
          if (samePatient) {
            targetConsult = candidate;
          }
        }
      } else if (hasClinicalPayload) {
        const rows = await executeQuery(
          `SELECT * FROM consultations WHERE patient_id = ? AND is_deleted = 0 ORDER BY id DESC LIMIT 1`,
          [patientId]
        );
        targetConsult = rows[0] || null;
      } else {
        const rows = await executeQuery(
          `SELECT * FROM consultations WHERE patient_id = ? AND status = 'active' AND is_deleted = 0 ORDER BY id DESC LIMIT 1`,
          [patientId]
        );
        targetConsult = rows[0] || null;
      }

      if (targetConsult) {
        const consultUpdates = {};

        if (patientData.chief_complaint !== undefined) {
          const nextCC = patientData.chief_complaint ? String(patientData.chief_complaint).trim() : null;
          if (nextCC !== (targetConsult.chief_complaint || null)) {
            consultUpdates.chief_complaint = nextCC;
          }
        }

        if (patientData.consultation_fees !== undefined && patientData.consultation_fees !== '' && patientData.consultation_fees !== null) {
          const nextFee = parseFloat(patientData.consultation_fees);
          const currFee = targetConsult.consultation_fees !== null && targetConsult.consultation_fees !== undefined
            ? parseFloat(targetConsult.consultation_fees)
            : null;
          if (!Number.isNaN(nextFee) && nextFee !== currFee) {
            consultUpdates.consultation_fees = nextFee;
          }
        }

        if (preserveStatus && patientData.doctor_id !== undefined) {
          const nextDocId = patientData.doctor_id ? Number(patientData.doctor_id) : null;
          const currDocId = targetConsult.doctor_id ? Number(targetConsult.doctor_id) : null;
          if (nextDocId !== currDocId) {
            if (nextDocId !== null) {
              const validDoc = await validateClinicDoctor(nextDocId, clinic_id);
              if (!validDoc) {
                const docErr = new Error('Selected doctor not found or does not belong to your clinic');
                docErr.statusCode = 403;
                throw docErr;
              }
            }
            consultUpdates.doctor_id = nextDocId;
          }
        }

        const hasVitalInput = patientData.vitals !== undefined ||
          ['bp', 'temperature', 'pulse_rate', 'weight', 'height', 'spo2', 'sugar', 'head_circumference_cm']
            .some(k => patientData[k] !== undefined);
        if (hasVitalInput) {
          const currVitals = parseJsonSafe(targetConsult.vitals, {});
          const nextVitals = mergeVitalsPayload(currVitals, patientData);
          if (!jsonValuesEqual(Object.keys(currVitals || {}).length ? currVitals : null, nextVitals)) {
            consultUpdates.vitals = nextVitals ? JSON.stringify(nextVitals) : null;
          }
        }

        const rawDiagnosis = patientData.diagnosis_provisional !== undefined ? patientData.diagnosis_provisional : patientData.diagnosis;
        if (rawDiagnosis !== undefined) {
          const nextDiag = rawDiagnosis ? String(rawDiagnosis).trim() : null;
          if (nextDiag !== (targetConsult.diagnosis_provisional || null)) {
            consultUpdates.diagnosis_provisional = nextDiag;
          }
        }

        const rawNotes = patientData.diagnosis_notes !== undefined ? patientData.diagnosis_notes : patientData.doctor_notes;
        if (rawNotes !== undefined) {
          const nextNotes = rawNotes ? String(rawNotes).trim() : null;
          if (nextNotes !== (targetConsult.diagnosis_notes || null)) {
            consultUpdates.diagnosis_notes = nextNotes;
          }
        }

        const rawDev = patientData.development_history !== undefined ? patientData.development_history : patientData.milestones;
        if (rawDev !== undefined) {
          const nextDev = rawDev ? String(rawDev).trim() : null;
          if (nextDev !== (targetConsult.development_history || null)) {
            consultUpdates.development_history = nextDev;
          }
        }

        if (patientData.examination !== undefined) {
          const nextExam = patientData.examination ? String(patientData.examination).trim() : null;
          if (nextExam !== (targetConsult.examination || null)) {
            consultUpdates.examination = nextExam;
          }
        }

        if (patientData.medications !== undefined) {
          const currMeds = parseJsonSafe(targetConsult.medications, []);
          const rawNextMeds = Array.isArray(patientData.medications) ? patientData.medications : parseJsonSafe(patientData.medications, []);
          const nextMeds = await sanitizeClinicMedicineIds(
            Array.isArray(rawNextMeds) ? rawNextMeds : [],
            clinic_id,
            executeQuery,
            { stripPrescriberAttribution: true }
          );
          if (!jsonValuesEqual(currMeds || [], nextMeds || [])) {
            consultUpdates.medications = (Array.isArray(nextMeds) && nextMeds.length > 0) ? JSON.stringify(nextMeds) : null;
          }
        }

        if (patientData.tests_recommended !== undefined) {
          const currTests = parseJsonSafe(targetConsult.tests_recommended, []);
          const nextTests = Array.isArray(patientData.tests_recommended)
            ? patientData.tests_recommended
            : parseJsonSafe(patientData.tests_recommended, []);
          if (!jsonValuesEqual(currTests || [], nextTests || [])) {
            consultUpdates.tests_recommended = (Array.isArray(nextTests) && nextTests.length > 0) ? JSON.stringify(nextTests) : null;
          }
        }

        if (patientData.previous_visit_date !== undefined && patientData.previous_visit_date) {
          const nextVisitDay = normalizeDob(patientData.previous_visit_date);
          const currConsultDay = normalizeDob(targetConsult.created_at);
          if (nextVisitDay && nextVisitDay !== currConsultDay) {
            consultUpdates.created_at = `${nextVisitDay} 00:00:00`;
          }
        }

        const consultKeys = Object.keys(consultUpdates);
        if (consultKeys.length > 0) {
          const cSetSql = consultKeys.map(col => `${col} = ?`).join(', ');
          const cParams = [...consultKeys.map(col => consultUpdates[col]), nowIst, targetConsult.id];
          await executeQuery(`UPDATE consultations SET ${cSetSql}, updated_at = ? WHERE id = ?`, cParams);
        }
      } else if (preserveStatus) {
        // Only insert a consultation row if the patient had none yet and clinical fields were provided
        const vitalsObj = mergeVitalsPayload({}, patientData);
        const medsList = Array.isArray(patientData.medications) ? patientData.medications : [];
        const testsList = Array.isArray(patientData.tests_recommended) ? patientData.tests_recommended : [];
        const hasAnyClinicalData = Boolean(
          vitalsObj ||
          patientData.diagnosis || patientData.diagnosis_provisional ||
          patientData.doctor_notes || patientData.diagnosis_notes ||
          patientData.milestones || patientData.development_history ||
          patientData.examination ||
          medsList.length > 0 ||
          testsList.length > 0 ||
          patientData.chief_complaint
        );

        if (hasAnyClinicalData) {
          const consultStatus = ['in', 'in progress', 'scheduled'].includes(previousStatus) ? 'active' : 'completed';
          const normPrevVisit = patientData.previous_visit_date ? normalizeDob(patientData.previous_visit_date) : null;
          const consultCreatedAt = normPrevVisit ? `${normPrevVisit} 00:00:00` : nowIst;
          await executeQuery(
            `INSERT INTO consultations (
              patient_id, doctor_id, chief_complaint, vitals,
              diagnosis_provisional, diagnosis_notes, development_history, examination,
              tests_recommended, medications, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              patientId,
              patientData.doctor_id ? Number(patientData.doctor_id) : (existing.doctor_id || null),
              patientData.chief_complaint || existing.chief_complaint || 'Patient consultation',
              vitalsObj ? JSON.stringify(vitalsObj) : null,
              patientData.diagnosis || patientData.diagnosis_provisional || null,
              patientData.doctor_notes || patientData.diagnosis_notes || null,
              patientData.milestones || patientData.development_history || null,
              patientData.examination || null,
              testsList.length > 0 ? JSON.stringify(testsList) : null,
              medsList.length > 0 ? JSON.stringify(medsList) : null,
              consultStatus,
              consultCreatedAt,
              nowIst
            ]
          );
        }
      }
    }

    const updated = await getPatientById(patientId, clinic_id);
    return {
      ...updated,
      statusChanged: !preserveStatus && updates.status !== undefined && updates.status !== previousStatus
    };
  } catch (error) {
    console.error('Error updating patient:', error);
    throw error;
  }
};

// ... Rest of the methods (delete, status, vitals) kept same but simplified
const getPatientVisits = async (patientId, clinic_id) => {
  const [target] = await executeQuery(
    'SELECT id, name, phone, patient_code, date_of_birth FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [patientId, clinic_id]
  );
  if (!target) return null;

  const whereClause = target.patient_code
    ? 'p.clinic_id = ? AND p.patient_code = ? AND p.is_deleted = 0'
    : 'p.clinic_id = ? AND p.id = ? AND p.is_deleted = 0';
  const whereParam = target.patient_code || target.id;

  const rows = await executeQuery(`
    SELECT
      p.id,
      p.patient_code,
      p.status,
      p.visit_type,
      p.visit_purpose,
      COALESCE(
        (SELECT c.chief_complaint FROM consultations c WHERE c.patient_id = p.id AND c.is_deleted = 0 ORDER BY c.id DESC LIMIT 1),
        p.chief_complaint
      ) AS chief_complaint,
      p.consultation_fees,
      p.reports,
      DATE_FORMAT(COALESCE(DATE(p.previous_visit_date), DATE(p.appointment_date), DATE(p.created_at)), '%Y-%m-%d') AS visit_date,
      DATE_FORMAT(p.appointment_date, '%Y-%m-%d') AS appointment_date,
      DATE_FORMAT(p.previous_visit_date, '%Y-%m-%d') AS previous_visit_date,
      p.created_at,
      u.name AS doctor_name,
      (SELECT COUNT(*) FROM consultations c WHERE c.patient_id = p.id AND c.is_deleted = 0) AS consultation_count,
      (SELECT c.diagnosis_provisional FROM consultations c WHERE c.patient_id = p.id AND c.is_deleted = 0 ORDER BY c.id DESC LIMIT 1) AS latest_diagnosis
    FROM patients p
    LEFT JOIN users u ON p.doctor_id = u.id
    WHERE ${whereClause}
    ORDER BY visit_date DESC, p.created_at DESC, p.id DESC
  `, [clinic_id, whereParam]);

  const visits = rows.map(r => {
    let reportCount = 0;
    if (r.reports) {
      try {
        const parsed = typeof r.reports === 'string' ? JSON.parse(r.reports) : r.reports;
        if (Array.isArray(parsed)) reportCount = parsed.length;
      } catch (e) { }
    }
    return {
      id: r.id,
      patient_code: r.patient_code,
      visit_date: r.visit_date,
      appointment_date: r.appointment_date,
      previous_visit_date: r.previous_visit_date,
      created_at: r.created_at,
      status: r.status,
      visit_type: r.visit_type,
      visit_purpose: r.visit_purpose || 'consultation',
      chief_complaint: r.chief_complaint,
      consultation_fees: r.consultation_fees,
      doctor_name: r.doctor_name,
      consultation_count: Number(r.consultation_count || 0),
      report_count: reportCount,
      latest_diagnosis: r.latest_diagnosis || null
    };
  });

  return {
    patient: {
      id: target.id,
      name: decrypt(target.name),
      phone: decrypt(target.phone),
      patient_code: target.patient_code,
      date_of_birth: normalizeDob(target.date_of_birth)
    },
    visits
  };
};

const deletePatient = async (patientId, clinic_id, options = {}) => {
  try {
    const { mode = 'visit', visitDate = null, visitIds = null, deletedBy = null } = options;

    return await runInTransaction(async (txQuery) => {
      const [target] = await txQuery(
        'SELECT id, clinic_id, patient_code, reports FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
        [patientId, clinic_id]
      );
      if (!target) return false;

      let rowsToDelete = [];
      if (Array.isArray(visitIds) && visitIds.length > 0) {
        const cleanIds = visitIds.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
        if (cleanIds.length === 0) throw new Error('No valid visit IDs provided');
        const placeholders = cleanIds.map(() => '?').join(',');
        if (target.patient_code) {
          rowsToDelete = await txQuery(
            `SELECT id, reports FROM patients WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0 AND id IN (${placeholders})`,
            [clinic_id, target.patient_code, ...cleanIds]
          );
        } else {
          rowsToDelete = await txQuery(
            `SELECT id, reports FROM patients WHERE clinic_id = ? AND id = ? AND is_deleted = 0 AND id IN (${placeholders})`,
            [clinic_id, target.id, ...cleanIds]
          );
        }
      } else if (mode === 'all') {
        if (target.patient_code) {
          rowsToDelete = await txQuery(
            'SELECT id, reports FROM patients WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0',
            [clinic_id, target.patient_code]
          );
        } else {
          rowsToDelete = [target];
        }
      } else if (mode === 'date') {
        if (!visitDate) throw new Error('visitDate is required when mode is "date"');
        const normalizedDate = normalizeDob(visitDate);
        if (!normalizedDate) throw new Error('Invalid visitDate format');
        if (target.patient_code) {
          rowsToDelete = await txQuery(
            `SELECT id, reports FROM patients
             WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0
             AND DATE_FORMAT(COALESCE(DATE(previous_visit_date), DATE(appointment_date), DATE(created_at)), '%Y-%m-%d') = ?`,
            [clinic_id, target.patient_code, normalizedDate]
          );
        } else {
          rowsToDelete = await txQuery(
            `SELECT id, reports FROM patients
             WHERE clinic_id = ? AND id = ? AND is_deleted = 0
             AND DATE_FORMAT(COALESCE(DATE(previous_visit_date), DATE(appointment_date), DATE(created_at)), '%Y-%m-%d') = ?`,
            [clinic_id, target.id, normalizedDate]
          );
        }
      } else {
        rowsToDelete = [target];
      }

      if (!rowsToDelete || rowsToDelete.length === 0) {
        return false;
      }

      const idsToDelete = rowsToDelete.map(r => r.id);
      const idPlaceholders = idsToDelete.map(() => '?').join(',');

      // Count active consultations before soft-delete for audit summary,
      // then atomically soft-delete consultations + patients (preserve all DB rows and disk files).
      const [consultCountRow] = await txQuery(
        `SELECT COUNT(*) AS cnt FROM consultations WHERE patient_id IN (${idPlaceholders}) AND is_deleted = 0`,
        idsToDelete
      );
      const deletedConsultations = Number(consultCountRow?.cnt || 0);

      const nowIst = getClinicNowDateTime();
      await txQuery(
        `UPDATE consultations
         SET is_deleted = 1, deleted_at = ?, deleted_by = ?, updated_at = ?
         WHERE patient_id IN (${idPlaceholders}) AND is_deleted = 0`,
        [nowIst, deletedBy || null, nowIst, ...idsToDelete]
      );
      const result = await txQuery(
        `UPDATE patients
         SET is_deleted = 1, deleted_at = ?, deleted_by = ?, updated_at = ?
         WHERE clinic_id = ? AND id IN (${idPlaceholders}) AND is_deleted = 0`,
        [nowIst, deletedBy || null, nowIst, clinic_id, ...idsToDelete]
      );

      return result.affectedRows > 0
        ? { deletedCount: result.affectedRows, deletedIds: idsToDelete, deletedConsultations }
        : false;
    });
  } catch (error) { throw error; }
};

/**
 * Admin-only transactional restore of soft-deleted patient visits and linked consultations.
 * Supports restoring by patient_code or numeric patient id, across all visits ('all'),
 * specific visitIds, or a specific visitDate ('date'). Always restores BOTH the parent
 * patients row(s) and linked consultations together so no orphan active consultation exists.
 */
const restorePatient = async (patientCodeOrId, clinic_id, options = {}) => {
  try {
    const { mode = 'all', visitDate = null, visitIds = null } = options;
    const rawKey = String(patientCodeOrId || '').trim();
    if (!rawKey) throw new Error('Patient code or ID is required');

    return await runInTransaction(async (txQuery) => {
      const isNumericId = /^\d+$/.test(rawKey);
      let rowsToRestore = [];

      if (Array.isArray(visitIds) && visitIds.length > 0) {
        const cleanIds = visitIds.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
        if (cleanIds.length === 0) throw new Error('No valid visit IDs provided');
        const placeholders = cleanIds.map(() => '?').join(',');
        if (isNumericId) {
          rowsToRestore = await txQuery(
            `SELECT id, patient_code FROM patients
             WHERE clinic_id = ? AND (id = ? OR patient_code = (SELECT p2.patient_code FROM patients p2 WHERE p2.id = ? AND p2.clinic_id = ? LIMIT 1))
               AND id IN (${placeholders}) AND is_deleted = 1`,
            [clinic_id, Number(rawKey), Number(rawKey), clinic_id, ...cleanIds]
          );
        } else {
          rowsToRestore = await txQuery(
            `SELECT id, patient_code FROM patients
             WHERE clinic_id = ? AND patient_code = ? AND id IN (${placeholders}) AND is_deleted = 1`,
            [clinic_id, rawKey, ...cleanIds]
          );
        }
      } else if (mode === 'date') {
        if (!visitDate) throw new Error('visitDate is required when mode is "date"');
        const normalizedDate = normalizeDob(visitDate);
        if (!normalizedDate) throw new Error('Invalid visitDate format');
        if (isNumericId) {
          rowsToRestore = await txQuery(
            `SELECT id, patient_code FROM patients
             WHERE clinic_id = ? AND id = ? AND is_deleted = 1
               AND DATE_FORMAT(COALESCE(DATE(previous_visit_date), DATE(appointment_date), DATE(created_at)), '%Y-%m-%d') = ?`,
            [clinic_id, Number(rawKey), normalizedDate]
          );
        } else {
          rowsToRestore = await txQuery(
            `SELECT id, patient_code FROM patients
             WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 1
               AND DATE_FORMAT(COALESCE(DATE(previous_visit_date), DATE(appointment_date), DATE(created_at)), '%Y-%m-%d') = ?`,
            [clinic_id, rawKey, normalizedDate]
          );
        }
      } else if (isNumericId) {
        const [target] = await txQuery(
          'SELECT id, patient_code FROM patients WHERE clinic_id = ? AND id = ? AND is_deleted = 1',
          [clinic_id, Number(rawKey)]
        );
        if (target) {
          if (mode === 'all' && target.patient_code) {
            rowsToRestore = await txQuery(
              'SELECT id, patient_code FROM patients WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 1',
              [clinic_id, target.patient_code]
            );
          } else {
            rowsToRestore = [target];
          }
        }
      } else {
        rowsToRestore = await txQuery(
          'SELECT id, patient_code FROM patients WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 1',
          [clinic_id, rawKey]
        );
      }

      if (!rowsToRestore || rowsToRestore.length === 0) {
        return false;
      }

      const idsToRestore = rowsToRestore.map(r => r.id);
      const idPlaceholders = idsToRestore.map(() => '?').join(',');

      const nowIst = getClinicNowDateTime();
      const result = await txQuery(
        `UPDATE patients
         SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, updated_at = ?
         WHERE clinic_id = ? AND id IN (${idPlaceholders}) AND is_deleted = 1`,
        [nowIst, clinic_id, ...idsToRestore]
      );

      const consultResult = await txQuery(
        `UPDATE consultations
         SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, updated_at = ?
         WHERE patient_id IN (${idPlaceholders}) AND is_deleted = 1`,
        [nowIst, ...idsToRestore]
      );

      return result.affectedRows > 0
        ? {
          restoredCount: result.affectedRows,
          restoredIds: idsToRestore,
          restoredConsultations: Number(consultResult?.affectedRows || 0),
          patient_code: rowsToRestore[0]?.patient_code || (isNumericId ? null : rawKey)
        }
        : false;
    });
  } catch (error) { throw error; }
};

const updatePatientStatus = async (patientId, clinic_id, status) => {
  if (!['in', 'in progress', 'completed', 'hold', 'cancelled', 'scheduled', 'historical'].includes(status)) {
    throw new Error('Invalid status');
  }
  try {
    const [current] = await executeQuery('SELECT status, created_at FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0', [patientId, clinic_id]);
    const previousStatus = current?.status;
    const createdDate = current?.created_at ? toClinicDateParts(current.created_at)?.dateStr : null;
    const isPreviousDay = Boolean(createdDate && createdDate !== getClinicTodayDate());
    const isRequeueing = (status === 'in') && previousStatus !== 'in progress' && (previousStatus === 'hold' || previousStatus === 'scheduled' || isPreviousDay);
    const nowIst = getClinicNowDateTime();
    const queueUpdate = isRequeueing ? ', queue_entered_at = ?' : '';
    const updateParams = isRequeueing ? [status, nowIst, nowIst, patientId, clinic_id] : [status, nowIst, patientId, clinic_id];
    const result = await executeQuery(`UPDATE patients SET status = ?, updated_at = ?${queueUpdate} WHERE id = ? AND clinic_id = ? AND is_deleted = 0`, updateParams);
    return { success: result.affectedRows > 0, changed: status !== previousStatus, previousStatus };
  } catch (error) { throw error; }
};

const migrateAllStalePatientsToHold = async () => {
  try {
    const todayIst = getClinicTodayDate();
    const nowIst = getClinicNowDateTime();
    const result = await executeQuery(`
      UPDATE patients 
      SET status = 'hold', updated_at = ? 
      WHERE status IN ('in', 'in progress') 
        AND is_deleted = 0
        AND COALESCE(DATE(queue_entered_at), DATE(created_at)) < ?
        AND (appointment_date IS NULL OR appointment_date < ?)
    `, [nowIst, todayIst, todayIst]);
    return result.affectedRows;
  } catch (error) { throw error; }
};

const activateTodaysScheduledPatients = async () => {
  try {
    const todayStr = getClinicTodayDate();
    const nowIst = getClinicNowDateTime();
    const patientsToActivate = await executeQuery(`
      SELECT id, clinic_id, appointment_date 
      FROM patients 
      WHERE status = 'scheduled' 
        AND is_deleted = 0
        AND appointment_date <= ?
    `, [todayStr]);

    if (!patientsToActivate || patientsToActivate.length === 0) {
      return 0;
    }

    // Check if any backlog/overdue appointments from past dates are being recovered
    const pastOverdue = patientsToActivate.filter(p => {
      const apptStr = normalizeDob(p.appointment_date);
      return apptStr && apptStr < todayStr;
    });

    if (pastOverdue.length > 0) {
      console.warn(`[ACTIVATE] ⚠️ Self-Healing Safety Net: Recovering ${pastOverdue.length} overdue scheduled patient(s) from past dates.`);
    }

    // 2. Bulk UPDATE status = 'in', queue_entered_at = IST
    const result = await executeQuery(`
      UPDATE patients 
      SET status = 'in', queue_entered_at = ?, updated_at = ? 
      WHERE status = 'scheduled' 
        AND is_deleted = 0
        AND appointment_date <= ?
    `, [nowIst, nowIst, todayStr]);

    console.log(`[ACTIVATE] 📅 Bulk updated ${result.affectedRows} scheduled patient(s) to 'in' status`);

    // 3. Dispatch status update notification for each patient asynchronously
    // Every call is wrapped in its own setImmediate and try/catch so one failure never blocks another
    for (const p of patientsToActivate) {
      setImmediate(async () => {
        try {
          await notificationService.sendStatusUpdateNotification(p.id, p.clinic_id, 'in');
        } catch (notifErr) {
          console.error(`[ACTIVATE] ❌ Notification failed for patient ID ${p.id} (Clinic: ${p.clinic_id}):`, notifErr.message);
        }
      });
    }

    return result.affectedRows;
  } catch (error) {
    console.error('Error activating today scheduled patients:', error);
    throw error;
  }
};

const updateVitals = async (patientId, clinic_id, vitalsData) => {
  try {
    await ensureVitalStatusColumn();
    const [patientRow] = await executeQuery('SELECT height_cm, vital_status FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0', [patientId, clinic_id]);
    if (!patientRow) return null;
    const [latestConsultation] = await executeQuery(`SELECT vitals FROM consultations WHERE patient_id = ? AND is_deleted = 0 ORDER BY id DESC LIMIT 1`, [patientId]);
    const previousVitals = parseJsonSafe(latestConsultation?.vitals, {});
    const mergedVitals = { ...previousVitals, ...(vitalsData || {}) };
    if (mergedVitals.height === undefined && patientRow.height_cm !== null) mergedVitals.height = String(patientRow.height_cm);
    const bmi = calculateBmi(mergedVitals.weight, mergedVitals.height);
    if (bmi !== null) mergedVitals.bmi = bmi;
    else if (mergedVitals.height || mergedVitals.weight) delete mergedVitals.bmi;
    const jsonVitals = JSON.stringify(mergedVitals);
    const nowIst = getClinicNowDateTime();
    const [active] = await executeQuery(`SELECT id FROM consultations WHERE patient_id = ? AND status = 'active' AND is_deleted = 0 ORDER BY id DESC LIMIT 1`, [patientId]);
    if (active) {
      await executeQuery(`UPDATE consultations SET vitals = ?, updated_at = ? WHERE id = ? AND is_deleted = 0`, [jsonVitals, nowIst, active.id]);
    } else {
      await executeQuery(`INSERT INTO consultations (patient_id, chief_complaint, vitals, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)`, [patientId, 'Vitals recorded', jsonVitals, nowIst, nowIst]);
    }

    const patientColUpdates = {};
    if (vitalsData && (vitalsData.height !== undefined || vitalsData.height_cm !== undefined)) {
      const rawH = vitalsData.height_cm !== undefined ? vitalsData.height_cm : vitalsData.height;
      const parsedH = (rawH !== '' && rawH !== null && rawH !== undefined) ? parseFloat(rawH) : null;
      const nextH = (parsedH !== null && !Number.isNaN(parsedH)) ? parsedH : null;
      await ensureHeightColumn();
      patientColUpdates.height_cm = nextH;
    }

    const nextVitalStatus = resolveEffectiveVitalStatus(
      mergedVitals,
      vitalsData?.vital_status !== undefined ? vitalsData.vital_status : patientRow.vital_status
    );
    if (nextVitalStatus !== normalizeVitalStatus(patientRow.vital_status)) {
      patientColUpdates.vital_status = nextVitalStatus;
    }

    const patientUpdateKeys = Object.keys(patientColUpdates);
    if (patientUpdateKeys.length > 0) {
      const setSql = patientUpdateKeys.map((k) => `${k} = ?`).join(', ');
      await executeQuery(
        `UPDATE patients SET ${setSql}, updated_at = ? WHERE id = ? AND clinic_id = ? AND is_deleted = 0`,
        [...patientUpdateKeys.map((k) => patientColUpdates[k]), nowIst, patientId, clinic_id]
      );
    }

    return await getPatientById(patientId, clinic_id);
  } catch (error) { throw error; }
};

const deletePatientReport = async (patientId, clinic_id, reportPath) => {
  try {
    const patient = await getPatientById(patientId, clinic_id);
    if (!patient) throw new Error('Patient not found');

    const currentReports = Array.isArray(patient.reports) ? patient.reports : [];

    // Filter out the report to delete
    const updatedReports = currentReports.filter(r => r.path !== reportPath);

    // Update the database record
    await executeQuery(
      'UPDATE patients SET reports = ?, updated_at = ? WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
      [JSON.stringify(updatedReports), getClinicNowDateTime(), patientId, clinic_id]
    );

    // Delete file from disk permanently
    if (reportPath) {
      const filename = path.basename(reportPath);
      const filePath = path.join(__dirname, '..', 'uploads', 'patient_reports', filename);
      const gzPath = filePath + '.gz';
      if (fs.existsSync(filePath)) {
        try { await fs.promises.unlink(filePath); } catch (e) {}
      }
      if (fs.existsSync(gzPath)) {
        try { await fs.promises.unlink(gzPath); } catch (e) {}
      }
    }

    return { success: true, remainingReports: updatedReports };
  } catch (error) {
    console.error('Error deleting patient report:', error);
    throw error;
  }
};

/**
 * Fast indexed search for patient candidates sharing a phone number within a clinic.
 * Step 1: Indexed SQL query on `phone_hash` (retrieves only candidate rows, NOT the whole clinic table)
 * Step 2: Decrypts ONLY candidate rows
 * Step 3: Returns candidate list with exact-match flag if incomingPatient (name, DOB) is provided.
 * 
 * @param {number|string} clinicId 
 * @param {string} phone 
 * @param {object} [incomingPatient] - Optional { name, date_of_birth }
 * @returns {Promise<{
 *   candidates: Array<object>,
 *   hasExactMatch: boolean,
 *   exactMatch: object|null
 * }>}
 */
const findMatchingPatients = async (clinicId, phone, incomingPatient = null, exec = executeQuery) => {
  if (!clinicId || !phone) {
    return { candidates: [], hasExactMatch: false, exactMatch: null };
  }

  const normalizedPhone = normalizePhone(phone);
  const phoneHash = hashPhone(normalizedPhone);
  if (!phoneHash) {
    return { candidates: [], hasExactMatch: false, exactMatch: null };
  }

  // INTENTIONAL SOFT-DELETE EXCEPTION:
  // `findMatchingPatients` is the ONLY query that intentionally omits `p.is_deleted = 0` so that
  // receptionists searching by phone/name see an "Inactive / Deleted" prompt for soft-deleted
  // patient_codes and can link a new visit to the existing patient_code without exposing deleted visits.
  // Every other patient/consultation query MUST enforce `is_deleted = 0`.
  const query = `
    SELECT 
      p.id, p.clinic_id, p.name, p.phone, p.email, p.address,
      p.age, p.gender, p.consultation_fees,
      DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth,
      p.patient_code, p.doctor_id, p.status, p.visit_type, p.visit_purpose,
      p.is_deleted, p.deleted_at,
      DATE_FORMAT(p.appointment_date, '%Y-%m-%d') AS appointment_date,
      p.queue_entered_at, p.created_at,
      ob.id AS opd_bill_id, ob.bill_number AS opd_bill_number,
      sb.id AS service_bill_id, sb.bill_number AS service_bill_number,
      (SELECT MAX(created_at) FROM consultations WHERE patient_id = p.id AND is_deleted = 0) AS last_consult_date
    FROM patients p
    LEFT JOIN bills ob ON p.opd_bill_id = ob.id AND ob.status != 'CANCELLED'
    LEFT JOIN bills sb ON sb.id = (
      SELECT b2.id FROM bills b2
      WHERE b2.patient_id = p.id AND b2.bill_type = 'SERVICE' AND b2.status != 'CANCELLED'
      ORDER BY b2.created_at DESC, b2.id DESC LIMIT 1
    )
    WHERE p.clinic_id = ? AND p.phone_hash = ?
    ORDER BY p.created_at DESC
  `;

  const rows = await exec(query, [clinicId, phoneHash]);

  console.log(`[MATCH] 🔍 Searched clinic ${clinicId} with phone_hash ${phoneHash.slice(0, 8)}... Found & decrypting ${rows.length} candidate(s).`);

  // Track which patient_codes have at least one active (non-deleted) visit
  const activeCodes = new Set();
  for (const r of rows) {
    if (!Number(r.is_deleted)) {
      activeCodes.add(r.patient_code ? `code:${r.patient_code}` : `id:${r.id}`);
    }
  }

  // Step 2: Decrypt ONLY candidates
  const incomingNormName = incomingPatient?.name ? stripNameSalutation(normalizePatientName(incomingPatient.name)) : null;
  const incomingNormDob = incomingPatient?.date_of_birth ? normalizeDob(incomingPatient.date_of_birth) : null;
  const isAgeMode = incomingPatient?.age_mode === true || incomingPatient?.age_mode === 'true';
  const incomingAgeNum = incomingPatient?.age !== undefined && incomingPatient?.age !== null && incomingPatient?.age !== ''
    ? Number(incomingPatient.age)
    : null;
  const incomingAgeUnit = incomingPatient?.age_unit ? String(incomingPatient.age_unit).toLowerCase() : 'years';

  const candidates = rows
    // If a patient_code has active visits, ignore its soft-deleted visits so active data wins cleanly.
    // Only surface soft-deleted rows when ALL visits for that patient_code are soft-deleted.
    .filter(r => {
      const key = r.patient_code ? `code:${r.patient_code}` : `id:${r.id}`;
      return Number(r.is_deleted) ? !activeCodes.has(key) : true;
    })
    .map(r => {
      const decryptedName = decrypt(r.name);
      const decryptedPhone = decrypt(r.phone);
      const decryptedEmail = decrypt(r.email);
      const decryptedAddress = decrypt(r.address);

      const candNormName = stripNameSalutation(normalizePatientName(decryptedName));
      const candNormDob = normalizeDob(r.date_of_birth);

      const isNameMatch = Boolean(incomingNormName && candNormName === incomingNormName);
      const isDobMatch = Boolean(incomingNormDob && candNormDob === incomingNormDob);

      let isAgeMatch = false;
      if (isAgeMode && !isDobMatch && incomingAgeNum !== null && Number.isFinite(incomingAgeNum)) {
        if (incomingAgeNum >= 1 && (incomingAgeUnit === 'years' || incomingAgeNum >= 1)) {
          isAgeMatch = r.age !== null && r.age !== undefined && Number(r.age) === incomingAgeNum;
        } else if (incomingAgeNum === 0 && Number(r.age) === 0 && candNormDob && incomingNormDob) {
          const diffDays = Math.abs(new Date(candNormDob) - new Date(incomingNormDob)) / (1000 * 60 * 60 * 24);
          isAgeMatch = Number.isFinite(diffDays) && diffDays <= 45;
        }
      }

      const isExactMatch = Boolean(isNameMatch && (isDobMatch || isAgeMatch));
      const isInactiveDeleted = Boolean(Number(r.is_deleted));

      const todayDateStr = getClinicTodayDate();
      const candidateApptDate = r.appointment_date ? normalizeDob(r.appointment_date) : normalizeDob(r.created_at);
      const isTodayActive = !isInactiveDeleted && ['in', 'in progress', 'scheduled'].includes(r.status) && candidateApptDate === todayDateStr;

      return {
        id: r.id,
        clinic_id: r.clinic_id,
        name: decryptedName,
        phone: decryptedPhone,
        email: decryptedEmail,
        address: decryptedAddress,
        age: r.age,
        gender: r.gender,
        consultation_fees: r.consultation_fees,
        date_of_birth: candNormDob,
        patient_code: r.patient_code,
        doctor_id: r.doctor_id,
        status: r.status,
        visit_type: r.visit_type,
        visit_purpose: r.visit_purpose || 'consultation',
        is_deleted: isInactiveDeleted,
        isInactiveDeleted,
        deleted_at: r.deleted_at || null,
        appointment_date: r.appointment_date ? normalizeDob(r.appointment_date) : null,
        queue_entered_at: r.queue_entered_at,
        created_at: r.created_at,
        opd_bill_id: r.opd_bill_id ? Number(r.opd_bill_id) : null,
        opd_bill_number: r.opd_bill_number || null,
        service_bill_id: r.service_bill_id ? Number(r.service_bill_id) : null,
        service_bill_number: r.service_bill_number || null,
        last_visit: r.last_consult_date || r.appointment_date || r.created_at,
        isNameMatch,
        isDobMatch,
        isExactMatch,
        isTodayActive
      };
    });

  // Deduplicate by patient_code so each unique patient appears only once in Recent Patients / Match list
  // Prioritize active today visits over historical/completed visits
  const uniqueCandidates = deduplicatePatientsByCode(candidates);

  const exactMatch = uniqueCandidates.find(c => c.isExactMatch) || null;
  const activeTodayEntry = uniqueCandidates.find(c => c.isExactMatch && c.isTodayActive) || null;

  return {
    candidates: uniqueCandidates,
    hasExactMatch: Boolean(exactMatch),
    exactMatch,
    isTodayActive: Boolean(activeTodayEntry),
    activeTodayEntry
  };
};

/**
 * Assign / Transfer patient to another doctor in the same clinic
 * Prevents queue collision, updates status gracefully, and logs transfer audit history.
 */
const assignPatientToDoctor = async ({
  patientId,
  clinicId,
  fromDoctorId,
  toDoctorId,
  reason = 'Doctor Busy',
  notes = '',
  priority = 'normal'
}) => {
  if (!patientId) throw new Error('Patient ID is required');
  if (!clinicId) throw new Error('Clinic ID is required');
  if (!toDoctorId) throw new Error('Target Doctor ID is required');

  const pId = Number(patientId);
  const targetDocId = Number(toDoctorId);
  const currentDocId = fromDoctorId ? Number(fromDoctorId) : null;

  // 1. Verify patient exists and belongs to this clinic
  const [patient] = await executeQuery(
    'SELECT id, name, status, doctor_id, assigned_from_doctor_id, queue_entered_at, created_at, appointment_date FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [pId, clinicId]
  );
  if (!patient) {
    throw new Error('Patient not found in this clinic');
  }

  // 2. Prevent assigning to the doctor who already has the patient
  if (Number(patient.doctor_id) === Number(targetDocId)) {
    throw new Error('Patient is already assigned to this doctor.');
  }

  // 3. Prevent transferring completed or cancelled visits
  if (patient.status === 'completed' || patient.status === 'cancelled') {
    throw new Error(`Cannot reassign a patient whose visit is already ${patient.status}.`);
  }

  // 4. Verify target doctor exists in this clinic and is active
  const [targetDoctor] = await executeQuery(
    `SELECT id, name, email, role, status FROM users WHERE id = ? AND clinic_id = ? AND role IN ('doctor', 'admin')`,
    [targetDocId, clinicId]
  );
  if (!targetDoctor) {
    throw new Error('Target doctor does not exist or does not belong to this clinic');
  }
  if (targetDoctor.status === 'inactive') {
    throw new Error('Target doctor is currently marked inactive');
  }

  // Check if this is a recall (e.g. assigning doctor taking back patient, or target doctor is the original assigning doctor)
  const isRecall = Boolean(
    (patient.assigned_from_doctor_id && Number(targetDocId) === Number(patient.assigned_from_doctor_id)) ||
    (currentDocId && Number(targetDocId) === Number(currentDocId) && Number(patient.doctor_id) !== Number(currentDocId))
  );

  // If recall, assigned_from_doctor_id resets to null; otherwise it tracks who transferred it (currentDocId or patient.doctor_id)
  const newAssignedFromDoctorId = isRecall ? null : (currentDocId || patient.doctor_id);
  const transferReasonText = reason ? String(reason).trim() : (isRecall ? 'Patient recalled by doctor' : 'Doctor Busy');

  // 5. Get fromDoctor details (if available)
  let fromDoctorName = 'Doctor';
  if (currentDocId) {
    const [fromDoc] = await executeQuery('SELECT name FROM users WHERE id = ?', [currentDocId]);
    if (fromDoc) fromDoctorName = fromDoc.name;
  } else if (patient.doctor_id) {
    const [fromDoc] = await executeQuery('SELECT name FROM users WHERE id = ?', [patient.doctor_id]);
    if (fromDoc) fromDoctorName = fromDoc.name;
  }

  // 6. Queue Management & Status Reversion:
  // If patient status was 'in progress' with fromDoctor, revert to 'in' (waiting)
  // so targetDoctor does not experience an unexpected simultaneous consultation clash!
  const newStatus = (patient.status === 'in progress') ? 'in' : patient.status;

  // For queue ordering:
  // - Priority 'urgent': sets queue_entered_at to today's start of day (00:00:01)
  //   so queue_entered_at >= CURDATE() is TRUE, and ORDER BY queue_entered_at ASC places them at the very top of waiting queue!
  // - Priority 'normal': sets queue_entered_at to NOW() so patient enters fairly at the end of today's line
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 1, 0);

  const newQueueTime = priority === 'urgent'
    ? startOfToday
    : new Date();

  // 7. Atomic Update on patient
  await executeQuery(
    `UPDATE patients 
     SET doctor_id = ?,
         assigned_from_doctor_id = ?,
         transfer_reason = ?,
         transferred_at = NOW(),
         status = ?,
         queue_entered_at = ?,
         updated_at = NOW()
     WHERE id = ? AND clinic_id = ?`,
    [
      targetDocId,
      newAssignedFromDoctorId,
      transferReasonText,
      newStatus,
      newQueueTime,
      pId,
      clinicId
    ]
  );

  // 8. Record in patient_transfers audit table
  await executeQuery(
    `INSERT INTO patient_transfers (
       patient_id, clinic_id, from_doctor_id, to_doctor_id, reason, notes, priority, transferred_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      pId,
      clinicId,
      patient.doctor_id || currentDocId || 0,
      targetDocId,
      transferReasonText,
      notes ? String(notes).trim() : null,
      priority === 'urgent' ? 'urgent' : 'normal'
    ]
  );

  // 9. Audit log entry
  try {
    const auditService = require('./audit.service');
    await auditService.logPatientAction(
      pId,
      currentDocId || 0,
      'UPDATED',
      `PATIENT_REASSIGNED: Patient reassigned from Dr. ${fromDoctorName} to Dr. ${targetDoctor.name}. Reason: ${reason || 'Doctor Busy'}`
    );
  } catch (auditErr) {
    console.debug('Audit log non-fatal error:', auditErr.message);
  }

  return {
    patientId: pId,
    previousDoctorId: currentDocId || patient.doctor_id,
    previousDoctorName: fromDoctorName,
    newDoctorId: targetDocId,
    newDoctorName: targetDoctor.name,
    isRecall,
    status: newStatus,
    reason: reason || 'Doctor Busy',
    priority,
    transferredAt: new Date()
  };
};

/**
 * Fetch patient reassignment history
 */
const getPatientTransferHistory = async (patientId, clinicId) => {
  return await executeQuery(
    `SELECT pt.*,
            u_from.name AS from_doctor_name,
            u_to.name AS to_doctor_name
     FROM patient_transfers pt
     LEFT JOIN users u_from ON pt.from_doctor_id = u_from.id
     LEFT JOIN users u_to ON pt.to_doctor_id = u_to.id
     WHERE pt.patient_id = ? AND pt.clinic_id = ?
     ORDER BY pt.transferred_at DESC`,
    [patientId, clinicId]
  );
};

/**
 * Return only patients whose latest vitals meet backend critical thresholds.
 */
const getCriticalPatients = async (options = {}) => {
  const { page = 1, limit = 50, clinic_id, doctor_id = null, todayOnly, deduplicate = true, from, to, search } = options;
  const { page: normPage, limit: normLimit, offset } = normalizePagination(page, limit);

  // Pull full matching patient set so critical filtering & pagination remain exact
  const fullSet = await getAllPatients({
    page: 1,
    limit: 5000,
    clinic_id,
    doctor_id,
    todayOnly,
    deduplicate,
    from,
    to,
    search,
  });

  const criticalAll = (fullSet.patients || []).filter((p) => p.is_critical);
  const total = criticalAll.length;
  const paged = criticalAll.slice(offset, offset + normLimit);

  return {
    patients: paged,
    pagination: {
      page: normPage,
      limit: normLimit,
      total,
      pages: Math.max(1, Math.ceil(total / normLimit)),
    },
    thresholds: CRITICAL_VITAL_THRESHOLDS,
  };
};

/**
 * Evaluate and return critical-vitals status for a single patient.
 */
const getPatientVitalsStatus = async (patientId, clinicId) => {
  const patient = await getPatientById(patientId, clinicId);
  if (!patient) return null;

  return {
    patient_id: patient.id,
    patient_code: patient.patient_code || null,
    patient_name: patient.name || null,
    vitals: patient.vitals || {},
    vitals_status: patient.vitals_status,
    vitals_label: patient.vitals_label,
    is_critical: patient.is_critical,
    critical_reasons: patient.critical_reasons || [],
    thresholds: CRITICAL_VITAL_THRESHOLDS,
  };
};

/**
 * Update a patient's triage / queue priority status ('normal', 'urgent', 'critical')
 * without resetting queue_entered_at so intra-tier ordering remains FIFO.
 */
const updatePatientVitalStatus = async (patientId, clinic_id, vitalStatus) => {
  await ensureVitalStatusColumn();
  const [existing] = await executeQuery(
    'SELECT id, vital_status FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [patientId, clinic_id]
  );
  if (!existing) return null;

  const normalizedStatus = normalizeVitalStatus(vitalStatus);
  await executeQuery(
    'UPDATE patients SET vital_status = ?, updated_at = ? WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [normalizedStatus, getClinicNowDateTime(), patientId, clinic_id]
  );
  return await getPatientById(patientId, clinic_id);
};

module.exports = {
  createPatient,
  createPatientWithServiceBill,
  getAllPatients,
  getPatientById,
  getCriticalPatients,
  getPatientVitalsStatus,
  getPatientVisits,
  updatePatient,
  deletePatient,
  restorePatient,
  updateVitals,
  updatePatientVitalStatus,
  updatePatientStatus,
  migrateAllStalePatientsToHold,
  activateTodaysScheduledPatients,
  deletePatientReport,
  findMatchingPatients,
  assignPatientToDoctor,
  getPatientTransferHistory
};

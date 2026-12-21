const { executeQuery } = require('../config/db');
const { decrypt } = require('../utils/encryption.util');
const {
  getClinicTodayDate,
  getClinicDateOffset,
  getClinicNowDateTime,
  toClinicDateParts,
} = require('../utils/clinicDate.util');

// Detect queue_entered_at column (cached)
let _hasQueueCol = null;
async function hasQueueEnteredAtColumn() {
  if (_hasQueueCol !== null) return _hasQueueCol;
  const rows = await executeQuery(
    `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'queue_entered_at'`
  );
  _hasQueueCol = rows[0].cnt > 0;
  return _hasQueueCol;
}

// Detect vital_status column (cached)
let _hasVitalStatusCol = null;
async function hasVitalStatusColumn() {
  if (_hasVitalStatusCol !== null) return _hasVitalStatusCol;
  try {
    const rows = await executeQuery(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'patients' AND COLUMN_NAME = 'vital_status'`
    );
    _hasVitalStatusCol = Number(rows?.[0]?.cnt || 0) > 0;
  } catch (err) {
    _hasVitalStatusCol = false;
  }
  return _hasVitalStatusCol;
}

const getVitalPrioritySqlExpr = (useVitalCol, alias = 'p') => (
  useVitalCol
    ? `CASE COALESCE(${alias}.vital_status, 'normal') WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END`
    : '2'
);

// Verify a patient by phone number scoped to a specific clinic (prevents cross-clinic PII leakage)
const verifyPatient = async (phone, clinicId) => {
  if (!phone) throw new Error('Phone number is required');
  const parsedClinicId = parseInt(clinicId, 10);
  if (!parsedClinicId || Number.isNaN(parsedClinicId) || parsedClinicId <= 0) {
    throw new Error('Clinic ID is required');
  }

  const useQueueCol = await hasQueueEnteredAtColumn();
  const useVitalCol = await hasVitalStatusColumn();
  const today = getClinicTodayDate();
  const tomorrow = getClinicDateOffset(1);

  const dateFilter = useQueueCol
    ? `((p.queue_entered_at >= ? AND p.queue_entered_at < ?) OR (p.queue_entered_at IS NULL AND COALESCE(p.appointment_date, DATE(p.created_at)) = ?)) AND (p.status NOT IN ('hold', 'completed', 'cancelled', 'historical', 'scheduled') OR (p.status = 'scheduled' AND p.appointment_date = ?))`
    : `((p.created_at >= ? AND p.created_at < ?) AND p.status NOT IN ('hold', 'historical', 'scheduled')) OR (p.status IN ('in', 'in progress')) OR (p.status = 'scheduled' AND p.appointment_date = ?)`;

  const dateParams = useQueueCol
    ? [parsedClinicId, today, tomorrow, today, today]
    : [parsedClinicId, today, tomorrow, today];

  const orderCol = useQueueCol
    ? `COALESCE(p.queue_entered_at, p.created_at)`
    : `p.created_at`;
  const priorityExpr = getVitalPrioritySqlExpr(useVitalCol, 'p');
  const vitalSelect = useVitalCol ? `COALESCE(p.vital_status, 'normal') AS vital_status` : `'normal' AS vital_status`;

  const rows = await executeQuery(
    `SELECT p.id, p.name, p.phone, p.status, ${vitalSelect}, p.clinic_id, p.doctor_id,
            u.name AS doctor_name,
            ROW_NUMBER() OVER (
              PARTITION BY p.doctor_id
              ORDER BY (p.status = 'in progress') DESC, ${priorityExpr} ASC, ${orderCol} ASC
            ) AS queue_position
     FROM patients p
     LEFT JOIN users u ON p.doctor_id = u.id
     WHERE p.clinic_id = ? AND p.is_deleted = 0 AND (${dateFilter})`,
    dateParams
  );

  const cleanSearchPhone = String(phone).replace(/\D/g, '').slice(-10);

  const matched = rows.find(p => {
    const decPhone = decrypt(p.phone);
    if (!decPhone) return false;
    const cleanP = String(decPhone).replace(/\D/g, '').slice(-10);
    return cleanP === cleanSearchPhone;
  });

  if (!matched) return null;

  matched.name = decrypt(matched.name);
  matched.phone = decrypt(matched.phone);
  return matched;
};

// Get today's full queue for a clinic, filtered by doctor
const getTodayQueue = async (clinicId, doctorId = null) => {
  if (!clinicId) throw new Error('Clinic ID is required');
  const useQueueCol = await hasQueueEnteredAtColumn();
  const useVitalCol = await hasVitalStatusColumn();
  const priorityExpr = getVitalPrioritySqlExpr(useVitalCol, 'p');
  const vitalSelectCol = useVitalCol ? `COALESCE(p.vital_status, 'normal') AS vital_status` : `'normal' AS vital_status`;
  const today = getClinicTodayDate();
  const tomorrow = getClinicDateOffset(1);
  
  let query;
  let queryParams;

  if (useQueueCol) {
    const docCondition = doctorId ? `AND p.doctor_id = ?` : '';
    queryParams = doctorId
      ? [clinicId, doctorId, today, tomorrow, today, clinicId, doctorId, today, today]
      : [clinicId, today, tomorrow, today, clinicId, today, today];
    query = `
      SELECT p.id, p.name, p.status, p.vital_status, p.clinic_id, p.doctor_id,
             p.assigned_from_doctor_id, p.transfer_reason, p.transferred_at,
             u.name AS doctor_name,
             u_from.name AS assigned_from_doctor_name,
             p.created_at,
             ROW_NUMBER() OVER (
               ORDER BY (p.status = 'in progress') DESC, ${priorityExpr} ASC, COALESCE(p.queue_entered_at, p.created_at) ASC
             ) AS queue_position
      FROM (
        SELECT p.id, p.name, p.status, ${vitalSelectCol}, p.clinic_id, p.doctor_id, p.created_at, p.queue_entered_at,
               p.assigned_from_doctor_id, p.transfer_reason, p.transferred_at
        FROM patients p
        WHERE p.clinic_id = ? ${docCondition}
          AND p.is_deleted = 0
          AND p.queue_entered_at >= ? AND p.queue_entered_at < ?
          AND (p.status NOT IN ('hold', 'completed', 'cancelled', 'historical', 'scheduled') OR (p.status = 'scheduled' AND p.appointment_date = ?))
        UNION ALL
        SELECT p.id, p.name, p.status, ${vitalSelectCol}, p.clinic_id, p.doctor_id, p.created_at, p.queue_entered_at,
               p.assigned_from_doctor_id, p.transfer_reason, p.transferred_at
        FROM patients p
        WHERE p.clinic_id = ? ${docCondition}
          AND p.is_deleted = 0
          AND p.queue_entered_at IS NULL
          AND COALESCE(p.appointment_date, DATE(p.created_at)) = ?
          AND (p.status NOT IN ('hold', 'completed', 'cancelled', 'historical', 'scheduled') OR (p.status = 'scheduled' AND p.appointment_date = ?))
      ) p
      LEFT JOIN users u ON p.doctor_id = u.id
      LEFT JOIN users u_from ON p.assigned_from_doctor_id = u_from.id
      ORDER BY (p.status = 'in progress') DESC, ${priorityExpr} ASC, COALESCE(p.queue_entered_at, p.created_at) ASC
    `;
  } else {
    const doctorFilter = doctorId ? `AND p.doctor_id = ?` : '';
    const oldDateFilter = `((p.created_at >= ? AND p.created_at < ?) AND (p.status = 'in' OR p.status = 'in progress'))`;
    queryParams = doctorId ? [clinicId, doctorId, today, tomorrow] : [clinicId, today, tomorrow];
    query = `
      SELECT p.id, p.name, p.status, ${vitalSelectCol}, p.clinic_id, p.doctor_id,
             u.name AS doctor_name,
             p.created_at,
             ROW_NUMBER() OVER (
               ORDER BY (p.status = 'in progress') DESC, ${priorityExpr} ASC, p.created_at ASC
             ) AS queue_position
      FROM patients p
      LEFT JOIN users u ON p.doctor_id = u.id
      WHERE p.clinic_id = ? ${doctorFilter}
        AND p.is_deleted = 0
        AND (${oldDateFilter})
      ORDER BY (p.status = 'in progress') DESC, ${priorityExpr} ASC, p.created_at ASC
    `;
  }

  const rows = await executeQuery(query, queryParams);
  return rows.map(r => ({
    ...r,
    name: decrypt(r.name)
  }));
};

// Get aggregated TV Screen queue (up to 5 patients per doctor)
const getClinicScreenQueueData = async (clinicId) => {
  if (!clinicId) throw new Error('Clinic ID is required');

  const useQueueCol = await hasQueueEnteredAtColumn();
  const useVitalCol = await hasVitalStatusColumn();
  const priorityExpr = getVitalPrioritySqlExpr(useVitalCol, 'p');
  const vitalSelectCol = useVitalCol ? `COALESCE(p.vital_status, 'normal') AS vital_status` : `'normal' AS vital_status`;

  // 1. Fetch all eligible doctors/admins
  // Admin is ALWAYS included; other doctors must be 'active'
  const doctors = await executeQuery(
    `SELECT u.id, u.name, dp.designation, u.profile_picture 
     FROM users u
     LEFT JOIN doctor_profiles dp ON u.id = dp.user_id
     WHERE u.clinic_id = ? 
       AND ( (u.role = 'doctor' AND u.status = 'active') OR u.role = 'admin' )`,
    [clinicId]
  );

  // 2. Fetch all active queue patients for the clinic
  const today = getClinicTodayDate();
  const tomorrow = getClinicDateOffset(1);
  let patientsQuery;
  let patientsParams;

  if (useQueueCol) {
    patientsParams = [clinicId, today, today, tomorrow, today];
    patientsQuery = `
      SELECT p.id, p.name, p.status, ${vitalSelectCol}, p.doctor_id,
             p.assigned_from_doctor_id, p.transfer_reason, p.transferred_at,
             u_from.name AS assigned_from_doctor_name,
             ROW_NUMBER() OVER (
               PARTITION BY p.doctor_id
               ORDER BY p.status = 'in progress' DESC, ${priorityExpr} ASC, COALESCE(p.queue_entered_at, p.created_at) ASC
             ) AS queue_position
      FROM patients p
      LEFT JOIN users u_from ON p.assigned_from_doctor_id = u_from.id
      WHERE p.clinic_id = ?
        AND p.is_deleted = 0
        AND (
          p.status NOT IN ('hold', 'completed', 'cancelled', 'historical', 'scheduled')
          OR (p.status = 'scheduled' AND p.appointment_date = ?)
        )
        AND (
          (p.queue_entered_at >= ? AND p.queue_entered_at < ?)
          OR
          (p.queue_entered_at IS NULL AND COALESCE(p.appointment_date, DATE(p.created_at)) = ?)
        )
    `;
  } else {
    patientsParams = [clinicId, today, tomorrow];
    const oldDateFilter = `((p.created_at >= ? AND p.created_at < ?) AND p.status != 'hold') OR (p.status IN ('in', 'in progress'))`;
    patientsQuery = `
      SELECT p.id, p.name, p.status, ${vitalSelectCol}, p.doctor_id,
             ROW_NUMBER() OVER (
               PARTITION BY p.doctor_id
               ORDER BY p.status = 'in progress' DESC, ${priorityExpr} ASC, p.created_at ASC
             ) AS queue_position
      FROM patients p
      WHERE p.clinic_id = ? AND p.is_deleted = 0 AND (${oldDateFilter})
    `;
  }

  const patients = await executeQuery(patientsQuery, patientsParams);

  // 3. Group patients by doctor, up to 5
  return doctors.map(doc => {
    const docPatients = patients
      .filter(p => p.doctor_id == doc.id) // Use loose equality for safety
      .sort((a, b) => a.queue_position - b.queue_position)
      .slice(0, 5);

    return {
      doctor_id: doc.id,
      doctor_name: doc.name,
      designation: doc.designation,
      profile_picture: doc.profile_picture,
      patients: docPatients.map(p => ({
        id: p.id,
        name: decrypt(p.name),
        status: p.status,
        vital_status: p.vital_status || 'normal'
      }))
    };
  });
};

// Update patient status
const updatePatientStatus = async (patientId, clinicId, status) => {
  const VALID_STATUSES = ['in', 'in progress', 'hold', 'completed', 'cancelled', 'historical', 'scheduled'];
  if (!VALID_STATUSES.includes(status)) {
    throw new Error(`Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  const check = await executeQuery(
    'SELECT id, status, created_at FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [patientId, clinicId]
  );
  if (check.length === 0) throw new Error('Patient not found or not in your clinic');

  const previousStatus = check[0].status;
  const createdAt = check[0].created_at;

  const useQueueCol = await hasQueueEnteredAtColumn();
  
  let isRequeueing = false;
  if (status === 'in') {
      const isHoldToIn = previousStatus === 'hold' || previousStatus === 'scheduled';
      const createdDate = createdAt ? toClinicDateParts(createdAt)?.dateStr : null;
      const isPreviousDay = Boolean(createdDate && createdDate !== getClinicTodayDate());
      // If they are from a previous day and NOT currently 'in progress' (which means we're just going 'back')
      const isOldPatientEnteringQueue = isPreviousDay && previousStatus !== 'in progress';
      isRequeueing = isHoldToIn || isOldPatientEnteringQueue;
  }

  const nowIst = getClinicNowDateTime();
  const queueUpdate = (isRequeueing && useQueueCol) ? ', queue_entered_at = ?' : '';
  const updateParams = (isRequeueing && useQueueCol)
    ? [status, nowIst, nowIst, patientId]
    : [status, nowIst, patientId];

  await executeQuery(
    `UPDATE patients SET status = ?, updated_at = ?${queueUpdate} WHERE id = ? AND is_deleted = 0`,
    updateParams
  );

  return { 
    id: patientId, 
    status,
    changed: status !== previousStatus,
    previousStatus
  };
};

module.exports = { verifyPatient, getTodayQueue, getClinicScreenQueueData, updatePatientStatus };

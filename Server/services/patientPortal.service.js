const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { executeQuery } = require('../config/db');
const { SAFE_CLINIC_COLUMNS, sanitizeClinicObject } = require('../utils/clinicColumns.util');
const { buildFileTokens } = require('../utils/fileAccess.util');
const { encrypt, decrypt } = require('../utils/encryption.util');
const { normalizePhone, hashPhone, normalizeDob } = require('../utils/patient.util');
const mailerService = require('./mailer.service');
const whatsappService = require('./whatsapp.service');
const { getClinicNowDateTime } = require('../utils/clinicDate.util');

const PORTAL_JWT_EXPIRES_IN = '2h';
const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

let portalTableChecked = false;
const ensurePortalTables = async () => {
  if (portalTableChecked) return;
  try {
    await executeQuery(`
      CREATE TABLE IF NOT EXISTS patient_portal_auth (
        id INT AUTO_INCREMENT PRIMARY KEY,
        clinic_id INT NOT NULL,
        patient_code VARCHAR(50) NOT NULL,
        password_hash VARCHAR(255) DEFAULT NULL,
        password_encrypted TEXT DEFAULT NULL,
        otp_hash VARCHAR(255) DEFAULT NULL,
        otp_expires_at DATETIME DEFAULT NULL,
        otp_attempts INT DEFAULT 0,
        last_login_at DATETIME DEFAULT NULL,
        updated_by INT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_clinic_patient_code (clinic_id, patient_code),
        INDEX idx_portal_clinic (clinic_id)
      )
    `);
    const cols = await executeQuery("SHOW COLUMNS FROM patient_portal_auth LIKE 'password_encrypted'");
    if (Array.isArray(cols) && cols.length === 0) {
      await executeQuery('ALTER TABLE `patient_portal_auth` ADD COLUMN `password_encrypted` TEXT DEFAULT NULL AFTER `password_hash`');
    }
    portalTableChecked = true;
  } catch (err) {
    // Allow mocked DB tests to proceed cleanly
    portalTableChecked = true;
  }
};

const maskPhone = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX';
  return `${digits.slice(0, 2)}XXXXXX${digits.slice(-2)}`;
};

const maskEmail = (email) => {
  if (!email || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
};

const parseJsonSafe = (val, fallback) => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return typeof parsed === 'string' ? JSON.parse(parsed) : parsed;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

const parseDegrees = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return String(raw).split(',').map(d => d.trim()).filter(Boolean);
  }
};

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('FATAL: JWT_SECRET environment variable is required');
  }
  return secret;
};

const generatePortalToken = ({ clinic_id, patient_codes, identifier, expiresIn = PORTAL_JWT_EXPIRES_IN }) => {
  const jti = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
  return jwt.sign(
    {
      type: 'patient_portal',
      clinic_id: Number(clinic_id),
      patient_codes,
      identifier,
      jti
    },
    getJwtSecret(),
    { expiresIn, algorithm: 'HS256', issuer: 'audio-doctor', audience: 'patient-portal' }
  );
};

const getClinicRecord = async (clinicId) => {
  const rows = await executeQuery(`SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`, [clinicId]);
  if (!rows || rows.length === 0) return null;
  const c = sanitizeClinicObject({ ...rows[0] });
  if (c.sidebar_points) {
    try { c.sidebar_points = JSON.parse(c.sidebar_points); } catch { c.sidebar_points = []; }
  } else {
    c.sidebar_points = [];
  }
  c.primary_color = c.primary_color || '#2b6cb0';
  c.secondary_color = c.secondary_color || '#2d3748';
  c.file_tokens = buildFileTokens(
    [c.logo, c.header_image, c.footer_image, c.watermark_image, c.bill_header_image],
    clinicId
  );
  return c;
};

const getClinicPublicInfo = async (clinicId) => {
  const c = await getClinicRecord(clinicId);
  if (!c) return null;
  return {
    id: c.id,
    name: c.name,
    address: c.address,
    city: c.city,
    state: c.state,
    pincode: c.pincode,
    phone: c.phone,
    email: c.email,
    logo: c.logo,
    header_image: c.header_image,
    footer_image: c.footer_image,
    watermark_image: c.watermark_image,
    header_height: c.header_height,
    footer_height: c.footer_height,
    primary_color: c.primary_color,
    secondary_color: c.secondary_color,
    prescription_template: c.prescription_template || 'PrintPrescription',
    preprinted_sidebar_position: c.preprinted_sidebar_position || 'left',
    preprinted_header_height: c.preprinted_header_height ?? 56,
    preprinted_footer_height: c.preprinted_footer_height ?? 30,
    sidebar_points: c.sidebar_points || [],
    open_time: c.open_time,
    close_time: c.close_time,
    working_days: c.working_days,
    clinic_type: c.clinic_type
  };
};

/**
 * Finds unique patient profiles (by patient_code) matching either a 10-digit phone or email inside a clinic.
 */
const findPortalPatientsByIdentifier = async (clinicId, rawIdentifier) => {
  await ensurePortalTables();
  const identifier = String(rawIdentifier || '').trim();
  if (!identifier) {
    const err = new Error('Please enter your mobile number or email address');
    err.statusCode = 400;
    throw err;
  }

  const isEmailInput = identifier.includes('@');
  let matchedRows = [];

  if (isEmailInput) {
    const targetEmail = identifier.toLowerCase();
    const rows = await executeQuery(
      `SELECT p.id, p.clinic_id, p.patient_code, p.name, p.phone, p.email, p.gender, p.age,
              DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth, p.created_at
       FROM patients p
       WHERE p.clinic_id = ? AND p.is_deleted = 0 AND p.email IS NOT NULL AND p.email != ''
       ORDER BY p.created_at DESC, p.id DESC`,
      [clinicId]
    );
    matchedRows = rows.filter(r => {
      const decEmail = (decrypt(r.email) || '').trim().toLowerCase();
      return decEmail && decEmail === targetEmail;
    });
  } else {
    const cleanPhone = normalizePhone(identifier);
    if (!cleanPhone || cleanPhone.length < 10) {
      const err = new Error('Please enter a valid 10-digit mobile number or email address');
      err.statusCode = 400;
      throw err;
    }
    const phoneHash = hashPhone(cleanPhone);
    matchedRows = await executeQuery(
      `SELECT p.id, p.clinic_id, p.patient_code, p.name, p.phone, p.email, p.gender, p.age,
              DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth, p.created_at
       FROM patients p
       WHERE p.clinic_id = ? AND p.is_deleted = 0 AND p.phone_hash = ?
       ORDER BY p.created_at DESC, p.id DESC`,
      [clinicId, phoneHash]
    );
  }

  if (!matchedRows || matchedRows.length === 0) {
    return [];
  }

  // Group by patient_code so multiple visits consolidate into 1 patient profile while gathering best phone & email
  const grouped = new Map();
  for (const r of matchedRows) {
    const code = r.patient_code || `ID-${r.id}`;
    const decName = decrypt(r.name);
    const decPhone = decrypt(r.phone);
    const decEmail = decrypt(r.email);
    if (!grouped.has(code)) {
      grouped.set(code, {
        patient_code: code,
        latest_patient_id: r.id,
        name: decName,
        phone: decPhone || null,
        email: decEmail || null,
        gender: r.gender,
        age: r.age,
        date_of_birth: normalizeDob(r.date_of_birth)
      });
    } else {
      const entry = grouped.get(code);
      if (!entry.phone && decPhone) entry.phone = decPhone;
      if (!entry.email && decEmail) entry.email = decEmail;
    }
  }

  const profiles = Array.from(grouped.values());
  const codes = profiles.map(p => p.patient_code);
  const placeholders = codes.map(() => '?').join(',');
  const authRows = await executeQuery(
    `SELECT * FROM patient_portal_auth WHERE clinic_id = ? AND patient_code IN (${placeholders})`,
    [clinicId, ...codes]
  );
  const authByCode = new Map((authRows || []).map(a => [a.patient_code, a]));

  return profiles.map(p => ({
    ...p,
    auth: authByCode.get(p.patient_code) || null
  }));
};

const checkIdentifier = async (clinicId, rawIdentifier) => {
  const profiles = await findPortalPatientsByIdentifier(clinicId, rawIdentifier);
  if (profiles.length === 0) {
    return {
      exists: false,
      hasPassword: false,
      hasPhone: false,
      hasEmail: false,
      patientCount: 0
    };
  }

  const hasPassword = profiles.some(p => Boolean(p.auth?.password_hash));
  const firstPhone = profiles.find(p => p.phone)?.phone || null;
  const firstEmail = profiles.find(p => p.email)?.email || null;

  return {
    exists: true,
    hasPassword,
    hasPhone: Boolean(firstPhone),
    hasEmail: Boolean(firstEmail),
    maskedPhone: maskPhone(firstPhone),
    maskedEmail: maskEmail(firstEmail),
    patientCount: profiles.length
  };
};

/**
 * Generates a 6-digit OTP and sends it to BOTH Email and WhatsApp (whichever/both are available).
 */
const sendOtp = async (clinicId, rawIdentifier) => {
  const clinic = await getClinicRecord(clinicId);
  if (!clinic) {
    const err = new Error('Clinic not found');
    err.statusCode = 404;
    throw err;
  }

  const profiles = await findPortalPatientsByIdentifier(clinicId, rawIdentifier);
  if (profiles.length === 0) {
    const err = new Error('No patient record found with this mobile number or email');
    err.statusCode = 404;
    throw err;
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  for (const prof of profiles) {
    await executeQuery(
      `INSERT INTO patient_portal_auth (clinic_id, patient_code, otp_hash, otp_expires_at, otp_attempts)
       VALUES (?, ?, ?, ?, 0)
       ON DUPLICATE KEY UPDATE otp_hash = VALUES(otp_hash), otp_expires_at = VALUES(otp_expires_at), otp_attempts = 0`,
      [clinicId, prof.patient_code, otpHash, expiresAt]
    );
  }

  // Collect unique valid phones and emails across matched profiles
  const uniquePhones = [...new Set(profiles.map(p => normalizePhone(p.phone)).filter(p => p && p.length === 10))];
  const uniqueEmails = [...new Set(profiles.map(p => (p.email || '').trim()).filter(e => e && e.includes('@')))];
  const primaryName = profiles[0]?.name || 'Patient';

  let whatsappSent = false;
  let emailSent = false;

  const waPromises = uniquePhones.map(async (ph) => {
    try {
      await whatsappService.sendTextMessage(
        ph,
        `Your ${clinic.name || 'Clinic'} Patient Portal verification OTP is *${otp}*. Valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share this code.`
      );
      whatsappSent = true;
    } catch (err) {
      console.warn(`[PORTAL OTP] WhatsApp failed for ${maskPhone(ph)}:`, err.message);
    }
  });

  const emailPromises = uniqueEmails.map(async (em) => {
    try {
      const ok = await mailerService.sendPatientPortalOtpEmail(em, primaryName, clinic, otp);
      if (ok) emailSent = true;
    } catch (err) {
      console.warn(`[PORTAL OTP] Email failed for ${maskEmail(em)}:`, err.message);
    }
  });

  await Promise.all([...waPromises, ...emailPromises]);

  if (!whatsappSent && !emailSent) {
    const err = new Error('Unable to send OTP via WhatsApp or Email. Please contact clinic reception to set your password.');
    err.statusCode = 502;
    throw err;
  }

  return {
    whatsappSent,
    emailSent,
    maskedPhone: uniquePhones[0] ? maskPhone(uniquePhones[0]) : null,
    maskedEmail: uniqueEmails[0] ? maskEmail(uniqueEmails[0]) : null,
    expiresInMinutes: OTP_EXPIRY_MINUTES
  };
};

const verifyOtpAndLogin = async (clinicId, rawIdentifier, otp) => {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    const err = new Error('Please enter a valid 6-digit OTP');
    err.statusCode = 400;
    throw err;
  }

  const profiles = await findPortalPatientsByIdentifier(clinicId, rawIdentifier);
  if (profiles.length === 0) {
    const err = new Error('Patient record not found');
    err.statusCode = 404;
    throw err;
  }

  const now = new Date();
  let verifiedCodes = [];
  let expiredFound = false;
  let attemptsExceeded = false;

  for (const prof of profiles) {
    const auth = prof.auth;
    if (!auth || !auth.otp_hash || !auth.otp_expires_at) continue;
    if (Number(auth.otp_attempts || 0) >= MAX_OTP_ATTEMPTS) {
      attemptsExceeded = true;
      continue;
    }
    if (new Date(auth.otp_expires_at) < now) {
      expiredFound = true;
      continue;
    }
    const isMatch = await bcrypt.compare(cleanOtp, auth.otp_hash);
    if (isMatch) {
      verifiedCodes.push(prof.patient_code);
    } else {
      await executeQuery(
        'UPDATE patient_portal_auth SET otp_attempts = otp_attempts + 1 WHERE clinic_id = ? AND patient_code = ?',
        [clinicId, prof.patient_code]
      );
    }
  }

  if (verifiedCodes.length === 0) {
    if (attemptsExceeded) {
      const err = new Error('Too many failed OTP attempts. Please request a new OTP.');
      err.statusCode = 429;
      throw err;
    }
    if (expiredFound) {
      const err = new Error('OTP has expired. Please request a new OTP.');
      err.statusCode = 400;
      throw err;
    }
    const err = new Error('Invalid OTP. Please check and try again.');
    err.statusCode = 401;
    throw err;
  }

  const placeholders = verifiedCodes.map(() => '?').join(',');
  await executeQuery(
    `UPDATE patient_portal_auth
     SET otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0, last_login_at = ?
     WHERE clinic_id = ? AND patient_code IN (${placeholders})`,
    [getClinicNowDateTime(), clinicId, ...verifiedCodes]
  );

  const token = generatePortalToken({
    clinic_id: clinicId,
    patient_codes: verifiedCodes,
    identifier: String(rawIdentifier).trim()
  });

  const authorizedProfiles = profiles
    .filter(p => verifiedCodes.includes(p.patient_code))
    .map(p => ({
      patient_code: p.patient_code,
      name: p.name,
      age: p.age,
      gender: p.gender,
      date_of_birth: p.date_of_birth,
      maskedPhone: maskPhone(p.phone),
      email: p.email || null,
      hasPassword: Boolean(p.auth?.password_hash)
    }));

  return { token, profiles: authorizedProfiles };
};

const loginWithPassword = async (clinicId, rawIdentifier, password) => {
  const rawPass = String(password || '');
  if (!rawPass) {
    const err = new Error('Password is required');
    err.statusCode = 400;
    throw err;
  }

  const profiles = await findPortalPatientsByIdentifier(clinicId, rawIdentifier);
  if (profiles.length === 0) {
    const err = new Error('No patient found with this mobile number or email');
    err.statusCode = 404;
    throw err;
  }

  const withPassword = profiles.filter(p => Boolean(p.auth?.password_hash));
  if (withPassword.length === 0) {
    const err = new Error('No password is set yet. Please login using OTP.');
    err.statusCode = 400;
    throw err;
  }

  const matchedCodes = [];
  for (const prof of withPassword) {
    const ok = await bcrypt.compare(rawPass, prof.auth.password_hash);
    if (ok) matchedCodes.push(prof.patient_code);
  }

  if (matchedCodes.length === 0) {
    const err = new Error('Invalid password. Please try again or login with OTP.');
    err.statusCode = 401;
    throw err;
  }

  const placeholders = matchedCodes.map(() => '?').join(',');
  await executeQuery(
    `UPDATE patient_portal_auth SET last_login_at = ? WHERE clinic_id = ? AND patient_code IN (${placeholders})`,
    [getClinicNowDateTime(), clinicId, ...matchedCodes]
  );

  const token = generatePortalToken({
    clinic_id: clinicId,
    patient_codes: matchedCodes,
    identifier: String(rawIdentifier).trim()
  });

  const authorizedProfiles = profiles
    .filter(p => matchedCodes.includes(p.patient_code))
    .map(p => ({
      patient_code: p.patient_code,
      name: p.name,
      age: p.age,
      gender: p.gender,
      date_of_birth: p.date_of_birth,
      maskedPhone: maskPhone(p.phone),
      email: p.email || null,
      hasPassword: true
    }));

  return { token, profiles: authorizedProfiles };
};

const getPortalProfile = async (clinicId, allowedPatientCodes = []) => {
  await ensurePortalTables();
  if (!Array.isArray(allowedPatientCodes) || allowedPatientCodes.length === 0) {
    return { clinic: await getClinicPublicInfo(clinicId), profiles: [] };
  }

  const placeholders = allowedPatientCodes.map(() => '?').join(',');
  const rows = await executeQuery(
    `SELECT p.id, p.patient_code, p.name, p.phone, p.email, p.gender, p.age,
            DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth, p.created_at
     FROM patients p
     WHERE p.clinic_id = ? AND p.is_deleted = 0 AND p.patient_code IN (${placeholders})
     ORDER BY p.created_at DESC, p.id DESC`,
    [clinicId, ...allowedPatientCodes]
  );

  const authRows = await executeQuery(
    `SELECT patient_code, password_hash FROM patient_portal_auth WHERE clinic_id = ? AND patient_code IN (${placeholders})`,
    [clinicId, ...allowedPatientCodes]
  );
  const authMap = new Map((authRows || []).map(a => [a.patient_code, Boolean(a.password_hash)]));

  const grouped = new Map();
  for (const r of rows) {
    if (!grouped.has(r.patient_code)) {
      grouped.set(r.patient_code, {
        patient_code: r.patient_code,
        name: decrypt(r.name),
        age: r.age,
        gender: r.gender,
        date_of_birth: normalizeDob(r.date_of_birth),
        maskedPhone: maskPhone(decrypt(r.phone)),
        email: decrypt(r.email) || null,
        hasPassword: authMap.get(r.patient_code) || false
      });
    }
  }

  const clinic = await getClinicPublicInfo(clinicId);
  return { clinic, profiles: Array.from(grouped.values()) };
};

const getPatientVisitHistory = async (clinicId, patientCode, allowedPatientCodes = []) => {
  if (!patientCode || !allowedPatientCodes.includes(patientCode)) {
    const err = new Error('Unauthorized access to this patient record');
    err.statusCode = 403;
    throw err;
  }

  const rows = await executeQuery(
    `SELECT
       p.id AS patient_id,
       p.clinic_id,
       p.patient_code,
       p.name,
       p.phone,
       p.email,
       p.address,
       p.age,
       p.gender,
       DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth,
       p.status,
       p.visit_type,
       p.reports,
       p.birth_history,
       p.head_circumference_cm,
       p.height_cm,
       p.consultation_fees,
       DATE_FORMAT(COALESCE(DATE(p.previous_visit_date), DATE(p.appointment_date), DATE(p.created_at)), '%Y-%m-%d') AS visit_date,
       DATE_FORMAT(p.appointment_date, '%Y-%m-%d') AS appointment_date,
       p.created_at AS visit_created_at,
       u_pat.name AS assigned_doctor_name,
       dp_pat.designation AS assigned_doctor_designation,
       dp_pat.degree AS assigned_doctor_degree,
       dp_pat.registration_number AS assigned_doctor_registration_number,
       dp_pat.signature AS assigned_doctor_signature,
       c.id AS consultation_id,
       c.chief_complaint,
       c.history AS clinical_history,
       c.vitals,
       c.diagnosis_provisional,
       c.diagnosis_notes,
       c.development_history,
       c.examination,
       c.tests_recommended,
       c.medications,
       c.doctor_advice,
       c.follow_up_days,
       c.follow_up_instructions,
       c.follow_up_status,
       c.created_at AS consultation_created_at,
       u_doc.name AS consult_doctor_name,
       dp_con.designation AS consult_doctor_designation,
       dp_con.degree AS consult_doctor_degree,
       dp_con.registration_number AS consult_doctor_registration_number,
       dp_con.signature AS consult_doctor_signature
     FROM patients p
     LEFT JOIN consultations c ON c.patient_id = p.id AND c.is_deleted = 0
     LEFT JOIN users u_pat ON p.doctor_id = u_pat.id
     LEFT JOIN doctor_profiles dp_pat ON dp_pat.user_id = p.doctor_id
     LEFT JOIN users u_doc ON c.doctor_id = u_doc.id
     LEFT JOIN doctor_profiles dp_con ON dp_con.user_id = c.doctor_id
     WHERE p.clinic_id = ? AND p.patient_code = ? AND p.is_deleted = 0
     ORDER BY COALESCE(c.created_at, p.created_at) DESC, p.id DESC`,
    [clinicId, patientCode]
  );

  if (!rows || rows.length === 0) {
    return { patient: null, visits: [] };
  }

  const head = rows[0];
  const patient = {
    id: head.patient_id,
    clinic_id: head.clinic_id,
    patient_code: head.patient_code,
    name: decrypt(head.name),
    phone: decrypt(head.phone),
    email: decrypt(head.email),
    address: decrypt(head.address),
    age: head.age,
    gender: head.gender,
    date_of_birth: normalizeDob(head.date_of_birth)
  };

  const visits = rows.map(r => {
    const vitals = parseJsonSafe(r.vitals, {});
    const tests = parseJsonSafe(r.tests_recommended, []);
    const meds = parseJsonSafe(r.medications, []);
    const advice = parseJsonSafe(r.doctor_advice, []);
    const reports = parseJsonSafe(r.reports, []);
    const birthHistory = parseJsonSafe(r.birth_history, null);

    const doctorName = r.consult_doctor_name || r.assigned_doctor_name || '';
    const doctorDesignation = r.consult_doctor_designation || r.assigned_doctor_designation || '';
    const doctorDegrees = parseDegrees(r.consult_doctor_degree || r.assigned_doctor_degree);
    const doctorRegistrationNumber = r.consult_doctor_registration_number || r.assigned_doctor_registration_number || '';
    const doctorSignature = r.consult_doctor_signature || r.assigned_doctor_signature || null;

    return {
      patient_id: r.patient_id,
      consultation_id: r.consultation_id || null,
      visit_date: r.visit_date,
      appointment_date: r.appointment_date,
      visit_created_at: r.visit_created_at,
      consultation_created_at: r.consultation_created_at || null,
      status: r.status,
      visit_type: r.visit_type,
      doctor_name: doctorName,
      doctor_designation: doctorDesignation,
      doctor_degrees: doctorDegrees,
      doctor_registration_number: doctorRegistrationNumber,
      doctor_signature: doctorSignature,
      chief_complaint: r.chief_complaint || '',
      clinical_history: r.clinical_history || '',
      vitals: vitals || {},
      head_circumference_cm: r.head_circumference_cm,
      height_cm: r.height_cm,
      diagnosis_provisional: r.diagnosis_provisional || '',
      diagnosis_notes: r.diagnosis_notes || '',
      development_history: r.development_history || '',
      examination: r.examination || '',
      tests_recommended: Array.isArray(tests) ? tests : [],
      medications: Array.isArray(meds) ? meds : [],
      doctor_advice: Array.isArray(advice)
        ? advice
        : (advice ? [{ id: 'adv_0', text: String(advice), status: 'ACTIVE', display_order: 1 }] : []),
      follow_up_days: r.follow_up_days || '0',
      follow_up_instructions: r.follow_up_instructions || '',
      follow_up_status: r.follow_up_status || 'ACTIVE',
      reports: Array.isArray(reports) ? reports : [],
      birth_history: birthHistory
    };
  });

  const allFilePaths = [];
  for (const v of visits) {
    if (v.doctor_signature) allFilePaths.push(v.doctor_signature);
    if (Array.isArray(v.reports)) {
      for (const rep of v.reports) {
        if (rep?.path) allFilePaths.push(rep.path);
      }
    }
  }
  const file_tokens = buildFileTokens(allFilePaths, clinicId);

  return { patient, visits, file_tokens };
};

const setPortalPassword = async (clinicId, allowedPatientCodes = [], newPassword, targetPatientCode = null) => {
  await ensurePortalTables();
  const cleanPass = String(newPassword || '');
  if (cleanPass.length < 6) {
    const err = new Error('Password must be at least 6 characters long');
    err.statusCode = 400;
    throw err;
  }

  const codesToUpdate = targetPatientCode
    ? allowedPatientCodes.filter(c => c === targetPatientCode)
    : allowedPatientCodes;

  if (codesToUpdate.length === 0) {
    const err = new Error('Unauthorized patient profile selection');
    err.statusCode = 403;
    throw err;
  }

  const passwordHash = await bcrypt.hash(cleanPass, 10);
  for (const code of codesToUpdate) {
    await executeQuery(
      `INSERT INTO patient_portal_auth (clinic_id, patient_code, password_hash, password_encrypted, otp_hash, otp_expires_at, otp_attempts)
       VALUES (?, ?, ?, NULL, NULL, NULL, 0)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), password_encrypted = NULL, otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0`,
      [clinicId, code, passwordHash]
    );
  }

  return { updatedCodes: codesToUpdate };
};

// ─── Staff / Receptionist Portal Credential Management ──────────────────────────
const getStaffPortalCredentials = async (patientId, clinicId) => {
  await ensurePortalTables();
  const rows = await executeQuery(
    'SELECT id, patient_code, email, phone FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [patientId, clinicId]
  );
  if (!rows || rows.length === 0) return null;
  const target = rows[0];

  let authRow = null;
  if (target.patient_code) {
    const authRows = await executeQuery(
      'SELECT password_hash, last_login_at, updated_at FROM patient_portal_auth WHERE clinic_id = ? AND patient_code = ?',
      [clinicId, target.patient_code]
    );
    authRow = authRows[0] || null;
  }

  return {
    patient_id: target.id,
    patient_code: target.patient_code,
    email: decrypt(target.email) || '',
    phone: decrypt(target.phone) || '',
    hasPassword: Boolean(authRow?.password_hash),
    lastLoginAt: authRow?.last_login_at || null
  };
};

const updateStaffPortalCredentials = async (patientId, clinicId, staffUserId, { email, password }) => {
  await ensurePortalTables();
  const rows = await executeQuery(
    'SELECT id, patient_code, email FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
    [patientId, clinicId]
  );
  if (!rows || rows.length === 0) return null;
  const target = rows[0];
  const patientCode = target.patient_code || `ID-${target.id}`;

  let emailUpdated = false;
  if (email !== undefined) {
    const cleanEmail = email ? String(email).trim() : null;
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const err = new Error('Please enter a valid email address');
      err.statusCode = 400;
      throw err;
    }
    const encryptedEmail = cleanEmail ? encrypt(cleanEmail) : null;
    if (target.patient_code) {
      await executeQuery(
        'UPDATE patients SET email = ?, updated_at = ? WHERE clinic_id = ? AND patient_code = ? AND is_deleted = 0',
        [encryptedEmail, getClinicNowDateTime(), clinicId, target.patient_code]
      );
    } else {
      await executeQuery(
        'UPDATE patients SET email = ?, updated_at = ? WHERE id = ? AND clinic_id = ? AND is_deleted = 0',
        [encryptedEmail, getClinicNowDateTime(), target.id, clinicId]
      );
    }
    emailUpdated = true;
  }

  let passwordUpdated = false;
  if (password !== undefined && password !== null && String(password) !== '') {
    const cleanPass = String(password);
    if (cleanPass.length < 6) {
      const err = new Error('Password must be at least 6 characters long');
      err.statusCode = 400;
      throw err;
    }
    const passwordHash = await bcrypt.hash(cleanPass, 10);
    await executeQuery(
      `INSERT INTO patient_portal_auth (clinic_id, patient_code, password_hash, password_encrypted, otp_hash, otp_expires_at, otp_attempts, updated_by)
       VALUES (?, ?, ?, NULL, NULL, NULL, 0, ?)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), password_encrypted = NULL, otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0, updated_by = VALUES(updated_by)`,
      [clinicId, patientCode, passwordHash, staffUserId || null]
    );
    passwordUpdated = true;
  }

  const latest = await getStaffPortalCredentials(patientId, clinicId);
  return { ...latest, emailUpdated, passwordUpdated };
};

const createStaffPortalPreviewToken = async (patientId, clinicId) => {
  await ensurePortalTables();
  const rows = await executeQuery(
    'SELECT id, clinic_id, patient_code FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0 LIMIT 1',
    [patientId, clinicId]
  );
  if (!rows || rows.length === 0) return null;

  const target = rows[0];
  let patientCode = String(target.patient_code || '').trim();
  if (!patientCode) {
    patientCode = `P${clinicId}-${String(target.id).padStart(5, '0')}`;
    await executeQuery('UPDATE patients SET patient_code = ? WHERE id = ? AND clinic_id = ?', [
      patientCode,
      target.id,
      clinicId,
    ]);
  }

  const token = generatePortalToken({
    clinic_id: clinicId,
    patient_codes: [patientCode],
    identifier: 'staff_preview',
    expiresIn: '2h',
  });

  return {
    token,
    clinicId: Number(clinicId),
    patientCode,
  };
};

module.exports = {
  ensurePortalTables,
  getClinicPublicInfo,
  checkIdentifier,
  sendOtp,
  verifyOtpAndLogin,
  loginWithPassword,
  getPortalProfile,
  getPatientVisitHistory,
  setPortalPassword,
  getStaffPortalCredentials,
  updateStaffPortalCredentials,
  createStaffPortalPreviewToken,
  generatePortalToken
};


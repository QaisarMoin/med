const { executeQuery } = require('../config/db');
const { getClinicNowDateTime } = require('../utils/clinicDate.util');
const { SAFE_CLINIC_COLUMNS, sanitizeClinicObject } = require('../utils/clinicColumns.util');
const { buildFileTokens } = require('../utils/fileAccess.util');

// Get full profile: users JOIN doctor_profiles + fresh clinic_info
const getProfile = async (userId) => {
  const rows = await executeQuery(
    `SELECT
       u.id, u.name, u.email, u.role, u.organization_name, u.profile_picture, u.created_at, u.clinic_id,
       c.name AS clinic_name,
       dp.designation,
       dp.degree,
       dp.registration_number,
       dp.signature
     FROM users u
     LEFT JOIN clinics c ON c.id = u.clinic_id
     LEFT JOIN doctor_profiles dp ON dp.user_id = u.id
     WHERE u.id = ?`,
    [userId]
  );
  if (!rows.length) return null;
  const row = rows[0];

  // Parse degrees JSON array (stored as '[\"MBBS\",\"MD\"]')
  let degrees = [];
  try {
    degrees = row.degree ? JSON.parse(row.degree) : [];
  } catch {
    // If it's a plain comma-separated legacy value, split it
    degrees = row.degree ? row.degree.split(',').map(d => d.trim()).filter(Boolean) : [];
  }

  // Fresh clinic_info attach (ensures instant template & colors sync without relogin)
  let clinic_info = null;
  if (row.clinic_id) {
    const clinicRows = await executeQuery(`SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`, [row.clinic_id]);
    if (clinicRows.length) {
      const c = sanitizeClinicObject(clinicRows[0]);
      if (c.sidebar_points) {
        try { c.sidebar_points = JSON.parse(c.sidebar_points); } catch { c.sidebar_points = []; }
      } else {
        c.sidebar_points = [];
      }
      c.primary_color = c.primary_color || '#2b6cb0';
      c.secondary_color = c.secondary_color || '#2d3748';
      c.preprinted_sidebar_position = c.preprinted_sidebar_position || 'left';
      c.preprinted_header_height = c.preprinted_header_height !== null && c.preprinted_header_height !== undefined ? Number(c.preprinted_header_height) : 56;
      c.preprinted_footer_height = c.preprinted_footer_height !== null && c.preprinted_footer_height !== undefined ? Number(c.preprinted_footer_height) : 30;
      c.show_self_reg_qr_on_rx = Boolean(c.show_self_reg_qr_on_rx);
      c.show_history_portal_qr_on_rx = Boolean(c.show_history_portal_qr_on_rx);
      clinic_info = c;
    }
  }

  const file_tokens = row.clinic_id
    ? buildFileTokens([
        row.profile_picture,
        row.signature,
        clinic_info?.logo,
        clinic_info?.header_image,
        clinic_info?.footer_image,
        clinic_info?.watermark_image,
        clinic_info?.bill_header_image,
      ], row.clinic_id)
    : {};

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    // For clinic admins, organization_name is their own clinic name
    // For doctors/receptionists, clinic_name comes from the joined clinic owner row
    organization_name: row.clinic_name || row.organization_name || null,
    profile_picture: row.profile_picture || null,
    created_at: row.created_at,
    designation: row.designation || '',
    degrees,
    registration_number: row.registration_number || '',
    signature: row.signature || null,
    clinic_id: row.clinic_id,
    clinic_info,
    file_tokens
  };
};

// Upsert doctor_profiles row
const upsertProfile = async (userId, { designation, degrees, registrationNumber, signaturePath }) => {
  const degreeJson = JSON.stringify(Array.isArray(degrees) ? degrees : []);
  const regNum = typeof registrationNumber === 'string' && registrationNumber.trim()
    ? registrationNumber.trim()
    : null;

  const nowIst = getClinicNowDateTime();
  if (signaturePath !== undefined) {
    // Signature was uploaded — update everything including signature
    await executeQuery(
      `INSERT INTO doctor_profiles (user_id, designation, degree, registration_number, signature, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         designation = VALUES(designation),
         degree = VALUES(degree),
         registration_number = VALUES(registration_number),
         signature = VALUES(signature),
         updated_at = VALUES(updated_at)`,
      [userId, designation || '', degreeJson, regNum, signaturePath, nowIst]
    );
  } else {
    // No new signature — preserve existing signature
    await executeQuery(
      `INSERT INTO doctor_profiles (user_id, designation, degree, registration_number, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         designation = VALUES(designation),
         degree = VALUES(degree),
         registration_number = VALUES(registration_number),
         updated_at = VALUES(updated_at)`,
      [userId, designation || '', degreeJson, regNum, nowIst]
    );
  }
};

// Update profile_picture in users table (pass null to remove)
const updateProfilePicture = async (userId, profilePicturePath) => {
  await executeQuery(
    'UPDATE users SET profile_picture = ?, updated_at = ? WHERE id = ?',
    [profilePicturePath, getClinicNowDateTime(), userId]
  );
};

// Update name in users table
const updateUserName = async (userId, name) => {
  await executeQuery(
    'UPDATE users SET name = ?, updated_at = ? WHERE id = ?',
    [name.trim(), getClinicNowDateTime(), userId]
  );
};

module.exports = { getProfile, upsertProfile, updateUserName, updateProfilePicture };

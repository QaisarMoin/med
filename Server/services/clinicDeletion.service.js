'use strict';

const fs = require('fs');
const path = require('path');
const { pool, executeQuery } = require('../config/db');
const { comparePassword } = require('../utils/password.util');
const { getClinicNowDateTime } = require('../utils/clinicDate.util');

const ensureClinicDeletionRequestsTable = async () => {
  await executeQuery(`
    CREATE TABLE IF NOT EXISTS clinic_deletion_requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      clinic_id INT NOT NULL,
      requested_by_user_id INT NOT NULL,
      status ENUM('SOFT_DELETED', 'PURGED') DEFAULT 'SOFT_DELETED',
      requested_at DATETIME NOT NULL,
      retention_eligible_at DATETIME DEFAULT NULL,
      purged_at DATETIME DEFAULT NULL,
      reason VARCHAR(500) DEFAULT NULL,
      UNIQUE KEY uniq_clinic_deletion (clinic_id)
    )
  `);
};

/**
 * 12.3 — Admin-triggered clinic account soft-deletion:
 * 1. Verifies admin password.
 * 2. Deactivates all clinic staff users (`status = 'inactive'`) & expires clinic subscription (`auto_renew = 0`).
 * 3. Records deletion request for scheduled hard-purge after confirmed statutory retention period.
 */
const softDeleteClinicAccount = async ({ clinicId, adminUserId, password, reason = null }) => {
  const userRows = await executeQuery(
    'SELECT id, password, role, clinic_id FROM users WHERE id = ? AND clinic_id = ? AND status = "active"',
    [adminUserId, clinicId]
  );
  if (!userRows || userRows.length === 0 || userRows[0].role !== 'admin') {
    const err = new Error('Admin account not found');
    err.statusCode = 403;
    throw err;
  }

  const user = userRows[0];
  if (!user.password) {
    const err = new Error('Password confirmation is required. Please set a password or contact support.');
    err.statusCode = 400;
    throw err;
  }

  const passwordValid = await comparePassword(password, user.password);
  if (!passwordValid) {
    const err = new Error('Incorrect admin password');
    err.statusCode = 401;
    throw err;
  }

  await ensureClinicDeletionRequestsTable();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const now = getClinicNowDateTime();
    // Default retention marker (3 years; actual purge remains gated pending statutory policy confirmation)
    const retentionYears = Number(process.env.CLINIC_DATA_RETENTION_YEARS || 3);
    const eligibleAt = new Date(Date.now() + retentionYears * 365 * 24 * 60 * 60 * 1000);

    await conn.query(
      `UPDATE clinics SET subscription_status = 'expired', auto_renew = 0 WHERE id = ?`,
      [clinicId]
    );
    await conn.query(
      `UPDATE users SET status = 'inactive', billing_status = 'suspended_by_plan' WHERE clinic_id = ?`,
      [clinicId]
    );
    await conn.query(
      `INSERT INTO clinic_deletion_requests
        (clinic_id, requested_by_user_id, status, requested_at, retention_eligible_at, reason)
       VALUES (?, ?, 'SOFT_DELETED', ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        requested_by_user_id = VALUES(requested_by_user_id),
        status = 'SOFT_DELETED',
        requested_at = VALUES(requested_at),
        retention_eligible_at = VALUES(retention_eligible_at),
        reason = VALUES(reason)`,
      [clinicId, adminUserId, now, eligibleAt, reason ? String(reason).slice(0, 500) : null]
    );

    await conn.commit();
    return {
      clinicId,
      status: 'SOFT_DELETED',
      requestedAt: now,
      retentionEligibleAt: eligibleAt.toISOString(),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

/**
 * Hard-purge helper for scheduled post-retention cleanup (invoked only after retention expiry).
 */
const purgeClinicDataAfterRetention = async (clinicId) => {
  const clinicRows = await executeQuery(
    'SELECT logo, header_image, footer_image, watermark_image, bill_header_image FROM clinics WHERE id = ?',
    [clinicId]
  );
  const uploadRoot = path.resolve(__dirname, '../uploads');
  if (clinicRows.length > 0) {
    for (const relPath of Object.values(clinicRows[0])) {
      if (!relPath || typeof relPath !== 'string') continue;
      const cleaned = relPath.replace(/^\/+/, '');
      if (cleaned.startsWith('uploads/')) {
        const abs = path.resolve(uploadRoot, cleaned.slice('uploads/'.length));
        if (abs.startsWith(uploadRoot + path.sep) && fs.existsSync(abs)) {
          try { fs.unlinkSync(abs); } catch (_) {}
        }
      }
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM patient_portal_auth WHERE clinic_id = ?', [clinicId]);
    await conn.query('DELETE FROM consultations WHERE clinic_id = ?', [clinicId]);
    await conn.query('DELETE FROM patients WHERE clinic_id = ?', [clinicId]);
    await conn.query('DELETE FROM clinics WHERE id = ?', [clinicId]);
    await conn.query(
      `UPDATE clinic_deletion_requests SET status = 'PURGED', purged_at = ? WHERE clinic_id = ?`,
      [getClinicNowDateTime(), clinicId]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

module.exports = {
  softDeleteClinicAccount,
  purgeClinicDataAfterRetention,
};

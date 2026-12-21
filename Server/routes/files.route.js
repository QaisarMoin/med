const express = require('express');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const router = express.Router();
const { executeQuery } = require('../config/db');
const { getJwtSecret } = require('../utils/jwt.util');
const { ALLOWED_UPLOAD_TYPES, verifyFileToken } = require('../utils/fileAccess.util');

const UPLOADS_ROOT = path.resolve(__dirname, '../uploads');

const CONTENT_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

async function verifyClinicOwnsFile(type, relativePath, clinicId, portalPatientId = null) {
  if (!clinicId) return false;

  if (type === 'signatures') {
    const clinicRows = await executeQuery(
      `SELECT id FROM clinics
       WHERE id = ? AND (logo = ? OR header_image = ? OR footer_image = ? OR watermark_image = ? OR bill_header_image = ?)
       LIMIT 1`,
      [clinicId, relativePath, relativePath, relativePath, relativePath, relativePath]
    );
    if (clinicRows.length > 0) return true;

    const docRows = await executeQuery(
      `SELECT dp.id FROM doctor_profiles dp
       INNER JOIN users u ON dp.user_id = u.id
       WHERE u.clinic_id = ? AND dp.signature = ?
       LIMIT 1`,
      [clinicId, relativePath]
    );
    return docRows.length > 0;
  }

  if (type === 'profiles') {
    const userRows = await executeQuery(
      `SELECT id FROM users WHERE clinic_id = ? AND profile_picture = ? LIMIT 1`,
      [clinicId, relativePath]
    );
    return userRows.length > 0;
  }

  if (type === 'patient_reports') {
    const likePattern = `%${relativePath}%`;
    if (Array.isArray(portalPatientId) && portalPatientId.length > 0) {
      const placeholders = portalPatientId.map(() => '?').join(',');
      const pRows = await executeQuery(
        `SELECT id FROM patients WHERE clinic_id = ? AND patient_code IN (${placeholders}) AND is_deleted = 0 AND reports LIKE ? LIMIT 1`,
        [clinicId, ...portalPatientId, likePattern]
      );
      return pRows.length > 0;
    }
    const rows = await executeQuery(
      `SELECT id FROM patients WHERE clinic_id = ? AND is_deleted = 0 AND reports LIKE ? LIMIT 1`,
      [clinicId, likePattern]
    );
    return rows.length > 0;
  }

  if (type === 'prescriptions') {
    // Expected filename formats: rx-<patientId>-<timestamp>.pdf
    const filename = path.basename(relativePath);
    const match = filename.match(/^rx-(\d+)-\d+\.pdf$/);
    if (!match) return false;
    const targetPatientId = Number(match[1]);
    if (Array.isArray(portalPatientId) && portalPatientId.length > 0) {
      const placeholders = portalPatientId.map(() => '?').join(',');
      const rows = await executeQuery(
        `SELECT id FROM patients WHERE id = ? AND clinic_id = ? AND patient_code IN (${placeholders}) AND is_deleted = 0 LIMIT 1`,
        [targetPatientId, clinicId, ...portalPatientId]
      );
      return rows.length > 0;
    }
    const rows = await executeQuery(
      `SELECT id FROM patients WHERE id = ? AND clinic_id = ? AND is_deleted = 0 LIMIT 1`,
      [targetPatientId, clinicId]
    );
    return rows.length > 0;
  }

  return false;
}

/**
 * GET /api/files/:type/:filename
 * Authenticated file download/preview endpoint replacing public /uploads static hosting.
 * Enforces strict Content-Security-Policy: default-src 'none' and clinic ownership verification.
 */
router.get('/:type/:filename', async (req, res) => {
  try {
    const { type, filename } = req.params;
    if (!ALLOWED_UPLOAD_TYPES.has(type)) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }
    if (!filename || path.basename(filename) !== filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return res.status(400).json({ success: false, message: 'Invalid filename' });
    }

    let clinicId = null;
    let portalPatientId = null;

    // 1. Check short-lived file access token (?ft=...)
    if (req.query.ft) {
      const ftDecoded = verifyFileToken(String(req.query.ft));
      if (!ftDecoded || ftDecoded.type !== type || ftDecoded.filename !== filename) {
        return res.status(403).json({ success: false, message: 'Invalid or expired file token' });
      }
      clinicId = ftDecoded.clinic_id;
    } else {
      // 2. Require Bearer JWT (either staff/admin JWT or patient-portal JWT)
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ success: false, message: 'Authentication required to access files' });
      }
      const token = authHeader.slice(7).trim();
      let decoded;
      try {
        decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
      } catch {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
      }

      if (decoded.type === 'patient_portal') {
        clinicId = decoded.clinic_id;
        portalPatientId = Array.isArray(decoded.patient_codes) ? decoded.patient_codes : [];
      } else {
        const users = await executeQuery(
          'SELECT id, clinic_id, status FROM users WHERE id = ? AND status = ?',
          [decoded.id, 'active']
        );
        if (!users || users.length === 0) {
          return res.status(401).json({ success: false, message: 'User account not found or inactive' });
        }
        clinicId = users[0].clinic_id;
      }
    }

    const relativePath = `/uploads/${type}/${filename}`;
    const ownsFile = await verifyClinicOwnsFile(type, relativePath, clinicId, portalPatientId);
    if (!ownsFile) {
      return res.status(403).json({ success: false, message: 'Access denied for this file' });
    }

    const typeDir = path.resolve(UPLOADS_ROOT, type);
    const fullPath = path.resolve(typeDir, filename);
    if (!fullPath.startsWith(typeDir + path.sep) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';

    // H10: Strict CSP preventing script execution inside served uploads
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Type', contentType);

    return res.sendFile(fullPath);
  } catch (err) {
    console.error('File serve error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to serve file' });
  }
});

module.exports = router;

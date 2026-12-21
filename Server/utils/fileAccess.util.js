const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('./jwt.util');

const ALLOWED_UPLOAD_TYPES = new Set(['signatures', 'profiles', 'prescriptions', 'patient_reports']);

function normalizeRelativeUploadPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  const match = trimmed.match(/^\/uploads\/(signatures|profiles|prescriptions|patient_reports)\/([a-zA-Z0-9._-]+)$/);
  if (!match) return null;
  return {
    relativePath: `/uploads/${match[1]}/${match[2]}`,
    type: match[1],
    filename: match[2],
  };
}

function signFileToken(relativePath, clinicId) {
  const parsed = normalizeRelativeUploadPath(relativePath);
  if (!parsed || !clinicId) return null;
  return jwt.sign(
    {
      purpose: 'file_access',
      clinic_id: Number(clinicId),
      type: parsed.type,
      filename: parsed.filename,
    },
    getJwtSecret(),
    { expiresIn: '12h', algorithm: 'HS256' }
  );
}

function verifyFileToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    if (!decoded || decoded.purpose !== 'file_access' || !decoded.clinic_id) return null;
    if (!ALLOWED_UPLOAD_TYPES.has(decoded.type)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function buildFileTokens(paths, clinicId) {
  const tokens = {};
  if (!clinicId || !Array.isArray(paths)) return tokens;
  for (const p of paths) {
    const parsed = normalizeRelativeUploadPath(p);
    if (parsed) {
      const tok = signFileToken(parsed.relativePath, clinicId);
      if (tok) tokens[parsed.relativePath] = tok;
    }
  }
  return tokens;
}

/**
 * Verify file magic bytes on disk match allowed image/PDF formats.
 * Rejects spoofed MIME types and disguised SVGs/HTML.
 */
function hasValidMagicBytes(filePath, mimetype) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead < 4) return false;

    if (mimetype === 'application/pdf') {
      return buf.slice(0, 4).toString('ascii') === '%PDF';
    }
    if (mimetype === 'image/jpeg' || mimetype === 'image/jpg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimetype === 'image/png') {
      return (
        bytesRead >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    }
    if (mimetype === 'image/webp') {
      return (
        bytesRead >= 12 &&
        buf.slice(0, 4).toString('ascii') === 'RIFF' &&
        buf.slice(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

function unlinkUploadedFiles(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  else if (req.files && typeof req.files === 'object') {
    for (const arr of Object.values(req.files)) {
      if (Array.isArray(arr)) files.push(...arr);
    }
  }
  for (const f of files) {
    try {
      if (f?.path && fs.existsSync(f.path)) fs.unlinkSync(f.path);
    } catch {
      // ignore cleanup failures
    }
  }
}

/**
 * Express middleware run right after Multer to enforce magic-byte verification.
 */
function verifyUploadedFilesMagic(req, res, next) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  else if (req.files && typeof req.files === 'object') {
    for (const arr of Object.values(req.files)) {
      if (Array.isArray(arr)) files.push(...arr);
    }
  }

  for (const f of files) {
    if (!hasValidMagicBytes(f.path, f.mimetype)) {
      unlinkUploadedFiles(req);
      return res.status(400).json({
        success: false,
        message: 'Uploaded file content does not match a valid JPG, PNG, WEBP, or PDF file.',
      });
    }
  }
  return next();
}

module.exports = {
  ALLOWED_UPLOAD_TYPES,
  normalizeRelativeUploadPath,
  signFileToken,
  verifyFileToken,
  buildFileTokens,
  hasValidMagicBytes,
  verifyUploadedFilesMagic,
  unlinkUploadedFiles,
};

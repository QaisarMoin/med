'use strict';

const crypto = require('crypto');

const getSecretKey = () => {
  const secret = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('FATAL: Secret key is required to sign public clinic tokens');
  }
  return secret;
};

/**
 * Generates an unguessable 16-char hex token bound to a specific clinicId (4.2),
 * preventing sequential clinic_id enumeration on public endpoints.
 * @param {string|number} clinicId
 * @returns {string}
 */
const generateClinicPublicToken = (clinicId) => {
  if (!clinicId) return '';
  return crypto
    .createHmac('sha256', `clinic-public-link:${getSecretKey()}`)
    .update(String(Number(clinicId) || clinicId))
    .digest('hex')
    .slice(0, 16);
};

/**
 * Verifies a clinic public token using constant-time comparison.
 * @param {string|number} clinicId
 * @param {string|null|undefined} candidate
 * @returns {boolean}
 */
const verifyClinicPublicToken = (clinicId, candidate) => {
  if (!clinicId || !candidate || typeof candidate !== 'string') return false;
  const expected = generateClinicPublicToken(clinicId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(candidate.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

/**
 * Express middleware validating ?pt= (or X-Clinic-Token header) on public clinicId endpoints.
 * Rejects invalid tokens immediately; rejects missing tokens when PUBLIC_LINK_TOKEN_REQUIRED=true.
 */
const validatePublicClinicToken = (req, res, next) => {
  const clinicId = req.params.clinicId || req.body?.clinic_id || req.body?.clinicId;
  const hasQueryToken = req.query && Object.prototype.hasOwnProperty.call(req.query, 'pt');
  const hasHeaderToken = Object.prototype.hasOwnProperty.call(req.headers || {}, 'x-clinic-token');
  const rawToken = hasQueryToken ? req.query.pt : (hasHeaderToken ? req.headers['x-clinic-token'] : undefined);
  const strict = process.env.PUBLIC_LINK_TOKEN_REQUIRED === 'true';

  if (rawToken !== undefined && rawToken !== null) {
    const tokenStr = String(rawToken).trim();
    if (!tokenStr || !verifyClinicPublicToken(clinicId, tokenStr)) {
      return res.status(403).json({
        success: false,
        message: 'Invalid clinic link token. Please scan the clinic QR code again.',
      });
    }
    return next();
  }

  if (strict && process.env.NODE_ENV !== 'test') {
    return res.status(403).json({
      success: false,
      message: 'Clinic link verification token is required.',
    });
  }

  return next();
};

module.exports = {
  generateClinicPublicToken,
  verifyClinicPublicToken,
  validatePublicClinicToken,
};

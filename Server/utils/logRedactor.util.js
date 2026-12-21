'use strict';

const SENSITIVE_KEY_PATTERN = /(pass|secret|token|key|otp|cvv|card|auth|signature|transcript|phone|mobile|email|dob|address)/i;

/**
 * Masks a phone number, keeping only the last 4 digits visible.
 * @param {string|null|undefined} phone
 * @returns {string}
 */
const maskPhone = (phone) => {
  if (!phone) return '[no-phone]';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
};

/**
 * Masks an email address while preserving the domain for troubleshooting.
 * @param {string|null|undefined} email
 * @returns {string}
 */
const maskEmail = (email) => {
  if (!email) return '[no-email]';
  const str = String(email).trim();
  const atIndex = str.indexOf('@');
  if (atIndex <= 0) return '[redacted-email]';
  const local = str.slice(0, atIndex);
  const domain = str.slice(atIndex + 1);
  const visiblePrefix = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visiblePrefix}***@${domain}`;
};

/**
 * Extracts safe, non-secret error metadata for server logging.
 * Excludes axios config/headers, SQL strings, and full request payloads.
 * @param {any} err
 * @returns {{ name: string, message: string, code: any, status: any, upstreamCode: any }}
 */
const safeErrorMeta = (err) => {
  if (!err || typeof err !== 'object') {
    return { message: String(err || 'Unknown error') };
  }
  const meta = {
    name: err.name || 'Error',
    message: err.message || 'Unknown error',
  };
  if (err.code) meta.code = err.code;
  const status = err.status || err.statusCode || err.response?.status;
  if (status) meta.status = status;
  const upstreamCode = err.response?.data?.error?.code || err.responseCode;
  if (upstreamCode) meta.upstreamCode = upstreamCode;
  return meta;
};

/**
 * Redacts sensitive keys in a shallow/bounded object before logging.
 * @param {any} input
 * @param {number} depth
 * @returns {any}
 */
const redactPayload = (input, depth = 0) => {
  if (input === null || input === undefined) return input;
  if (typeof input !== 'object') return input;
  if (depth > 3) return '[TRUNCATED]';
  if (Array.isArray(input)) {
    return `[Array(${input.length})]`;
  }
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      out[k] = redactPayload(v, depth + 1);
    } else {
      out[k] = v;
    }
  }
  return out;
};

module.exports = {
  maskPhone,
  maskEmail,
  safeErrorMeta,
  redactPayload,
};

const crypto = require('crypto');
const moment = require('moment-timezone');
require('dotenv').config();

const CLINIC_TIMEZONE = 'Asia/Kolkata';

const DEFAULT_PHONE_SALT = process.env.PHONE_HASH_SALT || process.env.ENCRYPTION_KEY || 'medbrainix_deterministic_phone_salt_2026';

/**
 * Normalizes patient phone numbers:
 * - Strips all non-digit characters.
 * - Extracts last 10 digits for standard 10-digit Indian numbers (handles +91, 0, etc.).
 * @param {string|number} phone 
 * @returns {string|null} 10-digit normalized phone number, or raw digits, or null.
 */
function normalizePhone(phone) {
  if (phone === null || phone === undefined || phone === '') return null;
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Deterministically hashes a normalized phone number with a secret salt.
 * Produces a 64-char hex string (SHA-256).
 * Allows ultra-fast indexed SQL lookups without exposing plaintext numbers.
 * @param {string|number} phone 
 * @param {string} [salt]
 * @returns {string|null}
 */
function hashPhone(phone, salt = DEFAULT_PHONE_SALT) {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  return crypto.createHash('sha256').update(`${normalized}:${salt}`).digest('hex');
}

/**
 * Normalizes patient names:
 * - Trims leading and trailing whitespace.
 * - Collapses internal consecutive whitespace to single spaces.
 * - Converts to consistent Title Case (e.g., "  ROHAN   kumar  " -> "Rohan Kumar").
 * @param {string} name 
 * @returns {string}
 */
function normalizePatientName(name) {
  if (!name || typeof name !== 'string') return '';
  const collapsed = name.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  return collapsed
    .split(' ')
    .filter(Boolean)
    .map(word => {
      // Keep initials like "A." or normal words
      if (word.length <= 1) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

const SALUTATION_PREFIX_REGEX = /^(?:mr|mrs|miss|smt|shri|sri|baby)\.?\s+/i;

/**
 * Strips leading salutation/title (Mr., Mrs., Miss, Smt., Shri, Baby) and
 * returns a lowercase normalized name strictly for duplicate/patient matching.
 * @param {string} name
 * @returns {string}
 */
function stripNameSalutation(name) {
  if (!name || typeof name !== 'string') return '';
  const collapsed = name.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  const withoutTitle = collapsed.replace(SALUTATION_PREFIX_REGEX, '').trim();
  return (withoutTitle || collapsed).toLowerCase();
}

/**
 * Normalizes a date of birth string to YYYY-MM-DD format for consistent comparison.
 * Uses local calendar year/month/date to avoid timezone offset shifts.
 * @param {string|Date} dob 
 * @returns {string|null}
 */
function normalizeDob(dob) {
  if (!dob) return null;
  try {
    if (dob instanceof Date) {
      if (isNaN(dob.getTime())) return null;
      return moment(dob).tz(CLINIC_TIMEZONE).format('YYYY-MM-DD');
    }
    const str = String(dob).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return str;
    }
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(str) && !str.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(str)) {
      return str.slice(0, 10);
    }
    const parsed = moment(str).tz(CLINIC_TIMEZONE);
    if (!parsed.isValid()) return null;
    return parsed.format('YYYY-MM-DD');
  } catch (e) {
    return null;
  }
}

/**
 * Generates a clean, unique patient code per clinic.
 * Format: P{clinicId}-{random6Digits} e.g. P3-847291
 * @param {number|string} clinicId 
 * @param {string|number} [suffix]
 * @returns {string}
 */
function generatePatientCode(clinicId, suffix = null) {
  const safeClinic = clinicId || '1';
  if (suffix !== null && suffix !== undefined) {
    return `P${safeClinic}-${String(suffix).padStart(5, '0')}`;
  }
  const randomNum = Math.floor(100000 + Math.random() * 900000);
  return `P${safeClinic}-${randomNum}`;
}

/**
 * Checks if two patients are an EXACT match (Phone + Name + DOB) within a clinic.
 * @param {object} p1 - { phone, name, date_of_birth }
 * @param {object} p2 - { phone, name, date_of_birth }
 * @returns {boolean}
 */
function arePatientsExactMatch(p1, p2) {
  if (!p1 || !p2) return false;

  const phone1 = normalizePhone(p1.phone);
  const phone2 = normalizePhone(p2.phone);
  if (!phone1 || !phone2 || phone1 !== phone2) return false;

  const name1 = stripNameSalutation(normalizePatientName(p1.name));
  const name2 = stripNameSalutation(normalizePatientName(p2.name));
  if (!name1 || !name2 || name1 !== name2) return false;

  const dob1 = normalizeDob(p1.date_of_birth);
  const dob2 = normalizeDob(p2.date_of_birth);
  if (!dob1 || !dob2 || dob1 !== dob2) return false;

  return true;
}

module.exports = {
  normalizePhone,
  hashPhone,
  normalizePatientName,
  stripNameSalutation,
  normalizeDob,
  generatePatientCode,
  arePatientsExactMatch,
  DEFAULT_PHONE_SALT
};


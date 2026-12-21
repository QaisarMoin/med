/**
 * WHO Head Circumference Z-Score Calculator
 * 
 * Uses the WHO LMS method (L=1 for all HC data, so formula simplifies):
 *   Z = (measured_cm / M - 1) / S
 * 
 * For reference curve values at a given Z:
 *   value = M × (1 + S × Z)
 * 
 * Supports linear interpolation between integer months for fractional ages.
 */

const { BOYS_LMS, GIRLS_LMS } = require('./lmsData');

/**
 * Calculate completed months between two dates.
 * @param {Date|string} dob - Date of birth
 * @param {Date} [referenceDate] - Date to calculate age from (defaults to today)
 * @returns {number} Completed months (floor)
 */
const getAgeInMonths = (dob, referenceDate = new Date()) => {
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return null;

  let months = (referenceDate.getFullYear() - birth.getFullYear()) * 12
    + (referenceDate.getMonth() - birth.getMonth());

  // Adjust if day of month hasn't been reached yet
  if (referenceDate.getDate() < birth.getDate()) {
    months -= 1;
  }

  return Math.max(0, months);
};

/**
 * Get fractional age in months (for linear interpolation).
 * @param {Date|string} dob
 * @param {Date} [referenceDate]
 * @returns {number} Fractional months
 */
const getExactAgeInMonths = (dob, referenceDate = new Date()) => {
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return null;
  const diffMs = referenceDate - birth;
  // Average month = 365.25 / 12 days
  return Math.max(0, diffMs / (1000 * 60 * 60 * 24 * (365.25 / 12)));
};

/**
 * Linearly interpolate between two LMS rows.
 * @param {object} row0 - LMS at floor month
 * @param {object} row1 - LMS at ceil month
 * @param {number} t - Fraction between 0 and 1
 * @returns {{L, M, S}}
 */
const interpolateLMS = (row0, row1, t) => ({
  L: row0.L + (row1.L - row0.L) * t,
  M: row0.M + (row1.M - row0.M) * t,
  S: row0.S + (row1.S - row0.S) * t
});

/**
 * Calculate WHO Head Circumference Z-score.
 * @param {string} gender - 'male' or 'female'
 * @param {string|Date} dob - Date of birth
 * @param {number} measuredCm - Head circumference in cm
 * @param {Date} [referenceDate] - Date of measurement (defaults to today)
 * @returns {{ zScore: number|null, ageMonths: number|null, isOutOfRange: boolean }}
 */
const calculateHCZScore = (gender, dob, measuredCm, referenceDate = new Date()) => {
  if (!dob || !measuredCm || !gender) {
    return { zScore: null, ageMonths: null, isOutOfRange: false };
  }

  const exactMonths = getExactAgeInMonths(dob, referenceDate);
  const completedMonths = Math.floor(exactMonths);

  if (exactMonths === null || completedMonths > 60) {
    // WHO chart only covers 0-60 months
    return { zScore: null, ageMonths: completedMonths, isOutOfRange: true };
  }

  const table = (gender === 'male' || gender === 'boy') ? BOYS_LMS : GIRLS_LMS;

  let lms;
  if (completedMonths >= 60) {
    lms = table[60];
  } else {
    const row0 = table[completedMonths];
    const row1 = table[completedMonths + 1];
    const frac = exactMonths - completedMonths;
    lms = interpolateLMS(row0, row1, frac);
  }

  // WHO formula (L=1): Z = (measured / M - 1) / S
  const zScore = (measuredCm / lms.M - 1) / lms.S;

  return {
    zScore: Math.round(zScore * 1000) / 1000,  // 3 decimal places
    ageMonths: completedMonths,
    isOutOfRange: false
  };
};

/**
 * Get reference curve values for the patient's age.
 * Returns cm values at Z = -3, -2, -1, 0, +1, +2, +3.
 * @param {string} gender
 * @param {string|Date} dob
 * @returns {object|null}
 */
const getReferenceCurveAtAge = (gender, dob) => {
  const exactMonths = getExactAgeInMonths(dob);
  if (exactMonths === null || exactMonths > 60) return null;

  const completedMonths = Math.floor(exactMonths);
  const table = (gender === 'male' || gender === 'boy') ? BOYS_LMS : GIRLS_LMS;

  const row0 = table[Math.min(completedMonths, 60)];
  const row1 = completedMonths < 60 ? table[completedMonths + 1] : row0;
  const frac = exactMonths - completedMonths;
  const lms = interpolateLMS(row0, row1, frac);

  // value = M × (1 + S × Z)  since L=1
  return {
    zm3: lms.M * (1 + lms.S * -3),
    zm2: lms.M * (1 + lms.S * -2),
    zm1: lms.M * (1 + lms.S * -1),
    z0:  lms.M,
    zp1: lms.M * (1 + lms.S * 1),
    zp2: lms.M * (1 + lms.S * 2),
    zp3: lms.M * (1 + lms.S * 3)
  };
};

module.exports = { calculateHCZScore, getAgeInMonths, getExactAgeInMonths, getReferenceCurveAtAge };

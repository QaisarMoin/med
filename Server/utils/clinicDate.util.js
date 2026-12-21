/**
 * Shared clinic timezone (Asia/Kolkata) & rounding utilities powered by moment-timezone.
 * Used across billing, dashboard stats, queue, consultations, reminders, and auth
 * so all dates and timestamps remain 100% IST regardless of server or DB timezone.
 */

const moment = require('moment-timezone');

const CLINIC_TIMEZONE = 'Asia/Kolkata';

const round2 = (value) => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

/**
 * Current clinic timestamp in 'YYYY-MM-DD HH:mm:ss' (Asia/Kolkata).
 * @param {Date|string|number} [now]
 * @returns {string}
 */
const getClinicNowDateTime = (now = new Date()) => {
  return moment(now).tz(CLINIC_TIMEZONE).format('YYYY-MM-DD HH:mm:ss');
};

/**
 * Clinic timestamp offset forward from `now` in 'YYYY-MM-DD HH:mm:ss' (Asia/Kolkata).
 * @param {number} amount
 * @param {string} [unit='minutes']
 * @param {Date|string|number} [now]
 * @returns {string}
 */
const getClinicNowAdd = (amount, unit = 'minutes', now = new Date()) => {
  return moment(now).tz(CLINIC_TIMEZONE).add(amount, unit).format('YYYY-MM-DD HH:mm:ss');
};

/**
 * Clinic timestamp offset backward from `now` in 'YYYY-MM-DD HH:mm:ss' (Asia/Kolkata).
 * @param {number} amount
 * @param {string} [unit='minutes']
 * @param {Date|string|number} [now]
 * @returns {string}
 */
const getClinicNowSubtract = (amount, unit = 'minutes', now = new Date()) => {
  return moment(now).tz(CLINIC_TIMEZONE).subtract(amount, unit).format('YYYY-MM-DD HH:mm:ss');
};

/**
 * Current clinic calendar date in 'YYYY-MM-DD' (Asia/Kolkata).
 * @param {Date|string|number} [now]
 * @returns {string}
 */
const getClinicTodayDate = (now = new Date()) => {
  return moment(now).tz(CLINIC_TIMEZONE).format('YYYY-MM-DD');
};

/**
 * Clinic calendar date offset by `days` in 'YYYY-MM-DD' (Asia/Kolkata).
 * @param {number} days
 * @param {Date|string|number} [now]
 * @returns {string}
 */
const getClinicDateOffset = (days, now = new Date()) => {
  return moment(now).tz(CLINIC_TIMEZONE).add(days, 'days').format('YYYY-MM-DD');
};

/**
 * Current clinic calendar year / month / day numbers in Asia/Kolkata.
 * @param {Date|string|number} [now]
 * @returns {{ year: number, month: number, day: number }}
 */
const getClinicDateComponents = (now = new Date()) => {
  const m = moment(now).tz(CLINIC_TIMEZONE);
  return {
    year: m.year(),
    month: m.month() + 1,
    day: m.date(),
  };
};

/**
 * Converts a MySQL DATETIME string ('YYYY-MM-DD HH:mm:ss') or Date into
 * an unambiguous IST ISO-8601 string ('YYYY-MM-DDTHH:mm:ss+05:30').
 * @param {Date|string|null} val
 * @returns {string|null}
 */
const toClinicIsoString = (val) => {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
      const m = moment.tz(trimmed.replace('T', ' '), 'YYYY-MM-DD HH:mm:ss', CLINIC_TIMEZONE);
      return m.isValid() ? m.format('YYYY-MM-DDTHH:mm:ssZ') : val;
    }
  }
  const m = moment(val).tz(CLINIC_TIMEZONE);
  return m.isValid() ? m.format('YYYY-MM-DDTHH:mm:ssZ') : String(val);
};

const getClinicPeriodBounds = (dateStr) => {
  const today = dateStr || getClinicTodayDate();
  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const baseMoment = moment.tz(today, 'YYYY-MM-DD', CLINIC_TIMEZONE);
  const weekDays = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    weekDays.push(baseMoment.clone().add(offset, 'days').format('YYYY-MM-DD'));
  }
  const weekStartDate = weekDays[0];

  return {
    today,
    todayStart: `${today} 00:00:00`,
    weekStartDate,
    weekStart: `${weekStartDate} 00:00:00`,
    weekDays,
    monthStart: `${month}-01 00:00:00`,
    yearStart: `${year}-01-01 00:00:00`,
    yearPrefix: year,
    monthPrefix: month,
  };
};

/**
 * Formats a Date or string into IST calendar date & hour parts without timezone shift.
 */
const toClinicDateParts = (paidAt) => {
  if (!paidAt) return null;
  if (typeof paidAt === 'string') {
    const trimmed = paidAt.trim();
    const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}))?/);
    if (m && !trimmed.includes('T') && !trimmed.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(trimmed)) {
      return {
        dateStr: `${m[1]}-${m[2]}-${m[3]}`,
        year: m[1],
        monthPrefix: `${m[1]}-${m[2]}`,
        month: Number(m[2]),
        day: Number(m[3]),
        hour: m[4] !== undefined ? Number(m[4]) : 0,
      };
    }
  }
  const m = moment(paidAt).tz(CLINIC_TIMEZONE);
  if (!m.isValid()) return null;
  const dateStr = m.format('YYYY-MM-DD');
  return {
    dateStr,
    year: m.format('YYYY'),
    monthPrefix: m.format('YYYY-MM'),
    month: m.month() + 1,
    day: m.date(),
    hour: m.hour(),
  };
};

module.exports = {
  CLINIC_TIMEZONE,
  round2,
  getClinicNowDateTime,
  getClinicNowAdd,
  getClinicNowSubtract,
  getClinicTodayDate,
  getClinicDateOffset,
  getClinicDateComponents,
  toClinicIsoString,
  getClinicPeriodBounds,
  toClinicDateParts,
};
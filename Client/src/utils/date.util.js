import moment from 'moment-timezone';

export const CLINIC_TIMEZONE = 'Asia/Kolkata';

/**
 * Parses a Date, ISO string, MySQL DATETIME ('YYYY-MM-DD HH:mm:ss'),
 * or calendar date ('YYYY-MM-DD') into a moment-timezone object in Asia/Kolkata.
 */
export const toMomentIST = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (moment.isMoment(value)) {
    const cloned = value.clone().tz(CLINIC_TIMEZONE);
    return cloned.isValid() ? cloned : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const m = moment.tz(trimmed, 'YYYY-MM-DD', true, CLINIC_TIMEZONE);
      return m.isValid() ? m : null;
    }
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
      const normalized = trimmed.replace('T', ' ').slice(0, 19);
      const m = moment.tz(normalized, 'YYYY-MM-DD HH:mm:ss', true, CLINIC_TIMEZONE);
      return m.isValid() ? m : null;
    }
  }
  const m = moment(value).tz(CLINIC_TIMEZONE);
  return m.isValid() ? m : null;
};

/**
 * Current calendar date in YYYY-MM-DD (Asia/Kolkata).
 */
export const getTodayIST = () => {
  return moment().tz(CLINIC_TIMEZONE).format('YYYY-MM-DD');
};

/**
 * Calendar date offset by `days` from today in YYYY-MM-DD (Asia/Kolkata).
 */
export const getDateOffsetIST = (days = 0) => {
  return moment().tz(CLINIC_TIMEZONE).add(days, 'days').format('YYYY-MM-DD');
};

/**
 * Current year in Asia/Kolkata.
 */
export const getCurrentYearIST = () => {
  return moment().tz(CLINIC_TIMEZONE).year();
};

/**
 * Current hour (0-23) in Asia/Kolkata.
 */
export const getCurrentHourIST = () => {
  return moment().tz(CLINIC_TIMEZONE).hour();
};

/**
 * Converts a Date or date string into YYYY-MM-DD in Asia/Kolkata.
 */
export const toISTDateString = (value) => {
  const m = toMomentIST(value);
  return m ? m.format('YYYY-MM-DD') : '';
};

/**
 * Formats a date/timestamp in Asia/Kolkata using moment-timezone format tokens.
 */
export const formatDateIST = (value, formatStr = 'DD MMM YYYY', fallback = '—') => {
  const m = toMomentIST(value);
  return m ? m.format(formatStr) : (value ? String(value) : fallback);
};

/**
 * Formats a time in Asia/Kolkata using moment-timezone format tokens.
 */
export const formatTimeIST = (value = new Date(), formatStr = 'hh:mm A', fallback = '—') => {
  const m = toMomentIST(value);
  return m ? m.format(formatStr) : (value ? String(value) : fallback);
};

/**
 * Formats a date+time in Asia/Kolkata using moment-timezone format tokens.
 */
export const formatDateTimeIST = (value, formatStr = 'DD MMM YYYY, hh:mm a', fallback = '—') => {
  const m = toMomentIST(value);
  return m ? m.format(formatStr) : (value ? String(value) : fallback);
};

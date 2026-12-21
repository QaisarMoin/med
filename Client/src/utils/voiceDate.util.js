/**
 * Generic spoken-date parser for voice form filling (DOB, Appointment Date, etc.).
 * Converts natural English, Hinglish, and Hindi date phrases to ISO YYYY-MM-DD.
 */

const MONTH_MAP = {
  jan: 1, january: 1, 'जनवरी': 1,
  feb: 2, february: 2, 'फरवरी': 2,
  mar: 3, march: 3, 'मार्च': 3,
  apr: 4, april: 4, 'अप्रैल': 4,
  may: 5, 'मई': 5,
  jun: 6, june: 6, 'जून': 6,
  jul: 7, july: 7, 'जुलाई': 7,
  aug: 8, august: 8, 'अगस्त': 8,
  sep: 9, sept: 9, september: 9, 'सितंबर': 9, 'सितम्बर': 9,
  oct: 10, october: 10, 'अक्टूबर': 10,
  nov: 11, november: 11, 'नवंबर': 11, 'नवम्बर': 11,
  dec: 12, december: 12, 'दिसंबर': 12, 'दिसम्बर': 12
};

const MONTH_KEYS_PATTERN = Object.keys(MONTH_MAP)
  .sort((a, b) => b.length - a.length)
  .join('|');

const toLocalISODate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const buildValidISODate = (yearNum, monthNum, dayNum) => {
  if (!Number.isInteger(yearNum) || !Number.isInteger(monthNum) || !Number.isInteger(dayNum)) {
    return null;
  }
  const year = yearNum < 100 ? (yearNum >= 30 ? 1900 + yearNum : 2000 + yearNum) : yearNum;
  if (year < 1900 || year > 2100 || monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) {
    return null;
  }
  const check = new Date(year, monthNum - 1, dayNum);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== monthNum - 1 ||
    check.getDate() !== dayNum
  ) {
    return null;
  }
  return toLocalISODate(check);
};

/**
 * Parses a spoken date fragment (e.g. "17/11/2000", "17 Nov 2000", "tomorrow", "कल")
 * into YYYY-MM-DD format, or returns null if no valid date is found.
 */
export const parseSpokenDateToISO = (rawText, referenceDate = new Date()) => {
  if (!rawText || typeof rawText !== 'string') return null;

  const cleaned = rawText
    .replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();

  // 1. Relative date phrases (check "day after tomorrow" before "tomorrow")
  if (/\bday after tomorrow\b/.test(lower) || cleaned.includes('परसों')) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 2);
    return toLocalISODate(d);
  }
  if (/\btoday\b/.test(lower) || cleaned.includes('आज')) {
    return toLocalISODate(referenceDate);
  }
  if (/\btomorrow\b/.test(lower) || cleaned.includes('कल')) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 1);
    return toLocalISODate(d);
  }
  const relDaysMatch =
    lower.match(/(?:after|in)\s+(\d+)\s+days?/) ||
    lower.match(/(\d+)\s+days?\s+(?:later|from now)/) ||
    cleaned.match(/(\d+)\s*दिन\s*(?:बाद|में)/);
  if (relDaysMatch) {
    const offset = parseInt(relDaysMatch[1], 10);
    if (offset >= 0 && offset <= 3650) {
      const d = new Date(referenceDate);
      d.setDate(d.getDate() + offset);
      return toLocalISODate(d);
    }
  }

  // 2. ISO-first: YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const isoMatch = cleaned.match(/\b(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/);
  if (isoMatch) {
    return buildValidISODate(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10),
      parseInt(isoMatch[3], 10)
    );
  }

  // 3. Day-Month-Year with month name (e.g. "17 November 2000", "17 नवंबर 2000")
  const dmyWordRegex = new RegExp(`(\\d{1,2})\\s+(${MONTH_KEYS_PATTERN})\\s+(\\d{2,4})`, 'i');
  const dmyWordMatch = cleaned.match(dmyWordRegex);
  if (dmyWordMatch) {
    const day = parseInt(dmyWordMatch[1], 10);
    const month = MONTH_MAP[dmyWordMatch[2].toLowerCase()];
    const year = parseInt(dmyWordMatch[3], 10);
    return buildValidISODate(year, month, day);
  }

  // 4. Month-Day-Year with month name (e.g. "November 17 2000")
  const mdyWordRegex = new RegExp(`(${MONTH_KEYS_PATTERN})\\s+(\\d{1,2})\\s+(\\d{2,4})`, 'i');
  const mdyWordMatch = cleaned.match(mdyWordRegex);
  if (mdyWordMatch) {
    const month = MONTH_MAP[mdyWordMatch[1].toLowerCase()];
    const day = parseInt(mdyWordMatch[2], 10);
    const year = parseInt(mdyWordMatch[3], 10);
    return buildValidISODate(year, month, day);
  }

  // 5. Numeric DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, or spaced "17 11 2000"
  const numericMatch = cleaned.match(/\b(\d{1,2})\s*[\/\-. ]\s*(\d{1,2})\s*[\/\-. ]\s*(\d{2,4})\b/);
  if (numericMatch) {
    const first = parseInt(numericMatch[1], 10);
    const second = parseInt(numericMatch[2], 10);
    const year = parseInt(numericMatch[3], 10);
    // Default to DD/MM/YYYY (Indian standard); fallback to MM/DD if second > 12 and first <= 12
    const isMonthFirst = second > 12 && first <= 12;
    return isMonthFirst
      ? buildValidISODate(year, first, second)
      : buildValidISODate(year, second, first);
  }

  return null;
};

/**
 * Extracts and parses a date appearing after a specific voice trigger keyword.
 */
export const extractDateAfterTrigger = (text, triggerRegex, referenceDate = new Date()) => {
  if (!text || typeof text !== 'string') return null;
  const match = text.match(triggerRegex);
  if (!match || !match[1]) return null;
  return parseSpokenDateToISO(match[1], referenceDate);
};

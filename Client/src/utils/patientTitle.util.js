import moment from 'moment-timezone';
import { CLINIC_TIMEZONE } from './date.util';

export const PATIENT_TITLES = [
  { value: 'Mr.', label: 'Mr.', gender: 'male' },
  { value: 'Mrs.', label: 'Mrs.', gender: 'female' },
  { value: 'Miss', label: 'Miss', gender: 'female' },
  { value: 'Smt.', label: 'Smt.', gender: 'female' },
  { value: 'Shri', label: 'Shri', gender: 'male' },
  { value: 'Baby', label: 'Baby', gender: null },
];

const TITLE_NORMALIZATION_MAP = {
  mr: 'Mr.',
  mrs: 'Mrs.',
  miss: 'Miss',
  smt: 'Smt.',
  shri: 'Shri',
  sri: 'Shri',
  baby: 'Baby',
};

const SALUTATION_REGEX = /^(mr|mrs|miss|smt|shri|sri|baby)\.?\s+(.*)$/i;
const SALUTATION_STRIP_REGEX = /^(?:mr|mrs|miss|smt|shri|sri|baby)\.?\s+/i;

export const getGenderForTitle = (title) => {
  const found = PATIENT_TITLES.find((t) => t.value === title);
  return found ? found.gender : null;
};

export const parsePatientNameTitle = (fullName) => {
  const raw = String(fullName || '').trim().replace(/\s+/g, ' ');
  if (!raw) return { title: '', name: '' };
  const match = raw.match(SALUTATION_REGEX);
  if (!match) return { title: '', name: raw };
  const key = match[1].toLowerCase();
  return {
    title: TITLE_NORMALIZATION_MAP[key] || '',
    name: match[2].trim(),
  };
};

export const composePatientName = (title, name) => {
  const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return cleanName;
  if (!cleanName) return '';
  if (SALUTATION_STRIP_REGEX.test(cleanName)) return cleanName;
  return `${cleanTitle} ${cleanName}`;
};

export const stripPatientTitle = (name) => {
  const raw = String(name || '').trim().replace(/\s+/g, ' ');
  if (!raw) return '';
  const stripped = raw.replace(SALUTATION_STRIP_REGEX, '').trim();
  return (stripped || raw).toLowerCase();
};

export const computeDobFromAge = (value, unit = 'years') => {
  const num = parseInt(value, 10);
  if (!Number.isFinite(num) || num <= 0) {
    return { dateOfBirth: null, ageYears: '' };
  }
  const cleanUnit = ['years', 'months', 'days'].includes(unit) ? unit : 'years';
  const nowIst = moment().tz(CLINIC_TIMEZONE);
  const dobMoment = nowIst.clone().subtract(num, cleanUnit);
  const dateOfBirth = dobMoment.format('YYYY-MM-DD');
  const computedYears = Math.max(0, nowIst.diff(dobMoment, 'years'));
  return {
    dateOfBirth,
    ageYears: String(computedYears),
  };
};

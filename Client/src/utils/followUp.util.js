import { formatDateIST, toISTDateString } from './date.util';

const UNIT_LABELS = {
  days: { singular: 'Day', plural: 'Days' },
  weeks: { singular: 'Week', plural: 'Weeks' },
  months: { singular: 'Month', plural: 'Months' },
};

export const normalizeFollowUpValue = (val) => {
  if (val === undefined || val === null) return '0';
  const str = String(val).trim();
  return str === '' ? '0' : str;
};

export const hasStructuredFollowUp = (followUpValue, followUpUnit) => {
  const num = Number(followUpValue);
  const unit = followUpUnit ? String(followUpUnit).trim().toLowerCase() : '';
  return Number.isFinite(num) && num > 0 && Boolean(UNIT_LABELS[unit]);
};

export const isZeroFollowUpValue = (val, followUpValue = null, followUpUnit = null) => {
  if (hasStructuredFollowUp(followUpValue, followUpUnit)) return false;
  const str = normalizeFollowUpValue(val);
  return str === '0' || /^0+\s*(days?|wks?|weeks?|months?)?$/i.test(str);
};

export const formatFollowUpDuration = (followUpValue, followUpUnit) => {
  if (!hasStructuredFollowUp(followUpValue, followUpUnit)) return null;
  const num = parseInt(followUpValue, 10);
  const unit = String(followUpUnit).trim().toLowerCase();
  const label = num === 1 ? UNIT_LABELS[unit].singular : UNIT_LABELS[unit].plural;
  return `${num} ${label}`;
};

export const formatFollowUpDateDisplay = (followUpDate) => {
  if (!followUpDate) return null;
  try {
    const str = toISTDateString(followUpDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
    return formatDateIST(str, 'DD MMM YYYY', null);
  } catch {
    return null;
  }
};

export const formatFollowUpDisplay = (source = {}, { includeDate = false } = {}) => {
  const val = source.followUpValue ?? source.follow_up_value ?? null;
  const unit = source.followUpUnit ?? source.follow_up_unit ?? null;
  const days = source.followUpDays ?? source.follow_up_days ?? '0';
  const dateVal = source.followUpDate ?? source.follow_up_date ?? null;

  const duration = formatFollowUpDuration(val, unit);
  const formattedDate = includeDate ? formatFollowUpDateDisplay(dateVal) : null;

  if (duration) {
    return formattedDate ? `${duration} (${formattedDate})` : duration;
  }

  const fallback = normalizeFollowUpValue(days);
  if (isZeroFollowUpValue(fallback)) return null;
  return formattedDate ? `${fallback} (${formattedDate})` : fallback;
};

export const formatFollowUpHTML = (
  followUpDays,
  followUpInstructions = '',
  followUpValue = null,
  followUpUnit = null,
  followUpDate = null
) => {
  const inst = String(followUpInstructions || '').trim();
  const duration = formatFollowUpDuration(followUpValue, followUpUnit);

  if (duration) {
    const formattedDate = formatFollowUpDateDisplay(followUpDate);
    const dateSuffix = formattedDate ? ` (${formattedDate})` : '';
    return `<p><b>Return for follow-up in ${duration}${dateSuffix}.</b> ${inst ? `(${inst})` : ''}</p>`;
  }

  const afterStr = normalizeFollowUpValue(followUpDays);
  if (isZeroFollowUpValue(afterStr)) {
    return inst ? `<p>${inst}</p>` : '';
  }
  const headline = /^\d+$/.test(afterStr)
    ? `Return for follow-up in ${afterStr} day${afterStr === '1' ? '' : 's'}.`
    : `Follow-up: ${afterStr}.`;
  return `<p><b>${headline}</b> ${inst ? `(${inst})` : ''}</p>`;
};

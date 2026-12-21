// [DOSE-UNIT] Shared medication formatting, dose-unit, frequency, and food-relation helpers.

export const DOSE_UNITS_BY_TYPE = {
  Tablet:    ['Tab'],
  Capsule:   ['Cap'],
  Syrup:     ['Tsp', 'ml'],
  Injection: ['ml', 'Vial', 'Amp'],
  Drops:     ['Drop', 'ml'],
  Powder:    ['Sachet', 'Tsp', 'g'],
  Inhaler:   ['Puff'],
};

// [DOSE-UNIT-2] Removed Cream/Ointment and 'Application'
export const ALL_DOSE_UNITS = [
  'Tab', 'Cap', 'Tsp', 'ml', 'Drop', 'Puff', 'Spray',
  'Sachet', 'Vial', 'Amp', 'Suppository', 'g',
];

// [DOSE-UNIT-2] Single source of truth for type-wise field visibility & default route
export const MEDICINE_FIELD_RULES = {
  Tablet:    { dosage: true,  doseUnit: true,  route: true, food: true  },
  Capsule:   { dosage: true,  doseUnit: true,  route: true, food: true  },
  Syrup:     { dosage: true,  doseUnit: true,  route: true, food: true  },
  Powder:    { dosage: true,  doseUnit: true,  route: true, food: true  },
  Drops:     { dosage: true,  doseUnit: true,  route: true, food: true  },
  Injection: { dosage: true,  doseUnit: true,  route: true, food: false },
  Inhaler:   { dosage: true,  doseUnit: true,  route: true, food: false },
  Cream:     { dosage: false, doseUnit: false, route: true, food: false },
  Ointment:  { dosage: false, doseUnit: false, route: true, food: false },
};
const ALL_FIELDS = { dosage: true, doseUnit: true, route: true, food: true };
export const getFieldRules = (type) => MEDICINE_FIELD_RULES[String(type || '').trim()] || ALL_FIELDS;
export const getDefaultRoute = (type) => ({ Cream: 'Topical', Ointment: 'Topical', Inhaler: 'Inhalation', Injection: '' }[String(type || '').trim()] ?? 'Oral');

const DOSE_UNIT_ALIASES = {
  tab: 'Tab',
  tabs: 'Tab',
  tablet: 'Tab',
  tablets: 'Tab',
  cap: 'Cap',
  caps: 'Cap',
  capsule: 'Cap',
  capsules: 'Cap',
  tsp: 'Tsp',
  teaspoon: 'Tsp',
  teaspoons: 'Tsp',
  ml: 'ml',
  drop: 'Drop',
  drops: 'Drop',
  gtt: 'Drop',
  puff: 'Puff',
  puffs: 'Puff',
  sachet: 'Sachet',
  sachets: 'Sachet',
  vial: 'Vial',
  amp: 'Amp',
  ampoule: 'Amp',
  spray: 'Spray',
  g: 'g',
  gm: 'g',
  application: 'Application',
  supp: 'Suppository',
  suppository: 'Suppository',
};

export const getDoseUnitOptions = (type) => {
  const key = String(type || '').trim();
  return Object.prototype.hasOwnProperty.call(DOSE_UNITS_BY_TYPE, key)
    ? DOSE_UNITS_BY_TYPE[key]
    : ALL_DOSE_UNITS;
};

export const getDefaultDoseUnit = (type) => {
  const key = String(type || '').trim();
  return Object.prototype.hasOwnProperty.call(DOSE_UNITS_BY_TYPE, key)
    ? DOSE_UNITS_BY_TYPE[key][0]
    : '';
};

export const sanitizeDosageInput = (value) =>
  String(value ?? '')
    .replace(/[^0-9./½¼¾ ]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, 10);

const FRACTION_MAP = {
  '1/2': '½',
  '0.5': '½',
  '.5': '½',
  '1/4': '¼',
  '0.25': '¼',
  '3/4': '¾',
  '0.75': '¾',
};

const DECIMAL_FRACTION_SUFFIX = {
  '5': '½',
  '25': '¼',
  '75': '¾',
};

export const formatDoseQuantity = (raw) => {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (Object.prototype.hasOwnProperty.call(FRACTION_MAP, s)) {
    return FRACTION_MAP[s];
  }
  const mixedSpace = s.match(/^(\d+)\s+(1\/2|1\/4|3\/4)$/);
  if (mixedSpace) {
    const whole = mixedSpace[1] === '0' ? '' : mixedSpace[1];
    return `${whole}${FRACTION_MAP[mixedSpace[2]]}`;
  }
  const mixedDecimal = s.match(/^(\d+)\.(5|25|75)$/);
  if (mixedDecimal) {
    const whole = mixedDecimal[1] === '0' ? '' : mixedDecimal[1];
    return `${whole}${DECIMAL_FRACTION_SUFFIX[mixedDecimal[2]]}`;
  }
  return s;
};

export const getDoseUnitDisplay = (med) => {
  const unit = String(med?.dose_unit || '').trim();
  if (!unit) return '';
  const qty = formatDoseQuantity(med?.dosage);
  return qty ? `${qty} ${unit}` : unit;
};

export const parseDefaultDosage = (raw, medicineType) => {
  const fallbackUnit = getDefaultDoseUnit(medicineType);
  const text = String(raw ?? '').trim();
  if (!text) return { dosage: '', dose_unit: fallbackUnit };

  const match = text.match(/^\s*(\d+(?:[./]\d+)?|½|¼|¾)\s*([A-Za-z]+)?/);
  if (!match) return { dosage: '', dose_unit: fallbackUnit };

  const qty = match[1];
  const word = match[2] ? match[2].toLowerCase() : '';
  if (!word) {
    return { dosage: qty, dose_unit: fallbackUnit };
  }

  const canonical = DOSE_UNIT_ALIASES[word];
  if (!canonical) {
    return { dosage: '', dose_unit: fallbackUnit };
  }

  const allowed = getDoseUnitOptions(medicineType);
  return {
    dosage: qty,
    dose_unit: allowed.includes(canonical) ? canonical : '',
  };
};

export const FOOD_RELATION_LABELS = {
  beforeFood: { hi: 'खाने से पहले', en: 'Before Food' },
  afterFood:  { hi: 'खाने के बाद',  en: 'After Food'  },
  withFood:   { hi: 'खाने के साथ',  en: 'With Food'   },
  noRelation: { hi: 'कभी भी',        en: 'Any time'    },
};

export const normalizeFoodRelationKey = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (Object.prototype.hasOwnProperty.call(FOOD_RELATION_LABELS, raw)) {
    return raw;
  }
  const lower = raw.toLowerCase();
  if (lower.includes('before')) return 'beforeFood';
  if (lower.includes('with')) return 'withFood';
  if (lower.includes('no') || lower.includes('any')) return 'noRelation';
  if (lower.includes('after')) return 'afterFood';
  return null;
};

export const formatFoodRelationHtml = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const key = normalizeFoodRelationKey(raw);
  if (key) {
    const { hi, en } = FOOD_RELATION_LABELS[key];
    return `<div>${hi}</div><div class="med-sub">${en}</div>`;
  }
  return raw;
};

const ALLOWED_TIMING_SLOTS = ['morning', 'afternoon', 'evening', 'night'];
const DEFAULT_TIMING_SLOTS = ['morning', 'afternoon', 'night'];
const TIMING_DISPLAY_LABELS = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
};

export const normalizeTimingList = (timing) => {
  if (!timing) return [];
  let items = [];
  if (Array.isArray(timing)) {
    items = timing;
  } else if (typeof timing === 'string') {
    const trimmed = timing.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return normalizeTimingList(JSON.parse(trimmed));
      } catch {
        // fall back to delimiter split
      }
    }
    items = trimmed.split(/[,\s·]+/);
  } else if (typeof timing === 'object') {
    items = Object.entries(timing)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([slot]) => slot);
  }
  const normalizedSet = new Set(
    items.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean)
  );
  return ALLOWED_TIMING_SLOTS.filter((slot) => normalizedSet.has(slot));
};

export const resolveTimingSlots = (configured, medications = []) => {
  let rawConfigured = configured;
  if (typeof rawConfigured === 'string') {
    try {
      rawConfigured = JSON.parse(rawConfigured);
    } catch {
      rawConfigured = [];
    }
  }
  const configuredSet = new Set(
    Array.isArray(rawConfigured)
      ? rawConfigured.map((s) => String(s || '').trim().toLowerCase())
      : []
  );
  let base = ALLOWED_TIMING_SLOTS.filter((slot) => configuredSet.has(slot));
  if (base.length === 0) {
    base = DEFAULT_TIMING_SLOTS;
  }
  const usedSet = new Set(base);
  if (Array.isArray(medications)) {
    medications.forEach((med) => {
      normalizeTimingList(med?.timing).forEach((slot) => usedSet.add(slot));
    });
  }
  return ALLOWED_TIMING_SLOTS.filter((slot) => usedSet.has(slot));
};

// [DOSE-UNIT-2] Pattern helpers
export const CUSTOM_PATTERN_OPTION = '__other__';

export const isValidPattern = (p) => {
  const s = String(p ?? '').trim();
  return /^[01](-[01]){1,3}$/.test(s) && s.includes('1');
};

export const timingToPattern = (timing, slots) => {
  const activeSlots = Array.isArray(slots) && slots.length > 0 ? slots : DEFAULT_TIMING_SLOTS;
  const list = normalizeTimingList(timing);
  if (list.length === 0) return '';
  return activeSlots.map((slot) => (list.includes(slot) ? '1' : '0')).join('-');
};

export const patternToTiming = (pattern, slots) => {
  const activeSlots = Array.isArray(slots) && slots.length > 0 ? slots : DEFAULT_TIMING_SLOTS;
  const parts = String(pattern ?? '').trim().split('-');
  return activeSlots.filter((_, idx) => parts[idx] === '1');
};

export const getPatternOptions = (slots) => {
  const activeSlots = Array.isArray(slots) && slots.length > 0 ? slots : DEFAULT_TIMING_SLOTS;
  const results = [];
  const combine = (startIdx, targetSize, current) => {
    if (current.length === targetSize) {
      const value = activeSlots.map((slot) => (current.includes(slot) ? '1' : '0')).join('-');
      const labels = current.map((slot) => TIMING_DISPLAY_LABELS[slot]).filter(Boolean).join(' · ');
      results.push({
        value,
        timing: [...current],
        label: `${value} (${labels})`,
      });
      return;
    }
    for (let i = startIdx; i <= activeSlots.length - (targetSize - current.length); i += 1) {
      current.push(activeSlots[i]);
      combine(i + 1, targetSize, current);
      current.pop();
    }
  };
  for (let size = 1; size <= activeSlots.length; size += 1) {
    combine(0, size, []);
  }
  return results;
};

export const getFrequencyDisplay = (med, slots) => {
  const freq = String(med?.frequency || '').trim();
  if (/^stat(?:\b|\s*\()/i.test(freq)) {
    return { main: 'STAT', sub: '' };
  }
  if (/^sos(?:\b|\s*\()/i.test(freq)) {
    return { main: 'SOS', sub: '' };
  }
  if (/^\d(\s*-\s*\d){1,3}$/.test(freq)) {
    return { main: freq.replace(/\s+/g, ''), sub: '' };
  }
  const timing = normalizeTimingList(med?.timing);
  if (!freq || /^daily$/i.test(freq)) {
    // [DOSE-UNIT-2] Prefer stored pattern snapshot (standard or custom); otherwise compute from timing + slots
    const storedPattern = String(med?.pattern ?? '').trim();
    if (storedPattern && storedPattern !== CUSTOM_PATTERN_OPTION) {
      return { main: storedPattern, sub: '' };
    }
    const computed = timingToPattern(timing, slots);
    if (!computed) {
      return { main: '', sub: '' };
    }
    return { main: computed, sub: '' };
  }
  const sub = timing.map((slot) => TIMING_DISPLAY_LABELS[slot]).filter(Boolean).join(' · ');
  return { main: freq, sub };
};

export const getSpecialInstructionLines = (med, instructionText) => {
  const lines = [];
  const freq = String(med?.frequency || '').trim();
  if (/^stat(?:\b|\s*\()/i.test(freq)) {
    lines.push('Give immediately (one-time dose)');
  } else if (/^sos(?:\b|\s*\()/i.test(freq)) {
    const reason = String(med?.sos_reason || '').trim();
    if (reason) lines.push(`For ${reason}`);
    const minInterval = String(med?.minimum_interval ?? '').trim();
    if (minInterval) {
      const unit = String(med?.minimum_interval_unit || 'Hours').trim();
      lines.push(`Min interval ${minInterval} ${unit}`);
    }
    const maxPerDay = String(med?.maximum_dose_per_day ?? '').trim();
    if (maxPerDay) lines.push(`Max ${maxPerDay}/day`);
  }
  const inst = String(instructionText ?? '').trim();
  if (inst) lines.push(inst);
  return lines;
};

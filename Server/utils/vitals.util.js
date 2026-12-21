/**
 * Centralized clinical vitals normalization and critical-threshold evaluator.
 * Single source of truth used across patient listing, detail views, stats, and dedicated vitals routes.
 */

const CRITICAL_VITAL_THRESHOLDS = Object.freeze({
  bp: {
    label: 'Blood Pressure',
    systolicHigh: 160,
    systolicLow: 85,
    diastolicHigh: 100,
    diastolicLow: 50,
    unit: 'mmHg',
  },
  spo2: {
    label: 'SpO2',
    low: 92,
    unit: '%',
  },
  temperature: {
    label: 'Temperature',
    high: 102,
    low: 95,
    unit: '°F',
  },
  sugar: {
    label: 'Blood Sugar',
    high: 250,
    low: 60,
    unit: 'mg/dL',
  },
  pulse_rate: {
    label: 'Pulse Rate',
    high: 130,
    low: 45,
    unit: 'bpm',
  },
});

function parseJsonObjectSafe(value) {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || trimmed === '{}') return {};
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function parseNumericVital(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number.parseFloat(String(value).trim());
  return Number.isFinite(num) ? num : null;
}

/**
 * Resolves unified vital fields from top-level patient fields, consultation `vitals` JSON,
 * `latest_vitals`, and `birth_history.vitals`.
 */
function extractPatientVitals(record = {}) {
  if (!record || typeof record !== 'object') return {};

  const directVitals = parseJsonObjectSafe(record.vitals);
  const latestVitals = parseJsonObjectSafe(record.latest_vitals);
  const birthHistory = parseJsonObjectSafe(record.birth_history);
  const bhVitals = parseJsonObjectSafe(birthHistory.vitals);

  const pick = (key) => {
    const candidates = [record[key], directVitals[key], latestVitals[key], bhVitals[key]];
    for (const val of candidates) {
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        return val;
      }
    }
    return null;
  };

  return {
    bp: pick('bp'),
    spo2: pick('spo2'),
    temperature: pick('temperature'),
    pulse_rate: pick('pulse_rate'),
    sugar: pick('sugar'),
    weight: pick('weight'),
    height: pick('height') ?? (record.height_cm !== null && record.height_cm !== undefined ? String(record.height_cm) : null),
    bmi: pick('bmi'),
  };
}

/**
 * Evaluates whether a patient's vitals are Pending, Stable, or Critical.
 * Returns normalized status, label, boolean flag, and structured critical reasons.
 */
function evaluateCriticalVitals(record) {
  if (!record) {
    return {
      vitals_status: 'pending',
      vitals_label: 'Pending',
      is_critical: false,
      critical_reasons: [],
    };
  }

  const v = extractPatientVitals(record);
  const bpRaw = v.bp !== null && v.bp !== undefined ? String(v.bp).trim() : '';
  const spo2 = parseNumericVital(v.spo2);
  const temp = parseNumericVital(v.temperature);
  const pulse = parseNumericVital(v.pulse_rate);
  const sugar = parseNumericVital(v.sugar);
  const weightRaw = v.weight !== null && v.weight !== undefined ? String(v.weight).trim() : '';

  const hasAnyVitals = Boolean(
    bpRaw ||
    spo2 !== null ||
    temp !== null ||
    pulse !== null ||
    sugar !== null ||
    weightRaw
  );

  if (!hasAnyVitals) {
    return {
      vitals_status: 'pending',
      vitals_label: 'Pending',
      is_critical: false,
      critical_reasons: [],
    };
  }

  const criticalReasons = [];

  if (bpRaw) {
    const nums = (bpRaw.match(/\d+/g) || [])
      .map((n) => Number.parseInt(n, 10))
      .filter((n) => Number.isFinite(n));
    if (nums.length > 0) {
      const sys = nums[0];
      const dia = nums[1] ?? 80;
      const { systolicHigh, systolicLow, diastolicHigh, diastolicLow } = CRITICAL_VITAL_THRESHOLDS.bp;
      if (sys >= systolicHigh || sys <= systolicLow || dia >= diastolicHigh || dia <= diastolicLow) {
        criticalReasons.push(`Critical BP (${sys}/${dia} mmHg)`);
      }
    }
  }

  if (spo2 !== null && spo2 < CRITICAL_VITAL_THRESHOLDS.spo2.low) {
    criticalReasons.push(`Low SpO2 (${spo2}%)`);
  }

  if (temp !== null && (temp >= CRITICAL_VITAL_THRESHOLDS.temperature.high || temp <= CRITICAL_VITAL_THRESHOLDS.temperature.low)) {
    criticalReasons.push(`Critical Temp (${temp}°F)`);
  }

  if (sugar !== null && (sugar >= CRITICAL_VITAL_THRESHOLDS.sugar.high || sugar <= CRITICAL_VITAL_THRESHOLDS.sugar.low)) {
    criticalReasons.push(`Critical Sugar (${sugar} mg/dL)`);
  }

  if (pulse !== null && (pulse >= CRITICAL_VITAL_THRESHOLDS.pulse_rate.high || pulse <= CRITICAL_VITAL_THRESHOLDS.pulse_rate.low)) {
    criticalReasons.push(`Critical Pulse (${pulse} bpm)`);
  }

  const isCritical = criticalReasons.length > 0;
  return {
    vitals_status: isCritical ? 'critical' : 'stable',
    vitals_label: isCritical ? 'Critical' : 'Stable',
    is_critical: isCritical,
    critical_reasons: criticalReasons,
  };
}

const VALID_VITAL_STATUSES = Object.freeze(['normal', 'urgent', 'critical']);

/**
 * Normalizes a triage/queue vital status value to one of 'normal', 'urgent', or 'critical'.
 */
function normalizeVitalStatus(value) {
  if (typeof value !== 'string') return 'normal';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'critical') return 'critical';
  if (normalized === 'urgent' || normalized === 'priority' || normalized === 'high') return 'urgent';
  return 'normal';
}

/**
 * Maps vital_status to a numeric queue priority rank (lower runs earlier).
 */
function getVitalStatusPriorityRank(value) {
  const status = normalizeVitalStatus(value);
  if (status === 'critical') return 0;
  if (status === 'urgent') return 1;
  return 2;
}

/**
 * Resolves the effective stored vital_status ('normal' | 'urgent' | 'critical')
 * combining automatic clinical critical detection with explicit receptionist triage priority.
 */
function resolveEffectiveVitalStatus(record, requestedStatus = null) {
  const evaluation = evaluateCriticalVitals(record);
  if (evaluation.is_critical) {
    return 'critical';
  }
  const candidate = requestedStatus !== null && requestedStatus !== undefined && requestedStatus !== ''
    ? requestedStatus
    : record?.vital_status;
  return normalizeVitalStatus(candidate);
}

/**
 * Returns a patient object enriched with backend-computed vital status fields
 * alongside persisted triage/queue priority (`vital_status`).
 */
function attachCriticalVitalsStatus(patient) {
  if (!patient || typeof patient !== 'object') return patient;
  const evaluation = evaluateCriticalVitals(patient);
  const storedStatus = normalizeVitalStatus(patient.vital_status);
  const effectiveVitalStatus = evaluation.is_critical ? 'critical' : storedStatus;
  const isCritical = evaluation.is_critical || effectiveVitalStatus === 'critical';
  const criticalReasons = evaluation.critical_reasons.length > 0
    ? evaluation.critical_reasons
    : (isCritical ? ['Marked Critical by Receptionist'] : []);

  return {
    ...patient,
    ...evaluation,
    vital_status: effectiveVitalStatus,
    queue_priority_rank: getVitalStatusPriorityRank(effectiveVitalStatus),
    is_critical: isCritical,
    vitals_status: isCritical ? 'critical' : evaluation.vitals_status,
    vitals_label: isCritical ? 'Critical' : evaluation.vitals_label,
    critical_reasons: criticalReasons,
  };
}

module.exports = {
  CRITICAL_VITAL_THRESHOLDS,
  VALID_VITAL_STATUSES,
  parseJsonObjectSafe,
  parseNumericVital,
  extractPatientVitals,
  evaluateCriticalVitals,
  normalizeVitalStatus,
  getVitalStatusPriorityRank,
  resolveEffectiveVitalStatus,
  attachCriticalVitalsStatus,
};

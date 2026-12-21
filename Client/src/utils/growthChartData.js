/**
 * WHO Child Growth Standards — Head Circumference-for-age (0 to 60 months)
 * Source: WHO Multicentre Growth Reference Study (MGRS)
 * 
 * Formula:
 * Since L = 1 for all WHO HC data:
 *   Z-score: Z = (measured_cm / M - 1) / S
 *   Curve value at Z: value = M * (1 + S * Z)
 */

export const BOYS_LMS = [
  { month: 0,  L: 1, M: 34.4618, S: 0.03686 },
  { month: 1,  L: 1, M: 37.2759, S: 0.03133 },
  { month: 2,  L: 1, M: 39.1285, S: 0.02997 },
  { month: 3,  L: 1, M: 40.5135, S: 0.02918 },
  { month: 4,  L: 1, M: 41.6317, S: 0.02868 },
  { month: 5,  L: 1, M: 42.5576, S: 0.02837 },
  { month: 6,  L: 1, M: 43.3306, S: 0.02817 },
  { month: 7,  L: 1, M: 43.9803, S: 0.02804 },
  { month: 8,  L: 1, M: 44.5300, S: 0.02796 },
  { month: 9,  L: 1, M: 44.9998, S: 0.02792 },
  { month: 10, L: 1, M: 45.4051, S: 0.02790 },
  { month: 11, L: 1, M: 45.7573, S: 0.02789 },
  { month: 12, L: 1, M: 46.0661, S: 0.02789 },
  { month: 13, L: 1, M: 46.3395, S: 0.02789 },
  { month: 14, L: 1, M: 46.5844, S: 0.02791 },
  { month: 15, L: 1, M: 46.8060, S: 0.02792 },
  { month: 16, L: 1, M: 47.0088, S: 0.02795 },
  { month: 17, L: 1, M: 47.1962, S: 0.02797 },
  { month: 18, L: 1, M: 47.3711, S: 0.02800 },
  { month: 19, L: 1, M: 47.5357, S: 0.02803 },
  { month: 20, L: 1, M: 47.6919, S: 0.02806 },
  { month: 21, L: 1, M: 47.8408, S: 0.02810 },
  { month: 22, L: 1, M: 47.9833, S: 0.02813 },
  { month: 23, L: 1, M: 48.1201, S: 0.02817 },
  { month: 24, L: 1, M: 48.2515, S: 0.02821 },
  { month: 25, L: 1, M: 48.3777, S: 0.02825 },
  { month: 26, L: 1, M: 48.4989, S: 0.02830 },
  { month: 27, L: 1, M: 48.6151, S: 0.02834 },
  { month: 28, L: 1, M: 48.7264, S: 0.02838 },
  { month: 29, L: 1, M: 48.8331, S: 0.02842 },
  { month: 30, L: 1, M: 48.9351, S: 0.02847 },
  { month: 31, L: 1, M: 49.0327, S: 0.02851 },
  { month: 32, L: 1, M: 49.1260, S: 0.02855 },
  { month: 33, L: 1, M: 49.2153, S: 0.02859 },
  { month: 34, L: 1, M: 49.3007, S: 0.02863 },
  { month: 35, L: 1, M: 49.3826, S: 0.02867 },
  { month: 36, L: 1, M: 49.4612, S: 0.02871 },
  { month: 37, L: 1, M: 49.5367, S: 0.02875 },
  { month: 38, L: 1, M: 49.6093, S: 0.02878 },
  { month: 39, L: 1, M: 49.6791, S: 0.02882 },
  { month: 40, L: 1, M: 49.7465, S: 0.02886 },
  { month: 41, L: 1, M: 49.8116, S: 0.02889 },
  { month: 42, L: 1, M: 49.8745, S: 0.02893 },
  { month: 43, L: 1, M: 49.9354, S: 0.02896 },
  { month: 44, L: 1, M: 49.9942, S: 0.02899 },
  { month: 45, L: 1, M: 50.0512, S: 0.02903 },
  { month: 46, L: 1, M: 50.1064, S: 0.02906 },
  { month: 47, L: 1, M: 50.1598, S: 0.02909 },
  { month: 48, L: 1, M: 50.2115, S: 0.02912 },
  { month: 49, L: 1, M: 50.2617, S: 0.02915 },
  { month: 50, L: 1, M: 50.3105, S: 0.02918 },
  { month: 51, L: 1, M: 50.3578, S: 0.02921 },
  { month: 52, L: 1, M: 50.4039, S: 0.02924 },
  { month: 53, L: 1, M: 50.4488, S: 0.02927 },
  { month: 54, L: 1, M: 50.4926, S: 0.02929 },
  { month: 55, L: 1, M: 50.5354, S: 0.02932 },
  { month: 56, L: 1, M: 50.5772, S: 0.02935 },
  { month: 57, L: 1, M: 50.6183, S: 0.02938 },
  { month: 58, L: 1, M: 50.6587, S: 0.02940 },
  { month: 59, L: 1, M: 50.6984, S: 0.02943 },
  { month: 60, L: 1, M: 50.7375, S: 0.02946 }
];

export const GIRLS_LMS = [
  { month: 0,  L: 1, M: 33.8787, S: 0.03496 },
  { month: 1,  L: 1, M: 36.5463, S: 0.03210 },
  { month: 2,  L: 1, M: 38.2521, S: 0.03168 },
  { month: 3,  L: 1, M: 39.5328, S: 0.03140 },
  { month: 4,  L: 1, M: 40.5817, S: 0.03119 },
  { month: 5,  L: 1, M: 41.4590, S: 0.03102 },
  { month: 6,  L: 1, M: 42.1995, S: 0.03087 },
  { month: 7,  L: 1, M: 42.8290, S: 0.03075 },
  { month: 8,  L: 1, M: 43.3671, S: 0.03063 },
  { month: 9,  L: 1, M: 43.8300, S: 0.03053 },
  { month: 10, L: 1, M: 44.2319, S: 0.03044 },
  { month: 11, L: 1, M: 44.5844, S: 0.03035 },
  { month: 12, L: 1, M: 44.8965, S: 0.03027 },
  { month: 13, L: 1, M: 45.1752, S: 0.03019 },
  { month: 14, L: 1, M: 45.4265, S: 0.03012 },
  { month: 15, L: 1, M: 45.6551, S: 0.03006 },
  { month: 16, L: 1, M: 45.8650, S: 0.02999 },
  { month: 17, L: 1, M: 46.0598, S: 0.02993 },
  { month: 18, L: 1, M: 46.2424, S: 0.02987 },
  { month: 19, L: 1, M: 46.4152, S: 0.02982 },
  { month: 20, L: 1, M: 46.5801, S: 0.02977 },
  { month: 21, L: 1, M: 46.7384, S: 0.02972 },
  { month: 22, L: 1, M: 46.8913, S: 0.02967 },
  { month: 23, L: 1, M: 47.0391, S: 0.02962 },
  { month: 24, L: 1, M: 47.1822, S: 0.02957 },
  { month: 25, L: 1, M: 47.3204, S: 0.02953 },
  { month: 26, L: 1, M: 47.4536, S: 0.02949 },
  { month: 27, L: 1, M: 47.5817, S: 0.02945 },
  { month: 28, L: 1, M: 47.7045, S: 0.02941 },
  { month: 29, L: 1, M: 47.8219, S: 0.02937 },
  { month: 30, L: 1, M: 47.9340, S: 0.02933 },
  { month: 31, L: 1, M: 48.0410, S: 0.02929 },
  { month: 32, L: 1, M: 48.1432, S: 0.02926 },
  { month: 33, L: 1, M: 48.2408, S: 0.02922 },
  { month: 34, L: 1, M: 48.3343, S: 0.02919 },
  { month: 35, L: 1, M: 48.4239, S: 0.02915 },
  { month: 36, L: 1, M: 48.5099, S: 0.02912 },
  { month: 37, L: 1, M: 48.5926, S: 0.02909 },
  { month: 38, L: 1, M: 48.6722, S: 0.02906 },
  { month: 39, L: 1, M: 48.7489, S: 0.02903 },
  { month: 40, L: 1, M: 48.8228, S: 0.02900 },
  { month: 41, L: 1, M: 48.8941, S: 0.02897 },
  { month: 42, L: 1, M: 48.9629, S: 0.02894 },
  { month: 43, L: 1, M: 49.0294, S: 0.02891 },
  { month: 44, L: 1, M: 49.0937, S: 0.02888 },
  { month: 45, L: 1, M: 49.1560, S: 0.02886 },
  { month: 46, L: 1, M: 49.2164, S: 0.02883 },
  { month: 47, L: 1, M: 49.2751, S: 0.02880 },
  { month: 48, L: 1, M: 49.3321, S: 0.02878 },
  { month: 49, L: 1, M: 49.3877, S: 0.02875 },
  { month: 50, L: 1, M: 49.4419, S: 0.02873 },
  { month: 51, L: 1, M: 49.4947, S: 0.02870 },
  { month: 52, L: 1, M: 49.5464, S: 0.02868 },
  { month: 53, L: 1, M: 49.5969, S: 0.02865 },
  { month: 54, L: 1, M: 49.6464, S: 0.02863 },
  { month: 55, L: 1, M: 49.6947, S: 0.02861 },
  { month: 56, L: 1, M: 49.7421, S: 0.02859 },
  { month: 57, L: 1, M: 49.7885, S: 0.02856 },
  { month: 58, L: 1, M: 49.8341, S: 0.02854 },
  { month: 59, L: 1, M: 49.8789, S: 0.02852 },
  { month: 60, L: 1, M: 49.9229, S: 0.02850 }
];

/**
 * Linearly interpolate between two LMS rows.
 */
const interpolateLMS = (row0, row1, t) => ({
  L: row0.L + (row1.L - row0.L) * t,
  M: row0.M + (row1.M - row0.M) * t,
  S: row0.S + (row1.S - row0.S) * t
});

/**
 * Calculate fractional age in months from date of birth.
 * @param {string|Date} dob 
 * @param {Date} [referenceDate] 
 * @returns {number|null} Exact floating-point months
 */
export const getExactAgeInMonths = (dob, referenceDate = new Date()) => {
  if (!dob) return null;
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return null;
  const diffMs = referenceDate.getTime() - birth.getTime();
  if (diffMs < 0) return 0;
  // Average month = 365.25 / 12 = 30.4375 days
  return diffMs / (1000 * 60 * 60 * 24 * (365.25 / 12));
};

/**
 * Format age into human-readable years and months.
 * @param {string|Date} dob 
 * @param {Date} [referenceDate] 
 * @returns {string} e.g. "1 yr 4 mos", "6 mos", "< 1 mo"
 */
export const getAgeFormatted = (dob, referenceDate = new Date()) => {
  const exactMonths = getExactAgeInMonths(dob, referenceDate);
  if (exactMonths === null) return '—';
  
  const totalMonths = Math.floor(exactMonths);
  const years = Math.floor(totalMonths / 12);
  const remainingMonths = totalMonths % 12;

  if (years === 0 && remainingMonths === 0) {
    const days = Math.floor((referenceDate.getTime() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24));
    return days <= 0 ? 'Newborn' : `${days} d`;
  }
  if (years === 0) return `${remainingMonths} mo${remainingMonths > 1 ? 's' : ''}`;
  if (remainingMonths === 0) return `${years} yr${years > 1 ? 's' : ''}`;
  return `${years}y ${remainingMonths}m`;
};

/**
 * Calculate WHO Z-score for Head Circumference.
 * @param {string} gender 'male', 'female', 'boy', 'girl'
 * @param {string|Date} dob Date of birth
 * @param {number} measuredCm Head circumference in cm
 * @param {Date} [referenceDate] 
 * @returns {{ zScore: number|null, ageMonths: number|null, isOutOfRange: boolean, median: number|null }}
 */
export const calculateHCZScore = (gender, dob, measuredCm, referenceDate = new Date()) => {
  if (!dob || !measuredCm || !gender) {
    return { zScore: null, ageMonths: null, isOutOfRange: false, median: null };
  }

  const exactMonths = getExactAgeInMonths(dob, referenceDate);
  if (exactMonths === null) {
    return { zScore: null, ageMonths: null, isOutOfRange: false, median: null };
  }

  const completedMonths = Math.floor(exactMonths);
  if (completedMonths > 60) {
    return { zScore: null, ageMonths: exactMonths, isOutOfRange: true, median: null };
  }

  const isBoy = (gender + '').toLowerCase().startsWith('m') || (gender + '').toLowerCase().startsWith('b');
  const table = isBoy ? BOYS_LMS : GIRLS_LMS;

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
  const z = (measuredCm / lms.M - 1) / lms.S;

  return {
    zScore: Math.round(z * 100) / 100, // 2 decimals for display
    ageMonths: exactMonths,
    isOutOfRange: false,
    median: Math.round(lms.M * 10) / 10
  };
};

/**
 * Approximate normal CDF (percentile calculation from Z-score).
 * @param {number} z 
 * @returns {string} e.g. "50.0th", "97.7th", "< 0.1st"
 */
export const getPercentile = (z) => {
  if (z === null || z === undefined || isNaN(z)) return '—';
  if (z < -3.5) return '< 0.1st';
  if (z > 3.5) return '> 99.9th';

  // Abramowitz and Stegun approximation (formula 7.1.26)
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.sqrt(2.0);
  const p = 0.3275911;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;

  const t = 1.0 / (1.0 + p * x);
  const erf = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  const cdf = 0.5 * (1.0 + sign * erf);
  const pct = Math.round(cdf * 1000) / 10;

  // Suffix formatting
  const lastDigit = Math.floor(pct) % 10;
  let suffix = 'th';
  if (lastDigit === 1 && Math.floor(pct) !== 11) suffix = 'st';
  else if (lastDigit === 2 && Math.floor(pct) !== 12) suffix = 'nd';
  else if (lastDigit === 3 && Math.floor(pct) !== 13) suffix = 'rd';

  return `${pct.toFixed(1)}${suffix}`;
};

/**
 * Get clinical classification and neurological recommendations based on WHO Z-Score.
 * @param {number} zScore 
 * @returns {object}
 */
export const getClinicalInterpretation = (zScore, isOutOfRange = false) => {
  if (isOutOfRange) {
    return {
      classification: 'Age > 5 Years (Out of WHO Standard)',
      severity: 'info',
      badgeColor: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800',
      dotColor: '#8b5cf6',
      shortLabel: 'Out of Range (> 5y)',
      advice: 'The WHO Child Growth Standards specifically cover ages 0 to 60 months (0 to 5 years). For children older than 5 years, CDC or Indian Academy of Pediatrics (IAP) charts are typically used.'
    };
  }

  if (zScore === null || zScore === undefined || isNaN(zScore)) {
    return {
      classification: 'Measurement Pending',
      severity: 'none',
      badgeColor: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700',
      dotColor: '#94a3b8',
      shortLabel: 'Pending',
      advice: 'Enter head circumference and date of birth to plot on the WHO Growth Chart.'
    };
  }

  if (zScore < -3) {
    return {
      classification: 'Severe Microcephaly (< -3 SD)',
      severity: 'critical',
      badgeColor: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      dotColor: '#ef4444',
      shortLabel: 'Severe Microcephaly',
      advice: 'Head circumference is severely below normal (< 0.1st percentile). Thorough neurological evaluation, neuroimaging (USG/MRI), TORCH screening, and genetic consultation recommended.'
    };
  }

  if (zScore < -2) {
    return {
      classification: 'Microcephaly (-2 to -3 SD)',
      severity: 'warning',
      badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      dotColor: '#f59e0b',
      shortLabel: 'Microcephaly',
      advice: 'Head circumference is below -2 SD (2.3rd percentile). Monitor head trajectory closely, assess developmental milestones, cranial sutures, and familial head size.'
    };
  }

  if (zScore > 3) {
    return {
      classification: 'Severe Macrocephaly (> +3 SD)',
      severity: 'critical',
      badgeColor: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      dotColor: '#ef4444',
      shortLabel: 'Severe Macrocephaly',
      advice: 'Head circumference is markedly elevated (> 99.9th percentile). Urgent neuro-imaging (cranial USG / Brain MRI) indicated to evaluate for hydrocephalus or intracranial mass.'
    };
  }

  if (zScore > 2) {
    return {
      classification: 'Macrocephaly (+2 to +3 SD)',
      severity: 'warning',
      badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      dotColor: '#f59e0b',
      shortLabel: 'Macrocephaly',
      advice: 'Head circumference is above +2 SD (97.7th percentile). Check anterior fontanelle tension, measure parental head sizes (benign familial macrocephaly), and monitor velocity.'
    };
  }

  return {
    classification: 'Normal Head Circumference (±2 SD)',
    severity: 'normal',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    dotColor: '#10b981',
    shortLabel: 'Normal',
    advice: 'Head circumference falls within normal WHO reference standards (-2 SD to +2 SD, 2.3rd to 97.7th percentile).'
  };
};

/**
 * Generate 61 chart dataset points (month 0 to 60) for Recharts.
 * Calculates exact cm values for 7 standard deviation curves:
 *   -3 SD, -2 SD, -1 SD, 0 SD (Median), +1 SD, +2 SD, +3 SD.
 * @param {string} gender 
 * @returns {Array<object>}
 */
export const generateWHOChartData = (gender = 'male') => {
  const isBoy = (gender + '').toLowerCase().startsWith('m') || (gender + '').toLowerCase().startsWith('b');
  const table = isBoy ? BOYS_LMS : GIRLS_LMS;

  return table.map(row => {
    const { month, M, S } = row;

    const round2 = (v) => Math.round(v * 100) / 100;

    return {
      month,
      label: month % 12 === 0 && month > 0 
        ? `${month / 12}y` 
        : `${month}m`,
      // 7 Reference Curves (Formula: value = M * (1 + S * Z))
      zm3: round2(M * (1 + S * -3)), // -3 SD (Red)
      zm2: round2(M * (1 + S * -2)), // -2 SD (Amber / Microcephaly threshold)
      zm1: round2(M * (1 + S * -1)), // -1 SD (Muted)
      z0:  round2(M),                // 0 SD / Median (Emerald)
      zp1: round2(M * (1 + S * 1)),  // +1 SD (Muted)
      zp2: round2(M * (1 + S * 2)),  // +2 SD (Amber / Macrocephaly threshold)
      zp3: round2(M * (1 + S * 3))   // +3 SD (Red)
    };
  });
};

/**
 * Format which WHO SD reference line / band a Z-score falls into.
 * @param {number|null} zScore
 * @returns {string|null}
 */
export const getHCSDBandLabel = (zScore) => {
  if (zScore === null || zScore === undefined || Number.isNaN(Number(zScore))) return null;
  const z = Number(zScore);
  if (z < -3) return '< -3 SD';
  if (z > 3) return '> +3 SD';
  const rounded = Math.round(z);
  if (Math.abs(z - rounded) < 0.05) {
    if (rounded === 0) return 'Median';
    return `${rounded > 0 ? '+' : ''}${rounded} SD`;
  }
  if (z > 2) return '+2 to +3 SD';
  if (z > 1) return '+1 to +2 SD';
  if (z > 0) return '0 to +1 SD';
  if (z > -1) return '0 to -1 SD';
  if (z > -2) return '-1 to -2 SD';
  return '-2 to -3 SD';
};

/**
 * Resolve head circumference value + WHO SD band label for cards and print templates.
 * @param {object} patient
 * @param {object} vitals
 * @returns {{ value: number|null, bandLabel: string|null, text: string|null, color: string|null }}
 */
export const getPatientHCDisplay = (patient, vitals = {}) => {
  const raw = vitals?.head_circumference_cm ?? patient?.head_circumference_cm;
  if (raw === null || raw === undefined || raw === '') {
    return { value: null, bandLabel: null, text: null, color: null };
  }
  const hcNum = parseFloat(raw);
  if (Number.isNaN(hcNum)) {
    return { value: null, bandLabel: null, text: null, color: null };
  }

  let zScore = null;
  if (patient?.hc_z_score !== null && patient?.hc_z_score !== undefined && patient?.hc_z_score !== '') {
    const parsedZ = parseFloat(patient.hc_z_score);
    if (!Number.isNaN(parsedZ)) zScore = parsedZ;
  } else if (patient?.date_of_birth) {
    const calc = calculateHCZScore(patient?.gender || 'male', patient.date_of_birth, hcNum);
    if (!calc.isOutOfRange && calc.zScore !== null) {
      zScore = calc.zScore;
    }
  }

  const bandLabel = getHCSDBandLabel(zScore);
  const color = bandLabel ? getClinicalInterpretation(zScore, false).dotColor : null;
  return {
    value: hcNum,
    bandLabel,
    text: bandLabel ? `${hcNum} cm (${bandLabel})` : `${hcNum} cm`,
    color
  };
};

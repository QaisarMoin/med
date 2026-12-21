import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Pill, Plus, X, Clock, Utensils, Search, History, Sparkles, Trash2, Ban, RotateCcw, Pencil } from 'lucide-react';
import toast from 'react-hot-toast';
import { clinicSettingsAPI, clinicProfileAPI } from '../../services/api';
import MedicineFormModal from '../common/MedicineFormModal';
import {
  EMPTY_MEDICINE_FORM,
  MEDICINE_TYPES,
  resolveMedicinePayload,
  getMedicineIdentityKey,
  mapFoodRelationToForm,
  formatFoodRelationLabel,
} from '../../utils/medicineCatalog.util';
// [DOSE-UNIT] [DOSE-UNIT-2]
import {
  getDoseUnitOptions,
  getDefaultDoseUnit,
  sanitizeDosageInput,
  parseDefaultDosage,
  getPatternOptions,
  timingToPattern,
  patternToTiming,
  resolveTimingSlots,
  getFieldRules,
  getDefaultRoute,
  CUSTOM_PATTERN_OPTION,
} from '../../utils/medicationFormat.util';

const MEDICINE_TYPE_SHORT = {
  Tablet: 'TAB.', Syrup: 'SYP.', Injection: 'INJ.', Capsule: 'CAP.', Cream: 'CRM.',
  Ointment: 'OINT.', Drops: 'DROP.', Powder: 'POW.', Inhaler: 'INH.', Other: 'OTHER'
};
const MEDICATION_ROUTES = ['Oral', 'IV', 'IM', 'SC', 'Topical', 'Inhalation', 'Ophthalmic', 'Otic', 'Nasal', 'Other']; // [DOSE-UNIT-2]
const FREQUENCY_OPTIONS = [
  ['Daily', 'Daily'], ['Weekly', 'Weekly'], ['Fortnightly', 'Fortnightly'], ['Monthly', 'Monthly'],
  ['Weekly Twice', 'Weekly Twice'], ['Weekly Thrice', 'Weekly Thrice'],
  ['STAT', 'STAT (Give Immediately)'], ['SOS', 'SOS (When Required)']
];
const INTERVAL_UNITS = ['Minutes', 'Hours', 'Days'];
const COUNTABLE_DOSE_UNITS = new Set(['Tab', 'Cap', 'Sachet', 'Amp', 'Vial', 'Suppository']);
const DURATION_QUICK_OPTIONS = [
  { value: '3', unit: 'Days', label: '3 Days' },
  { value: '5', unit: 'Days', label: '5 Days' },
  { value: '7', unit: 'Days', label: '7 Days' },
  { value: '10', unit: 'Days', label: '10 Days' },
  { value: '14', unit: 'Days', label: '14 Days' },
  { value: '1', unit: 'Months', label: '1 Month' },
];

const parseNumericDosage = (raw) => {
  const s = String(raw ?? '').trim();
  if (!s) return 0;
  const fracMap = { '½': 0.5, '1/2': 0.5, '¼': 0.25, '1/4': 0.25, '¾': 0.75, '3/4': 0.75 };
  if (Object.prototype.hasOwnProperty.call(fracMap, s)) return fracMap[s];
  const mixedUnicode = s.match(/^(\d+)\s*(½|¼|¾)$/);
  if (mixedUnicode) return Number(mixedUnicode[1]) + fracMap[mixedUnicode[2]];
  const mixedSlash = s.match(/^(\d+)\s+(1\/2|1\/4|3\/4)$/);
  if (mixedSlash) return Number(mixedSlash[1]) + fracMap[mixedSlash[2]];
  const num = Number(s);
  return Number.isFinite(num) && num > 0 ? num : 0;
};

const getFrequencyDailyFactor = (frequency) => {
  const f = String(frequency || 'Daily').trim();
  if (!f || f === 'Daily') return 1;
  if (f === 'Weekly') return 1 / 7;
  if (f === 'Weekly Twice') return 2 / 7;
  if (f === 'Weekly Thrice') return 3 / 7;
  if (f === 'Fortnightly') return 1 / 14;
  if (f === 'Monthly') return 1 / 30;
  return 0;
};

const computeAutoQuantity = (med, slots) => {
  const freq = String(med.frequency || 'Daily').trim();
  if (freq === 'STAT') return '1';
  const unit = String(med.dose_unit || '').trim();
  const qtyRules = getFieldRules(med.medicine_type);
  // Syrup / Drops / Cream / Inhaler etc. are dispensed as 1 bottle / tube / pack by default
  if (!qtyRules.doseUnit || (unit && !COUNTABLE_DOSE_UNITS.has(unit))) return '1';
  if (freq === 'SOS') return '';
  if (!unit) return '';
  const doseNum = parseNumericDosage(med.dosage);
  if (doseNum <= 0) return '';
  const patternStr = String(med.pattern || timingToPattern(med.timing, slots) || '').trim();
  if (!/^\d+(-\d+)+$/.test(patternStr)) return '';
  const dosesPerDay = patternStr.split('-').reduce((sum, part) => sum + (Number(part) || 0), 0);
  if (dosesPerDay <= 0) return '';
  const durRaw = med.duration != null
    ? String(med.duration)
    : (med.durationValue ? `${med.durationValue} ${med.durationUnit || 'Days'}` : String(med.durationRaw || ''));
  const parsedDur = parseDuration(durRaw);
  const durVal = Number(parsedDur.value);
  if (!Number.isFinite(durVal) || durVal <= 0) return '';
  const unitDays = parsedDur.unit === 'Weeks' ? 7 : parsedDur.unit === 'Months' ? 30 : parsedDur.unit === 'Years' ? 365 : 1;
  const totalDays = durVal * unitDays;
  const freqFactor = getFrequencyDailyFactor(freq);
  if (freqFactor <= 0) return '';
  return String(Math.max(1, Math.ceil(doseNum * dosesPerDay * freqFactor * totalDays)));
};

const withSyncedAutoQty = (med, slots) => {
  if (med._qtyManuallyEdited) return med;
  return { ...med, quantity: computeAutoQuantity(med, slots) };
};

const getDosageQuickOptions = (medicineType) => {
  const type = String(medicineType || '').trim();
  if (type === 'Syrup') return ['5', '2.5', '10', '7.5', '15'];
  if (type === 'Drops') return ['1', '2', '3', '4', '5'];
  return ['1', '½', '2', '1½', '3'];
};

const getDefaultDosageValue = (medicineType) =>
  String(medicineType || '').trim() === 'Syrup' ? '5' : '1';

const getDefaultPatternValue = (slots) => {
  const opts = getPatternOptions(slots);
  if (opts.some((o) => o.value === '1-0-1')) return '1-0-1';
  if (opts.some((o) => o.value === '1-0-0-1')) return '1-0-0-1';
  if (opts.some((o) => o.value === '1-1')) return '1-1';
  return opts[0]?.value || '';
};

const createEmptyDraftMedicine = (timingSlots) => ({
  medicine_id: null,
  name: '',
  generic_name: '',
  medicine_type: '',
  strength: '',
  route: 'Oral',
  dosage: '',
  dose_unit: '',
  pattern: '',
  _isCustomPattern: false,
  frequency: 'Daily',
  frequencyManuallyEdited: false,
  timing: [timingSlots[0] || 'morning'],
  foodRelation: 'afterFood',
  durationValue: '',
  durationUnit: 'Days',
  durationRaw: '',
  quantity: '',
  sos_reason: '',
  minimum_interval: '',
  minimum_interval_unit: 'Hours',
  maximum_dose_per_day: '',
  instructions: ''
});

function useAnchorRect(isOpen, selector) {
  const [rect, setRect] = useState(null);

  useLayoutEffect(() => {
    if (!isOpen || !selector) {
      return undefined;
    }
    const measure = () => {
      const el = document.querySelector(selector);
      if (el) {
        setRect(el.getBoundingClientRect());
      }
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [isOpen, selector]);

  return isOpen && selector ? rect : null;
}

function QuickPickDropdown({ rowId, fieldKey, activeQuickPick, options, onSelect }) {
  const isOpen = Boolean(activeQuickPick && activeQuickPick.rowId === rowId && activeQuickPick.field === fieldKey && options.length > 0);
  const selector = isOpen ? `[data-med-row="${rowId}"][data-med-field="${fieldKey}"]` : null;
  const rect = useAnchorRect(isOpen, selector);

  if (!isOpen) return null;

  const list = (
    <ul
      role="listbox"
      aria-label={`${fieldKey} quick options`}
      style={rect ? {
        position: 'fixed',
        top: rect.bottom + 2,
        left: rect.left,
        minWidth: Math.max(140, rect.width),
      } : {
        position: 'fixed',
        top: 0,
        left: 0,
        minWidth: 140,
      }}
      className="z-50 max-h-52 overflow-y-auto bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-700 rounded-lg shadow-lg divide-y divide-gray-100 dark:divide-gray-800"
    >
      {options.map((opt, idx) => {
        const isHighlighted = idx === activeQuickPick.highlightedIdx;
        return (
          <li key={opt.key} role="option" aria-selected={isHighlighted}>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(opt);
              }}
              className={`w-full px-2.5 py-1.5 text-left text-xs transition-colors flex items-center justify-between gap-2 ${
                isHighlighted
                  ? 'bg-indigo-50 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 font-semibold'
                  : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              <span className="truncate">{opt.label}</span>
              {isHighlighted && (
                <span className="text-[10px] text-indigo-500 dark:text-indigo-300 shrink-0">↵</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return typeof document !== 'undefined' ? createPortal(list, document.body) : list;
}

// Added by Qaisar Moin: Hindi Translations for Medications
const TRANSLATIONS = {
  en: {
    title: 'Medications',
    addMedicine: 'Add Medicine',
    addNewMedicine: 'Add New Medicine',
    quickSelect: 'Quick Select',
    medicineName: 'Medicine Name *',
    namePlaceholder: 'e.g., Paracetamol 500mg',
    dosage: 'Dosage *',
    dosagePlaceholder: 'e.g., 1, ½', // [DOSE-UNIT]
    doseUnit: 'Dose Unit', // [DOSE-UNIT]
    dosePattern: 'Dose Pattern', // [DOSE-UNIT-2]
    frequency: 'Frequency',
    frequencyPlaceholder: 'e.g., 1-0-1',
    frequencyManualHint: 'Manual frequency; timing changes will not overwrite it.',
    resetFrequency: 'Use timing automatically',
    legacyDuration: 'Unrecognized duration format. Original value will be preserved:',
    timing: 'Timing',
    morning: 'Morning',
    afternoon: 'Afternoon',
    evening: 'Evening',
    night: 'Night',
    foodRelation: 'Food Relation',
    beforeFood: 'Before Food',
    afterFood: 'After Food',
    withFood: 'With Food',
    noRelation: 'No Food Relation',
    duration: 'Duration *',
    durationPlaceholder: 'e.g., 5 days, 2 weeks',
    instructions: 'Instructions',
    instructionsPlaceholder: 'e.g., Take with plenty of water',
    cancel: 'Cancel',
    noMeds: 'No medications prescribed',
    clickToAdd: 'Click "Add Medicine" to start prescribing',
    moreInstructions: 'Additional instructions',
    alreadyAdded: 'is already in the prescription!',
    fillRequired: 'Please fill medicine name, dosage, dose unit, and duration', // [DOSE-UNIT]
    viewAlternatives: 'View alternatives',
    hideAlternatives: 'Hide alternatives',
    alternativesTitle: 'Other brands (same salt):',
    loadingAlternatives: 'Loading alternatives...',
    noAlternatives: 'No alternatives found.',
    alternativesError: 'Could not load alternatives. Please try again.',
    catalogBadge: 'Catalog',
    previouslyUsedBadge: 'Previously Used',
    previouslyUsedTitle: 'Previously used by you',
    lastUsedLabel: 'Last used',
    applyDosing: 'Apply dosing',
    pastInstructions: 'Past instructions',
    frequentBadge: 'Frequent',
    appendLabel: 'Append',
    replaceLabel: 'Replace',
    noMatchFound: 'No matching medicine found',
    strengthLabel: 'Strength',
    strengthPlaceholder: 'e.g., 500mg'
  },
  hindi: {
    title: 'दवाइयां (Medications)',
    addMedicine: 'दवा जोड़ें (Add Medicine)',
    addNewMedicine: 'नई दवा जोड़ें (Add New Medicine)',
    quickSelect: 'तुरंत चुनें (Quick Select)',
    medicineName: 'दवा का नाम (Medicine Name) *',
    namePlaceholder: 'जैसे: Paracetamol 500mg',
    dosage: 'खुराक (Dosage) *',
    dosagePlaceholder: 'जैसे: 1, ½', // [DOSE-UNIT]
    doseUnit: 'मात्रा इकाई (Dose Unit)', // [DOSE-UNIT]
    dosePattern: 'खुराक का समय (Pattern)', // [DOSE-UNIT-2]
    frequency: 'मात्रा / आवृत्ति (Frequency)',
    frequencyPlaceholder: 'जैसे: 1-0-1',
    timing: 'समय (Timing)',
    morning: 'सुबह (Morning)',
    afternoon: 'दोपहर (Afternoon)',
    evening: 'शाम (Evening)',
    night: 'रात (Night)',
    foodRelation: 'भोजन के साथ (Food Relation)',
    beforeFood: 'खाने से पहले (Before Food)',
    afterFood: 'खाने के बाद (After Food)',
    withFood: 'खाने के साथ (With Food)',
    noRelation: 'कभी भी (Any time)',
    duration: 'कितने दिन (Duration) *',
    frequencyManualHint: 'आवृत्ति manually set है; Timing बदलने पर यह नहीं बदलेगी।',
    resetFrequency: 'Timing से अपने आप भरें',
    legacyDuration: 'Duration format पहचाना नहीं गया। मूल value सुरक्षित रहेगी:',
    durationPlaceholder: 'जैसे: 5 दिन, 2 हफ्ते',
    instructions: 'निर्देश (Instructions)',
    instructionsPlaceholder: 'जैसे: खूब सारा पानी पिएं',
    cancel: 'रद्द करें (Cancel)',
    noMeds: 'कोई दवा नहीं दी गई',
    clickToAdd: 'दवाएं लिखने के लिए "दवा जोड़ें" पर क्लिक करें',
    moreInstructions: 'अतिरिक्त निर्देश',
    alreadyAdded: 'पहले से पर्चे में शामिल है!',
    fillRequired: 'कृपया दवा का नाम, खुराक, मात्रा इकाई और दिन भरें', // [DOSE-UNIT]
    viewAlternatives: 'विकल्प देखें (View alternatives)',
    hideAlternatives: 'विकल्प छिपाएं (Hide alternatives)',
    alternativesTitle: 'इसी साल्ट की अन्य ब्रांड (Other brands, same salt):',
    loadingAlternatives: 'विकल्प लोड हो रहे हैं...',
    noAlternatives: 'कोई विकल्प नहीं मिला (No alternatives found).',
    alternativesError: 'विकल्प लोड नहीं हो सके। कृपया फिर से कोशिश करें।',
    catalogBadge: 'कैटलॉग (Catalog)',
    previouslyUsedBadge: 'पहले प्रयुक्त (Previously Used)',
    previouslyUsedTitle: 'आपके द्वारा पहले उपयोग किया गया',
    lastUsedLabel: 'अंतिम उपयोग',
    applyDosing: 'खुराक लागू करें',
    pastInstructions: 'पिछले निर्देश',
    frequentBadge: 'अक्सर',
    appendLabel: 'जोड़ें (Append)',
    replaceLabel: 'बदलें (Replace)',
    noMatchFound: 'कोई मिलती दवा नहीं मिली',
    strengthLabel: 'ताकत (Strength)',
    strengthPlaceholder: 'जैसे: 500mg'
  }
};

const getCandidateMedicineId = (medicine = {}) => {
  if (medicine._source === 'memory') return medicine.medicine_id || null;
  const parsed = Number(medicine.medicine_id ?? medicine.id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const isSamePrescribedMedicine = (a = {}, b = {}) => {
  const aId = a.medicine_id != null && a.medicine_id !== '' ? Number(a.medicine_id) : null;
  const bId = b.medicine_id != null && b.medicine_id !== '' ? Number(b.medicine_id) : null;
  if (aId && bId && aId === bId) return true;
  return getMedicineIdentityKey(a) === getMedicineIdentityKey(b);
};

const formatShortDate = (dateVal) => {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return String(dateVal).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

// Compute Levenshtein edit distance for spelling-tolerant medicine lookup
const editDistance = (a, b) => {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
};

const matchMedicinesBySpelling = (query, list) => {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(list) || list.length === 0) return [];

  const maxFuzzyDist = q.length >= 5 ? 2 : 1;
  return list
    .map((med) => {
      const nameLower = String(med.name || '').trim().toLowerCase();
      const genericLower = String(med.generic_name || '').trim().toLowerCase();
      if (!nameLower && !genericLower) return null;

      if (nameLower.startsWith(q)) return { med, score: 0 };
      if (nameLower.includes(q)) return { med, score: 1 };

      const words = nameLower.split(/[\s\-/]+/).filter(Boolean);
      for (const word of words) {
        if (word.startsWith(q)) return { med, score: 2 };
        const prefix = word.slice(0, q.length);
        const dist = editDistance(q, prefix);
        if (dist <= maxFuzzyDist) return { med, score: 3 + dist };
      }

      if (genericLower.startsWith(q)) return { med, score: 6 };
      if (genericLower.includes(q)) return { med, score: 7 };
      return null;
    })
    .filter(Boolean)
    .sort((a, b) =>
      a.score - b.score ||
      ((b.med._usageCount > 0 ? 1 : 0) - (a.med._usageCount > 0 ? 1 : 0)) ||
      ((b.med._usageCount || 0) - (a.med._usageCount || 0)) ||
      ((b.med._lastUsedTs || 0) - (a.med._lastUsedTs || 0)) ||
      a.med.name.localeCompare(b.med.name)
    )
    .slice(0, 8)
    .map((entry) => entry.med);
};

const DURATION_UNITS = ['Days', 'Weeks', 'Months', 'Years'];

const parseDuration = (duration) => {
  const raw = String(duration ?? '').trim();
  const match = raw.match(/^(\d+(?:\.\d+)?)\s*(d|day|days|w|wk|wks|week|weeks|mo|mos|month|months|y|yr|yrs|year|years)$/i);
  if (!match) return { value: '', unit: 'Days', raw };
  const unitToken = match[2].toLowerCase();
  const normalizedUnit = /^(w|wk|wks|week|weeks)$/.test(unitToken) ? 'Weeks'
    : /^(mo|mos|month|months)$/.test(unitToken) ? 'Months'
      : /^(y|yr|yrs|year|years)$/.test(unitToken) ? 'Years' : 'Days';
  return {
    value: match[1],
    unit: normalizedUnit,
    raw: '',
  };
};
export default function MedicationsSection({
  medications,
  onUpdate,
  language = 'en',
  initialSnapshot = null,
  packages = [],
  onApplyPackage = null,
  targetDoctorId = null,
  memoryRefreshKey = 0,
}) {
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;
  const [timingSlots, setTimingSlots] = useState(['morning', 'afternoon', 'night']); // [DOSE-UNIT-2]

  const isItemSaved = (med) => {
    if (med?.isSaved === true) return true;
    if (initialSnapshot?.medications && Array.isArray(initialSnapshot.medications)) {
      return initialSnapshot.medications.some(
        snap => snap.id === med.id || isSamePrescribedMedicine(snap, med)
      );
    }
    return false;
  };
  
  const [showAddForm, setShowAddForm] = useState(false);
  const [newMedicine, setNewMedicine] = useState({
    medicine_id: null,
    name: '',
    generic_name: '',
    medicine_type: '',
    strength: '',
    route: 'Oral',
    dosage: '',
    dose_unit: '', // [DOSE-UNIT]
    pattern: '', // [DOSE-UNIT-2]
    frequency: 'Daily',
    frequencyManuallyEdited: false,
    timing: ['morning'],
    foodRelation: 'afterFood',
    durationValue: '',
    durationUnit: 'Days',
    durationRaw: '',
    quantity: '',
    sos_reason: '',
    minimum_interval: '',
    minimum_interval_unit: 'Hours',
    maximum_dose_per_day: '',
    instructions: ''
  });

  const [customMedicines, setCustomMedicines] = useState([]);
  const [memoryItems, setMemoryItems] = useState([]);
  const [catalogFilled, setCatalogFilled] = useState(false); // [DOSE-UNIT]
  const [showMedSuggestions, setShowMedSuggestions] = useState(false);
  const [debouncedMedQuery, setDebouncedMedQuery] = useState('');
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [catalogForm, setCatalogForm] = useState(EMPTY_MEDICINE_FORM);
  const [isSavingCatalogMed, setIsSavingCatalogMed] = useState(false);
  const [substitutes, setSubstitutes] = useState([]);
  const [loadingSubstitutes, setLoadingSubstitutes] = useState(false);
  const [selectedSourceMed, setSelectedSourceMed] = useState(null);
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [alternativesError, setAlternativesError] = useState(null);
  const alternativesRequestId = useRef(0);
  const newMedNameInputRef = useRef(null);
  const [editingCompositionRowId, setEditingCompositionRowId] = useState(null);
  const [guidedSession, setGuidedSession] = useState(null);
  const [activeQuickPick, setActiveQuickPick] = useState(null);
  const isAdvancingGuidedRef = useRef(false);
  const suggestionAnchorRect = useAnchorRect(
    Boolean(showMedSuggestions && newMedicine.name.trim().length > 0 && debouncedMedQuery.length > 0),
    '[data-med-row="new"][data-med-field="name"]'
  );

  const resetAlternatives = (medicine = null) => {
    alternativesRequestId.current += 1;
    setSelectedSourceMed(medicine);
    setSubstitutes([]);
    setLoadingSubstitutes(false);
    setShowAlternatives(false);
    setAlternativesError(null);
  };

  useEffect(() => {
    const trimmed = newMedicine.name.trim();
    if (!trimmed) {
      setDebouncedMedQuery('');
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedMedQuery(trimmed);
    }, 200);
    return () => clearTimeout(timer);
  }, [newMedicine.name]);

  const { memoryByMedId, legacyMemoryByIdentity, uniqueMemoryByIdentity } = useMemo(() => {
    const byId = new Map();
    const legacyByIdent = new Map();
    const identCounts = new Map();
    const identFirst = new Map();
    for (const item of memoryItems) {
      if (!item) continue;
      const ident = getMedicineIdentityKey(item);
      identCounts.set(ident, (identCounts.get(ident) || 0) + 1);
      if (!identFirst.has(ident)) identFirst.set(ident, item);

      if (item.medicine_id != null) {
        byId.set(Number(item.medicine_id), item);
      } else {
        legacyByIdent.set(ident, item);
      }
    }
    const uniqueByIdent = new Map();
    for (const [ident, count] of identCounts.entries()) {
      if (count === 1) uniqueByIdent.set(ident, identFirst.get(ident));
    }
    return {
      memoryByMedId: byId,
      legacyMemoryByIdentity: legacyByIdent,
      uniqueMemoryByIdentity: uniqueByIdent,
    };
  }, [memoryItems]);

  const combinedMedicines = useMemo(() => {
    const catalogIdentityCounts = new Map();
    for (const cat of customMedicines || []) {
      const ident = getMedicineIdentityKey(cat);
      catalogIdentityCounts.set(ident, (catalogIdentityCounts.get(ident) || 0) + 1);
    }

    const usedMemKeys = new Set();
    const merged = (customMedicines || []).map((cat) => {
      const catId = Number(cat.id);
      const catIdent = getMedicineIdentityKey(cat);
      // Match legacy memory (medicine_id === null) only when catalog identity is unambiguous
      const mem =
        memoryByMedId.get(catId) ||
        (catalogIdentityCounts.get(catIdent) === 1 ? legacyMemoryByIdentity.get(catIdent) : null) ||
        null;
      if (mem) usedMemKeys.add(mem.key || getMedicineIdentityKey(mem));
      return {
        ...cat,
        medicine_id: catId,
        _source: mem ? 'both' : 'catalog',
        _badge: mem ? 'previously_used' : 'catalog',
        _memory: mem,
        _usageCount: mem?.usage_count || 0,
        _lastUsedTs: mem?.last_used_date ? new Date(mem.last_used_date).getTime() : 0,
        _suggestionKey: `cat:${catId}`,
      };
    });

    for (const mem of memoryItems || []) {
      const memKey = mem?.key || getMedicineIdentityKey(mem);
      if (!mem || usedMemKeys.has(memKey)) continue;
      merged.push({
        id: `mem_${memKey}`,
        medicine_id: mem.medicine_id || null,
        name: mem.name,
        generic_name: mem.generic_name || '',
        medicine_type: mem.medicine_type || '',
        strength: mem.strength || '',
        default_dosage: '',
        default_duration: '',
        default_food_relation: '',
        default_instructions: '',
        _source: 'memory',
        _badge: 'previously_used',
        _memory: mem,
        _usageCount: mem.usage_count || 0,
        _lastUsedTs: mem.last_used_date ? new Date(mem.last_used_date).getTime() : 0,
        _suggestionKey: `mem:${memKey}`,
      });
    }
    return merged;
  }, [customMedicines, memoryItems, memoryByMedId, legacyMemoryByIdentity]);

  const matchingMedicines = useMemo(
    () => matchMedicinesBySpelling(debouncedMedQuery, combinedMedicines),
    [debouncedMedQuery, combinedMedicines]
  );

  useEffect(() => {
    setActiveSuggestionIdx(-1);
  }, [debouncedMedQuery, showMedSuggestions]);

  const activeMemory = useMemo(() => {
    if (newMedicine.medicine_id != null) {
      return memoryByMedId.get(Number(newMedicine.medicine_id)) || null;
    }
    if (!newMedicine.name.trim()) return null;
    return uniqueMemoryByIdentity.get(getMedicineIdentityKey(newMedicine)) || null;
  }, [newMedicine, memoryByMedId, uniqueMemoryByIdentity]);

  useEffect(() => {
    let mounted = true;
    let getClinicProfile;
    try { getClinicProfile = clinicProfileAPI?.getProfile; } catch { getClinicProfile = null; }
    if (typeof getClinicProfile === 'function') {
      getClinicProfile().then((res) => {
        const profile = res?.data?.data || res?.data || res;
        const allowed = ['morning', 'afternoon', 'evening', 'night'];
        const configured = Array.isArray(profile?.prescription_timing_slots)
          ? profile.prescription_timing_slots
          : (typeof profile?.prescription_timing_slots === 'string'
            ? (() => { try { return JSON.parse(profile.prescription_timing_slots); } catch { return []; } })()
            : []);
        if (mounted && configured.length) {
          const nextSlots = allowed.filter(slot => configured.includes(slot));
          setTimingSlots(nextSlots);
          // [DOSE-UNIT-2] Ensure default new-medicine timing uses first enabled slot
          if (nextSlots.length > 0) {
            setNewMedicine(prev => (
              prev.timing.length === 1 && !nextSlots.includes(prev.timing[0]) && !prev.pattern
                ? { ...prev, timing: [nextSlots[0]] }
                : prev
            ));
          }
        }
      }).catch((err) => console.error('Failed to fetch clinic medicine timing options:', err));
    }
    const fetchMedicines = async () => {
      try {
        const res = await clinicSettingsAPI.getMedicines();
        if (mounted && res?.data) {
          setCustomMedicines(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch clinic medicines:", err);
      }
    };
    fetchMedicines();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let mounted = true;
    let getMemory;
    try { getMemory = clinicSettingsAPI?.getMedicineMemory; } catch { getMemory = null; }
    if (typeof getMemory !== 'function') return () => { mounted = false; };

    getMemory(targetDoctorId ? { doctorId: targetDoctorId } : {})
      .then((res) => {
        if (!mounted) return;
        const payload = res?.data?.items ? res.data : (res?.data?.data || res?.data || {});
        const items = Array.isArray(payload?.items) ? payload.items : [];
        setMemoryItems(items);
      })
      .catch((err) => {
        console.warn('Failed to fetch medicine memory (non-blocking):', err?.message || err);
        if (mounted) setMemoryItems([]);
      });
    return () => { mounted = false; };
  }, [targetDoctorId, memoryRefreshKey]);

  const buildCommittedMedication = (medDraft) => {
    const rules = getFieldRules(medDraft.medicine_type);
    const isStat = medDraft.frequency === 'STAT';
    const isSos = medDraft.frequency === 'SOS';
    const formattedDuration = isStat
      ? ''
      : (medDraft.durationRaw || (medDraft.durationValue ? `${medDraft.durationValue} ${medDraft.durationUnit}` : ''));
    const slotsForNewMed = resolveTimingSlots(timingSlots, [medDraft]);
    const lastMaxId = medications.reduce(
      (mx, m) => (typeof m.id === 'number' && m.id > mx ? m.id : mx),
      0
    );
    const nextId = Math.max(Date.now(), lastMaxId + 1);
    const hasExplicitQty = String(medDraft.quantity ?? '').trim() !== '';
    const baseCommitted = {
      id: nextId,
      ...medDraft,
      medicine_id: medDraft.medicine_id || null,
      name: (medDraft.name || '').trim(),
      generic_name: (medDraft.generic_name || '').trim(),
      medicine_type: (medDraft.medicine_type || '').trim(),
      strength: (medDraft.strength || '').trim(),
      route: medDraft.route || '',
      dosage: rules.dosage ? (medDraft.dosage || '').trim() : '',
      dose_unit: rules.doseUnit ? (medDraft.dose_unit || '').trim() : '',
      foodRelation: rules.food ? medDraft.foodRelation : '',
      pattern: (isStat || isSos) ? '' : (medDraft.pattern || timingToPattern(medDraft.timing, slotsForNewMed)),
      frequency: (medDraft.frequency || '').trim(),
      quantity: hasExplicitQty ? medDraft.quantity : (isStat ? '1' : ''),
      _qtyManuallyEdited: Boolean(medDraft._qtyManuallyEdited),
      frequencyManuallyEdited: Boolean(medDraft.frequencyManuallyEdited),
      duration: formattedDuration,
      status: 'ACTIVE',
      isSaved: false,
    };
    return hasExplicitQty ? baseCommitted : withSyncedAutoQty(baseCommitted, slotsForNewMed);
  };

  const commitManualTypedMedicine = () => {
    const rawName = (newMedicine.name || '').trim();
    if (!rawName) return;
    const effectiveType = newMedicine.medicine_type || 'Tablet';
    const syntheticMed = {
      name: rawName,
      generic_name: '',
      medicine_type: effectiveType,
      strength: '',
      default_dosage: '',
      default_duration: '',
      default_food_relation: '',
      default_instructions: '',
      _source: 'manual',
      _memory: uniqueMemoryByIdentity.get(getMedicineIdentityKey({ name: rawName, medicine_type: effectiveType })) || null,
    };
    const isDuplicate = medications.some(
      (m) => m.status !== 'CANCELLED' && isSamePrescribedMedicine(m, syntheticMed)
    );
    if (isDuplicate) {
      toast.error(`"${rawName}" ${t.alreadyAdded}`);
      return;
    }
    commitSelectedMedicineImmediate(syntheticMed, null, {
      isFromCatalog: false,
      preserveTyped: false,
    });
  };

  const toggleMedicineStatus = (medId) => {
    onUpdate(medications.map(med => {
      if (med.id !== medId) return med;
      const nextStatus = med.status === 'CANCELLED' ? 'ACTIVE' : 'CANCELLED';
      return { ...med, status: nextStatus };
    }));
  };

  const removeMedicine = (medId) => {
    onUpdate(medications.filter(med => med.id !== medId));
  };

  // Duration is stored as a single string ("5 Days") for save/print; edited as number + unit
  const updateMedicineDuration = (medId, value, unit) => {
    const cleanVal = String(value ?? '').replace(/[^\d.]/g, '').slice(0, 4);
    const cleanUnit = DURATION_UNITS.includes(unit) ? unit : 'Days';
    onUpdate(medications.map((med) => {
      if (med.id !== medId) return med;
      const next = { ...med, duration: cleanVal ? `${cleanVal} ${cleanUnit}` : '', _durationUnit: cleanUnit };
      return withSyncedAutoQty(next, resolveTimingSlots(timingSlots, [next]));
    }));
  };

  const QTY_SYNC_FIELDS = new Set(['dosage', 'dose_unit', 'duration', 'pattern']);

  const updateMedicine = (medId, field, value) => {
    const clearsCatalogLink = field === 'name' || field === 'strength' || field === 'medicine_type';
    onUpdate(medications.map((med) => {
      if (med.id !== medId) return med;
      const next = {
        ...med,
        [field]: value,
        ...(clearsCatalogLink ? { medicine_id: null } : {}),
        ...(field === 'quantity' ? { _qtyManuallyEdited: String(value ?? '').trim() !== '' } : {}),
      };
      return QTY_SYNC_FIELDS.has(field) ? withSyncedAutoQty(next, resolveTimingSlots(timingSlots, [next])) : next;
    }));
  };

  // [DOSE-UNIT] [DOSE-UNIT-2] Update medicine type in list applying type-wise field rules
  const updateMedicineType = (medId, type) => {
    onUpdate(medications.map(med => {
      if (med.id !== medId) return med;
      const rules = getFieldRules(type);
      const existingUnit = String(med.dose_unit || '').trim();
      let nextUnit = '';
      if (rules.doseUnit) {
        const allowed = getDoseUnitOptions(type);
        nextUnit = existingUnit && allowed.includes(existingUnit) ? existingUnit : getDefaultDoseUnit(type);
      }
      const prevDefaultRoute = getDefaultRoute(med.medicine_type);
      const nextDefaultRoute = getDefaultRoute(type);
      const nextRoute = (!med.route || med.route === prevDefaultRoute) ? nextDefaultRoute : med.route;
      const nextFood = !rules.food ? '' : (med.foodRelation === '' ? 'afterFood' : med.foodRelation);
      const nextMed = {
        ...med,
        medicine_id: null,
        medicine_type: type,
        dosage: rules.dosage ? med.dosage : '',
        dose_unit: nextUnit,
        route: nextRoute,
        foodRelation: nextFood,
      };
      return withSyncedAutoQty(nextMed, resolveTimingSlots(timingSlots, [nextMed]));
    }));
  };

  // [DOSE-UNIT] [DOSE-UNIT-2] Update medicine type in add form applying type-wise field rules
  const handleNewMedicineTypeChange = (type) => {
    setNewMedicine(prev => {
      const rules = getFieldRules(type);
      const allowed = getDoseUnitOptions(type);
      const nextUnit = !rules.doseUnit
        ? ''
        : (allowed.includes(prev.dose_unit) ? prev.dose_unit : getDefaultDoseUnit(type));
      const prevDefaultRoute = getDefaultRoute(prev.medicine_type);
      const nextDefaultRoute = getDefaultRoute(type);
      const nextRoute = (!prev.route || prev.route === prevDefaultRoute) ? nextDefaultRoute : prev.route;
      const nextFood = !rules.food ? '' : (prev.foodRelation === '' ? 'afterFood' : prev.foodRelation);
      return {
        ...prev,
        medicine_id: null,
        medicine_type: type,
        dosage: rules.dosage ? prev.dosage : '',
        dose_unit: nextUnit,
        route: nextRoute,
        foodRelation: nextFood,
      };
    });
  };

  const updateMedicineFrequency = (medId, value) => {
    onUpdate(medications.map(med => {
      if (med.id !== medId) return med;
      const update = { ...med, frequency: value, frequencyManuallyEdited: true };
      if (value === 'STAT') {
        update.timing = [];
        update.pattern = ''; // [DOSE-UNIT-2]
        update.quantity = med._qtyManuallyEdited && update.quantity ? update.quantity : '1';
      } else if (value === 'SOS') {
        update.pattern = ''; // [DOSE-UNIT-2]
      } else if ((med.frequency === 'STAT' || med.frequency === 'SOS') && (!Array.isArray(med.timing) || med.timing.length === 0)) {
        const defaultSlot = timingSlots[0] || 'morning';
        update.timing = [defaultSlot];
        update.pattern = timingToPattern([defaultSlot], timingSlots); // [DOSE-UNIT-2]
      }
      return withSyncedAutoQty(update, resolveTimingSlots(timingSlots, [update]));
    }));
  };

  const loadSubstitutesForMedicine = async (medicine) => {
    const sourceMedId = medicine?.medicine_id ?? medicine?.id;
    const numericId = Number(sourceMedId);
    if (!Number.isInteger(numericId) || numericId <= 0 || !String(medicine.generic_name || '').trim() || typeof clinicSettingsAPI.getMedicineSubstitutes !== 'function') {
      setSubstitutes([]);
      setAlternativesError(t.noAlternatives);
      return;
    }
    const requestId = ++alternativesRequestId.current;
    setLoadingSubstitutes(true);
    setSubstitutes([]);
    setAlternativesError(null);
    try {
      const res = await clinicSettingsAPI.getMedicineSubstitutes(numericId);
      const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      if (requestId === alternativesRequestId.current) setSubstitutes(list);
    } catch (err) {
      console.error('Failed to fetch medicine substitutes:', err);
      if (requestId === alternativesRequestId.current) {
        setSubstitutes([]);
        setAlternativesError(t.alternativesError);
      }
    } finally {
      if (requestId === alternativesRequestId.current) setLoadingSubstitutes(false);
    }
  };

  const toggleAlternatives = (targetMed = selectedSourceMed) => {
    const sourceMedId = targetMed?.medicine_id ?? targetMed?.id;
    if (!sourceMedId || !String(targetMed?.generic_name || '').trim()) return;
    const isSameOpen = showAlternatives && (selectedSourceMed?.medicine_id ?? selectedSourceMed?.id) === sourceMedId;
    if (isSameOpen) {
      alternativesRequestId.current += 1;
      setShowAlternatives(false);
      setLoadingSubstitutes(false);
      return;
    }
    setSelectedSourceMed(targetMed);
    setShowAlternatives(true);
    loadSubstitutesForMedicine(targetMed);
  };

  const buildCatalogFormState = (prev, medicine, candidateMedId, { applyCatalogDefaults = true, preserveTyped = false } = {}) => {
    const genericName = String(medicine.generic_name || '').trim();
    const prevDefaultRoute = getDefaultRoute(prev.medicine_type);
    const nextDefaultRoute = getDefaultRoute(medicine.medicine_type);
    const nextRoute = (!prev.route || prev.route === prevDefaultRoute) ? nextDefaultRoute : prev.route;
    const baseState = {
      ...prev,
      medicine_id: candidateMedId,
      name: medicine.name,
      generic_name: genericName,
      medicine_type: medicine.medicine_type || '',
      strength: medicine.strength || '',
      route: nextRoute,
    };

    if (!applyCatalogDefaults) return baseState;

    const rules = getFieldRules(medicine.medicine_type); // [DOSE-UNIT-2]
    const parsedDuration = parseDuration(medicine.default_duration);
    const parsedDosage = rules.dosage
      ? parseDefaultDosage(medicine.default_dosage, medicine.medicine_type)
      : { dosage: '', dose_unit: '' }; // [DOSE-UNIT] [DOSE-UNIT-2]
    const catalogFood = !rules.food ? '' : mapFoodRelationToForm(medicine.default_food_relation, 'afterFood');

    if (!preserveTyped) {
      return {
        ...baseState,
        dosage: parsedDosage.dosage,
        dose_unit: rules.doseUnit ? parsedDosage.dose_unit : '',
        durationValue: parsedDuration.value,
        durationUnit: parsedDuration.unit,
        durationRaw: parsedDuration.raw,
        instructions: medicine.default_instructions || '',
        foodRelation: catalogFood,
      };
    }

    return {
      ...baseState,
      dosage: prev.dosage?.trim() ? prev.dosage : parsedDosage.dosage,
      dose_unit: !rules.doseUnit ? '' : (prev.dose_unit?.trim() ? prev.dose_unit : parsedDosage.dose_unit),
      durationValue: prev.durationValue || parsedDuration.value,
      durationUnit: prev.durationValue ? prev.durationUnit : parsedDuration.unit,
      durationRaw: prev.durationRaw || (prev.durationValue ? '' : parsedDuration.raw),
      instructions: prev.instructions?.trim() ? prev.instructions : (medicine.default_instructions || ''),
      foodRelation: !rules.food ? '' : (prev.foodRelation || catalogFood),
    };
  };

  const resolveSelectionAndQueue = (prev, medicine, candidateMedId, { isFromCatalog = true, preserveTyped = false } = {}) => {
    const cleanStart = preserveTyped
      ? prev
      : {
          ...prev,
          dosage: '',
          dose_unit: '',
          pattern: '',
          _isCustomPattern: false,
          frequency: 'Daily',
          frequencyManuallyEdited: false,
          timing: [timingSlots[0] || 'morning'],
          foodRelation: 'afterFood',
          durationValue: '',
          durationUnit: 'Days',
          durationRaw: '',
          quantity: '',
          sos_reason: '',
          minimum_interval: '',
          minimum_interval_unit: 'Hours',
          maximum_dose_per_day: '',
          instructions: '',
        };

    const base = buildCatalogFormState(cleanStart, medicine, candidateMedId, {
      applyCatalogDefaults: isFromCatalog,
      preserveTyped,
    });

    const memory = medicine._memory || null;
    const lastRx = memory?.last_prescription || null;
    const topInstruction = Array.isArray(memory?.instructions) && memory.instructions.length > 0
      ? String(memory.instructions[0]?.text || '').trim()
      : '';

    const rules = getFieldRules(base.medicine_type);
    const parsedMemDuration = lastRx?.duration ? parseDuration(lastRx.duration) : null;
    const patternInfo = lastRx ? computePatternAndTiming(base, lastRx) : null;

    let nextState = {
      ...base,
      ...(lastRx ? {
        dosage: rules.dosage ? String(lastRx.dosage ?? base.dosage ?? '') : '',
        dose_unit: rules.doseUnit ? String(lastRx.dose_unit ?? base.dose_unit ?? '') : '',
        route: lastRx.route || base.route,
        frequency: patternInfo.nextFreq,
        timing: patternInfo.nextTiming,
        pattern: patternInfo.isStatOrSos ? '' : patternInfo.rawPattern,
        _isCustomPattern: Boolean(patternInfo.rawPattern && !patternInfo.matchesStandard && !patternInfo.isStatOrSos),
        ...(parsedMemDuration ? {
          durationValue: parsedMemDuration.value,
          durationUnit: parsedMemDuration.unit,
          durationRaw: parsedMemDuration.raw,
        } : {}),
        foodRelation: !rules.food ? '' : (mapFoodRelationToForm(lastRx.foodRelation, '') || base.foodRelation || 'afterFood'),
        quantity: lastRx.quantity ?? base.quantity,
        sos_reason: lastRx.sos_reason ?? '',
        minimum_interval: lastRx.minimum_interval ?? '',
        minimum_interval_unit: lastRx.minimum_interval_unit || 'Hours',
        maximum_dose_per_day: lastRx.maximum_dose_per_day ?? '',
      } : {}),
      ...(topInstruction ? { instructions: topInstruction } : {}),
    };

    // Determine which fields remain unknown after catalog + Smart Memory auto-fill
    const parsedCatDosage = isFromCatalog && rules.dosage
      ? parseDefaultDosage(medicine.default_dosage, medicine.medicine_type)
      : { dosage: '', dose_unit: '' };
    const parsedCatDuration = isFromCatalog ? parseDuration(medicine.default_duration) : { value: '', raw: '' };

    const hasRoute = !rules.route || Boolean(String(lastRx?.route || nextState.route || '').trim());

    const hasDosage = !rules.dosage ||
      String(lastRx?.dosage ?? '').trim() !== '' ||
      (isFromCatalog && parsedCatDosage.dosage !== '') ||
      (preserveTyped && String(prev.dosage ?? '').trim() !== '');

    const unitOpts = getDoseUnitOptions(nextState.medicine_type);
    const hasUnit = !rules.doseUnit ||
      String(lastRx?.dose_unit ?? '').trim() !== '' ||
      (isFromCatalog && parsedCatDosage.dosage !== '' && parsedCatDosage.dose_unit !== '') ||
      (preserveTyped && String(prev.dose_unit ?? '').trim() !== '') ||
      (unitOpts.length === 1 && Boolean(unitOpts[0]));

    if (rules.doseUnit && unitOpts.length === 1 && !nextState.dose_unit) {
      nextState = { ...nextState, dose_unit: unitOpts[0] };
    }

    const hasFood = !rules.food ||
      Boolean(mapFoodRelationToForm(lastRx?.foodRelation, '')) ||
      (isFromCatalog && Boolean(mapFoodRelationToForm(medicine.default_food_relation, '')));

    const hasFreq = String(lastRx?.frequency ?? '').trim() !== '';
    const isStat = nextState.frequency === 'STAT';
    const isSos = nextState.frequency === 'SOS';
    const hasPattern = isStat || isSos ||
      Boolean(String(lastRx?.pattern ?? '').trim()) ||
      (Array.isArray(lastRx?.timing) && lastRx.timing.length > 0);
    const hasDuration = isStat ||
      Boolean(parsedMemDuration?.value || parsedMemDuration?.raw) ||
      (isFromCatalog && Boolean(parsedCatDuration.value || parsedCatDuration.raw)) ||
      (preserveTyped && Boolean(prev.durationValue || prev.durationRaw));

    // Memory quantity is shown initially, but stays auto (not locked) so later edits recalculate it live
    if (lastRx && String(lastRx.quantity ?? '').trim() !== '') {
      nextState = { ...nextState, _qtyManuallyEdited: false };
    }

    // Left-to-right guided order matching table columns: Route → Dosage → Unit → Timing (pattern) → When (food) → Frequency → Duration
    const missing = [];
    if (!hasRoute) {
      missing.push('route');
      nextState = { ...nextState, route: nextState.medicine_type === 'Injection' ? 'IV' : 'Oral' };
    }
    if (!hasDosage) {
      missing.push('dosage');
      nextState = { ...nextState, dosage: getDefaultDosageValue(nextState.medicine_type) };
    }
    if (!hasUnit) {
      missing.push('unit');
      nextState = { ...nextState, dose_unit: getDefaultDoseUnit(nextState.medicine_type) || unitOpts[0] || '' };
    }
    if (!hasPattern) {
      missing.push('pattern');
      const slotsForMed = resolveTimingSlots(timingSlots, [nextState]);
      const defPattern = getDefaultPatternValue(slotsForMed);
      nextState = {
        ...nextState,
        _isCustomPattern: false,
        pattern: defPattern,
        timing: defPattern ? patternToTiming(defPattern, slotsForMed) : nextState.timing,
      };
    }
    if (!hasFood) {
      missing.push('food');
      nextState = { ...nextState, foodRelation: 'afterFood' };
    }
    if (!hasFreq) {
      missing.push('frequency');
      nextState = { ...nextState, frequency: 'Daily' };
    }
    if (!hasDuration) {
      missing.push('duration');
      nextState = {
        ...nextState,
        durationValue: '5',
        durationUnit: 'Days',
        durationRaw: '',
      };
    }

    return { nextState, missing };
  };

  const startGuidedQueue = (rowId, missing, medState) => {
    if (!missing || missing.length === 0) {
      setGuidedSession(null);
      setActiveQuickPick(null);
      isAdvancingGuidedRef.current = true;
      setTimeout(() => {
        focusGuidedField(rowId, 'instructions');
        isAdvancingGuidedRef.current = false;
      }, 0);
      return;
    }
    const firstField = missing[0];
    const opts = getQuickPickOptions(firstField, medState);
    const idx = Math.max(0, getInitialHighlightIndex(firstField, opts, medState));
    setGuidedSession({ rowId, queue: missing });
    setActiveQuickPick({ rowId, field: firstField, highlightedIdx: idx });
    isAdvancingGuidedRef.current = true;
    setTimeout(() => {
      focusGuidedField(rowId, firstField);
      isAdvancingGuidedRef.current = false;
    }, 0);
  };

  const commitSelectedMedicineImmediate = (medicine, candidateMedId, { isFromCatalog = true, preserveTyped = false } = {}) => {
    const { nextState, missing } = resolveSelectionAndQueue(newMedicine, medicine, candidateMedId, {
      isFromCatalog,
      preserveTyped,
    });
    const committedMed = buildCommittedMedication(nextState);
    onUpdate([...medications, committedMed]);
    setNewMedicine(createEmptyDraftMedicine(timingSlots));
    setCatalogFilled(false);
    setShowMedSuggestions(false);
    setActiveSuggestionIdx(-1);
    setShowAddForm(false);
    resetAlternatives(null);
    startGuidedQueue(String(committedMed.id), missing, committedMed);
  };

  const selectCommonMedicine = (medicine) => {
    const candidateMedId = getCandidateMedicineId(medicine);

    const isDuplicate = medications.some(
      m => m.status !== 'CANCELLED' && isSamePrescribedMedicine(m, { ...medicine, medicine_id: candidateMedId })
    );
    if (isDuplicate) {
      toast.error(`"${medicine.name}" ${t.alreadyAdded}`);
      return;
    }

    const isFromCatalog = medicine._source !== 'memory';
    commitSelectedMedicineImmediate(medicine, candidateMedId, {
      isFromCatalog,
      preserveTyped: false,
    });
  };

  const computePatternAndTiming = (prev, lastRx) => {
    const nextFreq = lastRx.frequency || prev.frequency || 'Daily';
    const isStatOrSos = nextFreq === 'STAT' || nextFreq === 'SOS';
    const slotsForMed = resolveTimingSlots(timingSlots, [prev]);
    const patternOpts = getPatternOptions(slotsForMed);
    const rawPattern = String(lastRx.pattern || '').trim();
    const matchesStandard = Boolean(rawPattern) && patternOpts.some((o) => o.value === rawPattern);
    const nextTiming = isStatOrSos
      ? (nextFreq === 'STAT' ? [] : prev.timing)
      : (Array.isArray(lastRx.timing) && lastRx.timing.length > 0
        ? lastRx.timing
        : (matchesStandard ? patternToTiming(rawPattern, slotsForMed) : prev.timing));
    return { nextFreq, isStatOrSos, rawPattern, matchesStandard, nextTiming };
  };

  const applyMemoryDosing = (lastRx) => {
    if (!lastRx) return;
    const parsedDuration = parseDuration(lastRx.duration);
    setNewMedicine((prev) => {
      const rules = getFieldRules(prev.medicine_type);
      const { nextFreq, isStatOrSos, rawPattern, matchesStandard, nextTiming } = computePatternAndTiming(prev, lastRx);

      return {
        ...prev,
        dosage: rules.dosage ? String(lastRx.dosage ?? '') : '',
        dose_unit: rules.doseUnit ? String(lastRx.dose_unit ?? '') : '',
        route: lastRx.route || prev.route,
        frequency: nextFreq,
        timing: nextTiming,
        pattern: isStatOrSos ? '' : rawPattern,
        _isCustomPattern: Boolean(rawPattern && !matchesStandard && !isStatOrSos),
        durationValue: parsedDuration.value,
        durationUnit: parsedDuration.unit,
        durationRaw: parsedDuration.raw,
        foodRelation: !rules.food ? '' : (mapFoodRelationToForm(lastRx.foodRelation, '') || prev.foodRelation || 'afterFood'),
        quantity: lastRx.quantity ?? prev.quantity,
        sos_reason: lastRx.sos_reason ?? '',
        minimum_interval: lastRx.minimum_interval ?? '',
        minimum_interval_unit: lastRx.minimum_interval_unit || 'Hours',
        maximum_dose_per_day: lastRx.maximum_dose_per_day ?? '',
      };
    });
  };

  const applyMemoryField = (fieldKey, lastRx) => {
    if (!lastRx) return;
    setNewMedicine((prev) => {
      const rules = getFieldRules(prev.medicine_type);
      if (fieldKey === 'dosage') {
        return {
          ...prev,
          dosage: rules.dosage ? String(lastRx.dosage ?? '') : '',
          ...(rules.doseUnit && lastRx.dose_unit ? { dose_unit: String(lastRx.dose_unit) } : {}),
        };
      }
      if (fieldKey === 'route') return { ...prev, route: lastRx.route || prev.route };
      if (fieldKey === 'frequency') {
        const nextFreq = lastRx.frequency || prev.frequency || 'Daily';
        return {
          ...prev,
          frequency: nextFreq,
          ...(nextFreq === 'STAT' ? { timing: [], pattern: '' } : {}),
          ...(nextFreq === 'SOS' ? { pattern: '' } : {}),
        };
      }
      if (fieldKey === 'pattern') {
        const { isStatOrSos, rawPattern, matchesStandard, nextTiming } = computePatternAndTiming(prev, lastRx);
        return {
          ...prev,
          timing: nextTiming,
          pattern: isStatOrSos ? '' : rawPattern,
          _isCustomPattern: Boolean(rawPattern && !matchesStandard && !isStatOrSos),
        };
      }
      if (fieldKey === 'duration') {
        const parsedDuration = parseDuration(lastRx.duration);
        return {
          ...prev,
          durationValue: parsedDuration.value,
          durationUnit: parsedDuration.unit,
          durationRaw: parsedDuration.raw,
        };
      }
      if (fieldKey === 'foodRelation' && rules.food) {
        return {
          ...prev,
          foodRelation: mapFoodRelationToForm(lastRx.foodRelation, '') || prev.foodRelation || 'afterFood',
        };
      }
      return prev;
    });
  };

  const applyMemoryInstruction = (text, mode) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    setNewMedicine((prev) => {
      if (mode === 'replace') {
        return { ...prev, instructions: clean };
      }
      const existing = String(prev.instructions || '').trim();
      if (!existing) {
        return { ...prev, instructions: clean };
      }
      if (existing.toLowerCase().includes(clean.toLowerCase())) {
        return prev;
      }
      return { ...prev, instructions: `${existing}; ${clean}` };
    });
  };

  const openAddCatalogModal = () => {
    setShowMedSuggestions(false);
    setActiveSuggestionIdx(-1);
    const typedType = MEDICINE_TYPES.includes(newMedicine.medicine_type)
      ? newMedicine.medicine_type
      : 'Tablet';
    setCatalogForm({
      ...EMPTY_MEDICINE_FORM,
      name: newMedicine.name.trim(),
      generic_name: (newMedicine.generic_name || '').trim(),
      medicine_type: typedType,
      strength: (newMedicine.strength || '').trim(),
      default_dosage: newMedicine.dosage && newMedicine.dose_unit
        ? `${newMedicine.dosage.trim()} ${newMedicine.dose_unit.trim()}`
        : (newMedicine.dosage || '').trim(),
      default_duration: newMedicine.durationValue ? String(newMedicine.durationValue).trim() : '',
    });
    setShowCatalogModal(true);
  };

  const handleSaveNewCatalogMedicine = async (e) => {
    e.preventDefault();
    const payload = resolveMedicinePayload(catalogForm, (msg) => toast.error(msg));
    if (!payload) return;
    setIsSavingCatalogMed(true);
    try {
      const res = await clinicSettingsAPI.addMedicine(payload);
      const created = res?.data || res;
      if (created) {
        setCustomMedicines((prev) => [...prev, created]);
        toast.success('Medicine added to catalog!');
        setShowCatalogModal(false);
        commitSelectedMedicineImmediate(created, created.id || null, {
          isFromCatalog: true,
          preserveTyped: true,
        });
        return;
      }
      toast.success('Medicine added to catalog!');
      setShowCatalogModal(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to add medicine');
    } finally {
      setIsSavingCatalogMed(false);
    }
  };

  const ROW_TAB_ORDER = [
    'type',
    'name',
    'strength',
    'route',
    'dosage',
    'unit',
    'pattern',
    'food',
    'frequency',
    'duration',
    'durationUnit',
    'quantity',
    'instructions',
  ];

  const getQuickPickOptions = (fieldKey, medState) => {
    if (fieldKey === 'route') {
      const routes = medState.medicine_type === 'Injection'
        ? ['IV', 'IM', 'SC', ...MEDICATION_ROUTES.filter((r) => !['IV', 'IM', 'SC'].includes(r))]
        : MEDICATION_ROUTES;
      return routes.map((r) => ({ key: r, value: r, label: r }));
    }
    if (fieldKey === 'dosage') {
      return getDosageQuickOptions(medState.medicine_type).map((v) => ({ key: v, value: v, label: v }));
    }
    if (fieldKey === 'unit') {
      return getDoseUnitOptions(medState.medicine_type).map((u) => ({ key: u, value: u, label: u }));
    }
    if (fieldKey === 'food') {
      return [
        { key: 'afterFood', value: 'afterFood', label: t.afterFood },
        { key: 'beforeFood', value: 'beforeFood', label: t.beforeFood },
        { key: 'withFood', value: 'withFood', label: t.withFood },
        { key: 'noRelation', value: 'noRelation', label: t.noRelation },
      ];
    }
    if (fieldKey === 'frequency') {
      return FREQUENCY_OPTIONS.map(([val, lbl]) => ({ key: val, value: val, label: lbl }));
    }
    if (fieldKey === 'pattern') {
      const slotsForMed = resolveTimingSlots(timingSlots, [medState]);
      return [
        ...getPatternOptions(slotsForMed).map((o) => ({ key: o.value, value: o.value, label: o.label })),
        { key: CUSTOM_PATTERN_OPTION, value: CUSTOM_PATTERN_OPTION, label: 'Custom' },
      ];
    }
    if (fieldKey === 'duration') {
      return DURATION_QUICK_OPTIONS.map((o) => ({
        key: `${o.value}_${o.unit}`,
        value: o.value,
        unit: o.unit,
        label: o.label,
      }));
    }
    return [];
  };

  const getInitialHighlightIndex = (fieldKey, options, medState) => {
    if (fieldKey === 'route') return options.findIndex((o) => o.value === String(medState.route || '').trim());
    if (fieldKey === 'dosage') return options.findIndex((o) => o.value === String(medState.dosage || '').trim());
    if (fieldKey === 'unit') return options.findIndex((o) => o.value === String(medState.dose_unit || '').trim());
    if (fieldKey === 'food') return options.findIndex((o) => o.value === medState.foodRelation);
    if (fieldKey === 'frequency') return options.findIndex((o) => o.value === (medState.frequency || 'Daily'));
    if (fieldKey === 'pattern') {
      const target = medState._isCustomPattern ? CUSTOM_PATTERN_OPTION : String(medState.pattern || '');
      return options.findIndex((o) => o.value === target);
    }
    if (fieldKey === 'duration') {
      const durStr = String(medState.duration || '').trim();
      const parsed = durStr ? parseDuration(durStr) : null;
      return options.findIndex((o) =>
        (parsed && parsed.value && Number(o.value) === Number(parsed.value) && o.unit === parsed.unit) ||
        (!parsed && o.value === String(medState.durationValue || '') && o.unit === medState.durationUnit)
      );
    }
    return -1;
  };

  const applyQuickPickOption = (fieldKey, option, medState, isCommittedRow = false) => {
    if (!option) return medState;
    const slotsForMed = resolveTimingSlots(timingSlots, [medState]);
    const maybeSyncQty = (next) => (isCommittedRow ? withSyncedAutoQty(next, slotsForMed) : next);

    if (fieldKey === 'route') return { ...medState, route: option.value };
    if (fieldKey === 'dosage') return maybeSyncQty({ ...medState, dosage: option.value });
    if (fieldKey === 'unit') return maybeSyncQty({ ...medState, dose_unit: option.value });
    if (fieldKey === 'food') return { ...medState, foodRelation: option.value };
    if (fieldKey === 'frequency') {
      const val = option.value;
      const defaultSlot = timingSlots[0] || 'morning';
      const nextTiming = val === 'STAT'
        ? []
        : ((medState.frequency === 'STAT' || medState.frequency === 'SOS') && (!medState.timing || medState.timing.length === 0)
          ? [defaultSlot]
          : medState.timing);
      const updated = {
        ...medState,
        frequency: val,
        ...(isCommittedRow ? { frequencyManuallyEdited: true } : {}),
        timing: nextTiming,
        pattern: (val === 'STAT' || val === 'SOS') ? '' : medState.pattern,
        quantity: val === 'STAT' ? (medState._qtyManuallyEdited && medState.quantity ? medState.quantity : '1') : medState.quantity,
      };
      return maybeSyncQty(updated);
    }
    if (fieldKey === 'pattern') {
      const p = option.value;
      if (p === CUSTOM_PATTERN_OPTION) {
        return { ...medState, _isCustomPattern: true, pattern: '', timing: [] };
      }
      return maybeSyncQty({
        ...medState,
        _isCustomPattern: false,
        pattern: p,
        timing: p ? patternToTiming(p, slotsForMed) : [],
      });
    }
    if (fieldKey === 'duration') {
      if (isCommittedRow) {
        return maybeSyncQty({ ...medState, duration: `${option.value} ${option.unit}`, _durationUnit: option.unit });
      }
      return { ...medState, durationValue: option.value, durationUnit: option.unit, durationRaw: '' };
    }
    return medState;
  };

  const focusGuidedField = (rowId, fieldKey) => {
    const selector = `[data-med-row="${rowId}"][data-med-field="${fieldKey}"]`;
    const el = document.querySelector(selector);
    if (el && typeof el.focus === 'function') {
      el.focus();
      if (el.tagName === 'INPUT' && typeof el.select === 'function') {
        try {
          el.select();
        } catch {
          // Ignore selection errors in non-standard inputs
        }
      }
      return true;
    }
    return false;
  };

  const commitGuidedStep = (rowId, fieldKey, option, medStateOverride = null) => {
    const isDraftRow = rowId === 'new';
    const currentQueue = guidedSession?.rowId === rowId ? guidedSession.queue : [];
    const baseState = medStateOverride || (isDraftRow ? newMedicine : (medications.find((m) => String(m.id) === rowId) || {}));
    const nextMed = option ? applyQuickPickOption(fieldKey, option, baseState, !isDraftRow) : baseState;

    if (option) {
      if (isDraftRow) {
        setNewMedicine(nextMed);
      } else {
        onUpdate(medications.map((m) => (String(m.id) === rowId ? nextMed : m)));
      }
    }

    if (fieldKey === 'pattern' && option?.value === CUSTOM_PATTERN_OPTION) {
      setActiveQuickPick(null);
      isAdvancingGuidedRef.current = true;
      setTimeout(() => {
        focusGuidedField(rowId, 'pattern');
        isAdvancingGuidedRef.current = false;
      }, 0);
      return;
    }

    const idxInQueue = currentQueue.indexOf(fieldKey);

    // Manual mode (doctor clicked/focused outside guided flow): update only this field & close picker, no auto-jump
    if (idxInQueue < 0) {
      setActiveQuickPick(null);
      return;
    }

    let remaining = currentQueue.slice(idxInQueue + 1);
    if (nextMed.frequency === 'STAT') {
      remaining = remaining.filter((f) => f !== 'pattern' && f !== 'duration');
    } else if (nextMed.frequency === 'SOS') {
      remaining = remaining.filter((f) => f !== 'pattern');
    }

    if (remaining.length > 0) {
      const nextField = remaining[0];
      const nextOpts = getQuickPickOptions(nextField, nextMed);
      const nextIdx = Math.max(0, getInitialHighlightIndex(nextField, nextOpts, nextMed));
      setGuidedSession({ rowId, queue: remaining });
      setActiveQuickPick({ rowId, field: nextField, highlightedIdx: nextIdx });
      isAdvancingGuidedRef.current = true;
      setTimeout(() => {
        focusGuidedField(rowId, nextField);
        isAdvancingGuidedRef.current = false;
      }, 0);
    } else {
      setGuidedSession(null);
      setActiveQuickPick(null);
      isAdvancingGuidedRef.current = true;
      setTimeout(() => {
        focusGuidedField(rowId, 'instructions');
        isAdvancingGuidedRef.current = false;
      }, 0);
    }
  };

  const handleRowFieldKeyDown = (e, rowId, fieldKey, medState, isDraftRow = false) => {
    if (fieldKey === 'instructions') {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        setGuidedSession(null);
        setActiveQuickPick(null);
        if (isDraftRow) {
          commitManualTypedMedicine();
        } else {
          newMedNameInputRef.current?.focus();
        }
        return;
      }
      if (e.key === 'Tab' && !e.shiftKey) {
        setGuidedSession(null);
        setActiveQuickPick(null);
      }
      handleRowTabKeyDown(e, rowId, 'instructions', isDraftRow);
      return;
    }

    const isActivePicker = activeQuickPick?.rowId === rowId && activeQuickPick?.field === fieldKey;
    const isCustomPatternStep =
      fieldKey === 'pattern' &&
      medState._isCustomPattern &&
      guidedSession?.rowId === rowId &&
      guidedSession.queue[0] === 'pattern';

    if (isActivePicker) {
      const opts = getQuickPickOptions(fieldKey, medState);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveQuickPick((curr) => ({
          rowId,
          field: fieldKey,
          highlightedIdx: opts.length ? ((curr?.highlightedIdx ?? -1) + 1) % opts.length : -1,
        }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveQuickPick((curr) => ({
          rowId,
          field: fieldKey,
          highlightedIdx: opts.length ? ((curr?.highlightedIdx ?? 0) <= 0 ? opts.length - 1 : curr.highlightedIdx - 1) : -1,
        }));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setActiveQuickPick(null);
        setGuidedSession(null);
        return;
      }
      if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        const chosen = activeQuickPick.highlightedIdx >= 0 && opts[activeQuickPick.highlightedIdx]
          ? opts[activeQuickPick.highlightedIdx]
          : null;
        commitGuidedStep(rowId, fieldKey, chosen, medState);
        return;
      }
      if (e.key === 'Tab' && e.shiftKey) {
        setActiveQuickPick(null);
        setGuidedSession(null);
        handleRowTabKeyDown(e, rowId, fieldKey, isDraftRow);
        return;
      }
    } else if (isCustomPatternStep) {
      if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        commitGuidedStep(rowId, 'pattern', null, medState);
        return;
      }
      if (e.key === 'Tab' && e.shiftKey) {
        setGuidedSession(null);
        handleRowTabKeyDown(e, rowId, fieldKey, isDraftRow);
        return;
      }
    }

    handleRowTabKeyDown(e, rowId, fieldKey, isDraftRow);
  };

  // Open quick options when doctor clicks / tabs into Dosage or Duration (not only in guided flow)
  const openManualQuickPick = (rowId, fieldKey, medState) => {
    const opts = getQuickPickOptions(fieldKey, medState);
    if (!opts.length) return;
    const found = getInitialHighlightIndex(fieldKey, opts, medState);
    const currentVal = fieldKey === 'dosage' ? medState.dosage : medState.duration;
    const idx = found >= 0 ? found : (String(currentVal ?? '').trim() ? -1 : 0);
    setActiveQuickPick((curr) => (
      curr && curr.rowId === rowId && curr.field === fieldKey ? curr : { rowId, field: fieldKey, highlightedIdx: idx }
    ));
  };

  // Defer closing custom pickers on native <select> mousedown so Chrome opens the native menu uninterrupted
  const handleNativeSelectMouseDown = (rowId, fieldKey) => {
    const hasPicker = activeQuickPick?.rowId === rowId && activeQuickPick?.field === fieldKey;
    const hasSession = guidedSession?.rowId === rowId;
    if (!hasPicker && !hasSession) return;
    setTimeout(() => {
      if (hasPicker) {
        setActiveQuickPick((curr) => (curr?.rowId === rowId && curr?.field === fieldKey ? null : curr));
      }
      if (hasSession) {
        setGuidedSession((curr) => (curr?.rowId === rowId ? null : curr));
      }
    }, 0);
  };

  const handleRowFieldBlur = () => {
    setTimeout(() => {
      if (isAdvancingGuidedRef.current) return;
      const activeEl = document.activeElement;
      const activeRow = activeEl?.getAttribute?.('data-med-row') || null;
      const activeField = activeEl?.getAttribute?.('data-med-field') || null;
      setActiveQuickPick((curr) => {
        if (!curr) return null;
        if (activeRow === curr.rowId && activeField === curr.field) return curr;
        return null;
      });
      if (!activeRow || !activeField) {
        setGuidedSession(null);
      }
    }, 0);
  };

  const focusRowField = (rowId, fieldKey) => {
    const selector = `[data-med-row="${rowId}"][data-med-field="${fieldKey}"]`;
    const el = document.querySelector(selector);
    if (el && typeof el.focus === 'function') {
      el.focus();
      return true;
    }
    return false;
  };

  const handleRowTabKeyDown = (e, rowId, fieldKey, isDraftRow = false) => {
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault();
      return;
    }
    if (e.key !== 'Tab') return;
    const currentIdx = ROW_TAB_ORDER.indexOf(fieldKey);
    if (currentIdx === -1) return;
    if (!e.shiftKey) {
      for (let i = currentIdx + 1; i < ROW_TAB_ORDER.length; i += 1) {
        if (focusRowField(rowId, ROW_TAB_ORDER[i])) {
          e.preventDefault();
          return;
        }
      }
      if (!isDraftRow) {
        e.preventDefault();
        newMedNameInputRef.current?.focus();
      }
    } else {
      for (let i = currentIdx - 1; i >= 0; i -= 1) {
        if (focusRowField(rowId, ROW_TAB_ORDER[i])) {
          e.preventDefault();
          return;
        }
      }
    }
  };

  const handleNameKeyDown = (e) => {
    const queryActive = newMedicine.name.trim().length > 0 && debouncedMedQuery.length > 0;
    const suggestionsVisible = showMedSuggestions && queryActive;

    if (e.key === 'Tab') {
      if (!e.shiftKey && newMedicine.name.trim()) {
        e.preventDefault();
        e.stopPropagation();
        if (suggestionsVisible && activeSuggestionIdx >= 0 && activeSuggestionIdx < matchingMedicines.length) {
          selectCommonMedicine(matchingMedicines[activeSuggestionIdx]);
        } else {
          commitManualTypedMedicine();
        }
        return;
      }
      setShowMedSuggestions(false);
      setActiveSuggestionIdx(-1);
      return;
    }

    if (!suggestionsVisible) {
      if (e.key === 'ArrowDown' && newMedicine.name.trim().length > 0) {
        e.preventDefault();
        setDebouncedMedQuery(newMedicine.name.trim());
        setShowMedSuggestions(true);
        setActiveSuggestionIdx(0);
      } else if (e.key === 'Enter' && newMedicine.name.trim().length > 0) {
        e.preventDefault();
        e.stopPropagation();
        commitManualTypedMedicine();
      }
      return;
    }

    const totalOptions = matchingMedicines.length + 1; // +1 for Add New Medicine
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev + 1) % totalOptions);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev <= 0 ? totalOptions - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setShowMedSuggestions(false);
      setActiveSuggestionIdx(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (activeSuggestionIdx >= 0 && activeSuggestionIdx < matchingMedicines.length) {
        selectCommonMedicine(matchingMedicines[activeSuggestionIdx]);
      } else if (activeSuggestionIdx === matchingMedicines.length) {
        openAddCatalogModal();
      } else if (newMedicine.name.trim()) {
        commitManualTypedMedicine();
      }
    }
  };

  const gridThCls =
    'border-b border-r border-[#dce4f2] dark:border-gray-700 last:border-r-0 px-2 py-1.5 whitespace-nowrap font-semibold text-[11px] text-[#334878] dark:text-indigo-200 select-none';
  const gridTdCls =
    'rounded-md border border-[#e6ecf6] dark:border-gray-700 md:rounded-none md:border-0 md:border-b md:border-r md:last:border-r-0 p-0 align-middle whitespace-nowrap focus-within:bg-indigo-50/40 dark:focus-within:bg-indigo-950/30 focus-within:shadow-[inset_0_0_0_1px_#818cf8]';
  const mobileCellLabelCls =
    'md:hidden block px-1.5 pt-1 text-[9px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-none select-none';
  const gridInputCls =
    'w-full h-[30px] md:h-[32px] px-2 py-1 bg-transparent border-0 rounded-none text-[11.5px] text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none';
  const gridSelectCls =
    'w-full h-[30px] md:h-[32px] px-1.5 py-1 bg-transparent border-0 rounded-none text-[11.5px] text-gray-800 dark:text-gray-100 focus:outline-none cursor-pointer';

  const suggestionsOpen = Boolean(showMedSuggestions && newMedicine.name.trim().length > 0 && debouncedMedQuery.length > 0);
  const suggestionBoxStyle = (() => {
    const vw = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1024;
    const maxW = Math.max(240, vw - 16);
    if (!suggestionAnchorRect) {
      return { position: 'fixed', top: 0, left: 8, width: Math.min(340, maxW) };
    }
    const width = Math.min(Math.max(300, suggestionAnchorRect.width), maxW);
    const left = Math.max(8, Math.min(suggestionAnchorRect.left, vw - width - 8));
    return {
      position: 'fixed',
      top: suggestionAnchorRect.bottom + 2,
      left,
      width,
    };
  })();
  const suggestionsListbox = suggestionsOpen ? (
    <ul
      role="listbox"
      aria-label="Matching Medicines"
      style={suggestionBoxStyle}
      className="z-50 max-h-60 overflow-y-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg divide-y divide-gray-100 dark:divide-gray-800"
    >
      {matchingMedicines.length === 0 && (
        <li className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">
          {t.noMatchFound}
        </li>
      )}
      {matchingMedicines.map((medicine, idx) => {
        const candidateMedId = getCandidateMedicineId(medicine);
        const isSelected = medications.some(
          (m) => m.status !== 'CANCELLED' && isSamePrescribedMedicine(m, { ...medicine, medicine_id: candidateMedId })
        );
        const isActive = idx === activeSuggestionIdx;
        const subtitle = [medicine.generic_name, medicine.strength, medicine.medicine_type].filter(Boolean).join(' · ');
        const memRx = medicine._memory?.last_prescription;
        const memHint = memRx
          ? [[memRx.dosage, memRx.dose_unit].filter(Boolean).join(' '), memRx.pattern || memRx.frequency, memRx.duration].filter(Boolean).join(' · ')
          : [medicine.default_dosage, medicine.default_duration].filter(Boolean).join(' • ');
        const isPrevUsed = medicine._badge === 'previously_used';
        return (
          <li key={medicine._suggestionKey || medicine.id} role="option" aria-selected={isActive}>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                selectCommonMedicine(medicine);
              }}
              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                isActive
                  ? 'bg-indigo-50 dark:bg-indigo-900/50'
                  : 'hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-gray-900 dark:text-white truncate">{medicine.name}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                      isPrevUsed
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                    }`}
                  >
                    {isPrevUsed ? t.previouslyUsedBadge : t.catalogBadge}
                  </span>
                </div>
                {subtitle && (
                  <div className="text-[11px] text-indigo-600 dark:text-indigo-400 truncate">
                    {subtitle}
                  </div>
                )}
                {memHint && (
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                    {memHint}
                  </div>
                )}
              </div>
              {isSelected && (
                <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">Added ✓</span>
              )}
            </button>
          </li>
        );
      })}
      <li role="option" aria-selected={activeSuggestionIdx === matchingMedicines.length}>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            openAddCatalogModal();
          }}
          className={`w-full px-3 py-2 text-left text-xs font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 transition-colors ${
            activeSuggestionIdx === matchingMedicines.length
              ? 'bg-indigo-100 dark:bg-indigo-900/60'
              : 'bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t.addNewMedicine}</span>
        </button>
      </li>
    </ul>
  ) : null;

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3 sm:p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex items-center space-x-2">
          <Pill className="w-4 h-4 text-indigo-500" />
          <h3 className="text-xs font-black tracking-widest text-gray-900 dark:text-white uppercase">{t.title}</h3>
          {medications.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-gray-700 text-indigo-700 dark:text-gray-300">
              {medications.length}
            </span>
          )}
        </div>
        {packages && packages.length > 0 && onApplyPackage && (
          <select
            onChange={(e) => {
              const selectedId = Number(e.target.value);
              if (!selectedId) return;
              const targetPkg = packages.find(p => p.id === selectedId);
              if (targetPkg) {
                onApplyPackage(targetPkg);
                e.target.value = '';
              }
            }}
            defaultValue=""
            className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-100 transition-colors outline-none"
          >
            <option value="" disabled>⚡ {language === 'hi' ? 'कोर्स पैकेज लोड करें...' : 'Load Course Package...'}</option>
            {packages.map(p => (
              <option key={p.id} value={p.id}>
                {p.package_name} ({p.medicines?.length || 0} Meds)
              </option>
            ))}
          </select>
        )}
      </div>

      {/* HealthPlix / Excel spreadsheet grid on md+; stacked compact cards on <md (375px/390px) */}
      <div className="border border-[#d8e1f0] dark:border-gray-700 rounded-md overflow-x-visible md:overflow-x-auto bg-white dark:bg-gray-800">
        <table className="med-grid-table block md:table w-full border-collapse text-left text-xs md:min-w-[980px]">
          <thead className="hidden md:table-header-group">
            <tr className="bg-[#eef2fa] dark:bg-gray-900/80">
              <th className={`${gridThCls} w-[30px] text-center`}>#</th>
              <th className={`${gridThCls} w-[62px]`}>Type</th>
              <th className={`${gridThCls} min-w-[185px]`}>Medicine</th>
              <th className={`${gridThCls} w-[74px]`}>Strength</th>
              <th className={`${gridThCls} w-[76px]`}>Route</th>
              <th className={`${gridThCls} w-[56px]`}>Dosage</th>
              <th className={`${gridThCls} w-[64px]`}>Unit</th>
              <th className={`${gridThCls} w-[76px]`}>Timing</th>
              <th className={`${gridThCls} w-[100px]`}>When</th>
              <th className={`${gridThCls} w-[88px]`}>Frequency</th>
              <th className={`${gridThCls} w-[104px]`}>Duration</th>
              <th className={`${gridThCls} w-[48px]`}>Qty</th>
              <th className={`${gridThCls} min-w-[130px]`}>Notes</th>
              <th className={`${gridThCls} w-[34px] text-center`} aria-label="Action" />
            </tr>
          </thead>
          <tbody className="block md:table-row-group divide-y divide-[#e6ecf6] dark:divide-gray-700 md:divide-y-0">
            {medications.map((medication, rowIndex) => {
              const isCancelled = medication.status === 'CANCELLED';
              const medRules = getFieldRules(medication.medicine_type);
              const showInlineDosage = medRules.dosage || Boolean(String(medication.dosage || '').trim());
              const rowKey = String(medication.id);
              const isEditingComp = editingCompositionRowId === rowKey;
              const genericText = String(medication.generic_name || '').trim();
              const canFindAlt = Boolean(medication.medicine_id && genericText);

              return (
                <tr
                  key={medication.id}
                  className={`grid grid-cols-12 gap-1.5 p-2.5 md:p-0 md:table-row ${isCancelled ? 'bg-red-50/50 dark:bg-red-950/20' : 'bg-white dark:bg-gray-800 hover:bg-slate-50/50 dark:hover:bg-gray-800/70'}`}
                >
                  {/* # */}
                  <td className="order-1 col-span-1 flex items-center justify-center rounded-md bg-slate-100 dark:bg-gray-900/60 md:rounded-none md:bg-transparent md:table-cell md:border-b md:border-r border-[#e6ecf6] dark:border-gray-700 px-1.5 py-1 text-center text-[11px] font-semibold text-gray-500 dark:text-gray-400 whitespace-nowrap select-none">
                    {rowIndex + 1}
                  </td>

                  {/* Type */}
                  <td className={`order-2 col-span-3 md:table-cell ${gridTdCls} md:w-[62px]`}>
                    <span className={mobileCellLabelCls}>Type</span>
                    <select
                      data-med-row={rowKey}
                      data-med-field="type"
                      aria-label="Medicine type"
                      value={medication.medicine_type || ''}
                      onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'type', medication, false)}
                      onChange={(e) => updateMedicineType(medication.id, e.target.value)}
                      className={`${gridSelectCls} text-[11px] font-medium text-gray-600 dark:text-gray-300`}
                    >
                      <option value="">—</option>
                      {MEDICINE_TYPES.map((type) => (
                        <option key={type} value={type}>{MEDICINE_TYPE_SHORT[type]}</option>
                      ))}
                    </select>
                  </td>

                  {/* Medicine + inline pencil-edit Generic name subtext */}
                  <td className={`order-3 col-span-7 md:table-cell ${gridTdCls} md:min-w-[185px]`}>
                    <div className="px-2 py-1">
                      <input
                        type="text"
                        data-med-row={rowKey}
                        data-med-field="name"
                        value={medication.name}
                        onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'name', medication, false)}
                        onChange={(e) => updateMedicine(medication.id, 'name', e.target.value)}
                        onBlur={(e) => {
                          const val = (e.target.value || '').trim();
                          if (!val) return;
                          const isDup = medications.some(
                            (m) => m.id !== medication.id && m.status !== 'CANCELLED' && isSamePrescribedMedicine(m, { ...medication, name: val })
                          );
                          if (isDup) {
                            toast.error(
                              language === 'hindi'
                                ? `चेतावनी: "${val}" नाम की दवा पहले से मौजूद है!`
                                : `Warning: "${val}" is already in the prescription!`
                            );
                          }
                        }}
                        placeholder="Medicine Name"
                        className={`w-full bg-transparent border-0 p-0 text-[12px] font-semibold leading-tight text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none ${isCancelled ? 'line-through text-red-700 dark:text-red-400' : ''}`}
                      />
                      <div className="mt-0.5 flex items-center justify-between gap-1">
                        {isEditingComp ? (
                          <input
                            type="text"
                            autoFocus
                            aria-label="Medicine composition or salt"
                            value={medication.generic_name || ''}
                            onChange={(e) => updateMedicine(medication.id, 'generic_name', e.target.value)}
                            onBlur={() => setEditingCompositionRowId(null)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                e.preventDefault();
                                setEditingCompositionRowId(null);
                              }
                            }}
                            placeholder="Generic name"
                            className="w-full bg-transparent border-b border-indigo-400 p-0 text-[10px] leading-tight text-gray-700 dark:text-gray-200 focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingCompositionRowId(rowKey)}
                            title={genericText || 'Edit generic name'}
                            className={`flex items-center gap-1 max-w-[200px] truncate text-[10px] leading-tight hover:text-indigo-600 dark:hover:text-indigo-400 ${
                              genericText ? 'text-gray-500 dark:text-gray-400' : 'text-gray-400 dark:text-gray-500'
                            }`}
                          >
                            <Pencil className="w-2.5 h-2.5 shrink-0 text-blue-500/80" />
                            <span className="truncate">{genericText || 'Generic name'}</span>
                          </button>
                        )}
                        {canFindAlt && !isEditingComp && (
                          <button
                            type="button"
                            onClick={() => toggleAlternatives(medication)}
                            title={t.viewAlternatives}
                            aria-label={t.viewAlternatives}
                            className="shrink-0 px-1 py-0 rounded bg-slate-200/80 dark:bg-gray-700 text-[9px] font-bold text-slate-600 dark:text-gray-300 hover:bg-indigo-100 hover:text-indigo-700 leading-tight"
                          >
                            +
                          </button>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Strength */}
                  <td className={`order-5 col-span-4 md:table-cell ${gridTdCls} md:w-[74px]`}>
                    <span className={mobileCellLabelCls}>Strength</span>
                    <input
                      type="text"
                      data-med-row={rowKey}
                      data-med-field="strength"
                      aria-label="Medicine strength"
                      value={medication.strength || ''}
                      onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'strength', medication, false)}
                      onChange={(e) => updateMedicine(medication.id, 'strength', e.target.value)}
                      placeholder="—"
                      className={gridInputCls}
                    />
                  </td>

                  {/* Route */}
                  <td className={`order-6 col-span-4 md:table-cell ${gridTdCls} md:w-[76px]`}>
                    <span className={mobileCellLabelCls}>Route</span>
                    <select
                      data-med-row={rowKey}
                      data-med-field="route"
                      aria-label="Route"
                      value={medication.route ?? ''}
                      onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'route', medication, false)}
                      onBlur={handleRowFieldBlur}
                      onMouseDown={() => handleNativeSelectMouseDown(rowKey, 'route')}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextMed = { ...medication, route: val };
                        updateMedicine(medication.id, 'route', val);
                        if (guidedSession?.rowId === rowKey && guidedSession.queue[0] === 'route') {
                          commitGuidedStep(rowKey, 'route', null, nextMed);
                        }
                      }}
                      className={gridSelectCls}
                    >
                      <option value="">—</option>
                      {MEDICATION_ROUTES.map((route) => (
                        <option key={route} value={route}>{route}</option>
                      ))}
                    </select>
                    <QuickPickDropdown
                      rowId={rowKey}
                      fieldKey="route"
                      activeQuickPick={activeQuickPick}
                      options={getQuickPickOptions('route', medication)}
                      onSelect={(opt) => commitGuidedStep(rowKey, 'route', opt, medication)}
                    />
                  </td>

                  {/* Dosage */}
                  <td className={`order-7 col-span-2 md:table-cell ${gridTdCls} md:w-[56px]`}>
                    <span className={mobileCellLabelCls}>Dose</span>
                    {showInlineDosage && (
                      <>
                        <input
                          type="text"
                          data-med-row={rowKey}
                          data-med-field="dosage"
                          value={medication.dosage}
                          onFocus={() => { if (!isCancelled) openManualQuickPick(rowKey, 'dosage', medication); }}
                          onClick={() => { if (!isCancelled) openManualQuickPick(rowKey, 'dosage', medication); }}
                          onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'dosage', medication, false)}
                          onBlur={handleRowFieldBlur}
                          onChange={(e) => {
                            const nextVal = medication.dose_unit ? sanitizeDosageInput(e.target.value) : e.target.value;
                            updateMedicine(medication.id, 'dosage', nextVal);
                            if (activeQuickPick?.rowId === rowKey && activeQuickPick?.field === 'dosage') {
                              const opts = getQuickPickOptions('dosage', medication);
                              const matchIdx = opts.findIndex((o) => o.value === String(nextVal).trim());
                              setActiveQuickPick({ rowId: rowKey, field: 'dosage', highlightedIdx: matchIdx });
                            }
                          }}
                          placeholder={getDefaultDosageValue(medication.medicine_type)}
                          className={`${gridInputCls} ${isCancelled ? 'line-through' : ''}`}
                        />
                        <QuickPickDropdown
                          rowId={rowKey}
                          fieldKey="dosage"
                          activeQuickPick={activeQuickPick}
                          options={getQuickPickOptions('dosage', medication)}
                          onSelect={(opt) => commitGuidedStep(rowKey, 'dosage', opt, medication)}
                        />
                      </>
                    )}
                  </td>

                  {/* Unit */}
                  <td className={`order-8 col-span-2 md:table-cell ${gridTdCls} md:w-[64px]`}>
                    <span className={mobileCellLabelCls}>Unit</span>
                    {medRules.doseUnit && (
                      <>
                        <select
                          data-med-row={rowKey}
                          data-med-field="unit"
                          aria-label="Dose unit"
                          value={medication.dose_unit || ''}
                          onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'unit', medication, false)}
                          onBlur={handleRowFieldBlur}
                          onMouseDown={() => handleNativeSelectMouseDown(rowKey, 'unit')}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextMed = { ...medication, dose_unit: val };
                            updateMedicine(medication.id, 'dose_unit', val);
                            if (guidedSession?.rowId === rowKey && guidedSession.queue[0] === 'unit') {
                              commitGuidedStep(rowKey, 'unit', null, nextMed);
                            }
                          }}
                          className={gridSelectCls}
                        >
                          <option value="">—</option>
                          {(() => {
                            const opts = getDoseUnitOptions(medication.medicine_type);
                            const saved = String(medication.dose_unit || '').trim();
                            const list = saved && !opts.includes(saved) ? [saved, ...opts] : opts;
                            return list.map((unit) => <option key={unit} value={unit}>{unit}</option>);
                          })()}
                        </select>
                        <QuickPickDropdown
                          rowId={rowKey}
                          fieldKey="unit"
                          activeQuickPick={activeQuickPick}
                          options={getQuickPickOptions('unit', medication)}
                          onSelect={(opt) => commitGuidedStep(rowKey, 'unit', opt, medication)}
                        />
                      </>
                    )}
                  </td>

                  {/* Timing (Pattern 1-0-1) */}
                  <td className={`order-9 col-span-4 md:table-cell ${gridTdCls} md:w-[76px]`}>
                    <span className={mobileCellLabelCls}>Timing</span>
                    {medication.frequency === 'STAT' ? (
                      <span className="block px-2 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-300">
                        STAT
                      </span>
                    ) : medication.frequency === 'SOS' ? (
                      <span className="block px-2 py-1 text-[11px] text-gray-400">
                        SOS
                      </span>
                    ) : (() => {
                      const slotsForMed = resolveTimingSlots(timingSlots, [medication]);
                      const patternOpts = getPatternOptions(slotsForMed);
                      const storedPattern = String(medication.pattern ?? '').trim();
                      const matchesStandard = Boolean(storedPattern) && patternOpts.some((opt) => opt.value === storedPattern);
                      const isCustomPattern = Boolean(medication._isCustomPattern || (storedPattern && !matchesStandard));
                      const currentPattern = isCustomPattern
                        ? CUSTOM_PATTERN_OPTION
                        : (matchesStandard ? storedPattern : timingToPattern(medication.timing, slotsForMed));
                      return isCustomPattern ? (
                        <input
                          type="text"
                          data-med-row={rowKey}
                          data-med-field="pattern"
                          aria-label="Custom dose pattern"
                          maxLength={50}
                          value={medication.pattern || ''}
                          onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'pattern', medication, false)}
                          onBlur={handleRowFieldBlur}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdate(medications.map((m) => {
                              if (m.id !== medication.id) return m;
                              const next = { ...m, _isCustomPattern: true, pattern: val, timing: [] };
                              return withSyncedAutoQty(next, slotsForMed);
                            }));
                          }}
                          placeholder="1-0-1"
                          className={`${gridInputCls} font-semibold`}
                        />
                      ) : (
                        <>
                          <select
                            data-med-row={rowKey}
                            data-med-field="pattern"
                            aria-label="Dose pattern"
                            value={currentPattern}
                            onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'pattern', medication, false)}
                            onBlur={handleRowFieldBlur}
                            onMouseDown={() => handleNativeSelectMouseDown(rowKey, 'pattern')}
                            onChange={(e) => {
                              const p = e.target.value;
                              if (p === CUSTOM_PATTERN_OPTION) {
                                onUpdate(medications.map((m) => (
                                  m.id === medication.id
                                    ? { ...m, _isCustomPattern: true, pattern: '', timing: [] }
                                    : m
                                )));
                                return;
                              }
                              const nextMed = withSyncedAutoQty({
                                ...medication,
                                _isCustomPattern: false,
                                pattern: p,
                                timing: p ? patternToTiming(p, slotsForMed) : [],
                              }, slotsForMed);
                              onUpdate(medications.map((m) => (m.id === medication.id ? nextMed : m)));
                              if (guidedSession?.rowId === rowKey && guidedSession.queue[0] === 'pattern') {
                                commitGuidedStep(rowKey, 'pattern', null, nextMed);
                              }
                            }}
                            className={`${gridSelectCls} font-semibold`}
                          >
                            <option value="">—</option>
                            {patternOpts.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.value}</option>
                            ))}
                            <option value={CUSTOM_PATTERN_OPTION}>Custom</option>
                          </select>
                          <QuickPickDropdown
                            rowId={rowKey}
                            fieldKey="pattern"
                            activeQuickPick={activeQuickPick}
                            options={getQuickPickOptions('pattern', medication)}
                            onSelect={(opt) => commitGuidedStep(rowKey, 'pattern', opt, medication)}
                          />
                        </>
                      );
                    })()}
                  </td>

                  {/* When (Food Relation) */}
                  <td className={`order-10 col-span-4 md:table-cell ${gridTdCls} md:w-[100px]`}>
                    <span className={mobileCellLabelCls}>When</span>
                    {medication.frequency !== 'STAT' && medRules.food && (
                      <>
                        <select
                          data-med-row={rowKey}
                          data-med-field="food"
                          aria-label={t.foodRelation}
                          value={medication.foodRelation ? mapFoodRelationToForm(medication.foodRelation, medication.foodRelation) : ''}
                          onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'food', medication, false)}
                          onBlur={handleRowFieldBlur}
                          onMouseDown={() => handleNativeSelectMouseDown(rowKey, 'food')}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextMed = { ...medication, foodRelation: val };
                            updateMedicine(medication.id, 'foodRelation', val);
                            if (guidedSession?.rowId === rowKey && guidedSession.queue[0] === 'food') {
                              commitGuidedStep(rowKey, 'food', null, nextMed);
                            }
                          }}
                          className={gridSelectCls}
                        >
                          <option value="">—</option>
                          <option value="beforeFood">{t.beforeFood}</option>
                          <option value="afterFood">{t.afterFood}</option>
                          <option value="withFood">{t.withFood}</option>
                          <option value="noRelation">{t.noRelation}</option>
                        </select>
                        <QuickPickDropdown
                          rowId={rowKey}
                          fieldKey="food"
                          activeQuickPick={activeQuickPick}
                          options={getQuickPickOptions('food', medication)}
                          onSelect={(opt) => commitGuidedStep(rowKey, 'food', opt, medication)}
                        />
                      </>
                    )}
                  </td>

                  {/* Frequency (own dedicated column — zero empty gap) */}
                  <td className={`order-11 col-span-4 md:table-cell ${gridTdCls} md:w-[88px]`}>
                    <span className={mobileCellLabelCls}>Freq</span>
                    <select
                      data-med-row={rowKey}
                      data-med-field="frequency"
                      aria-label={t.frequency}
                      value={medication.frequency || 'Daily'}
                      onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'frequency', medication, false)}
                      onBlur={handleRowFieldBlur}
                      onMouseDown={() => handleNativeSelectMouseDown(rowKey, 'frequency')}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextMed = applyQuickPickOption('frequency', { value: val }, medication, true);
                        updateMedicineFrequency(medication.id, val);
                        if (guidedSession?.rowId === rowKey && guidedSession.queue[0] === 'frequency') {
                          commitGuidedStep(rowKey, 'frequency', null, nextMed);
                        }
                      }}
                      className={gridSelectCls}
                    >
                      {medication.frequency && !FREQUENCY_OPTIONS.some(([value]) => value === medication.frequency) && (
                        <option value={medication.frequency}>{medication.frequency}</option>
                      )}
                      {FREQUENCY_OPTIONS.map(([value]) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                    <QuickPickDropdown
                      rowId={rowKey}
                      fieldKey="frequency"
                      activeQuickPick={activeQuickPick}
                      options={getQuickPickOptions('frequency', medication)}
                      onSelect={(opt) => commitGuidedStep(rowKey, 'frequency', opt, medication)}
                    />
                  </td>

                  {/* Duration: [number | Days/Weeks/Months/Years] in one cell */}
                  <td className={`order-12 col-span-8 md:table-cell ${gridTdCls} md:w-[104px]`}>
                    <span className={mobileCellLabelCls}>Duration</span>
                    {medication.frequency !== 'STAT' && (() => {
                      const parsedDur = parseDuration(medication.duration);
                      if (parsedDur.raw) {
                        // Legacy / unrecognised text duration: keep editable as-is so nothing is lost
                        return (
                          <input
                            type="text"
                            data-med-row={rowKey}
                            data-med-field="duration"
                            aria-label={t.duration}
                            title={`${t.legacyDuration} ${parsedDur.raw}`}
                            value={medication.duration || ''}
                            onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'duration', medication, false)}
                            onChange={(e) => updateMedicine(medication.id, 'duration', e.target.value)}
                            className={gridInputCls}
                          />
                        );
                      }
                      const durUnit = parsedDur.value ? parsedDur.unit : (medication._durationUnit || 'Days');
                      return (
                        <div className="flex items-center h-[32px]">
                          <input
                            type="text"
                            inputMode="numeric"
                            data-med-row={rowKey}
                            data-med-field="duration"
                            aria-label={t.duration}
                            value={parsedDur.value}
                            onFocus={() => { if (!isCancelled) openManualQuickPick(rowKey, 'duration', medication); }}
                            onClick={() => { if (!isCancelled) openManualQuickPick(rowKey, 'duration', medication); }}
                            onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'duration', medication, false)}
                            onBlur={handleRowFieldBlur}
                            onChange={(e) => {
                              const nextVal = e.target.value.replace(/[^\d.]/g, '').slice(0, 4);
                              updateMedicineDuration(medication.id, nextVal, durUnit);
                              if (activeQuickPick?.rowId === rowKey && activeQuickPick?.field === 'duration') {
                                const opts = getQuickPickOptions('duration', medication);
                                const matchIdx = opts.findIndex((o) => Number(o.value) === Number(nextVal) && o.unit === durUnit);
                                setActiveQuickPick({ rowId: rowKey, field: 'duration', highlightedIdx: nextVal ? matchIdx : -1 });
                              }
                            }}
                            placeholder="5"
                            className={`${gridInputCls} !w-[34px] shrink-0 !pr-0.5 text-right`}
                          />
                          <select
                            data-med-row={rowKey}
                            data-med-field="durationUnit"
                            aria-label="Duration unit"
                            value={durUnit}
                            onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'durationUnit', medication, false)}
                            onChange={(e) => updateMedicineDuration(medication.id, parsedDur.value, e.target.value)}
                            className={`${gridSelectCls} !px-0.5 min-w-0 flex-1`}
                          >
                            {DURATION_UNITS.map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                          <QuickPickDropdown
                            rowId={rowKey}
                            fieldKey="duration"
                            activeQuickPick={activeQuickPick}
                            options={getQuickPickOptions('duration', medication)}
                            onSelect={(opt) => commitGuidedStep(rowKey, 'duration', opt, medication)}
                          />
                        </div>
                      );
                    })()}
                  </td>

                  {/* Qty */}
                  <td className={`order-13 col-span-4 md:table-cell ${gridTdCls} md:w-[48px]`}>
                    <span className={mobileCellLabelCls}>Qty</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      data-med-row={rowKey}
                      data-med-field="quantity"
                      aria-label="Quantity"
                      value={medication.quantity ?? ''}
                      onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'quantity', medication, false)}
                      onChange={(e) => updateMedicine(medication.id, 'quantity', e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="—"
                      className={gridInputCls}
                    />
                  </td>

                  {/* Notes (Instructions) */}
                  <td className={`order-14 col-span-12 md:table-cell ${gridTdCls} md:min-w-[130px]`}>
                    <span className={mobileCellLabelCls}>Notes</span>
                    <input
                      type="text"
                      data-med-row={rowKey}
                      data-med-field="instructions"
                      aria-label={t.instructions}
                      value={medication.instructions || ''}
                      onKeyDown={(e) => handleRowFieldKeyDown(e, rowKey, 'instructions', medication, false)}
                      onChange={(e) => updateMedicine(medication.id, 'instructions', e.target.value)}
                      placeholder={medication.frequency === 'SOS' ? 'Reason / notes' : ''}
                      className={gridInputCls}
                    />
                  </td>

                  {/* Action (subtle Delete / Discontinue icon only) */}
                  <td className="order-4 col-span-1 flex items-center justify-center md:table-cell md:border-b border-gray-200 dark:border-gray-700 px-1 py-1 text-center align-middle whitespace-nowrap md:w-[34px]">
                    {isItemSaved(medication) ? (
                      <button
                        type="button"
                        onClick={() => toggleMedicineStatus(medication.id)}
                        title={isCancelled ? 'Reactivate' : 'Discontinue'}
                        aria-label={isCancelled ? 'Reactivate' : 'Discontinue'}
                        className={`p-1 rounded transition-colors ${
                          isCancelled
                            ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                            : 'text-gray-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                        }`}
                      >
                        {isCancelled ? <RotateCcw className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => removeMedicine(medication.id)}
                        title="Remove unsaved medicine"
                        aria-label="Remove unsaved medicine"
                        className="p-1 rounded text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}

            {/* Bottom empty "Add Medicine" row — all other cells stay clean & blank until medicine is selected */}
            <tr className="grid grid-cols-12 gap-1.5 p-2 md:p-0 md:table-row bg-white dark:bg-gray-800">
              <td className="col-span-1 flex items-center justify-center rounded-md bg-slate-50 dark:bg-gray-900/50 md:rounded-none md:bg-transparent md:table-cell md:border-r border-[#e6ecf6] dark:border-gray-700 px-1.5 py-1 text-center text-[11px] font-semibold text-gray-400 dark:text-gray-500 whitespace-nowrap select-none">
                {medications.length + 1}
              </td>
              <td className="col-span-3 rounded-md border border-[#e6ecf6] md:rounded-none md:border-0 md:border-r dark:border-gray-700 md:table-cell p-0 align-middle whitespace-nowrap focus-within:bg-indigo-50/40">
                <select
                  aria-label="New medicine type"
                  value={newMedicine.medicine_type || ''}
                  onChange={(e) => handleNewMedicineTypeChange(e.target.value)}
                  className={`${gridSelectCls} text-[11px] text-gray-500 dark:text-gray-400`}
                >
                  <option value="" />
                  {MEDICINE_TYPES.map((type) => (
                    <option key={type} value={type}>{MEDICINE_TYPE_SHORT[type]}</option>
                  ))}
                </select>
              </td>
              <td className="col-span-8 rounded-md border border-[#e6ecf6] md:rounded-none md:border-0 md:border-r dark:border-gray-700 md:table-cell p-0 align-middle whitespace-nowrap focus-within:bg-indigo-50/40 focus-within:shadow-[inset_0_0_0_1px_#818cf8]">
                <input
                  ref={newMedNameInputRef}
                  type="text"
                  data-med-row="new"
                  data-med-field="name"
                  value={newMedicine.name}
                  onFocus={() => setShowMedSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowMedSuggestions(false), 150)}
                  onKeyDown={handleNameKeyDown}
                  onChange={(e) => {
                    resetAlternatives();
                    setGuidedSession(null);
                    setActiveQuickPick(null);
                    const wasCatalogFilled = catalogFilled;
                    if (wasCatalogFilled) setCatalogFilled(false);
                    setNewMedicine((prev) => ({
                      ...prev,
                      medicine_id: null,
                      name: e.target.value,
                      generic_name: '',
                      strength: '',
                      ...(wasCatalogFilled ? { medicine_type: '', dose_unit: '' } : {}),
                    }));
                    setShowMedSuggestions(true);
                  }}
                  placeholder={t.addMedicine}
                  className={gridInputCls}
                />
                {suggestionsListbox && (typeof document !== 'undefined' ? createPortal(suggestionsListbox, document.body) : suggestionsListbox)}
              </td>
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell border-r border-[#e6ecf6] dark:border-gray-700" />
              <td className="hidden md:table-cell" />
            </tr>
          </tbody>
        </table>
      </div>

      {/* Alternatives / Substitute brands panel (only shown when doctor toggles + on a medicine) */}
      {showAlternatives && selectedSourceMed && (
        <div className="mt-3 p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60">
          <p className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 mb-1.5">
            {t.alternativesTitle}
          </p>
          {loadingSubstitutes ? (
            <p className="text-[11px] text-indigo-700 dark:text-indigo-400">{t.loadingAlternatives}</p>
          ) : alternativesError ? (
            <p className="text-[11px] text-rose-700 dark:text-rose-400">{alternativesError}</p>
          ) : substitutes.length === 0 ? (
            <p className="text-[11px] text-gray-600 dark:text-gray-300">{t.noAlternatives}</p>
          ) : (
            <div className="flex flex-col gap-1">
              {substitutes.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => selectCommonMedicine(sub)}
                  className="w-full text-left px-2.5 py-1.5 rounded-md bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 hover:border-purple-400 flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-gray-900 dark:text-white">{sub.name}</span>
                    {(sub.generic_name || sub.strength || sub.manufacturer) && (
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 ml-1.5">
                        ({[sub.generic_name, sub.strength, sub.manufacturer].filter(Boolean).join(' · ')})
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                    Switch Brand
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <MedicineFormModal
        isOpen={showCatalogModal}
        title={t.addNewMedicine}
        subtitle="Add a medicine to your clinic's catalog."
        gradientCls="bg-gradient-to-br from-indigo-500 to-purple-600"
        icon={Pill}
        form={catalogForm}
        setForm={setCatalogForm}
        onSubmit={handleSaveNewCatalogMedicine}
        onCancel={() => setShowCatalogModal(false)}
        isSubmitting={isSavingCatalogMed}
        submitLabel={t.addMedicine}
        existingMedicines={customMedicines}
        language={language}
      />
    </div>
  );
}

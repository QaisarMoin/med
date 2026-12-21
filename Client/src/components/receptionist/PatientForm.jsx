import React from 'react';
import { Save, Volume2, Stethoscope, User, Phone, Activity, Heart, Thermometer, Droplets, Weight, Ruler, Wind, Check, Eye, EyeOff, Brain, Lock, UserCheck, Users, AlertTriangle, Receipt, CreditCard, RotateCcw } from 'lucide-react';
import BirthHistorySection from './BirthHistorySection';
import { useTheme } from '../../context/ThemeContext';
import { patientAPI, billingAPI } from '../../services/api';
import BillItemsBuilder from '../billing/BillItemsBuilder';
import PatientReportsUpload from './PatientReportsUpload';
import { formatDateIST, getTodayIST, toISTDateString } from '../../utils/date.util';
import { PAYMENT_MODES, round2, formatINR } from '../../utils/billing.util';
import {
  PATIENT_TITLES,
  getGenderForTitle,
  parsePatientNameTitle,
  composePatientName,
  stripPatientTitle,
  computeDobFromAge,
} from '../../utils/patientTitle.util';

const maskPhone = (phone) => {
  if (!phone) return '—';
  if (phone.length < 5) return 'XXXXX';
  return phone.slice(0, 5) + 'XXXXX';
};

export default function PatientForm({ 
  patientData, 
  onChange, 
  onSave, 
  onClearForm = null,
  loading, 
  language,
  voiceFilledFields = {},
  translations,
  clinicDoctors = [],
  userRole,
  isPediatricNeurology = false,
  isHistoricalMode = false,
  onViewOpdBill = null,
  onViewServiceBill = null,
  onCreateManualOpdBill = null,
  billBuilderRef = null,
  onPhoneCandidatesChange,
  reportsProps = null,
}) {
  const [revealPhone, setRevealPhone] = React.useState(false);
  const [matchState, setMatchState] = React.useState({
    loading: false,
    checked: false,
    exactMatch: null,
    candidates: []
  });
  const [acknowledgedMatchId, setAcknowledgedMatchId] = React.useState(null);
  const [dismissedSoftDupKey, setDismissedSoftDupKey] = React.useState('');
  const [opdFeeLoading, setOpdFeeLoading] = React.useState(false);

  const lastCheckedPhoneRef = React.useRef((patientData.phone || '').replace(/\D/g, '').slice(0, 10));
  const candidatesRef = React.useRef([]);
  const opdAmountTouchedRef = React.useRef(false);
  const prevDoctorForFeeRef = React.useRef(patientData.assigned_doctor_id ?? '');
  const opdFetchReqIdRef = React.useRef(0);
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const t = translations[language];
  const { isDark } = useTheme();

  const cleanPhone = (patientData.phone || '').replace(/\D/g, '').slice(0, 10);
  const cleanName = (patientData.name || '').trim();
  const cleanFullName = composePatientName(patientData.name_title, cleanName);
  const dobMode = patientData.dob_mode === 'age' ? 'age' : 'dob';
  const ageInput = patientData.age_input ?? '';
  const ageUnit = patientData.age_unit || 'years';
  const cleanDob = patientData.date_of_birth
    ? toISTDateString(patientData.date_of_birth)
    : '';

  // Helper to match Name (title-stripped) and DOB/Age against cached candidates in memory
  const findCandidateMatch = (name, dob, candidatesList) => {
    if (!name || !dob || !Array.isArray(candidatesList) || candidatesList.length === 0) {
      return null;
    }
    const normName = stripPatientTitle(name);
    const normDob = dob ? toISTDateString(dob) : '';
    const enteredAgeNum = patientData.age !== '' && patientData.age !== null && patientData.age !== undefined
      ? Number(patientData.age)
      : null;

    return candidatesList.find(c => {
      const candNormName = stripPatientTitle(c.name);
      if (!normName || candNormName !== normName) return false;
      const candNormDob = c.date_of_birth ? toISTDateString(c.date_of_birth) : '';
      if (normDob && candNormDob === normDob) return true;
      if (dobMode === 'age' && enteredAgeNum !== null && Number.isFinite(enteredAgeNum)) {
        if (enteredAgeNum >= 1 && (ageUnit === 'years' || enteredAgeNum >= 1)) {
          return c.age !== null && c.age !== undefined && Number(c.age) === enteredAgeNum;
        }
        if (enteredAgeNum === 0 && Number(c.age) === 0 && candNormDob && normDob) {
          const diffDays = Math.abs(new Date(candNormDob) - new Date(normDob)) / (1000 * 60 * 60 * 24);
          return Number.isFinite(diffDays) && diffDays <= 45;
        }
      }
      return false;
    }) || null;
  };

  // Helper to detect potential duplicate: Same Name (title-stripped) + Same Phone, but DIFFERENT DOB
  const softDuplicateCandidate = React.useMemo(() => {
    if (!cleanName || cleanName.length < 2 || !cleanDob || matchState.exactMatch || patientData.patient_code) return null;
    const normName = stripPatientTitle(cleanFullName);
    const list = matchState.candidates || [];
    return list.find(c => {
      const candNormName = stripPatientTitle(c.name);
      const candNormDob = c.date_of_birth ? String(c.date_of_birth).slice(0, 10) : '';
      return candNormName === normName && candNormDob && candNormDob !== cleanDob;
    }) || null;
  }, [cleanName, cleanFullName, cleanDob, matchState.exactMatch, matchState.candidates, patientData.patient_code]);

  const currentSoftDupKey = softDuplicateCandidate
    ? `${cleanPhone}|${cleanName.toLowerCase()}|${cleanDob}`
    : '';
  const showSoftDuplicateWarning = Boolean(
    softDuplicateCandidate && dismissedSoftDupKey !== currentSoftDupKey
  );
  const isDoctorLockedInProgress = Boolean(patientData.id && patientData.status === 'in progress');
  const isMatchAcknowledged = Boolean(
    (matchState.exactMatch && acknowledgedMatchId === matchState.exactMatch.id) ||
    (patientData.patient_code && matchState.exactMatch && patientData.patient_code === matchState.exactMatch.patient_code)
  );

  // Core identification: Name (>= 2 chars), 10-digit Phone, and valid Date of Birth
  const hasCoreIdentification = Boolean(
    cleanName.length >= 2 &&
    cleanPhone.length === 10 &&
    cleanDob
  );

  // Form remains strictly locked unless ALL 3 core identification fields are present!
  const isUnlocked = Boolean(
    hasCoreIdentification && (
      patientData.patient_code ||
      patientData.isUnlocked ||
      (matchState.checked && !matchState.exactMatch)
    )
  );

  React.useEffect(() => {
    // If any core identification field is removed/missing, ensure isUnlocked resets to false
    if (!hasCoreIdentification && patientData.isUnlocked) {
      console.log('[UNLOCK-GUARD] 🔒 Name, Phone, or DOB removed -> Locking form (isUnlocked = false)');
      onChange('isUnlocked', false);
    }

    const prevPhone = lastCheckedPhoneRef.current;
    const phoneChanged = cleanPhone !== prevPhone;

    if (phoneChanged) {
      console.log(`[MATCH-STEP 1] 📞 Phone changed: "${prevPhone}" -> "${cleanPhone}"`);
      lastCheckedPhoneRef.current = cleanPhone;
      candidatesRef.current = [];
      setAcknowledgedMatchId(null);
      opdAmountTouchedRef.current = false;

      // STEP 2: Clear previous match state immediately so old messages don't linger
      console.log('[MATCH-STEP 2] 🧹 Resetting matchState & clearing sidebar candidates');
      setMatchState({ loading: false, checked: false, exactMatch: null, candidates: [] });
      onPhoneCandidatesChange?.([], false);

      // If a previous patient was loaded and the user changed the phone, reset loaded identity
      if (patientData.patient_code && prevPhone) {
        console.log('[MATCH-STEP 2b] 🔄 Resetting previous loaded patient_code/id due to phone change');
        onChange('patient_code', '');
        onChange('id', null);
        onChange('opd_bill_id', null);
        onChange('opd_bill_number', null);
        onChange('isUnlocked', false);
        onChange('visit_type', 'new');
      }

      if (cleanPhone.length < 10) {
        console.log(`[MATCH-STEP 3] ⏸️ Incomplete phone (${cleanPhone.length}/10 digits). Waiting for full number.`);
        return;
      }
    }

    if (cleanPhone.length === 10) {
      // REQUIREMENT 1: If phone is unchanged and candidates are already in memory, re-check in memory instantly!
      if (!phoneChanged && candidatesRef.current && candidatesRef.current.length > 0) {
        const memMatch = findCandidateMatch(cleanFullName, cleanDob, candidatesRef.current);
        if (memMatch) {
          console.log(`[MATCH-IN-MEMORY] 🎯 Exact match found against candidate in memory: "${memMatch.name}" (isTodayActive: ${memMatch.isTodayActive})`);
          setMatchState(prev => ({
            ...prev,
            exactMatch: memMatch,
            checked: true
          }));
        } else {
          if (matchState.exactMatch) {
            console.log(`[MATCH-IN-MEMORY] ℹ️ Exact match cleared (Name or DOB changed away from candidate).`);
            setMatchState(prev => ({ ...prev, exactMatch: null }));
            setAcknowledgedMatchId(null);
          }
          if (cleanName.length >= 2 && cleanDob) {
            onChange('isUnlocked', true);
            onChange('visit_type', 'new');
          }
        }
        return;
      }

      // Initial fetch for this 10-digit phone number
      let isSubscribed = true;
      setMatchState(prev => ({ ...prev, loading: true }));
      console.log(`[MATCH-STEP 3] 🔍 Calling matchPatient API: phone=${cleanPhone}, name="${cleanName}", dob="${cleanDob}"`);

      const checkMatch = async () => {
        try {
          const res = await patientAPI.matchPatient({
            phone: cleanPhone,
            name: cleanFullName || undefined,
            date_of_birth: cleanDob || undefined,
            age: dobMode === 'age' ? patientData.age : undefined,
            age_mode: dobMode === 'age',
            age_unit: dobMode === 'age' ? ageUnit : undefined
          });
          if (!isSubscribed) return;

          const data = res.data?.data || res.data;
          const candidates = data?.candidates || [];
          candidatesRef.current = candidates;

          const exactMatch = findCandidateMatch(cleanFullName, cleanDob, candidates) || data?.exactMatch || null;

          console.log(`[MATCH-STEP 4] 📥 Match API response received:`, {
            candidatesCount: candidates.length,
            hasExactMatch: Boolean(exactMatch),
            exactMatchName: exactMatch?.name || null,
            isTodayActive: exactMatch?.isTodayActive || false
          });

          setMatchState({
            loading: false,
            checked: true,
            exactMatch,
            candidates
          });

          // STEP 5: Notify parent to update sidebar with candidates
          console.log(`[MATCH-STEP 5] 📤 Syncing ${candidates.length} candidates to sidebar (isActive: true)`);
          onPhoneCandidatesChange?.(candidates, true);

          // STEP 6: If all 3 fields are filled and NO exact match, unlock for new patient
          if (cleanName.length >= 2 && cleanDob && !exactMatch) {
            console.log('[MATCH-STEP 6] 🔓 No exact match found for Name + DOB. Unlocking form as new patient.');
            onChange('isUnlocked', true);
            onChange('visit_type', 'new');
          }
        } catch (err) {
          console.error('[MATCH-ERR] ❌ Error checking patient match:', err);
          if (isSubscribed) {
            setMatchState({ loading: false, checked: true, exactMatch: null, candidates: [] });
            onPhoneCandidatesChange?.([], true);
            if (cleanName.length >= 2 && cleanDob) {
              onChange('isUnlocked', true);
            }
          }
        }
      };

      const timer = setTimeout(checkMatch, 300);
      return () => {
        isSubscribed = false;
        clearTimeout(timer);
      };
    } else {
      setMatchState({ loading: false, checked: false, exactMatch: null, candidates: [] });
      onPhoneCandidatesChange?.([], false);
    }
  }, [cleanPhone, cleanFullName, cleanName, cleanDob, dobMode, ageUnit, patientData.age, hasCoreIdentification, patientData.isUnlocked]);

  const renderFieldWithIndicator = (fieldName, label, required = false) => {
    const isVoiceFilled = voiceFilledFields[fieldName];
    
    return (
      <div className="relative">
        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
          {isVoiceFilled && (
            <span className="ml-2 inline-flex items-center text-[10px] text-blue-600 text-blue-600 dark:text-blue-400">
              <Volume2 className="w-3 h-3 mr-1" />
              {language === 'hi' ? 'वॉइस से' : 'Voice'}
            </span>
          )}
        </label>
      </div>
    );
  };

  const isDoctorRole = userRole === 'doctor';
  const todayIST = getTodayIST();
  const effectiveAppointmentDate = patientData.appointment_date
    ? toISTDateString(patientData.appointment_date)
    : todayIST;
  const isFutureAppointment = Boolean(effectiveAppointmentDate && effectiveAppointmentDate > todayIST);
  const isHistoricalPatient = Boolean(isHistoricalMode || patientData.status === 'historical');
  const isExistingVisit = Boolean(patientData.id);
  const visitPurpose = patientData.visit_purpose === 'service' ? 'service' : 'consultation';
  const isServiceOnly = visitPurpose === 'service';
  const isOpdAutoBillEligible = Boolean(
    !isDoctorRole &&
    !isHistoricalPatient &&
    !isFutureAppointment &&
    !isExistingVisit &&
    !isServiceOnly
  );

  // Prefill Visit Fee + GST from clinic_services / clinics fallback whenever doctor changes on a new visit
  React.useEffect(() => {
    if (isDoctorRole || isHistoricalPatient || isExistingVisit || isServiceOnly) return;
    if (typeof billingAPI?.getOpdFee !== 'function') return;

    const doctorKey = patientData.assigned_doctor_id ?? '';
    if (prevDoctorForFeeRef.current !== doctorKey) {
      opdAmountTouchedRef.current = false;
      prevDoctorForFeeRef.current = doctorKey;
    }

    let cancelled = false;
    const reqId = ++opdFetchReqIdRef.current;
    setOpdFeeLoading(true);

    billingAPI
      .getOpdFee(patientData.assigned_doctor_id || undefined)
      .then((res) => {
        if (cancelled || opdFetchReqIdRef.current !== reqId) return;
        const feeData = res.data?.data || res.data || {};
        const priceNum = Math.max(0, round2(feeData.price ?? 0));
        const gstNum = Math.max(0, round2(feeData.gst_percent ?? 0));
        const gstAmt = round2((priceNum * gstNum) / 100);
        const totalPayableVal = round2(priceNum + gstAmt);

        onChangeRef.current('consultation_fees', String(priceNum));
        onChangeRef.current('opd_service_id', feeData.service_id ?? null);
        onChangeRef.current('opd_service_name', feeData.name || 'OPD Consultation');
        onChangeRef.current('opd_gst_percent', gstNum);
        onChangeRef.current('opd_fee_source', feeData.source || 'clinic_default');
        if (!opdAmountTouchedRef.current) {
          onChangeRef.current('opd_payment_amount', String(totalPayableVal));
        }
      })
      .catch(() => {
        // Silently retain existing consultation_fees if opd-fee endpoint fails
      })
      .finally(() => {
        if (!cancelled && opdFetchReqIdRef.current === reqId) {
          setOpdFeeLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [patientData.assigned_doctor_id, isDoctorRole, isHistoricalPatient, isExistingVisit, isServiceOnly]);

  const opdFeeNum = Math.max(0, round2(patientData.consultation_fees || 0));
  const opdGstPercent = Math.max(0, round2(patientData.opd_gst_percent || 0));
  const opdGstAmount = round2((opdFeeNum * opdGstPercent) / 100);
  const opdTotalPayable = round2(opdFeeNum + opdGstAmount);
  const opdCollect = patientData.opd_collect !== false;
  const opdPaymentMode = patientData.opd_payment_mode || 'CASH';
  const opdPaymentAmountRaw = patientData.opd_payment_amount;
  const opdPaymentAmountNum =
    opdPaymentAmountRaw === '' || opdPaymentAmountRaw === undefined || opdPaymentAmountRaw === null
      ? opdTotalPayable
      : Math.max(0, round2(opdPaymentAmountRaw));
  const isOpdAmountExceeded = Boolean(
    isOpdAutoBillEligible && opdTotalPayable > 0 && opdCollect && opdPaymentAmountNum > opdTotalPayable
  );
  const isOpdAmountZeroWhileCollecting = Boolean(
    isOpdAutoBillEligible && opdTotalPayable > 0 && opdCollect && opdPaymentAmountNum <= 0
  );
  const canCreateManualOpdOnLoaded = Boolean(
    !isDoctorRole &&
    isExistingVisit &&
    !isServiceOnly &&
    !patientData.opd_bill_id &&
    ['in', 'in progress', 'completed'].includes(patientData.status)
  );

  // Find the currently selected doctor name (for doctor pre-fill display)
  const selectedDoctor = clinicDoctors.find(d => d.id === patientData.assigned_doctor_id || d.id === Number(patientData.assigned_doctor_id));

  return (
    <div className="h-full flex flex-col pt-2 relative bg-white rounded-3xl">
      <div className="flex-1 overflow-y-auto px-6 pb-24 scrollbar-hide">
        
        {/* === SECTION 1: PATIENT IDENTIFICATION === */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <User className="w-4 h-4 text-indigo-500" />
              <h2 className="text-xs font-bold text-gray-800 dark:text-gray-200 dark:text-gray-100 tracking-wider uppercase">
                {language === 'hi' ? '1. मरीज़ पहचान (Identification)' : '1. Patient Identification'}
              </h2>
            </div>
            {patientData.patient_code && (
              <span className="px-2 py-0.5 rounded-lg text-xs font-mono font-bold bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Code: {patientData.patient_code}
              </span>
            )}
          </div>
          
          <div className="space-y-4">
            {/* Row 1: Title + Name, Phone & Date of Birth / Age */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                {renderFieldWithIndicator('name', t.name, true)}
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Title"
                    value={patientData.name_title || ''}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      const autoGender = getGenderForTitle(nextTitle);
                      if (autoGender) {
                        onChange({ name_title: nextTitle, gender: autoGender });
                      } else {
                        onChange('name_title', nextTitle);
                      }
                    }}
                    className="w-[82px] shrink-0 px-2 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800"
                  >
                    <option value="">{language === 'hi' ? 'शीर्षक' : 'Title'}</option>
                    {PATIENT_TITLES.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={patientData.name}
                    onChange={(e) => onChange('name', e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800"
                    placeholder="Patient name"
                  />
                </div>
              </div>

              <div>
                {renderFieldWithIndicator('phone', t.phone, true)}
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={revealPhone ? patientData.phone : maskPhone(patientData.phone)}
                    required
                    maxLength={10}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      onChange('phone', val);
                    }}
                    onFocus={() => setRevealPhone(true)}
                    className={`w-full pl-3 pr-10 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium bg-white dark:bg-gray-800 ${revealPhone ? 'text-gray-800 dark:text-gray-100' : 'text-gray-400'}`}
                    placeholder="10-digit mobile number"
                  />
                  <button
                    type="button"
                    onClick={() => setRevealPhone(!revealPhone)}
                    className="absolute right-2 p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
                    title={revealPhone ? "Hide Info" : "Reveal to Edit"}
                  >
                    {revealPhone ? <EyeOff className="w-4 h-4 text-gray-400" /> : <Eye className="w-4 h-4 text-blue-500" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="relative">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                      {dobMode === 'age'
                        ? (language === 'hi' ? 'आयु' : 'Age')
                        : (language === 'hi' ? 'जन्म तिथि' : 'Date of Birth')}
                      <span className="text-red-500 ml-1">*</span>
                      {(voiceFilledFields['date_of_birth'] || voiceFilledFields['age']) && (
                        <span className="ml-2 inline-flex items-center text-[10px] text-blue-600 dark:text-blue-400">
                          <Volume2 className="w-3 h-3 mr-1" />
                          {language === 'hi' ? 'वॉइस से' : 'Voice'}
                        </span>
                      )}
                    </label>
                    <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5 border border-gray-200 dark:border-gray-700">
                      <button
                        type="button"
                        onClick={() => {
                          if (dobMode !== 'dob') {
                            onChange({ dob_mode: 'dob', age_input: '', date_of_birth: null, age: '' });
                          }
                        }}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-colors ${
                          dobMode === 'dob'
                            ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                        }`}
                      >
                        DOB
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (dobMode !== 'age') {
                            onChange({ dob_mode: 'age', date_of_birth: null, age: '', age_input: '' });
                          }
                        }}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-colors ${
                          dobMode === 'age'
                            ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                        }`}
                      >
                        {language === 'hi' ? 'आयु' : 'Age'}
                      </button>
                    </div>
                  </div>

                  {dobMode === 'dob' ? (
                    <>
                      <input
                        type="date"
                        id="date_of_birth"
                        value={patientData.date_of_birth
                          ? toISTDateString(patientData.date_of_birth)
                          : ''}
                        max={getTodayIST()}
                        onChange={(e) => {
                          const dob = e.target.value; // YYYY-MM-DD
                          let nextAge = '';
                          if (dob) {
                            const today = new Date();
                            const birthDate = new Date(dob);
                            let years = today.getFullYear() - birthDate.getFullYear();
                            const monthDiff = today.getMonth() - birthDate.getMonth();
                            if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) years -= 1;
                            nextAge = String(Math.max(0, years));
                          }
                          onChange({ dob_mode: 'dob', date_of_birth: dob || null, age: nextAge, age_input: '' });
                        }}
                        style={{ colorScheme: isDark ? 'dark' : 'light' }}
                        className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800"
                      />
                      {patientData.date_of_birth && (() => {
                        const dob = new Date(patientData.date_of_birth);
                        const now = new Date();
                        const totalMonths = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth()) - (now.getDate() < dob.getDate() ? 1 : 0);
                        const years = Math.floor(totalMonths / 12);
                        const months = totalMonths % 12;
                        return (
                          <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                            {language === 'hi'
                              ? `आयु: ${years > 0 ? `${years} वर्ष ` : ''}${months > 0 ? `${months} माह` : years === 0 ? '< 1 माह' : ''}`
                              : `Age: ${years > 0 ? `${years}y ` : ''}${months > 0 ? `${months}m` : years === 0 ? '< 1 month' : ''}`
                            }
                          </p>
                        );
                      })()}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          id="age_input"
                          min="1"
                          max={ageUnit === 'years' ? 150 : ageUnit === 'months' ? 120 : 365}
                          value={ageInput}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^\d]/g, '');
                            const maxLimit = ageUnit === 'years' ? 150 : ageUnit === 'months' ? 120 : 365;
                            const num = raw ? Math.min(maxLimit, parseInt(raw, 10)) : '';
                            const { dateOfBirth, ageYears } = computeDobFromAge(num, ageUnit);
                            onChange({
                              dob_mode: 'age',
                              age_input: num === '' ? '' : String(num),
                              age_unit: ageUnit,
                              date_of_birth: dateOfBirth,
                              age: ageYears,
                            });
                          }}
                          placeholder={language === 'hi' ? 'उम्र लिखें' : 'Enter age'}
                          className="w-24 flex-1 min-w-0 px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800"
                        />
                        <select
                          aria-label="Age unit"
                          value={ageUnit}
                          onChange={(e) => {
                            const nextUnit = e.target.value;
                            const { dateOfBirth, ageYears } = computeDobFromAge(ageInput, nextUnit);
                            onChange({
                              dob_mode: 'age',
                              age_unit: nextUnit,
                              date_of_birth: dateOfBirth,
                              age: ageYears,
                            });
                          }}
                          className="w-[94px] shrink-0 px-2 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800"
                        >
                          <option value="years">{language === 'hi' ? 'वर्ष' : 'Years'}</option>
                          <option value="months">{language === 'hi' ? 'माह' : 'Months'}</option>
                          <option value="days">{language === 'hi' ? 'दिन' : 'Days'}</option>
                        </select>
                      </div>
                      {patientData.date_of_birth && (
                        <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                          {language === 'hi'
                            ? `अनुमानित जन्म तिथि: ${formatDateIST(patientData.date_of_birth, 'DD MMM YYYY')}`
                            : `Approx. DOB: ${formatDateIST(patientData.date_of_birth, 'DD MMM YYYY')}`}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Match Alert & Badges */}
            {matchState.loading && (
              <p className="text-xs text-indigo-600 dark:text-indigo-400 animate-pulse font-medium">
                🔍 {language === 'hi' ? 'मरीज़ रिकॉर्ड चेक हो रहा है...' : 'Verifying patient records...'}
              </p>
            )}

            {matchState.exactMatch && matchState.exactMatch.isTodayActive && !isMatchAcknowledged && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-700/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-fadeIn">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-800/40 flex items-center justify-center text-rose-700 dark:text-rose-300 shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
                        {language === 'hi' ? '🚨 मरीज़ आज पहले से सक्रिय है!' : '🚨 Patient Already Active Today!'}
                      </p>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-200/80 dark:bg-rose-800 text-rose-900 dark:text-rose-100">
                        {matchState.exactMatch.patient_code}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 uppercase">
                        {matchState.exactMatch.status}
                      </span>
                    </div>
                    <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                      {matchState.exactMatch.name} • {language === 'hi' ? 'आज की लाइव कतार में पहले से मौजूद है। डुप्लीकेट विज़िट बनाने के बजाय मौजूदा रिकॉर्ड अपडेट करें।' : 'Already in today\'s active queue. Load existing record to update instead of creating a duplicate entry.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      const em = matchState.exactMatch;
                      const parsed = parsePatientNameTitle(em.name);
                      setAcknowledgedMatchId(em.id);
                      opdAmountTouchedRef.current = false;
                      onChange({
                        id: em.id,
                        name_title: parsed.title || patientData.name_title || '',
                        name: parsed.name || patientData.name,
                        patient_code: em.patient_code,
                        visit_type: em.visit_type || 'revisit',
                        status: em.status,
                        opd_bill_id: em.opd_bill_id || null,
                        opd_bill_number: em.opd_bill_number || null,
                        service_bill_id: em.service_bill_id || null,
                        service_bill_number: em.service_bill_number || null,
                        today_bill_id: em.service_bill_id || em.opd_bill_id || null,
                        today_bill_number: em.service_bill_number || em.opd_bill_number || null,
                        today_visit_patient_id: em.id,
                        dob_mode: 'dob',
                        age_input: '',
                        ...(em.date_of_birth ? { date_of_birth: em.date_of_birth } : {}),
                        ...(em.age !== null && em.age !== undefined ? { age: String(em.age) } : {}),
                        ...(em.doctor_id ? { assigned_doctor_id: String(em.doctor_id) } : {}),
                        ...(em.appointment_date ? { appointment_date: String(em.appointment_date).slice(0, 10) } : {}),
                        ...(em.gender ? { gender: em.gender } : {}),
                        ...(em.email ? { email: em.email } : {}),
                        ...(em.address ? { address: em.address } : {}),
                        isUnlocked: true,
                      });
                    }}
                    className="flex-1 sm:flex-none px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> {language === 'hi' ? 'सक्रिय मरीज़ लोड करें (अपडेट)' : 'Load Active Patient (Update)'}
                  </button>
                </div>
              </div>
            )}

            {matchState.exactMatch && !matchState.exactMatch.isTodayActive && !isMatchAcknowledged && (
              <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-fadeIn ${
                matchState.exactMatch.isInactiveDeleted
                  ? 'bg-slate-50 dark:bg-slate-900/40 border-slate-300 dark:border-slate-700'
                  : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700/50'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    matchState.exactMatch.isInactiveDeleted
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      : 'bg-amber-100 dark:bg-amber-800/40 text-amber-700 dark:text-amber-300'
                  }`}>
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={`text-sm font-bold ${
                        matchState.exactMatch.isInactiveDeleted
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-amber-900 dark:text-amber-200'
                      }`}>
                        {matchState.exactMatch.isInactiveDeleted
                          ? (language === 'hi' ? 'निष्क्रिय / हटाया गया मरीज़ मिला!' : 'Inactive / Deleted Patient Found!')
                          : (language === 'hi' ? 'मौजूदा मरीज़ मिला!' : 'Existing Patient Record Found!')}
                      </p>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                        matchState.exactMatch.isInactiveDeleted
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                          : 'bg-amber-200/80 dark:bg-amber-800 text-amber-900 dark:text-amber-100'
                      }`}>
                        {matchState.exactMatch.patient_code}
                      </span>
                      {matchState.exactMatch.isInactiveDeleted && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          {language === 'hi' ? 'निष्क्रिय / Deleted' : 'Inactive / Deleted'}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs mt-0.5 ${
                      matchState.exactMatch.isInactiveDeleted
                        ? 'text-slate-600 dark:text-slate-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}>
                      {matchState.exactMatch.isInactiveDeleted
                        ? `${matchState.exactMatch.name} • ${language === 'hi' ? 'पुराने रिकॉर्ड हटाए गए थे। नए विज़िट के लिए इसी Patient Code के साथ पुनः सक्रिय करें (पुराने विज़िट छिपे रहेंगे)।' : 'Previous visits were deleted. Re-activate to start a new visit under this Patient Code (deleted visits remain hidden).'}`
                        : `${matchState.exactMatch.name} • ${matchState.exactMatch.last_visit ? `${language === 'hi' ? 'अंतिम विज़िट' : 'Last Visit'}: ${formatDateIST(matchState.exactMatch.last_visit, 'DD/MM/YYYY')}` : ''}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      const em = matchState.exactMatch;
                      const parsed = parsePatientNameTitle(em.name);
                      const isEmToday = !em.isInactiveDeleted && String(em.appointment_date || '').slice(0, 10) === todayIST;
                      setAcknowledgedMatchId(em.id);
                      opdAmountTouchedRef.current = false;
                      onChange({
                        id: null,
                        opd_bill_id: isEmToday ? (em.opd_bill_id || null) : null,
                        opd_bill_number: isEmToday ? (em.opd_bill_number || null) : null,
                        service_bill_id: isEmToday ? (em.service_bill_id || null) : null,
                        service_bill_number: isEmToday ? (em.service_bill_number || null) : null,
                        today_bill_id: isEmToday ? (em.service_bill_id || em.opd_bill_id || null) : null,
                        today_bill_number: isEmToday ? (em.service_bill_number || em.opd_bill_number || null) : null,
                        today_visit_patient_id: isEmToday ? em.id : null,
                        name_title: parsed.title || patientData.name_title || '',
                        name: parsed.name || patientData.name,
                        patient_code: em.patient_code,
                        visit_type: 'revisit',
                        dob_mode: 'dob',
                        age_input: '',
                        ...(em.date_of_birth ? { date_of_birth: em.date_of_birth } : {}),
                        ...(em.age !== null && em.age !== undefined ? { age: String(em.age) } : {}),
                        ...(em.gender ? { gender: em.gender } : {}),
                        ...(em.email ? { email: em.email } : {}),
                        ...(em.address ? { address: em.address } : {}),
                        isUnlocked: true,
                      });
                    }}
                    className={`flex-1 sm:flex-none px-3.5 py-2 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 ${
                      matchState.exactMatch.isInactiveDeleted
                        ? 'bg-indigo-600 hover:bg-indigo-700'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {matchState.exactMatch.isInactiveDeleted
                      ? (language === 'hi' ? 'पुनः सक्रिय करें (नया विज़िट)' : 'Re-activate & Start New Visit')
                      : (language === 'hi' ? 'मरीज़ लोड करें' : 'Load Patient')}
                  </button>
                  {!matchState.exactMatch.isInactiveDeleted && (
                    <button
                      type="button"
                      onClick={() => {
                        const em = matchState.exactMatch;
                        setAcknowledgedMatchId(em.id);
                        opdAmountTouchedRef.current = false;
                        onChange('id', null);
                        onChange('opd_bill_id', null);
                        onChange('opd_bill_number', null);
                        onChange('patient_code', em.patient_code);
                        onChange('visit_type', 'revisit');
                        onChange('isUnlocked', true);
                      }}
                      className="flex-1 sm:flex-none px-3.5 py-2 bg-white dark:bg-gray-800 border border-amber-300 dark:border-amber-600 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-gray-700 rounded-xl text-xs font-semibold transition-all text-center"
                    >
                      {language === 'hi' ? 'आगे बढ़ें (Revisit)' : 'Continue (Revisit)'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {showSoftDuplicateWarning && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-fadeIn">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-800/40 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0 mt-0.5">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        {language === 'hi'
                          ? '⚠️ संभावित डुप्लीकेट मरीज़ (नाम और फ़ोन पहले से मौजूद है)'
                          : '⚠️ Possible Duplicate: Same Name & Phone Exists with Different DOB'}
                      </p>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-200/80 dark:bg-amber-800 text-amber-900 dark:text-amber-100">
                        {softDuplicateCandidate.patient_code}
                      </span>
                      {softDuplicateCandidate.isInactiveDeleted && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          {language === 'hi' ? 'निष्क्रिय / Deleted' : 'Inactive / Deleted'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                      {softDuplicateCandidate.name} • {language === 'hi' ? 'मौजूदा DOB' : 'Existing DOB'}:{' '}
                      <strong>{formatDateIST(softDuplicateCandidate.date_of_birth, 'DD MMM YYYY')}</strong>
                      {language === 'hi'
                        ? '। क्या आप इसी पुराने मरीज़ का रिकॉर्ड खोलना चाहते हैं?'
                        : '. Did you mean to load this existing patient instead of creating a duplicate?'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const cand = softDuplicateCandidate;
                      const parsed = parsePatientNameTitle(cand.name);
                      setAcknowledgedMatchId(cand.id);
                      opdAmountTouchedRef.current = false;
                      onChange({
                        name_title: parsed.title || patientData.name_title || '',
                        name: parsed.name || patientData.name,
                        date_of_birth: cand.date_of_birth,
                        dob_mode: 'dob',
                        age_input: '',
                        ...(cand.age !== null && cand.age !== undefined ? { age: String(cand.age) } : {}),
                        patient_code: cand.patient_code,
                        visit_type: 'revisit',
                        ...(cand.isTodayActive ? {
                          id: cand.id,
                          status: cand.status,
                          opd_bill_id: cand.opd_bill_id || null,
                          opd_bill_number: cand.opd_bill_number || null,
                          service_bill_id: cand.service_bill_id || null,
                          service_bill_number: cand.service_bill_number || null,
                          today_bill_id: cand.service_bill_id || cand.opd_bill_id || null,
                          today_bill_number: cand.service_bill_number || cand.opd_bill_number || null,
                          today_visit_patient_id: cand.id,
                          ...(cand.doctor_id ? { assigned_doctor_id: String(cand.doctor_id) } : {}),
                          ...(cand.appointment_date ? { appointment_date: String(cand.appointment_date).slice(0, 10) } : {}),
                        } : (() => {
                          const isCandToday = !cand.isInactiveDeleted && String(cand.appointment_date || '').slice(0, 10) === todayIST;
                          return {
                            id: null,
                            opd_bill_id: isCandToday ? (cand.opd_bill_id || null) : null,
                            opd_bill_number: isCandToday ? (cand.opd_bill_number || null) : null,
                            service_bill_id: isCandToday ? (cand.service_bill_id || null) : null,
                            service_bill_number: isCandToday ? (cand.service_bill_number || null) : null,
                            today_bill_id: isCandToday ? (cand.service_bill_id || cand.opd_bill_id || null) : null,
                            today_bill_number: isCandToday ? (cand.service_bill_number || cand.opd_bill_number || null) : null,
                            today_visit_patient_id: isCandToday ? cand.id : null,
                          };
                        })()),
                        ...(cand.gender ? { gender: cand.gender } : {}),
                        ...(cand.email ? { email: cand.email } : {}),
                        ...(cand.address ? { address: cand.address } : {}),
                        isUnlocked: true,
                      });
                    }}
                    className="flex-1 sm:flex-none px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                  >
                    {language === 'hi' ? 'पुराना रिकॉर्ड लोड करें' : 'Use Existing Patient'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedSoftDupKey(currentSoftDupKey)}
                    className="flex-1 sm:flex-none px-3 py-1.5 bg-white dark:bg-gray-800 border border-amber-300 dark:border-amber-600 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-gray-700 rounded-xl text-xs font-semibold transition-all"
                  >
                    {language === 'hi' ? 'अलग व्यक्ति है' : 'Separate Person'}
                  </button>
                </div>
              </div>
            )}

            {matchState.candidates.length > 0 && !matchState.exactMatch && !patientData.patient_code && !showSoftDuplicateWarning && (
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/40 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <p className="text-xs text-blue-700 dark:text-blue-300">
                  {matchState.candidates.length > 1
                    ? (language === 'hi'
                      ? 'इस फ़ोन नंबर से कई मरीज़ जुड़े हैं। कृपया आगे बढ़ने से पहले Recent Patients पैनल में मिलते-जुलते रिकॉर्ड देखें। यदि यह परिवार का नया सदस्य है, तो नया पंजीकरण जारी रख सकते हैं।'
                      : 'Multiple patient records are linked to this phone number. Please review the matches in the Recent Patients panel before continuing. If this is a new family member, you can continue with a new registration.')
                    : (language === 'hi'
                      ? `यह फ़ोन नंबर परिवार के सदस्य (${matchState.candidates[0].name}) से लिंक है। नया मरीज़ रजिस्टर होगा।`
                      : `This phone is linked with family member (${matchState.candidates[0].name}). Registering as a separate New Patient.`)}
                </p>
              </div>
            )}

            {/* Lock prompt only displayed when form is locked AND no existing match banner is demanding user action */}
            {!isUnlocked && !matchState.exactMatch && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                <Lock className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>
                  {language === 'hi'
                    ? 'बाकी क्लिनिकल विकल्प अनलॉक करने के लिए कृपया नाम, 10-अंकों का फ़ोन और जन्म तिथि या आयु भरें।'
                    : 'Please enter Name, 10-digit Phone, and Date of Birth or Age to unlock remaining form details.'
                  }
                </span>
              </div>
            )}
          </div>
        </div>

        {/* === PROGRESSIVELY UNLOCKED SECTIONS === */}
        <div className={`space-y-6 transition-all duration-300 ${!isUnlocked ? 'opacity-40 pointer-events-none select-none' : ''}`}>
          
          {/* === SECTION 1B: CLINICAL VISIT DETAILS === */}
          <div className="mb-6">
            <div className="flex items-center space-x-2 mb-4">
              <Stethoscope className="w-4 h-4 text-indigo-500" />
              <h2 className="text-xs font-bold text-gray-800 dark:text-gray-200 dark:text-gray-100 tracking-wider uppercase">
                {language === 'hi' ? '2. विज़िट विवरण (Visit Details)' : '2. Visit Details'}
              </h2>
            </div>
            
            <div className="space-y-4">

            {/* Purpose of Visit (Consultation vs Service / Test Only) */}
            <div>
              {renderFieldWithIndicator(
                'visit_purpose',
                language === 'hi' ? 'विज़िट का उद्देश्य (Purpose of Visit)' : 'Purpose of Visit',
                true
              )}
              <div className="relative">
                <select
                  aria-label="Purpose of Visit"
                  value={visitPurpose}
                  onChange={(e) => onChange('visit_purpose', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800 appearance-none"
                >
                  <option value="consultation">
                    {language === 'hi' ? 'परामर्श (Consultation)' : 'Consultation'}
                  </option>
                  <option value="service">
                    {language === 'hi' ? 'केवल सेवा (Service / Test Only)' : 'Service / Test Only'}
                  </option>
                </select>
                <div className="absolute right-3 top-[10px] pointer-events-none">
                  <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </div>
            </div>

            {/* Row 2: Gender & Doctor (Doctor visible & required for both Consultation and Service) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                {renderFieldWithIndicator('gender', t.gender, true)}
                <div className="relative">
                  <select
                    value={patientData.gender}
                    onChange={(e) => onChange('gender', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800 appearance-none"
                  >
                    <option value="">Select</option>
                    <option value="male">{t.male}</option>
                    <option value="female">{t.female}</option>
                    <option value="other">{t.other}</option>
                  </select>
                  <div className="absolute right-3 top-[10px] pointer-events-none">
                    <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                  </div>
                </div>
              </div>
              <div>
                {renderFieldWithIndicator('assigned_doctor_id', t.doctor || 'Doctor', true)}
                <div className="relative">
                  {isDoctorRole ? (
                    <div className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900/50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 font-medium flex items-center gap-1.5 cursor-not-allowed">
                      <Stethoscope className="w-3.5 h-3.5" />
                      {selectedDoctor ? selectedDoctor.name : (language === 'hi' ? 'आप (डॉक्टर)' : 'You')}
                    </div>
                  ) : (
                    <>
                      <select
                        value={patientData.assigned_doctor_id || ''}
                        disabled={isDoctorLockedInProgress}
                        onChange={(e) => onChange('assigned_doctor_id', e.target.value || null)}
                        className={`w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800 appearance-none pr-8 truncate ${
                          isDoctorLockedInProgress ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-900' : ''
                        }`}
                      >
                        <option value="">Select</option>
                        {clinicDoctors.map(doc => (
                          <option key={doc.id} value={doc.id}>{doc.name}</option>
                        ))}
                      </select>
                      <div className="absolute right-3 top-[10px] pointer-events-none">
                        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                      </div>
                      {isDoctorLockedInProgress && (
                        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                          <Lock className="w-3 h-3 shrink-0" />
                          {language === 'hi'
                            ? 'परामर्श जारी है — डॉक्टर अभी बदला नहीं जा सकता'
                            : 'Locked — Doctor is currently consulting this patient'}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Row 3: Chief Complaint & Appointment Date */}
            <div className={`grid grid-cols-1 ${isServiceOnly ? '' : 'sm:grid-cols-2'} gap-4`}>
              {!isServiceOnly && (
              <div>
                {renderFieldWithIndicator('chiefComplaint', t.chiefComplaint || 'Chief Complaint')}
                <input
                  type="text"
                  value={patientData.chiefComplaint}
                  onChange={(e) => onChange('chiefComplaint', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800"
                  placeholder="Main reason"
                />
              </div>
              )}
              <div>
                <div className="relative">
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                    {language === 'hi' ? 'अपॉइंटमेंट तिथि' : 'Appointment Date'}
                    <span className="text-red-500 ml-1">*</span>
                    {voiceFilledFields['appointment_date'] && (
                      <span className="ml-2 inline-flex items-center text-[10px] text-blue-600 dark:text-blue-400">
                        <Volume2 className="w-3 h-3 mr-1" />
                        {language === 'hi' ? 'वॉइस से' : 'Voice'}
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    id="appointment_date"
                    value={patientData.appointment_date
                      ? toISTDateString(patientData.appointment_date)
                      : getTodayIST()}
                    min={getTodayIST()}
                    onChange={(e) => onChange('appointment_date', e.target.value)}
                    style={{ colorScheme: isDark ? 'dark' : 'light' }}
                    className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800"
                  />
                  {patientData.appointment_date && patientData.appointment_date > getTodayIST() ? (
                    <p className="mt-1 text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                      📅 {language === 'hi' ? 'भविष्य का अपॉइंटमेंट (Scheduled)' : 'Future Appointment (Scheduled)'}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                      ✓ {language === 'hi' ? 'आज का वॉक-इन (Live Queue)' : "Today's Visit (Live Queue)"}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Row 4: Visit Type & Consultation Fee (Consultation only) */}
            {!isServiceOnly && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                {renderFieldWithIndicator('visit_type', language === 'hi' ? 'प्रकार' : 'Visit Type')}
                <div className="relative">
                  <select
                    value={patientData.visit_type || 'new'}
                    onChange={(e) => onChange('visit_type', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800 appearance-none"
                  >
                    <option value="new">{language === 'hi' ? 'नया (New)' : 'New'}</option>
                    <option value="revisit">{language === 'hi' ? 'पुनः (Revisit)' : 'Revisit'}</option>
                  </select>
                  <div className="absolute right-3 top-[10px] pointer-events-none">
                    <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                  </div>
                </div>
              </div>
              <div>
                {renderFieldWithIndicator('consultation_fees', 'Visit Fee (₹)')}
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={patientData.consultation_fees ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      onChange('consultation_fees', val);
                      if (!opdAmountTouchedRef.current) {
                        const nextFee = Math.max(0, round2(val || 0));
                        const nextTotal = round2(nextFee + round2((nextFee * opdGstPercent) / 100));
                        onChange('opd_payment_amount', String(nextTotal));
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800"
                    placeholder="Default"
                  />
                  <div className="absolute right-3 top-[10px] pointer-events-none">
                    <span className="text-gray-400 text-sm font-medium">₹</span>
                  </div>
                </div>
                {!isDoctorRole && !isHistoricalPatient && !isExistingVisit && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                    {opdFeeLoading ? (
                      <span>Loading consultation fee...</span>
                    ) : opdTotalPayable <= 0 ? (
                      <span>Fee ₹ 0.00 — No OPD bill will be generated</span>
                    ) : (
                      <>
                        <span>
                          {opdGstPercent > 0
                            ? `GST (${opdGstPercent}%): ${formatINR(opdGstAmount)}`
                            : 'GST: ₹ 0.00'}
                        </span>
                        <span className="font-semibold text-gray-700 dark:text-gray-200">
                          Total Payable: {formatINR(opdTotalPayable)}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Inline Service Bill / Add Items to Today's Existing Bill */}
            {isServiceOnly && (patientData.today_bill_id || patientData.service_bill_id || patientData.opd_bill_id) && (() => {
              const activeTodayBillId = patientData.today_bill_id || patientData.service_bill_id || patientData.opd_bill_id;
              const activeTodayBillNumber = patientData.today_bill_number || patientData.service_bill_number || patientData.opd_bill_number;
              const viewBillHandler = patientData.service_bill_id ? onViewServiceBill : (onViewOpdBill || onViewServiceBill);
              const badgeLabel = patientData.service_bill_id
                ? `Service bill: ${activeTodayBillNumber || `#${activeTodayBillId}`}`
                : `Today's bill: ${activeTodayBillNumber || `#${activeTodayBillId}`}`;
              return (
                <div
                  data-testid="existing-service-bill-badge"
                  className="p-3 rounded-xl bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800/60 flex items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 text-xs text-teal-800 dark:text-teal-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <Receipt className="w-4 h-4 shrink-0" />
                      <span>{badgeLabel}</span>
                    </div>
                    <span className="text-[11px] text-teal-700/90 dark:text-teal-300/90 pl-6">
                      {language === 'hi'
                        ? 'नए टेस्ट/सर्विस आइटम इसी बिल में जुड़ेंगे।'
                        : 'New service items will be added to this existing bill.'}
                    </span>
                  </div>
                  {viewBillHandler && (
                    <button
                      type="button"
                      onClick={() => viewBillHandler(activeTodayBillId)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-gray-800 text-teal-700 dark:text-teal-300 border border-teal-300 dark:border-teal-700 hover:bg-teal-100 dark:hover:bg-teal-900/40 transition-colors"
                    >
                      View
                    </button>
                  )}
                </div>
              );
            })()}

            {isServiceOnly && (
              <div className="p-4 rounded-2xl bg-gray-50/80 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                <BillItemsBuilder ref={billBuilderRef} doctors={clinicDoctors} />
              </div>
            )}

            {/* Existing Visit OPD Bill Badge / Manual Action (hidden for doctor and service-only mode) */}
            {!isDoctorRole && !isServiceOnly && isExistingVisit && patientData.opd_bill_id && (
              <div
                data-testid="existing-opd-bill-badge"
                className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  <Receipt className="w-4 h-4 shrink-0" />
                  <span>
                    OPD bill: {patientData.opd_bill_number || `#${patientData.opd_bill_id}`}
                  </span>
                </div>
                {onViewOpdBill && (
                  <button
                    type="button"
                    onClick={() => onViewOpdBill(patientData.opd_bill_id)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-gray-800 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                  >
                    View
                  </button>
                )}
              </div>
            )}

            {canCreateManualOpdOnLoaded && onCreateManualOpdBill && (
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-between gap-3">
                <div className="text-xs font-medium text-indigo-800 dark:text-indigo-200">
                  {language === 'hi'
                    ? 'इस विज़िट के लिए अभी तक OPD बिल नहीं बना है।'
                    : 'No OPD bill generated for this visit yet.'}
                </div>
                <button
                  type="button"
                  onClick={() => onCreateManualOpdBill(patientData)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shrink-0"
                >
                  Create OPD Bill
                </button>
              </div>
            )}

            {/* OPD Payment Section (walk-in today only, non-doctor, fee > 0) */}
            {isOpdAutoBillEligible && opdTotalPayable > 0 && (
              <div
                data-testid="opd-payment-section"
                className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wide">
                    <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{language === 'hi' ? 'OPD भुगतान' : 'OPD Payment'}</span>
                  </div>
                  <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-0.5">
                    <button
                      type="button"
                      onClick={() => onChange('opd_collect', true)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                        opdCollect
                          ? 'bg-indigo-600 text-white'
                          : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      Collect now
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange('opd_collect', false)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                        !opdCollect
                          ? 'bg-amber-600 text-white'
                          : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      Keep pending
                    </button>
                  </div>
                </div>

                {opdCollect ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">
                        Payment Mode
                      </label>
                      <select
                        aria-label="OPD Payment Mode"
                        value={opdPaymentMode}
                        onChange={(e) => onChange('opd_payment_mode', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                      >
                        {PAYMENT_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                          Amount (₹)
                        </label>
                        {opdPaymentAmountNum !== opdTotalPayable && (
                          <button
                            type="button"
                            onClick={() => {
                              opdAmountTouchedRef.current = false;
                              onChange('opd_payment_amount', String(opdTotalPayable));
                            }}
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Full ({formatINR(opdTotalPayable)})
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        aria-label="OPD Payment Amount"
                        min="0"
                        max={opdTotalPayable}
                        step="0.01"
                        value={opdPaymentAmountRaw ?? String(opdTotalPayable)}
                        onChange={(e) => {
                          opdAmountTouchedRef.current = true;
                          onChange('opd_payment_amount', e.target.value);
                        }}
                        className={`w-full px-2.5 py-1.5 text-sm border rounded-lg bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 ${
                          isOpdAmountExceeded || isOpdAmountZeroWhileCollecting
                            ? 'border-red-500 focus:border-red-500'
                            : 'border-gray-200 dark:border-gray-700'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">
                        {opdPaymentMode === 'UPI' || opdPaymentMode === 'CARD'
                          ? 'Reference / Txn No.'
                          : 'Reference No. (Optional)'}
                      </label>
                      <input
                        type="text"
                        aria-label="OPD Payment Reference"
                        value={patientData.opd_reference_no || ''}
                        onChange={(e) => onChange('opd_reference_no', e.target.value)}
                        placeholder={
                          opdPaymentMode === 'UPI'
                            ? 'UPI Ref / UTR'
                            : opdPaymentMode === 'CARD'
                              ? 'Card Auth / Last 4'
                              : 'Optional'
                        }
                        className="w-full px-2.5 py-1.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                    OPD bill of {formatINR(opdTotalPayable)} will be created with PENDING status.
                  </p>
                )}

                {isOpdAmountExceeded && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    Payment amount cannot exceed Total Payable ({formatINR(opdTotalPayable)}).
                  </p>
                )}
                {isOpdAmountZeroWhileCollecting && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    Enter payment amount above ₹ 0.00 or select Keep pending.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* === SECTION 2: CONTACT === */}
        <div className="mb-6">
          <div className="flex items-center space-x-2 mb-4">
            <Phone className="w-4 h-4 text-indigo-500" />
            <h2 className="text-xs font-bold text-gray-800 dark:text-gray-200 dark:text-gray-100 tracking-wider uppercase">Contact</h2>
          </div>
          
          <div className="space-y-4">
            {/* Row 1: Email */}
            <div>
              {renderFieldWithIndicator('email', t.email)}
              <input
                type="email"
                value={patientData.email}
                onChange={(e) => onChange('email', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800"
                placeholder="patient@email.com"
              />
            </div>

            {/* Row 2: Address & Consent */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-8">
                {renderFieldWithIndicator('address', t.address)}
                <input
                  type="text"
                  value={patientData.address}
                  onChange={(e) => onChange('address', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-200 dark:text-gray-100 bg-white dark:bg-gray-800"
                  placeholder="Full address"
                />
              </div>
              <div className="sm:col-span-4 flex items-end pb-0.5">
                <label className="flex items-center space-x-2 px-3 py-2 rounded-lg bg-indigo-50/50 border border-indigo-100/50 cursor-pointer group w-full h-[38px]">
                  <input
                    type="checkbox"
                    id="consent_given"
                    checked={patientData.consent_given || false}
                    onChange={(e) => onChange('consent_given', e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold text-gray-700 dark:text-gray-200 leading-tight">Patient Verified</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* === SECTION 2.5: BIRTH HISTORY + DOB + HC (Conditional for Pediatric Neurology) === */}
        {isPediatricNeurology && (
          <>
            <BirthHistorySection
              birthHistory={patientData.birth_history}
              onChange={onChange}
              voiceFilledFields={voiceFilledFields}
              language={language}
            />

            {/* Head Circumference Section (DOB moved to top-level Row 1 — common for all clinic types) */}
            <div className="mb-6 rounded-2xl border border-purple-100 dark:border-purple-900/40 bg-gradient-to-b from-purple-50/30 to-transparent dark:from-purple-950/20 dark:to-transparent overflow-hidden transition-all">
              {/* Section Header */}
              <div className="w-full px-4 py-3 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <div className="w-7 h-7 rounded-lg bg-purple-500/10 dark:bg-purple-400/20 flex items-center justify-center text-purple-600 dark:text-purple-400">
                    <Brain className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-bold text-gray-800 dark:text-gray-100 tracking-wider uppercase">
                      {language === 'hi' ? 'न्यूरो मेट्रिक्स' : 'Neuro Metrics'}
                    </h2>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-medium">
                      Pediatric Neurology
                    </span>
                  </div>
                </div>
              </div>

              {/* Head Circumference only — DOB is now a top-level field for all clinics */}
              <div className="px-4 pb-4">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1.5">
                    {language === 'hi' ? 'सिर का घेरा — cm (Head Circumference)' : 'Head Circumference (cm)'}
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      id="head_circumference_cm"
                      step="0.1"
                      min="10"
                      max="80"
                      value={patientData.head_circumference_cm || ''}
                      onChange={(e) => onChange('head_circumference_cm', e.target.value)}
                      placeholder={language === 'hi' ? 'उदा. 42.5' : 'e.g. 42.5'}
                      className="w-full px-3 py-2 pr-10 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all font-medium text-gray-800 dark:text-gray-200 bg-white dark:bg-gray-800"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 font-semibold pointer-events-none">cm</span>
                  </div>
                  <p className="mt-1 text-[10px] text-gray-400 dark:text-gray-500">
                    {language === 'hi' ? 'WHO Z-score स्वचालित गणना होगी' : 'WHO Z-score will be auto-calculated'}
                  </p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* === SECTION 3: VITAL SIGNS === */}
        <div>
          <div className="flex items-center space-x-2 mb-4">
            <Activity className="w-4 h-4 text-indigo-500" />
            <h2 className="text-xs font-bold text-gray-800 dark:text-gray-200 dark:text-gray-100 tracking-wider uppercase">Vital Signs</h2>
          </div>
          
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            
            {/* BP Card */}
            <div className={`p-2.5 rounded-xl border transition-colors ${voiceFilledFields['bp'] ? 'bg-red-50 border-red-200' : 'bg-red-50/50 border-red-100'}`}>
              <div className="flex items-center space-x-1.5 text-red-500 mb-1">
                <Heart className="w-3.5 h-3.5" />
                <label className="text-[11px] font-bold">Blood Pressure</label>
              </div>
              <input
                type="text"
                value={patientData.bp || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^\d/-\s]/g, '');
                  onChange('bp', val);
                }}
                className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400 dark:placeholder-gray-500/70"
                placeholder="120/80 or 120-80"
              />
            </div>

            {/* Pulse Rate Card */}
            <div className="p-2.5 rounded-xl border bg-pink-50/50 border-pink-100 transition-colors">
              <div className="flex items-center space-x-1.5 text-pink-500 mb-1">
                <Activity className="w-3.5 h-3.5" />
                <label className="text-[11px] font-bold">Pulse Rate</label>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={patientData.pulse || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, ''); // Digits only
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 300) {
                    onChange('pulse', '300');
                  } else {
                    onChange('pulse', val);
                  }
                }}
                className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400 dark:placeholder-gray-500/70"
                placeholder="20 - 300 bpm"
              />
            </div>

            {/* Temperature Card */}
            <div className={`p-2.5 rounded-xl border transition-colors ${voiceFilledFields['temperature'] ? 'bg-orange-50 border-orange-200' : 'bg-orange-50/50 border-orange-100'}`}>
              <div className="flex items-center space-x-1.5 text-orange-500 mb-1">
                <Thermometer className="w-3.5 h-3.5" />
                <label className="text-[11px] font-bold">Temperature</label>
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={patientData.temperature || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^\d.]/g, ''); // Allow digits and dot
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 115.7) {
                    onChange('temperature', '115.7');
                  } else {
                    onChange('temperature', val);
                  }
                }}
                className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400 dark:placeholder-gray-500/70"
                placeholder="56.7 - 115.7 °F"
              />
            </div>

            {/* Blood Sugar Card */}
            <div className={`p-2.5 rounded-xl border transition-colors ${voiceFilledFields['sugar'] ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200' : 'bg-blue-50/50 dark:bg-blue-900/20 border-blue-100'}`}>
              <div className="flex items-center space-x-1.5 text-blue-500 dark:text-blue-400 mb-1">
                <Droplets className="w-3.5 h-3.5" />
                <label className="text-[11px] font-bold">Blood Sugar</label>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={patientData.sugar || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, ''); // Digits only
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 2000) {
                    onChange('sugar', '2000');
                  } else {
                    onChange('sugar', val);
                  }
                }}
                className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400 dark:placeholder-gray-500/70"
                placeholder="20 - 2000 mg/dl"
              />
            </div>

            {/* Weight Card */}
            <div className={`p-2.5 rounded-xl border transition-colors ${voiceFilledFields['weight'] ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800' : 'bg-green-50/50 dark:bg-green-900/20 border-green-100'}`}>
              <div className="flex items-center space-x-1.5 text-green-500 mb-1">
                <Weight className="w-3.5 h-3.5" />
                <label className="text-[11px] font-bold">Weight</label>
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={patientData.weight || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^\d.]/g, ''); // Allow digits and dot
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 635) {
                    onChange('weight', '635');
                  } else {
                    onChange('weight', val);
                  }
                }}
                className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400 dark:placeholder-gray-500/70"
                placeholder="1 - 635 kg"
              />
            </div>

            {/* Height (cm) Card */}
            <div className={`p-2.5 rounded-xl border transition-colors ${voiceFilledFields['height'] ? 'bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-800' : 'bg-teal-50/50 dark:bg-teal-900/20 border-teal-100 dark:border-teal-800/60'}`}>
              <div className="flex items-center space-x-1.5 text-teal-500 mb-1">
                <Ruler className="w-3.5 h-3.5" />
                <label className="text-[11px] font-bold">{language === 'hi' ? 'ऊंचाई (cm)' : 'Height (cm)'}</label>
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={patientData.height || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^\d.]/g, '');
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 250) {
                    onChange('height', '250');
                  } else {
                    onChange('height', val);
                  }
                }}
                className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400 dark:placeholder-gray-500/70"
                placeholder="1 - 250 cm"
              />
            </div>

            {/* SpO2 Card */}
            <div className={`p-2.5 rounded-xl border transition-colors ${voiceFilledFields['spo2'] ? 'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800' : 'bg-purple-50/50 dark:bg-purple-900/20 border-purple-100'}`}>
              <div className="flex items-center space-x-1.5 text-purple-500 mb-1">
                <Wind className="w-3.5 h-3.5" />
                <label className="text-[11px] font-bold">SpO2</label>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={patientData.spo2 || ''}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, ''); // Digits only
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 100) {
                    onChange('spo2', '100');
                  } else {
                    onChange('spo2', val);
                  }
                }}
                className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400 dark:placeholder-gray-500/70"
                placeholder="40 - 100%"
              />
            </div>
            
          </div>

          {/* Vitals / Queue Priority Selector */}
          {(() => {
            const spo2Val = parseFloat(patientData.spo2);
            const tempVal = parseFloat(patientData.temperature);
            const pulseVal = parseFloat(patientData.pulse);
            const sugarVal = parseFloat(patientData.sugar);
            const bpNums = String(patientData.bp || '').match(/\d+/g)?.map(Number) || [];
            const bpSys = bpNums[0];
            const bpDia = bpNums[1];
            const hasCriticalNumeric =
              (Number.isFinite(spo2Val) && spo2Val < 92) ||
              (Number.isFinite(tempVal) && (tempVal >= 102 || tempVal <= 95)) ||
              (Number.isFinite(pulseVal) && (pulseVal >= 130 || pulseVal <= 45)) ||
              (Number.isFinite(sugarVal) && (sugarVal >= 250 || sugarVal <= 60)) ||
              (Number.isFinite(bpSys) && (bpSys >= 160 || bpSys <= 85)) ||
              (Number.isFinite(bpDia) && (bpDia >= 100 || bpDia <= 50));

            const selectedVitalStatus = hasCriticalNumeric
              ? 'critical'
              : (patientData.vital_status || 'normal');

            const priorityOptions = [
              {
                value: 'normal',
                label: language === 'hi' ? 'सामान्य (Normal)' : 'Normal',
                desc: language === 'hi' ? 'पंजीकरण समय के अनुसार क्रम' : 'Standard queue order',
                activeCls: 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-600 ring-2 ring-emerald-500/20',
                dotCls: 'bg-emerald-500',
              },
              {
                value: 'urgent',
                label: language === 'hi' ? 'अत्यावश्यक / प्राथमिकता (Urgent)' : 'Urgent / Priority',
                desc: language === 'hi' ? 'सामान्य प्रतीक्षा से ऊपर भेजें' : 'Move ahead in waiting queue',
                activeCls: 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-600 ring-2 ring-amber-500/20',
                dotCls: 'bg-amber-500',
              },
              {
                value: 'critical',
                label: language === 'hi' ? 'गंभीर (Critical)' : 'Critical',
                desc: language === 'hi' ? 'आपातकालीन — सबसे ऊपर कतार' : 'Emergency — top of queue',
                activeCls: 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-600 ring-2 ring-rose-500/20',
                dotCls: 'bg-rose-500',
              },
            ];

            return (
              <div className="mt-4 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200">
                      {language === 'hi' ? 'वाइटल्स / कतार प्राथमिकता (Vitals Status)' : 'Vitals / Queue Priority Status'}
                    </span>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      {language === 'hi'
                        ? 'मरीज की स्थिति या तात्कालिकता के अनुसार कतार में आगे या सामान्य रखें'
                        : 'Controls waiting queue order alongside registration time (Critical → Urgent → Normal)'}
                    </p>
                  </div>
                  {hasCriticalNumeric && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                      <AlertTriangle className="w-3 h-3" />
                      {language === 'hi' ? 'गंभीर वाइटल — स्वतः Critical' : 'Auto-Critical from vitals'}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {priorityOptions.map((opt) => {
                    const isActive = selectedVitalStatus === opt.value;
                    const isDisabled = hasCriticalNumeric && opt.value !== 'critical';
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => onChange('vital_status', opt.value)}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                          isActive
                            ? opt.activeCls
                            : isDisabled
                              ? 'border-gray-200 dark:border-gray-800 bg-gray-100/60 dark:bg-gray-800/40 text-gray-400 cursor-not-allowed opacity-60'
                              : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:border-indigo-300 dark:hover:border-indigo-700'
                        }`}
                      >
                        <span className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${opt.dotCls}`} />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold leading-tight">{opt.label}</span>
                          <span className="block text-[10px] opacity-80 mt-0.5 leading-snug">{opt.desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>

        {reportsProps && (
          <div className="mt-6 pt-5 border-t border-gray-100 dark:border-gray-700/80">
            <PatientReportsUpload {...reportsProps} />
          </div>
        )}

        </div> {/* Close progressively unlocked container */}

      </div>

      {/* Save & Clear Buttons - Floating Bottom Right */}
      <div className="absolute bottom-6 right-6 z-10 flex items-center gap-2.5">
        {typeof onClearForm === 'function' && (
          <button
            type="button"
            onClick={onClearForm}
            disabled={loading}
            className="px-4 py-3 bg-white dark:bg-gray-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-gray-700 dark:text-gray-200 hover:text-rose-600 border border-gray-200 dark:border-gray-700 rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 font-semibold text-sm shadow-sm"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{language === 'hi' ? 'फॉर्म साफ़ करें' : 'Clear Form'}</span>
          </button>
        )}
        <button
          onClick={onSave}
          disabled={loading || !isUnlocked || isOpdAmountExceeded || isOpdAmountZeroWhileCollecting}
          className="px-6 py-3 bg-[#8b5cf6] hover:bg-[#7c3aed] text-white rounded-xl transition-all flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed font-semibold text-sm shadow-lg shadow-purple-500/20"
        >
          {loading ? (
             <span className="flex items-center gap-2"><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>{language === 'hi' ? 'बचा रहे हैं...' : 'Saving...'}</span>
          ) : (
            <span className="flex items-center gap-2"><Check className="w-4 h-4" />{t.savePatient}</span>
          )}
        </button>
      </div>
      
      {/* Hide the scrollbar globally for this component */}
      <style dangerouslySetInnerHTML={{__html: `
        .scrollbar-hide::-webkit-scrollbar {
            display: none;
        }
        .scrollbar-hide {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
      `}} />
    </div>
  );
}

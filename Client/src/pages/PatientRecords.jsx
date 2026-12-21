// --Qaisar: Patient Records Page - Full patient list with vitals detail panel + edit vitals
import { useState, useEffect, useCallback, useRef } from 'react';
import { getPatientHCDisplay } from '../utils/growthChartData';
import { useNavigate } from 'react-router-dom';
import {
  Stethoscope, ArrowLeft, Search, User, Phone, Mail, MapPin,
  Activity, Heart, Thermometer, Droplets, Wind, Scale, Ruler,
  ChevronRight, ChevronDown, X, Calendar, Clock, AlertCircle, CheckCircle,
  Minus, Pencil, Save, XCircle, Sparkles, Download, Filter, Plus, MessageSquare,
  Eye, EyeOff, Pill, FlaskConical, Stethoscope as StethoscopeIcon, ClipboardList,
  Baby, Brain, CalendarDays, Printer, Trash2, AlertTriangle, Receipt, ExternalLink
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canCreateOrPayBill, hasBillingModuleAccess } from '../utils/billing.util';
import PatientBillingTab from '../components/billing/PatientBillingTab';
import { patientAPI, consultationAPI, clinicSettingsAPI, statsAPI } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import toast from 'react-hot-toast';
import FeedbackModal from '../components/common/FeedbackModal';
import DateRangeFilter from '../components/common/DateRangeFilter';
import { Helmet } from 'react-helmet';
import PrescriptionHistoryModal from '../components/doctor/PrescriptionHistoryModal';
import PatientReportsViewer from '../components/doctor/PatientReportsViewer';
import { formatFollowUpDisplay } from '../utils/followUp.util';
import { formatDateIST, getTodayIST, toMomentIST } from '../utils/date.util';
import { parsePrintLines } from '../utils/bulletText.util';
import { getAgeLabel, getGenderLabel } from '../components/doctor/PatientListTable';
import PatientPaginationFooter, {
  PAGE_SIZE_OPTIONS,
  readStoredPageSize,
  writeStoredPageSize,
} from '../components/doctor/PatientPaginationFooter';

const PATIENT_RECORDS_PAGE_SIZE_KEY = 'patient_records_page_size';
const PATIENT_RECORDS_DEFAULT_PAGE_SIZE = 50;


// Status badge config for Vitals (Clinical Standards)
const STATUS_CONFIG = {
  stable:   { label: 'Stable',   bg: 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800', text: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500' },
  critical: { label: 'Critical', bg: 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800', text: 'text-rose-600 dark:text-rose-400', dot: 'bg-rose-500 animate-pulse' },
  pending:  { label: 'Pending',  bg: 'bg-gray-50 dark:bg-gray-900/50 border-gray-200 dark:border-gray-700', text: 'text-gray-400 dark:text-gray-400', dot: 'bg-gray-300 dark:bg-gray-600' },
  // Compatibility fallbacks
  active:   { label: 'Stable',   bg: 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800', text: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500' },
  inactive: { label: 'Pending',  bg: 'bg-gray-50 dark:bg-gray-900/50 border-gray-200 dark:border-gray-700', text: 'text-gray-400 dark:text-gray-400', dot: 'bg-gray-300 dark:bg-gray-600' },
};

const getVitalsStatus = (patient) => {
  if (!patient) return STATUS_CONFIG.pending;

  // Prefer authoritative backend-evaluated vitals status when present
  if (patient.vitals_status && STATUS_CONFIG[patient.vitals_status]) {
    return {
      ...STATUS_CONFIG[patient.vitals_status],
      reasons: Array.isArray(patient.critical_reasons) ? patient.critical_reasons : [],
    };
  }

  const bp = patient.bp ? String(patient.bp).trim() : '';
  const spo2 = patient.spo2 ? parseFloat(patient.spo2) : null;
  const temp = patient.temperature ? parseFloat(patient.temperature) : null;
  const pulse = patient.pulse_rate ? parseFloat(patient.pulse_rate) : null;
  const sugar = patient.sugar ? parseFloat(patient.sugar) : null;
  const weight = patient.weight ? String(patient.weight).trim() : '';

  const hasAnyVitals = Boolean(bp || (spo2 !== null && !isNaN(spo2)) || (temp !== null && !isNaN(temp)) || (pulse !== null && !isNaN(pulse)) || (sugar !== null && !isNaN(sugar)) || weight);
  if (!hasAnyVitals) return STATUS_CONFIG.pending;

  // Fallback clinical check when legacy payload lacks backend vitals_status
  let isCritical = false;

  if (bp) {
    const nums = bp.split(/[/ -]/).map(n => parseInt(n)).filter(n => !isNaN(n));
    if (nums.length > 0) {
      const sys = nums[0];
      const dia = nums[1] || 80;
      if (sys >= 160 || sys <= 85 || dia >= 100 || dia <= 50) isCritical = true;
    }
  }

  if (spo2 !== null && !isNaN(spo2) && spo2 < 92) isCritical = true;
  if (temp !== null && !isNaN(temp) && (temp >= 102 || temp <= 95)) isCritical = true;
  if (sugar !== null && !isNaN(sugar) && (sugar >= 250 || sugar <= 60)) isCritical = true;
  if (pulse !== null && !isNaN(pulse) && (pulse >= 130 || pulse <= 45)) isCritical = true;

  return isCritical ? STATUS_CONFIG.critical : STATUS_CONFIG.stable;
};

const getAvatarColor = (name) => {
  if (!name) return '#6366f1'; // Indigo-500
  const colors = [
    '#f59e0b', // Amber-500
    '#ec4899', // Pink-500
    '#8b5cf6', // Purple-500
    '#6366f1', // Indigo-500
    '#06b6d4', // Cyan-500
    '#10b981', // Emerald-500
    '#f43f5e'  // Rose-500
  ];
  const charCode = name.charCodeAt(0) || 0;
  return colors[charCode % colors.length];
};

const getQueueStatusStyle = (status) => {
  switch(status) {
    case 'completed': return 'bg-emerald-50 text-emerald-600 border border-emerald-200';
    case 'hold': return 'bg-amber-50 bg-amber-50 dark:bg-amber-900/20 text-amber-600 border border-amber-200 border-amber-200 dark:border-amber-800/50';
    case 'in progress': return 'bg-purple-50 bg-purple-50 dark:bg-purple-900/20 text-purple-600 border border-purple-200 border-purple-200 dark:border-purple-800';
    case 'in': return 'bg-indigo-50 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 text-indigo-600 dark:text-indigo-400 border border-indigo-200'; // Waiting
    case 'cancelled': return 'bg-rose-50 text-rose-600 border border-rose-200';
    case 'scheduled': return 'bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-800/50';
    case 'historical': return 'bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800/50';
    default: return 'bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700';
  }
};

const maskPhone = (phone) => {
  if (!phone) return '—';
  if (phone.length < 5) return 'XXXXX';
  return phone.slice(0, 5) + 'XXXXX';
};

const openPatientPortalWindow = async (patient, fallbackClinicId) => {
  if (!patient?.id) return;
  const previewWin = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  try {
    const res = await patientAPI.getPortalPreviewToken(patient.id);
    const token = res?.data?.token;
    const clinicId = res?.data?.clinicId || patient?.clinic_id || fallbackClinicId;
    const patientCode = res?.data?.patientCode || patient?.patient_code || '';
    if (!token || !clinicId) {
      throw new Error('Could not create patient portal session');
    }
    const portalUrl = `${window.location.origin}/patient-portal/${clinicId}#staffToken=${encodeURIComponent(token)}&patientCode=${encodeURIComponent(patientCode)}`;
    if (previewWin) {
      previewWin.opener = null;
      previewWin.location.href = portalUrl;
    } else {
      window.open(portalUrl, '_blank', 'noopener,noreferrer');
    }
  } catch (err) {
    if (previewWin) previewWin.close();
    toast.error(err?.response?.data?.message || err?.message || 'Failed to open Patient History Portal');
  }
};

// --Qaisar: Patient visit timeline — clickable rows open the read-only visit view
export function ConsultationHistoryTimeline({ patientId, onViewConsultation, compact = false }) {
  const [consultations, setConsultations] = useState([]);
  const [patientVisits, setPatientVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [patientVisitsError, setPatientVisitsError] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const LIMIT = 10;

  const fetchConsultations = useCallback(async (pageNum = 1, append = false) => {
    try {
      if (pageNum === 1) {
        setLoading(true);
        setError(null);
        setPatientVisitsError(false);
      }
      else setLoadingMore(true);

      const consultationRequest = consultationAPI.getConsultationsByPatientId(patientId, {
        page: pageNum,
        limit: LIMIT,
      });
      const visitsRequest = pageNum === 1
        ? patientAPI.getPatientVisits(patientId)
        : Promise.resolve(null);
      const [consultationResult, visitsResult] = await Promise.allSettled([
        consultationRequest,
        visitsRequest,
      ]);

      if (consultationResult.status === 'rejected') throw consultationResult.reason;
      const res = consultationResult.value;
      const list = res?.data?.consultations || [];
      const pagination = res?.data?.pagination || {};

      setConsultations(prev => append ? [...prev, ...list] : list);
      setHasMore(pagination.currentPage < pagination.totalPages);
      setPage(pageNum);

      if (pageNum === 1) {
        if (visitsResult.status === 'fulfilled') {
          const visits = visitsResult.value?.data?.visits || [];
          setPatientVisits(visits.filter(visit => Number(visit.consultation_count) === 0));
        } else {
          console.error('Error fetching registered patient visits:', visitsResult.reason);
          setPatientVisits([]);
          setPatientVisitsError(true);
        }
      }
    } catch (err) {
      console.error('Error fetching consultation history:', err);
      setError('Failed to load consultation history.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [patientId]);

  useEffect(() => {
    if (patientId) {
      setConsultations([]);
      setPatientVisits([]);
      setPage(1);
      fetchConsultations(1, false);
    }
  }, [patientId, fetchConsultations]);

  const handleLoadMore = () => fetchConsultations(page + 1, true);
  const handleViewHistoryItem = async (item) => {
    if (!item.patient_id) {
      onViewConsultation?.(item);
      return;
    }

    try {
      const res = await patientAPI.getPatientById(item.patient_id);
      const patient = res?.data?.data || res?.data || res;
      onViewConsultation?.({ ...item, patient_snapshot: patient });
    } catch (err) {
      console.error('Error loading registered patient visit:', err);
      toast.error(err?.response?.data?.message || 'Failed to load this patient visit.');
    }
  };

  const historyItems = [
    ...consultations,
    ...patientVisits.map(visit => ({
      ...visit,
      id: `patient-visit-${visit.id}`,
      patient_id: visit.id,
      created_at: visit.visit_date || visit.created_at,
      diagnosis_provisional: visit.latest_diagnosis,
      isPatientVisit: true,
    })),
  ].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

  // Helper: format a date string nicely (IST)
  const fmtDate = (dateStr) => {
    if (!dateStr) return '—';
    return formatDateIST(dateStr, 'D MMM YYYY');
  };

  // Helper: format vitals object into readable pills
  const vitalsConfig = [
    { key: 'bp',          label: 'BP',     unit: 'mmHg',  icon: Activity,    color: 'text-red-500'    },
    { key: 'pulse_rate',  label: 'Pulse',  unit: 'bpm',   icon: Heart,       color: 'text-pink-500'   },
    { key: 'temperature', label: 'Temp',   unit: '°F',    icon: Thermometer, color: 'text-orange-500' },
    { key: 'spo2',        label: 'SpO2',   unit: '%',     icon: Wind,        color: 'text-blue-500'   },
    { key: 'sugar',       label: 'Sugar',  unit: 'mg/dL', icon: Droplets,    color: 'text-purple-500' },
    { key: 'weight',      label: 'Weight', unit: 'kg',    icon: Scale,       color: 'text-green-500'  },
    { key: 'height',      label: 'Height', unit: 'cm',    icon: Ruler,       color: 'text-teal-500'   },
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-8 gap-2">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-gray-500 dark:text-gray-400">Loading history...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-4 py-6 text-center">
        <AlertCircle className="w-6 h-6 text-rose-400 mx-auto mb-2" />
        <p className="text-xs text-rose-500">{error}</p>
      </div>
    );
  }

  if (historyItems.length === 0 && patientVisitsError) {
    return (
      <div className="px-4 py-6 text-center">
        <AlertCircle className="w-6 h-6 text-rose-400 mx-auto mb-2" />
        <p className="text-xs text-rose-500">Unable to load registered patient visits.</p>
      </div>
    );
  }

  if (historyItems.length === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <ClipboardList className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
        <p className="text-sm font-medium text-gray-400 dark:text-gray-500">No consultation records yet</p>
        <p className="text-xs text-gray-400 dark:text-gray-600 mt-1">Records will appear after the first doctor consultation.</p>
      </div>
    );
  }

  // const vitalsConfig = [
  //   { key: 'bp', label: 'BP', unit: 'mmHg' },
  //   { key: 'pulse_rate', label: 'Pulse', unit: 'bpm' },
  //   { key: 'temperature', label: 'Temp', unit: '°F' },
  //   { key: 'spo2', label: 'SpO2', unit: '%' },
  //   { key: 'sugar', label: 'Sugar', unit: 'mg/dL' },
  //   { key: 'weight', label: 'Weight', unit: 'kg' },
  // ];

  return (
    <div className="space-y-2">
      {patientVisitsError && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400">
          Registered patient visits could not be loaded.
        </p>
      )}
      {historyItems.map((c, idx) => {
        let vitals = c.vitals;
        if (typeof vitals === 'string') {
          try { vitals = JSON.parse(vitals); } catch (e) { vitals = {}; }
        }
        vitals = vitals || {};
        const presentVitals = vitalsConfig.filter(v => vitals[v.key]);
        return (
          <button
            key={c.id}
            onClick={() => handleViewHistoryItem(c)}
            className={`w-full flex items-center justify-between ${compact ? 'px-2 py-1.5 rounded-lg' : 'px-3.5 py-3 rounded-xl'} border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 hover:bg-gray-100 dark:hover:bg-gray-700/50 hover:border-blue-200 dark:hover:border-blue-700 transition-all group text-left`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {!compact && <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center flex-shrink-0">
                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">{consultations.length - idx}</span>
              </div>}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5 flex-wrap">
                  <span>{fmtDate(c.created_at)}</span>
                  {c.status === 'completed' && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600">Done</span>
                  )}
                  {c.isPatientVisit && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">Registered visit</span>
                  )}
                  {c.doctor_name && (
                    <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">&bull; Dr. {c.doctor_name}</span>
                  )}
                </p>
                {!compact && <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 truncate">
                  {c.diagnosis_provisional
                    ? `Diagnosis: ${c.diagnosis_provisional}`
                    : (presentVitals.length > 0
                        ? presentVitals.slice(0, 3).map(v => `${v.label}: ${vitals[v.key]}${v.unit}`).join(' · ')
                        : (c.chief_complaint || (c.isPatientVisit ? 'Patient visit record' : 'Past consultation')))}
                </p>}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300 dark:text-gray-600 group-hover:text-blue-500 flex-shrink-0 transition-colors" />
          </button>
        );
      })}
      {hasMore && (
        <button
          onClick={handleLoadMore}
          disabled={loadingMore}
          className="w-full py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loadingMore ? <><div className="w-3.5 h-3.5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /> Loading...</> : <>Load older records <ChevronDown className="w-3.5 h-3.5" /></>}
        </button>
      )}
    </div>
  );
}


// --Qaisar: Full-screen read-only consultation view modal
export function ConsultationViewModal({ consultation: c, patient, onClose, onEditConsultation }) {
  if (!c) return null;
  const vitals = (() => {
    let raw = c.vitals;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e) { raw = null; }
    }
    if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
      return raw;
    }
    const pV = typeof patient?.vitals === 'string' ? (() => { try { return JSON.parse(patient.vitals); } catch (e) { return {}; } })() : (patient?.vitals || patient?.latest_vitals || {});
    const bhV = (() => {
      if (!patient?.birth_history) return {};
      if (typeof patient.birth_history === 'string') {
        try { return JSON.parse(patient.birth_history)?.vitals || {}; } catch (e) { return {}; }
      }
      return patient.birth_history?.vitals || {};
    })();
    return {
      bp: patient?.bp || pV?.bp || bhV?.bp || null,
      pulse_rate: patient?.pulse_rate || pV?.pulse_rate || bhV?.pulse_rate || null,
      temperature: patient?.temperature || pV?.temperature || bhV?.temperature || null,
      spo2: patient?.spo2 || pV?.spo2 || bhV?.spo2 || null,
      sugar: patient?.sugar || pV?.sugar || bhV?.sugar || null,
      weight: patient?.weight || pV?.weight || bhV?.weight || null,
      height: patient?.height || pV?.height || bhV?.height || null
    };
  })();

  const [isPediatricNeurology, setIsPediatricNeurology] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const checkClinicType = async () => {
      try {
        const [typesRes, selectedRes] = await Promise.all([
          clinicSettingsAPI.getTypes(),
          clinicSettingsAPI.getSelectedTypes()
        ]);
        if (isMounted && typesRes?.success && selectedRes?.success) {
          const allTypes = Array.isArray(typesRes.data)
            ? typesRes.data
            : (typesRes.data?.types || []);
          const selectedIds = Array.isArray(selectedRes.data)
            ? selectedRes.data
            : (selectedRes.data?.selectedTypeIds || []);
          const pedNeuroType = allTypes.find(t => t.subtype_key === 'pediatric_neurology');
          setIsPediatricNeurology(Boolean(pedNeuroType && selectedIds.map(Number).includes(Number(pedNeuroType.id))));
        }
      } catch (err) {
        console.debug('Failed to check clinic type in ConsultationViewModal:', err);
      }
    };
    checkClinicType();
    return () => { isMounted = false; };
  }, []);

  const birthHistory = (() => {
    if (!patient?.birth_history) return null;
    if (typeof patient.birth_history === 'string') {
      try { return JSON.parse(patient.birth_history); } catch (e) { return null; }
    }
    return typeof patient.birth_history === 'object' ? patient.birth_history : null;
  })();

  const hasBirthHistoryData = birthHistory && Object.values(birthHistory).some(v => v !== null && v !== undefined && v !== '');

  const VITALS_MAP = [
    { key: 'bp',          label: 'Blood Pressure', unit: 'mmHg',  icon: Activity,    bg: 'bg-red-500'    },
    { key: 'pulse_rate',  label: 'Pulse Rate',     unit: 'bpm',   icon: Heart,       bg: 'bg-pink-500'   },
    { key: 'temperature', label: 'Temperature',    unit: '°F',    icon: Thermometer, bg: 'bg-orange-500' },
    { key: 'spo2',        label: 'SpO2',           unit: '%',     icon: Wind,        bg: 'bg-blue-500'   },
    { key: 'sugar',       label: 'Blood Sugar',    unit: 'mg/dL', icon: Droplets,    bg: 'bg-purple-500' },
    { key: 'weight',      label: 'Weight',         unit: 'kg',    icon: Scale,       bg: 'bg-green-500'  },
    { key: 'height',      label: 'Height',         unit: 'cm',    icon: Ruler,       bg: 'bg-teal-500'   },
  ];

  const fmtDate = d => d ? formatDateIST(d, 'D MMM YYYY') : '—';

  const ReadField = ({ label, value, multiline }) => {
    let displayValue = value;
    if (Array.isArray(value)) {
      displayValue = value
        .map(item => (typeof item === 'object' && item !== null ? (item.text || item.name || JSON.stringify(item)) : String(item)))
        .filter(Boolean)
        .join('\n');
    } else if (typeof value === 'object' && value !== null) {
      displayValue = value.text || value.name || value.message || JSON.stringify(value);
    }

    return (
      <div className="mb-4">
        <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1.5">{label}</p>
        {multiline
          ? <div className="bg-gray-50 dark:bg-gray-900/60 rounded-xl px-4 py-3 text-sm text-gray-700 dark:text-gray-200 leading-relaxed min-h-[70px] whitespace-pre-wrap break-words">{displayValue || <span className="italic text-gray-400">—</span>}</div>
          : <div className="bg-gray-50 dark:bg-gray-900/60 rounded-xl px-4 py-3 text-sm font-semibold text-gray-800 dark:text-gray-100 break-words">{displayValue || <span className="italic font-normal text-gray-400">—</span>}</div>
        }
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-sm flex items-stretch justify-end" onClick={onClose}>
      <div
        className="w-full max-w-4xl bg-white dark:bg-gray-900 shadow-2xl overflow-y-auto flex flex-col"
        onClick={e => e.stopPropagation()}
        style={{ animation: 'slideInRight 0.25s ease-out' }}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 sticky top-0 z-10">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-50">
              {c.isPatientVisit ? 'Patient Visit Record' : 'Past Consultation'}
            </h2>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="text-xs text-gray-400 dark:text-gray-500">
                {patient?.name} &bull; {fmtDate(c.created_at)}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                c.status === 'completed'
                  ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600'
                  : 'bg-blue-100 dark:bg-blue-900/30 text-blue-600'
              }`}>{c.isPatientVisit ? 'Registered visit' : c.status}</span>
              {(c.doctor_name || patient?.doctor_name) && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1">
                  <Stethoscope className="w-3 h-3" /> Dr. {c.doctor_name || patient?.doctor_name}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onEditConsultation && !c.isPatientVisit && (
              <button
                type="button"
                onClick={() => onEditConsultation(c, patient)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
              >
                <Pencil className="w-4 h-4" />
                Edit This Visit
              </button>
            )}
            <button onClick={onClose} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
              <ArrowLeft className="w-4 h-4" />
              Back to History
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row flex-1">
          {/* Left sidebar: patient + vitals */}
          <div className="lg:w-64 xl:w-72 flex-shrink-0 min-w-0 border-r border-gray-100 dark:border-gray-800 p-6">
            {/* Patient card */}
            <div className="flex items-center gap-3 mb-6 pb-6 border-b border-gray-100 dark:border-gray-800">
              <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-xl font-bold text-blue-600 dark:text-blue-300 flex-shrink-0">
                {(patient?.name || '?').charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-gray-50 text-sm">{patient?.name}</p>
                <p className="text-xs text-gray-400 dark:text-gray-500">{patient?.age} yrs &bull; {patient?.gender}</p>
              </div>
            </div>

            {/* Vitals */}
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-1"><Activity className="w-3 h-3" /> Vitals</p>
            <div className="space-y-2">
              {VITALS_MAP.map(v => {
                const Icon = v.icon;
                return (
                  <div key={v.key} className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg ${v.bg} flex items-center justify-center flex-shrink-0`}>
                      <Icon className="w-3.5 h-3.5 text-white" />
                    </div>
                    <div>
                      <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-none">{v.label}</p>
                      <p className="text-sm font-bold text-gray-800 dark:text-gray-100 leading-tight">
                        {vitals[v.key] || <span className="font-normal text-gray-400">—</span>}
                        {vitals[v.key] && <span className="text-[10px] font-normal text-gray-400 ml-1">{v.unit}</span>}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Birth History - Only for Pediatric Neurology */}
            {isPediatricNeurology && hasBirthHistoryData && (
              <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-800">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest flex items-center gap-1">
                    <Baby className="w-3.5 h-3.5 text-indigo-500" /> Birth History
                  </p>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/30">
                    Pediatric
                  </span>
                </div>

                <div className="space-y-1.5 text-xs bg-indigo-50/20 dark:bg-indigo-950/20 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                  {birthHistory.term_status && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Term:</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200 text-[11px]">{birthHistory.term_status}</span>
                    </div>
                  )}
                  {birthHistory.birth_weight && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Birth Weight:</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200 text-[11px]">{birthHistory.birth_weight} kg</span>
                    </div>
                  )}
                  {birthHistory.cried_after_birth !== null && birthHistory.cried_after_birth !== undefined && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Cried after birth:</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold text-[10px] ${
                        birthHistory.cried_after_birth ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                      }`}>
                        {birthHistory.cried_after_birth ? 'Yes' : 'No'}
                      </span>
                    </div>
                  )}
                  {birthHistory.resuscitation !== null && birthHistory.resuscitation !== undefined && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Resuscitation:</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold text-[10px] ${
                        birthHistory.resuscitation ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                      }`}>
                        {birthHistory.resuscitation ? 'Yes' : 'No'}
                      </span>
                    </div>
                  )}
                  {birthHistory.nicu_stay !== '' && birthHistory.nicu_stay !== null && birthHistory.nicu_stay !== undefined && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">NICU stay:</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200 text-[11px]">
                        {Number(birthHistory.nicu_stay) > 0 ? `${birthHistory.nicu_stay} days` : 'None'}
                      </span>
                    </div>
                  )}
                  {birthHistory.vent_support !== null && birthHistory.vent_support !== undefined && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Vent support:</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200 text-[11px]">
                        {birthHistory.vent_support ? `Yes ${birthHistory.vent_days ? `(${birthHistory.vent_days}d)` : ''}` : 'No'}
                      </span>
                    </div>
                  )}
                  {birthHistory.jaundice !== null && birthHistory.jaundice !== undefined && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Jaundice:</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200 text-[11px]">
                        {birthHistory.jaundice ? `Yes ${birthHistory.phototherapy ? '(Phototherapy)' : ''}` : 'No'}
                      </span>
                    </div>
                  )}
                  {birthHistory.exchange_transfusion !== null && birthHistory.exchange_transfusion !== undefined && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Exch. Transfusion:</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold text-[10px] ${
                        birthHistory.exchange_transfusion ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                      }`}>
                        {birthHistory.exchange_transfusion ? 'Yes' : 'No'}
                      </span>
                    </div>
                  )}
                  {birthHistory.neonatal_seizures !== null && birthHistory.neonatal_seizures !== undefined && (
                    <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/40 dark:border-indigo-900/20">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Seizures:</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold text-[10px] ${
                        birthHistory.neonatal_seizures ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                      }`}>
                        {birthHistory.neonatal_seizures ? 'Yes' : 'No'}
                      </span>
                    </div>
                  )}
                  {birthHistory.hypoglycemia !== null && birthHistory.hypoglycemia !== undefined && (
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">Hypoglycemia:</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold text-[10px] ${
                        birthHistory.hypoglycemia ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                      }`}>
                        {birthHistory.hypoglycemia ? 'Yes' : 'No'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* DOB + HC Data - Only for Pediatric Neurology */}
            {isPediatricNeurology && (patient?.date_of_birth || patient?.head_circumference_cm) && (
              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest flex items-center gap-1">
                    <Brain className="w-3.5 h-3.5 text-purple-500" /> Neuro Metrics
                  </p>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-100 dark:border-purple-900/30">
                    Pediatric
                  </span>
                </div>
                <div className="space-y-1.5 text-xs bg-purple-50/20 dark:bg-purple-950/20 p-3 rounded-xl border border-purple-100 dark:border-purple-900/40">
                  {patient.date_of_birth && (() => {
                    const dobM = toMomentIST(patient.date_of_birth);
                    const nowM = toMomentIST(new Date());
                    const totalMonths = dobM ? nowM.diff(dobM, 'months') : 0;
                    const yrs = Math.floor(totalMonths / 12);
                    const mo = totalMonths % 12;
                    const dobStr = formatDateIST(patient.date_of_birth, 'DD MMM YYYY');
                    return (
                      <div className="flex justify-between items-center py-0.5 border-b border-purple-100/40 dark:border-purple-900/20">
                        <span className="text-gray-500 dark:text-gray-400 text-[11px] flex items-center gap-1"><CalendarDays className="w-3 h-3" /> Date of Birth:</span>
                        <span className="font-semibold text-gray-800 dark:text-gray-200 text-[11px]">
                          {dobStr} <span className="text-gray-400 font-normal">({yrs > 0 ? `${yrs}y ` : ''}{mo > 0 ? `${mo}m` : yrs === 0 ? '< 1m' : ''})</span>
                        </span>
                      </div>
                    );
                  })()}
                  {patient.head_circumference_cm && (() => {
                    const hcDisp = getPatientHCDisplay(patient);
                    return (
                      <div className="flex justify-between items-center py-0.5 border-b border-purple-100/40 dark:border-purple-900/20">
                        <span className="text-gray-500 dark:text-gray-400 text-[11px]">Head Circumference:</span>
                        <span className="font-semibold text-gray-800 dark:text-gray-200 text-[11px]">
                          {patient.head_circumference_cm} cm
                          {hcDisp.bandLabel && (
                            <span className="ml-1 font-bold" style={{ color: hcDisp.color || undefined }}>
                              ({hcDisp.bandLabel})
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })()}
                  {patient.hc_z_score !== null && patient.hc_z_score !== undefined && !isNaN(parseFloat(patient.hc_z_score)) && (
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-gray-500 dark:text-gray-400 text-[11px]">WHO HC Z-score:</span>
                      <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                        Math.abs(parseFloat(patient.hc_z_score)) <= 2
                          ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                      }`}>
                        {parseFloat(patient.hc_z_score) > 0 ? '+' : ''}{parseFloat(patient.hc_z_score).toFixed(2)}
                        {Math.abs(parseFloat(patient.hc_z_score)) > 2 && <span className="ml-1">⚠️</span>}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Chief Complaint & History */}
            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-800 min-w-0">
              <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1">Chief Complaint</p>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-4 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {c.chief_complaint || patient?.chief_complaint || '—'}
              </p>
              <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1">History</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {c.history || patient?.birth_history?.allergies || '—'}
              </p>
            </div>
          </div>

          {/* Main content area */}
          <div className="flex-1 min-w-0 p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 content-start">

            {/* Diagnosis */}
            <div className="lg:col-span-2">
              <p className="text-xs font-bold text-blue-500 dark:text-blue-400 uppercase tracking-widest mb-3 flex items-center gap-1.5"><StethoscopeIcon className="w-3.5 h-3.5" /> Diagnosis</p>
              <ReadField
                label="Diagnosis"
                value={c.diagnosis_provisional || patient?.birth_history?.diagnosis || null}
                multiline
              />
              <ReadField
                label="Clinical Notes"
                value={c.diagnosis_notes || patient?.birth_history?.doctor_notes}
                multiline
              />
              {(c.development_history || patient?.birth_history?.developmental_milestones || patient?.birth_history?.milestones) && (
                <ReadField
                  label="Development History"
                  value={c.development_history || patient?.birth_history?.developmental_milestones || patient?.birth_history?.milestones}
                  multiline
                />
              )}
              {(c.examination || patient?.birth_history?.neuro_notes) && (
                <ReadField
                  label="Examination / Neuro Findings"
                  value={c.examination || patient?.birth_history?.neuro_notes}
                  multiline
                />
              )}
            </div>

            <div className="lg:col-span-2">
              <PatientReportsViewer reports={Array.isArray(patient?.reports) ? patient.reports : []} />
            </div>

            {/* Medications */}
            <div>
              <p className="text-xs font-bold text-pink-500 dark:text-pink-400 uppercase tracking-widest mb-3 flex items-center gap-1.5"><Pill className="w-3.5 h-3.5" /> Medications</p>
              {(() => {
                let medsList = c.medications;
                if (typeof medsList === 'string') {
                  try { medsList = JSON.parse(medsList); } catch (e) { medsList = null; }
                }
                if (!Array.isArray(medsList) || medsList.length === 0) {
                  let bhm = patient?.birth_history?.medications || patient?.medications;
                  if (typeof bhm === 'string') {
                    try { bhm = JSON.parse(bhm); } catch (e) { bhm = null; }
                  }
                  if (Array.isArray(bhm) && bhm.length > 0) medsList = bhm;
                }

                if (Array.isArray(medsList) && medsList.length > 0) {
                  return (
                    <div className="space-y-2">
                      {medsList.map((med, i) => {
                        const medName = typeof med === 'object' && med !== null ? (med.name || med.medicine_name || med.text || '') : String(med);
                        const timingStr = Array.isArray(med.timing) ? med.timing.join(', ') : (typeof med.timing === 'object' && med.timing !== null ? Object.keys(med.timing).filter(k => med.timing[k]).join(', ') : med.timing);
                        return (
                          <div key={i} className="bg-gray-50 dark:bg-gray-900/60 rounded-xl px-4 py-3">
                            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{medName || '—'}</p>
                            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                              {[med.dosage, timingStr, med.duration, med.foodRelation].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  );
                }

                if (patient?.birth_history?.medications_history || patient?.medications_history) {
                  return (
                    <div className="space-y-2">
                      {String(patient?.birth_history?.medications_history || patient?.medications_history).split('\n').filter(Boolean).map((line, i) => (
                        <div key={i} className="bg-gray-50 dark:bg-gray-900/60 rounded-xl px-4 py-3">
                          <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{line}</p>
                        </div>
                      ))}
                    </div>
                  );
                }

                return <p className="text-sm italic text-gray-400 dark:text-gray-500">No medications prescribed</p>;
              })()}
            </div>

            {/* Tests */}
            <div>
              <p className="text-xs font-bold text-amber-500 dark:text-amber-400 uppercase tracking-widest mb-3 flex items-center gap-1.5"><FlaskConical className="w-3.5 h-3.5" /> Tests Recommended</p>
              {(() => {
                let testsList = c.tests_recommended;
                if (typeof testsList === 'string') {
                  try { testsList = JSON.parse(testsList); } catch (e) { testsList = null; }
                }
                if (!Array.isArray(testsList) || testsList.length === 0) {
                  let bht = patient?.birth_history?.tests_recommended || patient?.tests_recommended;
                  if (typeof bht === 'string') {
                    try { bht = JSON.parse(bht); } catch (e) { bht = null; }
                  }
                  if (Array.isArray(bht) && bht.length > 0) testsList = bht;
                }

                if (Array.isArray(testsList) && testsList.length > 0) {
                  return (
                    <div className="flex flex-wrap gap-2">
                      {testsList.map((t, i) => {
                        const testName = typeof t === 'object' && t !== null ? (t.name || t.test_name || t.title || t.text || '') : String(t);
                        const testInstr = typeof t === 'object' && t !== null ? t.instructions : null;
                        return (
                          <span key={i} className="px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-100 dark:border-amber-800/50">
                            {testName || '—'}{testInstr ? ` (${testInstr})` : ''}
                          </span>
                        );
                      })}
                    </div>
                  );
                }

                return <p className="text-sm italic text-gray-400 dark:text-gray-500">No tests recommended</p>;
              })()}
            </div>

            {/* Advice & Follow-up */}
            <div className="lg:col-span-2">
              <p className="text-xs font-bold text-teal-500 dark:text-teal-400 uppercase tracking-widest mb-3 flex items-center gap-1.5"><ClipboardList className="w-3.5 h-3.5" /> Doctor Advice & Follow-up</p>
              {Array.isArray(c.doctor_advice) && c.doctor_advice.length > 0 ? (
                <div className="space-y-2 mb-4">
                  {c.doctor_advice.flatMap((adv, i) => {
                    const text = typeof adv === 'object' && adv !== null ? (adv.text || '—') : String(adv);
                    const isCancelled = typeof adv === 'object' && adv !== null && adv.status === 'CANCELLED';
                    const lines = parsePrintLines(text);
                    const items = lines.length > 0 ? lines : [text];
                    return items.map((line, li) => (
                      <div key={`${i}-${li}`} className="bg-gray-50 dark:bg-gray-900/60 rounded-xl px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 flex items-start gap-2">
                        <span className="text-teal-500 font-bold">•</span>
                        <span className={isCancelled ? 'line-through text-gray-400' : ''}>{line}</span>
                        {isCancelled && li === 0 && <span className="text-[10px] text-red-500 bg-red-50 dark:bg-red-900/30 px-1.5 py-0.5 rounded ml-auto">Discontinued</span>}
                      </div>
                    ));
                  })}
                </div>
              ) : (
                <ReadField label="Doctor Advice" value={c.doctor_advice || patient?.birth_history?.doctor_notes} multiline />
              )}
              <div className="flex gap-4">
                <div className="flex-1">
                  <ReadField label="Follow-up After" value={formatFollowUpDisplay(c, { includeDate: true }) || '—'} />
                </div>
                <div className="flex-1">
                  <ReadField label="Follow-up Instructions" value={c.follow_up_instructions} multiline />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <style>{`@keyframes slideInRight { from { transform: translateX(100%); opacity:0; } to { transform: translateX(0); opacity:1; } }`}</style>
    </div>
  );
}

// --Qaisar: Vital display card (read-only mode)
// eslint-disable-next-line no-unused-vars
function VitalCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-gray-50 dark:bg-gray-900/50 rounded-xl p-3 flex items-center gap-3">
      <div className={`p-2 rounded-lg ${color}`}>
        <Icon className="w-4 h-4 text-white" />
      </div>
      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{value || '—'}</p>
      </div>
    </div>
  );
}

// --Qaisar: Vital edit field (edit mode) - allows receptionist to fill/update a vital
// eslint-disable-next-line no-unused-vars
function VitalEditField({ icon: Icon, label, fieldKey, value, color, onChange }) {
  return (
    <div className="bg-gray-50 dark:bg-gray-900/50 rounded-xl p-3 flex items-center gap-3">
      <div className={`p-2 rounded-lg ${color} flex-shrink-0`}>
        <Icon className="w-4 h-4 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{label}</p>
        <input
          type="text"
          value={value || ''}
          onChange={e => onChange(fieldKey, e.target.value)}
          placeholder={`Enter ${label}`}
          className="w-full text-sm font-semibold text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800 border border-blue-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
    </div>
  );
}

// --Qaisar: Slide-in detail panel with edit vitals support
export function PatientDetailPanel({ patient, onClose, onUpdate }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const allowCreateBill = canCreateOrPayBill(user);
  const allowBillingTab = hasBillingModuleAccess(user);
  const [activeTab, setActiveTab] = useState('overview');
  const [isEditing, setIsEditing] = useState(false);
  const [editedVitals, setEditedVitals] = useState({});
  const [viewingConsultation, setViewingConsultation] = useState(null);

  // --Qaisar: Separate state for contact edit mode
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [editedContact, setEditedContact] = useState({});

  // Appointment Date quick reschedule state
  const [isEditingApptDate, setIsEditingApptDate] = useState(false);
  const [editedApptDate, setEditedApptDate] = useState('');

  // Patient Portal Credentials (Email & Password) state
  const [portalCreds, setPortalCreds] = useState({ loading: true, hasPassword: false, lastLoginAt: null });
  const [isEditingPortalCreds, setIsEditingPortalCreds] = useState(false);
  const [portalEmailInput, setPortalEmailInput] = useState('');
  const [portalPasswordInput, setPortalPasswordInput] = useState('');
  const [showPortalPassword, setShowPortalPassword] = useState(false);

  // --Qaisar: Global panel loading state
  const [isSaving, setIsSaving] = useState(false);

  // --Qaisar: Privacy Mode state
  const [revealContact, setRevealContact] = useState(false);

  // --Qaisar: Reset both edit states whenever a different patient is opened
  useEffect(() => {
    setIsEditing(false);
    setEditedVitals({});
    setIsEditingContact(false);
    setEditedContact({});
    setIsEditingApptDate(false);
    setEditedApptDate(patient?.appointment_date ? String(patient.appointment_date).slice(0, 10) : '');
    setIsEditingPortalCreds(false);
    setPortalEmailInput(patient?.email || '');
    setPortalPasswordInput('');
    setShowPortalPassword(false);
    setViewingConsultation(null);
    setActiveTab('overview');

    if (patient?.id) {
      setPortalCreds(prev => ({ ...prev, loading: true }));
      patientAPI.getPortalCredentials(patient.id)
        .then((res) => {
          const d = res?.data || {};
          setPortalCreds({
            loading: false,
            hasPassword: Boolean(d.hasPassword),
            lastLoginAt: d.lastLoginAt || null
          });
          if (d.email !== undefined) setPortalEmailInput(d.email || '');
        })
        .catch(() => setPortalCreds({ loading: false, hasPassword: false, lastLoginAt: null }));
    }
  }, [patient?.id, patient?.appointment_date, patient?.email]);

  if (!patient) return null;

  const status = getVitalsStatus(patient);
  const StatusIcon = status.icon;

  // --Qaisar: Vitals field config — drives both view and edit modes
  const VITALS = [
    { icon: Activity,    label: 'Blood Pressure', key: 'bp',          color: 'bg-red-500' },
    { icon: Heart,       label: 'Pulse Rate',     key: 'pulse_rate',  color: 'bg-pink-500' },
    { icon: Thermometer, label: 'Temperature',    key: 'temperature', color: 'bg-orange-500' },
    { icon: Wind,        label: 'SpO2',           key: 'spo2',        color: 'bg-blue-500' },
    { icon: Droplets,    label: 'Blood Sugar',    key: 'sugar',       color: 'bg-purple-500' },
    { icon: Scale,       label: 'Weight',         key: 'weight',      color: 'bg-green-500' },
    { icon: Ruler,       label: 'Height (cm)',    key: 'height',      color: 'bg-teal-500' },
  ];

  const handleEditStart = () => {
    // --Qaisar: Pre-fill edit fields with current patient values
    const current = {};
    VITALS.forEach(v => { current[v.key] = patient[v.key] || ''; });
    if (!current.height && patient.height_cm !== null && patient.height_cm !== undefined) {
      current.height = String(patient.height_cm);
    }
    setEditedVitals(current);
    setIsEditing(true);
  };

  const handleFieldChange = (key, val) => {
    const limits = {
      temperature: 115.7,
      sugar: 2000,
      weight: 635,
      height: 250,
      spo2: 100,
      pulse_rate: 300
    };

    if (limits[key]) {
      val = val.replace(/[^\d.]/g, '');
      
      const num = parseFloat(val);
      if (!isNaN(num) && num > limits[key]) {
        val = String(limits[key]);
      }
    }
    setEditedVitals(prev => ({ ...prev, [key]: val }));
  };

  const handleSave = async () => {
    // --- Vitals Clinical Range Validation ---
    
    // BP: 60 to 300
    if (editedVitals.bp) {
      const bpVal = parseInt(editedVitals.bp);
      if (!isNaN(bpVal)) {
        if (bpVal < 60 || bpVal > 300) {
          toast.error('BP should be between 60 and 300');
          return;
        }
      } else {
        toast.error('Please use valid BP format (e.g. 120)');
        return;
      }
    }

    // Temp: 56.7°F - 115.7°F
    if (editedVitals.temperature) {
      const tempVal = parseFloat(editedVitals.temperature);
      if (!isNaN(tempVal)) {
        if (tempVal < 56.7 || tempVal > 115.7) {
          toast.error('Temperature should be between 56.7°F and 115.7°F');
          return;
        }
      }
    }

    // Sugar: 20 - 2000
    if (editedVitals.sugar) {
      const sugarVal = parseFloat(editedVitals.sugar);
      if (!isNaN(sugarVal)) {
        if (sugarVal < 20 || sugarVal > 2000) {
          toast.error('Blood sugar should be between 20 and 2000 mg/dl');
          return;
        }
      }
    }

    // Weight: 1 - 635
    if (editedVitals.weight) {
      const weightVal = parseFloat(editedVitals.weight);
      if (!isNaN(weightVal)) {
        if (weightVal < 1 || weightVal > 635) {
          toast.error('Weight should be between 1 and 635 kg');
          return;
        }
      }
    }

    // Height: 1 - 250 cm
    if (editedVitals.height) {
      const heightVal = parseFloat(editedVitals.height);
      if (isNaN(heightVal) || heightVal < 1 || heightVal > 250) {
        toast.error('Height should be between 1 and 250 cm');
        return;
      }
    }

    // SpO2: 40 - 100
    if (editedVitals.spo2) {
      const spo2Val = parseFloat(editedVitals.spo2);
      if (!isNaN(spo2Val)) {
        if (spo2Val < 40 || spo2Val > 100) {
          toast.error('SpO2 should be between 40% and 100%');
          return;
        }
      }
    }

    // Pulse: 20 - 300
    if (editedVitals.pulse_rate) {
      const pulseVal = parseFloat(editedVitals.pulse_rate);
      if (!isNaN(pulseVal)) {
        if (pulseVal < 20 || pulseVal > 300) {
          toast.error('Pulse rate should be between 20 and 300 bpm');
          return;
        }
      }
    }

    // --Qaisar: Save Vitals remotely then notify parent list
    try {
      setIsSaving(true);
      // eslint-disable-next-line no-unused-vars
      const res = await patientAPI.updateVitals(patient.id, editedVitals);
      setIsEditing(false);
      toast.success('Vitals updated successfully!');
      
      // Update local state by merging the edited vitals directly, since the basic patient return doesn't map them
      const updatedLocalPatient = { ...patient, ...editedVitals };
      onUpdate(updatedLocalPatient);
    } catch (err) {
      console.error('Failed to update vitals:', err);
      toast.error('Failed to update vitals. Please check server connection.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditedVitals({});
  };

  // --Qaisar: Contact edit handlers
  const handleContactEditStart = () => {
    setEditedContact({
      name: patient.name || '',
      phone: patient.phone || '',
      email: patient.email || '',
      address: patient.address || '',
    });
    setIsEditingContact(true);
  };

  const handleContactFieldChange = (key, val) => {
    if (key === 'phone') {
      val = val.replace(/\D/g, '').slice(0, 10);
    }
    setEditedContact(prev => ({ ...prev, [key]: val }));
  };

  const handleContactSave = async () => {
    const trimmedName = (editedContact.name || '').trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      toast.error('Patient name must be between 2 and 100 characters');
      return;
    }
    // Basic validation
    if (!editedContact.phone || editedContact.phone.length !== 10) {
      toast.error('Mobile number must be exactly 10 digits');
      return;
    }
    if (editedContact.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(editedContact.email)) {
        toast.error('Please enter a valid email address');
        return;
      }
    }

    try {
      setIsSaving(true);
      // Send minimal contact diff with preserve_status + sync_demographics across patient_code visits
      const res = await patientAPI.updatePatient(patient.id, {
        name: trimmedName,
        phone: editedContact.phone,
        email: editedContact.email || '',
        address: editedContact.address || '',
        preserve_status: true,
        sync_demographics: true,
      });

      const newPatientObj = { ...patient, ...res.data };
      onUpdate(newPatientObj);
      
      setIsEditingContact(false);
      toast.success('Contact updated successfully!');
    } catch (err) {
      console.error('Failed to update contact info:', err);
      toast.error(err?.response?.data?.message || 'Failed to update contact. Please check server connection.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleApptDateSave = async () => {
    if (!editedApptDate) {
      toast.error('Please select a valid appointment date');
      return;
    }
    try {
      setIsSaving(true);
      const res = await patientAPI.updatePatient(patient.id, {
        appointment_date: editedApptDate
      });
      const updatedObj = { ...patient, ...(res?.data || {}) };
      onUpdate(updatedObj);
      setIsEditingApptDate(false);
      toast.success('Appointment date updated!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update appointment date');
    } finally {
      setIsSaving(false);
    }
  };

  const handleContactCancel = () => {
    setIsEditingContact(false);
    setEditedContact({});
  };

  const handlePortalCredsSave = async () => {
    const cleanEmail = (portalEmailInput || '').trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error('Please enter a valid email address');
      return;
    }
    if (portalPasswordInput && portalPasswordInput.length < 6) {
      toast.error('Portal password must be at least 6 characters');
      return;
    }
    try {
      setIsSaving(true);
      const res = await patientAPI.updatePortalCredentials(patient.id, {
        email: cleanEmail,
        ...(portalPasswordInput ? { password: portalPasswordInput } : {})
      });
      const updatedCreds = res?.data || {};
      setPortalCreds({
        loading: false,
        hasPassword: Boolean(updatedCreds.hasPassword),
        lastLoginAt: updatedCreds.lastLoginAt || portalCreds.lastLoginAt
      });
      if (updatedCreds.email !== undefined) {
        onUpdate({ ...patient, email: updatedCreds.email || null });
      }
      setPortalPasswordInput('');
      setIsEditingPortalCreds(false);
      toast.success('Patient portal email & password updated!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update portal credentials');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {viewingConsultation && (
        <ConsultationViewModal
          consultation={viewingConsultation}
          patient={viewingConsultation.patient_snapshot || patient}
          onClose={() => setViewingConsultation(null)}
        />
      )}
      <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <Helmet>
              <title>Patient Records - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />

      {/* Panel */}
      <div
        className={`relative w-full ${activeTab === 'billing' ? 'max-w-3xl' : 'max-w-md'} bg-white dark:bg-gray-800 h-full shadow-2xl overflow-y-auto flex flex-col transition-all`}
        onClick={e => e.stopPropagation()}
      >
        {/* Panel Header */}
        <div className="bg-gradient-to-br from-blue-600 to-purple-600 p-6 text-white">
          <div className="flex justify-between items-start mb-4">
            <div className="bg-white/20 dark:bg-gray-800/40 backdrop-blur-md border border-white/20 p-3 rounded-xl shadow-sm">
              <User className="w-6 h-6 text-white drop-shadow-sm" />
            </div>
            <button
              onClick={onClose}
              className="bg-white/20 dark:bg-gray-800/40 backdrop-blur-md border border-white/20 hover:bg-white/30 dark:hover:bg-gray-800/60 p-2 rounded-lg transition-all shadow-sm hover:scale-105"
            >
              <X className="w-5 h-5 text-white drop-shadow-sm" />
            </button>
          </div>
          <h2 className="text-2xl font-bold">{patient.name}</h2>
          <p className="text-blue-100 text-sm mt-1">
            {patient.age} yrs &bull; {patient.gender === 'male' ? 'Male' : 'Female'}
          </p>
          <p className="text-blue-100/90 text-xs mt-1.5">
            Registered by:{' '}
            <span className="font-semibold text-white">
              {patient.registered_by_name
                ? `${patient.registered_by_name} (${patient.registered_by_role || 'staff'})`
                : 'Self / QR'}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${status.bg} ${status.text}`}>
              <span className={`w-2 h-2 rounded-full ${status.dot}`} />
              {status.label}
            </div>
            <button
              type="button"
              onClick={() => openPatientPortalWindow(patient, user?.clinic_id)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-white text-xs font-bold shadow-sm transition-all"
              title="Open Patient History Portal (View & Print Documents / Rx)"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Patient Portal
            </button>
            {allowCreateBill && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/billing', { state: { createBillPatient: patient, billType: 'SERVICE' } });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-white text-xs font-bold shadow-sm transition-all"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Create Bill
                </button>
                {patient.opd_bill_id ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('billing')}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/30 hover:bg-emerald-500/40 border border-emerald-200/40 text-white text-xs font-bold shadow-sm transition-all"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    OPD bill: {patient.opd_bill_number || `#${patient.opd_bill_id}`}
                  </button>
                ) : (
                  ['in', 'in progress', 'completed'].includes(patient.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate('/billing', { state: { createBillPatient: patient, billType: 'OPD' } });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/30 hover:bg-emerald-500/40 border border-emerald-200/40 text-white text-xs font-bold shadow-sm transition-all"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Create OPD Bill
                    </button>
                  )
                )}
              </>
            )}
          </div>

          {/* Appointment Date Quick Reschedule */}
          {!['completed', 'historical', 'cancelled'].includes(patient.status) && (
            <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-blue-100">
                <CalendarDays className="w-3.5 h-3.5" />
                {!isEditingApptDate ? (
                  <span>
                    Appointment:{' '}
                    <strong className="text-white">
                      {patient.appointment_date
                        ? formatDateIST(String(patient.appointment_date).slice(0, 10), 'DD MMM YYYY')
                        : formatDateIST(patient.created_at, 'DD MMM YYYY')}
                    </strong>
                  </span>
                ) : (
                  <input
                    type="date"
                    value={editedApptDate}
                    min={getTodayIST()}
                    onChange={(e) => setEditedApptDate(e.target.value)}
                    className="px-2 py-1 rounded-lg text-xs text-gray-900 bg-white font-semibold"
                  />
                )}
              </div>
              {patient.status !== 'in progress' && (
                !isEditingApptDate ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditedApptDate(
                        patient.appointment_date
                          ? String(patient.appointment_date).slice(0, 10)
                          : getTodayIST()
                      );
                      setIsEditingApptDate(true);
                    }}
                    className="px-2.5 py-1 text-[11px] font-bold bg-white/20 hover:bg-white/30 text-white rounded-lg transition-colors"
                  >
                    Reschedule
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleApptDateSave}
                      className="px-2.5 py-1 text-[11px] font-bold bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setIsEditingApptDate(false)}
                      className="px-2 py-1 text-[11px] font-bold bg-white/20 hover:bg-white/30 text-white rounded-lg"
                    >
                      Cancel
                    </button>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {allowBillingTab && (
          <div className="flex border-b border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 px-6 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`py-3 px-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === 'overview'
                  ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-300'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('billing')}
              className={`py-3 px-3 text-xs font-bold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                activeTab === 'billing'
                  ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-300'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              Billing &amp; Receipts
            </button>
          </div>
        )}

        {activeTab === 'billing' && allowBillingTab ? (
          <PatientBillingTab patient={patient} user={user} onOpdBillCreated={() => onUpdate?.()} />
        ) : (
        <>
        {/* --Qaisar: Contact Info with Edit support */}
        <div className="p-6 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">Contact</h3>
            {!isEditingContact ? (
              <button
                onClick={handleContactEditStart}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 rounded-lg transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Contact
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleContactSave}
                  disabled={isSaving}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-green-500 hover:bg-green-600 rounded-lg transition-colors disabled:opacity-50"
                >
                  {isSaving ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {isSaving ? 'Saving...' : 'Save'}
                </button>
                <button
                  onClick={handleContactCancel}
                  disabled={isSaving}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {/* Name */}
            <div className="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-200">
              <User className="w-4 h-4 text-gray-400 flex-shrink-0" />
              {isEditingContact ? (
                <input
                  type="text"
                  value={editedContact.name || ''}
                  required
                  maxLength={100}
                  onChange={e => handleContactFieldChange('name', e.target.value)}
                  placeholder="Patient full name"
                  className="flex-1 text-sm text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800 border border-blue-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              ) : (
                <span className="break-words">{patient.name || '—'}</span>
              )}
            </div>

            {/* Phone */}
            <div className="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-200">
              <Phone className="w-4 h-4 text-gray-400 flex-shrink-0" />
              {isEditingContact ? (
                <input
                  type="tel"
                  value={editedContact.phone}
                  required
                  maxLength={10}
                  pattern="\d{10}"
                  inputMode="numeric"
                  onChange={e => handleContactFieldChange('phone', e.target.value)}
                  placeholder="10-digit phone"
                  className="flex-1 text-sm text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800 border border-blue-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              ) : (
                <div className="flex items-center gap-2">
                  <span>{revealContact ? (patient.phone || '—') : maskPhone(patient.phone)}</span>
                  <button 
                    onClick={() => setRevealContact(!revealContact)}
                    className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
                    title={revealContact ? "Hide Info" : "Reveal Info"}
                  >
                    {revealContact ? <EyeOff className="w-3.5 h-3.5 text-gray-400" /> : <Eye className="w-3.5 h-3.5 text-blue-500" />}
                  </button>
                </div>
              )}
            </div>

            {/* Email */}
            <div className="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-200">
              <Mail className="w-4 h-4 text-gray-400 flex-shrink-0" />
              {isEditingContact ? (
                <input
                  type="email"
                  value={editedContact.email}
                  onChange={e => handleContactFieldChange('email', e.target.value)}
                  placeholder="Email address"
                  className="flex-1 text-sm text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800 border border-blue-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              ) : (
                <span className="break-all">{patient.email || '—'}</span>
              )}
            </div>

            {/* Address */}
            <div className="flex items-start gap-3 text-sm text-gray-700 dark:text-gray-200">
              <MapPin className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />
              {isEditingContact ? (
                <textarea
                  value={editedContact.address}
                  onChange={e => handleContactFieldChange('address', e.target.value)}
                  placeholder="Full address"
                  rows={2}
                  className="flex-1 text-sm text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800 border border-blue-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              ) : (
                <span>{patient.address || '—'}</span>
              )}
            </div>
          </div>
        </div>

        {/* Patient Portal Access (Email & Password management for Receptionist / Doctor / Admin) */}
        <div className="p-6 border-b border-gray-100 dark:border-gray-700 bg-indigo-50/30 dark:bg-indigo-950/10">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200 uppercase tracking-wide">
                Patient Portal Access
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                {portalCreds.loading
                  ? 'Checking status...'
                  : portalCreds.hasPassword
                    ? 'Password is set for patient history portal'
                    : 'No password set (patient can login via OTP or set password here)'}
              </p>
            </div>
            {!isEditingPortalCreds && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openPatientPortalWindow(patient, user?.clinic_id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm"
                  title="Open Patient History Portal"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Portal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortalEmailInput(patient.email || '');
                    setPortalPasswordInput('');
                    setIsEditingPortalCreds(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 rounded-lg transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {portalCreds.hasPassword ? 'Reset Password' : 'Set Password'}
                </button>
              </div>
            )}
          </div>

          {!isEditingPortalCreds && portalCreds.hasPassword && (
            <div className="mb-2 px-3 py-2 rounded-xl bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 flex items-center justify-between text-xs">
              <span className="text-gray-500 dark:text-gray-400 font-semibold">Portal Password:</span>
              <span className="font-mono font-bold text-gray-800 dark:text-gray-100">
                Set (use Reset Password to set a new one)
              </span>
            </div>
          )}

          {isEditingPortalCreds && (
            <div className="space-y-3 bg-white dark:bg-gray-800 p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">
                  Patient Email
                </label>
                <input
                  type="email"
                  value={portalEmailInput}
                  onChange={(e) => setPortalEmailInput(e.target.value)}
                  placeholder="patient@example.com"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">
                  {portalCreds.hasPassword ? 'New Portal Password (leave blank to keep current)' : 'Set Portal Password (min 6 chars)'}
                </label>
                <div className="relative">
                  <input
                    type={showPortalPassword ? 'text' : 'password'}
                    value={portalPasswordInput}
                    onChange={(e) => setPortalPasswordInput(e.target.value)}
                    placeholder="Enter at least 6 characters"
                    className="w-full text-sm px-3 py-2 pr-9 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPortalPassword(!showPortalPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPortalPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setIsEditingPortalCreds(false);
                    setPortalPasswordInput('');
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handlePortalCredsSave}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSaving ? 'Saving...' : 'Save Credentials'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* --Qaisar: Vitals section with Edit / Save / Cancel controls */}
        <div className="p-6 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">Vitals</h3>

            {/* --Qaisar: Toggle between Edit button and Save/Cancel buttons */}
            {!isEditing ? (
              <button
                onClick={handleEditStart}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 rounded-lg transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Vitals
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-green-500 hover:bg-green-600 rounded-lg transition-colors disabled:opacity-50"
                >
                  {isSaving ? (
                     <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {isSaving ? 'Saving...' : 'Save'}
                </button>
                <button
                  onClick={handleCancel}
                  disabled={isSaving}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* --Qaisar: Hint banner shown while editing */}
          {isEditing && (
            <div className="mb-3 px-3 py-2 bg-blue-50 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 rounded-lg text-xs text-blue-700">
              Fill in the vitals below and click <strong>Save</strong> to update.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {VITALS.map(v =>
              isEditing ? (
                <VitalEditField
                  key={v.key}
                  icon={v.icon}
                  label={v.label}
                  fieldKey={v.key}
                  value={editedVitals[v.key]}
                  color={v.color}
                  onChange={handleFieldChange}
                />
              ) : (
                <VitalCard
                  key={v.key}
                  icon={v.icon}
                  label={v.label}
                  value={v.key === 'height' ? (patient.height || patient.height_cm ? `${patient.height || patient.height_cm} cm` : '') : patient[v.key]}
                  color={v.color}
                />
              )
            )}
          </div>
        </div>

        {/* Vitals History Timeline */}
        <div className="p-6 border-t border-gray-100 dark:border-gray-700">
          {/* Section header with registration meta */}
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" />
              Visit History
            </h3>
            {/* Quick registration date badge */}
            {patient.created_at && (
              <span className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                Since {formatDateIST(patient.created_at, 'D MMM YYYY')}
              </span>
            )}
          </div>

          {/* Full history timeline */}
          <ConsultationHistoryTimeline patientId={patient.id} onViewConsultation={setViewingConsultation} />
        </div>
        </>
        )}
      </div>
    </div>
    </>
  );
}

// --Qaisar: Main Patient Records Page
function DeletePatientModal({ patient, onClose, onDeleted }) {
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [visits, setVisits] = useState([]);
  const [patientMeta, setPatientMeta] = useState(patient);
  const [deleteMode, setDeleteMode] = useState('date'); // 'date' | 'all'
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedVisitIds, setSelectedVisitIds] = useState([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    patientAPI.getPatientVisits(patient.id)
      .then((res) => {
        if (!active) return;
        const data = res?.data || {};
        const list = Array.isArray(data.visits) ? data.visits : [];
        setVisits(list);
        if (data.patient) setPatientMeta(data.patient);
        if (list.length > 0) {
          const firstDate = list[0].visit_date;
          setSelectedDate(firstDate);
          const sameDayIds = list.filter(v => v.visit_date === firstDate).map(v => v.id);
          setSelectedVisitIds(sameDayIds);
        }
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err?.response?.data?.message || 'Failed to load patient visits');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [patient.id]);

  // Group visits by date preserving newest-first order
  const dateGroups = visits.reduce((acc, v) => {
    const d = v.visit_date || 'Unknown';
    if (!acc[d]) acc[d] = [];
    acc[d].push(v);
    return acc;
  }, {});
  const uniqueDates = Object.keys(dateGroups);
  const visitsOnSelectedDate = selectedDate ? (dateGroups[selectedDate] || []) : [];

  const handleDateSelect = (dateStr) => {
    setSelectedDate(dateStr);
    const sameDayIds = (dateGroups[dateStr] || []).map(v => v.id);
    setSelectedVisitIds(sameDayIds);
  };

  const toggleVisitId = (visitId) => {
    setSelectedVisitIds(prev =>
      prev.includes(visitId) ? prev.filter(id => id !== visitId) : [...prev, visitId]
    );
  };

  const targetVisits = deleteMode === 'all'
    ? visits
    : visitsOnSelectedDate.filter(v => selectedVisitIds.includes(v.id));

  const totalConsults = targetVisits.reduce((s, v) => s + (v.consultation_count || 0), 0);
  const totalReports = targetVisits.reduce((s, v) => s + (v.report_count || 0), 0);

  const fmtDate = (dStr) => {
    if (!dStr || dStr === 'Unknown') return dStr;
    return formatDateIST(dStr, 'DD MMM YYYY', dStr);
  };

  const handleConfirmDelete = async () => {
    if (targetVisits.length === 0) {
      toast.error('Please select at least one visit entry to delete');
      return;
    }

    setDeleting(true);
    try {
      let payload;
      if (deleteMode === 'all') {
        payload = { mode: 'all' };
      } else if (selectedVisitIds.length === visitsOnSelectedDate.length) {
        payload = { mode: 'date', visitDate: selectedDate };
      } else {
        payload = { mode: 'visit', visitIds: selectedVisitIds };
      }

      const res = await patientAPI.deletePatient(patient.id, payload);
      toast.success(res?.message || `${targetVisits.length} visit record(s) deleted`);
      onDeleted?.({ ...res?.data, deletedAll: deleteMode === 'all' || targetVisits.length === visits.length });
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete patient records');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl border border-gray-200 dark:border-gray-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-100 dark:border-rose-900/40 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-sm">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900 dark:text-white">Delete Patient Records</h3>
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                {patientMeta?.name} {patientMeta?.patient_code ? `• ${patientMeta.patient_code}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-white/60 dark:hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          {loading ? (
            <div className="py-10 text-center text-sm font-semibold text-gray-400">Loading visit history...</div>
          ) : (
            <>
              {/* Mode selector */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteMode('date')}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    deleteMode === 'date'
                      ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-2 ring-rose-500/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
                  }`}
                >
                  <p className="text-xs font-black text-gray-900 dark:text-white">By Visit Date</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">Delete records of a specific day</p>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteMode('all')}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    deleteMode === 'all'
                      ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-2 ring-rose-500/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
                  }`}
                >
                  <p className="text-xs font-black text-gray-900 dark:text-white">Entire Patient</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">Delete all {visits.length} visit(s) permanently</p>
                </button>
              </div>

              {deleteMode === 'date' && (
                <div className="space-y-3">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Select Visit Date
                  </label>
                  <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                    {uniqueDates.map((dStr) => {
                      const count = dateGroups[dStr].length;
                      return (
                        <button
                          key={dStr}
                          type="button"
                          onClick={() => handleDateSelect(dStr)}
                          className={`px-3 py-2.5 rounded-xl border text-left text-xs font-bold transition-all flex items-center justify-between ${
                            selectedDate === dStr
                              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                              : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                          }`}
                        >
                          <span>{fmtDate(dStr)}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                            {count} {count === 1 ? 'visit' : 'visits'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* If same day has multiple entries, allow choosing individual visits or all */}
                  {visitsOnSelectedDate.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          Entries on {fmtDate(selectedDate)}
                        </span>
                        {visitsOnSelectedDate.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setSelectedVisitIds(
                              selectedVisitIds.length === visitsOnSelectedDate.length
                                ? []
                                : visitsOnSelectedDate.map(v => v.id)
                            )}
                            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {selectedVisitIds.length === visitsOnSelectedDate.length ? 'Unselect All' : 'Select All on Date'}
                          </button>
                        )}
                      </div>
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {visitsOnSelectedDate.map((v) => {
                          const checked = selectedVisitIds.includes(v.id);
                          return (
                            <label
                              key={v.id}
                              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                checked
                                  ? 'border-rose-300 bg-rose-50/40 dark:border-rose-800 dark:bg-rose-950/20'
                                  : 'border-gray-200 dark:border-gray-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleVisitId(v.id)}
                                className="mt-0.5 rounded text-rose-600 focus:ring-rose-500"
                              />
                              <div className="flex-1 min-w-0 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-gray-900 dark:text-white capitalize">
                                    {v.visit_type || 'visit'}{v.visit_purpose === 'service' ? ' (Service)' : ''} • {v.status}
                                  </span>
                                  <span className="text-[10px] text-gray-400">ID #{v.id}</span>
                                </div>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                  {v.doctor_name ? `Dr. ${v.doctor_name}` : 'Unassigned'}
                                  {v.chief_complaint ? ` • ${v.chief_complaint}` : ''}
                                </p>
                                <p className="text-[10px] text-gray-400 mt-0.5">
                                  {v.consultation_count} consultation(s) · {v.report_count} report(s)
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Impact warning */}
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-800 dark:text-amber-200">
                  <p className="font-bold">Permanent Deletion Warning</p>
                  <p className="mt-0.5">
                    This will permanently delete <strong>{targetVisits.length}</strong> visit entry(s),{' '}
                    <strong>{totalConsults}</strong> consultation/prescription record(s), and{' '}
                    <strong>{totalReports}</strong> uploaded report(s). This action cannot be undone.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 dark:bg-gray-800/60 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-700 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={loading || deleting || targetVisits.length === 0}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deleting ? 'Deleting...' : 'Delete Permanently'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PatientRecords() {
  // eslint-disable-next-line no-unused-vars
  const navigate = useNavigate();
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  // Pagination state
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [totalPages, setTotalPages] = useState(1);
  const [activeCount, setActiveCount] = useState(0);
  const [criticalCount, setCriticalCount] = useState(0);

  // Privacy Mode: set of patient IDs where info is revealed
  const [revealedIds, setRevealedIds] = useState(new Set());

  // Print Prescription from Patient Records
  const [prescriptionPatient, setPrescriptionPatient] = useState(null);
  const [prescriptionListOpen, setPrescriptionListOpen] = useState(false);

  // Delete Patient Records Modal (Admin / Doctor only)
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Schedule Appointment Date Modal (when selecting 'Scheduled' from dropdown)
  const [scheduleModal, setScheduleModal] = useState(null);
  const [scheduleSaving, setScheduleSaving] = useState(false);

  const handleOpenPrescriptionList = (e, patient) => {
    e.stopPropagation();
    setPrescriptionPatient(patient);
    setPrescriptionListOpen(true);
  };

  // Determine if a patient has a saved consultation (by status)
  const hasSavedConsultation = (patient) =>
    patient.status === 'completed' || patient.status === 'in progress';

  const toggleReveal = (e, id) => {
    e.stopPropagation();
    const newSet = new Set(revealedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setRevealedIds(newSet);
  };

  // Admin-only: toggle to see ALL clinic patients & filter by registered_by staff
  const [showAllClinic, setShowAllClinic] = useState(false);
  const [registeredByFilter, setRegisteredByFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [staffFilterOptions, setStaffFilterOptions] = useState([]);
  
  // --Qaisar: Get auth context to check role for status dropdown restrictions
  const { user } = useAuth();

  useEffect(() => {
    if (user?.role !== 'admin') return;
    statsAPI.getDashboardStats()
      .then((res) => {
        const list = res?.data?.staff?.list;
        if (Array.isArray(list)) setStaffFilterOptions(list);
      })
      .catch(() => {});
  }, [user?.role]);

  const [pageSize, setPageSize] = useState(() =>
    readStoredPageSize(PATIENT_RECORDS_PAGE_SIZE_KEY, PATIENT_RECORDS_DEFAULT_PAGE_SIZE)
  );
  const fetchReqIdRef = useRef(0);

  const handlePageSizeChange = useCallback((nextSize) => {
    if (!PAGE_SIZE_OPTIONS.includes(nextSize)) return;
    writeStoredPageSize(nextSize, PATIENT_RECORDS_PAGE_SIZE_KEY);
    setPageSize(nextSize);
    setPage(1);
  }, []);

  // Server-side debounced search — 350ms delay
  const debouncedSearch = useDebounce(search, 350);

  // Fetch one page of patients (own patients) with stale-response guard
  const fetchPage = useCallback(async (pageNum, searchTerm, regBy = 'all', from = fromDate, to = toDate) => {
    const reqId = ++fetchReqIdRef.current;
    try {
      setLoading(true);
      setError('');
      const res = await patientAPI.getAllPatients({
        page: pageNum,
        limit: pageSize,
        search: searchTerm || undefined,
        registered_by: regBy !== 'all' ? regBy : undefined,
        from: from || undefined,
        to: to || undefined,
        deduplicate: true,
        source: 'Patient Record Page'
      });
      if (reqId !== fetchReqIdRef.current) return;
      const list = res?.data?.patients || [];
      const total = res?.data?.pagination?.total || 0;
      
      // Extract actual counts from backend response or compute from patient list
      const serverStats = res?.data?.stats || {};
      const active = serverStats.active ?? serverStats.waiting ?? list.filter(p => p.status === 'in' || p.status === 'in progress').length;
      const critical = serverStats.critical ?? list.filter(p => getVitalsStatus(p).label === 'Critical').length;

      setActiveCount(active);
      setCriticalCount(critical);

      setTotalCount(total);
      setTotalPages(Math.max(1, Math.ceil(total / pageSize)));
      setPatients(list);
    } catch (err) {
      if (reqId !== fetchReqIdRef.current) return;
      console.error('PatientRecords fetch error:', err);
      const errorMsg = '[API-PAT-NETWORK-ERR] Could not load patient data. Please check the server.';
      toast.error(errorMsg, { id: 'patient-fetch-error' });
      setError(errorMsg);
    } finally {
      if (reqId === fetchReqIdRef.current) setLoading(false);
    }
  }, [pageSize, fromDate, toDate]);

  // Fetch one page of ALL clinic patients (admin only) with stale-response guard
  const fetchAllClinicPage = useCallback(async (pageNum, searchTerm, regBy = 'all', from = fromDate, to = toDate) => {
    const reqId = ++fetchReqIdRef.current;
    try {
      setLoading(true);
      setError('');
      const res = await patientAPI.getAllPatientsAdmin({
        page: pageNum,
        limit: pageSize,
        search: searchTerm || undefined,
        registered_by: regBy !== 'all' ? regBy : undefined,
        from: from || undefined,
        to: to || undefined,
        deduplicate: true,
        source: 'Patient Record Page'
      });
      if (reqId !== fetchReqIdRef.current) return;
      const list = res?.data?.patients || [];
      const total = res?.data?.pagination?.total || 0;
      const serverStats = res?.data?.stats || {};
      const active = serverStats.active ?? serverStats.waiting ?? list.filter(p => p.status === 'in' || p.status === 'in progress').length;
      const critical = serverStats.critical ?? list.filter(p => getVitalsStatus(p).label === 'Critical').length;
      setActiveCount(active);
      setCriticalCount(critical);
      setTotalCount(total);
      setTotalPages(Math.max(1, Math.ceil(total / pageSize)));
      setPatients(list);
    } catch (err) {
      if (reqId !== fetchReqIdRef.current) return;
      console.error('PatientRecords (all clinic) fetch error:', err);
      const errorMsg = 'Could not load all clinic patients.';
      toast.error(errorMsg, { id: 'patient-fetch-error' });
      setError(errorMsg);
    } finally {
      if (reqId === fetchReqIdRef.current) setLoading(false);
    }
  }, [pageSize, fromDate, toDate]);

  // Active fetch function — switches based on mode
  const activeFetch = showAllClinic ? fetchAllClinicPage : fetchPage;

  // Fetch whenever page, pageSize, mode, debounced search, registered_by, or date filter changes
  useEffect(() => {
    activeFetch(page, debouncedSearch, registeredByFilter, fromDate, toDate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, debouncedSearch, showAllClinic, registeredByFilter, fromDate, toDate]);

  // Reset to page 1 when search changes
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  // Reset to page 1 when mode, registeredByFilter, or date range changes
  useEffect(() => {
    setPage(1);
    setPatients([]);
  }, [showAllClinic, registeredByFilter, fromDate, toDate]);

  // Update a patient's vitals in local state after edit
  const handlePatientUpdate = (updatedPatient) => {
    setPatients(prev => prev.map(p => p.id === updatedPatient.id ? updatedPatient : p));
    if (selected?.id === updatedPatient.id) {
      setSelected(updatedPatient);
    }
    // Refresh counts if status might have changed
    activeFetch(page, debouncedSearch, registeredByFilter);
  };

  // Handle inline queue status change
  const handleStatusChange = async (e, patientId) => {
    e.stopPropagation();
    const newStatus = e.target.value;

    if (newStatus === 'scheduled') {
      const targetPatient = patients.find(p => p.id === patientId);
      const todayStr = getTodayIST();
      const tomorrowStr = toMomentIST(todayStr).add(1, 'day').format('YYYY-MM-DD');
      const existingAppt = targetPatient?.appointment_date ? String(targetPatient.appointment_date).slice(0, 10) : '';
      const defaultDate = existingAppt && existingAppt > todayStr ? existingAppt : tomorrowStr;
      setScheduleModal({
        patient: targetPatient || { id: patientId, name: 'Patient' },
        date: defaultDate
      });
      return;
    }

    try {
      // Optimistically update the UI to prevent lag
      setPatients(prev => prev.map(p => p.id === patientId ? { ...p, status: newStatus } : p));
      
      await patientAPI.updateStatus(patientId, newStatus);
      toast.success(`Patient status updated to ${newStatus}`);
      
      // Refresh the page data in background to ensure correct active/critical metrics
      activeFetch(page, debouncedSearch, registeredByFilter);
    } catch (err) {
      console.error('Failed to change status:', err);
      toast.error('Failed to update status.');
      // Revert optimistic update gracefully by refetching
      activeFetch(page, debouncedSearch, registeredByFilter);
    }
  };

  // Handle inline triage / queue priority change ('normal', 'urgent', 'critical')
  const handleVitalStatusChange = async (e, patientId) => {
    e.stopPropagation();
    const newVitalStatus = e.target.value;
    try {
      setPatients(prev => prev.map(p => (p.id === patientId ? { ...p, vital_status: newVitalStatus } : p)));
      await patientAPI.updateVitalStatus(patientId, newVitalStatus);
      toast.success(`Queue priority updated to ${newVitalStatus}`);
      activeFetch(page, debouncedSearch, registeredByFilter);
    } catch (err) {
      console.error('Failed to change queue priority:', err);
      toast.error('Failed to update queue priority.');
      activeFetch(page, debouncedSearch, registeredByFilter);
    }
  };

  const handleConfirmSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleModal?.patient?.id || !scheduleModal.date) {
      toast.error('Please select a valid appointment date');
      return;
    }
    const todayStr = getTodayIST();
    const targetStatus = scheduleModal.date > todayStr ? 'scheduled' : 'in';
    try {
      setScheduleSaving(true);
      const res = await patientAPI.updatePatient(scheduleModal.patient.id, {
        appointment_date: scheduleModal.date,
        status: targetStatus
      });
      const updated = res?.data || {};
      setPatients(prev => prev.map(p => (p.id === scheduleModal.patient.id ? { ...p, ...updated, appointment_date: scheduleModal.date, status: updated.status || targetStatus } : p)));
      if (selected && selected.id === scheduleModal.patient.id) {
        setSelected(prev => (prev ? { ...prev, ...updated, appointment_date: scheduleModal.date, status: updated.status || targetStatus } : prev));
      }
      toast.success(
        scheduleModal.date > todayStr
          ? `Appointment scheduled for ${formatDateIST(scheduleModal.date, 'DD MMM YYYY')}`
          : "Appointment set for today — moved to Today's Queue"
      );
      setScheduleModal(null);
      activeFetch(page, debouncedSearch, registeredByFilter);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to schedule appointment');
    } finally {
      setScheduleSaving(false);
    }
  };

  // Stats derived from total count from backend
  const stats = {
    total: totalCount,
    active: activeCount,
    critical: criticalCount,
  };

  return (
    <div className="space-y-6">

      {/* Schedule Appointment Date Modal */}
      {scheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => !scheduleSaving && setScheduleModal(null)}>
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl max-w-sm w-full p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">Schedule Appointment</h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate max-w-[200px]">{scheduleModal.patient?.name}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={scheduleSaving}
                onClick={() => setScheduleModal(null)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmSchedule} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                  Appointment Date
                </label>
                <input
                  type="date"
                  value={scheduleModal.date}
                  min={getTodayIST()}
                  onChange={(e) => setScheduleModal(prev => (prev ? { ...prev, date: e.target.value } : prev))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold text-gray-900 dark:text-white"
                  required
                />
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5">
                  {scheduleModal.date > getTodayIST()
                    ? 'Future date: Patient will stay Scheduled and enter queue automatically on that day.'
                    : "Today's date: Patient will enter Today's Live Queue immediately."}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={scheduleSaving}
                  onClick={() => setScheduleModal(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={scheduleSaving}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50"
                >
                  {scheduleSaving ? 'Saving...' : 'Confirm Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* Stats row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-gray-800/40 rounded-3xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm flex items-center space-x-5 group hover:border-blue-100 transition-all">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
            <User className="w-6 h-6 text-indigo-500" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-black/50 dark:text-white  uppercase tracking-widest">Total Patients</p>
            <p className="text-4xl font-black text-indigo-500 leading-none mt-1">{stats.total}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800/40 rounded-3xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm flex items-center space-x-5 group hover:border-green-100 transition-all">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
            <Activity className="w-6 h-6 text-emerald-500" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-black/50 dark:text-white  uppercase tracking-widest">Active Patients</p>
            <p className="text-4xl font-black text-emerald-500 leading-none mt-1">{stats.active}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800/40 rounded-3xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm flex items-center space-x-5 group hover:border-red-100 transition-all">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-900/20 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
            <AlertCircle className="w-6 h-6 text-rose-500" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-black/50 dark:text-white uppercase tracking-widest">Critical Cases</p>
            <p className="text-4xl font-black text-rose-500 leading-none mt-1">{stats.critical}</p>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
        {/* Search Bar - Flex 1 */}
        <div className="relative flex-1 w-full bg-white dark:bg-gray-800/40 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, phone, email or address..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-12 pr-6 py-4 text-sm font-medium text-gray-700 dark:text-gray-200 bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all placeholder-gray-400 dark:placeholder-gray-500"
          />
        </div>

        {/* Action Toggles */}
        <div className="flex items-center space-x-3 w-full lg:w-auto overflow-x-auto pb-2 lg:pb-0">
          <DateRangeFilter
            from={fromDate}
            to={toDate}
            onFromChange={setFromDate}
            onToChange={setToDate}
            onClear={() => {
              setFromDate('');
              setToDate('');
            }}
          />
          {user?.role === 'admin' && (
            <>
              <select
                value={registeredByFilter}
                onChange={(e) => setRegisteredByFilter(e.target.value)}
                className="px-4 py-3 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-100 dark:border-gray-700 rounded-2xl text-sm font-bold shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 flex-shrink-0"
                title="Filter by staff who registered the patient"
              >
                <option value="all">Registered By: All</option>
                <option value="self">Self / QR</option>
                {staffFilterOptions.map((member) => (
                  <option key={member.id} value={String(member.id)}>
                    {member.name} ({member.role})
                  </option>
                ))}
              </select>

              <button
                onClick={() => setShowAllClinic(prev => !prev)}
                className={`flex items-center space-x-2 px-6 py-3 rounded-2xl text-sm font-bold transition-all shadow-sm flex-shrink-0 ${
                  showAllClinic
                    ? 'bg-[#8b5cf6] text-white hover:bg-[#7c3aed] shadow-purple-500/20'
                    : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 border border-gray-100 dark:border-gray-700'
                }`}
              >
                <User className="w-4 h-4" />
                <span>{showAllClinic ? 'My Patients Only' : 'All Clinic Patients'}</span>
              </button>
            </>
          )}

          <div className="flex items-center space-x-2 px-5 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-gray-500 dark:text-gray-400 rounded-2xl text-sm font-bold shadow-sm flex-shrink-0">
            <Activity className="w-4 h-4 text-gray-400" />
            <span>{stats.total} Total</span>
          </div>

          {/* <button className="flex items-center space-x-2 px-5 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-gray-600 dark:text-gray-300 rounded-2xl hover:bg-gray-50 dark:bg-gray-900/50 transition-all shadow-sm font-bold text-sm flex-shrink-0 group">
            <Filter className="w-4 h-4 text-gray-400 group-hover:text-indigo-500 transition-colors" />
            <span>Filter</span>
          </button> */}
        </div>
      </div>

      {/* Patient list table — matches Doctor Consultation table styling */}
      <div className="w-full min-w-0 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800/50">
        <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700">
          <table className="w-full min-w-[1100px] border-separate border-spacing-0 text-left" aria-label="Patient records">
            <thead>
              <tr className="bg-white text-[11px] font-bold uppercase text-gray-500 dark:bg-gray-800 dark:text-gray-300">
                <th scope="col" className="border-b border-gray-200 px-4 py-3 whitespace-nowrap dark:border-gray-700">ID</th>
                <th scope="col" className="border-b border-gray-200 px-4 py-3 dark:border-gray-700">Patient</th>
                <th scope="col" className="border-b border-gray-200 px-4 py-3 dark:border-gray-700">Doctor</th>
                <th scope="col" className="border-b border-gray-200 px-4 py-3 whitespace-nowrap dark:border-gray-700">Vitals Status</th>
                <th scope="col" className="border-b border-gray-200 px-4 py-3 whitespace-nowrap dark:border-gray-700">Queue Status</th>
                <th scope="col" className="border-b border-gray-200 px-4 py-3 whitespace-nowrap dark:border-gray-700">Contact</th>
                <th scope="col" className="border-b border-gray-200 px-4 py-3 text-center whitespace-nowrap dark:border-gray-700">Print Rx</th>
                <th scope="col" className="border-b border-gray-200 px-4 py-3 text-right whitespace-nowrap dark:border-gray-700">Info</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !error && patients.map((patient) => {
                const status = getVitalsStatus(patient);
                const queueStyle = getQueueStatusStyle(patient.status || 'in');

                return (
                  <tr
                    key={patient.id}
                    onClick={() => setSelected(patient)}
                    className="cursor-pointer bg-white text-sm text-gray-700 transition-colors hover:bg-gray-50/80 dark:bg-gray-800/50 dark:text-gray-200 dark:hover:bg-gray-700/40"
                  >
                    {/* ID */}
                    <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 font-mono text-xs font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200">
                      {patient.patient_code || patient.id || '—'}
                    </td>

                    {/* Patient (no avatar) */}
                    <td className="border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white break-words leading-snug">
                        {patient.name || '—'} ({getAgeLabel(patient)}, {getGenderLabel(patient.gender)})
                      </p>
                      <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold truncate mt-0.5">
                        Reg: {patient.registered_by_name ? `${patient.registered_by_name} (${patient.registered_by_role || 'staff'})` : 'Self / QR'}
                      </p>
                    </td>

                    {/* Doctor */}
                    <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                      {patient.doctor_name ? (
                        <div className="flex items-center gap-2">
                          <Stethoscope className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" />
                          <span className="text-xs font-bold text-gray-600 dark:text-gray-300 truncate">{patient.doctor_name}</span>
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Unassigned</span>
                      )}
                    </td>

                    {/* Vitals Status */}
                    <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                      <div className="flex flex-col items-start gap-1">
                        <div
                          title={status.reasons?.length ? status.reasons.join(' · ') : undefined}
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold border ${status.bg}`}
                        >
                          <div className={`w-1.5 h-1.5 rounded-full ${status.dot} mr-2`} />
                          <span className={status.text}>{status.label}</span>
                        </div>
                        {['in', 'scheduled'].includes(patient.status) ? (
                          <select
                            value={patient.vital_status || (patient.is_critical ? 'critical' : 'normal')}
                            onChange={(e) => handleVitalStatusChange(e, patient.id)}
                            onClick={(e) => e.stopPropagation()}
                            title="Queue priority (Critical → Urgent → Normal)"
                            className={`text-[10px] font-bold rounded-full px-2 py-0.5 border cursor-pointer focus:outline-none ${
                              (patient.vital_status === 'critical' || patient.is_critical)
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                                : patient.vital_status === 'urgent'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                  : 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
                            }`}
                          >
                            <option value="normal">Queue: Normal</option>
                            <option value="urgent">Queue: Urgent ↑</option>
                            <option value="critical">Queue: Critical</option>
                          </select>
                        ) : patient.vital_status === 'urgent' && !patient.is_critical ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                            Urgent Priority
                          </span>
                        ) : null}
                      </div>
                    </td>

                    {/* Queue Status */}
                    <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                      <select
                        value={patient.status || 'in'}
                        onChange={(e) => handleStatusChange(e, patient.id)}
                        onClick={(e) => e.stopPropagation()}
                        className={`w-36 text-[11px] font-bold rounded-full px-3 py-1.5 cursor-pointer focus:outline-none transition-colors appearance-none ${queueStyle}`}
                        style={{
                          backgroundImage: `url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22currentColor%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")`,
                          backgroundRepeat: "no-repeat",
                          backgroundPosition: "right 0.75rem top 50%",
                          backgroundSize: "0.5rem auto",
                        }}
                      >
                        {patient.status === 'historical' ? (
                          <option value="historical">📋 Historical</option>
                        ) : (
                          <>
                            {user?.role === 'receptionist' && !['in', 'hold', 'cancelled', 'scheduled'].includes(patient.status) && (
                              <option value={patient.status} disabled>{patient.status}</option>
                            )}
                            <option value="in">Waiting</option>
                            <option value="scheduled">📅 Scheduled</option>
                            {user?.role !== 'receptionist' && <option value="in progress">In Progress</option>}
                            <option value="hold">Hold</option>
                            {user?.role !== 'receptionist' && <option value="completed">Completed</option>}
                            <option value="cancelled">Cancelled</option>
                          </>
                        )}
                      </select>
                    </td>

                    {/* Contact */}
                    <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
                          {revealedIds.has(patient.id) ? (patient.phone || '—') : maskPhone(patient.phone)}
                        </p>
                        <button
                          onClick={(e) => toggleReveal(e, patient.id)}
                          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
                        >
                          {revealedIds.has(patient.id) ? <EyeOff className="w-3 h-3 text-gray-400" /> : <Eye className="w-3 h-3 text-blue-500" />}
                        </button>
                      </div>
                    </td>

                    {/* Print Rx */}
                    <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 text-center dark:border-gray-700">
                      <div className="flex justify-center">
                        {hasSavedConsultation(patient) ? (
                          <button
                            onClick={(e) => handleOpenPrescriptionList(e, patient)}
                            title="Print Prescription"
                            className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 transition-colors shadow-sm"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <div
                            title="No saved consultation yet"
                            className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-400 flex items-center justify-center cursor-not-allowed"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Info / Actions */}
                    <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 text-right dark:border-gray-700">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openPatientPortalWindow(patient, user?.clinic_id);
                          }}
                          title="Open Patient History Portal"
                          aria-label={`Open Patient History Portal for ${patient.name}`}
                          className="w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-colors shadow-sm"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        {(user?.role === 'admin' || user?.role === 'doctor') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(patient);
                            }}
                            title="Delete Patient / Visit Records"
                            className="w-7 h-7 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-colors shadow-sm"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <div className="w-7 h-7 rounded-full bg-[#8b5cf6] text-white flex items-center justify-center hover:bg-[#7c3aed] transition-colors shadow-sm">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination bar — shared with Doctor Consultation */}
      {!loading && !error && totalCount > 0 && (
        <PatientPaginationFooter
          page={page}
          totalPages={totalPages}
          total={totalCount}
          totalLabel="total"
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={handlePageSizeChange}
          accent="blue"
        />
      )}
      {/* --Qaisar: Detail panel with edit vitals support */}
      {selected && (
        <PatientDetailPanel
          patient={selected}
          onClose={() => setSelected(null)}
          onUpdate={handlePatientUpdate}
        />
      )}

      {/* Print Prescription History Modal */}
      {prescriptionListOpen && prescriptionPatient && (
        <PrescriptionHistoryModal
          patient={prescriptionPatient}
          onClose={() => {
            setPrescriptionListOpen(false);
            setPrescriptionPatient(null);
          }}
        />
      )}

      {/* Delete Patient Records Modal */}
      {deleteTarget && (
        <DeletePatientModal
          patient={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => {
            if (selected && (selected.id === deleteTarget.id || (selected.patient_code && selected.patient_code === deleteTarget.patient_code))) {
              setSelected(null);
            }
            activeFetch(page, debouncedSearch, registeredByFilter);
          }}
        />
      )}

      {/* Schedule Appointment Date Modal */}
      {scheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => !scheduleSaving && setScheduleModal(null)}>
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl max-w-sm w-full p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">Schedule Appointment</h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate max-w-[200px]">{scheduleModal.patient?.name}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={scheduleSaving}
                onClick={() => setScheduleModal(null)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmSchedule} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                  Appointment Date
                </label>
                <input
                  type="date"
                  value={scheduleModal.date}
                  min={getTodayIST()}
                  onChange={(e) => setScheduleModal(prev => (prev ? { ...prev, date: e.target.value } : prev))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold text-gray-900 dark:text-white"
                  required
                />
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5">
                  {scheduleModal.date > getTodayIST()
                    ? 'Future date: Patient will stay Scheduled and enter queue automatically on that day.'
                    : "Today's date: Patient will enter Today's Live Queue immediately."}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={scheduleSaving}
                  onClick={() => setScheduleModal(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={scheduleSaving}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50"
                >
                  {scheduleSaving ? 'Saving...' : 'Confirm Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Mic, MicOff, Save, Printer, User, Activity, FileText, Pill, Calendar, Clock, ArrowLeft, ArrowRight, Search, HelpCircle, X, Sparkles, MessageSquare, Package, AlertTriangle, Check, ShieldAlert, ArrowRightLeft, RotateCcw, Edit3, Phone, Mail, MapPin, Baby } from 'lucide-react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import PatientInfoCard from './PatientInfoCard';
import PatientListTable from './PatientListTable';
import PatientStatusTabs, { DEFAULT_TODAY_STATUS_FILTER } from './PatientStatusTabs';
import PatientPaginationFooter, {
  PAGE_SIZE_OPTIONS,
  readStoredPageSize,
  writeStoredPageSize,
} from './PatientPaginationFooter';
import PediatricGrowthCharts from './PediatricGrowthCharts';
import DiagnosisSection from './DiagnosisSection';
import TestsSection from './TestsSection';
import MedicationsSection from './MedicationsSection';
import DoctorAdviceSection from './DoctorAdviceSection';
import VoiceCapturePanel, { VOICE_TRANSLATIONS } from './VoiceCapturePanel';
import AssignDoctorModal from './AssignDoctorModal';
import PatientReportsReviewerModal from './PatientReportsReviewerModal';
import { consultationAPI, patientAPI, doctorProfileAPI, clinicSettingsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import PrintPrescriptionModal, { generatePrescriptionBlob as generateDefaultBlob, buildPrintSnapshot } from './PrintPrescription';
import PrintPrescriptionNoFooterModal, { generatePrescriptionBlob as generateNoFooterBlob } from './PrintPrescriptionNoFooter';
import PrintPrescriptionNoHeaderModal, { generatePrescriptionBlob as generateNoHeaderBlob } from './PrintPrescriptionNoHeader';
import PrintPrescriptionNoHeaderNoFooterModal, { generatePrescriptionBlob as generateNoHeaderNoFooterBlob } from './PrintPrescriptionNoHeaderNoFooter';
import PrintPrescriptionOnlyBigHeaderModal, { generatePrescriptionBlob as generateOnlyBigHeaderBlob } from './PrintPrescriptionOnlyBigHeader';
import PrintPrescriptionSidebarLayoutModal, { generatePrescriptionBlob as generateSidebarBlob } from './PrintPrescriptionSidebarLayout';
import PrintPrescriptionPreprintedSidebarModal, { generatePrescriptionBlob as generatePreprintedSidebarBlob } from './PrintPrescriptionPreprintedSidebar';
import DateRangeFilter from '../common/DateRangeFilter';
import aiExtractionService from '../../services/aiExtraction';
import toast, { Toaster } from 'react-hot-toast';
import Loader from '../loader/Loader';
import FeedbackModal from '../common/FeedbackModal';
import { ConsultationHistoryTimeline, ConsultationViewModal } from '../../pages/PatientRecords';
import PatientReportsUpload from '../receptionist/PatientReportsUpload';
import PatientReportsViewer from './PatientReportsViewer';
import PastVisitsTimelineSection, { PastVisitsJumpCard } from './PastVisitsTimelineSection';
import { usePatientPastVisits, apiConsultationToFormData } from '../../hooks/usePatientPastVisits';
import {
  buildDraftKey,
  readFormDraft,
  readFormDraftEntry,
  resolveFormDraftConflict,
  removeFormDraft,
  confirmClearForm,
} from '../../utils/formDraft.util';
import { useFormDraftSync } from '../../hooks/useFormDraft';
import { formatDateIST, toMomentIST, getTodayIST } from '../../utils/date.util';
import { derivePatientVitals } from '../../utils/patientVitals.util';

// Added by Qaisar Moin: Hindi Translations Dictionary for Doctor Consultation
const TRANSLATIONS = {
  en: {
    pageTitle: 'Doctor Consultation',
    saveBtn: 'Save',
    savingBtn: 'Saving...',
    printBtn: 'Print',
    selectPatientTitle: 'Select Patient for Consultation',
    chiefComplaint: 'Chief Complaint:'
  },
  hindi: {
    pageTitle: 'डॉक्टर परामर्श (Consultation)',
    saveBtn: 'सेव करें (Save)',
    savingBtn: 'सेव हो रहा है...',
    printBtn: 'प्रिंट करें (Print)',
    selectPatientTitle: 'परामर्श के लिए मरीज चुनें',
    chiefComplaint: 'मुख्य समस्या:'
  }
};

// Doctor Assignment Badge Component
// Solves bug where doctor saw "From Dr. X" even when they were the assignor.
// Accurately shows "To Dr. Y" when user is assignor, and "From Dr. X" when user is recipient.
function DoctorAssignmentBadge({ patient, currentUserId }) {
  if (!patient) return null;

  const isAssignedOut = Boolean(
    patient.assigned_from_doctor_id &&
    currentUserId &&
    Number(patient.assigned_from_doctor_id) === Number(currentUserId) &&
    Number(patient.doctor_id) !== Number(currentUserId)
  );

  const isAssignedIn = Boolean(
    patient.assigned_from_doctor_id &&
    currentUserId &&
    Number(patient.doctor_id) === Number(currentUserId)
  );

  if (isAssignedOut) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
        title={`Assigned by you to Dr. ${patient.doctor_name || 'another doctor'}`}
      >
        <ArrowRightLeft className="w-2.5 h-2.5" />
        <span>To Dr. {patient.doctor_name || 'Colleague'}</span>
      </span>
    );
  }

  if (isAssignedIn) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
        title={`Assigned to you from Dr. ${patient.assigned_from_doctor_name || 'another doctor'}`}
      >
        <ArrowRightLeft className="w-2.5 h-2.5" />
        <span>From Dr. {patient.assigned_from_doctor_name || 'Colleague'}</span>
      </span>
    );
  }

  if (patient.assigned_from_doctor_name && patient.doctor_name) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
        title={`Transferred from Dr. ${patient.assigned_from_doctor_name} to Dr. ${patient.doctor_name}`}
      >
        <ArrowRightLeft className="w-2.5 h-2.5" />
        <span>Dr. {patient.assigned_from_doctor_name} → Dr. {patient.doctor_name}</span>
      </span>
    );
  }

  return null;
}

// ─── Medicine Conflict Resolution & Smart Course Merging ──────────────────────
// Drug brand & generic aliases commonly dictated by doctors or found in clinic packages
export const DRUG_ALIASES = {
  dolo: 'paracetamol',
  crocin: 'paracetamol',
  calpol: 'paracetamol',
  combiflam: 'ibuprofen paracetamol',
  augmentin: 'amoxicillin clavulanate',
  moxikind: 'amoxicillin clavulanate',
  moxclav: 'amoxicillin clavulanate',
  clamp: 'amoxicillin clavulanate',
  pantocid: 'pantoprazole',
  pantodac: 'pantoprazole',
  pan: 'pantoprazole',
  pan40: 'pantoprazole',
  omez: 'omeprazole',
  razo: 'rabeprazole',
  rabekind: 'rabeprazole',
  azithral: 'azithromycin',
  zithromax: 'azithromycin',
  cetcip: 'cetirizine',
  okacet: 'cetirizine',
  zyrtec: 'cetirizine',
  allegra: 'fexofenadine',
  meftal: 'mefenamic acid',
  meftalspas: 'mefenamic acid dicyclomine',
  electral: 'oral rehydration salts',
  ors: 'oral rehydration salts',
  voveran: 'diclofenac',
  brufen: 'ibuprofen',
  benadryl: 'diphenhydramine',
  ascoril: 'terbutaline bromhexine guaifenesin'
};

export function normalizeDrugKey(name) {
  if (!name) return '';
  let n = name.toLowerCase().trim();
  // Strip dosage forms
  n = n.replace(/\b(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|syp|syrup|syrups|inj|injection|injections|oint|ointment|drops|drop|susp|suspension|sachet|sachets|gel|cream|solution|lotion|powder)\b/gi, ' ');
  // Strip dosage quantities & units like 500mg, 650 mg, 10ml, 5 mcg, 1g
  n = n.replace(/\b\d+(\.\d+)?\s*(mg|g|mcg|ml|iu|gm|%)\b/gi, ' ');
  // Strip pure numbers
  n = n.replace(/\b\d+\b/g, ' ');
  // Replace symbols/punctuation with spaces
  n = n.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

  // Alias lookup across tokens
  const words = n.split(' ').filter(Boolean);
  for (const w of words) {
    if (DRUG_ALIASES[w]) {
      return DRUG_ALIASES[w];
    }
  }
  return n;
}

export function areMedsSame(name1, name2) {
  const k1 = normalizeDrugKey(name1);
  const k2 = normalizeDrugKey(name2);
  if (!k1 || !k2) return false;
  if (k1 === k2) return true;
  if (k1.length >= 4 && k2.length >= 4) {
    if (k1.includes(k2) || k2.includes(k1)) return true;
  }
  const w1 = new Set(k1.split(' ').filter(w => w.length >= 3));
  const w2 = new Set(k2.split(' ').filter(w => w.length >= 3));
  if (w1.size > 0 && w2.size > 0) {
    const inter = [...w1].filter(x => w2.has(x));
    if (inter.length >= Math.min(w1.size, w2.size)) return true;
  }
  return false;
}

/**
 * Merges package medicines with doctor-dictated medicines:
 * - If a medicine exists in BOTH package and dictation: resolves conflict by keeping ONLY ONE entry,
 *   preserving the doctor's explicit dictated instructions, dosage, and timing (doctor intentionally said it).
 * - If a medicine was dictated by doctor but is NOT in package: appends it to the prescription (doctor intentionally said it).
 * - If a medicine is in the package: includes it from package protocol.
 */
export function mergeMedicinesWithConflictResolution(packageMeds = [], dictatedMeds = []) {
  const formattedPkgMeds = (packageMeds || []).map((pm, idx) => ({
    id: pm.id || Date.now() + idx,
    name: pm.name,
    dosage: pm.dosage || '1 Tablet',
    timing: Array.isArray(pm.timing) ? pm.timing : ['morning'],
    foodRelation: pm.food_relation || pm.foodRelation || 'After Food',
    duration: pm.duration || '5 Days',
    instructions: pm.medium_instructions || pm.instructions || '',
    status: pm.status || 'ACTIVE',
    isSaved: false,
    source: 'package'
  }));

  const merged = [];
  const matchedDictatedIndices = new Set();
  const overlappingNames = [];
  const addedDictatedNames = [];

  // Match each package medicine against dictated medicines
  formattedPkgMeds.forEach((pkgMed) => {
    const dictIdx = (dictatedMeds || []).findIndex(
      (dm, idx) => !matchedDictatedIndices.has(idx) && areMedsSame(pkgMed.name, dm.name)
    );

    if (dictIdx !== -1) {
      matchedDictatedIndices.add(dictIdx);
      const dictMed = dictatedMeds[dictIdx];
      overlappingNames.push(dictMed.name || pkgMed.name);

      // Conflict Resolution: Keep ONE entry; doctor's intentionally spoken dosage/instructions/timing take precedence!
      merged.push({
        id: pkgMed.id || Date.now() + merged.length,
        name: dictMed.name || pkgMed.name,
        dosage: dictMed.dosage || pkgMed.dosage,
        timing: (Array.isArray(dictMed.timing) && dictMed.timing.length > 0) ? dictMed.timing : pkgMed.timing,
        foodRelation: dictMed.foodRelation || dictMed.food_relation || pkgMed.foodRelation,
        duration: dictMed.duration || pkgMed.duration,
        instructions: dictMed.instructions || pkgMed.instructions || '',
        status: 'ACTIVE',
        isSaved: false,
        source: 'merged_conflict_resolved',
        isConflictResolved: true
      });
    } else {
      merged.push(pkgMed);
    }
  });

  // Append dictated medicines that were NOT present in the clinical package
  (dictatedMeds || []).forEach((dm, idx) => {
    if (!matchedDictatedIndices.has(idx)) {
      addedDictatedNames.push(dm.name);
      merged.push({
        id: dm.id || Date.now() + 500 + idx,
        name: dm.name,
        dosage: dm.dosage || '1 Tablet',
        timing: Array.isArray(dm.timing) ? dm.timing : ['morning'],
        foodRelation: dm.foodRelation || dm.food_relation || 'After Food',
        duration: dm.duration || '5 Days',
        instructions: dm.instructions || '',
        status: dm.status || 'ACTIVE',
        isSaved: false,
        source: 'dictated',
        isDoctorIntentional: true
      });
    }
  });

  return {
    merged,
    packageCount: formattedPkgMeds.length,
    overlappingCount: overlappingNames.length,
    overlappingNames,
    addedDictatedCount: addedDictatedNames.length,
    addedDictatedNames
  };
}

// ─── Test Conflict Resolution & Smart Course Merging ──────────────────────────
export const TEST_ALIASES = {
  cbc: 'complete blood count',
  cbp: 'complete blood count',
  hemogram: 'complete blood count',
  widal: 'widal test',
  esr: 'erythrocyte sedimentation rate',
  crp: 'c reactive protein',
  lft: 'liver function test',
  kft: 'kidney function test',
  rft: 'renal function test',
  rbs: 'random blood sugar',
  fbs: 'fasting blood sugar',
  ppbs: 'post prandial blood sugar',
  hba1c: 'glycated hemoglobin',
  urinalysis: 'urine routine',
  cxr: 'chest x ray'
};

export function normalizeTestKey(name) {
  if (!name) return '';
  let n = name.toLowerCase().trim();
  n = n.replace(/\b(test|tests|panel|profile|investigation|investigations|scan|screening|blood)\b/gi, ' ');
  n = n.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = n.split(' ').filter(Boolean);
  for (const w of words) {
    if (TEST_ALIASES[w]) return TEST_ALIASES[w];
  }
  return n;
}

export function areTestsSame(name1, name2) {
  const k1 = normalizeTestKey(name1);
  const k2 = normalizeTestKey(name2);
  if (!k1 || !k2) return false;
  if (k1 === k2) return true;
  if (k1.length >= 3 && k2.length >= 3) {
    if (k1.includes(k2) || k2.includes(k1)) return true;
  }
  const w1 = new Set(k1.split(' ').filter(w => w.length >= 3));
  const w2 = new Set(k2.split(' ').filter(w => w.length >= 3));
  if (w1.size > 0 && w2.size > 0) {
    const inter = [...w1].filter(x => w2.has(x));
    if (inter.length >= Math.min(w1.size, w2.size)) return true;
  }
  return false;
}

/**
 * Merges package tests with current / voice-dictated tests:
 * - If a test exists in BOTH package and dictation/prescription: resolves conflict by keeping ONLY ONE entry (0 duplicate tests).
 * - If a test was dictated by doctor but is NOT in package: appends it to the prescription.
 * - If a test is in the package: includes it from package protocol.
 */
export function mergeTestsWithConflictResolution(packageTests = [], currentTests = []) {
  const formattedPkgTests = (packageTests || []).map((pt, idx) => ({
    id: pt.id || Date.now() + 1000 + idx,
    name: pt.name,
    category: pt.test_category || pt.category || 'Blood',
    urgency: pt.urgency || 'Routine',
    instructions: pt.instructions || '',
    status: 'ACTIVE',
    isSaved: false,
    source: 'package'
  }));

  const merged = [];
  const matchedCurrentIndices = new Set();
  const overlappingNames = [];
  const addedCurrentNames = [];

  formattedPkgTests.forEach(pkgTest => {
    const curIdx = (currentTests || []).findIndex(
      (ct, idx) => !matchedCurrentIndices.has(idx) && ct.status !== 'CANCELLED' && areTestsSame(pkgTest.name, ct.name)
    );

    if (curIdx !== -1) {
      matchedCurrentIndices.add(curIdx);
      const curTest = currentTests[curIdx];
      overlappingNames.push(curTest.name || pkgTest.name);
      merged.push({
        ...pkgTest,
        name: curTest.name || pkgTest.name,
        urgency: curTest.urgency || pkgTest.urgency,
        instructions: curTest.instructions || pkgTest.instructions || '',
        category: curTest.category || pkgTest.category,
        source: 'merged_conflict_resolved'
      });
    } else {
      merged.push(pkgTest);
    }
  });

  (currentTests || []).forEach((ct, idx) => {
    if (!matchedCurrentIndices.has(idx) && ct.status !== 'CANCELLED') {
      addedCurrentNames.push(ct.name);
      merged.push({
        id: ct.id || Date.now() + 1500 + idx,
        name: ct.name,
        category: ct.category || 'Blood',
        urgency: ct.urgency || 'Routine',
        instructions: ct.instructions || '',
        status: ct.status || 'ACTIVE',
        isSaved: false,
        source: 'dictated'
      });
    }
  });

  return {
    merged,
    overlappingCount: overlappingNames.length,
    overlappingNames,
    addedCurrentCount: addedCurrentNames.length,
    addedCurrentNames,
    packageCount: formattedPkgTests.length
  };
}

export default function DoctorConsultation() {
  const { user } = useAuth();
  const { patientId } = useParams(); // present when URL is /doctor-audio/:patientId
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [activeHistoricalConsultationId, setActiveHistoricalConsultationId] = useState(null);
  const [loadedConsultationDoctorId, setLoadedConsultationDoctorId] = useState(null);
  const [memoryRefreshKey, setMemoryRefreshKey] = useState(0);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [consultationData, setConsultationData] = useState({
    chiefComplaint: '',
    diagnosisProvisional: '',
    diagnosisNotes: '',
    developmentHistory: '',
    examination: '',
    testsRecommended: [],
    medications: [],
    doctorAdvice: [],
    followUpDays: '0',
    followUpValue: null,
    followUpUnit: null,
    followUpDate: null,
    followUpInstructions: '',
    followUpStatus: 'ACTIVE',
    voiceTranscript: '',
    aiAnalysis: null
  });
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState(null);
  const [language, setLanguage] = useState('en');
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingPatientDob, setIsSavingPatientDob] = useState(false);
  const [isConsultLoaded, setIsConsultLoaded] = useState(false);
  const [loadedConsultDraftKey, setLoadedConsultDraftKey] = useState(null);
  const [visitReports, setVisitReports] = useState([]);
  const [stagedVisitReports, setStagedVisitReports] = useState([]);
  const [pendingVisitReports, setPendingVisitReports] = useState([]);
  const consultDraftKey = selectedPatient?.id
    ? buildDraftKey('doctor_consultation', {
        user,
        entityId: activeHistoricalConsultationId
          ? `${selectedPatient.id}-visit-${activeHistoricalConsultationId}`
          : selectedPatient.id
      })
    : null;

  const { clearDraft: clearConsultDraft } = useFormDraftSync({
    draftKey: consultDraftKey,
    value: consultationData,
    enabled: Boolean(
      selectedPatient?.id &&
      isConsultLoaded &&
      consultDraftKey &&
      loadedConsultDraftKey === consultDraftKey
    ),
    excludeKeys: ['aiAnalysis'],
  });

  // Added by Qaisar: Real patient fetching state
  const [patients, setPatients] = useState([]);
  const [isLoadingPatients, setIsLoadingPatients] = useState(true);
  const [stats, setStats] = useState({ waiting: 0, completed: 0, scheduled: 0, total_today: 0 });
  const [hasLoadedTodayStats, setHasLoadedTodayStats] = useState(false);

  // State for the PDF Printing
  const [doctorProfile, setDoctorProfile] = useState(null);
  // Search for patient list (applies to both today & previous mode)
  const [patientSearch, setPatientSearch] = useState('');
  const debouncedPatientSearch = useDebounce(patientSearch, 350);
  const [pageSize, setPageSize] = useState(() => readStoredPageSize());
  const todayReqIdRef = useRef(0);
  const prevReqIdRef = useRef(0);
  const allAdminReqIdRef = useRef(0);

  const [todayPage, setTodayPage] = useState(1);
  const [todayTotalPages, setTodayTotalPages] = useState(1);
  const [todayTotal, setTodayTotal] = useState(0);

  // Previous patients — paginated
  const [viewMode, setViewMode] = useState('today'); // 'today' | 'previous' | 'allAdmin'
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [prevPatients, setPrevPatients] = useState([]);
  const [prevPage, setPrevPage] = useState(1);
  const [prevTotalPages, setPrevTotalPages] = useState(1);
  const [prevTotal, setPrevTotal] = useState(0);
  const [prevLoading, setPrevLoading] = useState(false);

  // All Clinic patients (Admin only) — paginated
  const [allAdminPatients, setAllAdminPatients] = useState([]);
  const [allAdminPage, setAllAdminPage] = useState(1);
  const [allAdminTotalPages, setAllAdminTotalPages] = useState(1);
  const [allAdminTotal, setAllAdminTotal] = useState(0);
  const [allAdminLoading, setAllAdminLoading] = useState(false);

  const handlePageSizeChange = useCallback((nextSize) => {
    if (!PAGE_SIZE_OPTIONS.includes(nextSize)) return;
    writeStoredPageSize(nextSize);
    setPageSize(nextSize);
    setTodayPage(1);
    setPrevPage(1);
    setAllAdminPage(1);
  }, []);

  // Keep the queue's default separate from the existing record-list filter.
  const [statusFilter, setStatusFilter] = useState(DEFAULT_TODAY_STATUS_FILTER);
  const [recordsStatusFilter, setRecordsStatusFilter] = useState('all');
  const activeStatusFilter = viewMode === 'today' ? statusFilter : recordsStatusFilter;
  const handleStatusFilterChange = (nextFilter) => {
    if (viewMode === 'today') {
      setStatusFilter(nextFilter);
    } else {
      setRecordsStatusFilter(nextFilter);
    }
  };

  // Floating help button
  const [showHelp, setShowHelp] = useState(false);
  const [isExtractingData, setIsExtractingData] = useState(false);
  const [isExtractingVoiceData, setIsExtractingVoiceData] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState(null);
  const [lastPrintedSnapshot, setLastPrintedSnapshot] = useState(null);
  const [baselinePaperSnapshot, setBaselinePaperSnapshot] = useState(null);

  // History Modal States
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [viewingConsultation, setViewingConsultation] = useState(null);
  const [isPediatricNeurology, setIsPediatricNeurology] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [highlightedPastVisitId, setHighlightedPastVisitId] = useState(null);
  const highlightTimerRef = useRef(null);
  const [printingPastVisitId, setPrintingPastVisitId] = useState(null);
  const [printingPastConsultation, setPrintingPastConsultation] = useState(null);

  const pastVisitsState = usePatientPastVisits(selectedPatient?.id, historyRefreshKey);

  const handleJumpToPastVisit = (visitId) => {
    const idStr = String(visitId || '').trim();
    if (!idStr) return;
    setHighlightedPastVisitId(idStr);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedPastVisitId(null);
    }, 2000);
    const el = document.getElementById(`past-visit-card-${idStr}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrintPastVisit = async (visit) => {
    const consultId = Number(visit?.id);
    if (!Number.isInteger(consultId) || consultId < 1) return;
    setPrintingPastVisitId(visit.id);
    try {
      const res = await consultationAPI.getConsultationById(consultId);
      const raw = res?.data || visit;
      const transformed = apiConsultationToFormData(raw);
      if (!transformed) {
        toast.error('Consultation data not found');
        return;
      }
      setPrintingPastConsultation({
        consultation: transformed,
        doctorProfile: {
          id: raw.doctor_id || selectedPatient?.doctor_id || null,
          name: raw.doctor_name || selectedPatient?.doctor_name || '',
          designation: raw.doctor_designation || '',
          degrees: Array.isArray(raw.doctor_degrees) ? raw.doctor_degrees : [],
          registration_number: raw.doctor_registration_number || '',
          signature: raw.doctor_signature || null,
        },
      });
      setIsPrintModalOpen(true);
    } catch (err) {
      console.error('Failed to load past visit for print:', err);
      toast.error('Failed to load consultation for printing');
    } finally {
      setPrintingPastVisitId(null);
    }
  };

  // Re-assign Doctor Modal & Patient Reports Reviewer Modal States
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showReportsModal, setShowReportsModal] = useState(false);

  // Read-only consultation safety checks:
  // When a doctor transfers/assigns a patient to another doctor:
  // - The assigning doctor can view patient details, reports, and history in read-only mode.
  // - Editing and saving remain locked until the receiving doctor saves/completes the consultation.
  // - The doctor can re-assign or recall the patient back anytime.
  const isAssignedToOtherDoctor = Boolean(
    selectedPatient?.doctor_id &&
    user?.id &&
    Number(selectedPatient.doctor_id) !== Number(user.id)
  );

  const isConsultationReadOnly = Boolean(
    isAssignedToOtherDoctor &&
    selectedPatient?.status !== 'completed'
  );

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
        console.debug('Failed to check clinic type in DoctorConsultation:', err);
      }
    };
    checkClinicType();
    return () => { isMounted = false; };
  }, []);

  // ─── Clinical Order Sets / Medicine Course Packages State ──────────────────
  const [packages, setPackages] = useState([]);
  const [dismissedPackageIds, setDismissedPackageIds] = useState([]);
  const [appliedPackageIds, setAppliedPackageIds] = useState([]);
  const [dismissedTopPopupPackageIds, setDismissedTopPopupPackageIds] = useState([]);
  const [pendingVoiceMeds, setPendingVoiceMeds] = useState([]);
  const [autoAddVoiceMedicines, setAutoAddVoiceMedicines] = useState(true);
  const [previewPackage, setPreviewPackage] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const fetchClinicPackages = async () => {
      try {
        const res = await clinicSettingsAPI.getPackages();
        if (isMounted && Array.isArray(res?.data)) {
          setPackages(res.data);
        }
      } catch (err) {
        console.debug('Failed to load clinic packages:', err);
      }
    };
    fetchClinicPackages();
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    setDismissedPackageIds([]);
    setAppliedPackageIds([]);
    setDismissedTopPopupPackageIds([]);
    setPendingVoiceMeds([]);
    setPreviewPackage(null);
  }, [selectedPatient?.id]);

  const patientAge = React.useMemo(() => {
    if (!selectedPatient) return null;
    if (selectedPatient.age !== undefined && selectedPatient.age !== null) return Number(selectedPatient.age);
    if (selectedPatient.date_of_birth) {
      const dob = new Date(selectedPatient.date_of_birth);
      const diffMs = Date.now() - dob.getTime();
      const ageDate = new Date(diffMs);
      return Math.abs(ageDate.getUTCFullYear() - 1970);
    }
    return null;
  }, [selectedPatient]);

  const checkAgeFit = useCallback((pkg) => {
    if (patientAge === null || patientAge === undefined) return { isMismatch: false, warning: null };
    
    if (pkg.target_age_group === 'PEDIATRIC' && patientAge > 12) {
      return {
        isMismatch: true,
        warning: `Age Alert: Patient is ${patientAge} yrs old, but this package is designed for Pediatric (<12 yrs). Check dosages.`
      };
    }

    if (pkg.target_age_group === 'ADULT' && patientAge < 12) {
      return {
        isMismatch: true,
        warning: `⚠️ Safety Alert: Patient is only ${patientAge} yrs old (Child), but package is designed for Adults (12+ yrs). Dosing adjustment is critical!`
      };
    }

    if (pkg.min_age !== undefined && pkg.max_age !== undefined && (pkg.min_age > 0 || pkg.max_age < 120)) {
      if (patientAge < pkg.min_age || patientAge > pkg.max_age) {
        return {
          isMismatch: true,
          warning: `⚠️ Age Alert: Patient is ${patientAge} yrs old, outside package range (${pkg.min_age}-${pkg.max_age} yrs).`
        };
      }
    }

    return { isMismatch: false, warning: null };
  }, [patientAge]);

  const matchedPackages = React.useMemo(() => {
    const rawDiag = (consultationData.diagnosisProvisional || '').toLowerCase().trim();
    if (!rawDiag || rawDiag.length < 2) return [];

    return packages.filter(pkg => {
      if (dismissedPackageIds.includes(pkg.id) || appliedPackageIds.includes(pkg.id)) return false;

      const keywords = (pkg.disease_keywords || '')
        .split(',')
        .map(k => k.trim().toLowerCase())
        .filter(k => k.length >= 2);

      const pkgName = (pkg.package_name || '').toLowerCase();

      const hasKeywordMatch = keywords.some(kw => rawDiag.includes(kw) || (rawDiag.length >= 3 && kw.includes(rawDiag)));
      const hasNameMatch = rawDiag.length >= 3 && (pkgName.includes(rawDiag) || rawDiag.includes(pkgName));

      return hasKeywordMatch || hasNameMatch;
    });
  }, [consultationData.diagnosisProvisional, packages, dismissedPackageIds, appliedPackageIds]);

  const topMatchedPackage = matchedPackages.length > 0 ? matchedPackages[0] : null;

  // Real-time calculation of smart merge preview for the top matched package (medicines + tests)
  const topMergePreview = React.useMemo(() => {
    if (!topMatchedPackage) return null;
    const dictMedsSource = pendingVoiceMeds.length > 0
      ? pendingVoiceMeds
      : (consultationData.medications || []);
    const medRes = mergeMedicinesWithConflictResolution(topMatchedPackage.medicines || [], dictMedsSource);
    const testRes = mergeTestsWithConflictResolution(topMatchedPackage.tests || [], consultationData.testsRecommended || []);
    return {
      meds: medRes,
      tests: testRes,
      totalDuplicatesRemoved: medRes.overlappingCount + testRes.overlappingCount
    };
  }, [topMatchedPackage, pendingVoiceMeds, consultationData.medications, consultationData.testsRecommended]);

  // Dismiss ONLY the top pop-up banner; does not cancel or hide the suggestion below!
  const handleDismissTopPopupOnly = useCallback((pkgId) => {
    setDismissedTopPopupPackageIds(prev => [...prev, pkgId]);
    if (pendingVoiceMeds.length > 0 && autoAddVoiceMedicines) {
      setConsultationData(prev => ({
        ...prev,
        medications: pendingVoiceMeds
      }));
      setPendingVoiceMeds([]);
    }
  }, [pendingVoiceMeds, autoAddVoiceMedicines]);

  // Keep and apply the voice-dictated medicines instead of the package
  const handleKeepDictatedMeds = useCallback(() => {
    if (topMatchedPackage) {
      setDismissedTopPopupPackageIds(prev => [...prev, topMatchedPackage.id]);
    }
    if (pendingVoiceMeds.length > 0) {
      setConsultationData(prev => ({
        ...prev,
        medications: pendingVoiceMeds
      }));
      setPendingVoiceMeds([]);
      toast.success(`Applied ${pendingVoiceMeds.length} voice-dictated medicines.`);
    } else {
      toast('Kept current dictated medicines in prescription.', { icon: '💊' });
    }
  }, [topMatchedPackage, pendingVoiceMeds]);

  // Apply standardized clinical package course with complete conflict resolution
  const handleApplyPackage = useCallback((pkg) => {
    const dictMedsSource = pendingVoiceMeds.length > 0
      ? pendingVoiceMeds
      : (consultationData.medications || []);

    const medMergeResult = mergeMedicinesWithConflictResolution(pkg.medicines || [], dictMedsSource);
    const currentTestsSource = consultationData.testsRecommended || [];
    const testMergeResult = mergeTestsWithConflictResolution(pkg.tests || [], currentTestsSource);

    let updatedAdvice = consultationData.doctorAdvice || [];
    if (pkg.doctor_advice && pkg.doctor_advice.trim()) {
      const adviceExists = updatedAdvice.some(a => (a.text || '').toLowerCase() === pkg.doctor_advice.trim().toLowerCase());
      if (!adviceExists) {
        updatedAdvice = [
          ...updatedAdvice,
          {
            id: `adv_pkg_${Date.now()}`,
            text: pkg.doctor_advice.trim(),
            status: 'ACTIVE',
            isSaved: false
          }
        ];
      }
    }

    setConsultationData(prev => ({
      ...prev,
      medications: medMergeResult.merged,
      testsRecommended: testMergeResult.merged,
      doctorAdvice: updatedAdvice,
      followUpDays: pkg.follow_up_days || prev.followUpDays
    }));

    setAppliedPackageIds(prev => [...prev, pkg.id]);
    setDismissedTopPopupPackageIds(prev => [...prev, pkg.id]);
    setPreviewPackage(null);
    setPendingVoiceMeds([]);

    let toastMsg = `Applied Course "${pkg.package_name}": ${medMergeResult.merged.length} medicines, ${testMergeResult.merged.length} tests added`;
    const totalDuplicates = medMergeResult.overlappingCount + testMergeResult.overlappingCount;
    if (totalDuplicates > 0) {
      toastMsg += ` (removed ${totalDuplicates} duplicates)`;
    }
    toast.success(toastMsg, { duration: 4500 });
  }, [consultationData, pendingVoiceMeds]);

  const handleDismissPackage = useCallback((pkgId) => {
    setDismissedPackageIds(prev => [...prev, pkgId]);
    setDismissedTopPopupPackageIds(prev => [...prev, pkgId]);
    setPreviewPackage(prev => prev?.id === pkgId ? null : prev);
  }, []);
  // Ref to always access latest transcript inside stale closures (e.g. speech recognition callbacks)
  const transcriptRef = React.useRef('');
  // Ref to always call the latest handleSave (avoids stale closure from speech recognition setup)
  const saveRef = React.useRef(null);
  // Ref to always access the latest selectedPatient (avoids stale closure in voice save command)
  const selectedPatientRef = React.useRef(null);
  // Ref to track isListening inside onend / onerror (avoids stale closure)
  const isListeningRef = React.useRef(false);
  // Ref to access recognition instance inside keydown handler (avoids stale closure)
  const recognitionRef = React.useRef(null);
  // Ref to prevent infinite error loops in Safari
  const errorShownRef = React.useRef(false);
  // Ref to track whether the consultation was saved — used to decide whether to revert status on back
  const consultationSavedRef = React.useRef(false);
  // Ref to store patient's status BEFORE it was set to 'in progress' so we can revert to the exact original
  const prevPatientStatusRef = React.useRef(null);

  // Keep transcriptRef in sync whenever voiceTranscript state changes (including pre-filled data)
  useEffect(() => {
    transcriptRef.current = consultationData.voiceTranscript;
  }, [consultationData.voiceTranscript]);

  // Keep selectedPatientRef in sync whenever selectedPatient changes
  useEffect(() => {
    selectedPatientRef.current = selectedPatient;
  }, [selectedPatient]);

  // STATUS LIFECYCLE: revert patient status when leaving a patient without saving.
  // This fires for ALL navigation: explicit back button, browser back, switching patients, etc.
  useEffect(() => {
    return () => {
      // If there is no patientID in the URL during this cleanup, it means we are just unmounting the LIST view
      // We only want to revert if we are unmounting an active consultation view.
      if (!patientId) return;

      const patient = selectedPatientRef.current;
      if (!patient) return;

      // Determine the correct revert status so we don't accidentally push them to 'hold'
      let revertStatus = prevPatientStatusRef.current || location.state?.prevStatus;

      if (!revertStatus) {
        // If we truly lost the state (e.g. user refreshed the page while viewing /doctor-audio/id)
        // we shouldn't guess 'hold' for previous patients, because they might be 'in' the current queue.
        // It's safer to just let the backend keep their last known explicit status if we don't know it.
        const isToday = patient.created_at
          ? new Date(patient.created_at).toDateString() === new Date().toDateString()
          : true;
        revertStatus = isToday ? 'in' : null; // do NOT fallback to hold. It breaks old patients in the queue.
      }

      // Only revert if we know what to revert to
      if (revertStatus && revertStatus !== 'completed' && revertStatus !== 'cancelled' && revertStatus !== 'historical' && patient.status !== 'completed' && patient.status !== 'historical' && !consultationSavedRef.current) {
        // fire-and-forget — can't await inside useEffect cleanup
        patientAPI.updateStatus(patient.id, revertStatus).catch(() => { });
      }
    };
    // Re-registers cleanup every time patientId changes so the correct patient is reverted
  }, [patientId, location.state]);

  // Fetch Doctor Profile for printing PDFs
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await doctorProfileAPI.getProfile();
        if (res?.success && res?.data) {
          setDoctorProfile(res.data);
        }
      } catch (err) {
        console.error('Could not fetch doctor profile for printing:', err);
      }
    };
    fetchProfile();
  }, []);

  // Keep isListeningRef in sync so callbacks always see the latest value
  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  // Keep recognitionRef in sync with recognition state
  useEffect(() => {
    recognitionRef.current = recognition;
  }, [recognition]);

  // Auto-migration intentionally removed to allow manual 'in' overrides from previous days

  // URL-driven patient load: when /doctor-audio/:patientId is visited directly or back-navigated to
  useEffect(() => {
    if (!patientId) {
      // No patientId in URL — show patient list, stop mic
      setSelectedPatient(null);
      setActiveHistoricalConsultationId(null);
      setVisitReports([]);
      setStagedVisitReports([]);
      setPendingVisitReports([]);
      if (isListeningRef.current) {
        recognitionRef.current?.stop();
        isListeningRef.current = false;
        setIsListening(false);
      }
      // Re-fetch patient lists so status badges are up-to-date immediately (no manual refresh needed)
      fetchTodayPage(todayPage);
      if (viewMode === 'previous') fetchPrevPage(prevPage);
      return;
    }
    const routeConsultationId = Number(location.state?.editingConsultationId);
    setActiveHistoricalConsultationId(
      Number.isInteger(routeConsultationId) && routeConsultationId > 0 ? routeConsultationId : null
    );
    // patientId present: fetch patient from backend and show consultation form
    const loadPatient = async () => {
      try {
        const res = await patientAPI.getPatientById(patientId);
        const patient = res?.data?.data || res?.data || res;
        if (patient?.id || patient?.name) {
          setSelectedPatient(patient);
          setVisitReports(Array.isArray(patient.reports) ? patient.reports : []);
          setStagedVisitReports([]);
          setPendingVisitReports([]);
          errorShownRef.current = false;
        } else {
          toast.error('Patient not found.');
          navigate('/doctor-audio', { replace: true });
        }
      } catch {
        toast.error('Could not load patient.');
        navigate('/doctor-audio', { replace: true });
      }
    };
    loadPatient();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId, location.state?.editingConsultationId]);

  // Space bar toggles mic on/off (only when a patient is selected and not typing in a field)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code !== 'Space') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;
      // Use refs — they always hold the latest values, no stale closure issue
      if (!selectedPatientRef.current) return;
      e.preventDefault();
      if (isListeningRef.current) {
        // Stop mic
        recognitionRef.current?.stop();
        setIsListening(false);
      } else {
        // Start mic
        try { recognitionRef.current?.start(); } catch (err) {
          console.debug('Mic start failed:', err);
        }
        setIsListening(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Fetch today's patients — paginated with shared pageSize & stale-response guard
  const fetchTodayPage = useCallback(async (page, status = statusFilter, { silent = false } = {}) => {
    const reqId = ++todayReqIdRef.current;
    const hasSearch = Boolean(String(debouncedPatientSearch || '').trim());
    const hasDateFilter = Boolean(fromDate || toDate);
    try {
      if (!silent) setIsLoadingPatients(true);
      const res = await patientAPI.getAllPatients({
        todayOnly: (hasDateFilter || hasSearch) ? undefined : true,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        limit: pageSize,
        search: debouncedPatientSearch || undefined,
        status: (hasSearch || status === 'all') ? undefined : status
      });
      if (reqId !== todayReqIdRef.current) return;
      const fetched = res?.data?.patients || [];
      const total = res?.data?.pagination?.total || 0;
      setPatients(fetched);
      setTodayTotal(total);
      setTodayTotalPages(Math.max(1, Math.ceil(total / pageSize)));
      if (res?.data?.stats) {
        setStats(res.data.stats);
        setHasLoadedTodayStats(true);
      }
    } catch {
      if (reqId !== todayReqIdRef.current) return;
      if (!silent) toast.error('[API-PAT-NETWORK-ERR] Could not load today\'s patients.');
    } finally {
      if (!silent && reqId === todayReqIdRef.current) setIsLoadingPatients(false);
    }
  }, [debouncedPatientSearch, statusFilter, pageSize, fromDate, toDate]);

  useEffect(() => { fetchTodayPage(todayPage); }, [todayPage, fetchTodayPage, statusFilter]);
  // Silent 10s live polling on Today's Queue list so doctor sees new patients, doctor reassignments, & appointment date changes live
  useEffect(() => {
    if (patientId || viewMode !== 'today') return;
    const intervalId = setInterval(() => {
      fetchTodayPage(todayPage, statusFilter, { silent: true });
    }, 10000);
    return () => clearInterval(intervalId);
  }, [patientId, viewMode, todayPage, statusFilter, fetchTodayPage]);
  // Reset to page 1 when search, status, or date filter changes (today mode)
  useEffect(() => { setTodayPage(1); }, [debouncedPatientSearch, statusFilter, fromDate, toDate]);

  // Fetch previous patients — paginated with shared pageSize & stale-response guard
  const fetchPrevPage = useCallback(async (page, status = recordsStatusFilter) => {
    const reqId = ++prevReqIdRef.current;
    const hasSearch = Boolean(String(debouncedPatientSearch || '').trim());
    const hasDateFilter = Boolean(fromDate || toDate);
    setPrevLoading(true);
    try {
      const res = await patientAPI.getAllPatients({
        todayOnly: (hasDateFilter || hasSearch) ? undefined : false,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        limit: pageSize,
        search: debouncedPatientSearch || undefined,
        status: (hasSearch || status === 'all') ? undefined : status
      });
      if (reqId !== prevReqIdRef.current) return;
      const fetched = res?.data?.patients || [];
      const total = res?.data?.pagination?.total || 0;
      setPrevPatients(fetched);
      setPrevTotal(total);
      setPrevTotalPages(Math.max(1, Math.ceil(total / pageSize)));
    } catch {
      // silently ignore
    } finally {
      if (reqId === prevReqIdRef.current) setPrevLoading(false);
    }
  }, [debouncedPatientSearch, recordsStatusFilter, pageSize, fromDate, toDate]);

  // Load previous patients when switching to that mode or page/filter changes
  useEffect(() => {
    if (viewMode === 'previous') {
      fetchPrevPage(prevPage);
    }
  }, [viewMode, prevPage, fetchPrevPage, recordsStatusFilter]);
  // Reset to page 1 when search, status, or date filter changes (previous mode)
  useEffect(() => { if (viewMode === 'previous') setPrevPage(1); }, [debouncedPatientSearch, viewMode, recordsStatusFilter, fromDate, toDate]);

  // Fetch ALL clinic patients (Admin only) — paginated with shared pageSize & stale-response guard
  const fetchAllAdminPage = useCallback(async (page, status = recordsStatusFilter) => {
    const reqId = ++allAdminReqIdRef.current;
    setAllAdminLoading(true);
    try {
      const res = await patientAPI.getAllPatientsAdmin({
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        limit: pageSize,
        search: debouncedPatientSearch || undefined,
        status: status === 'all' ? undefined : status
      });
      if (reqId !== allAdminReqIdRef.current) return;
      const fetched = res?.data?.patients || [];
      const total = res?.data?.pagination?.total || 0;
      setAllAdminPatients(fetched);
      setAllAdminTotal(total);
      setAllAdminTotalPages(Math.max(1, Math.ceil(total / pageSize)));
    } catch {
      if (reqId !== allAdminReqIdRef.current) return;
      toast.error('Could not load all clinic patients.');
    } finally {
      if (reqId === allAdminReqIdRef.current) setAllAdminLoading(false);
    }
  }, [debouncedPatientSearch, recordsStatusFilter, pageSize, fromDate, toDate]);

  // Load all-admin patients when switching to that mode or page/filter changes
  useEffect(() => {
    if (viewMode === 'allAdmin') {
      fetchAllAdminPage(allAdminPage);
    }
  }, [viewMode, allAdminPage, fetchAllAdminPage, recordsStatusFilter]);
  // Reset to page 1 when search, status, or date filter changes (allAdmin mode)
  useEffect(() => { if (viewMode === 'allAdmin') setAllAdminPage(1); }, [debouncedPatientSearch, viewMode, recordsStatusFilter, fromDate, toDate]);

  // Initialize speech recognition
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = true;
      recognitionInstance.interimResults = true;
      // Set language — critical for accurate speech-to-text
      recognitionInstance.lang = language === 'hindi' ? 'hi-IN' : 'en-US';

      recognitionInstance.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setConsultationData(prev => {
            const newTranscript = prev.voiceTranscript + ' ' + finalTranscript;
            transcriptRef.current = newTranscript; // keep ref in sync
            return { ...prev, voiceTranscript: newTranscript };
          });
          processVoiceCommand(finalTranscript);
        }
      };

      recognitionInstance.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        // Silently ignore non-critical errors
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        // SAFARI FIX: Safari fires onerror → onend → restart → onerror in an infinite loop.
        // errorShownRef ensures we only show ONE toast per error session.
        // Chrome fires onerror exactly once, so this ref never blocks anything in Chrome.
        if (errorShownRef.current) return;
        errorShownRef.current = true;

        // Stop listening so onend does NOT restart the recognition (kills the loop)
        isListeningRef.current = false;
        setIsListening(false);

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          toast.error('🎤 Microphone access denied. Please allow microphone permission in your browser and refresh the page.', { duration: 3000, id: 'mic-error' });
        } else if (event.error === 'audio-capture') {
          toast.error('🎤 No microphone found. Please connect a microphone and try again.', { duration: 3000, id: 'mic-error' });
        } else {
          toast.error('Voice recognition stopped. Please try again.', { duration: 3000, id: 'mic-error' });
        }
      };

      recognitionInstance.onend = () => {
        // Use ref to avoid stale closure — isListening may have changed
        if (isListeningRef.current) {
          try { recognitionInstance.start(); } catch (err) {
            console.debug('Recognition restart failed:', err);
          }
        }
      };

      setRecognition(recognitionInstance);

      // CLEANUP: stop recognition when component unmounts or language changes.
      // Without this, the browser keeps the mic locked and the next page can't start recognition.
      return () => {
        isListeningRef.current = false;
        try { recognitionInstance.stop(); } catch (err) {
          console.debug('Cleanup stop failed:', err);
        }
      };
    }
    // Only re-create recognition when language changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  // Removed mockPatients list — now dynamically fetching from API

  // eslint-disable-next-line no-unused-vars
  const selectLanguage = (lang) => {
    setLanguage(lang);
    // Use recognitionRef to avoid stale closure — recognition state may lag behind
    if (recognitionRef.current) {
      recognitionRef.current.lang = lang === 'hindi' ? 'hi-IN' : 'en-US';
    }
  };

  const toggleListening = () => {
    if (!selectedPatient) {
      toast.error('[DOC-MISSING-PATIENT] Please select a patient first!', { duration: 3000 });
      return;
    }
    if (!recognition) {
      toast.error('[SYS-SPEECH-UNSUPPORTED] Your browser does not support Voice Recognition. Please use Chrome or Edge.', { duration: 3000 });
      return;
    }

    if (isListening) {
      recognition.stop();
      setIsListening(false);
    } else {
      // Reset error flag so a fresh session can show errors if needed
      errorShownRef.current = false;
      recognition.start();
      setIsListening(true);
    }

  };

  const processVoiceCommand = async (text) => {
    const lowerText = text.toLowerCase();

    // Extract Medical Data command
    if (
      lowerText.includes('extract medical data') ||
      lowerText.includes('extract data') ||
      lowerText.includes('analyse') ||
      lowerText.includes('analyze') ||
      lowerText.includes('डेटा निकालो')
    ) {
      // Use transcriptRef to get the latest accumulated transcript (avoids stale closure)
      const transcript = transcriptRef.current.trim();
      if (transcript) {
        setIsExtractingData(true);
        toast.loading('Extracting medical data from voice...', { id: 'ai-extract' });
        try {
          const extractedData = await aiExtractionService.extractMedicalData(transcript, language, {
            patientName: selectedPatient?.name,
            doctorName: doctorProfile?.name || user?.name
          });
          updateConsultationData('aiAnalysis', extractedData);
          toast.success('AI data extracted!', { id: 'ai-extract' });
        } catch (err) {
          const serverMsg = err?.response?.data?.message || err?.message || 'Failed to extract medical data.';
          toast.error(`AI Error: ${serverMsg}`, { id: 'ai-extract', duration: 6000 });
        } finally {
          setIsExtractingData(false);
        }
      } else {
        toast.error('Please speak some content first before extracting.', { id: 'ai-extract' });
      }
      return; // don't fall through to save
    }

    // Save / Submit command — use saveRef to avoid stale closure
    if (
      lowerText.includes('save') ||
      lowerText.includes('submit') ||
      lowerText.includes('सेव') ||
      lowerText.includes('जमा करो')
    ) {
      saveRef.current?.();
    }

    // Print command
    if (lowerText.includes('print') || lowerText.includes('प्रिंट')) {
      handlePrint();
    }

    // Development History command
    if (
      lowerText.includes('development history') ||
      lowerText.includes('developmental history') ||
      lowerText.includes('विकास का इतिहास')
    ) {
      const match = text.match(/(?:development(?:al)?\s*history\s*(?:is|:)?|विकास का इतिहास\s*(?:है|:)?)\s*(.*)/i);
      if (match && match[1]?.trim()) {
        const val = match[1].trim();
        setConsultationData(prev => ({
          ...prev,
          developmentHistory: prev.developmentHistory ? `${prev.developmentHistory}\n${val}` : val
        }));
        toast.success('Development History updated from voice');
      }
    }

    // Examination command
    if (
      lowerText.includes('examination') ||
      lowerText.includes('परीक्षण') ||
      lowerText.includes('जांच')
    ) {
      const match = text.match(/(?:examination\s*(?:is|:)?|परीक्षण\s*(?:है|:)?|जांच\s*(?:है|:)?)\s*(.*)/i);
      if (match && match[1]?.trim()) {
        const val = match[1].trim();
        setConsultationData(prev => ({
          ...prev,
          examination: prev.examination ? `${prev.examination}\n${val}` : val
        }));
        toast.success('Examination updated from voice');
      }
    }

    // Clear command
    if (lowerText.includes('clear all') || lowerText.includes('सब मिटाओ')) {
      setConsultationData({
        chiefComplaint: '',
        diagnosisProvisional: '',
        diagnosisNotes: '',
        developmentHistory: '',
        examination: '',
        testsRecommended: [],
        medications: [],
        doctorAdvice: [],
        followUpDays: '0',
        followUpValue: null,
        followUpUnit: null,
        followUpDate: null,
        followUpInstructions: '',
        followUpStatus: 'ACTIVE',
        voiceTranscript: '',
        aiAnalysis: null
      });
    }
  };

  const emptyConsultation = {
    chiefComplaint: '',
    diagnosisProvisional: '',
    diagnosisNotes: '',
    developmentHistory: '',
    examination: '',
    testsRecommended: [],
    medications: [],
    doctorAdvice: [],
    followUpDays: '0',
    followUpValue: null,
    followUpUnit: null,
    followUpDate: null,
    followUpInstructions: '',
    followUpStatus: 'ACTIVE',
    voiceTranscript: '',
    aiAnalysis: null
  };

  // Normalize any timing format to the array format ['morning', 'night', ...]
  // Preserves intentionally empty timing as [] instead of forcing ['morning'].
  const normalizeTiming = (raw) => {
    const VALID = ['morning', 'afternoon', 'evening', 'night'];
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map(v => String(v).toLowerCase().trim()).filter(v => VALID.includes(v));
    }
    if (typeof raw === 'object') {
      return VALID.filter(k => Boolean(raw[k]));
    }
    if (typeof raw === 'string') {
      const lower = raw.toLowerCase().trim();
      if (!lower) return [];
      return VALID.filter(t => lower.includes(t));
    }
    return [];
  };

  // Load patient's consultation data when selectedPatient changes (covers both navigation and page reloads)
  useEffect(() => {
    const activeDraftKey = consultDraftKey;
    const loadConsultationData = async () => {
      if (!selectedPatient?.id) {
        setIsConsultLoaded(false);
        setLoadedConsultDraftKey(null);
        setLoadedConsultationDoctorId(null);
        return;
      }
      setIsConsultLoaded(false);
      setLoadedConsultDraftKey(null);

      try {
        const res = activeHistoricalConsultationId
          ? await consultationAPI.getConsultationById(activeHistoricalConsultationId)
          : await consultationAPI.getLatestConsultation(selectedPatient.id);
        const c = (res?.success && res?.data) ? res.data : {};
        setLoadedConsultationDoctorId(c?.doctor_id || null);
        if (activeHistoricalConsultationId && Number(c.patient_id) !== Number(selectedPatient.id)) {
          throw new Error('Selected consultation does not belong to this patient.');
        }
        const draftEntry = readFormDraftEntry(activeDraftKey);
        const serverTimestampRaw = c?.id ? (c.updated_at || c.created_at || null) : null;
        const serverMoment = serverTimestampRaw ? toMomentIST(serverTimestampRaw) : null;
        const serverUpdatedAtMs = serverMoment ? serverMoment.valueOf() : null;
        const draftResolution = resolveFormDraftConflict(draftEntry, serverUpdatedAtMs);
        if (draftResolution.conflictSkipped && activeDraftKey) {
          removeFormDraft(activeDraftKey);
        }
        const draft = draftResolution.shouldRestore ? draftResolution.data : null;
        const bh = (() => {
          if (!selectedPatient?.birth_history) return {};
          if (typeof selectedPatient.birth_history === 'string') {
            try { return JSON.parse(selectedPatient.birth_history); } catch (e) { return {}; }
          }
          return typeof selectedPatient.birth_history === 'object' ? selectedPatient.birth_history : {};
        })();

        // Resolve diagnosis, notes, history and examination
        const resolvedDiagnosis = c.diagnosis_provisional || bh.diagnosis || '';
        const resolvedDiagnosisNotes = c.diagnosis_notes || bh.doctor_notes || '';
        const resolvedHistory = c.history || selectedPatient.history || bh.history || '';
        const resolvedDevHistory = c.development_history || bh.developmental_milestones || bh.milestones || '';
        const resolvedExam = c.examination || bh.examination || bh.neuro_notes || selectedPatient.examination || '';

        // Resolve medications
        let resolvedMeds = [];
        const rawMeds = (() => {
          let m = c.medications;
          if (typeof m === 'string') {
            try { m = JSON.parse(m); } catch(e) {}
          }
          if (Array.isArray(m) && m.length > 0) return m;

          let bhm = bh.medications || selectedPatient.medications;
          if (typeof bhm === 'string') {
            try { bhm = JSON.parse(bhm); } catch(e) {}
          }
          if (Array.isArray(bhm) && bhm.length > 0) return bhm;
          return null;
        })();

        if (rawMeds && rawMeds.length > 0) {
          resolvedMeds = rawMeds.map((med, idx) => {
            // [DOSE-UNIT] [DOSE-UNIT-2] Preserve all saved medicine fields and normalize foodRelation/duration/dosage
            const rawFood = String(med.foodRelation ?? '').trim();
            const lowerFood = rawFood.toLowerCase();
            const foodRel = med.foodRelation === ''
              ? ''
              : ['beforeFood', 'afterFood', 'withFood', 'noRelation'].includes(rawFood)
                ? rawFood
                : lowerFood.includes('before')
                  ? 'beforeFood'
                  : lowerFood.includes('with')
                    ? 'withFood'
                    : (lowerFood.includes('no') || lowerFood.includes('any'))
                      ? 'noRelation'
                      : 'afterFood';
            return {
              ...med,
              id: med.id || `med_${Date.now()}_${idx}`,
              name: med.name || med.medicine_name || '',
              dosage: med.dosage ?? '',
              timing: normalizeTiming(med.timing),
              duration: med.duration ?? '',
              foodRelation: foodRel,
              instructions: med.instructions || '',
              status: med.status || 'ACTIVE',
              display_order: typeof med.display_order === 'number' ? med.display_order : (idx + 1),
              isSaved: true
            };
          });
        } else if (bh.medications_history || selectedPatient.medications_history) {
          const medText = bh.medications_history || selectedPatient.medications_history;
          const lines = String(medText).split('\n').map(l => l.trim()).filter(Boolean);
          resolvedMeds = lines.map((line, idx) => {
            const parts = line.split(' · ').map(p => p.trim());
            const name = parts[0] || '';
            const dosage = parts[1] || '';
            const timingRaw = parts[2] ? parts[2].replace(/[()]/g, '') : '';
            const foodRaw = parts[3] || '';
            const duration = parts[4] || '';
            const instr = parts[5] ? parts[5].replace(/[[\]]/g, '') : '';
            return {
              id: `med_hist_${idx}`,
              name,
              dosage,
              timing: normalizeTiming(timingRaw),
              duration,
              foodRelation: !foodRaw ? '' : (foodRaw.toLowerCase().includes('before') ? 'beforeFood' : 'afterFood'),
              instructions: instr,
              status: 'ACTIVE',
              display_order: idx + 1,
              isSaved: true
            };
          });
        }

        // Resolve recommended tests
        const rawTests = (() => {
          let t = c.tests_recommended;
          if (typeof t === 'string') {
            try { t = JSON.parse(t); } catch(e) {}
          }
          if (Array.isArray(t) && t.length > 0) return t;

          let bht = bh.tests_recommended || selectedPatient.tests_recommended;
          if (typeof bht === 'string') {
            try { bht = JSON.parse(bht); } catch(e) {}
          }
          if (Array.isArray(bht) && bht.length > 0) return bht;
          return [];
        })();

        const resolvedTests = rawTests.map((t, idx) => {
          const testName = typeof t === 'string' ? t : (t.name || t.test_name || '');
          const category = typeof t === 'object' && t?.category ? t.category : 'General';
          const urgency = typeof t === 'object' && t?.urgency ? t.urgency : 'routine';
          const instructions = typeof t === 'object' && t?.instructions ? t.instructions : '';
          return {
            id: (typeof t === 'object' && t?.id) ? t.id : `test_saved_${idx + 1}`,
            name: testName,
            category,
            urgency,
            instructions,
            status: (typeof t === 'object' && t?.status) ? t.status : 'ACTIVE',
            display_order: typeof t?.display_order === 'number' ? t.display_order : (idx + 1),
            isSaved: true
          };
        });

        // Resolve doctor advice
        const resolvedAdvice = Array.isArray(c.doctor_advice) && c.doctor_advice.length > 0
          ? c.doctor_advice.map((adv, idx) => ({
              id: adv.id || `adv_saved_${idx}`,
              text: typeof adv === 'string' ? adv : (adv.text || ''),
              status: adv.status || 'ACTIVE',
              isSaved: true
            }))
          : (c.doctor_advice
              ? [{ id: 'adv_init_0', text: String(c.doctor_advice), status: 'ACTIVE', isSaved: true }]
              : (bh.doctor_notes ? [{ id: 'adv_init_bh', text: String(bh.doctor_notes), status: 'ACTIVE', isSaved: true }] : []));

        // Resolve Vitals and sync into selectedPatient state so the sticky patient header displays them immediately
        let parsedConsultVitals = {};
        if (typeof c.vitals === 'string') {
          try { parsedConsultVitals = JSON.parse(c.vitals); } catch(e) {}
        } else if (typeof c.vitals === 'object' && c.vitals !== null) {
          parsedConsultVitals = c.vitals;
        }
        const parsedBhVitals = bh?.vitals || {};

        setSelectedPatient(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            weight: prev.weight || parsedConsultVitals.weight || parsedBhVitals.weight || prev.vitals?.weight || null,
            bp: prev.bp || parsedConsultVitals.bp || parsedBhVitals.bp || prev.vitals?.bp || null,
            temperature: prev.temperature || parsedConsultVitals.temperature || parsedBhVitals.temperature || prev.vitals?.temperature || null,
            pulse_rate: prev.pulse_rate || parsedConsultVitals.pulse_rate || parsedBhVitals.pulse_rate || prev.vitals?.pulse_rate || null,
            spo2: prev.spo2 || parsedConsultVitals.spo2 || parsedBhVitals.spo2 || prev.vitals?.spo2 || null,
            sugar: prev.sugar || parsedConsultVitals.sugar || parsedBhVitals.sugar || prev.vitals?.sugar || null,
            height: prev.height || parsedConsultVitals.height || parsedBhVitals.height || prev.vitals?.height || null,
            head_circumference_cm: prev.head_circumference_cm || parsedConsultVitals.head_circumference_cm || parsedBhVitals.head_circumference_cm || null
          };
        });

        const hasAnyData = resolvedDiagnosis || resolvedDiagnosisNotes || resolvedHistory || resolvedDevHistory || resolvedExam || resolvedMeds.length > 0 || resolvedTests.length > 0 || (res?.success && res?.data);

        const resolvedChiefComplaint = c.chief_complaint || selectedPatient.chief_complaint || '';
        const resolvedFollowUpRaw = c.follow_up_days;
        const resolvedFollowUpDays =
          resolvedFollowUpRaw !== undefined && resolvedFollowUpRaw !== null && String(resolvedFollowUpRaw).trim() !== ''
            ? String(resolvedFollowUpRaw).trim()
            : '0';
        const resolvedFollowUpValue =
          c.follow_up_value !== undefined && c.follow_up_value !== null && Number(c.follow_up_value) > 0
            ? Number(c.follow_up_value)
            : null;
        const resolvedFollowUpUnit =
          resolvedFollowUpValue && ['days', 'weeks', 'months'].includes(String(c.follow_up_unit || '').toLowerCase())
            ? String(c.follow_up_unit).toLowerCase()
            : null;
        const resolvedFollowUpDate = c.follow_up_date ? String(c.follow_up_date).slice(0, 10) : null;
        const hasNonZeroFollowUp = Boolean(resolvedFollowUpValue && resolvedFollowUpUnit) || resolvedFollowUpDays !== '0';

        if (hasAnyData) {
          const loadedState = {
            chiefComplaint: resolvedChiefComplaint,
            diagnosisProvisional: resolvedDiagnosis,
            diagnosisNotes: resolvedDiagnosisNotes,
            history: resolvedHistory,
            developmentHistory: resolvedDevHistory,
            examination: resolvedExam,
            testsRecommended: resolvedTests,
            medications: resolvedMeds,
            doctorAdvice: resolvedAdvice,
            followUpDays: resolvedFollowUpDays,
            followUpValue: resolvedFollowUpValue,
            followUpUnit: resolvedFollowUpUnit,
            followUpDate: resolvedFollowUpDate,
            followUpInstructions: c.follow_up_instructions || '',
            followUpStatus: c.follow_up_status || 'ACTIVE',
            followUpIsSaved: !!(c.follow_up_instructions || hasNonZeroFollowUp),
            voiceTranscript: c.voice_transcript || '',
            aiAnalysis: null
          };
          const baseLoadedState = loadedState;
          // Baseline snapshots when loaded from DB (kept pure for same-paper diffing)
          const snap = buildPrintSnapshot(baseLoadedState);
          setInitialSnapshot(snap);
          setLastPrintedSnapshot(snap);
          setBaselinePaperSnapshot(snap);

          if (draft) {
            setConsultationData({ ...baseLoadedState, ...draft, aiAnalysis: null });
            toast.success('Unsaved consultation draft restored!', { id: 'api-load' });
          } else {
            setConsultationData(baseLoadedState);
            if (draftResolution.conflictSkipped) {
              toast('Loaded newer saved consultation from server (older local draft skipped).', {
                id: 'api-load',
                icon: 'ℹ️',
              });
            } else {
              toast.success('Previous consultation loaded!', { id: 'api-load' });
            }
          }
        } else {
          const baseEmpty = { ...emptyConsultation, chiefComplaint: resolvedChiefComplaint };
          setConsultationData(draft ? { ...baseEmpty, ...draft, aiAnalysis: null } : baseEmpty);
          setInitialSnapshot(null);
          setLastPrintedSnapshot(null);
          setBaselinePaperSnapshot(null);
          if (draft) {
            toast.success('Unsaved consultation draft restored!', { id: 'api-load' });
          }
        }
      } catch (err) {
        console.error('Error loading consultation data:', err);
        const baseFallback = { ...emptyConsultation, chiefComplaint: selectedPatient?.chief_complaint || '' };
        const draft = readFormDraft(activeDraftKey);
        setConsultationData(draft ? { ...baseFallback, ...draft, aiAnalysis: null } : baseFallback);
        setInitialSnapshot(null);
        setLastPrintedSnapshot(null);
        setBaselinePaperSnapshot(null);
      } finally {
        setLoadedConsultDraftKey(activeDraftKey);
        setIsConsultLoaded(true);
      }
    };

    loadConsultationData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPatient?.id, activeHistoricalConsultationId, consultDraftKey]);

  const handleEditHistoricalConsultation = async (consultation, patientSnapshot) => {
    const consultationId = Number(consultation?.id);
    const visitPatientId = Number(consultation?.patient_id);
    if (!Number.isInteger(consultationId) || consultationId < 1 || !Number.isInteger(visitPatientId) || visitPatientId < 1) {
      toast.error('This history item cannot be edited as a consultation.');
      return;
    }

    try {
      let visitPatient = patientSnapshot;
      if (!visitPatient || Number(visitPatient.id) !== visitPatientId) {
        const patientResponse = await patientAPI.getPatientById(visitPatientId);
        visitPatient = patientResponse?.data?.data || patientResponse?.data || patientResponse;
      }
      if (!visitPatient?.id || Number(visitPatient.id) !== visitPatientId) {
        throw new Error('Could not load the patient record for this visit.');
      }

      setViewingConsultation(null);
      setShowHistoryModal(false);
      setActiveHistoricalConsultationId(consultationId);
      setVisitReports(Array.isArray(visitPatient.reports) ? visitPatient.reports : []);
      setStagedVisitReports([]);
      setPendingVisitReports([]);
      setSelectedPatient(visitPatient);
      selectedPatientRef.current = visitPatient;
      setIsConsultLoaded(false);
      prevPatientStatusRef.current = null;
      consultationSavedRef.current = false;
      navigate(`/doctor-audio/${visitPatient.id}`, {
        state: { isHistoryView: true, editingConsultationId: consultationId }
      });
    } catch (error) {
      console.error('Failed to open historical consultation for editing:', error);
      toast.error(error?.message || 'Could not load this visit for editing.');
    }
  };

  const handleDeleteVisitReport = async (report) => {
    const patient = selectedPatientRef.current || selectedPatient;
    if (!patient?.id || !report?.path) {
      throw new Error('Cannot delete this report because its patient or file path is missing.');
    }

    try {
      const response = await patientAPI.deleteReport(patient.id, report.path);
      if (response?.success === false) {
        throw new Error(response.message || 'The report could not be deleted.');
      }
      const nextReports = visitReports.filter((item) => item.path !== report.path);
      setVisitReports(nextReports);
      setPendingVisitReports((pending) => pending.filter((item) => item.path !== report.path));
      setSelectedPatient((current) => current ? { ...current, reports: nextReports } : current);
      toast.success('Report removed from this visit.');
    } catch (error) {
      console.error('Failed to delete visit report:', error);
      toast.error(error?.response?.data?.message || error?.message || 'The report could not be deleted.');
      throw error;
    }
  };

  const handlePatientSelect = async (patient, { isHistoryView = false } = {}) => {
    // When opening from Previous Patients ("View History") or non-queue records, do NOT change status or move into active queue
    const shouldSkipQueueActivation = isHistoryView || ['completed', 'cancelled', 'historical'].includes(patient.status);

    if (shouldSkipQueueActivation) {
      prevPatientStatusRef.current = null;
      navigate(`/doctor-audio/${patient.id}`, { state: { prevStatus: null, isHistoryView: true } });
      errorShownRef.current = false;
      consultationSavedRef.current = false;
      return;
    }

    // Remember original status BEFORE marking 'in progress'.
    // NEVER store 'in progress' as the revert target — it is not a stable state.
    const stableStatus = (() => {
      if (patient.status && patient.status !== 'in progress') return patient.status;
      return 'in';
    })();
    prevPatientStatusRef.current = stableStatus;

    // Use router state to effectively persist this data securely across component remounts
    navigate(`/doctor-audio/${patient.id}`, { state: { prevStatus: stableStatus, isHistoryView: false } });
    errorShownRef.current = false;
    consultationSavedRef.current = false; // reset: fresh session, not yet saved

    // Mark patient as 'in progress' ONLY IF they are not already 'completed', 'cancelled', or 'historical'
    // AND NOT assigned to another doctor (read-only inspection shouldn't hijack other doctor's consultation status!)
    const patientAssignedToOther = Boolean(
      patient.doctor_id &&
      user?.id &&
      Number(patient.doctor_id) !== Number(user.id)
    );
    if (!patientAssignedToOther && patient.status !== 'completed' && patient.status !== 'cancelled' && patient.status !== 'historical') {
      try {
        await patientAPI.updateStatus(patient.id, 'in progress');
      } catch (err) {
        console.warn('Could not set patient to in progress:', err.message);
      }
    }
  };

  // Back button handler: revert patient status before navigating away
  const handleBack = async () => {
    const patient = selectedPatientRef.current || selectedPatient;

    // Stop mic if running
    if (isListeningRef.current && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    const openedFromHistory = Boolean(location.state?.isHistoryView);
    if (patient && !openedFromHistory) {
      // Determine correct revert status based on the original status before 'in progress'
      const revertStatus = prevPatientStatusRef.current || location.state?.prevStatus;

      const patientAssignedToOther = Boolean(
        patient.doctor_id &&
        user?.id &&
        Number(patient.doctor_id) !== Number(user.id)
      );

      // Do not revert completed, cancelled, or historical patients; DO NOT revert if assigned to another doctor or already saved
      if (!patientAssignedToOther && revertStatus && revertStatus !== 'completed' && revertStatus !== 'cancelled' && revertStatus !== 'historical' && patient.status !== 'completed' && patient.status !== 'historical' && !consultationSavedRef.current) {
        try {
          await patientAPI.updateStatus(patient.id, revertStatus);
        } catch (err) {
          console.warn('Could not revert patient status:', err.message);
        }
      }
    }

    navigate('/doctor-audio');
  };

  const handleSave = async () => {
    // Read-only consultation guard
    if (isConsultationReadOnly) {
      toast.error(`Editing is locked. This patient is currently assigned to Dr. ${selectedPatient?.doctor_name || 'another doctor'}. You can re-assign or recall this patient.`);
      return;
    }

    // Use ref to avoid stale closure — guaranteed to be the currently selected patient
    const patient = selectedPatientRef.current || selectedPatient;

    if (!patient) {
      toast.error('[DOC-MISSING-PATIENT] Please select a patient first!');
      return;
    }

    setIsSaving(true);

    try {
      const { ...restOfData } = consultationData;
      const resolvedComplaintToSave =
        consultationData.chiefComplaint !== undefined
          ? consultationData.chiefComplaint
          : (patient.chief_complaint || '');
      const resolvedFollowUpVal =
        consultationData.followUpValue !== undefined && consultationData.followUpValue !== null && String(consultationData.followUpValue).trim() !== '' && Number(consultationData.followUpValue) > 0
          ? Number(consultationData.followUpValue)
          : null;
      const resolvedFollowUpUnit =
        resolvedFollowUpVal && ['days', 'weeks', 'months'].includes(String(consultationData.followUpUnit || '').toLowerCase())
          ? String(consultationData.followUpUnit).toLowerCase()
          : null;

      const effectiveUserRole = String(user?.role || '').toLowerCase();
      const assignedDoctorId =
        effectiveUserRole === 'doctor'
          ? null
          : (selectedPatient?.doctor_id || loadedConsultationDoctorId || null);

      const consultationPayload = {
        patientId: patient.id,
        ...(assignedDoctorId ? { doctorId: assignedDoctorId } : {}),
        ...(activeHistoricalConsultationId ? { consultationId: activeHistoricalConsultationId } : {}),
        history: consultationData.history || patient.history || '',
        vitals: {
          bp: patient.bp || patient.vitals?.bp || null,
          temperature: patient.temperature || patient.vitals?.temperature || null,
          weight: patient.weight || patient.vitals?.weight || null,
          height: patient.height || patient.vitals?.height || null,
          pulse_rate: patient.pulse_rate || patient.vitals?.pulse_rate || null,
          spo2: patient.spo2 || patient.vitals?.spo2 || null,
          sugar: patient.sugar || patient.vitals?.sugar || null,
          head_circumference_cm: patient.head_circumference_cm || patient.vitals?.head_circumference_cm || null
        },
        ...restOfData,
        chiefComplaint: resolvedComplaintToSave,
        followUpDays:
          consultationData.followUpDays !== undefined && consultationData.followUpDays !== null && String(consultationData.followUpDays).trim() !== ''
            ? String(consultationData.followUpDays).trim()
            : '0',
        followUpValue: resolvedFollowUpVal,
        followUpUnit: resolvedFollowUpUnit,
      };

      const response = await consultationAPI.saveConsultation(consultationPayload);

      if (response.success) {
        if (stagedVisitReports.length > 0 || pendingVisitReports.length > 0) {
          try {
            let uploadedReports = pendingVisitReports;
            if (stagedVisitReports.length > 0) {
              const formData = new FormData();
              stagedVisitReports.forEach((item) => formData.append('reports', item.file));
              const uploadResponse = await patientAPI.uploadReports(formData);
              const newlyUploadedReports = uploadResponse?.data?.data?.reports || uploadResponse?.data?.reports || [];
              if (!Array.isArray(newlyUploadedReports) || newlyUploadedReports.length === 0) {
                throw new Error(uploadResponse?.message || 'No reports were uploaded.');
              }
              uploadedReports = [...uploadedReports, ...newlyUploadedReports];
              setPendingVisitReports(uploadedReports);
              setStagedVisitReports([]);
            }

            const nextReports = [...visitReports, ...uploadedReports];
            const reportUpdate = await patientAPI.updatePatient(patient.id, { reports: nextReports });
            if (reportUpdate?.success === false) {
              throw new Error(reportUpdate.message || 'The report list could not be updated.');
            }
            setVisitReports(nextReports);
            setPendingVisitReports([]);
            setSelectedPatient((current) => current ? { ...current, reports: nextReports } : current);
            setHistoryRefreshKey((current) => current + 1);
            toast.success('Patient reports updated.');
          } catch (reportError) {
            console.error('Consultation saved, but visit reports could not be saved:', reportError);
            toast.error(
              `Consultation saved, but report changes failed: ${
                reportError?.response?.data?.message || reportError?.message || 'Please try saving the reports again.'
              }`
            );
          }
        }

        consultationSavedRef.current = true; // mark saved so cleanup doesn't revert status
        if (!activeHistoricalConsultationId) {
          prevPatientStatusRef.current = 'completed'; // ensure back navigation keeps it as completed
          patientAPI.updateStatus(patient.id, 'completed').catch(() => { });
        }
        setSelectedPatient(prev => ({
          ...prev,
          ...(activeHistoricalConsultationId ? {} : { status: 'completed' }),
          chief_complaint: resolvedComplaintToSave || prev.chief_complaint,
        }));
        setHistoryRefreshKey((current) => current + 1);

        const savedFollowUpDate = response.data?.follow_up_date
          ? String(response.data.follow_up_date).slice(0, 10)
          : null;

        // After successful save, update initialSnapshot so UI switches Cross (✖) to Discontinue
        // Note: lastPrintedSnapshot is intentionally preserved (not reset) until physical print executes
        setInitialSnapshot(buildPrintSnapshot({ ...consultationPayload, followUpDate: savedFollowUpDate }));

        // Mark all current medications, tests, doctorAdvice as isSaved: true in state
        setConsultationData(prev => ({
          ...prev,
          followUpDate: savedFollowUpDate,
          followUpIsSaved: Boolean(resolvedFollowUpVal && resolvedFollowUpUnit) || Boolean(consultationPayload.followUpInstructions) || (consultationPayload.followUpDays !== '0'),
          medications: Array.isArray(response.data?.medications)
            ? response.data.medications.map(m => ({ ...m, isSaved: true }))
            : (prev.medications || []).map(m => ({ ...m, isSaved: true })),
          testsRecommended: (prev.testsRecommended || []).map(t => ({ ...t, isSaved: true })),
          doctorAdvice: (prev.doctorAdvice || []).map(a => ({ ...a, isSaved: true }))
        }));
        setMemoryRefreshKey(k => k + 1);
        clearConsultDraft(false);

        if (response.data?.no_changes) {
          toast('ℹ️ No changes to save — already up to date', { icon: '✅', duration: 3000 });
        } else if (response.data?.updated) {
          toast.success('✏️ Consultation updated!');
        } else {
          toast.success('✅ Consultation saved successfully!');
        }

        // --- AUTOMATED WHATSAPP PRESCRIPTION DELIVERY ---
        // 1. We have the patient, consultationData, and doctorProfile
        // 2. Generate PDF Blob silently with the active template & fresh colors
        // 3. Upload to server which triggers WhatsApp
        if (!activeHistoricalConsultationId) try {
          const effectiveDoctorProfile = {
            ...doctorProfile,
            clinic_info: {
              ...(user?.clinic_info || {}),
              ...(doctorProfile?.clinic_info || {})
            }
          };

          const activeTemplate = effectiveDoctorProfile?.clinic_info?.prescription_template || 'PrintPrescription';
          let blobGenerator = generateDefaultBlob;
          if (activeTemplate === 'PrintPrescriptionNoFooter') blobGenerator = generateNoFooterBlob;
          else if (activeTemplate === 'PrintPrescriptionNoHeader') blobGenerator = generateNoHeaderBlob;
          else if (activeTemplate === 'PrintPrescriptionNoHeaderNoFooter') blobGenerator = generateNoHeaderNoFooterBlob;
          else if (activeTemplate === 'PrintPrescriptionOnlyBigHeader') blobGenerator = generateOnlyBigHeaderBlob;
          else if (activeTemplate === 'PrintPrescriptionSidebarLayout') blobGenerator = generateSidebarBlob;
          else if (activeTemplate === 'PrintPrescriptionPreprintedSidebar') blobGenerator = generatePreprintedSidebarBlob;

          const pdfBlob = await blobGenerator(patient, consultationPayload, effectiveDoctorProfile);
          console.log(`[PDF] Generated prescription blob size: ${pdfBlob.size} bytes`);

          const formData = new FormData();
          formData.append('patientId', String(patient.id));
          formData.append('prescription', pdfBlob, `Prescription_${patient.name.replace(/\s+/g, '_')}.pdf`);

          consultationAPI.uploadPrescription(formData)
            .then(res => {
              if (res.success) {
                if (res.data?.delivery?.whatsappDisabled) {
                  // WhatsApp notifications disabled for this clinic — suppress WhatsApp toast
                } else if (res.data?.delivery?.whatsappSent) {
                  toast.success('📱 Prescription sent to patient via WhatsApp!', { icon: '📲', duration: 5000 });
                } else if (res.data?.delivery?.whatsappError) {
                  toast.error(`⚠️ WhatsApp Delivery Failed: ${res.data.delivery.whatsappError}`, { duration: 7000 });
                } else {
                  toast.success('Prescription generated successfully.');
                }
              }
            })
            .catch(err => {
              console.error('WhatsApp delivery auto-trigger failed:', err);
              const errMsg = err?.response?.data?.message || err?.message || 'Could not send prescription via WhatsApp.';
              toast.error(`⚠️ WhatsApp Failed: ${errMsg}`, { duration: 7000 });
            });
        } catch (pdfErr) {
          console.error('Failed to generate PDF for WhatsApp:', pdfErr);
        }

      } else {
        toast.error(`[API-DOC-SAVE-FAIL] Failed to save consultation: ${response.message}`);
      }
    } catch (error) {
      console.error('Error saving consultation:', error);
      // Show the actual server error if available (e.g. Joi validation message)
      const serverMsg = error?.response?.data?.message || error?.message || null;
      if (serverMsg) {
        toast.error(`Save failed: ${serverMsg}`);
      } else {
        toast.error('[API-DOC-NETWORK-ERR] Error saving consultation. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };
  // Always point saveRef to the latest handleSave (prevents stale closure in voice command)
  saveRef.current = handleSave;

  const handlePrint = () => {
    const patient = selectedPatientRef.current || selectedPatient;
    if (!patient) {
      toast.error('Please select a patient first.');
      return;
    }
    if (!doctorProfile) {
      toast.error('Doctor profile is still loading, please wait a moment.');
      return;
    }
    setIsPrintModalOpen(true);
  };

  const handleClearForm = () => {
    if (!confirmClearForm('Are you sure you want to clear this consultation form? All unsaved notes, medications, tests, and advice will be cleared.')) {
      return;
    }
    clearConsultDraft(true);
    setConsultationData({ ...emptyConsultation, chiefComplaint: selectedPatient?.chief_complaint || '' });
    toast.success('Consultation form cleared');
  };

  const renderActionButtons = ({ compact = false, iconOnly = false } = {}) => {
    const iconCls = compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4';
    const textCls = compact ? 'text-xs' : 'text-sm';
    const layoutCls = compact ? 'justify-center w-full whitespace-nowrap' : '';
    const iconOnlyCls = iconOnly ? 'w-8 h-8 shrink-0 justify-center p-0 rounded-lg border' : '';
    return (
      <>
        <button
          type="button"
          onClick={handleClearForm}
          disabled={isConsultationReadOnly}
          title="Clear Form" aria-label="Clear Form"
          className={`flex items-center ${layoutCls} ${iconOnly ? iconOnlyCls : compact ? 'space-x-1.5 px-2.5 py-2' : 'space-x-2 px-4 py-2.5'} bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-gray-200 dark:border-gray-700 ${iconOnly ? '' : 'rounded-xl'} transition-all font-bold ${textCls} active:scale-95 disabled:opacity-40`}
        >
          <RotateCcw className={iconCls} />
          {!iconOnly && <span>Clear Form</span>}
        </button>

        <button
          type="button"
          onClick={() => setShowHistoryModal(true)}
          title="History" aria-label="History"
          className={`flex items-center ${layoutCls} ${iconOnly ? iconOnlyCls : compact ? 'space-x-1.5 px-2.5 py-2' : 'space-x-2 px-5 py-2.5'} bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 ${iconOnly ? 'border border-gray-200 dark:border-gray-700' : 'rounded-xl'} hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-all font-bold ${textCls} active:scale-95`}
        >
          <Clock className={iconCls} />
          {!iconOnly && <span>History</span>}
        </button>

        {Array.isArray(selectedPatient?.reports) && selectedPatient.reports.length > 0 && (
          <button
            type="button"
            onClick={() => setShowReportsModal(true)}
            title={`Review Reports (${selectedPatient.reports.length})`}
            aria-label="Review Reports"
            className={`flex items-center ${layoutCls} ${iconOnly ? iconOnlyCls : compact ? 'space-x-1.5 px-2.5 py-2' : 'space-x-2 px-4 py-2.5'} bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 ${iconOnly ? '' : 'rounded-xl'} hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-all font-bold ${textCls} active:scale-95`}
          >
            <FileText className={iconCls} />
            {!iconOnly && <span>Reports ({selectedPatient.reports.length})</span>}
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowAssignModal(true)}
          title={isAssignedToOtherDoctor ? 'Re-assign or recall patient' : 'Assign to another doctor'}
          aria-label={isAssignedToOtherDoctor ? 'Re-assign Doctor' : 'Assign Doctor'}
          className={`flex items-center ${layoutCls} ${iconOnly ? iconOnlyCls : compact ? 'space-x-1.5 px-2.5 py-2' : 'space-x-2 px-4 py-2.5'} bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 ${iconOnly ? '' : 'rounded-xl'} hover:bg-purple-100 dark:hover:bg-purple-900/40 transition-all font-bold ${textCls} active:scale-95`}
        >
          <ArrowRightLeft className={iconCls} />
          {!iconOnly && <span>{isAssignedToOtherDoctor ? 'Re-assign Doctor' : 'Assign Doctor'}</span>}
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || isConsultationReadOnly}
          title={isConsultationReadOnly ? `Locked: Patient is currently assigned to Dr. ${selectedPatient?.doctor_name || 'another doctor'}` : 'Save'}
          aria-label="Save"
          className={`flex items-center ${layoutCls} ${iconOnly ? iconOnlyCls : compact ? 'space-x-1.5 px-2.5 py-2' : 'space-x-2 px-5 py-2.5'} ${isConsultationReadOnly ? 'bg-gray-200 dark:bg-gray-800 text-gray-400 cursor-not-allowed' : 'bg-[#8b5cf6] text-white hover:bg-[#7c3aed] shadow-lg shadow-purple-500/15'} ${iconOnly ? '' : 'rounded-xl'} disabled:opacity-50 transition-all active:scale-95 font-bold ${textCls}`}
        >
          <Save className={iconCls} />
          {!iconOnly && <span>{isConsultationReadOnly ? 'Locked (Assigned)' : (isSaving ? TRANSLATIONS[language].savingBtn : TRANSLATIONS[language].saveBtn)}</span>}
        </button>

        <button
          type="button"
          onClick={handlePrint}
          title="Print" aria-label="Print"
          className={`flex items-center ${layoutCls} ${iconOnly ? iconOnlyCls : compact ? 'space-x-1.5 px-2.5 py-2' : 'space-x-2 px-5 py-2.5'} bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 ${iconOnly ? '' : 'rounded-xl'} hover:bg-gray-50 dark:hover:bg-gray-700/60 transition-all shadow-sm active:scale-95 font-bold ${textCls}`}
        >
          <Printer className={iconCls} />
          {!iconOnly && <span>{TRANSLATIONS[language].printBtn}</span>}
        </button>
      </>
    );
  };

  const patientBirthHistory = React.useMemo(() => {
    const history = selectedPatient?.birth_history;
    if (typeof history === 'string') {
      try { return JSON.parse(history); } catch { return null; }
    }
    return history && typeof history === 'object' ? history : null;
  }, [selectedPatient?.birth_history]);
  const headerVitals = React.useMemo(
    () => derivePatientVitals(selectedPatient, patientBirthHistory),
    [selectedPatient, patientBirthHistory]
  );
  const patientAgeLabel = React.useMemo(() => {
    if (!selectedPatient?.date_of_birth) return selectedPatient?.age != null ? `${selectedPatient.age} yrs` : 'Age not set';
    const birth = toMomentIST(selectedPatient.date_of_birth);
    const today = toMomentIST(new Date());
    if (!birth || !today || birth.isAfter(today, 'day')) return selectedPatient?.age != null ? `${selectedPatient.age} yrs` : 'Age not set';
    const years = today.diff(birth, 'years');
    const afterYears = birth.clone().add(years, 'years');
    const months = today.diff(afterYears, 'months');
    const afterMonths = afterYears.clone().add(months, 'months');
    const days = today.diff(afterMonths, 'days');
    if (years > 0) return `${years} yr${years === 1 ? '' : 's'}${months ? ` ${months} mo` : ''}`;
    if (months > 0) return `${months} mo${days ? ` ${days} day${days === 1 ? '' : 's'}` : ''}`;
    return `${days} day${days === 1 ? '' : 's'}`;
  }, [selectedPatient?.date_of_birth, selectedPatient?.age]);
  const formatHeaderVitalValue = (value, unit, label) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    if (label === 'Ht') {
      const numericHeight = raw.replace(/\s*cm$/i, '').trim();
      return /\d/.test(numericHeight) ? `${numericHeight}cm` : '';
    }
    if (!unit || raw.toLowerCase().endsWith(unit.toLowerCase())) return raw;
    return `${raw} ${unit}`;
  };

  const updateConsultationData = (field, value) => {
    setConsultationData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleExtractMedicalData = async () => {
    const transcript = consultationData.voiceTranscript || '';
    const voiceText = VOICE_TRANSLATIONS[language] || VOICE_TRANSLATIONS.en;
    if (!transcript.trim()) {
      toast.error(voiceText.alertSpeakFirst, { id: 'voice-extract' });
      return;
    }

    setIsExtractingVoiceData(true);
    const toastId = toast.loading('Extracting medical data via AI...', { id: 'voice-extract' });
    try {
      const extractedData = await aiExtractionService.extractMedicalData(transcript, language, {
        patientName: selectedPatient?.name,
        doctorName: doctorProfile?.name || user?.name
      });
      const validation = aiExtractionService.validateExtractedData(extractedData);
      if (!validation.isValid) console.warn('AI extraction validation warnings:', validation.errors);
      updateConsultationData('aiAnalysis', extractedData);
      toast.success('Medical data extracted successfully!', { id: toastId });
    } catch (error) {
      console.error('AI extraction error:', error);
      const serverMsg = error?.response?.data?.message || error?.message || voiceText.alertExtractFail;
      toast.error(`AI Error: ${serverMsg}`, { id: toastId, duration: 6000 });
    } finally {
      setIsExtractingVoiceData(false);
    }
  };

  const handlePatientDobChange = async (event) => {
    const dateOfBirth = event.target.value;
    const patient = selectedPatientRef.current || selectedPatient;
    if (!dateOfBirth || !patient?.id || isSavingPatientDob) return;
    setIsSavingPatientDob(true);
    try {
      const response = await patientAPI.updatePatient(patient.id, {
        date_of_birth: dateOfBirth,
        preserve_status: true,
        sync_demographics: true,
      });
      const updatedPatient = response?.data || response;
      const nextPatient = { ...patient, ...updatedPatient, date_of_birth: dateOfBirth };
      setSelectedPatient(nextPatient);
      selectedPatientRef.current = nextPatient;
      toast.success('Date of birth and age updated for this patient history.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not update patient date of birth.');
    } finally {
      setIsSavingPatientDob(false);
    }
  };

  // Apply AI analysis to form when it changes
  useEffect(() => {
    if (consultationData.aiAnalysis) {
      applyAIAnalysisToForm(consultationData.aiAnalysis);
    }
  }, [consultationData.aiAnalysis]);

  const applyAIAnalysisToForm = (analysis) => {
    if (!analysis) return;

    console.log('[AI] Applying to form. Medications timing:', analysis.medications?.map(m => `${m.name}: ${JSON.stringify(m.timing)}`));

    // Deduplicate AI-extracted medications by trimmed lower-case name
    const dedupedMeds = [];
    const seenMedNames = new Set();
    (analysis.medications || []).forEach(m => {
      const key = (m.name || '').trim().toLowerCase();
      if (key && !seenMedNames.has(key)) {
        seenMedNames.add(key);
        dedupedMeds.push(m);
      }
    });

    // Deduplicate AI-extracted tests by trimmed lower-case name
    const dedupedTests = [];
    const seenTestNames = new Set();
    (analysis.testsRecommended || []).forEach(t => {
      const key = (t.name || '').trim().toLowerCase();
      if (key && !seenTestNames.has(key)) {
        seenTestNames.add(key);
        dedupedTests.push(t);
      }
    });

    const provisionalDiag = (analysis.diagnosis?.provisional || consultationData.diagnosisProvisional || '').toLowerCase().trim();

    // Check if a clinical package matches this diagnosis
    const matchingPkg = packages.find(pkg => {
      if (!provisionalDiag || provisionalDiag.length < 2) return false;
      const keywords = (pkg.disease_keywords || '').split(',').map(k => k.trim().toLowerCase()).filter(k => k.length >= 2);
      const pkgName = (pkg.package_name || '').toLowerCase();
      return keywords.some(kw => provisionalDiag.includes(kw) || (provisionalDiag.length >= 3 && kw.includes(provisionalDiag))) || (provisionalDiag.length >= 3 && (pkgName.includes(provisionalDiag) || provisionalDiag.includes(pkgName)));
    });

    let finalMeds = consultationData.medications || [];

    if (matchingPkg) {
      setDismissedTopPopupPackageIds(prev => prev.filter(id => id !== matchingPkg.id));
      if (autoAddVoiceMedicines) {
        // Auto-add is ON: Add dictated medicines into form, and keep copy in pendingVoiceMeds for smart merging
        finalMeds = dedupedMeds.length > 0 ? dedupedMeds : (consultationData.medications || []);
        setPendingVoiceMeds(dedupedMeds);
        toast(`Protocol matched: "${matchingPkg.package_name}". Review Smart Course at top!`, { icon: '📦', duration: 4500 });
      } else {
        // Auto-add is OFF: Hold voice meds in pending, do not modify finalMeds
        setPendingVoiceMeds(dedupedMeds);
        toast(`Protocol matched: "${matchingPkg.package_name}" (Auto-add is OFF). Review Smart Course at top!`, { icon: '📦', duration: 4500 });
      }
    } else if (autoAddVoiceMedicines) {
      // No package matched, and autoAddVoiceMedicines is ON -> auto-add voice meds
      finalMeds = dedupedMeds.length > 0 ? dedupedMeds : (consultationData.medications || []);
      setPendingVoiceMeds([]);
    } else {
      // autoAddVoiceMedicines is OFF -> hold voice meds in pending
      setPendingVoiceMeds(dedupedMeds);
      if (dedupedMeds.length > 0) {
        toast(`Voice dictation found ${dedupedMeds.length} medicines (Auto-add is OFF). Review above medications.`, { icon: '💊', duration: 4500 });
      }
    }

    setConsultationData(prev => ({
      ...prev,
      diagnosisProvisional: analysis.diagnosis?.provisional || prev.diagnosisProvisional,
      diagnosisNotes: analysis.diagnosis?.notes || prev.diagnosisNotes,
      history: analysis.history || analysis.patientHistory || analysis.pastHistory || prev.history,
      developmentHistory: analysis.developmentHistory || analysis.development_history || prev.developmentHistory,
      examination: analysis.examination || prev.examination,

      // Replace AI-extracted tests/medications entirely (prevents duplicates on re-extract)
      testsRecommended: dedupedTests.length > 0
        ? dedupedTests
        : prev.testsRecommended,

      medications: finalMeds,

      doctorAdvice: analysis.doctorAdvice 
        ? [{ id: `adv_ai_${Date.now()}`, text: String(analysis.doctorAdvice), status: 'ACTIVE', isSaved: false }] 
        : prev.doctorAdvice,
      followUpDays: analysis.followUp?.afterDays !== undefined && analysis.followUp?.afterDays !== null
        ? String(analysis.followUp.afterDays)
        : prev.followUpDays,
      followUpInstructions: analysis.followUp?.instructions || prev.followUpInstructions
    }));

    toast.success('AI data applied to form successfully!');
  };

  return (
    <div className={`space-y-6 ${selectedPatient ? 'pb-32' : 'pb-12'} max-w-screen overflow-x-clip`}>
      {/* Loading Overlay */}
      {isExtractingData && (
        <Loader message={language === 'hi' ? 'एआई को डेटा मिल रहा है...' : 'AI is extracting data...'} />
      )}

      {/* Sticky consultation header (only when a patient is selected) */}
      {selectedPatient && (
      <div className="sticky top-0 z-50 w-full mx-0 md:-mx-4 px-3 sm:px-4 md:px-6 py-2.5 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 shadow-sm rounded-b-xl">
          <div className="w-full min-w-0 space-y-2">
            <h1 className="text-center text-base font-bold text-gray-900 dark:text-white leading-tight">{TRANSLATIONS[language].pageTitle}</h1>
            <div className="flex flex-wrap md:flex-nowrap w-full min-w-0 items-center justify-between gap-2 md:gap-4">
              <div className="order-1 flex min-w-0 w-full sm:w-auto sm:flex-1 md:flex-none md:max-w-[240px] lg:max-w-[320px] md:shrink-0 items-center gap-2">
                  <div className="w-9 h-9 shrink-0 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 flex items-center justify-center font-bold text-sm">{String(selectedPatient.name || '?').charAt(0).toUpperCase()}</div>
                  <div className="min-w-0 flex-1 whitespace-nowrap text-ellipsis overflow-hidden text-sm font-bold text-gray-900 dark:text-white" title={`${selectedPatient.name} · ${patientAgeLabel} · ${selectedPatient.gender || '—'}`}>
                    {selectedPatient.name} <span className="font-medium text-gray-600 dark:text-gray-300">· {patientAgeLabel} · {selectedPatient.gender || '—'}</span>
                  </div>
              </div>

              <div className="order-3 md:order-2 flex min-w-0 w-full md:w-auto md:flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap py-0.5 md:py-1 pr-2 md:pr-4 empty:hidden">
                <div className="flex w-max shrink-0 flex-nowrap gap-1.5 empty:hidden">
                  {[
                    ['Wt', headerVitals.weight, 'kg'],
                    ['Ht', headerVitals.height, 'cm'],
                    ['BMI', headerVitals.bmi, 'kg/m²'],
                    ['BP', headerVitals.bp, ''],
                    ['Temp', headerVitals.temperature, ''],
                    ['HR', headerVitals.pulse_rate, 'bpm'],
                    ['SpO₂', headerVitals.spo2, '%'],
                    ['Sugar', headerVitals.sugar, '']
                  ].map(([label, value, unit]) => {
                    const displayValue = formatHeaderVitalValue(value, unit, label);
                    if (!displayValue) return null;
                    return <span key={label} className="inline-flex shrink-0 items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-xs border border-gray-300 bg-white text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 whitespace-nowrap"><span className="text-gray-500 dark:text-gray-400">{label}</span><b className="font-bold">{displayValue}</b></span>;
                  })}
                </div>
              </div>

              <div className="order-2 md:order-3 flex shrink-0 items-center gap-1.5 ml-auto md:ml-0">
                <div className="flex shrink-0 items-center">
                  <button type="button" onClick={toggleListening} disabled={isExtractingData} title={isListening ? 'Stop listening' : 'Start voice capture'} aria-label={isListening ? 'Stop listening' : 'Start voice capture'} className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center border transition-all ${isListening ? 'bg-red-50 border-red-200 text-red-600 animate-pulse' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-gray-700'}`}>
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                </div>
                <span className="w-px h-5 shrink-0 bg-gray-300 dark:bg-gray-700" />
                <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">{renderActionButtons({ iconOnly: true })}
                  <button type="button" onClick={handleBack} title="Back to Patients" aria-label="Back to Patients" className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"><ArrowLeft className="w-4 h-4" /></button>
                </div>
              </div>
            </div>

            <div className="flex w-full min-w-0 items-center gap-2 overflow-x-auto whitespace-nowrap pl-0 sm:pl-11 pr-2 sm:pr-4 text-xs text-gray-500 dark:text-gray-400">
              {selectedPatient.phone && <span className="inline-flex shrink-0 items-center gap-1.5"><Phone className="w-3.5 h-3.5" />{selectedPatient.phone}</span>}
              {selectedPatient.phone && selectedPatient.email && <span className="shrink-0 text-gray-300 dark:text-gray-600">·</span>}
              {selectedPatient.email && <span className="inline-flex shrink-0 items-center gap-1.5"><Mail className="w-3.5 h-3.5" />{selectedPatient.email}</span>}
              {(selectedPatient.phone || selectedPatient.email) && selectedPatient.address && <span className="shrink-0 text-gray-300 dark:text-gray-600">·</span>}
              {selectedPatient.address && <span className="inline-flex shrink-0 items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{selectedPatient.address}</span>}
              {isPediatricNeurology && selectedPatient.address && <span className="shrink-0 text-gray-300 dark:text-gray-600">·</span>}
              {isPediatricNeurology && (
                <label className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-300 bg-white px-2.5 py-1 text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100">
                  <span className="font-semibold">DOB:</span>
                  <input type="date" value={selectedPatient.date_of_birth ? String(selectedPatient.date_of_birth).slice(0, 10) : ''} max={getTodayIST()} onChange={handlePatientDobChange} disabled={isSavingPatientDob} aria-label="Patient date of birth" className="min-w-0 bg-transparent text-xs text-gray-900 outline-none disabled:opacity-60 dark:text-gray-100" />
                  {isSavingPatientDob && <span>Saving…</span>}
                </label>
              )}
              {isPediatricNeurology && selectedPatient.head_circumference_cm && <><span className="shrink-0 text-gray-300 dark:text-gray-600">·</span><span className="shrink-0">Head circumference: {selectedPatient.head_circumference_cm} cm</span></>}
              {isPediatricNeurology && selectedPatient.date_of_birth && <><span className="shrink-0 text-gray-300 dark:text-gray-600">·</span><button type="button" onClick={() => document.getElementById('who-growth-chart')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="shrink-0 font-medium text-purple-600 dark:text-purple-300 hover:underline">View growth chart</button></>}
            </div>
          </div>
      </div>
      )}

      {/* History Modals */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowHistoryModal(false)}>
          <div className="bg-white dark:bg-gray-900 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-gray-800">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-blue-500" />
                Patient History
              </h2>
              <button onClick={() => setShowHistoryModal(false)} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
            <ConsultationHistoryTimeline
              key={`${selectedPatient?.id}-${historyRefreshKey}`}
              patientId={selectedPatient?.id}
              onViewConsultation={setViewingConsultation}
            />
            </div>
          </div>
        </div>
      )}

      {viewingConsultation && (
        <ConsultationViewModal
          consultation={viewingConsultation}
          patient={viewingConsultation.patient_snapshot || selectedPatient}
          onClose={() => setViewingConsultation(null)}
          onEditConsultation={handleEditHistoricalConsultation}
        />
      )}

      {/* Main Content Section */}
      <div className="min-h-[calc(100vh-200px)]">
        {!selectedPatient ? (
          // Patient Selection Screen
          <div className="w-full py-2">

            {/* Tabs and Search Row */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
              {/* Left: Filter Tabs & All Patients Button */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <PatientStatusTabs
                  statusFilter={activeStatusFilter}
                  counts={stats}
                  showCounts={viewMode === 'today' && hasLoadedTodayStats}
                  onChange={handleStatusFilterChange}
                />

                {/* View Mode Toggles */}
                {viewMode === 'today' ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setViewMode('previous')}
                      className="flex items-center space-x-2 px-5 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-gray-600 dark:text-gray-300 rounded-2xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-all shadow-sm font-bold text-sm"
                    >
                      <Calendar className="w-4 h-4 text-indigo-500" />
                      <span>Previous Patients</span>
                    </button>

                    {user?.role === 'admin' && (
                      <button
                        onClick={() => setViewMode('allAdmin')}
                        className="flex items-center space-x-2 px-5 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-emerald-600 rounded-2xl hover:bg-emerald-50 transition-all shadow-sm font-bold text-sm"
                      >
                        <User className="w-4 h-4" />
                        <span>All Records</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setStatusFilter(DEFAULT_TODAY_STATUS_FILTER);
                      setViewMode('today');
                    }}
                    className="flex items-center space-x-2 px-5 py-3 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 text-indigo-600 dark:text-indigo-400 rounded-2xl hover:bg-indigo-100 transition-all shadow-sm font-bold text-sm"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Today's Queue</span>
                  </button>
                )}
              </div>

              {/* Right: Search and Action Toggles */}
              <div className="flex flex-col sm:flex-row sm:items-center space-y-3 sm:space-y-0 sm:space-x-3 flex-1 lg:max-w-2xl">
                <DateRangeFilter
                  from={fromDate}
                  to={toDate}
                  onFromChange={(val) => {
                    setFromDate(val);
                    if (val || toDate) setStatusFilter('all');
                  }}
                  onToChange={(val) => {
                    setToDate(val);
                    if (fromDate || val) setStatusFilter('all');
                  }}
                  onClear={() => {
                    setFromDate('');
                    setToDate('');
                    setStatusFilter(DEFAULT_TODAY_STATUS_FILTER);
                  }}
                />
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={patientSearch}
                    onChange={e => setPatientSearch(e.target.value)}
                    placeholder="Search by name, service, or code..."
                    className="w-full pl-11 pr-4 py-3 bg-white dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-200 transition-all shadow-sm"
                  />
                </div>

                <div className="flex items-center space-x-2 w-full sm:w-auto">
                  <button
                    onClick={() => setFeedbackOpen(true)}
                    className="flex items-center space-x-2 px-5 py-3 bg-white dark:bg-gray-800 border border-purple-100 dark:border-purple-900/30 text-purple-600 dark:text-purple-400 rounded-2xl hover:bg-purple-50 transition-all shadow-sm font-bold text-sm"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Feedback</span>
                  </button>

                  {/* <button className="flex items-center space-x-2 px-5 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-gray-600 dark:text-gray-300 rounded-2xl hover:bg-gray-50 dark:bg-gray-900/50 transition-all shadow-sm group">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-400 group-hover:text-indigo-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                    </svg>
                    <span className="text-sm font-bold">Filter</span>
                  </button> */}
                </div>

              </div>
            </div>

            {/* Today's patients Grid */}
            {viewMode === 'today' && (
              isLoadingPatients ? (
                <div className="flex justify-center items-center py-24">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600" />
                </div>
              ) : patients.length === 0 ? (
                <div className="text-center py-20 bg-white dark:bg-gray-800 rounded-[32px] border border-dashed border-gray-200 dark:border-gray-700 shadow-sm">
                  <User className="w-16 h-16 text-gray-200 mx-auto mb-4" />
                  <p className="text-gray-500 dark:text-gray-400 text-lg font-bold">No patients found</p>
                  <p className="text-gray-400 text-sm mt-1">Try adjusting your filters or search query.</p>
                </div>
              ) : (
                <PatientListTable
                  patients={patients}
                  onVisit={(patient) => handlePatientSelect(patient)}
                />
              )
            )}

            {/* Today-mode pagination bar */}
            {viewMode === 'today' && !isLoadingPatients && todayTotal > 0 && (
              <PatientPaginationFooter
                page={todayPage}
                totalPages={todayTotalPages}
                total={todayTotal}
                totalLabel="total patients"
                pageSize={pageSize}
                onPageChange={setTodayPage}
                onPageSizeChange={handlePageSizeChange}
                accent="blue"
              />
            )}

            {/* Previous patients — lazy scroll */}
            {viewMode === 'previous' && (
              <div>
                {prevPatients.length === 0 && !prevLoading && (
                  <div className="text-center py-20 bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-300 dark:border-gray-600">
                    <Clock className="w-16 h-16 text-gray-200 mx-auto mb-4" />
                    <p className="text-gray-500 dark:text-gray-400 text-lg font-medium">No previous patients found.</p>
                  </div>
                )}

                {prevPatients.length > 0 && (
                  <PatientListTable
                    patients={prevPatients}
                    showDate
                    onVisit={(patient) => handlePatientSelect(patient, { isHistoryView: true })}
                  />
                )}

                {/* Previous patients pagination bar */}
                {!prevLoading && prevTotal > 0 && (
                  <PatientPaginationFooter
                    page={prevPage}
                    totalPages={prevTotalPages}
                    total={prevTotal}
                    totalLabel="total patients"
                    pageSize={pageSize}
                    onPageChange={setPrevPage}
                    onPageSizeChange={handlePageSizeChange}
                    accent="indigo"
                  />
                )}
              </div>
            )}

            {/* All Clinic Patients — Admin Only */}
            {viewMode === 'allAdmin' && (
              <div>
                {allAdminLoading ? (
                  <div className="flex justify-center items-center py-20">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600" />
                  </div>
                ) : allAdminPatients.length === 0 ? (
                  <div className="text-center py-20 bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-300 dark:border-gray-600">
                    <User className="w-16 h-16 text-gray-200 mx-auto mb-4" />
                    <p className="text-gray-500 dark:text-gray-400 text-lg font-medium">No patients found in this clinic.</p>
                  </div>
                ) : (
                  <PatientListTable
                    patients={allAdminPatients}
                    showDate
                    onVisit={(patient) => handlePatientSelect(patient)}
                  />
                )}

                {/* All Admin patients pagination bar */}
                {!allAdminLoading && allAdminTotal > 0 && (
                  <PatientPaginationFooter
                    page={allAdminPage}
                    totalPages={allAdminTotalPages}
                    total={allAdminTotal}
                    totalLabel="total patients"
                    pageSize={pageSize}
                    onPageChange={setAllAdminPage}
                    onPageSizeChange={handlePageSizeChange}
                    accent="emerald"
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          // Consultation Screen- Side-by-side or Stacked
          <div className="space-y-4">
            {/* Top Package Match Pop-Up Banner */}
            {topMatchedPackage && !dismissedTopPopupPackageIds.includes(topMatchedPackage.id) && !isConsultationReadOnly && (
              <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white rounded-2xl p-4 sm:p-5 shadow-xl border border-emerald-400/40 animate-in fade-in slide-in-from-top-4 duration-300 relative overflow-hidden">
                <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
                  <div className="flex items-start space-x-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center flex-shrink-0 text-white shadow-inner">
                      <Sparkles className="w-6 h-6 animate-pulse" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-white/20 text-white text-[10px] font-black uppercase tracking-wider">
                          Clinical Protocol Matched
                        </span>
                        <span className="text-emerald-100 text-xs font-semibold">
                          Diagnosis: <strong className="text-white underline underline-offset-2">"{consultationData.diagnosisProvisional}"</strong>
                        </span>
                      </div>

                      <h3 className="text-lg font-black text-white mt-1 flex items-center gap-2 flex-wrap">
                        <span>{topMatchedPackage.package_name}</span>
                        <span className="text-xs font-semibold text-emerald-100 bg-white/15 px-2.5 py-0.5 rounded-full">
                          {topMatchedPackage.medicines?.length || 0} Meds • {topMatchedPackage.tests?.length || 0} Tests
                        </span>
                        {topMergePreview?.totalDuplicatesRemoved > 0 && (
                          <span className="text-xs font-bold text-cyan-200 bg-cyan-500/25 px-2.5 py-0.5 rounded-full border border-cyan-300/30">
                            ⚡ Auto-Removes Duplicate Meds & Tests
                          </span>
                        )}
                      </h3>

                      <p className="text-xs text-emerald-100 mt-1 max-w-2xl">
                        Standard treatment protocol recommended for this diagnosis. Applying will add package medicines and tests, automatically removing any duplicate items.
                      </p>

                      {(() => {
                        const ageCheck = checkAgeFit(topMatchedPackage);
                        if (ageCheck.isMismatch) {
                          return (
                            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-400 text-amber-950 text-xs font-bold shadow-sm">
                              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                              <span>{ageCheck.warning}</span>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplyPackage(topMatchedPackage)}
                      className="flex items-center gap-2 px-5 py-2.5 bg-white text-emerald-700 hover:bg-emerald-50 rounded-xl text-xs font-black shadow-lg transition-all active:scale-95 whitespace-nowrap"
                      title="Apply package course (automatically eliminates duplicate medicines and tests)"
                    >
                      <Sparkles className="w-4 h-4 text-emerald-600 animate-pulse" />
                      <span>Apply Package Course</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDismissTopPopupOnly(topMatchedPackage.id)}
                      className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors ml-1"
                      title="Close this top banner (package stays available below)"
                    >
                      <X className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Read-Only Mode Banner */}
            {isConsultationReadOnly && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/60 flex items-center justify-center text-amber-700 dark:text-amber-300 flex-shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                      Read-Only Mode: Patient Currently Assigned to Dr. {selectedPatient?.doctor_name || 'Another Doctor'}
                    </h4>
                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                      You can review patient records, reports, past consultations, and vitals. Prescribing and editing are locked until Dr. {selectedPatient?.doctor_name || 'the assigned doctor'} saves this consultation. You can re-assign or recall this patient anytime.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAssignModal(true)}
                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-2 flex-shrink-0 active:scale-95"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>Re-assign / Recall Doctor</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <section className="bg-white dark:bg-gray-800/40 p-3 rounded-xl border border-gray-200 dark:border-gray-700">
                <div className="flex items-center justify-between mb-2"><h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">Chief Complaint</h3><Edit3 className="w-3.5 h-3.5 text-orange-500" /></div>
                <textarea value={consultationData.chiefComplaint ?? selectedPatient.chief_complaint ?? selectedPatient.chiefComplaint ?? ''} onChange={(e) => updateConsultationData('chiefComplaint', e.target.value)} rows={2} placeholder="Enter chief complaint..." disabled={isConsultationReadOnly} className="w-full resize-y rounded-lg border border-orange-200 dark:border-orange-900/40 bg-orange-50/50 dark:bg-orange-950/20 p-2 text-xs text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-orange-300 disabled:opacity-60" />
              </section>
              <section className="bg-white dark:bg-gray-800/40 p-3 rounded-xl border border-gray-200 dark:border-gray-700"><PatientReportsViewer reports={selectedPatient?.reports} patientName={selectedPatient?.name} language={language} /></section>
              <PastVisitsJumpCard
                key={`${selectedPatient?.id}-${historyRefreshKey}`}
                historyItems={pastVisitsState.historyItems}
                loading={pastVisitsState.loading}
                error={pastVisitsState.error}
                onJumpToVisit={handleJumpToPastVisit}
              />
            </div>
            {/* Birth History Summary (Pediatric Neurology, when filled by receptionist) */}
            {isPediatricNeurology && patientBirthHistory && [
              patientBirthHistory.term_status,
              patientBirthHistory.birth_weight,
              patientBirthHistory.cried_after_birth,
              patientBirthHistory.nicu_stay,
              patientBirthHistory.vent_support,
              patientBirthHistory.jaundice,
              patientBirthHistory.exchange_transfusion,
              patientBirthHistory.neonatal_seizures,
              patientBirthHistory.hypoglycemia,
              patientBirthHistory.other,
            ].some(v => v !== null && v !== undefined && v !== '') && (
              <section className="bg-indigo-50/40 dark:bg-indigo-950/20 px-3 py-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <Baby className="w-3.5 h-3.5" />
                    Birth History
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100/80 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                    Pediatric Neurology
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {patientBirthHistory.term_status && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Term:</b> {patientBirthHistory.term_status}
                    </span>
                  )}
                  {patientBirthHistory.birth_weight && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Birth Wt:</b> {patientBirthHistory.birth_weight} kg
                    </span>
                  )}
                  {patientBirthHistory.cried_after_birth !== null && patientBirthHistory.cried_after_birth !== undefined && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Cried After Birth:</b> {patientBirthHistory.cried_after_birth ? 'Yes' : 'No'}
                    </span>
                  )}
                  {patientBirthHistory.nicu_stay !== '' && patientBirthHistory.nicu_stay !== null && patientBirthHistory.nicu_stay !== undefined && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">NICU Stay:</b> {Number(patientBirthHistory.nicu_stay) > 0 ? `${patientBirthHistory.nicu_stay} days` : 'None (0 days)'}
                    </span>
                  )}
                  {patientBirthHistory.vent_support !== null && patientBirthHistory.vent_support !== undefined && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Ventilator:</b> {patientBirthHistory.vent_support ? `Yes${patientBirthHistory.vent_days ? ` (${patientBirthHistory.vent_days}d)` : ''}` : 'No'}
                    </span>
                  )}
                  {patientBirthHistory.jaundice !== null && patientBirthHistory.jaundice !== undefined && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Jaundice:</b> {patientBirthHistory.jaundice ? `Yes${patientBirthHistory.phototherapy ? ' (Phototherapy)' : ''}` : 'No'}
                    </span>
                  )}
                  {patientBirthHistory.exchange_transfusion !== null && patientBirthHistory.exchange_transfusion !== undefined && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Exchange Transfusion:</b> {patientBirthHistory.exchange_transfusion ? 'Yes' : 'No'}
                    </span>
                  )}
                  {patientBirthHistory.neonatal_seizures !== null && patientBirthHistory.neonatal_seizures !== undefined && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Neonatal Seizures:</b> {patientBirthHistory.neonatal_seizures ? 'Yes' : 'No'}
                    </span>
                  )}
                  {patientBirthHistory.hypoglycemia !== null && patientBirthHistory.hypoglycemia !== undefined && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Hypoglycemia:</b> {patientBirthHistory.hypoglycemia ? 'Yes' : 'No'}
                    </span>
                  )}
                  {patientBirthHistory.other && (
                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-indigo-900/40 text-gray-700 dark:text-gray-200">
                      <b className="text-gray-500 dark:text-gray-400 font-semibold">Other:</b> {patientBirthHistory.other}
                    </span>
                  )}
                </div>
              </section>
            )}
            {/* Main consultation form */}
            <div className={`grid grid-cols-1 gap-4 ${isConsultationReadOnly ? 'pointer-events-none opacity-85 select-none' : ''}`}>
              {activeHistoricalConsultationId && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  Editing a past visit. Saving updates this visit only and will not add the patient to today&apos;s queue.
                </div>
              )}

              {/* Pediatric Growth Charts (Only when Pediatric Neurology is enabled) */}
              {isPediatricNeurology && selectedPatient && (
                <div id="who-growth-chart">
                  <PediatricGrowthCharts
                    patient={selectedPatient}
                    onPatientUpdate={(updated) => setSelectedPatient(updated)}
                    defaultExpanded={true}
                  />
                </div>
              )}

              <div className="space-y-6">
                <DiagnosisSection
                  diagnosisProvisional={consultationData.diagnosisProvisional}
                  diagnosisNotes={consultationData.diagnosisNotes}
                  history={consultationData.history}
                  examination={consultationData.examination}
                  developmentHistory={consultationData.developmentHistory}
                  onUpdate={(field, value) => updateConsultationData(field, value)}
                  language={language}
                  isPediatricNeurology={isPediatricNeurology}
                  targetDoctorId={
                    String(user?.role || '').toLowerCase() === 'doctor'
                      ? user?.id
                      : (selectedPatient?.doctor_id || loadedConsultationDoctorId || null)
                  }
                  memoryRefreshKey={memoryRefreshKey}
                />

                {/* ── Floating Suggestion Banner for Matched Packages ── */}
                {matchedPackages.length > 0 && (
                  <div className="space-y-3 animate-in fade-in slide-in-from-top-3 duration-300">
                    {matchedPackages.slice(0, 2).map((pkg) => {
                      const ageCheck = checkAgeFit(pkg);
                      const isReviewDue = pkg.is_review_due || (pkg.days_since_review !== undefined && pkg.days_since_review >= 30);
                      const isExpanded = previewPackage?.id === pkg.id;

                      return (
                        <div
                          key={pkg.id}
                          className={`rounded-xl border transition-all shadow-sm overflow-hidden ${
                            ageCheck.isMismatch
                              ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                              : 'bg-gradient-to-r from-emerald-50/90 via-teal-50/50 to-cyan-50/90 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-cyan-950/40 border-emerald-300 dark:border-emerald-700/60'
                          }`}
                        >
                          <div className="p-3 space-y-2">
                            {/* Row 1: Header (Icon + Suggested Badge + Package Name + Dismiss X) */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                  ageCheck.isMismatch
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300'
                                    : 'bg-emerald-600 text-white'
                                }`}>
                                  {ageCheck.isMismatch ? <AlertTriangle className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[9px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                      Suggested Course
                                    </span>
                                    {isReviewDue && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300" title="Template verified 30+ days ago">
                                        ⏳ {pkg.days_since_review}d ago
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="text-xs font-black text-gray-900 dark:text-white truncate" title={pkg.package_name}>
                                    {pkg.package_name}
                                  </h4>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDismissPackage(pkg.id)}
                                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg transition-colors flex-shrink-0"
                                title="Dismiss suggestion for this session"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Row 2: Metadata (Meds & Tests count + Target Group) */}
                            <div className="flex items-center gap-2 text-[10px] text-gray-600 dark:text-gray-300">
                              <span className="px-2 py-0.5 rounded-full font-bold bg-white/90 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200">
                                {pkg.medicines?.length || 0} Meds • {pkg.tests?.length || 0} Tests
                              </span>
                              <span>
                                Target: <strong className="text-gray-800 dark:text-gray-200">{pkg.target_age_group}</strong>
                              </span>
                            </div>

                            {/* Row 3: Age Safety Alert (Clean full-width compact banner) */}
                            {ageCheck.isMismatch && (
                              <div className="p-2 rounded-lg bg-amber-100/90 dark:bg-amber-900/50 border border-amber-300/70 text-amber-950 dark:text-amber-200 text-[11px] font-semibold flex items-center gap-1.5 leading-tight">
                                <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0 text-amber-700 dark:text-amber-300" />
                                <span className="line-clamp-2">{ageCheck.warning}</span>
                              </div>
                            )}

                            {/* Row 4: Action Bar (Full width at bottom: Preview on left, Apply on right) */}
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-black/5 dark:border-white/5">
                              <button
                                type="button"
                                onClick={() => setPreviewPackage(isExpanded ? null : pkg)}
                                className="text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white underline underline-offset-2 transition-colors py-1"
                              >
                                {isExpanded ? 'Hide Items ↑' : 'Preview Items ↓'}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleApplyPackage(pkg)}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-sm transition-all active:scale-95 ${
                                  ageCheck.isMismatch
                                    ? 'bg-amber-600 hover:bg-amber-700'
                                    : 'bg-emerald-600 hover:bg-emerald-700'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Apply Course</span>
                              </button>
                            </div>
                          </div>

                          {isExpanded && (() => {
                            const pkgMergePreview = mergeMedicinesWithConflictResolution(
                              pkg.medicines || [],
                              pendingVoiceMeds.length > 0 ? pendingVoiceMeds : (consultationData.medications || [])
                            );
                            const pkgTestPreview = mergeTestsWithConflictResolution(
                              pkg.tests || [],
                              consultationData.testsRecommended || []
                            );

                            return (
                              <div className="p-3 bg-white/70 dark:bg-gray-900/60 border-t border-emerald-100 dark:border-gray-800 text-xs space-y-2.5">
                                {/* Conflict Resolution & Deduplication Summary Banner */}
                                {(pkgMergePreview.overlappingCount > 0 || pkgTestPreview.overlappingCount > 0 || pkgMergePreview.addedDictatedCount > 0) && (
                                  <div className="p-2 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-1">
                                    <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                                      <Sparkles className="w-3 h-3 flex-shrink-0 text-emerald-600" />
                                      <span>Smart Conflict Resolution:</span>
                                    </div>
                                    {pkgMergePreview.overlappingCount > 0 && (
                                      <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                                        ⚡ <strong>{pkgMergePreview.overlappingCount} Duplicate Medicine(s) Unified:</strong> {pkgMergePreview.overlappingNames.join(', ')}
                                      </p>
                                    )}
                                    {pkgTestPreview.overlappingCount > 0 && (
                                      <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                                        ⚡ <strong>{pkgTestPreview.overlappingCount} Duplicate Test(s) Unified:</strong> {pkgTestPreview.overlappingNames.join(', ')}
                                      </p>
                                    )}
                                    {pkgMergePreview.addedDictatedCount > 0 && (
                                      <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                                        🎤 <strong>+{pkgMergePreview.addedDictatedCount} Dictated Additions Kept:</strong> {pkgMergePreview.addedDictatedNames.join(', ')}
                                      </p>
                                    )}
                                  </div>
                                )}

                                <div className="space-y-2">
                                  <div className="space-y-1">
                                    <span className="font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide text-[9px]">
                                      Course Protocol Medicines:
                                    </span>
                                    <div className="space-y-1 bg-white dark:bg-gray-800 p-2 rounded-lg border border-gray-100 dark:border-gray-700">
                                      {(pkg.medicines || []).map((m, i) => {
                                        const isOverlapping = pkgMergePreview.overlappingNames.some(on => areMedsSame(on, m.name));
                                        return (
                                          <div key={i} className="flex items-center justify-between py-0.5 border-b border-gray-50 dark:border-gray-700 last:border-0 text-[11px]">
                                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                              <span className="font-bold truncate">{m.name}</span>
                                              <span className="text-gray-500 font-normal">({m.dosage})</span>
                                              {isOverlapping && (
                                                <span className="text-[8px] font-bold px-1 rounded bg-cyan-100 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300">
                                                  Unified
                                                </span>
                                              )}
                                            </div>
                                            <span className="text-gray-500 text-[10px] flex-shrink-0">{(m.timing || []).join('-')} • {m.duration}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {pkg.tests && pkg.tests.length > 0 && (
                                    <div className="space-y-1">
                                      <span className="font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide text-[9px]">
                                        Recommended Tests:
                                      </span>
                                      <div className="flex gap-1 flex-wrap">
                                        {pkg.tests.map((t, i) => {
                                          const isOverlappingTest = pkgTestPreview.overlappingNames.some(on => areTestsSame(on, t.name));
                                          return (
                                            <span key={i} className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 ${
                                              isOverlappingTest
                                                ? 'bg-cyan-50 text-cyan-800 border border-cyan-300 dark:bg-cyan-950/40 dark:text-cyan-300'
                                                : 'bg-purple-50 text-purple-700 border border-purple-200'
                                            }`}>
                                              <span>{t.name}</span>
                                              {isOverlappingTest && <span className="text-[8px] font-bold opacity-80">(Unified)</span>}
                                            </span>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {pkg.doctor_advice && (
                                    <div className="space-y-0.5">
                                      <span className="font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide text-[9px]">
                                        Advice:
                                      </span>
                                      <p className="text-gray-600 dark:text-gray-400 italic text-[11px]">"{pkg.doctor_advice}"</p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pending Voice-Dictated Medicines Card */}
                {pendingVoiceMeds.length > 0 && (
                  <div className="flex items-center justify-between p-3.5 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl animate-in fade-in duration-200">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 flex items-center justify-center text-indigo-600 dark:text-indigo-300 flex-shrink-0">
                        <Pill className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                          {pendingVoiceMeds.length} voice-dictated medicines available
                        </p>
                        <p className="text-[10px] text-indigo-600 dark:text-indigo-400">
                          Dictated in speech. Click to apply these medicines to prescription.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleKeepDictatedMeds}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 whitespace-nowrap"
                    >
                      Apply Dictated Meds
                    </button>
                  </div>
                )}

                <MedicationsSection
                  medications={consultationData.medications}
                  onUpdate={(medications) => updateConsultationData('medications', medications)}
                  language={language}
                  initialSnapshot={initialSnapshot}
                  packages={packages}
                  onApplyPackage={handleApplyPackage}
                  targetDoctorId={
                    String(user?.role || '').toLowerCase() === 'doctor'
                      ? user?.id
                      : (selectedPatient?.doctor_id || loadedConsultationDoctorId || null)
                  }
                  memoryRefreshKey={memoryRefreshKey}
                />
              </div>
              <div className="space-y-6">
                <TestsSection
                  tests={consultationData.testsRecommended}
                  onUpdate={(tests) => updateConsultationData('testsRecommended', tests)}
                  language={language}
                  initialSnapshot={initialSnapshot}
                  targetDoctorId={
                    String(user?.role || '').toLowerCase() === 'doctor'
                      ? user?.id
                      : (selectedPatient?.doctor_id || loadedConsultationDoctorId || null)
                  }
                  memoryRefreshKey={memoryRefreshKey}
                />
                <DoctorAdviceSection
                  advice={consultationData.doctorAdvice}
                  doctorAdviceStatus={consultationData.doctorAdviceStatus}
                  followUpDays={consultationData.followUpDays}
                  followUpValue={consultationData.followUpValue}
                  followUpUnit={consultationData.followUpUnit}
                  followUpDate={consultationData.followUpDate}
                  followUpInstructions={consultationData.followUpInstructions}
                  followUpStatus={consultationData.followUpStatus}
                  followUpIsSaved={consultationData.followUpIsSaved}
                  initialSnapshot={initialSnapshot}
                  onUpdate={(field, value) => updateConsultationData(field, value)}
                  language={language}
                />
              </div>
              <div className="bg-white dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
                <PatientReportsUpload
                  existingReports={[...visitReports, ...pendingVisitReports]}
                  stagedFiles={stagedVisitReports}
                  setStagedFiles={setStagedVisitReports}
                  onDeleteExistingReport={handleDeleteVisitReport}
                  language="en"
                  disabled={isSaving}
                />
              </div>
            </div>

            {/* Right Panel - Voice Panel (Visible on xl desktops) */}
            <div className="hidden xl:block order-last">
              <div>
                {isConsultationReadOnly ? (
                  <div className="p-6 bg-white dark:bg-gray-800/60 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm text-center space-y-2">
                    <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
                    <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200">Voice Locked</h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Currently assigned to Dr. {selectedPatient?.doctor_name || 'colleague'}.
                    </p>
                  </div>
                ) : (
                  <VoiceCapturePanel
                    isListening={isListening}
                    isProcessing={isExtractingData}
                    transcript={consultationData.voiceTranscript}
                    aiAnalysis={consultationData.aiAnalysis}
                    onToggleListening={toggleListening}
                    onTranscriptChange={(transcript) => updateConsultationData('voiceTranscript', transcript)}
                    onAIAnalysis={(analysis) => updateConsultationData('aiAnalysis', analysis)}
                    isExtracting={isExtractingVoiceData}
                    onExtract={handleExtractMedicalData}
                    language={language}
                    patientName={selectedPatient?.name}
                    doctorName={doctorProfile?.name || user?.name}
                  />
                )}
              </div>
            </div>

            {/* Mobile Voice Panel (Visible on mobile/md) */}
            <div className="lg:hidden order-1">
              {!isConsultationReadOnly && (
                <VoiceCapturePanel
                  isListening={isListening}
                  isProcessing={isExtractingData}
                  transcript={consultationData.voiceTranscript}
                  aiAnalysis={consultationData.aiAnalysis}
                  onToggleListening={toggleListening}
                  onTranscriptChange={(transcript) => updateConsultationData('voiceTranscript', transcript)}
                  onAIAnalysis={(analysis) => updateConsultationData('aiAnalysis', analysis)}
                  isExtracting={isExtractingVoiceData}
                  onExtract={handleExtractMedicalData}
                  language={language}
                  patientName={selectedPatient?.name}
                  doctorName={doctorProfile?.name || user?.name}
                />
              )}
            </div>

            <PastVisitsTimelineSection
              historyItems={pastVisitsState.historyItems}
              loading={pastVisitsState.loading}
              loadingMore={pastVisitsState.loadingMore}
              error={pastVisitsState.error}
              hasMore={pastVisitsState.hasMore}
              onLoadMore={pastVisitsState.loadMore}
              reports={selectedPatient?.reports}
              highlightedVisitId={highlightedPastVisitId}
              onPrintVisit={handlePrintPastVisit}
              printingVisitId={printingPastVisitId}
              onEditVisit={(visit) => {
                handleEditHistoricalConsultation(visit, selectedPatient);
                if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              language={language}
            />
          </div>
        )}
      </div>

      {/* ─── Floating Help Button (only on diagnosis form) ─── */}
      {selectedPatient && (
        <>
          {/* Floating Card: No Package Matched (Bottom-Right) */}
          {consultationData.diagnosisProvisional && matchedPackages.length === 0 && packages.length > 0 && !isConsultationReadOnly && (
            <div className="fixed bottom-20 right-6 z-40 bg-white/95 dark:bg-gray-800/95 backdrop-blur-md border border-gray-200 dark:border-gray-700 rounded-2xl p-3.5 shadow-xl max-w-xs animate-in fade-in slide-in-from-bottom-3 duration-300 flex items-center space-x-3 pointer-events-none">
              <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-gray-700/60 flex items-center justify-center text-gray-500 dark:text-gray-400 flex-shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">Course Package</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">No match</span>
                </div>
                <p className="text-xs font-semibold text-gray-700 dark:text-gray-200 truncate mt-0.5" title={`No package matched for ${consultationData.diagnosisProvisional}`}>
                  No package matched
                </p>
              </div>
            </div>
          )}

          {/* Trigger button */}
          <button
            onClick={() => setShowHelp(true)}
            className="fixed bottom-6 right-6 z-50 w-12 h-12 rounded-full bg-blue-600 text-white shadow-lg hover:bg-blue-700 hover:shadow-xl active:scale-95 transition-all flex items-center justify-center"
            title="Voice Commands & Shortcuts"
          >
            <HelpCircle className="w-6 h-6" />
          </button>

          {/* Modal overlay */}
          {showHelp && (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
              onClick={() => setShowHelp(false)}
            >
              <div
                className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 w-full max-w-lg max-h-[90vh] overflow-y-auto"
                onClick={e => e.stopPropagation()}
              >
                {/* Header */}
                <div className="sticky top-0 bg-white dark:bg-gray-800 px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between rounded-t-2xl">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">🎙️ Voice Commands Guide</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Doctor Consultation — How to speak</p>
                  </div>
                  <button onClick={() => setShowHelp(false)} className="p-2 rounded-xl hover:bg-gray-100 dark:bg-gray-800 text-gray-400 hover:text-gray-700 dark:text-gray-200 transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="px-6 py-4 space-y-5 text-sm">
                  {/* Diagnosis */}
                  <section>
                    <h4 className="font-bold text-blue-700 uppercase tracking-wide text-xs mb-2">📋 Diagnosis Fields</h4>
                    <ul className="space-y-1.5 text-gray-700 dark:text-gray-200">
                      <li>• Say <span className="font-semibold text-gray-900 dark:text-white">"Diagnosis is fever"</span> — fills Diagnosis</li>
                      <li>• Say <span className="font-semibold text-gray-900 dark:text-white">"Clinical notes are…"</span> — fills Clinical Notes</li>
                      <li>• Speak naturally — AI will extract and fill all fields on "Extract Medical Data"</li>
                    </ul>
                  </section>

                  {/* Medications & Tests */}
                  <section>
                    <h4 className="font-bold text-purple-700 uppercase tracking-wide text-xs mb-2">💊 Medications & Tests</h4>
                    <ul className="space-y-1.5 text-gray-700 dark:text-gray-200">
                      <li>• Say <span className="font-semibold text-gray-900 dark:text-white">"Give paracetamol 500mg twice daily"</span></li>
                      <li>• Say <span className="font-semibold text-gray-900 dark:text-white">"Recommend CBC and liver function test"</span></li>
                      <li>• Say <span className="font-semibold text-gray-900 dark:text-white">"Follow up after 7 days"</span></li>
                    </ul>
                  </section>

                  {/* Control Commands */}
                  <section>
                    <h4 className="font-bold text-green-700 uppercase tracking-wide text-xs mb-2">🔧 Control Commands</h4>
                    <ul className="space-y-1.5 text-gray-700 dark:text-gray-200">
                      <li>• <span className="font-semibold">"Extract Medical Data"</span> or <span className="font-semibold">"डेटा निकालो"</span> — AI extracts &amp; fills form</li>
                      <li>• <span className="font-semibold">"Save"</span> or <span className="font-semibold">"सेव"</span> — saves the consultation</li>
                      <li>• <span className="font-semibold">"Print"</span> or <span className="font-semibold">"प्रिंट"</span> — prints prescription</li>
                      <li>• <span className="font-semibold">"Clear all"</span> or <span className="font-semibold">"सब मिटाओ"</span> — resets form</li>
                    </ul>
                  </section>

                  {/* Keyboard Shortcuts */}
                  <section>
                    <h4 className="font-bold text-orange-700 uppercase tracking-wide text-xs mb-2">⌨️ Keyboard Shortcuts</h4>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        ['Spacebar', 'Toggle mic on/off'],
                        ['Ctrl + S', 'Save (browser default)'],
                        ['Tab', 'Move between fields'],
                        ['Enter', 'Confirm focused button'],
                      ].map(([key, desc]) => (
                        <div key={key} className="flex items-center gap-2">
                          <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded-lg text-xs font-mono font-bold text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 whitespace-nowrap">{key}</kbd>
                          <span className="text-gray-600 dark:text-gray-300 text-xs">{desc}</span>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Tips */}
                  <section className="bg-blue-50 bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4">
                    <h4 className="font-bold text-blue-800 text-xs uppercase tracking-wide mb-2">💡 Tips</h4>
                    <ul className="space-y-1 text-blue-700 text-xs">
                      <li>• Speak at a normal pace — not too fast, not too slow</li>
                      <li>• Quiet environment = better accuracy</li>
                      <li>• You can manually edit any field after voice input</li>
                      <li>• Use simple, clear sentences for best recognition</li>
                      <li>• Re-saving on the same day <strong>updates</strong> the existing record</li>
                    </ul>
                  </section>
                </div>

                <div className="px-6 pb-5">
                  <button
                    onClick={() => setShowHelp(false)}
                    className="w-full py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors"
                  >
                    Got it!
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      
      {(() => {
        // Loophole 2 Fix: Prefer fresh doctorProfile from API over stale user.clinic_info from JWT login time
        // doctorProfile is fetched fresh on every page load via doctorProfileAPI.getProfile()
        // user.clinic_info is set at login time and only updates on re-login or page refresh
        const effectiveDoctorProfile = printingPastConsultation
          ? {
              ...printingPastConsultation.doctorProfile,
              organization_name: user?.organization_name || '',
              clinic_id: user?.clinic_id || selectedPatient?.clinic_id || null,
              clinic_info: {
                ...(user?.clinic_info || {}),
                ...(doctorProfile?.clinic_info || {})
              }
            }
          : {
              ...doctorProfile,
              clinic_info: {
                ...(user?.clinic_info || {}),
                ...(doctorProfile?.clinic_info || {})
              }
            };
        const template = effectiveDoctorProfile?.clinic_info?.prescription_template
          || 'PrintPrescription';
        const activePatient = selectedPatientRef.current || selectedPatient;
        const effectiveConsultation = printingPastConsultation
          ? printingPastConsultation.consultation
          : {
              ...consultationData,
              chiefComplaint: consultationData.chiefComplaint !== undefined
                ? consultationData.chiefComplaint
                : (activePatient?.chief_complaint || ''),
              history: consultationData.history || activePatient?.history || ''
            };
        const modalProps = {
          isOpen: isPrintModalOpen,
          onClose: () => {
            setIsPrintModalOpen(false);
            setPrintingPastConsultation(null);
          },
          patient: activePatient,
          consultation: effectiveConsultation,
          doctorProfile: effectiveDoctorProfile,
          previousSnapshot: printingPastConsultation
            ? null
            : (lastPrintedSnapshot || baselinePaperSnapshot || initialSnapshot),
          onPrintSuccess: () => {
            if (!printingPastConsultation) {
              setLastPrintedSnapshot(buildPrintSnapshot(effectiveConsultation));
            }
          }
        };

        switch (template) {
          case 'PrintPrescriptionNoFooter':
            return <PrintPrescriptionNoFooterModal {...modalProps} />;
          case 'PrintPrescriptionNoHeader':
            return <PrintPrescriptionNoHeaderModal {...modalProps} />;
          case 'PrintPrescriptionNoHeaderNoFooter':
            return <PrintPrescriptionNoHeaderNoFooterModal {...modalProps} />;
          case 'PrintPrescriptionOnlyBigHeader':
            return <PrintPrescriptionOnlyBigHeaderModal {...modalProps} />;
          case 'PrintPrescriptionSidebarLayout':
            return <PrintPrescriptionSidebarLayoutModal {...modalProps} />;
          case 'PrintPrescriptionPreprintedSidebar':
            return <PrintPrescriptionPreprintedSidebarModal {...modalProps} />;
          case 'PrintPrescription':
          default:
            return <PrintPrescriptionModal {...modalProps} />;
        }
      })()}

      {/* ─── Assign / Re-assign Doctor Modal ─── */}
      <AssignDoctorModal
        isOpen={showAssignModal}
        onClose={() => setShowAssignModal(false)}
        patient={selectedPatient}
        currentDoctorId={user?.id}
        onSuccess={(transferResult) => {
          if (selectedPatient && Number(selectedPatient.id) === Number(transferResult.patientId)) {
            setSelectedPatient(prev => ({
              ...prev,
              doctor_id: transferResult.newDoctorId,
              doctor_name: transferResult.newDoctorName,
              assigned_from_doctor_id: transferResult.previousDoctorId,
              assigned_from_doctor_name: transferResult.previousDoctorName,
              status: transferResult.status
            }));
          }
          fetchTodayPage(todayPage);
          if (fetchPrevPage) fetchPrevPage(prevPage);
        }}
      />

      {/* ─── On-Demand Patient Lab Reports Reviewer Modal ─── */}
      <PatientReportsReviewerModal
        isOpen={showReportsModal}
        onClose={() => setShowReportsModal(false)}
        reports={selectedPatient?.reports || []}
        patientName={selectedPatient?.name || 'Patient'}
        language={language}
      />
    </div>
  );
}



// PreviousPatientRegister.jsx
// Staff-authenticated page to register historical/previous patients
// Uses the same field components as the main PatientForm (BirthHistorySection, etc.)
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { patientAPI, clinicSettingsAPI, staffAPI, consultationAPI } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { buildDraftKey, readFormDraft, confirmClearForm } from "../utils/formDraft.util";
import { useFormDraftSync } from "../hooks/useFormDraft";
import toast from "react-hot-toast";
import { Helmet } from "react-helmet";
import {
  User, Activity,
  Loader2, CheckCircle2, ArrowLeft,
  ClipboardList, Heart, Thermometer, Clock, Brain, Baby, Stethoscope,
  Pill, FlaskConical, Plus, Trash2, Tag, UserPlus, History, RotateCcw, Calendar
} from "lucide-react";
import BirthHistorySection from "../components/receptionist/BirthHistorySection";
import RecentPatients from "../components/receptionist/RecentPatients";
import PatientReportsUpload from "../components/receptionist/PatientReportsUpload";
import { getTodayIST } from "../utils/date.util";

// ─── Specialty field visibility map ────────────────────────────────────────
const SPECIALTY_FIELD_MAP = {
  pediatric_neurology:  ["birth_history", "head_circumference", "milestones", "examination"],
  pediatric_general:    ["birth_history", "head_circumference"],
  neonatology:          ["birth_history", "head_circumference"],
  general_neurology:    ["examination"],
  neurosurgery:         ["examination"],
  general_clinic:       [],
};

const getSpecialtyFields = (subtypeKey) => {
  if (!subtypeKey) return [];
  const key = subtypeKey.toLowerCase();
  for (const [mapKey, fields] of Object.entries(SPECIALTY_FIELD_MAP)) {
    if (key.includes(mapKey) || mapKey.includes(key)) return fields;
  }
  return [];
};

// ─── Reusable Section wrapper ───────────────────────────────────────────────
const Section = ({ icon: Icon, title, color = "indigo", badge, action, children }) => {
  const colorMap = {
    indigo:  "bg-indigo-50 text-indigo-600",
    purple:  "bg-purple-50 text-purple-600",
    teal:    "bg-teal-50 text-teal-600",
    rose:    "bg-rose-50 text-rose-600",
    amber:   "bg-amber-50 text-amber-600",
    blue:    "bg-blue-50 text-blue-600",
    emerald: "bg-emerald-50 text-emerald-600",
    pink:    "bg-pink-50 text-pink-600",
  };
  return (
    <div className="bg-white dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <span className={`p-1.5 rounded-lg ${colorMap[color] || colorMap.indigo}`}>
            <Icon className="w-4 h-4" />
          </span>
          {title}
          {badge && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-medium">
              {badge}
            </span>
          )}
        </h2>
        {action && <div>{action}</div>}
      </div>
      {children}
    </div>
  );
};

// ─── Field label helper ─────────────────────────────────────────────────────
const Field = ({ label, required, children, hint }) => (
  <div className="flex flex-col gap-1">
    <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
      {label} {required && <span className="text-rose-500">*</span>}
    </label>
    {children}
    {hint && <p className="text-[10px] text-gray-400">{hint}</p>}
  </div>
);

const inputCls = "w-full border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition placeholder-gray-300 dark:placeholder-gray-600";
const textareaCls = `${inputCls} resize-none`;

// ─── Default birth_history object (same structure as PatientForm) ───────────
const EMPTY_BIRTH_HISTORY = {
  term_status: "",
  birth_weight: "",
  cried_after_birth: null,
  nicu_stay: "",
  vent_support: null,
  vent_days: "",
  neonatal_seizures: null,
  hypoglycemia: null,
  other: "",
};

const DEFAULT_MEDICATION = () => ({
  id: 1,
  name: "",
  dosage: "1 tab",
  timing: "BD",
  foodRelation: "After Food",
  duration: "Ongoing",
  instructions: ""
});

const DEFAULT_TEST = () => ({
  id: 1,
  name: "",
  category: "General",
  urgency: "routine",
  instructions: ""
});

const getEmptyForm = (defaultDoctorId = "") => ({
  name: "", date_of_birth: "", gender: "male",
  phone: "", email: "", address: "",
  doctor_id: defaultDoctorId,
  patient_clinic_type: "",
  previous_visit_date: "",
  weight: "", height: "", bp: "", temperature: "", pulse_rate: "",
  head_circumference_cm: "",
  birth_history: { ...EMPTY_BIRTH_HISTORY },
  milestones: "",
  examination: "",
  chief_complaint: "", diagnosis: "",
  medications_history: "", doctor_notes: "",
});

const formatDateInput = (val) => {
  if (!val) return "";
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  }
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const d = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const mapTimingFromConsult = (rawTiming) => {
  if (!rawTiming) return "BD";
  if (Array.isArray(rawTiming)) {
    const lower = rawTiming.map(t => String(t).toLowerCase());
    if (lower.includes("morning") && lower.includes("afternoon") && lower.includes("evening") && lower.includes("night")) return "QID";
    if (lower.includes("morning") && lower.includes("afternoon") && lower.includes("night")) return "TDS";
    if (lower.includes("morning") && lower.includes("night")) return "BD";
    if (lower.length === 1 && lower[0] === "night") return "HS";
    if (lower.length === 1 && lower[0] === "morning") return "OD";
  } else if (typeof rawTiming === "object") {
    const active = ["morning", "afternoon", "evening", "night"].filter(k => rawTiming[k]);
    if (active.length === 4) return "QID";
    if (active.length === 3) return "TDS";
    if (active.includes("morning") && active.includes("night")) return "BD";
    if (active.length === 1 && active[0] === "night") return "HS";
    if (active.length === 1 && active[0] === "morning") return "OD";
  }
  const str = String(rawTiming).toUpperCase();
  if (["OD", "BD", "TDS", "QID", "HS", "SOS", "WEEKLY"].includes(str)) {
    return str === "WEEKLY" ? "Weekly" : str;
  }
  return "BD";
};

const mapFoodFromConsult = (rawFood) => {
  const lower = String(rawFood || "").toLowerCase();
  if (lower.includes("before")) return "Before Food";
  if (lower.includes("with")) return "With Food";
  if (lower.includes("empty")) return "Empty Stomach";
  if (lower.includes("no") || lower.includes("any")) return "Any time";
  return "After Food";
};

const mapCategoryFromConsult = (rawCat) => {
  const lower = String(rawCat || "").toLowerCase();
  if (lower.includes("blood")) return "Blood Tests";
  if (lower.includes("imag")) return "Imaging";
  if (lower.includes("lab")) return "Laboratory";
  if (lower.includes("card")) return "Cardiac";
  if (lower.includes("neuro")) return "Neurology";
  if (lower.includes("other")) return "Other";
  return "General";
};

const parseTimingArray = (rawTiming) => {
  if (Array.isArray(rawTiming) && rawTiming.length > 0) return rawTiming;
  if (typeof rawTiming === "object" && rawTiming !== null) {
    const active = ["morning", "afternoon", "evening", "night"].filter(k => rawTiming[k]);
    if (active.length > 0) return active;
  }
  const s = String(rawTiming || "").toUpperCase();
  if (s.includes("QID")) return ["morning", "afternoon", "evening", "night"];
  if (s.includes("TDS")) return ["morning", "afternoon", "night"];
  if (s.includes("BD")) return ["morning", "night"];
  if (s.includes("HS") || s.includes("NIGHT")) return ["night"];
  return ["morning"];
};

const parseFoodRelation = (raw) => {
  const lower = String(raw || "").toLowerCase();
  if (lower.includes("before")) return "beforeFood";
  if (lower.includes("with")) return "withFood";
  if (lower.includes("no") || lower.includes("any")) return "noRelation";
  return "afterFood";
};

const parseTestCategory = (rawCat) => {
  const lower = String(rawCat || "").toLowerCase();
  if (lower.includes("blood") || lower.includes("fbs") || lower.includes("cbc") || lower.includes("lft") || lower.includes("kft") || lower.includes("lipid") || lower.includes("hba1c") || lower.includes("thyroid")) return "blood";
  if (lower.includes("imag") || lower.includes("x-ray") || lower.includes("mri") || lower.includes("ct") || lower.includes("ultra") || lower.includes("usg")) return "imaging";
  if (lower.includes("lab") || lower.includes("urine") || lower.includes("stool") || lower.includes("culture") || lower.includes("swab")) return "laboratory";
  if (lower.includes("card") || lower.includes("ecg") || lower.includes("echo")) return "cardiac";
  return "other";
};

const normalizeMedsForForm = (rawMeds) => {
  if (!Array.isArray(rawMeds) || rawMeds.length === 0) return [DEFAULT_MEDICATION()];
  const mapped = rawMeds
    .filter(m => m && (m.name || "").trim())
    .map((m, idx) => ({
      id: m.id || Date.now() + idx,
      name: m.name || "",
      dosage: m.dosage || "",
      timing: mapTimingFromConsult(m.timing),
      foodRelation: mapFoodFromConsult(m.foodRelation),
      duration: m.duration || "",
      instructions: m.instructions || "",
    }));
  return mapped.length > 0 ? mapped : [DEFAULT_MEDICATION()];
};

const normalizeTestsForForm = (rawTests) => {
  if (!Array.isArray(rawTests) || rawTests.length === 0) return [DEFAULT_TEST()];
  const mapped = rawTests
    .filter(t => t && ((typeof t === "string" ? t : t.name) || "").trim())
    .map((t, idx) => ({
      id: (typeof t === "object" && t.id) ? t.id : Date.now() + idx,
      name: typeof t === "string" ? t : (t.name || ""),
      category: mapCategoryFromConsult(typeof t === "object" ? t.category : "General"),
      urgency: (typeof t === "object" && ["routine", "urgent", "stat"].includes(t.urgency)) ? t.urgency : "routine",
      instructions: (typeof t === "object" && t.instructions) ? t.instructions : "",
    }));
  return mapped.length > 0 ? mapped : [DEFAULT_TEST()];
};

const EDIT_STATUS_META = {
  completed: { label: "Completed", cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800" },
  historical: { label: "Historical", cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800" },
  "in progress": { label: "In Progress", cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800" },
  in: { label: "Waiting", cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800" },
  scheduled: { label: "Scheduled", cls: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800" },
  hold: { label: "Hold", cls: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800" },
  cancelled: { label: "Cancelled", cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800" },
};

// ─── Main Component ──────────────────────────────────────────────────────────
const PreviousPatientRegister = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [initialPrevDraft] = useState(() =>
    readFormDraft(buildDraftKey("previous_patient_register", { user, entityId: "new" }))
  );

  // ── State ─────────────────────────────────────────────────────────────────
  const [allTypes, setAllTypes] = useState([]);
  const [selectedTypeIds, setSelectedTypeIds] = useState([]);
  const [clinicDoctors, setClinicDoctors] = useState([]);
  const [availableMedicines, setAvailableMedicines] = useState([]);
  const [availableTests, setAvailableTests] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const registrationIdempotencyKeyRef = useRef(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `prev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [localReports, setLocalReports] = useState([]);
  const [existingReports, setExistingReports] = useState([]);

  // ── Sidebar & Edit Mode State ─────────────────────────────────────────────
  const [sidebarPatients, setSidebarPatients] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loadingSidebar, setLoadingSidebar] = useState(false);
  const [loadingPatientDetails, setLoadingPatientDetails] = useState(false);
  const [editingPatient, setEditingPatient] = useState(null);
  const [patientVisits, setPatientVisits] = useState([]);
  const [selectedVisitId, setSelectedVisitId] = useState(null);
  const [patientConsultations, setPatientConsultations] = useState([]);
  const [selectedConsultationId, setSelectedConsultationId] = useState(null);
  const initialSnapshotRef = useRef(null);

  // Dynamic medications list (Add More)
  const [medications, setMedications] = useState(() =>
    Array.isArray(initialPrevDraft?.medications) && initialPrevDraft.medications.length > 0
      ? initialPrevDraft.medications
      : [DEFAULT_MEDICATION()]
  );

  // Dynamic tests recommended list (Add More)
  const [testsRecommended, setTestsRecommended] = useState(() =>
    Array.isArray(initialPrevDraft?.testsRecommended) && initialPrevDraft.testsRecommended.length > 0
      ? initialPrevDraft.testsRecommended
      : [DEFAULT_TEST()]
  );

  const [form, setForm] = useState(() => {
    const base = getEmptyForm();
    if (!initialPrevDraft?.form) return base;
    return {
      ...base,
      ...initialPrevDraft.form,
      birth_history: {
        ...base.birth_history,
        ...(initialPrevDraft.form.birth_history || {}),
      },
    };
  });

  const prevDraftKey = buildDraftKey("previous_patient_register", {
    user,
    entityId: editingPatient?.id || "new",
  });
  const { clearDraft: clearPrevDraft } = useFormDraftSync({
    draftKey: prevDraftKey,
    value: { form, medications, testsRecommended },
    enabled: Boolean(user?.id) && !loadingPatientDetails,
    shouldPersist: (val) => {
      const f = val?.form || {};
      const hasMeds = Array.isArray(val?.medications) && val.medications.some(m => (m?.name || "").trim());
      const hasTests = Array.isArray(val?.testsRecommended) && val.testsRecommended.some(t => (t?.name || "").trim());
      return Boolean(
        f.name || f.phone || f.date_of_birth || f.email || f.address ||
        f.chief_complaint || f.diagnosis || f.doctor_notes || f.milestones || f.examination ||
        f.bp || f.temperature || f.weight || f.height || f.pulse_rate || f.head_circumference_cm ||
        hasMeds || hasTests
      );
    },
  });

  // ── Medicine Helpers (Add More, Update, Remove) ──────────────────────────
  const handleAddMedicine = (medData = null) => {
    setMedications(prev => [
      ...prev,
      {
        id: Date.now(),
        name: medData?.name || "",
        dosage: medData?.dosage || "1 tab",
        timing: medData?.timing || "BD",
        foodRelation: medData?.foodRelation || "After Food",
        duration: medData?.duration || "Ongoing",
        instructions: medData?.instructions || ""
      }
    ]);
  };

  const handleUpdateMedicine = (index, field, value) => {
    setMedications(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleRemoveMedicine = (index) => {
    setMedications(prev => {
      if (prev.length <= 1) {
        return [{ id: Date.now(), name: "", dosage: "", timing: "BD", foodRelation: "After Food", duration: "Ongoing", instructions: "" }];
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  // ── Test Helpers (Add More, Update, Remove) ──────────────────────────────
  const handleAddTest = (testData = null) => {
    setTestsRecommended(prev => [
      ...prev,
      {
        id: Date.now(),
        name: typeof testData === 'string' ? testData : (testData?.name || ""),
        category: testData?.category || "General",
        urgency: testData?.urgency || "routine",
        instructions: testData?.instructions || ""
      }
    ]);
  };

  const handleUpdateTest = (index, field, value) => {
    setTestsRecommended(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleRemoveTest = (index) => {
    setTestsRecommended(prev => {
      if (prev.length <= 1) {
        return [{ id: Date.now(), name: "", category: "General", urgency: "routine", instructions: "" }];
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  // ── Fetch clinic types, doctors, medicines & tests ────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const [allRes, selRes, docsRes] = await Promise.all([
          clinicSettingsAPI.getTypes(),
          clinicSettingsAPI.getSelectedTypes(),
          staffAPI.getDoctors().catch(() => ({ data: { doctors: [] } }))
        ]);
        const types = Array.isArray(allRes?.data) ? allRes.data : (allRes?.data?.data || []);
        const selected = Array.isArray(selRes?.data) ? selRes.data : (selRes?.data?.data || []);
        const rawDocs = docsRes?.data?.doctors || docsRes?.data?.data?.doctors || docsRes?.data || [];
        const docs = Array.isArray(rawDocs) ? rawDocs : [];
        setAllTypes(types);
        setSelectedTypeIds(selected);
        setClinicDoctors(docs);

        // Auto-select doctor if only 1 doctor exists in clinic (new mode only)
        if (docs.length === 1) {
          setForm((prev) => prev.doctor_id ? prev : ({ ...prev, doctor_id: String(docs[0].id) }));
        }

        // Fetch clinic medicines for autocomplete
        clinicSettingsAPI.getMedicines().then(res => {
          const list = Array.isArray(res?.data) ? res.data : (res?.data?.data || []);
          if (Array.isArray(list)) setAvailableMedicines(list);
        }).catch(() => {});

        // Fetch clinic tests for autocomplete and quick-select
        clinicSettingsAPI.getTests().then(res => {
          const list = Array.isArray(res?.data) ? res.data : (res?.data?.data || []);
          if (Array.isArray(list)) setAvailableTests(list);
        }).catch(() => {});
      } catch (err) {
        console.error("Failed to load clinic settings/doctors:", err);
        toast.error("Could not load clinic type or doctor settings.");
      }
    };
    load();
  }, []);

  // ── Debounce sidebar search ───────────────────────────────────────────────
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // ── Fetch patients for reload sidebar ─────────────────────────────────────
  const fetchSidebarPatients = useCallback(async (queryStr = debouncedSearch) => {
    try {
      setLoadingSidebar(true);
      const res = await patientAPI.getAllPatients({
        page: 1,
        limit: 25,
        search: queryStr || undefined,
        deduplicate: true,
        source: "Previous Patient Registration page",
      });
      const list = res?.data?.patients || [];
      setSidebarPatients(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("Failed to fetch patients for sidebar:", err);
    } finally {
      setLoadingSidebar(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchSidebarPatients(debouncedSearch);
  }, [debouncedSearch, fetchSidebarPatients]);

  // ── Populate form from patient + consultation ─────────────────────────────
  const populateEditorState = useCallback((patientObj, consultObj) => {
    const bh = (patientObj?.birth_history && typeof patientObj.birth_history === "object")
      ? patientObj.birth_history
      : {};
    const consultVitals = (consultObj?.vitals && typeof consultObj.vitals === "object")
      ? consultObj.vitals
      : {};
    const patientVitals = (patientObj?.vitals && typeof patientObj.vitals === "object")
      ? patientObj.vitals
      : {};
    const bhVitals = (bh?.vitals && typeof bh.vitals === "object") ? bh.vitals : {};

    const resolvedVitals = {
      bp: consultVitals.bp ?? patientObj?.bp ?? patientVitals.bp ?? bhVitals.bp ?? "",
      temperature: consultVitals.temperature ?? patientObj?.temperature ?? patientVitals.temperature ?? bhVitals.temperature ?? "",
      pulse_rate: consultVitals.pulse_rate ?? patientObj?.pulse_rate ?? patientVitals.pulse_rate ?? bhVitals.pulse_rate ?? "",
      weight: consultVitals.weight ?? patientObj?.weight ?? patientVitals.weight ?? bhVitals.weight ?? "",
      height: consultVitals.height ?? patientObj?.height ?? patientObj?.height_cm ?? patientVitals.height ?? bhVitals.height ?? "",
      head_circumference_cm: consultVitals.head_circumference_cm ?? patientObj?.head_circumference_cm ?? patientVitals.head_circumference_cm ?? bhVitals.head_circumference_cm ?? "",
    };

    const nextBirthHistory = {
      ...EMPTY_BIRTH_HISTORY,
      ...Object.keys(EMPTY_BIRTH_HISTORY).reduce((acc, key) => {
        if (bh[key] !== undefined) acc[key] = bh[key];
        return acc;
      }, {}),
    };

    const nextForm = {
      name: patientObj?.name || "",
      date_of_birth: formatDateInput(patientObj?.date_of_birth),
      gender: patientObj?.gender || "male",
      phone: patientObj?.phone || "",
      email: patientObj?.email || "",
      address: patientObj?.address || "",
      doctor_id: consultObj?.doctor_id
        ? String(consultObj.doctor_id)
        : (patientObj?.doctor_id ? String(patientObj.doctor_id) : ""),
      patient_clinic_type: patientObj?.patient_clinic_type || "",
      previous_visit_date: formatDateInput(patientObj?.previous_visit_date || consultObj?.created_at),
      weight: resolvedVitals.weight !== null ? String(resolvedVitals.weight) : "",
      height: resolvedVitals.height !== null ? String(resolvedVitals.height) : "",
      bp: resolvedVitals.bp !== null ? String(resolvedVitals.bp) : "",
      temperature: resolvedVitals.temperature !== null ? String(resolvedVitals.temperature) : "",
      pulse_rate: resolvedVitals.pulse_rate !== null ? String(resolvedVitals.pulse_rate) : "",
      head_circumference_cm: resolvedVitals.head_circumference_cm !== null ? String(resolvedVitals.head_circumference_cm) : "",
      birth_history: nextBirthHistory,
      milestones: consultObj?.development_history || patientObj?.milestones || bh?.developmental_milestones || "",
      examination: consultObj?.examination || patientObj?.examination || bh?.examination || "",
      chief_complaint: consultObj?.chief_complaint || patientObj?.chief_complaint || "",
      diagnosis: consultObj?.diagnosis_provisional || bh?.diagnosis || "",
      medications_history: bh?.medications_history || "",
      doctor_notes: consultObj?.diagnosis_notes || bh?.doctor_notes || "",
    };

    const rawMeds = consultObj?.medications ?? bh?.medications ?? [];
    const rawTests = consultObj?.tests_recommended ?? bh?.tests_recommended ?? [];
    const nextMeds = normalizeMedsForForm(rawMeds);
    const nextTests = normalizeTestsForForm(rawTests);

    setForm(nextForm);
    setMedications(nextMeds);
    setTestsRecommended(nextTests);

    initialSnapshotRef.current = {
      form: JSON.parse(JSON.stringify(nextForm)),
      medications: JSON.parse(JSON.stringify(nextMeds)),
      testsRecommended: JSON.parse(JSON.stringify(nextTests)),
    };
  }, []);

  // ── Reset back to New Historical Registration mode ────────────────────────
  const resetEditorToEmpty = () => {
    clearPrevDraft(true);
    localReports.forEach(item => {
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    const defaultDocId = clinicDoctors.length === 1 ? String(clinicDoctors[0].id) : "";
    setEditingPatient(null);
    setPatientVisits([]);
    setSelectedVisitId(null);
    setPatientConsultations([]);
    setSelectedConsultationId(null);
    setExistingReports([]);
    setLocalReports([]);
    setForm(getEmptyForm(defaultDocId));
    setMedications([DEFAULT_MEDICATION()]);
    setTestsRecommended([DEFAULT_TEST()]);
    initialSnapshotRef.current = null;
  };

  const handleResetToNewMode = () => {
    resetEditorToEmpty();
  };

  const handleClearForm = () => {
    if (!confirmClearForm("Are you sure you want to clear this form? All unsaved patient & clinical details will be lost.")) {
      return;
    }
    if (editingPatient) {
      clearPrevDraft(true);
      const defaultDocId = clinicDoctors.length === 1 ? String(clinicDoctors[0].id) : "";
      setForm(getEmptyForm(defaultDocId));
      setMedications([DEFAULT_MEDICATION()]);
      setTestsRecommended([DEFAULT_TEST()]);
      setLocalReports([]);
    } else {
      resetEditorToEmpty();
    }
    toast.success("Form cleared");
  };

  // ── Load existing patient into form ───────────────────────────────────────
  const handleLoadPatient = async (patient) => {
    try {
      setLoadingPatientDetails(true);
      const [patRes, consultRes, visitsRes] = await Promise.all([
        patientAPI.getPatientById(patient.id),
        consultationAPI.getConsultationsByPatientId(patient.id, { limit: 50 }).catch(err => {
          console.error("Failed to load patient consultations:", err);
          toast.error("Could not load consultation details.");
          return { data: { consultations: [] } };
        }),
        patientAPI.getPatientVisits(patient.id).catch(err => {
          console.error("Failed to load patient visits:", err);
          toast.error("Could not load the patient's visit list.");
          return { data: { visits: [] } };
        }),
      ]);

      const fullPatient = patRes?.data || patient;
      const consultList = Array.isArray(consultRes?.data?.consultations)
        ? consultRes.data.consultations
        : [];
      const visitList = Array.isArray(visitsRes?.data?.visits) ? visitsRes.data.visits : [];
      const selectedVisit = visitList.find(v => Number(v.id) === Number(fullPatient.id));
      const visitConsultations = consultList.filter(c => Number(c.patient_id) === Number(fullPatient.id));
      const primaryConsult = visitConsultations[0] || null;

      localReports.forEach(item => {
        if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      setLocalReports([]);
      setEditingPatient(fullPatient);
      setPatientVisits(visitList);
      setSelectedVisitId(selectedVisit?.id || fullPatient.id);
      setPatientConsultations(visitConsultations);
      setSelectedConsultationId(primaryConsult?.id || null);
      setExistingReports(Array.isArray(fullPatient.reports) ? fullPatient.reports : []);
      populateEditorState(fullPatient, primaryConsult);

      const editDraft = readFormDraft(buildDraftKey("previous_patient_register", { user, entityId: fullPatient.id }));
      if (editDraft) {
        if (editDraft.form) setForm(prev => ({ ...prev, ...editDraft.form }));
        if (Array.isArray(editDraft.medications) && editDraft.medications.length > 0) {
          setMedications(editDraft.medications);
        }
        if (Array.isArray(editDraft.testsRecommended) && editDraft.testsRecommended.length > 0) {
          setTestsRecommended(editDraft.testsRecommended);
        }
        toast.success(`Restored unsaved draft for ${fullPatient.name}`);
      } else {
        toast.success(`Loaded ${fullPatient.name} for editing`);
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Failed to load patient details:", err);
      toast.error("Could not load patient record details");
    } finally {
      setLoadingPatientDetails(false);
    }
  };

  const handleSelectVisit = (visitIdStr) => {
    const visit = patientVisits.find(v => Number(v.id) === Number(visitIdStr));
    if (!visit || !editingPatient || Number(visit.id) === Number(editingPatient.id)) return;
    handleLoadPatient({ ...editingPatient, id: visit.id });
  };

  // ── Switch consultation in Edit Mode ──────────────────────────────────────
  const handleSelectConsultation = (consultIdStr) => {
    const consultId = consultIdStr ? Number(consultIdStr) : null;
    const chosen = patientConsultations.find(c => Number(c.id) === consultId) || null;
    setSelectedConsultationId(chosen?.id || null);
    if (editingPatient) {
      populateEditorState(editingPatient, chosen);
    }
  };

  // ── Delete existing uploaded report ───────────────────────────────────────
  const handleDeleteExistingReport = async (report) => {
    if (!editingPatient?.id) return;
    try {
      const res = await patientAPI.deleteReport(editingPatient.id, report.path);
      if (res?.success) {
        const nextReports = existingReports.filter(r => r.path !== report.path);
        setExistingReports(nextReports);
        setEditingPatient(prev => prev ? { ...prev, reports: nextReports } : prev);
        setSidebarPatients(prev => prev.map(p => (
          Number(p.id) === Number(editingPatient.id) ? { ...p, reports: nextReports } : p
        )));
        toast.success("Report deleted");
      } else {
        toast.error(res?.message || "Failed to delete report");
      }
    } catch (err) {
      console.error("Failed to delete report:", err);
      toast.error("Failed to delete report");
    }
  };
  // ── Patient type options (clinic's selected types) ───────────────────────
  const patientTypeOptions = allTypes.filter((t) =>
    selectedTypeIds.map(Number).includes(Number(t.id))
  );
  const displayTypeOptions = patientTypeOptions.length > 0 ? patientTypeOptions : allTypes;

  // ── Specialty visibility ─────────────────────────────────────────────────
  const specialtyFields = getSpecialtyFields(form.patient_clinic_type);
  const show = (field) => specialtyFields.includes(field);
  const isPediatric = show("birth_history") || show("head_circumference");

  // ── Generic form change ──────────────────────────────────────────────────
  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "weight") {
      const sanitized = value.replace(/[^\d.]/g, "");
      const num = parseFloat(sanitized);
      const nextWeight = !isNaN(num) && num > 635 ? "635" : sanitized;
      setForm((prev) => ({ ...prev, weight: nextWeight }));
      return;
    }
    if (name === "height") {
      const sanitized = value.replace(/[^\d.]/g, "");
      const num = parseFloat(sanitized);
      const nextHeight = !isNaN(num) && num > 250 ? "250" : sanitized;
      setForm((prev) => ({ ...prev, height: nextHeight }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  // ── Birth history change (from BirthHistorySection — matches PatientForm API) ──
  const handleBirthHistoryChange = (field, value) => {
    // BirthHistorySection calls onChange('birth_history', {...}) 
    if (field === "birth_history") {
      setForm((prev) => ({ ...prev, birth_history: value }));
    } else {
      setForm((prev) => ({ ...prev, [field]: value }));
    }
  };

  // ── Validation ───────────────────────────────────────────────────────────
  const validate = () => {
    const trimmedName = form.name.trim();
    if (!trimmedName || trimmedName.length < 2) {
      toast.error("Patient name must be at least 2 characters");
      return false;
    }
    if (!editingPatient && !form.date_of_birth) {
      toast.error("Date of birth is required");
      return false;
    }
    if (!form.gender) { toast.error("Gender is required"); return false; }
    if (!editingPatient && clinicDoctors.length > 0 && !form.doctor_id) {
      toast.error("Please select a consulting doctor");
      return false;
    }
    if (!editingPatient && !form.chief_complaint.trim()) {
      toast.error("Chief Complaint (Last Visit) is required in the top section");
      return false;
    }
    if (form.weight && String(form.weight).trim() !== "") {
      const wNum = parseFloat(form.weight);
      if (isNaN(wNum) || wNum < 1 || wNum > 635) {
        toast.error("Weight must be between 1 and 635 kg");
        return false;
      }
    }
    if (form.height && String(form.height).trim() !== "") {
      const hNum = parseFloat(form.height);
      if (isNaN(hNum) || hNum < 1 || hNum > 250) {
        toast.error("Height must be between 1 and 250 cm");
        return false;
      }
    }
    return true;
  };

  // ── Submit (Create Historical OR Diff-Update Existing Patient) ───────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!validate()) return;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      // Filter out empty medication and test rows
      const validMeds = medications.filter(m => m.name && m.name.trim());
      const validTests = testsRecommended.filter(t => t.name && t.name.trim());

      const medsHistoryText = validMeds.map(m => {
        const parts = [m.name.trim()];
        if (m.dosage) parts.push(m.dosage);
        if (m.timing) parts.push(`(${m.timing})`);
        if (m.foodRelation) parts.push(m.foodRelation);
        if (m.duration) parts.push(m.duration);
        if (m.instructions) parts.push(`[${m.instructions}]`);
        return parts.join(" · ");
      }).join("\n") || form.medications_history || null;

      const formattedMedsForConsult = validMeds.map((m, idx) => ({
        id: m.id ?? (idx + 1),
        ...(m.medicine_id != null ? { medicine_id: m.medicine_id } : {}),
        ...(m.generic_name ? { generic_name: m.generic_name } : {}),
        ...(m.medicine_type ? { medicine_type: m.medicine_type } : {}),
        ...(m.strength ? { strength: m.strength } : {}),
        ...(m.dose_unit ? { dose_unit: m.dose_unit } : {}),
        ...(m.route ? { route: m.route } : {}),
        ...(m.frequency ? { frequency: m.frequency } : {}),
        ...(m.pattern ? { pattern: m.pattern } : {}),
        name: m.name.trim(),
        dosage: m.dosage?.trim() || "1 tab",
        timing: parseTimingArray(m.timing),
        duration: m.duration?.trim() || "Ongoing",
        foodRelation: parseFoodRelation(m.foodRelation),
        instructions: m.instructions?.trim() || "",
        status: m.status || "ACTIVE",
        display_order: idx + 1,
      }));

      const formattedTestsForConsult = validTests.map((t, idx) => ({
        id: idx + 1,
        name: t.name.trim(),
        category: parseTestCategory(t.category),
        urgency: ["routine", "urgent", "stat"].includes(t.urgency) ? t.urgency : "routine",
        instructions: t.instructions?.trim() || "",
        status: "ACTIVE",
        display_order: idx + 1,
      }));

      // Upload newly attached reports if any
      let uploadedReportsList = [];
      if (localReports.length > 0) {
        setUploadingFiles(true);
        try {
          const fd = new FormData();
          localReports.forEach((r) => fd.append("reports", r.file));
          const uploadRes = await patientAPI.uploadReports(fd);
          const rawReports = uploadRes?.data?.data?.reports || uploadRes?.data?.reports || [];
          if (Array.isArray(rawReports) && rawReports.length > 0) {
            uploadedReportsList = rawReports;
          }
        } catch (uploadErr) {
          console.error("Report upload failed:", uploadErr);
          toast.error("Some reports failed to upload.");
        } finally {
          setUploadingFiles(false);
        }
      }

      if (editingPatient) {
        // ── EDIT MODE: Only send changed fields; never modify patient/consultation status ──
        const snap = initialSnapshotRef.current || { form: {}, medications: [], testsRecommended: [] };
        const diffPayload = {
          preserve_status: true,
          sync_demographics: true,
          consultation_id: selectedConsultationId || null,
        };
        let hasChanges = false;

        const compareAndAttach = (fieldKey, nextVal) => {
          const prevVal = snap.form?.[fieldKey] ?? "";
          if (String(form[fieldKey] ?? "") !== String(prevVal)) {
            diffPayload[fieldKey] = nextVal;
            hasChanges = true;
          }
        };

        compareAndAttach("name", form.name.trim());
        compareAndAttach("date_of_birth", form.date_of_birth || null);
        compareAndAttach("gender", form.gender);
        compareAndAttach("phone", form.phone.trim() || null);
        compareAndAttach("email", form.email.trim() || null);
        compareAndAttach("address", form.address.trim() || null);
        compareAndAttach("doctor_id", form.doctor_id ? Number(form.doctor_id) : null);
        compareAndAttach("patient_clinic_type", form.patient_clinic_type || null);
        compareAndAttach("previous_visit_date", form.previous_visit_date || null);
        compareAndAttach("chief_complaint", form.chief_complaint.trim() || null);
        compareAndAttach("weight", form.weight?.trim() || null);
        compareAndAttach("height", form.height?.trim() || null);
        if ("height" in diffPayload) {
          diffPayload.height_cm = diffPayload.height ? parseFloat(diffPayload.height) : null;
        }
        compareAndAttach("bp", form.bp?.trim() || null);
        compareAndAttach("temperature", form.temperature?.trim() || null);
        compareAndAttach("pulse_rate", form.pulse_rate?.trim() || null);
        compareAndAttach(
          "head_circumference_cm",
          form.head_circumference_cm !== "" ? parseFloat(form.head_circumference_cm) : null
        );
        compareAndAttach("diagnosis", form.diagnosis?.trim() || null);
        compareAndAttach("doctor_notes", form.doctor_notes?.trim() || null);
        compareAndAttach("milestones", form.milestones?.trim() || null);
        compareAndAttach("examination", form.examination?.trim() || null);

        const medsChanged = JSON.stringify(medications) !== JSON.stringify(snap.medications || []);
        if (medsChanged) {
          diffPayload.medications = formattedMedsForConsult;
          diffPayload.medications_history = medsHistoryText;
          hasChanges = true;
        }

        const testsChanged = JSON.stringify(testsRecommended) !== JSON.stringify(snap.testsRecommended || []);
        if (testsChanged) {
          diffPayload.tests_recommended = formattedTestsForConsult;
          hasChanges = true;
        }

        const birthHistoryChanged = JSON.stringify(form.birth_history) !== JSON.stringify(snap.form?.birth_history || EMPTY_BIRTH_HISTORY);
        if (birthHistoryChanged || (isPediatric && (editingPatient.birth_history || form.milestones !== snap.form?.milestones))) {
          const existingBH = (editingPatient.birth_history && typeof editingPatient.birth_history === "object")
            ? editingPatient.birth_history
            : {};
          diffPayload.birth_history = {
            ...existingBH,
            ...form.birth_history,
            ...(isPediatric ? { developmental_milestones: form.milestones || "" } : {}),
          };
          hasChanges = true;
        }

        if (uploadedReportsList.length > 0) {
          diffPayload.reports = [...existingReports, ...uploadedReportsList];
          hasChanges = true;
        }

        if (!hasChanges) {
          toast("No changes detected to update", { icon: "ℹ️" });
          return;
        }

        const updateRes = await patientAPI.updatePatient(editingPatient.id, diffPayload);
        const refreshedPatient = updateRes?.data || editingPatient;

        localReports.forEach(item => {
          if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
        setLocalReports([]);

        // Refresh patient + consultations + sidebar without leaving page
        const [consultRes, visitsRes] = await Promise.all([
          consultationAPI.getConsultationsByPatientId(refreshedPatient.id, { limit: 50 })
            .catch(err => {
              console.error("Failed to refresh patient consultations:", err);
              toast.error("Patient updated, but consultation history could not be refreshed.");
              return { data: { consultations: patientConsultations } };
            }),
          patientAPI.getPatientVisits(refreshedPatient.id)
            .catch(err => {
              console.error("Failed to refresh patient visits:", err);
              toast.error("Patient updated, but the visit list could not be refreshed.");
              return { data: { visits: patientVisits } };
            }),
        ]);
        const linkedConsults = Array.isArray(consultRes?.data?.consultations)
          ? consultRes.data.consultations
          : patientConsultations;
        const updatedConsults = linkedConsults.filter(c => Number(c.patient_id) === Number(refreshedPatient.id));
        const updatedVisits = Array.isArray(visitsRes?.data?.visits) ? visitsRes.data.visits : patientVisits;
        const activeConsult = updatedConsults.find(c => Number(c.id) === Number(selectedConsultationId))
          || updatedConsults[0]
          || null;

        setEditingPatient(refreshedPatient);
        setPatientVisits(updatedVisits);
        setSelectedVisitId(refreshedPatient.id);
        setPatientConsultations(updatedConsults);
        setSelectedConsultationId(activeConsult?.id || null);
        setExistingReports(Array.isArray(refreshedPatient.reports) ? refreshedPatient.reports : []);
        populateEditorState(refreshedPatient, activeConsult);
        clearPrevDraft(false);
        fetchSidebarPatients(debouncedSearch);

        toast.success("Patient record updated successfully! Status preserved.");
        return;
      }

      // ── CREATE MODE: Register new historical patient ──
      const vitalsObj = {
        bp: form.bp?.trim() || null,
        temperature: form.temperature?.trim() || null,
        weight: form.weight?.trim() || null,
        height: form.height?.trim() || null,
        height_cm: form.height?.trim() ? parseFloat(form.height.trim()) : null,
        pulse_rate: form.pulse_rate?.trim() || null,
        head_circumference_cm: form.head_circumference_cm ? parseFloat(form.head_circumference_cm) : null,
      };

      const birthHistoryPayload = isPediatric ? {
        ...form.birth_history,
        developmental_milestones: form.milestones || "",
        examination: form.examination || "",
        medications: formattedMedsForConsult,
        medications_history: medsHistoryText || "",
        tests_recommended: formattedTestsForConsult,
        doctor_notes: form.doctor_notes || "",
        diagnosis: form.diagnosis || "",
        vitals: vitalsObj,
      } : {
        examination: form.examination || "",
        medications: formattedMedsForConsult,
        medications_history: medsHistoryText || "",
        tests_recommended: formattedTestsForConsult,
        doctor_notes: form.doctor_notes || "",
        diagnosis: form.diagnosis || "",
        vitals: vitalsObj,
      };

      const payload = {
        name: form.name.trim(),
        date_of_birth: form.date_of_birth,
        gender: form.gender,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        doctor_id: form.doctor_id ? Number(form.doctor_id) : null,
        status: "historical",
        visit_type: "revisit",
        chief_complaint: form.chief_complaint.trim() || "Historical patient",
        weight: form.weight?.trim() || null,
        bp: form.bp?.trim() || null,
        temperature: form.temperature?.trim() || null,
        height: form.height?.trim() || null,
        height_cm: form.height?.trim() ? parseFloat(form.height.trim()) : null,
        pulse_rate: form.pulse_rate?.trim() || null,
        head_circumference_cm: form.head_circumference_cm ? parseFloat(form.head_circumference_cm) : null,
        previous_visit_date: form.previous_visit_date || null,
        patient_clinic_type: form.patient_clinic_type || null,
        diagnosis: form.diagnosis?.trim() || null,
        diagnosis_provisional: form.diagnosis?.trim() || null,
        doctor_notes: form.doctor_notes?.trim() || null,
        diagnosis_notes: form.doctor_notes?.trim() || null,
        medications: formattedMedsForConsult,
        medications_history: medsHistoryText,
        tests_recommended: formattedTestsForConsult,
        milestones: form.milestones?.trim() || null,
        development_history: form.milestones?.trim() || null,
        examination: form.examination?.trim() || null,
        birth_history: birthHistoryPayload,
        reports: uploadedReportsList,
        registration_idempotency_key: registrationIdempotencyKeyRef.current,
      };

      await patientAPI.createPatient(payload);

      registrationIdempotencyKeyRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `prev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      clearPrevDraft(true);
      toast.success("Previous patient registered successfully!");
      navigate("/patient-records");
    } catch (err) {
      console.error(editingPatient ? "Update failed:" : "Registration failed:", err);
      toast.error(err?.response?.data?.message || (editingPatient ? "Update failed. Please try again." : "Registration failed. Please try again."));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 pb-10">
      <Helmet>
        <title>Previous Patient Registration | MedBrainix</title>
        <meta name="description" content="Register historical patients with full medical history" />
      </Helmet>

      {/* Header */}
      <div className="bg-white dark:bg-gray-800/40 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/receptionist-audio')}
            className="p-2 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition"
            title="Back to Receptionist Panel">
            <ArrowLeft className="w-4 h-4 text-gray-500 dark:text-gray-300" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Previous Patient Registration</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Register historical patients with their complete past medical records
            </p>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex items-center gap-3">
          <div className="flex items-center p-1 bg-gray-100 dark:bg-gray-800 rounded-xl border border-gray-200/60 dark:border-gray-700 w-fit">
            <button
              type="button"
              onClick={() => navigate('/receptionist-audio')}
              className="px-3.5 py-1.5 text-gray-600 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-white hover:bg-white/80 dark:hover:bg-gray-700/60 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5 text-indigo-500" />
              New Consultation
            </button>
            <button
              type="button"
              className="px-3.5 py-1.5 bg-white dark:bg-gray-700 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-default"
            >
              <History className="w-3.5 h-3.5 text-amber-500" />
              Register Previous Patient
            </button>
          </div>

          <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-full text-xs font-bold text-amber-700">
            <Clock className="w-3.5 h-3.5" /> Historical Record
          </span>
        </div>
      </div>

      {/* Two-Column Layout: Main Form + Reload Existing Patients Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          {/* Edit Mode Banner */}
          {editingPatient && (() => {
            const statusMeta = EDIT_STATUS_META[editingPatient.status] || {
              label: editingPatient.status || "Unknown",
              cls: "bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600",
            };
            return (
              <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Editing Existing Record:
                    </span>
                    <span className="text-sm font-bold text-gray-900 dark:text-white">
                      {editingPatient.name}
                    </span>
                    {editingPatient.patient_code && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-white dark:bg-gray-800 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700">
                        {editingPatient.patient_code}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.cls}`}>
                      Status: {statusMeta.label} (Preserved)
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-gray-400">
                    Only modified fields will update in place — patient status will stay unchanged.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {patientVisits.length > 1 && (
                    <div className="flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 rounded-xl px-2.5 py-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <select
                        value={selectedVisitId || ""}
                        onChange={(e) => handleSelectVisit(e.target.value)}
                        className="text-xs font-semibold bg-transparent text-gray-700 dark:text-gray-200 focus:outline-none"
                        title="Select patient visit to edit"
                      >
                        {patientVisits.map((visit, i) => (
                          <option key={visit.id} value={visit.id} className="dark:bg-gray-800">
                            Visit #{patientVisits.length - i}: {formatDateInput(visit.visit_date) || "Undated"} ({visit.status || "record"})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {patientConsultations.length > 1 && (
                    <div className="flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 rounded-xl px-2.5 py-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <select
                        value={selectedConsultationId || ""}
                        onChange={(e) => handleSelectConsultation(e.target.value)}
                        className="text-xs font-semibold bg-transparent text-gray-700 dark:text-gray-200 focus:outline-none"
                        title="Select Visit / Consultation to edit"
                      >
                        {patientConsultations.map((c, i) => (
                          <option key={c.id} value={c.id} className="dark:bg-gray-800">
                            Consultation #{patientConsultations.length - i}: {formatDateInput(c.created_at) || "Undated"} ({c.status || "completed"})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleResetToNewMode}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 rounded-xl text-xs font-bold transition shadow-2xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    + New Historical Patient
                  </button>
                </div>
              </div>
            );
          })()}

          {loadingPatientDetails && (
            <div className="bg-white dark:bg-gray-800/60 border border-indigo-100 dark:border-gray-700 rounded-2xl p-4 flex items-center gap-3 text-sm font-semibold text-indigo-600 dark:text-indigo-300">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading patient record & consultation history...
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">

        {/* ── 1. Basic Patient Information ── */}
        <Section icon={User} title="Basic Patient Information" color="indigo">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Full Name" required>
              <input name="name" value={form.name} onChange={handleChange}
                placeholder="Patient full name" className={inputCls} />
            </Field>

            <Field label="Date of Birth" required>
              <div className="relative">
                <input type="date" name="date_of_birth" value={form.date_of_birth}
                  onChange={handleChange} max={getTodayIST()}
                  className={inputCls} />
                {form.date_of_birth && (() => {
                  const dob = new Date(form.date_of_birth);
                  const now = new Date();
                  const totalMonths = (now.getFullYear() - dob.getFullYear()) * 12
                    + (now.getMonth() - dob.getMonth())
                    - (now.getDate() < dob.getDate() ? 1 : 0);
                  const years = Math.floor(totalMonths / 12);
                  const months = totalMonths % 12;
                  return (
                    <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                      Age: {years > 0 ? `${years}y ` : ""}{months > 0 ? `${months}m` : years === 0 ? "< 1 month" : ""}
                    </p>
                  );
                })()}
              </div>
            </Field>

            <Field label="Gender" required>
              <select name="gender" value={form.gender} onChange={handleChange} className={inputCls}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </Field>

            <Field label="Phone">
              <input name="phone" value={form.phone} onChange={handleChange}
                placeholder="10-digit phone" maxLength={15} className={inputCls} />
            </Field>

            <Field label="Email">
              <input name="email" type="email" value={form.email} onChange={handleChange}
                placeholder="patient@email.com" className={inputCls} />
            </Field>

            <Field label="Address">
              <input name="address" value={form.address} onChange={handleChange}
                placeholder="Full address" className={inputCls} />
            </Field>

            {/* Consulting Doctor Selection */}
            <Field label="Consulting / Attending Doctor" required hint="Select which doctor treated or is assigned to this patient">
              <div className="relative">
                <select
                  name="doctor_id"
                  value={form.doctor_id}
                  onChange={handleChange}
                  className={inputCls}
                >
                  <option value="">-- Select Doctor --</option>
                  {clinicDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} {doc.specialty ? `(${doc.specialty})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </Field>

            {/* Patient Type — populated from clinic's selected types */}
            <Field label="Patient Type (Clinic Specialty)" hint="Based on your clinic's configured types">
              <select name="patient_clinic_type" value={form.patient_clinic_type}
                onChange={handleChange} className={inputCls}>
                <option value="">-- Select Patient Type --</option>
                {displayTypeOptions.map((t) => (
                  <option key={t.id} value={t.subtype_key}>
                    {t.subtype_label} ({t.category_label})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Previous Visit Date" hint="Date of last consultation / visit">
              <input type="date" name="previous_visit_date" value={form.previous_visit_date}
                onChange={handleChange} max={getTodayIST()} className={inputCls} />
            </Field>

            {/* Chief Complaint (Last Visit) — PROMINENT IN TOP SECTION */}
            <div className="col-span-1 sm:col-span-2 lg:col-span-2">
              <Field label="Chief Complaint (Last Visit) *" required hint="Primary complaint or main symptoms at previous consultation">
                <textarea
                  name="chief_complaint"
                  value={form.chief_complaint}
                  onChange={handleChange}
                  rows={2}
                  placeholder="e.g. Recurrent seizures for 6 months, high fever for 3 days, motor delay, chronic headache..."
                  className={textareaCls}
                />
              </Field>
            </div>
          </div>
        </Section>

        {/* ── 2. Head Circumference (Pediatric) — shown before BirthHistory like PatientForm ── */}
        {(show("head_circumference") || form.patient_clinic_type?.includes("pediatric") || form.patient_clinic_type?.includes("neonato")) && (
          <Section icon={Brain} title="Head Circumference" color="purple" badge="Pediatric">
            <div className="max-w-xs">
              <Field label="Head Circumference (cm)" hint="WHO Z-score will be auto-calculated">
                <div className="relative">
                  <input type="number" name="head_circumference_cm" value={form.head_circumference_cm}
                    onChange={handleChange} placeholder="e.g. 42.5" min={10} max={80} step={0.1}
                    className={inputCls + " pr-10"} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 font-semibold pointer-events-none">cm</span>
                </div>
              </Field>
            </div>
          </Section>
        )}

        {/* ── 3. Birth History — uses EXACT same BirthHistorySection as PatientForm ── */}
        {show("birth_history") && (
          <div className="bg-white dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
            <BirthHistorySection
              birthHistory={form.birth_history}
              onChange={handleBirthHistoryChange}
              voiceFilledFields={{}}
              language="en"
            />
          </div>
        )}

        {/* ── 4. Developmental Milestones (Pediatric Neurology) ── */}
        {show("milestones") && (
          <Section icon={Baby} title="Developmental Milestones" color="purple" badge="Pediatric Neurology">
            <Field label="Milestones" hint="Neck holding, sitting, standing, walking, speech, school performance, etc.">
              <textarea name="milestones" value={form.milestones} onChange={handleChange} rows={4}
                placeholder="e.g. Neck hold: 4mo, Sitting: 7mo, Walking: 14mo, First words: 18mo..."
                className={textareaCls} />
            </Field>
          </Section>
        )}


        {/* ── 9. Vitals ── */}
        <Section icon={Activity} title="Vitals (Last Known)" color="emerald">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="p-4 rounded-2xl border bg-red-50/50 border-red-100">
              <div className="flex items-center gap-2 text-red-500 mb-2">
                <Heart className="w-4 h-4" />
                <label className="text-xs font-bold">Blood Pressure</label>
              </div>
              <input name="bp" value={form.bp} onChange={handleChange}
                placeholder="120/80" className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400" />
            </div>
            <div className="p-4 rounded-2xl border bg-pink-50/50 border-pink-100">
              <div className="flex items-center gap-2 text-pink-500 mb-2">
                <Heart className="w-4 h-4" />
                <label className="text-xs font-bold">Pulse (bpm)</label>
              </div>
              <input name="pulse_rate" value={form.pulse_rate} onChange={handleChange}
                placeholder="72" className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400" />
            </div>
            <div className="p-4 rounded-2xl border bg-orange-50/50 border-orange-100">
              <div className="flex items-center gap-2 text-orange-500 mb-2">
                <Thermometer className="w-4 h-4" />
                <label className="text-xs font-bold">Temperature</label>
              </div>
              <input name="temperature" value={form.temperature} onChange={handleChange}
                placeholder="98.6" className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400" />
            </div>
            <div className="p-4 rounded-2xl border bg-blue-50/50 border-blue-100">
              <div className="flex items-center gap-2 text-blue-500 mb-2">
                <Activity className="w-4 h-4" />
                <label className="text-xs font-bold">Weight (kg)</label>
              </div>
              <input type="text" inputMode="decimal" name="weight" value={form.weight} onChange={handleChange}
                placeholder="1 - 635 kg" className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400" />
            </div>
            <div className="p-4 rounded-2xl border bg-green-50/50 border-green-100">
              <div className="flex items-center gap-2 text-green-500 mb-2">
                <Activity className="w-4 h-4" />
                <label className="text-xs font-bold">Height (cm)</label>
              </div>
              <input type="text" inputMode="decimal" name="height" value={form.height} onChange={handleChange}
                placeholder="1 - 250 cm" className="w-full bg-transparent border-none p-0 text-sm font-medium text-gray-600 dark:text-gray-300 focus:ring-0 placeholder-gray-400" />
            </div>
          </div>
        </Section>

        {/* ── 10. Previous Diagnosis & Notes ── */}
        <Section icon={ClipboardList} title="Previous Diagnosis & Clinical Observations" color="teal">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Diagnosis / Provisional Impression" hint="Primary medical diagnosis established at last visit">
              <textarea name="diagnosis" value={form.diagnosis} onChange={handleChange} rows={3}
                placeholder="e.g. Structural Focal Epilepsy, Global Developmental Delay, Acute Bronchitis..." className={textareaCls} />
            </Field>
            <Field label="Clinical Doctor Notes" hint="Clinical examination notes, doctor observations, or advice">
              <textarea name="doctor_notes" value={form.doctor_notes} onChange={handleChange} rows={3}
                placeholder="e.g. Patient showed improvement on current dose, EEG showed focal spikes over left temporal region..." className={textareaCls} />
            </Field>
          </div>
        </Section>

        {/* ── 11. Previous Medications Prescribed (Add More Support) ── */}
        <Section
          icon={Pill}
          title="Previous Medications Prescribed"
          color="pink"
          badge={`${medications.filter(m => m.name.trim()).length} Added`}
          action={
            <button
              type="button"
              onClick={() => handleAddMedicine()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-pink-500 hover:bg-pink-600 text-white rounded-xl text-xs font-bold transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Add Medicine
            </button>
          }
        >
          <div className="space-y-3">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Add medicines the patient was previously taking or prescribed. Click <b>"+ Add Medicine"</b> to add as many medicines as needed.
            </p>

            <div className="space-y-3">
              {medications.map((med, idx) => (
                <div
                  key={med.id || idx}
                  className="bg-gray-50/70 dark:bg-gray-900/40 p-3.5 sm:p-4 rounded-xl border border-gray-200 dark:border-gray-700/80 transition relative group"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-gray-200/60 dark:border-gray-800">
                    <span className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-pink-100 dark:bg-pink-900/50 text-pink-600 dark:text-pink-300 text-[11px] font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      Medicine #{idx + 1}
                    </span>

                    {medications.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicine(idx)}
                        className="text-gray-400 hover:text-rose-500 p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition text-xs flex items-center gap-1"
                        title="Remove medicine"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="text-[11px]">Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    {/* Medicine Name (spans 2 cols) */}
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Medicine Name *
                      </label>
                      <input
                        list="clinic-meds-list"
                        value={med.name}
                        onChange={(e) => handleUpdateMedicine(idx, 'name', e.target.value)}
                        placeholder="e.g. Tab Levetiracetam 500mg"
                        className={inputCls}
                      />
                    </div>

                    {/* Dosage */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Dosage / Dose
                      </label>
                      <input
                        value={med.dosage}
                        onChange={(e) => handleUpdateMedicine(idx, 'dosage', e.target.value)}
                        placeholder="e.g. 1 tab / 5ml"
                        className={inputCls}
                      />
                    </div>

                    {/* Frequency / Timing */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Frequency (Timing)
                      </label>
                      <select
                        value={med.timing}
                        onChange={(e) => handleUpdateMedicine(idx, 'timing', e.target.value)}
                        className={inputCls}
                      >
                        <option value="OD">Once daily (OD / 1-0-0)</option>
                        <option value="BD">Twice daily (BD / 1-0-1)</option>
                        <option value="TDS">Thrice daily (TDS / 1-1-1)</option>
                        <option value="QID">4 times daily (QID)</option>
                        <option value="HS">Bedtime (HS / 0-0-1)</option>
                        <option value="SOS">SOS (As needed)</option>
                        <option value="Weekly">Weekly once</option>
                      </select>
                    </div>

                    {/* Food Relation */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Food Relation
                      </label>
                      <select
                        value={med.foodRelation}
                        onChange={(e) => handleUpdateMedicine(idx, 'foodRelation', e.target.value)}
                        className={inputCls}
                      >
                        <option value="After Food">After Food (खाने के बाद)</option>
                        <option value="Before Food">Before Food (खाने से पहले)</option>
                        <option value="With Food">With Food (खाने के साथ)</option>
                        <option value="Empty Stomach">Empty Stomach (खाली पेट)</option>
                        <option value="Any time">Any time (कभी भी)</option>
                      </select>
                    </div>

                    {/* Duration */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Duration
                      </label>
                      <input
                        value={med.duration}
                        onChange={(e) => handleUpdateMedicine(idx, 'duration', e.target.value)}
                        placeholder="e.g. 1 month, Ongoing"
                        className={inputCls}
                      />
                    </div>

                    {/* Instructions (Full width) */}
                    <div className="lg:col-span-6">
                      <input
                        value={med.instructions}
                        onChange={(e) => handleUpdateMedicine(idx, 'instructions', e.target.value)}
                        placeholder="Special instructions (e.g. with warm water, after dinner, do not crush)..."
                        className={inputCls + " text-xs py-1.5"}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Add Medicine Button */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => handleAddMedicine()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-pink-50 dark:bg-pink-950/30 text-pink-600 dark:text-pink-400 border border-pink-200 dark:border-pink-800/50 rounded-xl text-xs font-bold hover:bg-pink-100 transition shadow-2xs"
              >
                <Plus className="w-4 h-4" /> Add More Medicine
              </button>

              <span className="text-[11px] text-gray-400">
                You can add as many medicines as prescribed
              </span>
            </div>
          </div>
        </Section>

        {/* ── 12. Doctor Recommended Tests (Add More Support) ── */}
        <Section
          icon={FlaskConical}
          title="Doctor Recommended Tests / Investigations"
          color="teal"
          badge={`${testsRecommended.filter(t => t.name.trim()).length} Tests`}
          action={
            <button
              type="button"
              onClick={() => handleAddTest()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Add Test
            </button>
          }
        >
          <div className="space-y-3">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Lab tests, imaging, or diagnostic investigations recommended by the doctor at previous visits.
            </p>

            {/* Quick-add chips from clinic common tests */}
            {availableTests.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                <span className="text-[11px] font-bold text-gray-400 flex items-center gap-1 mr-1">
                  <Tag className="w-3 h-3 text-teal-500" /> Quick Add:
                </span>
                {availableTests.slice(0, 8).map((t, idx) => (
                  <button
                    key={t.id || idx}
                    type="button"
                    onClick={() => {
                      const exists = testsRecommended.some(item => item.name?.toLowerCase() === t.name?.toLowerCase());
                      if (!exists) {
                        handleAddTest(t);
                        toast.success(`Added ${t.name}`);
                      } else {
                        toast(t.name + " is already added", { icon: "ℹ️" });
                      }
                    }}
                    className="px-2.5 py-1 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/40 rounded-lg text-xs font-medium transition"
                  >
                    + {t.name}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-3">
              {testsRecommended.map((test, idx) => (
                <div
                  key={test.id || idx}
                  className="bg-gray-50/70 dark:bg-gray-900/40 p-3.5 sm:p-4 rounded-xl border border-gray-200 dark:border-gray-700/80 transition relative group"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-gray-200/60 dark:border-gray-800">
                    <span className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 text-[11px] font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      Recommended Test #{idx + 1}
                    </span>

                    {testsRecommended.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTest(idx)}
                        className="text-gray-400 hover:text-rose-500 p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition text-xs flex items-center gap-1"
                        title="Remove test"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="text-[11px]">Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Test Name (spans 2 cols) */}
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Test Name *
                      </label>
                      <input
                        list="clinic-tests-list"
                        value={test.name}
                        onChange={(e) => handleUpdateTest(idx, 'name', e.target.value)}
                        placeholder="e.g. MRI Brain, Video EEG, CBC, Thyroid Profile"
                        className={inputCls}
                      />
                    </div>

                    {/* Category */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Category
                      </label>
                      <select
                        value={test.category}
                        onChange={(e) => handleUpdateTest(idx, 'category', e.target.value)}
                        className={inputCls}
                      >
                        <option value="General">General</option>
                        <option value="Blood Tests">Blood Tests (रक्त जांच)</option>
                        <option value="Imaging">Imaging / Radiology (MRI/CT/USG/X-Ray)</option>
                        <option value="Laboratory">Laboratory / Pathology</option>
                        <option value="Cardiac">Cardiac (ECG / ECHO)</option>
                        <option value="Neurology">Neurology (EEG / EMG / NCV)</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    {/* Urgency */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Urgency / Priority
                      </label>
                      <select
                        value={test.urgency}
                        onChange={(e) => handleUpdateTest(idx, 'urgency', e.target.value)}
                        className={inputCls}
                      >
                        <option value="routine">Routine (सामान्य)</option>
                        <option value="urgent">Urgent (जरूरी)</option>
                        <option value="stat">STAT (अति आवश्यक)</option>
                      </select>
                    </div>

                    {/* Instructions */}
                    <div className="lg:col-span-4">
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                        Preparation / Instructions (Optional)
                      </label>
                      <input
                        value={test.instructions}
                        onChange={(e) => handleUpdateTest(idx, 'instructions', e.target.value)}
                        placeholder="e.g. Fasting 10 hours required, bring previous MRI scans, sleep deprivation for EEG..."
                        className={inputCls + " text-xs py-1.5"}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Add Test Button */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => handleAddTest()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/50 rounded-xl text-xs font-bold hover:bg-teal-100 transition shadow-2xs"
              >
                <Plus className="w-4 h-4" /> Add More Test
              </button>

              <span className="text-[11px] text-gray-400">
                You can add multiple tests recommended by the doctor
              </span>
            </div>
          </div>
        </Section>

        {/* ── Clinical Examination Findings ── */}
        <Section icon={Stethoscope} title="Clinical Examination & Findings" color="purple">
          <Field label="Examination Findings" hint="Neurological & physical examination findings (pre-fills directly into Doctor Consultation Examination)">
            <textarea
              name="examination"
              value={form.examination}
              onChange={handleChange}
              rows={3}
              placeholder="e.g. Cranial nerves intact, normal muscle tone and power, deep tendon reflexes normal, gait steady..."
              className={textareaCls}
            />
          </Field>
        </Section>

        {/* ── 13. Reports Upload (supports existing & newly added reports) ── */}
        <div className="bg-white dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
          <PatientReportsUpload
            stagedFiles={localReports}
            setStagedFiles={setLocalReports}
            existingReports={existingReports}
            onDeleteExistingReport={handleDeleteExistingReport}
            language="en"
            disabled={submitting || uploadingFiles}
          />
        </div>

        {/* Autocomplete Datalists */}
        <datalist id="clinic-meds-list">
          {availableMedicines.map((m, i) => (
            <option key={m.id || i} value={m.name} />
          ))}
        </datalist>

        <datalist id="clinic-tests-list">
          {availableTests.map((t, i) => (
            <option key={t.id || i} value={t.name} />
          ))}
        </datalist>

        {/* ── Submit ── */}
        <div className="flex items-center justify-end gap-3 pt-2">
          {editingPatient ? (
            <button type="button" onClick={handleResetToNewMode}
              className="px-6 py-3 rounded-2xl border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 font-bold text-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition">
              Switch to New Registration
            </button>
          ) : (
            <button type="button" onClick={() => navigate(-1)}
              className="px-6 py-3 rounded-2xl border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 font-bold text-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition">
              Cancel
            </button>
          )}
          <button type="button" onClick={handleClearForm} disabled={submitting || uploadingFiles}
            className="px-5 py-3 rounded-2xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-bold text-sm transition flex items-center gap-1.5">
            <RotateCcw className="w-4 h-4" /> Clear Form
          </button>
          <button type="submit" disabled={submitting || uploadingFiles || loadingPatientDetails}
            className="px-8 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold text-sm shadow-lg hover:shadow-indigo-300/50 hover:from-indigo-700 hover:to-purple-700 transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2">
            {submitting || uploadingFiles
              ? <><Loader2 className="w-4 h-4 animate-spin" /> {uploadingFiles ? "Uploading Reports..." : (editingPatient ? "Updating..." : "Registering...")}</>
              : <><CheckCircle2 className="w-4 h-4" /> {editingPatient ? "Update Patient Record" : "Register Previous Patient"}</>
            }
          </button>
        </div>
          </form>
        </div>

        {/* Right Sidebar: Reload Existing Registered Patients */}
        <div className="xl:col-span-4 xl:sticky xl:top-4 bg-white dark:bg-gray-800 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col h-[500px] xl:h-[calc(100vh-11rem)] overflow-hidden pb-4">
          <RecentPatients
            patients={sidebarPatients}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onPatientSelect={handleLoadPatient}
            language="en"
            loading={loadingSidebar}
            showStatus={true}
            selectedPatientId={editingPatient?.id || null}
          />
        </div>
      </div>
    </div>
  );
};

export default PreviousPatientRegister;

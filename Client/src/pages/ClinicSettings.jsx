import React, { useState, useEffect, useMemo } from 'react';
import { clinicSettingsAPI, billingAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import {
  Settings, Pill, TestTubes, Plus, Trash2, Calendar,
  Utensils, Activity, FileText, CheckCircle, X, AlertCircle, Pencil, Lock,
  Search, Filter, Sparkles, MessageSquare, Building2, Check, Loader2, RotateCcw,
  Package, AlertTriangle, Clock, ShieldAlert, HeartHandshake, Eye, Sparkle,
  IndianRupee
} from 'lucide-react';
import FeedbackModal from '../components/common/FeedbackModal';
import ServicesCatalogPanel from '../components/billing/ServicesCatalogPanel';
import MedicineFormModal from '../components/common/MedicineFormModal';
import {
  EMPTY_MEDICINE_FORM,
  MEDICINE_TYPES,
  MEDICINE_CATEGORIES,
  resolveMedicinePayload as buildMedicinePayload,
} from '../utils/medicineCatalog.util';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../utils/formDraft.util';
import { useFormDraftSync } from '../hooks/useFormDraft';

const TEST_CATEGORIES = ['Blood', 'Imaging', 'Laboratory', 'Cardiac', 'Other'];
const NEW_CATEGORY_VALUE = '__new__';

const categoryColors = {
  blood:      'bg-white dark:bg-gray-800 border-red-200 text-red-500',
  imaging:    'bg-white dark:bg-gray-800 border-purple-200 border-purple-200 dark:border-purple-800 text-purple-500',
  laboratory: 'bg-white dark:bg-gray-800 border-blue-200 text-blue-500 text-blue-500 dark:text-blue-400',
  cardiac:    'bg-white dark:bg-gray-800 border-rose-200 text-rose-500',
  other:      'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400',
};

const catTabColors = {
  all:        { active: 'bg-[#6366f1] text-white border-[#6366f1] shadow-md shadow-indigo-200', inactive: 'bg-[#6366f1] text-white border-[#6366f1]' },
  blood:      { active: 'bg-red-500 text-white border-red-500 shadow-md shadow-red-200', inactive: 'bg-white dark:bg-gray-800 border-red-200 text-red-500 hover:bg-red-50' },
  imaging:    { active: 'bg-purple-500 text-white border-purple-500 shadow-md shadow-purple-200', inactive: 'bg-white dark:bg-gray-800 border-purple-200 dark:border-purple-800 text-purple-500 hover:bg-purple-50 dark:hover:bg-purple-900/20' },
  laboratory: { active: 'bg-blue-500 text-white border-blue-500 shadow-md shadow-blue-200', inactive: 'bg-white dark:bg-gray-800 border-blue-200 text-blue-500 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20' },
  cardiac:    { active: 'bg-rose-500 text-white border-rose-500 shadow-md shadow-rose-200', inactive: 'bg-white dark:bg-gray-800 border-rose-200 text-rose-500 hover:bg-rose-50' },
  other:      { active: 'bg-gray-500 text-white border-gray-500 shadow-md shadow-gray-200', inactive: 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700/50' },
};

const getFoodBadgeColor = (val) => {
  if (val?.toLowerCase().includes('before')) return 'border-orange-200 text-orange-500 bg-white dark:bg-gray-800';
  if (val?.toLowerCase().includes('after')) return 'border-green-200 dark:border-green-800 text-green-600 bg-white dark:bg-gray-800';
  if (val?.toLowerCase().includes('with')) return 'border-blue-200 text-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-gray-800';
  return 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800';
};

// ─── Shared Input / Select ────────────────────────────────────────────────────
const Field = ({ label, icon: Icon, children }) => (
  <div className="space-y-1.5">
    <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide">{label}</label>
    {Icon ? (
      <div className="relative">
        <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        {children}
      </div>
    ) : children}
  </div>
);

const inputCls = (color) =>
  `w-full pl-11 pr-4 py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all text-sm font-medium placeholder:text-gray-400 focus:bg-white dark:bg-gray-800 focus:border-${color}-400 focus:ring-2 focus:ring-${color}-100`;

const selectCls =
  `w-full px-4 py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all text-sm font-medium focus:bg-white dark:bg-gray-800 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 cursor-pointer`;

// ─── Modal Wrapper ────────────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
const Modal = ({ title, subtitle, gradientCls, icon: Icon, onClose, children }) => (
  <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 flex items-center justify-center p-4"
    onClick={onClose}>
    <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
      onClick={e => e.stopPropagation()}>
      <div className={`p-6 sm:p-7 text-white flex items-start justify-between flex-shrink-0 ${gradientCls}`}>
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="bg-white dark:bg-gray-800/25 p-2 rounded-xl"><Icon className="w-5 h-5" /></div>
            <h2 className="text-xl font-extrabold">{title}</h2>
          </div>
          <p className="text-white/70 text-sm pl-1">{subtitle}</p>
        </div>
        <button onClick={onClose} className="bg-white dark:bg-gray-800/20 hover:bg-white dark:bg-gray-800/30 p-2 rounded-xl transition-colors mt-1">
          <X className="w-5 h-5 text-white" />
        </button>
      </div>
      <div className="p-6 sm:p-7 overflow-y-auto">{children}</div>
    </div>
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────
const ClinicSettings = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canManage = isAdmin || user?.role === 'doctor';
  const canManageClinicTypes = ['admin', 'doctor', 'receptionist'].includes(user?.role);

  const [language, setLanguage]     = useState('en');
  const [activeTab, setActiveTab]   = useState('medicines');
  const [medicines, setMedicines]   = useState([]);
  const [tests, setTests]           = useState([]);
  const [packages, setPackages]     = useState([]);
  const [pkgFilter, setPkgFilter]   = useState('All');
  const [testCategoryFilter, setTestCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading]   = useState(true);
  const [servicesCount, setServicesCount] = useState(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Clinic Types State
  const [clinicTypes, setClinicTypes]         = useState([]);
  const [selectedTypeIds, setSelectedTypeIds] = useState([]);
  const [stagedTypeIds, setStagedTypeIds]     = useState([]);
  const [isLoadingTypes, setIsLoadingTypes]   = useState(true);
  const [typesError, setTypesError]           = useState(null);
  const [isSavingTypes, setIsSavingTypes]     = useState(false);

  // modal state: null | 'addMed' | 'editMed' | 'addTest' | 'editTest' | 'addPackage' | 'editPackage'
  const [modal, setModal]         = useState(null);
  const [editTarget, setEditTarget] = useState(null); // the item being edited

  const emptyMed = EMPTY_MEDICINE_FORM;
  const emptyTest = { name: '', category: 'Blood', customCategory: '' };
  const emptyPackage = {
    package_name: '',
    disease_keywords: '',
    target_age_group: 'ALL',
    min_age: 0,
    max_age: 120,
    doctor_advice: '',
    follow_up_days: 7,
    medicines: [
      { name: '', dosage: '1 Tablet', timing: ['morning', 'night'], food_relation: 'After Food', medium_instructions: 'With water', duration: '5 Days' }
    ],
    tests: []
  };

  const [medForm,  setMedForm]  = useState(emptyMed);
  const [testForm, setTestForm] = useState(emptyTest);
  const [pkgForm,  setPkgForm]  = useState(emptyPackage);

  const typesDraftKey = buildDraftKey('clinic_settings_types', { user });
  const medDraftKey = (modal === 'addMed' || modal === 'editMed')
    ? buildDraftKey('clinic_settings_med', { user, entityId: modal === 'editMed' && editTarget?.id ? editTarget.id : 'add' })
    : null;
  const testDraftKey = (modal === 'addTest' || modal === 'editTest')
    ? buildDraftKey('clinic_settings_test', { user, entityId: modal === 'editTest' && editTarget?.id ? editTarget.id : 'add' })
    : null;

  const { clearDraft: clearTypesDraft } = useFormDraftSync({
    draftKey: typesDraftKey,
    value: stagedTypeIds,
    enabled: !isLoadingTypes && Boolean(user?.id),
  });

  const { clearDraft: clearMedDraft } = useFormDraftSync({
    draftKey: medDraftKey,
    value: medForm,
    enabled: Boolean(user?.id && medDraftKey),
    shouldPersist: (f) => Boolean(
      (f?.name || '').trim() ||
      (f?.generic_name || '').trim() ||
      (f?.strength || '').trim() ||
      (f?.manufacturer || '').trim() ||
      (f?.default_dosage || '').trim() ||
      (f?.default_duration || '').trim() ||
      (f?.default_instructions || '').trim()
    ),
  });

  const { clearDraft: clearTestDraft } = useFormDraftSync({
    draftKey: testDraftKey,
    value: testForm,
    enabled: Boolean(user?.id && testDraftKey),
    shouldPersist: (f) => Boolean((f?.name || '').trim() || f?.category === NEW_CATEGORY_VALUE || (f?.customCategory || '').trim()),
  });

  const availableTestCategories = useMemo(() => {
    const list = [...TEST_CATEGORIES];
    const seen = new Set(list.map((c) => c.toLowerCase()));
    tests.forEach((t) => {
      const cat = String(t?.category || '').trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        list.push(cat);
      }
    });
    return list;
  }, [tests]);

  useEffect(() => { 
    fetchData();
    fetchClinicTypes();
    billingAPI.listServices({ active: 1 })
      .then((res) => {
        if (Array.isArray(res?.data)) setServicesCount(res.data.length);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { 
    setModal(null); 
    setTestCategoryFilter('All'); 
    setPkgFilter('All');
    setSearchQuery(''); 
  }, [activeTab]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [medRes, testRes, pkgRes] = await Promise.all([
        clinicSettingsAPI.getMedicines(),
        clinicSettingsAPI.getTests(),
        clinicSettingsAPI.getPackages()
      ]);
      setMedicines(Array.isArray(medRes.data) ? medRes.data : []);
      setTests(Array.isArray(testRes.data) ? testRes.data : []);
      setPackages(Array.isArray(pkgRes.data) ? pkgRes.data : []);
    } catch { 
      toast.error(language === 'hi' ? 'सेटिंग्स लोड करने में विफल' : 'Failed to load clinic settings'); 
    } finally { 
      setIsLoading(false); 
    }
  };

  const fetchClinicTypes = async () => {
    setIsLoadingTypes(true);
    setTypesError(null);
    try {
      const [typesRes, selectedRes] = await Promise.all([
        clinicSettingsAPI.getTypes(),
        clinicSettingsAPI.getSelectedTypes()
      ]);
      const allTypes = Array.isArray(typesRes.data) ? typesRes.data : [];
      const selected = Array.isArray(selectedRes.data) ? selectedRes.data : [];
      setClinicTypes(allTypes);
      setSelectedTypeIds(selected);
      const savedTypesDraft = readFormDraft(typesDraftKey);
      setStagedTypeIds(Array.isArray(savedTypesDraft) && savedTypesDraft.length > 0 ? savedTypesDraft : selected);
    } catch (err) {
      console.error('Failed to load clinic types:', err);
      setTypesError(language === 'hi' ? 'क्लीनिक प्रकार लोड करने में त्रुटि' : 'Failed to load clinic types');
    } finally {
      setIsLoadingTypes(false);
    }
  };

  const handleToggleType = (id) => {
    if (!canManageClinicTypes) return;
    setStagedTypeIds(prev => {
      const next = prev.includes(id) ? prev.filter(tId => tId !== id) : [...prev, id];
      if (next.length === 0) {
        const generalType = clinicTypes.find(t => t.category_key === 'general_clinic' || t.subtype_key === 'general_clinic');
        if (generalType) {
          toast(
            language === 'hi'
              ? 'कम से कम एक प्रकार आवश्यक है — डिफ़ॉल्ट रूप से "General Clinic" चुना गया'
              : 'At least one clinic type is required — defaulted to General Clinic',
            { icon: 'ℹ️', id: 'default-general-type' }
          );
          return [generalType.id];
        }
      }
      return next;
    });
  };

  const handleDiscardTypes = () => {
    setStagedTypeIds(selectedTypeIds);
  };

  const hasUnsavedChanges = (() => {
    if (stagedTypeIds.length !== selectedTypeIds.length) return true;
    const sSet = new Set(selectedTypeIds);
    return stagedTypeIds.some(id => !sSet.has(id));
  })();

  const handleSaveClinicTypes = async () => {
    if (!canManageClinicTypes || isSavingTypes) return;
    setIsSavingTypes(true);
    try {
      const res = await clinicSettingsAPI.saveSelectedTypes(stagedTypeIds);
      const updated = Array.isArray(res.data) ? res.data : stagedTypeIds;
      setSelectedTypeIds(updated);
      setStagedTypeIds(updated);
      clearTypesDraft(false);
      toast.success(
        language === 'hi'
          ? 'क्लीनिक प्रकार सफलतापूर्वक सहेजे गए!'
          : 'Clinic types saved successfully!'
      );
    } catch (err) {
      console.error('Save clinic types error:', err);
      toast.error(
        (language === 'hi' ? 'सहेजने में त्रुटि: ' : 'Failed to save: ') +
        (err.response?.data?.message || err.message)
      );
    } finally {
      setIsSavingTypes(false);
    }
  };

  // ─── Edit helpers ────────────────────────────────────────────────────────────
  const openEditMed = (med) => {
    setEditTarget(med);
    const durationValue = med.default_duration || '';
    const base = {
      name: med.name || '',
      generic_name: med.generic_name || '',
      medicine_type: MEDICINE_TYPES.includes(med.medicine_type) ? med.medicine_type : 'Tablet',
      strength: med.strength || '',
      category: MEDICINE_CATEGORIES.includes(med.category) ? med.category : 'Prescription Required',
      manufacturer: med.manufacturer || '',
      default_dosage: med.default_dosage || '',
      default_duration: durationValue.split(' ')[0], // Strip " Days"
      default_food_relation: med.default_food_relation || 'After Food',
      default_instructions: med.default_instructions || '',
    };
    const saved = readFormDraft(buildDraftKey('clinic_settings_med', { user, entityId: med.id }));
    setMedForm(saved ? { ...base, ...saved } : base);
    setModal('editMed');
  };

  const openEditTest = (test) => {
    setEditTarget(test);
    const base = { name: test.name, category: test.category || 'Blood', customCategory: '' };
    const saved = readFormDraft(buildDraftKey('clinic_settings_test', { user, entityId: test.id }));
    setTestForm(saved ? { ...base, ...saved } : base);
    setModal('editTest');
  };

  const resolveMedicinePayload = () => buildMedicinePayload(medForm, (msg) => toast.error(msg));

  // ─── Add Medicine ────────────────────────────────────────────────────────────
  const handleAddMedicine = async (e) => {
    e.preventDefault();
    const finalForm = resolveMedicinePayload();
    if (!finalForm) return;
    setIsSubmitting(true);
    try {
      const res = await clinicSettingsAPI.addMedicine(finalForm);
      setMedicines(prev => [...prev, res.data]);
      clearMedDraft(true);
      setMedForm(emptyMed);
      toast.success('Medicine added!');
      setModal(null);
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to add medicine'); }
    finally { setIsSubmitting(false); }
  };

  // ─── Edit Medicine (PUT /medicines/:id preserving medicine_id) ──────────────
  const handleEditMedicine = async (e) => {
    e.preventDefault();
    const finalForm = resolveMedicinePayload();
    if (!finalForm) return;
    setIsSubmitting(true);
    try {
      const res = await clinicSettingsAPI.updateMedicine(editTarget.id, finalForm);
      const updatedMed = res?.data || { ...editTarget, ...finalForm };
      setMedicines(prev => prev.map(m => m.id === editTarget.id ? updatedMed : m));
      clearMedDraft(true);
      toast.success('Medicine updated!');
      setModal(null);
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update medicine'); }
    finally { setIsSubmitting(false); }
  };

  // ─── Delete Medicine ─────────────────────────────────────────────────────────
  const handleDeleteMedicine = async (id, name) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      await clinicSettingsAPI.deleteMedicine(id);
      setMedicines(prev => prev.filter(m => m.id !== id));
      toast.success('Medicine deleted');
    } catch { toast.error('Failed to delete'); }
  };

  const resolveTestPayload = () => {
    const cleanName = (testForm.name || '').trim();
    if (!cleanName) {
      toast.error('Name required');
      return null;
    }
    const rawCategory = testForm.category === NEW_CATEGORY_VALUE
      ? (testForm.customCategory || '').trim()
      : (testForm.category || 'Blood').trim();
    if (!rawCategory) {
      toast.error('New category name required');
      return null;
    }
    const existingMatch = availableTestCategories.find(
      (c) => c.toLowerCase() === rawCategory.toLowerCase()
    );
    return {
      name: cleanName,
      category: existingMatch || rawCategory.slice(0, 100),
    };
  };

  // ─── Add Test ────────────────────────────────────────────────────────────────
  const handleAddTest = async (e) => {
    e.preventDefault();
    const payload = resolveTestPayload();
    if (!payload) return;
    setIsSubmitting(true);
    try {
      const res = await clinicSettingsAPI.addTest(payload);
      setTests(prev => [...prev, res.data]);
      clearTestDraft(true);
      setTestForm(emptyTest);
      toast.success('Test added!');
      setModal(null);
    } catch { toast.error('Failed to add test'); }
    finally { setIsSubmitting(false); }
  };

  // ─── Edit Test (delete original + add private copy) ──────────────────────────
  const handleEditTest = async (e) => {
    e.preventDefault();
    const payload = resolveTestPayload();
    if (!payload) return;
    setIsSubmitting(true);
    try {
      await clinicSettingsAPI.deleteTest(editTarget.id);
      const res = await clinicSettingsAPI.addTest(payload);
      setTests(prev => prev.map(t => t.id === editTarget.id ? res.data : t));
      clearTestDraft(true);
      toast.success('Test updated!');
      setModal(null);
    } catch { toast.error('Failed to update test'); }
    finally { setIsSubmitting(false); }
  };

  // ─── Delete Test ─────────────────────────────────────────────────────────────
  const handleDeleteTest = async (id, name) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      await clinicSettingsAPI.deleteTest(id);
      setTests(prev => prev.filter(t => t.id !== id));
      toast.success('Test deleted');
    } catch { toast.error('Failed to delete'); }
  };

  // ─── Package Helpers ─────────────────────────────────────────────────────────
  const openAddPackage = () => {
    setPkgForm(emptyPackage);
    setEditTarget(null);
    setModal('addPackage');
  };

  const openEditPackage = (pkg) => {
    setEditTarget(pkg);
    setPkgForm({
      package_name: pkg.package_name,
      disease_keywords: pkg.disease_keywords || '',
      target_age_group: pkg.target_age_group || 'ALL',
      min_age: pkg.min_age !== undefined ? pkg.min_age : 0,
      max_age: pkg.max_age !== undefined ? pkg.max_age : 120,
      doctor_advice: pkg.doctor_advice || '',
      follow_up_days: pkg.follow_up_days !== undefined ? pkg.follow_up_days : 7,
      medicines: (pkg.medicines || []).map(m => ({
        name: m.name,
        dosage: m.dosage || '1 Tablet',
        timing: Array.isArray(m.timing) ? m.timing : ['morning'],
        food_relation: m.food_relation || 'After Food',
        medium_instructions: m.medium_instructions || '',
        duration: m.duration || '5 Days'
      })),
      tests: (pkg.tests || []).map(t => ({
        name: t.name,
        category: t.category || t.test_category || 'Blood'
      }))
    });
    setModal('editPackage');
  };

  const handleSavePackage = async (e) => {
    e.preventDefault();
    if (!pkgForm.package_name?.trim()) {
      return toast.error(language === 'hi' ? 'पैकेज का नाम आवश्यक है' : 'Package name is required');
    }
    const validMeds = (pkgForm.medicines || []).filter(m => m.name && m.name.trim());
    if (validMeds.length === 0) {
      return toast.error(language === 'hi' ? 'कृपया कम से कम एक दवा का नाम दर्ज करें' : 'Please add at least one medicine');
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...pkgForm,
        medicines: validMeds,
        tests: (pkgForm.tests || []).filter(t => t.name && t.name.trim())
      };

      if (modal === 'addPackage') {
        const res = await clinicSettingsAPI.addPackage(payload);
        if (res?.data) {
          setPackages(prev => [...prev, res.data]);
          toast.success(language === 'hi' ? 'पैकेज सफलतापूर्वक बनाया गया!' : 'Package created successfully!');
          setModal(null);
        }
      } else if (modal === 'editPackage' && editTarget) {
        const res = await clinicSettingsAPI.updatePackage(editTarget.id, payload);
        if (res?.data) {
          setPackages(prev => prev.map(p => p.id === editTarget.id ? res.data : p));
          toast.success(language === 'hi' ? 'पैकेज अपडेट हो गया!' : 'Package updated successfully!');
          setModal(null);
        }
      }
    } catch (err) {
      console.error('Save package error:', err);
      toast.error(language === 'hi' ? 'पैकेज सहेजने में विफल' : 'Failed to save package');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyPackage = async (pkgId, pkgName) => {
    try {
      const res = await clinicSettingsAPI.verifyPackageReview(pkgId);
      if (res?.data) {
        setPackages(prev => prev.map(p => p.id === pkgId ? res.data : p));
        toast.success(
          language === 'hi'
            ? `"${pkgName}" के लिए 30-दिन का सत्यापन पूरा हुआ!`
            : `30-day review verified for "${pkgName}"!`
        );
      }
    } catch (err) {
      console.error('Verify package error:', err);
      toast.error('Failed to verify package');
    }
  };

  const handleDeletePackage = async (pkgId, pkgName) => {
    if (!window.confirm(language === 'hi' ? `क्या आप "${pkgName}" को हटाना चाहते हैं?` : `Delete package "${pkgName}"?`)) return;
    try {
      await clinicSettingsAPI.deletePackage(pkgId);
      setPackages(prev => prev.filter(p => p.id !== pkgId));
      toast.success(language === 'hi' ? 'पैकेज हटा दिया गया' : 'Package deleted');
    } catch (err) {
      console.error('Delete package error:', err);
      toast.error('Failed to delete package');
    }
  };

  const isMed = activeTab === 'medicines';
  const isTest = activeTab === 'tests';
  const isClinicType = activeTab === 'clinicType';
  const isPkg = activeTab === 'packages';
  const isServices = activeTab === 'services';

  const displayedTests = tests.filter(t => testCategoryFilter === 'All' || t.category?.toLowerCase() === testCategoryFilter.toLowerCase());

  const qLower = searchQuery.toLowerCase();
  const filteredMeds = medicines.filter(m =>
    (m.name || '').toLowerCase().includes(qLower) ||
    (m.generic_name || '').toLowerCase().includes(qLower)
  );
  const filteredTests = displayedTests.filter(t => t.name.toLowerCase().includes(qLower));

  const filteredPackages = packages.filter(p => {
    const matchesSearch = !searchQuery.trim() ||
      p.package_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.disease_keywords && p.disease_keywords.toLowerCase().includes(searchQuery.toLowerCase()));
    if (!matchesSearch) return false;

    if (pkgFilter === 'All') return true;
    if (pkgFilter === 'ReviewDue') return p.is_review_due || (p.days_since_review !== undefined && p.days_since_review >= 30);
    if (pkgFilter === 'Pediatric') return p.target_age_group === 'PEDIATRIC' || (p.max_age && p.max_age <= 12);
    if (pkgFilter === 'Adult') return p.target_age_group === 'ADULT' || (p.min_age >= 12 && p.max_age > 12);
    return true;
  });

  // Group clinic types by category_key
  const groupedCategories = Object.values(
    clinicTypes.reduce((acc, item) => {
      if (!acc[item.category_key]) {
        acc[item.category_key] = {
          category_key: item.category_key,
          category_label: item.category_label,
          items: []
        };
      }
      acc[item.category_key].items.push(item);
      return acc;
    }, {})
  ).sort((a, b) => {
    if (a.category_key === 'general_clinic') return -1;
    if (b.category_key === 'general_clinic') return 1;
    return 0;
  });

  // Filter grouped categories by search query if on clinicType tab
  const displayedCategories = groupedCategories.map(cat => ({
    ...cat,
    items: cat.items.filter(item => 
      !searchQuery.trim() ||
      item.subtype_label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category_label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.subtype_key.toLowerCase().includes(searchQuery.toLowerCase())
    )
  })).filter(cat => cat.items.length > 0);

  // ─── Render ───────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 pb-8">

      {/* ── Add Medicine Modal ── */}
      {modal === 'addMed' && (
        <MedicineFormModal
          isOpen
          title="Add Medicine"
          subtitle="Add a custom medicine to your clinic's catalog."
          gradientCls="bg-gradient-to-br from-indigo-500 to-purple-600"
          icon={Pill}
          form={medForm}
          setForm={setMedForm}
          onSubmit={handleAddMedicine}
          onClear={() => {
            if (!confirmClearForm('Are you sure you want to clear this medicine form?')) return;
            clearMedDraft(true);
            setMedForm(emptyMed);
            toast.success('Form cleared');
          }}
          onCancel={() => setModal(null)}
          isSubmitting={isSubmitting}
          submitLabel="Add Medicine"
          existingMedicines={medicines}
          language={language}
        />
      )}

      {/* ── Edit Medicine Modal ── */}
      {modal === 'editMed' && (
        <MedicineFormModal
          isOpen
          title="Edit Medicine"
          subtitle="Update medicine details in your clinic's catalog."
          gradientCls="bg-gradient-to-br from-indigo-600 to-purple-700"
          icon={Pencil}
          form={medForm}
          setForm={setMedForm}
          onSubmit={handleEditMedicine}
          onClear={() => {
            if (!confirmClearForm('Are you sure you want to clear this medicine form?')) return;
            clearMedDraft(true);
            setMedForm(emptyMed);
            toast.success('Form cleared');
          }}
          onCancel={() => setModal(null)}
          isSubmitting={isSubmitting}
          submitLabel="Save Changes"
          existingMedicines={medicines}
          excludeMedicineId={editTarget?.id}
          language={language}
        />
      )}

      {/* ── Add Test Modal ── */}
      {modal === 'addTest' && (
        <Modal title="Add Test" subtitle="Add a custom test to your clinic's catalog."
          gradientCls="bg-gradient-to-br from-indigo-500 to-purple-600" icon={TestTubes}
          onClose={() => setModal(null)}>
          <TestForm form={testForm} setForm={setTestForm} categories={availableTestCategories} onSubmit={handleAddTest}
            onClear={() => {
              if (!confirmClearForm('Are you sure you want to clear this test form?')) return;
              clearTestDraft(true);
              setTestForm(emptyTest);
              toast.success('Form cleared');
            }}
            onCancel={() => setModal(null)} isSubmitting={isSubmitting} label="Add Test" />
        </Modal>
      )}

      {/* ── Edit Test Modal ── */}
      {modal === 'editTest' && (
        <Modal title="Edit Test" subtitle="Changes apply only to your personal list."
          gradientCls="bg-gradient-to-br from-indigo-600 to-purple-700" icon={Pencil}
          onClose={() => setModal(null)}>
          <TestForm form={testForm} setForm={setTestForm} categories={availableTestCategories} onSubmit={handleEditTest}
            onClear={() => {
              if (!confirmClearForm('Are you sure you want to clear this test form?')) return;
              clearTestDraft(true);
              setTestForm(emptyTest);
              toast.success('Form cleared');
            }}
            onCancel={() => setModal(null)} isSubmitting={isSubmitting} label="Save Changes" />
        </Modal>
      )}

      {/* ── Add / Edit Package Modal ── */}
      {(modal === 'addPackage' || modal === 'editPackage') && (
        <PackageModal
          modal={modal}
          pkgForm={pkgForm}
          setPkgForm={setPkgForm}
          onSubmit={handleSavePackage}
          onCancel={() => setModal(null)}
          isSubmitting={isSubmitting}
          language={language}
          medicines={medicines}
          tests={tests}
        />
      )}

      {/* ── Page Header ── */}
      <div className="bg-white dark:bg-gray-800/40 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-900/20 rounded-[14px] flex items-center justify-center flex-shrink-0">
             {isClinicType ? (
               <Building2 className="w-6 h-6 text-indigo-500" />
             ) : (
               <Settings className="w-6 h-6 text-indigo-500" />
             )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white leading-tight">
              {isClinicType 
                ? (language === 'hi' ? 'क्लीनिक विशेषताएँ व प्रकार' : 'Clinic Specialties & Types')
                : (language === 'hi' ? 'क्लीनिक सेटिंग्स' : 'Clinic Customizations')}
            </h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm font-medium mt-1">
              {isClinicType
                ? (language === 'hi' ? 'अपने क्लीनिक में अभ्यास की जाने वाली विशेषताएँ चुनें (पूरे क्लीनिक पर लागू होता है)' : 'Select medical specialties & clinical domains practiced at your clinic')
                : (language === 'hi' ? 'अपनी व्यक्तिगत दवाओं और जांच सूची को प्रबंधित करें' : 'Manage your personal catalog of medicines and diagnostic tests')}
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          {/* Feedback Button */}
          <button
            onClick={() => setFeedbackOpen(true)}
            title="Share Feedback"
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800 rounded-lg hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors shadow-sm bg-white dark:bg-gray-800"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">Feedback</span>
          </button>

          {/* AI Assist Badge */}
          <div className="hidden md:flex items-center space-x-2 px-3 py-1.5 bg-[#f0fdf4] text-[#16a34a] rounded-full border border-[#dcfce7] shadow-sm">
            <div className="w-2 h-2 rounded-full bg-[#22c55e] animate-pulse"></div>
            <Sparkles className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold uppercase tracking-wider">AI Assist On</span>
          </div>

          {/* Language Toggle */}
          <div className="flex items-center space-x-1 p-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                language === 'en'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              EN
            </button>
            <span className="text-gray-300 dark:text-gray-600 text-xs">/</span>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                language === 'hi'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              हिंदी
            </button>
          </div>

          {/* Action Button: Save for Clinic Type OR Add for Meds/Tests */}
          {isServices ? null : isClinicType ? (
            canManageClinicTypes ? (
              <div className="flex items-center gap-2">
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmClearForm('Are you sure you want to clear your unsaved clinic specialty changes?')) return;
                      clearTypesDraft(true);
                      handleDiscardTypes();
                      toast.success('Unsaved changes cleared');
                    }}
                    disabled={isSavingTypes}
                    className="flex items-center gap-1.5 px-4 py-2.5 bg-white dark:bg-gray-800 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all font-bold text-sm"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Clear Form</span>
                  </button>
                )}
                <button
                  onClick={handleSaveClinicTypes}
                  disabled={!hasUnsavedChanges || isSavingTypes}
                  className="flex items-center space-x-2 px-6 py-2.5 bg-[#6366f1] text-white rounded-xl hover:bg-[#4f46e5] transition-all shadow-md shadow-indigo-500/20 active:scale-95 font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                >
                {isSavingTypes ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 stroke-[2.5]" />
                )}
                <span>
                  {isSavingTypes
                    ? (language === 'hi' ? 'सहेज रहा है...' : 'Saving...')
                    : (language === 'hi' ? 'परिवर्तन सहेजें' : 'Save Changes')}
                </span>
              </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-gray-400 text-xs font-semibold border border-gray-100 dark:border-gray-700 shadow-sm">
                <span>{language === 'hi' ? 'केवल स्टाफ' : 'Staff only'}</span>
              </div>
            )
          ) : isPkg ? (
            canManage ? (
              <button
                onClick={openAddPackage}
                className="flex items-center space-x-2 px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl hover:from-emerald-700 hover:to-teal-700 transition-all shadow-md shadow-emerald-500/20 active:scale-95 font-bold text-sm"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'hi' ? 'नया पैकेज बनाएं' : 'Add Package'}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-gray-400 text-xs font-semibold border border-gray-100 dark:border-gray-700 shadow-sm">
                <Lock className="w-3.5 h-3.5" /> Doctor / Admin only
              </div>
            )
          ) : (
            <button
              onClick={() => {
                if (isMed) {
                  const saved = readFormDraft(buildDraftKey('clinic_settings_med', { user, entityId: 'add' }));
                  setMedForm(saved ? { ...emptyMed, ...saved } : emptyMed);
                  setModal('addMed');
                } else {
                  const saved = readFormDraft(buildDraftKey('clinic_settings_test', { user, entityId: 'add' }));
                  setTestForm(saved ? { ...emptyTest, ...saved } : emptyTest);
                  setModal('addTest');
                }
              }}
              className="flex items-center space-x-2 px-6 py-2.5 bg-[#6366f1] text-white rounded-xl hover:bg-[#4f46e5] transition-all shadow-md shadow-indigo-500/20 active:scale-95 font-bold text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add {isMed ? 'Medicine' : 'Test'}</span>
            </button>
          )}
        </div>
      </div>

      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* Datalists for native autocomplete */}
      <datalist id="clinic-medicines-datalist">
        {medicines.map(m => <option key={m.id} value={m.name} />)}
      </datalist>
      <datalist id="clinic-tests-datalist">
        {tests.map(t => <option key={t.id} value={t.name} />)}
      </datalist>

      {/* ── Toolbar ── */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
        
        {/* Tabs */}
        <div className="flex bg-[#f1f5f9] dark:bg-gray-900/40 rounded-2xl p-1.5 flex-shrink-0 border border-gray-100 dark:border-gray-700/50 flex-wrap gap-1">
          {[
            { 
              key: 'medicines', 
              label: language === 'hi' ? `दवाइयां (${medicines.length})` : `Medicines (${medicines.length})`, 
              icon: Pill 
            },
            { 
              key: 'tests',     
              label: language === 'hi' ? `जांच (${tests.length})` : `Tests (${tests.length})`,          
              icon: TestTubes 
            },
            { 
              key: 'packages', 
              label: language === 'hi' ? `पैकेज / कोर्सेज (${packages.length})` : `Medicine Packages (${packages.length})`, 
              icon: Package 
            },
            { 
              key: 'clinicType', 
              label: language === 'hi' ? `क्लीनिक प्रकार (${selectedTypeIds.length})` : `Clinic Type (${selectedTypeIds.length})`, 
              icon: Building2 
            },
            {
              key: 'services',
              label: language === 'hi'
                ? `सेवाएं व शुल्क${servicesCount !== null ? ` (${servicesCount})` : ''}`
                : `Services & Prices${servicesCount !== null ? ` (${servicesCount})` : ''}`,
              icon: IndianRupee
            },
          ].map((tab) => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`flex items-center justify-center gap-2 px-5 py-2.5 font-bold text-sm rounded-xl transition-all duration-200 ${
                activeTab === tab.key ? 'bg-[#6366f1] text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:text-gray-200 hover:bg-white dark:bg-gray-800/20'
              }`}>
              <tab.icon className="w-4 h-4" />{tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative flex-1 w-full bg-white dark:bg-gray-800/40 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={
              isMed 
                ? (language === 'hi' ? "दवाइयां खोजें..." : "Search medicines...") 
                : isTest 
                  ? (language === 'hi' ? "जांच खोजें..." : "Search tests...") 
                  : isPkg
                    ? (language === 'hi' ? "पैकेज या बीमारी खोजें (e.g. Typhoid, Fever)..." : "Search packages or diseases...")
                    : isServices
                      ? (language === 'hi' ? "सेवाएं और शुल्क खोजें..." : "Search services & prices...")
                    : (language === 'hi' ? "क्लीनिक प्रकार या उप-प्रकार खोजें..." : "Search clinic specialties or subtypes...")
            }
            className="w-full pl-12 pr-6 py-3.5 text-sm font-medium text-gray-700 dark:text-gray-200 bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all placeholder-gray-400 dark:placeholder-gray-500"
          />
        </div>

      </div>

      {/* ─── TAB CONTENT 1: CLINIC TYPE ───────────────────────────────────── */}
      {isClinicType ? (
        <div className="space-y-6">
          {isLoadingTypes ? (
            <div className="flex flex-col items-center justify-center h-64 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm gap-3">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-500" />
              <p className="text-xs font-semibold text-gray-400">
                {language === 'hi' ? 'क्लीनिक प्रकार लोड हो रहे हैं...' : 'Loading clinic types...'}
              </p>
            </div>
          ) : typesError ? (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-6 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
              <p className="text-sm font-bold text-red-700 dark:text-red-300">{typesError}</p>
              <button
                onClick={fetchClinicTypes}
                className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 transition-colors shadow-sm"
              >
                {language === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}
              </button>
            </div>
          ) : clinicTypes.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-16 text-center border border-gray-100 dark:border-gray-700 shadow-sm space-y-3">
              <Building2 className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto stroke-1" />
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                {language === 'hi' ? 'कोई क्लीनिक प्रकार उपलब्ध नहीं है।' : 'No clinic types configured yet.'}
              </p>
            </div>
          ) : (
            <>
              {/* Category Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {displayedCategories.map((cat) => {
                  const selectedInCatCount = cat.items.filter(it => stagedTypeIds.includes(it.id)).length;
                  const totalInCatCount = cat.items.length;

                  return (
                    <div
                      key={cat.category_key}
                      className="bg-white dark:bg-gray-800/90 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm space-y-4 hover:shadow-md transition-shadow flex flex-col justify-between"
                    >
                      <div>
                        {/* Category Header */}
                        <div className="flex items-center justify-between pb-3.5 border-b border-gray-100 dark:border-gray-700/60">
                          <div className="flex items-center space-x-3">
                            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                              <Building2 className="w-4 h-4" />
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-gray-900 dark:text-white leading-tight">
                                {cat.category_label}
                              </h3>
                              <p className="text-[11px] text-gray-400 font-medium mt-0.5">
                                {totalInCatCount} {totalInCatCount === 1 ? 'subtype' : 'subtypes'}
                              </p>
                            </div>
                          </div>

                          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                            selectedInCatCount > 0
                              ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800'
                              : 'bg-gray-50 dark:bg-gray-700/50 text-gray-400 border-gray-200 dark:border-gray-700'
                          }`}>
                            {selectedInCatCount} / {totalInCatCount}
                          </span>
                        </div>

                        {/* Subtypes Checkbox List */}
                        <div className="space-y-2 mt-3.5">
                          {cat.items.map((subtype) => {
                            const isChecked = stagedTypeIds.includes(subtype.id);
                            return (
                              <label
                                key={subtype.id}
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (canManageClinicTypes) handleToggleType(subtype.id);
                                }}
                                className={`flex items-center justify-between p-3 rounded-xl border transition-all select-none ${
                                  isChecked
                                    ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700 text-indigo-950 dark:text-indigo-200 shadow-sm'
                                    : 'bg-gray-50/50 dark:bg-gray-900/30 border-gray-200/60 dark:border-gray-700/60 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600'
                                } ${canManageClinicTypes ? 'cursor-pointer active:scale-[0.99]' : 'cursor-not-allowed opacity-80'}`}
                                title={!canManageClinicTypes ? (language === 'hi' ? 'केवल स्टाफ' : 'Staff only (Read-only view)') : ''}
                              >
                                <div className="flex items-center space-x-3 pr-2 min-w-0">
                                  <div
                                    className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all flex-shrink-0 ${
                                      isChecked
                                        ? 'bg-indigo-600 border-indigo-600 text-white'
                                        : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800'
                                    }`}
                                  >
                                    {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                  </div>
                                  <span className={`text-xs truncate ${isChecked ? 'font-bold' : 'font-medium'}`}>
                                    {subtype.subtype_label}
                                  </span>
                                </div>
                                <span className="text-[9px] font-mono text-gray-400 dark:text-gray-500 uppercase flex-shrink-0">
                                  {subtype.subtype_key}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Sticky Unsaved Changes Alert Bar (Clinic Staff) */}
              {hasUnsavedChanges && canManageClinicTypes && (
                <div className="sticky bottom-4 z-20 bg-white dark:bg-gray-800 border-2 border-indigo-500 rounded-2xl p-4 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-3 animate-in slide-in-from-bottom-4 duration-200">
                  <div className="flex items-center space-x-3">
                    <div className="w-3 h-3 rounded-full bg-amber-500 animate-ping flex-shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-gray-900 dark:text-white">
                        {language === 'hi' ? 'बिना सहेजे गए परिवर्तन हैं' : 'You have unsaved changes'}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        {language === 'hi'
                          ? 'अपने क्लीनिक के प्रकारों को अद्यतित रखने के लिए "परिवर्तन सहेजें" पर क्लिक करें।'
                          : 'Save changes to update your clinic specialty profile.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2.5 w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      onClick={handleDiscardTypes}
                      disabled={isSavingTypes}
                      className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors flex items-center space-x-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{language === 'hi' ? 'रद्द करें' : 'Discard'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveClinicTypes}
                      disabled={isSavingTypes}
                      className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-md shadow-indigo-500/25 flex items-center space-x-1.5 disabled:opacity-50 active:scale-95"
                    >
                      {isSavingTypes ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      )}
                      <span>
                        {isSavingTypes
                          ? (language === 'hi' ? 'सहेज रहा है...' : 'Saving...')
                          : (language === 'hi' ? 'परिवर्तन सहेजें' : 'Save Changes')}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : isPkg ? (
        /* ─── TAB CONTENT 3: MEDICINE PACKAGES (ORDER SETS) ─────────────────── */
        isLoading ? (
          <div className="flex items-center justify-center h-64 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-500" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Packages Subheader & Filter Bar */}
            <div className="bg-white dark:bg-gray-800/40 rounded-[24px] shadow-sm border border-gray-100 dark:border-gray-700 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Package className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white leading-tight">
                      {language === 'hi' ? 'क्लिनिकल कोर्स पैकेज (Order Sets)' : 'Clinical Medicine Packages & Protocols'}
                    </h2>
                    {packages.filter(p => p.is_review_due || (p.days_since_review !== undefined && p.days_since_review >= 30)).length > 0 && (
                      <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-300">
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                        {packages.filter(p => p.is_review_due || (p.days_since_review !== undefined && p.days_since_review >= 30)).length} {language === 'hi' ? 'समीक्षा बाकी' : 'Review Due'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {language === 'hi'
                      ? 'बीमारी निदान (Diagnosis) से मेल खाने पर परामर्श के समय यह कोर्स अपने आप सुझाये जाएंगे।'
                      : 'Standardized medicine & test bundles auto-suggested during consultation upon diagnosis match.'}
                  </p>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { key: 'All', label: language === 'hi' ? `सभी (${packages.length})` : `All (${packages.length})` },
                  { key: 'ReviewDue', label: `⚠️ ${language === 'hi' ? 'समीक्षा आवश्यक' : 'Review Due'} (${packages.filter(p => p.is_review_due || (p.days_since_review !== undefined && p.days_since_review >= 30)).length})` },
                  { key: 'Pediatric', label: `👶 ${language === 'hi' ? 'बच्चे' : 'Pediatric'} (${packages.filter(p => p.target_age_group === 'PEDIATRIC' || (p.max_age && p.max_age <= 12)).length})` },
                  { key: 'Adult', label: `🧑 ${language === 'hi' ? 'वयस्क' : 'Adult'} (${packages.filter(p => p.target_age_group === 'ADULT' || (p.min_age >= 12 && p.max_age > 12)).length})` },
                ].map(f => (
                  <button
                    key={f.key}
                    onClick={() => setPkgFilter(f.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${
                      pkgFilter === f.key
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Packages Grid */}
            {filteredPackages.length === 0 ? (
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-16 text-center border border-gray-100 dark:border-gray-700 shadow-sm space-y-3">
                <Package className="w-14 h-14 text-gray-300 dark:text-gray-600 mx-auto stroke-1" />
                <p className="text-base font-bold text-gray-700 dark:text-gray-300">
                  {searchQuery ? `No packages matched "${searchQuery}".` : (language === 'hi' ? 'कोई पैकेज नहीं मिला।' : 'No packages found.')}
                </p>
                <p className="text-xs text-gray-400 max-w-sm mx-auto">
                  {language === 'hi'
                    ? 'अपनी क्लिनिक के लिए टाइफाइड, बुखार, एसिडिटी जैसे रोगों का नया कोर्स पैकेज बनाएं।'
                    : 'Click "Add Package" to create standard protocols for routine OPD conditions.'}
                </p>
                {canManage && (
                  <button
                    onClick={openAddPackage}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md transition-all active:scale-95"
                  >
                    <Plus className="w-4 h-4" /> {language === 'hi' ? 'पहला पैकेज बनाएं' : 'Create First Package'}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredPackages.map((pkg) => {
                  const isReviewDue = pkg.is_review_due || (pkg.days_since_review !== undefined && pkg.days_since_review >= 30);
                  const daysSince = pkg.days_since_review !== undefined ? pkg.days_since_review : 0;
                  const keywords = (pkg.disease_keywords || '').split(',').map(k => k.trim()).filter(Boolean);

                  return (
                    <div
                      key={pkg.id}
                      className="bg-white dark:bg-gray-800/90 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
                    >
                      <div className="p-6 space-y-4">
                        {/* Package Card Top Bar */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-base font-extrabold text-gray-900 dark:text-white leading-snug">
                                {pkg.package_name}
                              </h3>
                              {/* Target Age Badge */}
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                {pkg.target_age_group === 'PEDIATRIC'
                                  ? '👶 Pediatric (< 12 yrs)'
                                  : pkg.target_age_group === 'ADULT'
                                    ? '🧑 Adult (12-60 yrs)'
                                    : pkg.target_age_group === 'SENIOR'
                                      ? '🧓 Senior (60+ yrs)'
                                      : pkg.target_age_group === 'CUSTOM'
                                        ? `🎯 ${pkg.min_age}-${pkg.max_age} yrs`
                                        : '🌐 All Ages'}
                              </span>
                            </div>

                            {/* Keywords pills */}
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              <span className="text-[11px] font-semibold text-gray-400">Triggers:</span>
                              {keywords.length > 0 ? (
                                keywords.map((kw, i) => (
                                  <span key={i} className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-300">
                                    #{kw}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-gray-400 italic">No keywords</span>
                              )}
                            </div>
                          </div>

                          {/* 30-Day Alert Banner / Verification Status */}
                          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                            {isReviewDue ? (
                              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shadow-sm animate-pulse">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                <span>30d Review Due ({daysSince}d old)</span>
                              </div>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                                ✓ Verified {daysSince}d ago
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 30-Day Warning Helper Box if due */}
                        {isReviewDue && (
                          <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                              <span>{language === 'hi' ? '30 दिन पूरे हो चुके हैं। कृपया दवाइयों की उपलब्धता और ब्रांड्स की समीक्षा करें।' : 'Package is 30+ days old. Verify brand availability and compositions.'}</span>
                            </div>
                            {canManage && (
                              <button
                                onClick={() => handleVerifyPackage(pkg.id, pkg.package_name)}
                                className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px] whitespace-nowrap shadow-sm transition-all active:scale-95"
                              >
                                {language === 'hi' ? 'सत्यापित करें' : 'Verify Now'}
                              </button>
                            )}
                          </div>
                        )}

                        {/* Medicines List */}
                        <div className="space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 flex items-center justify-between">
                            <span>Medicines ({pkg.medicines?.length || 0})</span>
                            <span className="text-[10px] text-gray-400 lowercase font-medium">frequency • food • instructions • duration</span>
                          </p>
                          <div className="bg-gray-50 dark:bg-gray-900/40 rounded-2xl p-3 space-y-2 border border-gray-100 dark:border-gray-700/60">
                            {(pkg.medicines || []).map((med, idx) => (
                              <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between text-xs py-1 border-b border-gray-200/50 dark:border-gray-800 last:border-0 gap-1">
                                <div className="flex items-center gap-2">
                                  <div className="w-5 h-5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-[10px]">
                                    {idx + 1}
                                  </div>
                                  <span className="font-bold text-gray-800 dark:text-gray-200">{med.name}</span>
                                  {med.dosage && (
                                    <span className="text-gray-500 font-medium">({med.dosage})</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap text-[11px] pl-7 sm:pl-0">
                                  {/* Timing badges */}
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 font-bold">
                                    {(med.timing || ['morning']).join(' - ')}
                                  </span>
                                  {/* Food relation */}
                                  {med.food_relation && (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getFoodBadgeColor(med.food_relation)}`}>
                                      {med.food_relation}
                                    </span>
                                  )}
                                  {/* Medium Instructions */}
                                  {med.medium_instructions && (
                                    <span className="text-teal-600 dark:text-teal-400 italic">
                                      "{med.medium_instructions}"
                                    </span>
                                  )}
                                  {/* Duration */}
                                  <span className="px-2 py-0.5 rounded bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-semibold text-[10px]">
                                    {med.duration || '5 Days'}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Tests (if any) */}
                        {pkg.tests && pkg.tests.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                              Recommended Tests ({pkg.tests.length})
                            </p>
                            <div className="flex items-center gap-2 flex-wrap">
                              {pkg.tests.map((test, idx) => (
                                <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                  <TestTubes className="w-3 h-3 text-purple-500" />
                                  {test.name}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Advice & Follow-Up */}
                        {(pkg.doctor_advice || pkg.follow_up_days) && (
                          <div className="bg-blue-50/50 dark:bg-blue-900/10 rounded-xl p-3 border border-blue-100 dark:border-blue-900/30 text-xs text-blue-900 dark:text-blue-300 space-y-1">
                            {pkg.doctor_advice && (
                              <p className="line-clamp-2">
                                <span className="font-bold">Advice:</span> {pkg.doctor_advice}
                              </p>
                            )}
                            {pkg.follow_up_days && (
                              <p className="text-[11px] text-blue-700 dark:text-blue-400">
                                📅 Follow-up recommended after <span className="font-bold">{pkg.follow_up_days} days</span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="px-6 py-3.5 bg-gray-50/80 dark:bg-gray-900/50 border-t border-gray-100 dark:border-gray-700/60 flex items-center justify-between">
                        <span className="text-[11px] text-gray-400">
                          ID: #{pkg.id}
                        </span>
                        {canManage ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleVerifyPackage(pkg.id, pkg.package_name)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg transition-colors flex items-center gap-1"
                              title="Reset 30-day review reminder"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Renew 30d</span>
                            </button>
                            <button
                              onClick={() => openEditPackage(pkg)}
                              className="p-1.5 text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-colors"
                              title="Edit Package"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeletePackage(pkg.id, pkg.package_name)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors"
                              title="Delete Package"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400 italic">View only</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )
      ) : isServices ? (
        <ServicesCatalogPanel
          canManage={true}
          searchQuery={searchQuery}
          onCountChange={setServicesCount}
        />
      ) : (
        /* ─── TAB CONTENT 2: MEDICINES / TESTS TABLE CARD ─────────────────── */
        isLoading ? (
          <div className="flex items-center justify-center h-64 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm">
            <div className={`animate-spin rounded-full h-10 w-10 border-b-2 ${isMed ? 'border-indigo-500' : 'border-purple-500'}`} />
          </div>
        ) : (
          <div className="bg-white dark:bg-gray-800/40 rounded-[24px] shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
            {/* Card Sub-Header */}
            <div className="px-8 py-6 flex items-center justify-between border-b border-gray-100 dark:border-gray-700 bg-transparent">
              <div className="flex items-center gap-4">
                <div className={`w-11 h-11 rounded-[12px] flex items-center justify-center flex-shrink-0 ${isMed ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-500' : 'bg-purple-50 dark:bg-purple-900/20 text-purple-500'}`}>
                  {isMed ? <Pill className="w-5 h-5" /> : <TestTubes className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-[16px] font-bold text-gray-900 dark:text-white leading-tight">
                    Registered {isMed ? 'Medicines' : 'Tests'}
                  </h2>
                  <p className="text-[12.5px] font-medium text-gray-400 mt-0.5">
                    {isMed ? medicines.length : tests.length} item(s) · Quick-select available in consultations
                  </p>
                </div>
              </div>
              <div className="bg-indigo-50 dark:bg-indigo-900/20 text-nowrap text-indigo-500 px-4 py-1.5 rounded-full text-[11px] font-bold border border-indigo-100 tracking-wide">
                {isMed ? filteredMeds.length : filteredTests.length} shown
              </div>
            </div>

            {/* ── Category filter tabs for Tests ── */}
            {!isMed && (
              <div className="px-8 py-5 pb-0 flex gap-2.5 flex-wrap border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
                {['All', ...availableTestCategories].map(cat => {
                  const count = cat === 'All' ? tests.length : tests.filter(t => t.category?.toLowerCase() === cat.toLowerCase()).length;
                  const styleKey = cat.toLowerCase();
                  const btnConfig = catTabColors[styleKey] || {
                    active: 'bg-indigo-500 text-white border-indigo-500 shadow-md shadow-indigo-200',
                    inactive: 'bg-white dark:bg-gray-800 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20',
                  };
                  const active = testCategoryFilter.toLowerCase() === cat.toLowerCase();
                  return (
                    <button key={cat}
                      onClick={() => setTestCategoryFilter(cat)}
                      className={`mb-5 px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all border ${active ? btnConfig.active : btnConfig.inactive}`}>
                      {cat !== 'All' && <TestTubes className="w-3.5 h-3.5 inline mr-1 opacity-80" />}{cat} <span className="opacity-80">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Table List Layout */}
            {(isMed ? filteredMeds : filteredTests).length === 0 ? (
              <div className={`flex flex-col items-center justify-center p-16 gap-3 ${isMed ? 'text-indigo-300' : 'text-purple-300'}`}>
                <AlertCircle className="w-14 h-14 opacity-30" />
                <p className="font-semibold text-sm">
                  {searchQuery ? `No ${isMed ? 'medicines' : 'tests'} matched "${searchQuery}".` : `No ${isMed ? 'medicines' : 'tests'} found.`}
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-gray-800 overflow-x-auto scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700">
                <div className="min-w-[900px]">
                  <div className={`grid grid-cols-12 gap-4 px-8 py-4 border-b border-gray-100 dark:border-gray-700`}>
                    <div className={`${isMed ? 'col-span-3' : 'col-span-6'} text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase`}>{isMed ? 'BRAND NAME' : 'NAME'}</div>
                    {isMed ? (
                      <>
                        <div className="col-span-3 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">SALT / GENERIC NAME</div>
                        <div className="col-span-1 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">TYPE</div>
                        <div className="col-span-2 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">CATEGORY</div>
                        <div className="col-span-2 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">DOSAGE / DURATION</div>
                      </>
                    ) : (
                      <div className="col-span-4 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">CATEGORY</div>
                    )}
                    <div className={`${isMed ? 'col-span-1' : 'col-span-2'} text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase text-right`}>ACTIONS</div>
                  </div>
                  <div className="flex flex-col">
                    {isMed ? filteredMeds.map((med) => {
                      const isOtc = med.category === 'OTC';
                      return (
                      <div key={med.id} className="grid grid-cols-12 gap-4 items-center px-8 py-5 bg-white dark:bg-gray-800 border-b border-gray-50 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                        <div className="col-span-3 flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-[8px] flex items-center justify-center bg-indigo-50 dark:bg-indigo-900/20 text-indigo-400 flex-shrink-0">
                            <Pill className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 dark:text-white text-[14px] leading-tight truncate">{med.name}</p>
                            {(med.strength || med.manufacturer) && (
                              <p className="text-[11px] text-gray-400 truncate mt-0.5">
                                {[med.strength, med.manufacturer].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="col-span-3 min-w-0">
                          <p className="text-[13px] font-semibold text-gray-700 dark:text-gray-200 truncate">
                            {med.generic_name || <span className="text-gray-300 italic">—</span>}
                          </p>
                        </div>
                        <div className="col-span-1">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800">
                            {med.medicine_type || 'Tablet'}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            isOtc
                              ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          }`}>
                            {med.category || 'Prescription Required'}
                          </span>
                        </div>
                        <div className="col-span-2 min-w-0">
                          <p className="text-[12.5px] font-semibold text-gray-600 dark:text-gray-300 truncate">
                            {[med.default_dosage, med.default_duration].filter(Boolean).join(' · ') || <span className="text-gray-300 italic">—</span>}
                          </p>
                          <span className={`inline-flex items-center px-2 py-0.5 mt-1 rounded-full text-[10px] font-bold border ${getFoodBadgeColor(med.default_food_relation)}`}>
                            {med.default_food_relation || '—'}
                          </span>
                          {med.default_instructions && (
                            <p className="text-[10.5px] font-medium text-amber-600 dark:text-amber-400 truncate mt-1" title={med.default_instructions}>
                              {med.default_instructions}
                            </p>
                          )}
                        </div>
                        <div className="col-span-1 flex justify-end">
                          <div className="flex items-center gap-1 transition-opacity">
                            <button onClick={() => openEditMed(med)}
                              className="p-1.5 text-indigo-400 hover:text-indigo-600 dark:text-indigo-400 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 bg-indigo-50/50 dark:bg-indigo-900/10 rounded-lg transition-all" title="Edit">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDeleteMedicine(med.id, med.name)}
                              className="p-1.5 text-rose-400 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-900/30 bg-rose-50/50 dark:bg-rose-900/10 rounded-lg transition-all" title="Delete">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                    }) : filteredTests.map((test) => {
                      const catKey = test.category?.toLowerCase() || 'other';
                      const badgeColor = categoryColors[catKey] || 'bg-white dark:bg-gray-800 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400';
                      return (
                        <div key={test.id} className="grid grid-cols-12 gap-4 items-center px-8 py-5 bg-white dark:bg-gray-800 border-b border-gray-50 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                          <div className="col-span-6 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-[8px] flex items-center justify-center bg-indigo-50 dark:bg-indigo-900/20 text-indigo-400 flex-shrink-0">
                              <TestTubes className="w-4 h-4" />
                            </div>
                            <span className="text-[13.5px] font-bold text-gray-800 dark:text-gray-200 group-hover:text-indigo-600 transition-colors">
                              {test.name}
                            </span>
                          </div>
                          <div className="col-span-4">
                            <span className={`inline-flex px-3 py-1 rounded-full text-[11px] font-bold border ${badgeColor}`}>
                              {test.category || 'Other'}
                            </span>
                          </div>
                          <div className="col-span-2 flex justify-end">
                            <div className="flex items-center gap-1 transition-opacity">
                              <button onClick={() => openEditTest(test)}
                                className="p-1.5 text-indigo-400 hover:text-indigo-600 dark:text-indigo-400 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 bg-indigo-50/50 dark:bg-indigo-900/10 rounded-lg transition-all" title="Edit">
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeleteTest(test.id, test.name)}
                                className="p-1.5 text-rose-400 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-900/30 bg-rose-50/50 dark:bg-rose-900/10 rounded-lg transition-all" title="Delete">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
};

// ─── Test Form (reused for Add & Edit) ───────────────────────────────────────
const TestForm = ({ form, setForm, categories = TEST_CATEGORIES, onSubmit, onClear, onCancel, isSubmitting, label }) => (
  <form onSubmit={onSubmit} className="space-y-4">
    <Field label="Test Name *" icon={TestTubes}>
      <input type="text" value={form.name}
        onChange={e => setForm({ ...form, name: e.target.value })}
        className={inputCls('indigo')} placeholder="e.g. CBC, LFT, HbA1c" required autoFocus />
    </Field>
    <Field label="Category">
      <select value={form.category}
        onChange={e => {
          const val = e.target.value;
          setForm({
            ...form,
            category: val,
            customCategory: val === NEW_CATEGORY_VALUE ? (form.customCategory || '') : '',
          });
        }}
        className={selectCls.replace('blue', 'indigo')}>
        {categories.map(c => <option key={c} value={c}>{c}</option>)}
        <option value={NEW_CATEGORY_VALUE}>+ New Category</option>
      </select>
      {form.category === NEW_CATEGORY_VALUE && (
        <input
          type="text"
          value={form.customCategory || ''}
          onChange={e => setForm({ ...form, customCategory: e.target.value })}
          maxLength={100}
          placeholder="Enter new category name (e.g. Neurology, Hormone)"
          className={`${selectCls.replace('blue', 'indigo')} mt-2`}
          required
          autoFocus
        />
      )}
    </Field>
    <div className="flex flex-wrap gap-2.5 pt-2">
      {typeof onClear === 'function' && (
        <button type="button" onClick={onClear} disabled={isSubmitting}
          className="px-4 py-3 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-bold text-sm hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors inline-flex items-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> Clear Form
        </button>
      )}
      <button type="button" onClick={onCancel}
        className="flex-1 py-3 rounded-xl border-2 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-bold text-sm hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
        Cancel
      </button>
      <button type="submit" disabled={isSubmitting}
        className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-bold py-3 rounded-xl hover:shadow-lg transition-all active:scale-95 disabled:opacity-60 text-sm">
        <Plus className="w-4 h-4" />{isSubmitting ? 'Saving…' : label}
      </button>
    </div>
  </form>
);

// ─── Package Modal (Create & Edit) ───────────────────────────────────────────
const PackageModal = ({ modal, pkgForm, setPkgForm, onSubmit, onCancel, isSubmitting, language, medicines = [], tests = [] }) => {
  const updateMedRow = (index, field, value) => {
    const updated = [...pkgForm.medicines];
    updated[index] = { ...updated[index], [field]: value };
    setPkgForm({ ...pkgForm, medicines: updated });
  };

  const toggleMedTiming = (index, slot) => {
    const current = Array.isArray(pkgForm.medicines[index]?.timing) ? pkgForm.medicines[index].timing : [];
    const next = current.includes(slot)
      ? current.filter(s => s !== slot)
      : [...current, slot];
    updateMedRow(index, 'timing', next.length > 0 ? next : [slot]);
  };

  const addMedRow = () => {
    setPkgForm({
      ...pkgForm,
      medicines: [
        ...pkgForm.medicines,
        { name: '', dosage: '1 Tablet', timing: ['morning', 'night'], food_relation: 'After Food', medium_instructions: 'With water', duration: '5 Days' }
      ]
    });
  };

  const removeMedRow = (index) => {
    if (pkgForm.medicines.length <= 1) {
      toast.error('At least one medicine is required');
      return;
    }
    setPkgForm({
      ...pkgForm,
      medicines: pkgForm.medicines.filter((_, i) => i !== index)
    });
  };

  const updateTestRow = (index, field, value) => {
    const updated = [...pkgForm.tests];
    updated[index] = { ...updated[index], [field]: value };
    setPkgForm({ ...pkgForm, tests: updated });
  };

  const addTestRow = () => {
    setPkgForm({
      ...pkgForm,
      tests: [...(pkgForm.tests || []), { name: '', category: 'Blood' }]
    });
  };

  const removeTestRow = (index) => {
    setPkgForm({
      ...pkgForm,
      tests: pkgForm.tests.filter((_, i) => i !== index)
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 md:p-6" onClick={onCancel}>
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="p-6 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white/20 p-2.5 rounded-2xl">
              <Package className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-black">
                {modal === 'addPackage' ? (language === 'hi' ? 'नया कोर्स पैकेज बनाएं' : 'Create Medicine Package') : (language === 'hi' ? 'कोर्स पैकेज संपादित करें' : 'Edit Medicine Package')}
              </h2>
              <p className="text-xs text-white/80 mt-0.5">
                {language === 'hi'
                  ? 'रोग निदान कीवर्ड्स, दवाइयां, खुराक, समय, माध्यम (पानी/दूध), और जांच परिभाषित करें'
                  : 'Define diagnosis triggers, medicines, dosages, timing, medium (water/milk), duration, and tests'}
              </p>
            </div>
          </div>
          <button onClick={onCancel} className="bg-white/20 hover:bg-white/30 p-2 rounded-xl transition-colors">
            <X className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Row 1: Name & Target Age */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-gray-500 uppercase tracking-wide">
                Package Name *
              </label>
              <input
                type="text"
                required
                value={pkgForm.package_name}
                onChange={e => setPkgForm({ ...pkgForm, package_name: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm font-medium focus:bg-white focus:ring-2 focus:ring-emerald-200 outline-none"
                placeholder="e.g. Typhoid 7-Day Care Protocol"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-black text-gray-500 uppercase tracking-wide">
                Target Age Group / Clinic Fit
              </label>
              <select
                value={pkgForm.target_age_group}
                onChange={e => setPkgForm({ ...pkgForm, target_age_group: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm font-medium focus:bg-white focus:ring-2 focus:ring-emerald-200 outline-none cursor-pointer"
              >
                <option value="ALL">🌐 All Ages (0 - 120 yrs)</option>
                <option value="PEDIATRIC">👶 Pediatric (0 - 12 yrs)</option>
                <option value="ADULT">🧑 Adult (12 - 60 yrs)</option>
                <option value="SENIOR">🧓 Senior (60+ yrs)</option>
                <option value="CUSTOM">🎯 Custom Range...</option>
              </select>
            </div>
          </div>

          {/* Custom Min/Max Age if selected */}
          {pkgForm.target_age_group === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-4 p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800">
              <div className="space-y-1">
                <label className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Min Age (Years)</label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={pkgForm.min_age}
                  onChange={e => setPkgForm({ ...pkgForm, min_age: parseInt(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Max Age (Years)</label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={pkgForm.max_age}
                  onChange={e => setPkgForm({ ...pkgForm, max_age: parseInt(e.target.value) || 120 })}
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 text-sm"
                />
              </div>
            </div>
          )}

          {/* Disease Keywords Triggers */}
          <div className="space-y-1.5">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wide">
              Disease Trigger Keywords (Comma-Separated) *
            </label>
            <input
              type="text"
              required
              value={pkgForm.disease_keywords}
              onChange={e => setPkgForm({ ...pkgForm, disease_keywords: e.target.value })}
              className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm font-medium focus:bg-white focus:ring-2 focus:ring-emerald-200 outline-none"
              placeholder="e.g. Typhoid, Enteric Fever, Motijhara, Moti Jhara"
            />
            <p className="text-[11px] text-gray-400">
              💡 When doctor enters any of these disease names in provisional diagnosis, this package will be suggested via a smooth floating banner.
            </p>
          </div>

          {/* Medicines Builder */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pill className="w-4 h-4 text-emerald-600" />
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Medicines In Course ({pkgForm.medicines?.length || 0})
                </h4>
              </div>
              <button
                type="button"
                onClick={addMedRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 rounded-xl transition-all"
              >
                <Plus className="w-3.5 h-3.5" /> Add Medicine
              </button>
            </div>

            <div className="space-y-3">
              {(pkgForm.medicines || []).map((med, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-black text-emerald-600">Medicine #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeMedRow(idx)}
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Remove medicine"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Inputs row 1: Name, Dosage, Duration */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-6 space-y-1">
                      <label className="text-[11px] font-bold text-gray-500">Medicine Name *</label>
                      <input
                        type="text"
                        list="clinic-medicines-datalist"
                        required
                        value={med.name}
                        onChange={e => updateMedRow(idx, 'name', e.target.value)}
                        placeholder="e.g. Paracetamol 650mg"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                      <label className="text-[11px] font-bold text-gray-500">Dosage</label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={e => updateMedRow(idx, 'dosage', e.target.value)}
                        placeholder="e.g. 1 Tablet / 5ml"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                      <label className="text-[11px] font-bold text-gray-500">Duration</label>
                      <input
                        type="text"
                        value={med.duration}
                        onChange={e => updateMedRow(idx, 'duration', e.target.value)}
                        placeholder="e.g. 5 Days"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium"
                      />
                    </div>
                  </div>

                  {/* Inputs row 2: Timing pills, Food Relation, Vehicle/Medium */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
                    {/* Timing Pills */}
                    <div className="md:col-span-5 space-y-1">
                      <label className="text-[11px] font-bold text-gray-500">Timing Frequency</label>
                      <div className="flex gap-1.5 flex-wrap">
                        {[
                          { key: 'morning', label: 'Morning' },
                          { key: 'afternoon', label: 'Noon' },
                          { key: 'evening', label: 'Eve' },
                          { key: 'night', label: 'Night' },
                        ].map(t => {
                          const isSelected = (med.timing || []).includes(t.key);
                          return (
                            <button
                              key={t.key}
                              type="button"
                              onClick={() => toggleMedTiming(idx, t.key)}
                              className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all ${
                                isSelected
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Food Relation */}
                    <div className="md:col-span-3 space-y-1">
                      <label className="text-[11px] font-bold text-gray-500">Food Relation</label>
                      <select
                        value={med.food_relation || 'After Food'}
                        onChange={e => updateMedRow(idx, 'food_relation', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-medium cursor-pointer"
                      >
                        <option value="After Food">After Food</option>
                        <option value="Before Food">Before Food</option>
                        <option value="With Food">With Food</option>
                        <option value="No Relation">No Relation</option>
                      </select>
                    </div>

                    {/* Medium / Vehicle Instructions */}
                    <div className="md:col-span-4 space-y-1">
                      <label className="text-[11px] font-bold text-gray-500">Vehicle / Medium</label>
                      <input
                        type="text"
                        value={med.medium_instructions || ''}
                        onChange={e => updateMedRow(idx, 'medium_instructions', e.target.value)}
                        placeholder="e.g. With warm water, With milk"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-medium"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tests Builder */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TestTubes className="w-4 h-4 text-purple-600" />
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Recommended Tests ({pkgForm.tests?.length || 0})
                </h4>
              </div>
              <button
                type="button"
                onClick={addTestRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 rounded-xl transition-all"
              >
                <Plus className="w-3.5 h-3.5" /> Add Test
              </button>
            </div>

            <div className="space-y-2">
              {(pkgForm.tests || []).map((test, idx) => (
                <div key={idx} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                  <div className="flex-1">
                    <input
                      type="text"
                      list="clinic-tests-datalist"
                      value={test.name}
                      onChange={e => updateTestRow(idx, 'name', e.target.value)}
                      placeholder="e.g. Complete Blood Count (CBC), Widal"
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium"
                    />
                  </div>
                  <div className="w-40">
                    <select
                      value={test.category || 'Blood'}
                      onChange={e => updateTestRow(idx, 'category', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-medium cursor-pointer"
                    >
                      {TEST_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTestRow(idx)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Advice & Follow-Up */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2">
            <div className="md:col-span-9 space-y-1">
              <label className="block text-xs font-black text-gray-500 uppercase tracking-wide">
                Doctor Advice / Diet / Lifestyle Instructions
              </label>
              <textarea
                rows={2}
                value={pkgForm.doctor_advice}
                onChange={e => setPkgForm({ ...pkgForm, doctor_advice: e.target.value })}
                placeholder="e.g. Drink boiled water, light soft diet, bed rest, complete full antibiotic course"
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm font-medium focus:bg-white focus:ring-2 focus:ring-emerald-200 outline-none"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="block text-xs font-black text-gray-500 uppercase tracking-wide">
                Follow-Up (Days)
              </label>
              <input
                type="number"
                min="1"
                max="365"
                value={pkgForm.follow_up_days}
                onChange={e => setPkgForm({ ...pkgForm, follow_up_days: parseInt(e.target.value) || 7 })}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm font-medium focus:bg-white focus:ring-2 focus:ring-emerald-200 outline-none"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-bold text-sm hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-sm rounded-xl shadow-lg transition-all active:scale-95 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{modal === 'addPackage' ? 'Create Package' : 'Update Package'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ClinicSettings;

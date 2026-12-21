import React, { useMemo, useState } from 'react';
import {
  Package, Plus, Pencil, Trash2, Search, AlertTriangle, Clock, RotateCcw, TestTubes,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { clinicSettingsAPI } from '../../../services/api';
import ConfirmDialog from '../ConfirmDialog';
import PackageFormModal from './PackageFormModal';

const EMPTY_PACKAGE = {
  package_name: '',
  disease_keywords: '',
  target_age_group: 'ALL',
  min_age: 0,
  max_age: 120,
  doctor_advice: '',
  follow_up_days: 7,
  medicines: [
    {
      name: '',
      dosage: '1 Tablet',
      timing: ['morning', 'night'],
      food_relation: 'After Food',
      medium_instructions: 'With water',
      duration: '5 Days',
    },
  ],
  tests: [],
};

const AGE_GROUP_BADGES = {
  PEDIATRIC: 'Pediatric (0-12 yrs)',
  ADULT: 'Adult (12-60 yrs)',
  SENIOR: 'Senior (60+ yrs)',
  ALL: 'All Ages',
};

const PackagesTab = ({
  packages = [],
  medicines = [],
  tests = [],
  isLoading,
  canManage,
  language = 'en',
  onRefresh,
  searchQuery,
  setSearchQuery,
}) => {
  const [pkgFilter, setPkgFilter] = useState('All');
  const [modal, setModal] = useState(null); // null | 'addPackage' | 'editPackage'
  const [editTarget, setEditTarget] = useState(null);
  const [pkgForm, setPkgForm] = useState(EMPTY_PACKAGE);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packages.filter((p) => {
      if (pkgFilter === 'ReviewDue' && !p.is_review_due) return false;
      if (pkgFilter === 'Pediatric' && p.target_age_group !== 'PEDIATRIC') return false;
      if (pkgFilter === 'Adult' && p.target_age_group !== 'ADULT') return false;
      if (!q) return true;
      const inName = p.package_name?.toLowerCase().includes(q);
      const inKeywords = p.disease_keywords?.toLowerCase().includes(q);
      const inMeds = (p.medicines || []).some((m) => m.name?.toLowerCase().includes(q));
      return inName || inKeywords || inMeds;
    });
  }, [packages, searchQuery, pkgFilter]);

  const reviewDueCount = useMemo(
    () => packages.filter((p) => p.is_review_due).length,
    [packages]
  );

  const openAddPackage = () => {
    setEditTarget(null);
    setPkgForm(EMPTY_PACKAGE);
    setModal('addPackage');
  };

  const openEditPackage = (pkg) => {
    setEditTarget(pkg);
    setPkgForm({
      package_name: pkg.package_name || '',
      disease_keywords: pkg.disease_keywords || '',
      target_age_group: pkg.target_age_group || 'ALL',
      min_age: pkg.min_age ?? 0,
      max_age: pkg.max_age ?? 120,
      doctor_advice: pkg.doctor_advice || '',
      follow_up_days: pkg.follow_up_days || 7,
      medicines: (pkg.medicines?.length ? pkg.medicines : EMPTY_PACKAGE.medicines).map((m) => ({
        name: m.name,
        dosage: m.dosage || '1 Tablet',
        timing: Array.isArray(m.timing) ? m.timing : ['morning', 'night'],
        food_relation: m.food_relation || 'After Food',
        medium_instructions: m.medium_instructions || '',
        duration: m.duration || '5 Days',
      })),
      tests: (pkg.tests || []).map((t) => ({
        name: t.name,
        category: t.category || t.test_category || 'Blood',
      })),
    });
    setModal('editPackage');
  };

  const handleSavePackage = async (e) => {
    e.preventDefault();
    if (!pkgForm.package_name?.trim()) {
      return toast.error(language === 'hi' ? 'पैकेज का नाम आवश्यक है' : 'Package name is required');
    }
    const validMeds = (pkgForm.medicines || []).filter((m) => m.name && m.name.trim());
    if (validMeds.length === 0) {
      return toast.error(
        language === 'hi' ? 'कृपया कम से कम एक दवा का नाम दर्ज करें' : 'Please add at least one medicine'
      );
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...pkgForm,
        medicines: validMeds,
        tests: (pkgForm.tests || []).filter((t) => t.name && t.name.trim()),
      };

      if (modal === 'addPackage') {
        await clinicSettingsAPI.addPackage(payload);
        toast.success(language === 'hi' ? 'पैकेज बनाया गया!' : 'Package created successfully');
      } else if (modal === 'editPackage' && editTarget?.id) {
        await clinicSettingsAPI.updatePackage(editTarget.id, payload);
        toast.success(language === 'hi' ? 'पैकेज अपडेट हो गया!' : 'Package updated successfully');
      }
      setModal(null);
      setEditTarget(null);
      await onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save package');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyPackage = async (pkgId, pkgName) => {
    try {
      await clinicSettingsAPI.verifyPackageReview(pkgId);
      toast.success(`30-day review verified for "${pkgName}"`);
      await onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to verify package');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setIsDeleting(true);
    try {
      await clinicSettingsAPI.deletePackage(deleteTarget.id);
      toast.success(`"${deleteTarget.package_name}" deleted`);
      setDeleteTarget(null);
      await onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete package');
    } finally {
      setIsDeleting(false);
    }
  };

  const hasFilters = searchQuery.trim() !== '' || pkgFilter !== 'All';

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'पैकेज, बीमारी या दवाई खोजें...'
                : 'Search packages, trigger diseases, or medicines...'
            }
            aria-label="Search medicine packages"
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {[
            { key: 'All', label: `All (${packages.length})` },
            { key: 'ReviewDue', label: `Review Due (${reviewDueCount})` },
            { key: 'Pediatric', label: 'Pediatric' },
            { key: 'Adult', label: 'Adult' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setPkgFilter(f.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                pkgFilter === f.key
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              }`}
            >
              {f.label}
            </button>
          ))}

          {canManage && (
            <button
              type="button"
              onClick={openAddPackage}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create Package</span>
            </button>
          )}
        </div>
      </div>

      {/* Cards Grid / Empty / Loading */}
      {isLoading ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <p className="text-sm text-gray-500 dark:text-gray-400">Loading treatment packages...</p>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-500 flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              {hasFilters ? 'No treatment packages match your filter' : 'No medicine packages configured'}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Bundle disease triggers, standardized courses, and lab tests for one-click prescribing.
            </p>
          </div>
          {canManage && !hasFilters && (
            <button
              type="button"
              onClick={openAddPackage}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl"
            >
              <Plus className="w-4 h-4" />
              Create First Package
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredPackages.map((pkg) => {
            const keywords = (pkg.disease_keywords || '')
              .split(',')
              .map((k) => k.trim())
              .filter(Boolean);
            const daysSince = pkg.days_since_verified ?? 0;
            const ageLabel =
              pkg.target_age_group === 'CUSTOM'
                ? `${pkg.min_age}-${pkg.max_age} yrs`
                : AGE_GROUP_BADGES[pkg.target_age_group] || 'All Ages';

            return (
              <div
                key={pkg.id}
                className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 flex flex-col justify-between overflow-hidden shadow-sm"
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-lg font-bold text-gray-900 dark:text-white leading-snug">
                          {pkg.package_name}
                        </h4>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {ageLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {keywords.length > 0 ? (
                          keywords.map((kw, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-gray-100 dark:bg-gray-700/70 text-gray-700 dark:text-gray-300"
                            >
                              #{kw}
                            </span>
                          ))
                        ) : (
                          <span className="text-sm text-gray-400 italic">No triggers</span>
                        )}
                      </div>
                    </div>

                    {pkg.is_review_due ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 flex-shrink-0">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        Review Due ({daysSince}d)
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex-shrink-0">
                        Verified {daysSince}d ago
                      </span>
                    )}
                  </div>

                  {pkg.is_review_due && canManage && (
                    <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3 flex items-center justify-between gap-2 text-sm text-amber-900 dark:text-amber-200">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                        30+ days old — verify brand availability.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleVerifyPackage(pkg.id, pkg.package_name)}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs flex-shrink-0"
                      >
                        Verify Now
                      </button>
                    </div>
                  )}

                  {/* Medicines */}
                  <div className="bg-gray-50 dark:bg-gray-900/40 rounded-xl p-3.5 border border-gray-100 dark:border-gray-700/70 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Medicines ({pkg.medicines?.length || 0})
                    </p>
                    {(pkg.medicines || []).map((med, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 text-sm py-1.5 border-b border-gray-200/50 dark:border-gray-800 last:border-0"
                      >
                        <span className="font-semibold text-gray-800 dark:text-gray-200">
                          {idx + 1}. {med.name}{' '}
                          {med.dosage && <span className="text-gray-500 font-normal">({med.dosage})</span>}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap text-xs">
                          <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 font-medium">
                            {(med.timing || ['morning']).join(' - ')}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-gray-200/80 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                            {med.duration || '5 Days'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {pkg.tests?.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {pkg.tests.map((test, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                        >
                          <TestTubes className="w-3.5 h-3.5" />
                          {test.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {(pkg.doctor_advice || pkg.follow_up_days) && (
                    <div className="text-sm text-gray-700 dark:text-gray-300 bg-blue-50/50 dark:bg-blue-900/10 rounded-xl p-3 border border-blue-100 dark:border-blue-900/30 space-y-1">
                      {pkg.doctor_advice && <p className="line-clamp-2 leading-relaxed">{pkg.doctor_advice}</p>}
                      {pkg.follow_up_days && (
                        <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold">
                          Follow-up in {pkg.follow_up_days} days
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Footer */}
                <div className="px-5 py-3.5 bg-gray-50/80 dark:bg-gray-900/40 border-t border-gray-100 dark:border-gray-700/70 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-400">Package #{pkg.id}</span>
                  {canManage ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleVerifyPackage(pkg.id, pkg.package_name)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Renew 30d
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditPackage(pkg)}
                        aria-label={`Edit ${pkg.package_name}`}
                        className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(pkg)}
                        aria-label={`Delete ${pkg.package_name}`}
                        className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg"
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

      {(modal === 'addPackage' || modal === 'editPackage') && (
        <PackageFormModal
          mode={modal}
          pkgForm={pkgForm}
          setPkgForm={setPkgForm}
          onSubmit={handleSavePackage}
          onCancel={() => {
            setModal(null);
            setEditTarget(null);
          }}
          isSubmitting={isSubmitting}
          language={language}
          medicines={medicines}
          tests={tests}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Treatment Package"
        message={`Delete "${deleteTarget?.package_name || ''}"? This cannot be undone.`}
        confirmLabel="Delete Package"
        variant="danger"
        loading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
      />
    </div>
  );
};

export default PackagesTab;

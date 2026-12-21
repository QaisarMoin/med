import React, { useMemo, useRef, useState } from 'react';
import {
  TestTubes, Plus, Trash2, Search, AlertCircle, RotateCcw, Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { clinicSettingsAPI } from '../../../services/api';
import ConfirmDialog from '../ConfirmDialog';
import { useAuth } from '../../../context/AuthContext';
import { buildDraftKey, readFormDraft } from '../../../utils/formDraft.util';
import { useFormDraftSync } from '../../../hooks/useFormDraft';

const DEFAULT_TEST_CATEGORIES = ['Blood', 'Imaging', 'Laboratory', 'Cardiac', 'Other'];
const NEW_CATEGORY_VALUE = '__new__';

const EMPTY_TEST = { name: '', category: 'Blood', customCategory: '' };

const categoryBadgeCls = (cat = '') => {
  const key = cat.toLowerCase();
  if (key === 'blood') return 'bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
  if (key === 'imaging') return 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800';
  if (key === 'laboratory') return 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
  if (key === 'cardiac') return 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
  return 'bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600';
};

const DiagnosticTestsTab = ({
  tests = [],
  isLoading,
  canManage,
  language = 'en',
  onRefresh,
  searchQuery,
  setSearchQuery,
}) => {
  const { user } = useAuth();
  const nameInputRef = useRef(null);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const testDraftKey = useMemo(() => buildDraftKey('clinic_test_add', { user }), [user]);
  const [testForm, setTestForm] = useState(
    () => readFormDraft(buildDraftKey('clinic_test_add', { user })) || EMPTY_TEST
  );
  const { clearDraft } = useFormDraftSync({
    draftKey: testDraftKey,
    value: testForm,
    enabled: Boolean(user?.id) && Boolean(canManage),
  });

  const availableCategories = useMemo(() => {
    const list = [...DEFAULT_TEST_CATEGORIES];
    const seen = new Set(list.map((c) => c.toLowerCase()));
    tests.forEach((t) => {
      const cat = String(t.category || '').trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        list.push(cat);
      }
    });
    return list;
  }, [tests]);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tests.filter((t) => {
      if (categoryFilter !== 'All' && t.category?.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return t.name?.toLowerCase().includes(q) || t.category?.toLowerCase().includes(q);
    });
  }, [tests, searchQuery, categoryFilter]);

  const handleAddTest = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    const resolvedCategory = (
      testForm.category === NEW_CATEGORY_VALUE ? testForm.customCategory : testForm.category
    )?.trim();

    if (!testForm.name?.trim()) {
      const msg = 'Test name is required';
      setFormError(msg);
      toast.error(msg);
      nameInputRef.current?.focus();
      return;
    }
    if (!resolvedCategory) {
      const msg = 'Please specify a test category';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const normalizedName = testForm.name.trim().toLowerCase();
    const dup = tests.find((t) => t.name?.trim().toLowerCase() === normalizedName);
    if (dup) {
      const msg = `"${dup.name}" (${dup.category || 'Diagnostic'}) is already in the catalog.`;
      setFormError(msg);
      toast.error(msg);
      nameInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await clinicSettingsAPI.addTest({ name: testForm.name.trim(), category: resolvedCategory });
      toast.success('Diagnostic test added to catalog');
      clearDraft();
      setFormError('');
      setTestForm(EMPTY_TEST);
      await onRefresh?.();
      setTimeout(() => nameInputRef.current?.focus(), 0);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to add diagnostic test';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setIsDeleting(true);
    try {
      await clinicSettingsAPI.deleteTest(deleteTarget.id);
      toast.success(`"${deleteTarget.name}" removed from catalog`);
      setDeleteTarget(null);
      await onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete diagnostic test');
    } finally {
      setIsDeleting(false);
    }
  };

  const hasFilters = searchQuery.trim() !== '' || categoryFilter !== 'All';

  return (
    <div className="space-y-3">
      {/* Search + Category Filter Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'जांच का नाम या श्रेणी खोजें...'
                : 'Search diagnostic tests...'
            }
            aria-label="Search diagnostic tests"
            className="w-full pl-9 pr-3.5 py-1.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['All', ...availableCategories].map((cat) => {
            const count =
              cat === 'All'
                ? tests.length
                : tests.filter((t) => t.category?.toLowerCase() === cat.toLowerCase()).length;
            const active = categoryFilter.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                    : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                {cat} <span className="opacity-75">({count})</span>
              </button>
            );
          })}
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('All');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700/60 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Inline Add Diagnostic Test Form */}
      {canManage && (
        <form
          onSubmit={handleAddTest}
          className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-3 shadow-2xs space-y-2"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              ref={nameInputRef}
              type="text"
              value={testForm.name}
              onChange={(e) => {
                if (formError) setFormError('');
                setTestForm((prev) => ({ ...prev, name: e.target.value }));
              }}
              placeholder={
                language === 'hi'
                  ? 'नई जांच का नाम लिखें (जैसे CBC, Lipid Profile)...'
                  : 'Test name (e.g. Complete Blood Count, HbA1c)...'
              }
              aria-label="New diagnostic test name"
              className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />

            <select
              value={testForm.category}
              onChange={(e) => {
                if (formError) setFormError('');
                setTestForm((prev) => ({ ...prev, category: e.target.value }));
              }}
              aria-label="Diagnostic test category"
              className="sm:w-44 px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 cursor-pointer"
            >
              {availableCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value={NEW_CATEGORY_VALUE}>+ New Category...</option>
            </select>

            {testForm.category === NEW_CATEGORY_VALUE && (
              <input
                type="text"
                value={testForm.customCategory || ''}
                onChange={(e) => {
                  if (formError) setFormError('');
                  setTestForm((prev) => ({ ...prev, customCategory: e.target.value }));
                }}
                placeholder="Custom category..."
                aria-label="Custom category name"
                className="sm:w-44 px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors disabled:opacity-50 shrink-0"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Adding...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{language === 'hi' ? 'जांच जोड़ें' : 'Add Test'}</span>
                </>
              )}
            </button>
          </div>
          {formError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 px-1 font-medium">{formError}</p>
          )}
        </form>
      )}

      {/* Table / Empty / Loading */}
      {isLoading ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-10 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
          <p className="text-sm text-gray-500 dark:text-gray-400">Loading diagnostic tests...</p>
        </div>
      ) : filteredTests.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-10 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-purple-50 dark:bg-purple-900/20 text-purple-500 flex items-center justify-center mx-auto">
            {hasFilters ? <AlertCircle className="w-5 h-5" /> : <TestTubes className="w-5 h-5" />}
          </div>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">
            {hasFilters ? 'No diagnostic tests matched your filter' : 'No diagnostic tests configured yet'}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {hasFilters
              ? 'Try resetting filters or searching with a different keyword.'
              : 'Use the inline form above to add lab, blood, cardiac, or imaging tests.'}
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-3 px-5">Test Name</th>
                <th className="py-3 px-4">Category</th>
                {canManage && <th className="py-3 px-5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70">
              {filteredTests.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50/80 dark:hover:bg-gray-700/30 transition-colors">
                  <td className="py-3 px-5">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center flex-shrink-0">
                        <TestTubes className="w-4 h-4" />
                      </div>
                      <span className="text-[15px] font-semibold text-gray-900 dark:text-white">{t.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${categoryBadgeCls(t.category)}`}>
                      {t.category || 'Other'}
                    </span>
                  </td>
                  {canManage && (
                    <td className="py-2.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        title="Delete diagnostic test"
                        aria-label={`Delete ${t.name}`}
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Diagnostic Test"
        message={`Remove "${deleteTarget?.name || ''}" from the diagnostic tests catalog?`}
        confirmLabel="Delete Test"
        variant="danger"
        loading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
      />
    </div>
  );
};

export default DiagnosticTestsTab;

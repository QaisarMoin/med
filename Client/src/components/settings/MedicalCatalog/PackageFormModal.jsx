import React from 'react';
import { Package, Pill, TestTubes, Plus, Trash2, Check, Loader2, X } from 'lucide-react';
import toast from 'react-hot-toast';

const TEST_CATEGORIES = ['Blood', 'Imaging', 'Laboratory', 'Cardiac', 'Other'];

const PackageFormModal = ({
  mode,
  pkgForm,
  setPkgForm,
  onSubmit,
  onCancel,
  isSubmitting,
  language = 'en',
  medicines = [],
  tests = [],
}) => {
  const updateMedRow = (index, field, value) => {
    const updated = [...(pkgForm.medicines || [])];
    updated[index] = { ...updated[index], [field]: value };
    setPkgForm({ ...pkgForm, medicines: updated });
  };

  const toggleMedTiming = (index, slot) => {
    const current = Array.isArray(pkgForm.medicines?.[index]?.timing)
      ? pkgForm.medicines[index].timing
      : [];
    const next = current.includes(slot)
      ? current.filter((s) => s !== slot)
      : [...current, slot];
    updateMedRow(index, 'timing', next.length > 0 ? next : [slot]);
  };

  const addMedRow = () => {
    setPkgForm({
      ...pkgForm,
      medicines: [
        ...(pkgForm.medicines || []),
        {
          name: '',
          dosage: '1 Tablet',
          timing: ['morning', 'night'],
          food_relation: 'After Food',
          medium_instructions: 'With water',
          duration: '5 Days',
        },
      ],
    });
  };

  const removeMedRow = (index) => {
    if ((pkgForm.medicines || []).length <= 1) {
      toast.error('At least one medicine is required');
      return;
    }
    setPkgForm({
      ...pkgForm,
      medicines: pkgForm.medicines.filter((_, i) => i !== index),
    });
  };

  const updateTestRow = (index, field, value) => {
    const updated = [...(pkgForm.tests || [])];
    updated[index] = { ...updated[index], [field]: value };
    setPkgForm({ ...pkgForm, tests: updated });
  };

  const addTestRow = () => {
    setPkgForm({
      ...pkgForm,
      tests: [...(pkgForm.tests || []), { name: '', category: 'Blood' }],
    });
  };

  const removeTestRow = (index) => {
    setPkgForm({
      ...pkgForm,
      tests: (pkgForm.tests || []).filter((_, i) => i !== index),
    });
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 md:p-6"
      onClick={onCancel}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <datalist id="pkg-clinic-medicines-datalist">
          {medicines.map((m) => (
            <option key={m.id} value={m.name} />
          ))}
        </datalist>
        <datalist id="pkg-clinic-tests-datalist">
          {tests.map((t) => (
            <option key={t.id} value={t.name} />
          ))}
        </datalist>

        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                {mode === 'addPackage'
                  ? language === 'hi'
                    ? 'नया कोर्स पैकेज बनाएं'
                    : 'Create Medicine Package'
                  : language === 'hi'
                    ? 'कोर्स पैकेज संपादित करें'
                    : 'Edit Medicine Package'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                {language === 'hi'
                  ? 'रोग निदान कीवर्ड्स, दवाइयां, खुराक, समय, माध्यम, और जांच परिभाषित करें'
                  : 'Define diagnosis triggers, medicines, dosages, timing, medium, duration, and tests'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Package Name *
              </label>
              <input
                type="text"
                required
                value={pkgForm.package_name}
                onChange={(e) => setPkgForm({ ...pkgForm, package_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                placeholder="e.g. Typhoid 7-Day Care Protocol"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Target Age Group
              </label>
              <select
                value={pkgForm.target_age_group}
                onChange={(e) => setPkgForm({ ...pkgForm, target_age_group: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
              >
                <option value="ALL">All Ages (0 - 120 yrs)</option>
                <option value="PEDIATRIC">Pediatric (0 - 12 yrs)</option>
                <option value="ADULT">Adult (12 - 60 yrs)</option>
                <option value="SENIOR">Senior (60+ yrs)</option>
                <option value="CUSTOM">Custom Range...</option>
              </select>
            </div>
          </div>

          {pkgForm.target_age_group === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-4 p-3.5 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200 dark:border-emerald-800">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Min Age (Years)
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={pkgForm.min_age}
                  onChange={(e) =>
                    setPkgForm({ ...pkgForm, min_age: parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-gray-800 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Max Age (Years)
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={pkgForm.max_age}
                  onChange={(e) =>
                    setPkgForm({ ...pkgForm, max_age: parseInt(e.target.value, 10) || 120 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-gray-800 text-sm"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Disease Trigger Keywords (Comma-Separated) *
            </label>
            <input
              type="text"
              required
              value={pkgForm.disease_keywords}
              onChange={(e) => setPkgForm({ ...pkgForm, disease_keywords: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              placeholder="e.g. Typhoid, Enteric Fever, Motijhara"
            />
            <p className="text-xs text-gray-500 dark:text-gray-400">
              When the doctor writes any of these diagnosis terms (e.g. Fever, Bukhar, Typhoid), MedBrainix suggests this treatment course automatically.
            </p>
          </div>

          {/* Medicines Builder */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pill className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Medicines In Course ({pkgForm.medicines?.length || 0})
                </h4>
              </div>
              <button
                type="button"
                onClick={addMedRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-xl transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Medicine
              </button>
            </div>

            <div className="space-y-3">
              {(pkgForm.medicines || []).map((med, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      Medicine #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeMedRow(idx)}
                      title="Remove medicine"
                      className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-6 space-y-1">
                      <label className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        Medicine Name *
                      </label>
                      <input
                        type="text"
                        list="pkg-clinic-medicines-datalist"
                        required
                        value={med.name}
                        onChange={(e) => updateMedRow(idx, 'name', e.target.value)}
                        placeholder="e.g. Paracetamol 650mg"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                      <label className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        Dosage
                      </label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) => updateMedRow(idx, 'dosage', e.target.value)}
                        placeholder="e.g. 1 Tablet / 5ml"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                      <label className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        Duration
                      </label>
                      <input
                        type="text"
                        value={med.duration}
                        onChange={(e) => updateMedRow(idx, 'duration', e.target.value)}
                        placeholder="e.g. 5 Days"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-5 space-y-1">
                      <label className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        Timing Frequency
                      </label>
                      <div className="flex gap-1.5 flex-wrap">
                        {[
                          { key: 'morning', label: 'Morning' },
                          { key: 'afternoon', label: 'Noon' },
                          { key: 'evening', label: 'Eve' },
                          { key: 'night', label: 'Night' },
                        ].map((t) => {
                          const isSelected = (med.timing || []).includes(t.key);
                          return (
                            <button
                              key={t.key}
                              type="button"
                              onClick={() => toggleMedTiming(idx, t.key)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                                isSelected
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="md:col-span-3 space-y-1">
                      <label className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        Food Relation
                      </label>
                      <select
                        value={med.food_relation || 'After Food'}
                        onChange={(e) => updateMedRow(idx, 'food_relation', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs cursor-pointer"
                      >
                        <option value="After Food">After Food</option>
                        <option value="Before Food">Before Food</option>
                        <option value="With Food">With Food</option>
                        <option value="No Relation">No Relation</option>
                      </select>
                    </div>

                    <div className="md:col-span-4 space-y-1">
                      <label className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        Vehicle / Medium
                      </label>
                      <input
                        type="text"
                        value={med.medium_instructions || ''}
                        onChange={(e) => updateMedRow(idx, 'medium_instructions', e.target.value)}
                        placeholder="e.g. With warm water"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tests Builder */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TestTubes className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Recommended Tests ({pkgForm.tests?.length || 0})
                </h4>
              </div>
              <button
                type="button"
                onClick={addTestRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-xl transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Test
              </button>
            </div>

            <div className="space-y-2">
              {(pkgForm.tests || []).map((test, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700"
                >
                  <input
                    type="text"
                    list="pkg-clinic-tests-datalist"
                    value={test.name}
                    onChange={(e) => updateTestRow(idx, 'name', e.target.value)}
                    placeholder="e.g. Complete Blood Count (CBC), Widal"
                    className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm"
                  />
                  <select
                    value={test.category || 'Blood'}
                    onChange={(e) => updateTestRow(idx, 'category', e.target.value)}
                    className="w-36 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs cursor-pointer"
                  >
                    {TEST_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeTestRow(idx)}
                    aria-label="Remove test"
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Advice & Follow-up */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1">
            <div className="md:col-span-9 space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Doctor Advice / Lifestyle Instructions
              </label>
              <textarea
                rows={2}
                value={pkgForm.doctor_advice}
                onChange={(e) => setPkgForm({ ...pkgForm, doctor_advice: e.target.value })}
                placeholder="e.g. Drink boiled water, soft diet, complete antibiotic course"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Follow-Up (Days)
              </label>
              <input
                type="number"
                min="1"
                max="365"
                value={pkgForm.follow_up_days}
                onChange={(e) =>
                  setPkgForm({ ...pkgForm, follow_up_days: parseInt(e.target.value, 10) || 7 })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-gray-200 dark:border-gray-700">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{mode === 'addPackage' ? 'Create Package' : 'Save Changes'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PackageFormModal;

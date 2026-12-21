import React, { useMemo } from 'react';
import {
  Pill, Plus, Calendar, Activity, X, Sparkles, RotateCcw, AlertTriangle
} from 'lucide-react';
import {
  FOOD_OPTIONS,
  MEDICINE_TYPES,
  MEDICINE_CATEGORIES,
  findDuplicateCatalogMedicine,
} from '../../utils/medicineCatalog.util';

const Field = ({ label, icon: Icon, children }) => (
  <div className="space-y-1.5">
    <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide">{label}</label>
    {Icon ? (
      <div className="relative">
        {React.createElement(Icon, { className: 'absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none' })}
        {children}
      </div>
    ) : children}
  </div>
);

const baseFieldCls =
  'w-full py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all text-sm font-medium text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:border-blue-400 focus:ring-2 focus:ring-blue-100';

const iconInputCls = `${baseFieldCls} pl-11 pr-4 placeholder:text-gray-400`;
const plainInputCls = `${baseFieldCls} px-4 placeholder:text-gray-400`;
const selectCls = `${baseFieldCls} px-4 cursor-pointer`;

export default function MedicineFormModal({
  isOpen = true,
  title = 'Add Medicine',
  subtitle = "Add a medicine to your clinic's catalog.",
  gradientCls = 'bg-gradient-to-br from-blue-500 to-blue-700',
  icon: HeaderIcon = Pill,
  form,
  setForm,
  onSubmit,
  onClear,
  onCancel,
  isSubmitting = false,
  submitLabel = 'Add Medicine',
  existingMedicines = [],
  excludeMedicineId = null,
  language = 'en',
}) {
  const duplicateMatch = useMemo(
    () => findDuplicateCatalogMedicine(form, existingMedicines, excludeMedicineId),
    [form, existingMedicines, excludeMedicineId]
  );

  if (!isOpen) return null;

  const isHi = language === 'hi' || language === 'hindi';

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`p-6 sm:p-7 text-white flex items-start justify-between flex-shrink-0 ${gradientCls}`}>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="bg-white/25 p-2 rounded-xl">
                {React.createElement(HeaderIcon, { className: 'w-5 h-5' })}
              </div>
              <h2 className="text-xl font-extrabold">{title}</h2>
            </div>
            <p className="text-white/70 text-sm pl-1">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="bg-white/20 hover:bg-white/30 p-2 rounded-xl transition-colors mt-1"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>

        <div className="p-6 sm:p-7 overflow-y-auto">
          <form onSubmit={onSubmit} className="space-y-5">
            {duplicateMatch && (
              <div
                role="alert"
                data-testid="catalog-duplicate-warning"
                className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-medium"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {isHi
                      ? 'समान नाम, ताकत और प्रकार की दवा पहले से मौजूद है।'
                      : 'A medicine with the same name, strength, and type already exists in the catalog.'}
                  </p>
                  <p className="opacity-85 mt-0.5">
                    {duplicateMatch.name}
                    {duplicateMatch.strength ? ` · ${duplicateMatch.strength}` : ''}
                    {duplicateMatch.medicine_type ? ` (${duplicateMatch.medicine_type})` : ''}
                  </p>
                </div>
              </div>
            )}

            {/* Group 1: Basic Info */}
            <div className="space-y-3 p-4 rounded-2xl bg-gray-50/70 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-700/70">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {isHi ? 'मूल जानकारी (आवश्यक)' : 'Required Basics'}
                </p>
                <span className="text-[10px] text-gray-400">Fields marked * are required</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="Brand Name (Medicine) *" icon={Pill}>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className={iconInputCls}
                    placeholder="e.g. Dolo 650, Crocin 500"
                    required
                    autoFocus
                  />
                </Field>
                <Field label="Salt / Generic Name *" icon={Sparkles}>
                  <input
                    type="text"
                    value={form.generic_name || ''}
                    onChange={(e) => setForm({ ...form, generic_name: e.target.value })}
                    className={iconInputCls}
                    placeholder="e.g. Paracetamol"
                    required
                  />
                </Field>
                <Field label="Medicine Type *">
                  <select
                    value={form.medicine_type || 'Tablet'}
                    aria-label="Medicine Type"
                    onChange={(e) => setForm({ ...form, medicine_type: e.target.value })}
                    className={selectCls}
                    required
                  >
                    {MEDICINE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                </Field>
                <Field label="Strength">
                  <input
                    type="text"
                    value={form.strength || ''}
                    onChange={(e) => setForm({ ...form, strength: e.target.value })}
                    className={plainInputCls}
                    placeholder="e.g. 500mg, 5ml"
                  />
                </Field>
              </div>
            </div>

            {/* Group 2: Dosage Info */}
            <div className="space-y-3 p-4 rounded-2xl bg-gray-50/70 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-700/70">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {isHi ? 'खुराक जानकारी (वैकल्पिक)' : 'Optional Dosage Defaults'}
                </p>
                <span className="text-[10px] text-gray-400">Auto-fills when prescribing</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
                <div className="space-y-1.5">
                  <Field label="Dosage" icon={Activity}>
                    <input
                      type="text"
                      value={form.default_dosage}
                      onChange={(e) => setForm({ ...form, default_dosage: e.target.value })}
                      className={iconInputCls}
                      placeholder="e.g. 1-0-1"
                    />
                  </Field>
                  <div className="flex flex-wrap gap-1">
                    {['1-0-1', '1-0-0', '0-0-1', '1-1-1', 'SOS'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setForm({ ...form, default_dosage: d })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                          form.default_dosage === d
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Field label="Duration (Days)" icon={Calendar}>
                    <input
                      type="text"
                      value={form.default_duration}
                      onChange={(e) => setForm({ ...form, default_duration: e.target.value.replace(/\D/g, '') })}
                      className={iconInputCls}
                      placeholder="e.g. 5"
                    />
                  </Field>
                  <div className="flex flex-wrap gap-1">
                    {['3', '5', '7', '15', '30'].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setForm({ ...form, default_duration: days })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                          String(form.default_duration) === days
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                        }`}
                      >
                        {days}d
                      </button>
                    ))}
                  </div>
                </div>
                <Field label="Food Relation">
                  <select
                    value={form.default_food_relation}
                    aria-label="Food Relation"
                    onChange={(e) => setForm({ ...form, default_food_relation: e.target.value })}
                    className={selectCls}
                  >
                    {FOOD_OPTIONS.map((o) => <option key={o}>{o}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Default Instructions (Optional)">
                <input
                  type="text"
                  value={form.default_instructions || ''}
                  onChange={(e) => setForm({ ...form, default_instructions: e.target.value })}
                  className={plainInputCls}
                  placeholder="e.g. Monitor BP & sugar, Stop if skin rash occurs"
                />
              </Field>
            </div>

            {/* Group 3: Classification & Manufacturer */}
            <div className="space-y-3 p-4 rounded-2xl bg-gray-50/70 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-700/70">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {isHi ? 'श्रेणी व निर्माता' : 'Classification & Manufacturer (Optional)'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="Category *">
                  <select
                    value={form.category || 'Prescription Required'}
                    aria-label="Medicine Category"
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className={selectCls}
                    required
                  >
                    {MEDICINE_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                </Field>
                <Field label="Manufacturer">
                  <input
                    type="text"
                    value={form.manufacturer || ''}
                    onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                    className={plainInputCls}
                    placeholder="e.g. Cipla, Sun Pharma"
                  />
                </Field>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              {typeof onClear === 'function' && (
                <button
                  type="button"
                  onClick={onClear}
                  disabled={isSubmitting}
                  className="px-4 py-3 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-bold text-sm hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Clear Form
                </button>
              )}
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 py-3 rounded-xl border-2 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-bold text-sm hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-blue-500 to-blue-700 text-white font-bold py-3 rounded-xl hover:shadow-lg transition-all active:scale-95 disabled:opacity-60 text-sm"
              >
                <Plus className="w-4 h-4" />{isSubmitting ? 'Saving…' : submitLabel}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

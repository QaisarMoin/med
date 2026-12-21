import React, { useMemo, useState } from 'react';
import {
  Pill, Plus, Pencil, Trash2, Search, AlertCircle, RotateCcw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { clinicSettingsAPI } from '../../../services/api';
import MedicineFormModal from '../../common/MedicineFormModal';
import ConfirmDialog from '../ConfirmDialog';
import {
  EMPTY_MEDICINE_FORM,
  MEDICINE_TYPES,
  MEDICINE_CATEGORIES,
  resolveMedicinePayload as buildMedicinePayload,
  findDuplicateCatalogMedicine,
} from '../../../utils/medicineCatalog.util';
import { useAuth } from '../../../context/AuthContext';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../../../utils/formDraft.util';
import { useFormDraftSync } from '../../../hooks/useFormDraft';

const getFoodBadgeColor = (val) => {
  const lower = val?.toLowerCase() || '';
  if (lower.includes('before')) return 'border-orange-200 dark:border-orange-800 text-orange-600 dark:text-orange-400 bg-orange-50/50 dark:bg-orange-950/30';
  if (lower.includes('after')) return 'border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30';
  if (lower.includes('with')) return 'border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30';
  return 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800';
};

const MedicinesTab = ({
  medicines = [],
  isLoading,
  canManage,
  language = 'en',
  onRefresh,
  searchQuery,
  setSearchQuery,
}) => {
  const { user } = useAuth();
  const [typeFilter, setTypeFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modal, setModal] = useState(null); // null | 'addMed' | 'editMed'
  const [editTarget, setEditTarget] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const medAddDraftKey = useMemo(() => buildDraftKey('clinic_med_add', { user }), [user]);
  const medEditDraftKey = useMemo(
    () => (editTarget?.id ? buildDraftKey('clinic_med_edit', { user, entityId: editTarget.id }) : null),
    [editTarget?.id, user]
  );

  const [medForm, setMedForm] = useState(
    () => readFormDraft(buildDraftKey('clinic_med_add', { user })) || EMPTY_MEDICINE_FORM
  );
  const { clearDraft: clearMedAddDraft } = useFormDraftSync({
    draftKey: medAddDraftKey,
    value: medForm,
    enabled: Boolean(user?.id) && modal === 'addMed',
  });
  const { clearDraft: clearMedEditDraft } = useFormDraftSync({
    draftKey: medEditDraftKey,
    value: medForm,
    enabled: Boolean(user?.id) && modal === 'editMed' && Boolean(medEditDraftKey),
  });

  const filteredMeds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return medicines.filter((m) => {
      if (typeFilter !== 'All' && (m.medicine_type || 'Tablet') !== typeFilter) return false;
      if (categoryFilter !== 'All' && (m.category || 'Prescription Required') !== categoryFilter) return false;
      if (!q) return true;
      return (
        m.name?.toLowerCase().includes(q) ||
        m.generic_name?.toLowerCase().includes(q) ||
        m.medicine_type?.toLowerCase().includes(q) ||
        m.category?.toLowerCase().includes(q) ||
        m.strength?.toLowerCase().includes(q) ||
        m.manufacturer?.toLowerCase().includes(q)
      );
    });
  }, [medicines, searchQuery, typeFilter, categoryFilter]);

  const openAddMed = () => {
    const saved = readFormDraft(medAddDraftKey);
    setEditTarget(null);
    setMedForm(saved ? { ...EMPTY_MEDICINE_FORM, ...saved } : EMPTY_MEDICINE_FORM);
    setModal('addMed');
  };

  const openEditMed = (med) => {
    const durationValue = med.default_duration ? String(med.default_duration).trim() : '';
    const baseForm = {
      name: med.name || '',
      generic_name: med.generic_name || '',
      medicine_type: MEDICINE_TYPES.includes(med.medicine_type) ? med.medicine_type : 'Tablet',
      category: MEDICINE_CATEGORIES.includes(med.category) ? med.category : 'Prescription Required',
      strength: med.strength || '',
      manufacturer: med.manufacturer || '',
      default_dosage: med.default_dosage || '',
      default_duration: durationValue.split(' ')[0].replace(/\D/g, ''),
      default_food_relation: med.default_food_relation || 'After Food',
      default_instructions: med.default_instructions || '',
    };
    const saved = med?.id ? readFormDraft(buildDraftKey('clinic_med_edit', { user, entityId: med.id })) : null;
    setEditTarget(med);
    setMedForm(saved ? { ...baseForm, ...saved } : baseForm);
    setModal('editMed');
  };

  const resolvePayload = () => buildMedicinePayload(medForm, (msg) => toast.error(msg));

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    const payload = resolvePayload();
    if (!payload) return;

    const dup = findDuplicateCatalogMedicine(payload, medicines);
    if (dup) {
      return toast.error(
        `"${dup.name}"${dup.strength ? ` ${dup.strength}` : ''} (${dup.medicine_type || 'Tablet'}) is already in the catalog.`
      );
    }

    setIsSubmitting(true);
    try {
      await clinicSettingsAPI.addMedicine(payload);
      toast.success('Medicine added to catalog');
      clearMedAddDraft();
      setMedForm(EMPTY_MEDICINE_FORM);
      setModal(null);
      await onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add medicine');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditMedicine = async (e) => {
    e.preventDefault();
    if (!editTarget?.id) return;
    const payload = resolvePayload();
    if (!payload) return;

    const dup = findDuplicateCatalogMedicine(payload, medicines, editTarget.id);
    if (dup) {
      return toast.error(
        `Another medicine named "${dup.name}"${dup.strength ? ` ${dup.strength}` : ''} (${dup.medicine_type || 'Tablet'}) already exists.`
      );
    }

    setIsSubmitting(true);
    try {
      await clinicSettingsAPI.updateMedicine(editTarget.id, payload);
      toast.success('Medicine updated');
      clearMedEditDraft();
      setModal(null);
      setEditTarget(null);
      await onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update medicine');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setIsDeleting(true);
    try {
      await clinicSettingsAPI.deleteMedicine(deleteTarget.id);
      toast.success(`"${deleteTarget.name}" removed from catalog`);
      setDeleteTarget(null);
      await onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete medicine');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleClearForm = () => {
    if (!confirmClearForm('this medicine form')) return;
    setMedForm(EMPTY_MEDICINE_FORM);
    if (modal === 'addMed') clearMedAddDraft();
    else clearMedEditDraft();
  };

  const hasActiveFilters = searchQuery.trim() !== '' || typeFilter !== 'All' || categoryFilter !== 'All';

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'दवाई, साल्ट, या स्ट्रेंथ खोजें...'
                  : 'Search brand name, salt, strength, or manufacturer...'
              }
              aria-label="Search medicines"
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by medicine type"
            className="px-3 py-2 text-sm font-medium rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="All">All Types</option>
            {MEDICINE_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by medicine category"
            className="px-3 py-2 text-sm font-medium rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="All">All Categories</option>
            {MEDICINE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('All');
                setCategoryFilter('All');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-gray-700/60 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-xl transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAddMed}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{language === 'hi' ? 'दवाई जोड़ें' : 'Add Medicine'}</span>
          </button>
        )}
      </div>

      {/* Table / Empty / Loading */}
      {isLoading ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
          <p className="text-sm text-gray-500 dark:text-gray-400">Loading medicines catalog...</p>
        </div>
      ) : filteredMeds.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 text-indigo-500 flex items-center justify-center mx-auto">
            {hasActiveFilters ? <AlertCircle className="w-6 h-6" /> : <Pill className="w-6 h-6" />}
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              {hasActiveFilters ? 'No matching medicines found' : 'No medicines in your catalog yet'}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {hasActiveFilters
                ? 'Try clearing your search query or adjusting the filters.'
                : 'Add standardized medicines with default dosages for faster prescribing.'}
            </p>
          </div>
          {canManage && !hasActiveFilters && (
            <button
              type="button"
              onClick={openAddMed}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add First Medicine
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="py-3.5 px-5">Brand Name</th>
                  <th className="py-3.5 px-4">Salt / Generic Name</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Dosage & Duration</th>
                  {canManage && <th className="py-3.5 px-5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70">
                {filteredMeds.map((med) => {
                  const isOtc = med.category === 'OTC';
                  return (
                    <tr
                      key={med.id}
                      className="hover:bg-gray-50/80 dark:hover:bg-gray-700/30 transition-colors"
                    >
                      <td className="py-4 px-5 align-top">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Pill className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold text-gray-900 dark:text-white leading-snug">
                              {med.name}
                            </p>
                            {(med.strength || med.manufacturer) && (
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                {[med.strength, med.manufacturer].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 align-top">
                        <p className="text-sm text-gray-700 dark:text-gray-300">
                          {med.generic_name || <span className="text-gray-400 italic">—</span>}
                        </p>
                      </td>

                      <td className="py-4 px-4 align-top">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
                          {med.medicine_type || 'Tablet'}
                        </span>
                      </td>

                      <td className="py-4 px-4 align-top">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            isOtc
                              ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {med.category || 'Prescription Required'}
                        </span>
                      </td>

                      <td className="py-4 px-4 align-top">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                            {[med.default_dosage, med.default_duration].filter(Boolean).join(' · ') || '—'}
                          </p>
                          {med.default_food_relation && (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getFoodBadgeColor(med.default_food_relation)}`}>
                              {med.default_food_relation}
                            </span>
                          )}
                          {med.default_instructions && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400 line-clamp-1" title={med.default_instructions}>
                              {med.default_instructions}
                            </p>
                          )}
                        </div>
                      </td>

                      {canManage && (
                        <td className="py-4 px-5 align-top text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditMed(med)}
                              title="Edit medicine"
                              aria-label={`Edit ${med.name}`}
                              className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(med)}
                              title="Delete medicine"
                              aria-label={`Delete ${med.name}`}
                              className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-gray-100 dark:divide-gray-700">
            {filteredMeds.map((med) => {
              const isOtc = med.category === 'OTC';
              return (
                <div key={med.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">{med.name}</p>
                      {med.generic_name && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">{med.generic_name}</p>
                      )}
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditMed(med)}
                          aria-label={`Edit ${med.name}`}
                          className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(med)}
                          aria-label={`Delete ${med.name}`}
                          className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300">
                      {med.medicine_type || 'Tablet'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        isOtc
                          ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {med.category || 'Prescription Required'}
                    </span>
                    {med.default_dosage && (
                      <span className="text-xs text-gray-600 dark:text-gray-300">
                        {med.default_dosage} · {med.default_duration || '5 Days'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reusable Add/Edit Medicine Modal */}
      {(modal === 'addMed' || modal === 'editMed') && (
        <MedicineFormModal
          isOpen
          title={modal === 'editMed' ? 'Edit Medicine' : 'Add Medicine'}
          subtitle={
            modal === 'editMed'
              ? 'Update medicine details in your clinic catalog.'
              : "Add a medicine to your clinic's catalog."
          }
          form={medForm}
          setForm={setMedForm}
          onSubmit={modal === 'editMed' ? handleEditMedicine : handleAddMedicine}
          onClear={handleClearForm}
          onCancel={() => {
            setModal(null);
            setEditTarget(null);
          }}
          isSubmitting={isSubmitting}
          submitLabel={modal === 'editMed' ? 'Save Changes' : 'Add to Catalog'}
          existingMedicines={medicines}
          excludeMedicineId={modal === 'editMed' ? editTarget?.id : null}
          language={language}
        />
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Medicine"
        message={`Remove "${deleteTarget?.name || ''}" from the clinic medicine catalog? Existing prescriptions will not be affected.`}
        confirmLabel="Delete Medicine"
        variant="danger"
        loading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
      />
    </div>
  );
};

export default MedicinesTab;

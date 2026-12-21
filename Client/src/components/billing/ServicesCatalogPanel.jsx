import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Lock,
  Loader2,
  X,
  Stethoscope,
  IndianRupee,
  RotateCcw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI, staffAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../../utils/formDraft.util';
import { useFormDraftSync } from '../../hooks/useFormDraft';
import {
  SERVICE_CATEGORIES,
  formatINR,
  round2,
  sortServicesByPriority,
  getErrorMessage,
} from '../../utils/billing.util';

const emptyServiceForm = {
  name: '',
  category: 'consultation',
  doctor_id: '',
  priority: 'none',
  default_price: '0',
  gst_percent: '0',
};

const CATEGORY_BADGE = {
  consultation: 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
  procedure: 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800',
  lab: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800',
  other: 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700',
};

const ServicesCatalogPanel = ({ isAdmin = true, canManage, searchQuery = '', onCountChange }) => {
  const allowManage = canManage !== undefined ? canManage : isAdmin;
  const { user } = useAuth();
  const [services, setServices] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [localSearch, setLocalSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const [modalMode, setModalMode] = useState(null); // null | 'add' | 'edit'
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(emptyServiceForm);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const serviceDraftKey = modalMode
    ? buildDraftKey('billing_service_form', { user, entityId: modalMode === 'edit' && editTarget?.id ? editTarget.id : 'add' })
    : null;

  const { clearDraft: clearServiceDraft } = useFormDraftSync({
    draftKey: serviceDraftKey,
    value: form,
    enabled: Boolean(user?.id && modalMode),
    shouldPersist: (f) => Boolean((f?.name || '').trim() || Number(f?.default_price || 0) > 0 || Number(f?.gst_percent || 0) > 0 || f?.doctor_id || f?.priority !== 'none'),
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [svcRes, docRes] = await Promise.all([
        billingAPI.listServices(),
        staffAPI.getDoctors().catch(() => ({ data: { doctors: [] } })),
      ]);
      const svcList = Array.isArray(svcRes?.data) ? svcRes.data : [];
      setServices(svcList);
      onCountChange?.(svcList.filter((s) => Number(s.is_active) === 1).length);

      const docs = docRes?.data?.doctors || docRes?.data || [];
      setDoctors(Array.isArray(docs) ? docs : []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load clinic services'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const effectiveSearch = (searchQuery || localSearch).trim().toLowerCase();

  const filteredServices = useMemo(() => {
    const filtered = services.filter((svc) => {
      const activeMatch = showInactive ? true : Number(svc.is_active) === 1;
      if (!activeMatch) return false;
      if (!effectiveSearch) return true;
      return (
        String(svc.name || '').toLowerCase().includes(effectiveSearch) ||
        String(svc.category || '').toLowerCase().includes(effectiveSearch) ||
        String(svc.doctor_name || 'common').toLowerCase().includes(effectiveSearch)
      );
    });
    return sortServicesByPriority(filtered);
  }, [services, showInactive, effectiveSearch]);

  const openAddModal = () => {
    setEditTarget(null);
    const saved = readFormDraft(buildDraftKey('billing_service_form', { user, entityId: 'add' }));
    setForm(saved ? { ...emptyServiceForm, ...saved } : emptyServiceForm);
    setModalMode('add');
  };

  const openEditModal = (svc) => {
    setEditTarget(svc);
    const saved = readFormDraft(buildDraftKey('billing_service_form', { user, entityId: svc.id }));
    const base = {
      name: svc.name || '',
      category: svc.category || 'consultation',
      doctor_id: svc.doctor_id ? String(svc.doctor_id) : '',
      priority: svc.priority || 'none',
      default_price: String(Number(svc.default_price || 0)),
      gst_percent: String(Number(svc.gst_percent || 0)),
    };
    setForm(saved ? { ...base, ...saved } : base);
    setModalMode('edit');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!allowManage || isSubmitting) return;

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      toast.error('Service name is required');
      return;
    }

    const defaultPrice = round2(form.default_price);
    const gstPercent = round2(form.gst_percent);
    if (defaultPrice < 0) {
      toast.error('Default price cannot be negative');
      return;
    }
    if (gstPercent < 0 || gstPercent > 100) {
      toast.error('GST % must be between 0 and 100');
      return;
    }

    const payload = {
      name: trimmedName,
      category: form.category?.trim() || null,
      doctor_id: form.doctor_id ? Number(form.doctor_id) : null,
      priority: form.priority || 'none',
      default_price: defaultPrice,
      gst_percent: gstPercent,
    };

    setIsSubmitting(true);
    try {
      if (modalMode === 'add') {
        await billingAPI.createService(payload);
        toast.success('Service created successfully');
      } else if (modalMode === 'edit' && editTarget) {
        await billingAPI.updateService(editTarget.id, payload);
        toast.success('Service updated successfully');
      }
      clearServiceDraft(true);
      setModalMode(null);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save service'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSoftDelete = async (svc) => {
    if (!allowManage) return;
    if (!window.confirm(`Deactivate service "${svc.name}"?`)) return;
    try {
      await billingAPI.deleteService(svc.id);
      toast.success(`"${svc.name}" deactivated`);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete service'));
    }
  };

  const handleReactivate = async (svc) => {
    if (!allowManage) return;
    try {
      await billingAPI.updateService(svc.id, { is_active: 1 });
      toast.success(`"${svc.name}" reactivated`);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to reactivate service'));
    }
  };

  return (
    <div className="space-y-4">
      {/* Add / Edit Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalMode(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-gray-800 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-white/20">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold">
                    {modalMode === 'add' ? 'Add Service & Price' : 'Edit Service & Price'}
                  </h2>
                  <p className="text-xs text-white/80">
                    Configure clinic consultation, procedure, or lab pricing
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-2 rounded-xl bg-white/20 hover:bg-white/30 transition-colors"
                aria-label="Close service modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                  Service Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={255}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. 1st consultation for Dr. Alok, ENDOSCOPY"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 capitalize"
                  >
                    {SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                    Doctor (Optional)
                  </label>
                  <select
                    value={form.doctor_id}
                    onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Common (All Doctors)</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                  Priority
                </label>
                <select
                  aria-label="Priority"
                  value={form.priority || 'none'}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="none">None</option>
                  <option value="1-High">1-High</option>
                  <option value="2-Medium">2-Medium</option>
                  <option value="3-Low">3-Low</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                    Default Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.default_price}
                    onChange={(e) => setForm({ ...form, default_price: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-mono font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                    GST %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={form.gst_percent}
                    onChange={(e) => setForm({ ...form, gst_percent: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-mono font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearForm('Are you sure you want to clear this service form?')) return;
                    clearServiceDraft(true);
                    setForm(emptyServiceForm);
                    toast.success('Service form cleared');
                  }}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-sm font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Clear Form
                </button>
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 rounded-xl border-2 border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-sm font-bold hover:shadow-lg transition-all disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {isSubmitting ? 'Saving...' : modalMode === 'add' ? 'Add Service' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Services Table Card */}
      <div className="bg-white dark:bg-gray-800/40 rounded-[24px] shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-[12px] flex items-center justify-center bg-indigo-50 dark:bg-indigo-900/20 text-indigo-500">
              <IndianRupee className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-gray-900 dark:text-white leading-tight">
                Services &amp; Prices
              </h2>
              <p className="text-[12.5px] font-medium text-gray-400 mt-0.5">
                {services.filter((s) => Number(s.is_active) === 1).length} active service(s) &middot; Used in consultation billing
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-500 dark:text-gray-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              Show inactive
            </label>

            {allowManage ? (
              <button
                type="button"
                onClick={openAddModal}
                className="flex items-center gap-2 px-4 py-2 bg-[#6366f1] hover:bg-[#4f46e5] text-white rounded-xl font-bold text-xs shadow-sm transition-all"
              >
                <Plus className="w-4 h-4" />
                Add Service
              </button>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-gray-400 text-xs font-semibold border border-gray-100 dark:border-gray-700">
                <Lock className="w-3.5 h-3.5" />
                Admin only
              </div>
            )}
          </div>
        </div>

        {/* Inline search fallback if standalone */}
        {!searchQuery && (
          <div className="px-6 py-3 border-b border-gray-100 dark:border-gray-700 bg-gray-50/40 dark:bg-gray-900/20">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Filter services by name, category, doctor..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-56">
            <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-500" />
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="p-12 text-center text-gray-400 space-y-2">
            <IndianRupee className="w-10 h-10 mx-auto opacity-30" />
            <p className="text-sm font-medium">
              {effectiveSearch
                ? `No services matched "${effectiveSearch}".`
                : 'No services configured yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto bg-white dark:bg-gray-800">
            <table className="w-full min-w-[800px] text-left">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 text-[10.5px] font-bold text-gray-400 uppercase tracking-wider">
                  <th className="px-6 py-3.5">Service Name</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Priority</th>
                  <th className="px-4 py-3.5">Doctor</th>
                  <th className="px-4 py-3.5 text-right">Default Price</th>
                  <th className="px-4 py-3.5 text-right">GST %</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-sm">
                {filteredServices.map((svc) => {
                  const active = Number(svc.is_active) === 1;
                  const catKey = String(svc.category || 'other').toLowerCase();
                  return (
                    <tr
                      key={svc.id}
                      className={`hover:bg-gray-50 dark:hover:bg-gray-900/40 transition-colors ${
                        !active ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="px-6 py-4 font-bold text-gray-900 dark:text-white">
                        {svc.name}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border capitalize ${
                            CATEGORY_BADGE[catKey] || CATEGORY_BADGE.other
                          }`}
                        >
                          {svc.category || 'other'}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300">
                          {(svc.priority || 'none') === 'none' ? 'None' : svc.priority}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs font-medium text-gray-600 dark:text-gray-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Stethoscope className="w-3.5 h-3.5 text-gray-400" />
                          {svc.doctor_name || 'Common'}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right font-mono font-bold text-gray-900 dark:text-white">
                        {formatINR(svc.default_price)}
                      </td>
                      <td className="px-4 py-4 text-right font-mono text-xs text-gray-600 dark:text-gray-300">
                        {Number(svc.gst_percent || 0).toFixed(2)}%
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            active
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                              : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                          }`}
                        >
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {allowManage ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(svc)}
                              title="Edit service"
                              className="p-1.5 rounded-lg text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {active ? (
                              <button
                                type="button"
                                onClick={() => handleSoftDelete(svc)}
                                title="Deactivate service"
                                className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span className="text-[11px] font-semibold">Deactivate</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleReactivate(svc)}
                                title="Reactivate service"
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ServicesCatalogPanel;


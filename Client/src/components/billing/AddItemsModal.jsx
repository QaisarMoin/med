import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Loader2, FilePlus2, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI, staffAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../../utils/formDraft.util';
import { useFormDraftSync } from '../../hooks/useFormDraft';
import ServiceSearchSelect from './ServiceSearchSelect';
import {
  computeAddItemsBillPreview,
  formatINR,
  round2,
  isCustomServicePrice,
  sortServicesByPriority,
  getErrorMessage,
} from '../../utils/billing.util';

const emptyItem = (doctorId = '') => ({
  service_id: '',
  doctor_id: doctorId || '',
  service_name: '',
  qty: 1,
  price: '0',
  catalog_default_price: null,
  discount: '0',
  gst_percent: 0,
  isManual: false,
});

const AddItemsModal = ({ bill, doctors = [], onClose, onSuccess }) => {
  const { user } = useAuth();
  const defaultDoctorId = bill?.doctor_id ? String(bill.doctor_id) : '';
  const addItemsDraftKey = bill?.id ? buildDraftKey('add_bill_items', { user, entityId: bill.id }) : null;
  const [items, setItems] = useState(() => {
    const saved = readFormDraft(addItemsDraftKey);
    return Array.isArray(saved) && saved.length > 0 ? saved : [emptyItem(defaultDoctorId)];
  });
  const [services, setServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [loadedDoctors, setLoadedDoctors] = useState(doctors);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { clearDraft: clearAddItemsDraft } = useFormDraftSync({
    draftKey: addItemsDraftKey,
    value: items,
    enabled: Boolean(user?.id && bill?.id),
    shouldPersist: (list) => Array.isArray(list) && list.some(it => (it?.service_name || '').trim() || Number(it?.price || 0) > 0),
  });

  useEffect(() => {
    const saved = readFormDraft(addItemsDraftKey);
    if (Array.isArray(saved) && saved.length > 0) {
      setItems(saved);
    } else {
      setItems([emptyItem(bill?.doctor_id ? String(bill.doctor_id) : '')]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill?.id, bill?.doctor_id]);

  useEffect(() => {
    if (Array.isArray(doctors) && doctors.length > 0) {
      setLoadedDoctors(doctors);
      return;
    }
    let active = true;
    staffAPI
      .getDoctors()
      .then((res) => {
        if (!active) return;
        const docs = res?.data?.doctors || res?.data || [];
        setLoadedDoctors(Array.isArray(docs) ? docs : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [doctors]);

  useEffect(() => {
    let active = true;
    const loadServices = async () => {
      setLoadingServices(true);
      try {
        const res = await billingAPI.listServices({ active: 1 });
        if (active && res?.success) {
          setServices(Array.isArray(res.data) ? res.data : []);
        }
      } catch (err) {
        if (active) toast.error(getErrorMessage(err, 'Failed to load services catalog'));
      } finally {
        if (active) setLoadingServices(false);
      }
    };
    loadServices();
    return () => {
      active = false;
    };
  }, []);

  const servicesById = useMemo(() => {
    const map = {};
    for (const s of services) {
      map[String(s.id)] = s;
    }
    return map;
  }, [services]);

  const sortedServices = useMemo(() => {
    const docNum = bill?.doctor_id ? Number(bill.doctor_id) : null;
    if (!docNum) return sortServicesByPriority(services);
    return sortServicesByPriority(services, (a, b) => {
      const aDoc = Number(a.doctor_id) === docNum ? 0 : 1;
      const bDoc = Number(b.doctor_id) === docNum ? 0 : 1;
      if (aDoc !== bDoc) return aDoc - bDoc;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [services, bill?.doctor_id]);

  const preview = useMemo(
    () => computeAddItemsBillPreview(bill, items, servicesById),
    [bill, items, servicesById]
  );

  if (!bill) return null;

  const handleServicePick = (rowIndex, serviceVal) => {
    setItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIndex) return row;
        if (serviceVal === '__manual__') {
          return {
            ...row,
            service_id: '',
            isManual: true,
            catalog_default_price: null,
            gst_percent: 0,
          };
        }
        if (!serviceVal) {
          return {
            ...row,
            service_id: '',
            isManual: false,
            service_name: '',
            price: '0',
            catalog_default_price: null,
            gst_percent: 0,
          };
        }
        const svc = servicesById[String(serviceVal)];
        if (!svc) return row;
        return {
          ...row,
          service_id: String(svc.id),
          doctor_id: svc.doctor_id ? String(svc.doctor_id) : (defaultDoctorId || ''),
          service_name: svc.name,
          price: String(Number(svc.default_price || 0)),
          catalog_default_price: Number(svc.default_price || 0),
          gst_percent: Number(svc.gst_percent || 0),
          isManual: false,
        };
      })
    );
  };

  const handleItemChange = (rowIndex, field, value) => {
    setItems((prev) =>
      prev.map((row, idx) => (idx === rowIndex ? { ...row, [field]: value } : row))
    );
  };

  const handleAddRow = () => {
    setItems((prev) => [...prev, emptyItem(defaultDoctorId)]);
  };

  const handleRemoveRow = (rowIndex) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== rowIndex)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (items.length === 0) {
      toast.error('At least one service item is required');
      return;
    }

    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const name = String(it.service_name || '').trim();
      const qty = parseInt(it.qty, 10);
      const price = round2(it.price);
      const discount = round2(it.discount || 0);

      if (!name) {
        toast.error(`Item #${i + 1}: Service name is required`);
        return;
      }
      if (!Number.isInteger(qty) || qty < 1) {
        toast.error(`Item #${i + 1}: Qty must be at least 1`);
        return;
      }
      if (price < 0) {
        toast.error(`Item #${i + 1}: Price cannot be negative`);
        return;
      }
      const gross = round2(qty * price);
      if (discount < 0 || discount > gross) {
        toast.error(`Item #${i + 1}: Discount cannot exceed gross amount (${formatINR(gross)})`);
        return;
      }
    }

    const payloadItems = items.map((it) => ({
      service_id: it.service_id ? Number(it.service_id) : null,
      doctor_id: it.doctor_id ? Number(it.doctor_id) : (defaultDoctorId ? Number(defaultDoctorId) : null),
      service_name: String(it.service_name).trim(),
      qty: parseInt(it.qty, 10),
      price: round2(it.price),
      discount: round2(it.discount || 0),
    }));

    setIsSubmitting(true);
    try {
      const res = await billingAPI.addItems(bill.id, payloadItems);
      clearAddItemsDraft(true);
      toast.success(res?.message || 'Items added to bill successfully');
      onSuccess?.(res?.data || null);
      onClose?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to add items to bill'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const patientDisplayName = bill.patient_name || bill.patient?.name || 'Patient';

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden my-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/15">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Add Items to Bill #{bill.bill_number}
              </h2>
              <p className="text-xs text-indigo-100">
                {patientDisplayName} &middot; Current Final: {formatINR(bill.final_amount)} &middot;
                Status: {bill.status}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add items modal"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {/* Items Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                New Items to Add{' '}
                {loadingServices && <span className="font-normal text-gray-400">(Loading catalog...)</span>}
              </h3>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
            </div>

            <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-visible">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 dark:bg-gray-900/60 border-b border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="px-3 py-2.5 min-w-[220px]">Service *</th>
                    <th className="px-3 py-2.5 w-44">Doctor</th>
                    <th className="px-3 py-2.5 w-20">Qty</th>
                    <th className="px-3 py-2.5 w-28">Price (₹)</th>
                    <th className="px-3 py-2.5 w-24">Discount (₹)</th>
                    <th className="px-3 py-2.5 w-28 text-right">Net</th>
                    <th className="px-2 py-2.5 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {items.map((row, idx) => {
                    const rowPreview = preview.added.items[idx] || {
                      net_price: 0,
                      gst_percent: 0,
                      discount_exceeds_gross: false,
                    };
                    const hasCustomPrice = isCustomServicePrice(row, servicesById);
                    return (
                      <tr key={idx} className="bg-white dark:bg-gray-800">
                        <td className="px-3 py-2">
                          <ServiceSearchSelect
                            services={sortedServices}
                            value={row.service_name}
                            selectedServiceId={row.service_id}
                            isManual={row.isManual}
                            onPickService={(val) => handleServicePick(idx, val)}
                            onChangeName={(val) => {
                              setItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, service_name: val, service_id: '', isManual: true }
                                    : r
                                )
                              );
                            }}
                            formatPrice={formatINR}
                            ariaLabel={`Service catalog row ${idx + 1}`}
                          />
                        </td>

                        <td className="px-3 py-2">
                          <select
                            aria-label={`Doctor row ${idx + 1}`}
                            value={row.doctor_id}
                            onChange={(e) => handleItemChange(idx, 'doctor_id', e.target.value)}
                            className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="">Common / Unassigned</option>
                            {loadedDoctors.map((doc) => (
                              <option key={doc.id} value={String(doc.id)}>
                                {doc.name}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            aria-label={`Qty row ${idx + 1}`}
                            value={row.qty}
                            onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                            required
                            className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </td>

                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Price row ${idx + 1}`}
                            value={row.price}
                            onChange={(e) => handleItemChange(idx, 'price', e.target.value)}
                            required
                            className={`w-full px-2.5 py-2 rounded-lg border bg-gray-50 dark:bg-gray-900 text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 ${
                              hasCustomPrice
                                ? 'border-amber-400 dark:border-amber-500 focus:ring-amber-400'
                                : 'border-gray-200 dark:border-gray-700 focus:ring-indigo-500'
                            }`}
                          />
                          {hasCustomPrice && (
                            <span className="mt-1 inline-flex px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/30 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              Custom price
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Discount row ${idx + 1}`}
                            value={row.discount}
                            onChange={(e) => handleItemChange(idx, 'discount', e.target.value)}
                            className={`w-full px-2.5 py-2 rounded-lg border bg-gray-50 dark:bg-gray-900 text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 ${
                              rowPreview.discount_exceeds_gross
                                ? 'border-rose-500 focus:ring-rose-500'
                                : 'border-gray-200 dark:border-gray-700 focus:ring-indigo-500'
                            }`}
                          />
                        </td>

                        <td className="px-3 py-2 text-right font-mono font-bold text-gray-900 dark:text-white">
                          <div>{formatINR(rowPreview.net_price)}</div>
                          {rowPreview.gst_percent > 0 && (
                            <div className="text-[10px] font-normal text-gray-400">
                              +{rowPreview.gst_percent}% GST
                            </div>
                          )}
                        </td>

                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            disabled={items.length <= 1}
                            title="Remove row"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Preview Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-4 space-y-2 text-xs">
              <p className="font-extrabold uppercase tracking-wider text-gray-600 dark:text-gray-300 pb-1.5 border-b border-gray-200 dark:border-gray-700">
                New Items Summary
              </p>
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>Added Gross</span>
                <span className="font-mono font-semibold">{formatINR(preview.added.billed_amount)}</span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>Added Discount</span>
                <span className="font-mono font-semibold">{formatINR(preview.added.discount_amount)}</span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>Added GST</span>
                <span className="font-mono font-semibold">{formatINR(preview.added.gst_amount)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-gray-200 dark:border-gray-700 font-bold text-gray-900 dark:text-white">
                <span>Added Net Total</span>
                <span className="font-mono">{formatINR(preview.added.final_amount)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-indigo-200/70 dark:border-indigo-800/50">
                <span className="font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Updated Bill Preview
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    preview.new_status === 'PAID'
                      ? 'bg-emerald-100 text-emerald-700'
                      : preview.new_status === 'PARTIAL'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-orange-100 text-orange-700'
                  }`}
                >
                  {preview.new_status}
                </span>
              </div>
              <div className="flex justify-between text-gray-700 dark:text-gray-200 font-semibold">
                <span>New Final Amount</span>
                <span className="font-mono font-bold">{formatINR(preview.new_final_amount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-300 font-semibold">
                <span>Already Received</span>
                <span className="font-mono">{formatINR(preview.received_amount)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-indigo-200/70 dark:border-indigo-800/50 text-sm font-extrabold text-amber-700 dark:text-amber-300">
                <span>New Balance Due</span>
                <span className="font-mono">{formatINR(preview.new_balance_amount)}</span>
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">
                Final authoritative totals and REVISED status are computed on the server.
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              onClick={() => {
                if (!confirmClearForm('Are you sure you want to clear these bill items? All unsaved rows will be reset.')) {
                  return;
                }
                clearAddItemsDraft(true);
                setItems([emptyItem(defaultDoctorId)]);
                toast.success('Items cleared');
              }}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-sm font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Clear Form</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-md shadow-indigo-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />}
              {isSubmitting ? 'Adding Items...' : 'Add Items to Bill'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddItemsModal;


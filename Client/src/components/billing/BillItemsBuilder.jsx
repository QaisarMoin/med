import React, { useState, useEffect, useMemo, useImperativeHandle, forwardRef } from 'react';
import { Plus, Trash2, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI } from '../../services/api';
import ServiceSearchSelect from './ServiceSearchSelect';
import {
  PAYMENT_MODES,
  computeBillTotalsPreview,
  formatINR,
  round2,
  isCustomServicePrice,
  sortServicesByPriority,
  getErrorMessage,
} from '../../utils/billing.util';

export const emptyItem = (doctorId = '') => ({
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

export const emptyPayment = (amount = '') => ({
  mode: 'CASH',
  amount: amount !== '' ? String(amount) : '',
  reference_no: '',
});

const BillItemsBuilder = forwardRef(function BillItemsBuilder(
  {
    doctors = [],
    doctorId: controlledDoctorId = undefined,
    initialItems = null,
    initialPayments = null,
    onItemsChange = null,
    onPaymentsChange = null,
    onPreviewChange = null,
  },
  ref
) {
  const [internalDoctorId] = useState('');
  const doctorId = controlledDoctorId !== undefined ? controlledDoctorId : internalDoctorId;

  const [services, setServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(true);

  const [items, setItems] = useState(() =>
    Array.isArray(initialItems) && initialItems.length > 0
      ? initialItems
      : [emptyItem(doctorId)]
  );
  const [payments, setPayments] = useState(() =>
    Array.isArray(initialPayments) && initialPayments.length > 0
      ? initialPayments
      : [emptyPayment('')]
  );

  useEffect(() => {
    onItemsChange?.(items);
  }, [items, onItemsChange]);

  useEffect(() => {
    onPaymentsChange?.(payments);
  }, [payments, onPaymentsChange]);

  // Load active clinic services catalog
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

  const availableServices = useMemo(() => {
    if (!doctorId) return sortServicesByPriority(services);
    const docNum = Number(doctorId);
    const matching = services.filter(
      (s) => s.doctor_id === null || s.doctor_id === undefined || Number(s.doctor_id) === docNum
    );
    return sortServicesByPriority(matching, (a, b) => {
      const aDoc = Number(a.doctor_id) === docNum ? 0 : 1;
      const bDoc = Number(b.doctor_id) === docNum ? 0 : 1;
      if (aDoc !== bDoc) return aDoc - bDoc;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [services, doctorId]);

  const preview = useMemo(
    () => computeBillTotalsPreview(items, payments, servicesById),
    [items, payments, servicesById]
  );

  useEffect(() => {
    onPreviewChange?.(preview);
  }, [preview, onPreviewChange]);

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
          doctor_id: svc.doctor_id ? String(svc.doctor_id) : (doctorId || ''),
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

  const handleAddItemRow = () => {
    setItems((prev) => [...prev, emptyItem(doctorId)]);
  };

  const handleRemoveItemRow = (rowIndex) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== rowIndex)));
  };

  const handlePaymentChange = (rowIndex, field, value) => {
    setPayments((prev) =>
      prev.map((row, idx) => (idx === rowIndex ? { ...row, [field]: value } : row))
    );
  };

  const handleAddPaymentRow = () => {
    setPayments((prev) => [...prev, emptyPayment('')]);
  };

  const handleRemovePaymentRow = (rowIndex) => {
    setPayments((prev) => prev.filter((_, idx) => idx !== rowIndex));
  };

  const handleFullPaymentQuickFill = () => {
    const target = round2(preview.final_amount);
    if (target <= 0) {
      toast.error('Add bill items with amount > 0 first');
      return;
    }
    setPayments((prev) => {
      const preferredMode = prev[0]?.mode || 'CASH';
      const preferredRef = prev[0]?.reference_no || '';
      return [{ mode: preferredMode, amount: String(target), reference_no: preferredRef }];
    });
  };

  const validate = () => {
    if (items.length === 0) {
      return 'At least one service item is required';
    }

    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const name = String(it.service_name || '').trim();
      const qty = parseInt(it.qty, 10);
      const price = round2(it.price);
      const discount = round2(it.discount);

      if (!name) {
        return `Item #${i + 1}: Service name is required`;
      }
      if (!Number.isInteger(qty) || qty < 1) {
        return `Item #${i + 1}: Qty must be at least 1`;
      }
      if (price < 0) {
        return `Item #${i + 1}: Price cannot be negative`;
      }
      const gross = round2(qty * price);
      if (discount < 0 || discount > gross) {
        return `Item #${i + 1}: Discount cannot exceed gross amount (${formatINR(gross)})`;
      }
    }

    const cleanedPayments = [];
    for (let i = 0; i < payments.length; i += 1) {
      const pm = payments[i];
      const rawAmt = String(pm.amount ?? '').trim();
      if (rawAmt === '' && payments.length === 1) continue;
      const amt = round2(rawAmt);
      if (!Number.isFinite(amt) || amt <= 0) {
        return `Payment #${i + 1}: Enter amount > 0 or remove the empty row`;
      }
      cleanedPayments.push({
        mode: pm.mode,
        amount: amt,
        reference_no: pm.reference_no?.trim() || null,
      });
    }

    const totalPay = cleanedPayments.reduce((s, p) => round2(s + p.amount), 0);
    if (totalPay > preview.final_amount) {
      return `Received amount (${formatINR(totalPay)}) cannot exceed Final Amount (${formatINR(preview.final_amount)})`;
    }

    return null;
  };

  const getPayload = () => {
    const cleanedPayments = [];
    for (let i = 0; i < payments.length; i += 1) {
      const pm = payments[i];
      const rawAmt = String(pm.amount ?? '').trim();
      if (rawAmt === '' && payments.length === 1) continue;
      const amt = round2(rawAmt);
      if (Number.isFinite(amt) && amt > 0) {
        cleanedPayments.push({
          mode: pm.mode,
          amount: amt,
          reference_no: pm.reference_no?.trim() || null,
        });
      }
    }

    return {
      doctor_id: doctorId ? Number(doctorId) : null,
      items: items.map((it) => ({
        service_id: it.service_id ? Number(it.service_id) : null,
        doctor_id: it.doctor_id ? Number(it.doctor_id) : (doctorId ? Number(doctorId) : null),
        service_name: String(it.service_name || '').trim(),
        qty: parseInt(it.qty, 10),
        price: round2(it.price),
        discount: round2(it.discount || 0),
      })),
      payments: cleanedPayments,
    };
  };

  useImperativeHandle(ref, () => ({
    validate,
    getPayload,
    setItems,
    setPayments,
    reset: (nextDocId = '') => {
      setItems([emptyItem(nextDocId)]);
      setPayments([emptyPayment('')]);
    },
  }));

  void doctors;

  return (
    <div className="space-y-4">
      {/* Items Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 dark:text-gray-300">
            Bill Items {loadingServices && <span className="font-normal text-gray-400">(Loading catalog...)</span>}
          </h3>
          <button
            type="button"
            onClick={handleAddItemRow}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Item
          </button>
        </div>

        <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-visible">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 dark:bg-gray-900/60 border-b border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              <tr>
                <th className="px-3 py-2.5 min-w-[240px]">Service *</th>
                <th className="px-3 py-2.5 w-20">Qty</th>
                <th className="px-3 py-2.5 w-28">Price (₹)</th>
                <th className="px-3 py-2.5 w-28">Discount (₹)</th>
                <th className="px-3 py-2.5 w-28 text-right">Net</th>
                <th className="px-2 py-2.5 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {items.map((row, idx) => {
                const rowPreview = preview.items[idx] || { net_price: 0, gst_percent: 0, discount_exceeds_gross: false };
                const hasCustomPrice = isCustomServicePrice(row, servicesById);
                return (
                  <tr key={idx} className="bg-white dark:bg-gray-800">
                    <td className="px-3 py-2">
                      <ServiceSearchSelect
                        services={availableServices}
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
                      <input
                        type="number"
                        min="1"
                        step="1"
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
                        onClick={() => handleRemoveItemRow(idx)}
                        disabled={items.length <= 1}
                        title="Remove item"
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

      {/* Payments + Live Preview Totals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Payments Section */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 dark:text-gray-300">
              Payments (Optional for Pending Bill)
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleFullPaymentQuickFill}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Full Payment
              </button>
              <button
                type="button"
                onClick={handleAddPaymentRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Mode
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {payments.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 text-center">
                No payment rows added &mdash; bill will be saved as <strong>PENDING</strong>.
              </div>
            ) : (
              payments.map((pm, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/40"
                >
                  <div className="col-span-4 sm:col-span-3">
                    <select
                      value={pm.mode}
                      onChange={(e) => handlePaymentChange(idx, 'mode', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-900 dark:text-white"
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-4 sm:col-span-4">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={pm.amount}
                      onChange={(e) => handlePaymentChange(idx, 'amount', e.target.value)}
                      placeholder="Amount (₹)"
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-mono text-gray-900 dark:text-white"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-4">
                    <input
                      type="text"
                      maxLength={100}
                      value={pm.reference_no}
                      onChange={(e) => handlePaymentChange(idx, 'reference_no', e.target.value)}
                      placeholder="Ref no (optional)"
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemovePaymentRow(idx)}
                      title="Remove payment"
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live Totals Preview */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-gray-700">
              <span className="font-extrabold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                Totals Preview
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  preview.status === 'PAID'
                    ? 'bg-emerald-100 text-emerald-700'
                    : preview.status === 'PARTIAL'
                      ? 'bg-amber-100 text-amber-700'
                      : preview.status === 'OVERPAID'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-orange-100 text-orange-700'
                }`}
              >
                {preview.status}
              </span>
            </div>

            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Billed Amount</span>
              <span className="font-mono font-semibold">{formatINR(preview.billed_amount)}</span>
            </div>
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>GST</span>
              <span className="font-mono font-semibold">{formatINR(preview.gst_amount)}</span>
            </div>
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Discount</span>
              <span className="font-mono font-semibold">{formatINR(preview.discount_amount)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-gray-200 dark:border-gray-700 text-sm font-extrabold text-gray-900 dark:text-white">
              <span>Final Amount</span>
              <span className="font-mono">{formatINR(preview.final_amount)}</span>
            </div>
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
              <span>Received</span>
              <span className="font-mono">{formatINR(preview.received_amount)}</span>
            </div>
            <div className="flex justify-between font-bold text-gray-800 dark:text-gray-200">
              <span>Balance</span>
              <span className="font-mono">{formatINR(preview.balance_amount)}</span>
            </div>
            <p className="text-[10px] text-gray-400 pt-1">
              Server calculates authoritative totals upon submission.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});

export default BillItemsBuilder;

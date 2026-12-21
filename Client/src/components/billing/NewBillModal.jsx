import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Search,
  UserCheck,
  Loader2,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI, patientAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../../utils/formDraft.util';
import { useFormDraftSync } from '../../hooks/useFormDraft';
import { maskPhone, getErrorMessage } from '../../utils/billing.util';
import BillItemsBuilder, { emptyItem, emptyPayment } from './BillItemsBuilder';

const NewBillModal = ({
  onClose,
  onCreated,
  initialPatient = null,
  doctors = [],
  billType = 'SERVICE',
}) => {
  const { user } = useAuth();
  const isOpdMode = billType === 'OPD';
  const billDraftKey = buildDraftKey('new_bill_modal', {
    user,
    entityId: initialPatient?.id ? `pat_${initialPatient.id}_${billType}` : billType,
  });
  const [initialBillDraft] = useState(() => readFormDraft(billDraftKey));

  const [selectedPatient, setSelectedPatient] = useState(() => initialPatient || initialBillDraft?.selectedPatient || null);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState([]);
  const [searchingPatients, setSearchingPatients] = useState(false);

  const [doctorId, setDoctorId] = useState(() =>
    initialBillDraft?.doctorId !== undefined
      ? initialBillDraft.doctorId
      : (initialPatient?.doctor_id ? String(initialPatient.doctor_id) : '')
  );
  const [referredBy, setReferredBy] = useState(() => initialBillDraft?.referredBy || '');

  const billBuilderRef = useRef(null);
  const [items, setItems] = useState(() =>
    Array.isArray(initialBillDraft?.items) && initialBillDraft.items.length > 0
      ? initialBillDraft.items
      : [emptyItem(initialPatient?.doctor_id ? String(initialPatient.doctor_id) : '')]
  );
  const [payments, setPayments] = useState(() =>
    Array.isArray(initialBillDraft?.payments) && initialBillDraft.payments.length > 0
      ? initialBillDraft.payments
      : [emptyPayment('')]
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOverpaid, setIsOverpaid] = useState(false);

  const { clearDraft: clearNewBillDraft } = useFormDraftSync({
    draftKey: billDraftKey,
    value: { selectedPatient, doctorId, referredBy, items, payments },
    enabled: Boolean(user?.id),
    shouldPersist: (val) => Boolean(
      (!initialPatient && val?.selectedPatient) ||
      val?.referredBy ||
      (Array.isArray(val?.items) && val.items.some(it => (it?.service_name || '').trim() || Number(it?.price || 0) > 0)) ||
      (Array.isArray(val?.payments) && val.payments.some(p => String(p?.amount || '').trim() !== '' || (p?.reference_no || '').trim()))
    ),
  });

  // Sync initial patient if modal opened with pre-selected patient
  useEffect(() => {
    if (initialPatient) {
      setSelectedPatient(initialPatient);
      if (initialPatient.doctor_id && !initialBillDraft?.doctorId) {
        setDoctorId(String(initialPatient.doctor_id));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPatient]);

  // Prefill first item with OPD consultation fee when opened in OPD mode
  useEffect(() => {
    if (!isOpdMode || !selectedPatient) return;
    let active = true;
    const targetDocId = selectedPatient?.doctor_id || doctorId || '';
    billingAPI
      .getOpdFee(targetDocId || undefined)
      .then((res) => {
        if (!active || !res?.success || !res?.data) return;
        const feeData = res.data;
        const svcIdStr = feeData.service_id ? String(feeData.service_id) : '';
        const prefillPrice = String(Number(feeData.price ?? 0));
        const prefillGst = Number(feeData.gst_percent || 0);
        billBuilderRef.current?.setItems((prev) => {
          const hasCustomItems = Array.isArray(prev) && prev.some(it => (it.service_name || '').trim() && !String(it.service_name).toLowerCase().includes('opd'));
          if (hasCustomItems) return prev;
          const rest = Array.isArray(prev) ? prev.slice(1) : [];
          return [
            {
              service_id: svcIdStr,
              doctor_id: targetDocId ? String(targetDocId) : '',
              service_name: feeData.name || 'OPD Consultation',
              qty: 1,
              price: prefillPrice,
              catalog_default_price: svcIdStr ? Number(feeData.price ?? 0) : null,
              discount: '0',
              gst_percent: prefillGst,
              isManual: !svcIdStr,
            },
            ...rest,
          ];
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpdMode, selectedPatient?.id, selectedPatient?.doctor_id, doctorId]);

  // Debounced patient search (name / phone / patient code)
  useEffect(() => {
    if (selectedPatient) return;
    const q = patientQuery.trim();
    if (!q) {
      setPatientResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingPatients(true);
      try {
        const res = await patientAPI.getAllPatients({
          page: 1,
          limit: 15,
          search: q,
          source: 'Billing Page',
        });
        if (!cancelled) {
          const list = res?.data?.patients || [];
          setPatientResults(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!cancelled) toast.error(getErrorMessage(err, 'Patient search failed'));
      } finally {
        if (!cancelled) setSearchingPatients(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [patientQuery, selectedPatient]);

  const handleSelectPatient = (pat) => {
    setSelectedPatient(pat);
    setPatientQuery('');
    setPatientResults([]);
    if (!doctorId && pat?.doctor_id) {
      setDoctorId(String(pat.doctor_id));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!selectedPatient?.id) {
      toast.error('Please search and select a patient');
      return;
    }

    const validationError = billBuilderRef.current?.validate();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const builderPayload = billBuilderRef.current?.getPayload() || { doctor_id: null, items: [], payments: [] };
    const payload = {
      patient_id: Number(selectedPatient.id),
      doctor_id: builderPayload.doctor_id,
      referred_by: referredBy.trim() || null,
      bill_type: isOpdMode ? 'OPD' : 'SERVICE',
      items: builderPayload.items,
      payments: builderPayload.payments,
    };

    setIsSubmitting(true);
    try {
      const res = await billingAPI.createBill(payload);
      clearNewBillDraft(true);
      toast.success(res?.message || 'Bill created successfully');
      onCreated?.(res?.data || null);
      onClose?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to create bill'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden my-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/15">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <span>{isOpdMode ? 'New OPD Bill' : 'New Patient Bill'}</span>
                {isOpdMode && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-white/20 text-white">
                    OPD
                  </span>
                )}
              </h2>
              <p className="text-xs text-indigo-100">
                Select patient, services, and payments to generate a Bill cum Receipt
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
            aria-label="Close new bill modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
          {/* Patient + Doctor + Referred By */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Patient Search / Selected Card */}
            <div className="lg:col-span-6 space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Patient *
              </label>

              {selectedPatient ? (
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-indigo-600 text-white flex-shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-gray-900 dark:text-white truncate">
                        {selectedPatient.name}
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-300">
                        {selectedPatient.age ?? '—'} yrs &middot;{' '}
                        <span className="capitalize">{selectedPatient.gender || '—'}</span> &middot;{' '}
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                          {selectedPatient.patient_code || `ID ${selectedPatient.id}`}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPatient(null)}
                    className="px-2.5 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-white dark:hover:bg-gray-800 rounded-lg border border-indigo-200 dark:border-indigo-700 transition-colors flex-shrink-0"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    placeholder="Search patient by name, phone, or patient code..."
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {searchingPatients && (
                    <Loader2 className="w-4 h-4 text-indigo-500 animate-spin absolute right-3.5 top-3.5" />
                  )}

                  {patientQuery.trim() && !searchingPatients && (
                    <div className="absolute z-20 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl divide-y divide-gray-100 dark:divide-gray-800">
                      {patientResults.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                          No matching patients found.
                        </div>
                      ) : (
                        patientResults.map((pat) => (
                          <button
                            key={pat.id}
                            type="button"
                            onClick={() => handleSelectPatient(pat)}
                            className="w-full text-left px-4 py-2.5 hover:bg-indigo-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                                {pat.name}
                              </p>
                              <p className="text-xs text-gray-500 dark:text-gray-400">
                                {pat.age ?? '—'} yrs &middot; {pat.gender || '—'} &middot;{' '}
                                {maskPhone(pat.phone)}
                              </p>
                            </div>
                            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 flex-shrink-0">
                              {pat.patient_code || `#${pat.id}`}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Doctor Dropdown */}
            <div className="lg:col-span-3 space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Consulting Doctor
              </label>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Common / Unassigned</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={String(doc.id)}>
                    {doc.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Referred By */}
            <div className="lg:col-span-3 space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Referred By (Optional)
              </label>
              <input
                type="text"
                maxLength={255}
                value={referredBy}
                onChange={(e) => setReferredBy(e.target.value)}
                placeholder="e.g. Dr. Verma / Self"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <BillItemsBuilder
            ref={billBuilderRef}
            doctors={doctors}
            doctorId={doctorId}
            initialItems={initialBillDraft?.items}
            initialPayments={initialBillDraft?.payments}
            onItemsChange={setItems}
            onPaymentsChange={setPayments}
            onPreviewChange={(p) => setIsOverpaid(Boolean(p?.overpaid))}
          />

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              onClick={() => {
                if (!confirmClearForm('Are you sure you want to clear this bill form? All unsaved items and payment entries will be lost.')) {
                  return;
                }
                clearNewBillDraft(true);
                if (!initialPatient) setSelectedPatient(null);
                setPatientQuery('');
                const nextDoc = initialPatient?.doctor_id ? String(initialPatient.doctor_id) : '';
                setDoctorId(nextDoc);
                setReferredBy('');
                billBuilderRef.current?.reset(nextDoc);
                toast.success('Bill form cleared');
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
              disabled={isSubmitting || isOverpaid}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-md shadow-indigo-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
              {isSubmitting ? 'Creating Bill...' : 'Generate Bill & Receipt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default NewBillModal;


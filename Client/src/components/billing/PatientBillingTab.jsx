import React, { useState, useEffect, useCallback } from 'react';
import {
  Receipt,
  Plus,
  Eye,
  CreditCard,
  IndianRupee,
  CheckCircle2,
  Clock,
  Loader2,
  FilePlus2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI, staffAPI } from '../../services/api';
import {
  canCreateOrPayBill,
  canCancelBill,
  canEditOrRemoveBillItem,
  formatINR,
  formatBillDate,
  getErrorMessage,
} from '../../utils/billing.util';
import NewBillModal from './NewBillModal';
import BillReceipt from './BillReceipt';
import AddPaymentModal from './AddPaymentModal';
import CancelBillModal from './CancelBillModal';
import AddItemsModal from './AddItemsModal';
import BillItemRevisionModal from './BillItemRevisionModal';

const STATUS_STYLES = {
  PAID: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  PARTIAL: 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  PENDING: 'bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800',
  CANCELLED: 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

const EMPTY_SUMMARY = {
  bills_count: 0,
  total_billed: 0,
  total_received: 0,
  total_pending: 0,
  last_bill_date: null,
};

const PatientBillingTab = ({ patient, user, onOpdBillCreated = null }) => {
  const allowCreatePay = canCreateOrPayBill(user);
  const allowCancel = canCancelBill(user);
  const allowEditItems = canEditOrRemoveBillItem(user);

  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loadingSummary, setLoadingSummary] = useState(true);

  const [bills, setBills] = useState([]);
  const [loadingBills, setLoadingBills] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    totalRecords: 0,
  });

  const [doctors, setDoctors] = useState([]);
  const [newBillOpen, setNewBillOpen] = useState(false);
  const [newBillType, setNewBillType] = useState('SERVICE');
  const [createdOpdBillInfo, setCreatedOpdBillInfo] = useState(null);
  const [opdCleared, setOpdCleared] = useState(false);
  const [receiptBill, setReceiptBill] = useState(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [addItemsTarget, setAddItemsTarget] = useState(null);
  const [itemRevisionTarget, setItemRevisionTarget] = useState(null);

  const patientCode = patient?.patient_code ? String(patient.patient_code).trim() : '';
  const patientId = patient?.id || null;
  const effectiveOpdBillId = opdCleared ? null : (createdOpdBillInfo?.id || patient?.opd_bill_id || null);
  const effectiveOpdBillNumber = opdCleared ? null : (createdOpdBillInfo?.bill_number || patient?.opd_bill_number || null);
  const canCreateManualOpdBill = Boolean(
    allowCreatePay &&
    !effectiveOpdBillId &&
    ['in', 'in progress', 'completed'].includes(patient?.status)
  );

  useEffect(() => {
    setCreatedOpdBillInfo(null);
    setOpdCleared(false);
  }, [patientId]);

  const fetchBillingData = useCallback(
    async (pageNum = 1) => {
      if (!patientId && !patientCode) return;

      setLoadingSummary(true);
      setLoadingBills(true);

      const summaryPromise = billingAPI
        .getPatientSummary(
          patientCode || 'unassigned',
          patientCode ? {} : { patient_id: patientId }
        )
        .then((res) => {
          if (res?.success && res?.data) {
            setSummary({ ...EMPTY_SUMMARY, ...res.data });
          } else {
            setSummary(EMPTY_SUMMARY);
          }
        })
        .catch((err) => {
          toast.error(getErrorMessage(err, 'Failed to load billing summary'));
        })
        .finally(() => {
          setLoadingSummary(false);
        });

      const listParams = {
        page: pageNum,
        limit: 10,
      };
      if (patientCode) {
        listParams.patient_code = patientCode;
      } else {
        listParams.patient_id = patientId;
      }

      const billsPromise = billingAPI
        .listBills(listParams)
        .then((res) => {
          if (res?.success) {
            setBills(Array.isArray(res.data) ? res.data : []);
            if (res.pagination) {
              setPagination({
                currentPage: res.pagination.currentPage || pageNum,
                totalPages: res.pagination.totalPages || 1,
                totalRecords: res.pagination.totalRecords || 0,
              });
            }
          }
        })
        .catch((err) => {
          toast.error(getErrorMessage(err, 'Failed to load patient bills'));
        })
        .finally(() => {
          setLoadingBills(false);
        });

      await Promise.all([summaryPromise, billsPromise]);
    },
    [patientId, patientCode]
  );

  useEffect(() => {
    setPage(1);
  }, [patientId, patientCode]);

  useEffect(() => {
    fetchBillingData(page);
  }, [fetchBillingData, page]);

  useEffect(() => {
    if (!allowCreatePay) return;
    let active = true;
    staffAPI
      .getDoctors()
      .then((res) => {
        if (!active) return;
        const docs = res?.data?.doctors || res?.data || [];
        setDoctors(Array.isArray(docs) ? docs : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [allowCreatePay]);

  const handleViewReceipt = async (billRow) => {
    setLoadingReceiptId(billRow.id);
    try {
      const res = await billingAPI.getBill(billRow.id);
      if (res?.success && res?.data) {
        setReceiptBill(res.data);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to open bill receipt'));
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const refreshAfterMutation = () => {
    fetchBillingData(page);
  };

  return (
    <div className="p-6 space-y-5">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 uppercase tracking-wide flex items-center gap-2">
            <Receipt className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Billing &amp; Receipts
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {patientCode ? `Patient ID: ${patientCode}` : `Visit #${patientId}`}
            {!loadingSummary && (
              <>
                {' · '}
                {summary.bills_count} active bill(s)
                {summary.last_bill_date ? ` · Last bill: ${formatBillDate(summary.last_bill_date)}` : ''}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!allowCreatePay ? null : null}
          {effectiveOpdBillId && (
            <button
              type="button"
              onClick={() => handleViewReceipt({ id: effectiveOpdBillId })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
            >
              <Receipt className="w-3.5 h-3.5" />
              OPD bill: {effectiveOpdBillNumber || `#${effectiveOpdBillId}`}
            </button>
          )}
          {canCreateManualOpdBill && (
            <button
              type="button"
              onClick={() => {
                setNewBillType('OPD');
                setNewBillOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Receipt className="w-3.5 h-3.5" />
              Create OPD Bill
            </button>
          )}
          {allowCreatePay && (
            <button
              type="button"
              onClick={() => {
                setNewBillType('SERVICE');
                setNewBillOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Bill
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <span>Total Billed</span>
            <IndianRupee className="w-3.5 h-3.5" />
          </div>
          <p className="text-lg font-extrabold text-gray-900 dark:text-white mt-1 tabular-nums">
            {loadingSummary ? '—' : formatINR(summary.total_billed)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <span>Paid</span>
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
          <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {loadingSummary ? '—' : formatINR(summary.total_received)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <span>Pending</span>
            <Clock className="w-3.5 h-3.5" />
          </div>
          <p className="text-lg font-extrabold text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
            {loadingSummary ? '—' : formatINR(summary.total_pending)}
          </p>
        </div>
      </div>

      {/* Bills Table */}
      <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-white dark:bg-gray-900/40">
        {loadingBills ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
            Loading patient bills...
          </div>
        ) : bills.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2">
            <Receipt className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto" />
            <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">
              No bills found for this patient
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              {allowCreatePay
                ? 'Use Create Bill above to generate a consultation or service bill.'
                : 'Bills generated for this patient will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Bill No</th>
                  <th className="px-3.5 py-2.5">Doctor</th>
                  <th className="px-3.5 py-2.5 text-right">Final</th>
                  <th className="px-3.5 py-2.5 text-right">Received</th>
                  <th className="px-3.5 py-2.5 text-right">Balance</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                {bills.map((bill) => {
                  const canPayRow =
                    allowCreatePay &&
                    bill.status !== 'CANCELLED' &&
                    Number(bill.balance_amount) > 0;

                  return (
                    <tr
                      key={bill.id}
                      className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors"
                    >
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-gray-600 dark:text-gray-300">
                        {formatBillDate(bill.created_at)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap font-bold text-gray-900 dark:text-white">
                        <span>{bill.bill_number}</span>
                        {bill.bill_type === 'OPD' && (
                          <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                            OPD
                          </span>
                        )}
                        {Number(bill.revision_count || 0) > 0 && (
                          <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                            REVISED
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-gray-600 dark:text-gray-300">
                        {bill.doctor_name || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right font-semibold text-gray-900 dark:text-white tabular-nums">
                        {formatINR(bill.final_amount)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {formatINR(bill.received_amount)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right text-amber-700 dark:text-amber-300 font-semibold tabular-nums">
                        {formatINR(bill.balance_amount)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            STATUS_STYLES[bill.status] || STATUS_STYLES.PENDING
                          }`}
                        >
                          {bill.status}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleViewReceipt(bill)}
                            disabled={loadingReceiptId === bill.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-semibold text-[11px] transition-colors disabled:opacity-50"
                          >
                            {loadingReceiptId === bill.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                            View / Print
                          </button>

                          {allowCreatePay && bill.status !== 'CANCELLED' && (
                            <button
                              type="button"
                              onClick={() => setAddItemsTarget(bill)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px] transition-colors"
                            >
                              <FilePlus2 className="w-3 h-3" />
                              Add Items
                            </button>
                          )}

                          {canPayRow && (
                            <button
                              type="button"
                              onClick={() => setPaymentTarget(bill)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] transition-colors"
                            >
                              <CreditCard className="w-3 h-3" />
                              Pay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loadingBills && pagination.totalRecords > 0 && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-t border-gray-100 dark:border-gray-800 text-xs">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              Page {pagination.currentPage} of {pagination.totalPages} &middot; {pagination.totalRecords} bill(s)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 font-semibold text-gray-600 dark:text-gray-300 disabled:opacity-40"
              >
                &larr; Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/30 font-semibold text-indigo-600 dark:text-indigo-300 disabled:opacity-40"
              >
                Next &rarr;
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {newBillOpen && allowCreatePay && (
        <NewBillModal
          initialPatient={patient}
          doctors={doctors}
          billType={newBillType}
          onClose={() => {
            setNewBillOpen(false);
            setNewBillType('SERVICE');
          }}
          onCreated={(createdBill) => {
            if (newBillType === 'OPD' && createdBill) {
              setOpdCleared(false);
              setCreatedOpdBillInfo({
                id: createdBill.id,
                bill_number: createdBill.bill_number,
              });
              onOpdBillCreated?.(createdBill);
            }
            refreshAfterMutation();
            if (createdBill) {
              setReceiptBill(createdBill);
            }
          }}
        />
      )}

      {receiptBill && (
        <BillReceipt
          bill={receiptBill}
          canPay={allowCreatePay}
          canCancel={allowCancel}
          canAddItems={allowCreatePay}
          canEditItems={allowEditItems}
          onClose={() => setReceiptBill(null)}
          onAddPayment={(b) => setPaymentTarget(b)}
          onCancelBill={(b) => setCancelTarget(b)}
          onAddItems={(b) => setAddItemsTarget(b)}
          onEditItem={(item, b) => setItemRevisionTarget({ mode: 'edit', bill: b, item })}
          onRemoveItem={(item, b) => setItemRevisionTarget({ mode: 'remove', bill: b, item })}
        />
      )}

      {addItemsTarget && allowCreatePay && (
        <AddItemsModal
          bill={addItemsTarget}
          doctors={doctors}
          onClose={() => setAddItemsTarget(null)}
          onSuccess={(updatedBill) => {
            refreshAfterMutation();
            if (updatedBill) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}

      {itemRevisionTarget && allowEditItems && (
        <BillItemRevisionModal
          mode={itemRevisionTarget.mode}
          bill={itemRevisionTarget.bill}
          item={itemRevisionTarget.item}
          onClose={() => setItemRevisionTarget(null)}
          onSuccess={(updatedBill) => {
            refreshAfterMutation();
            if (updatedBill) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}

      {paymentTarget && allowCreatePay && (
        <AddPaymentModal
          bill={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onSuccess={(updatedBill) => {
            refreshAfterMutation();
            if (updatedBill && receiptBill?.id === updatedBill.id) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}

      {cancelTarget && allowCancel && (
        <CancelBillModal
          bill={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSuccess={(updatedBill) => {
            if (
              updatedBill &&
              (updatedBill.id === effectiveOpdBillId || updatedBill.bill_type === 'OPD')
            ) {
              setCreatedOpdBillInfo(null);
              setOpdCleared(true);
              onOpdBillCreated?.(null);
            }
            refreshAfterMutation();
            if (updatedBill && receiptBill?.id === updatedBill.id) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}
    </div>
  );
};

export default PatientBillingTab;


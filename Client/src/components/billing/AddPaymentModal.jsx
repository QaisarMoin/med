import React, { useState } from 'react';
import { X, CreditCard, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI } from '../../services/api';
import {
  PAYMENT_MODES,
  formatINR,
  round2,
  getErrorMessage,
} from '../../utils/billing.util';

const AddPaymentModal = ({ bill, onClose, onSuccess }) => {
  const pendingBalance = round2(bill?.balance_amount || 0);
  const [mode, setMode] = useState('CASH');
  const [amount, setAmount] = useState(pendingBalance > 0 ? String(pendingBalance) : '');
  const [referenceNo, setReferenceNo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!bill) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const numericAmount = round2(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Please enter a valid payment amount greater than zero');
      return;
    }
    if (numericAmount > pendingBalance) {
      toast.error(`Payment amount cannot exceed pending balance (${formatINR(pendingBalance)})`);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await billingAPI.addPayment(bill.id, {
        mode,
        amount: numericAmount,
        reference_no: referenceNo.trim() || null,
      });
      toast.success(res?.message || 'Payment recorded successfully');
      onSuccess?.(res?.data || null);
      onClose?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to add payment'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">Add Payment</h2>
              <p className="text-xs text-emerald-100">Bill #{bill.bill_number}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Bill balance summary */}
          <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 text-center">
            <div>
              <p className="text-[10px] font-bold uppercase text-gray-400">Final</p>
              <p className="text-xs font-bold text-gray-800 dark:text-gray-100 mt-0.5">
                {formatINR(bill.final_amount)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-gray-400">Received</p>
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatINR(bill.received_amount)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-gray-400">Pending Balance</p>
              <p className="text-xs font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                {formatINR(pendingBalance)}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300 mb-1.5">
              Payment Mode *
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                Amount (₹) *
              </label>
              <button
                type="button"
                onClick={() => setAmount(String(pendingBalance))}
                className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Fill full balance
              </button>
            </div>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={pendingBalance}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="0.00"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300 mb-1.5">
              Reference No (Optional)
            </label>
            <input
              type="text"
              maxLength={100}
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="e.g. UPI Ref / Card Auth Code"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
              {isSubmitting ? 'Saving...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddPaymentModal;


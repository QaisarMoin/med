import React, { useState } from 'react';
import { X, Ban, AlertTriangle, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI } from '../../services/api';
import { formatINR, getErrorMessage } from '../../utils/billing.util';

const CancelBillModal = ({ bill, onClose, onSuccess }) => {
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!bill) return null;

  const trimmedReason = reason.trim();
  const isValid = trimmedReason.length >= 3;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!isValid) {
      toast.error('Cancellation reason is required (minimum 3 characters)');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await billingAPI.cancelBill(bill.id, trimmedReason);
      toast.success(res?.message || `Bill ${bill.bill_number} cancelled`);
      onSuccess?.(res?.data || null);
      onClose?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to cancel bill'));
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
        <div className="px-6 py-4 bg-gradient-to-r from-rose-600 to-red-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Ban className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">Cancel Bill</h2>
              <p className="text-xs text-rose-100">Bill #{bill.bill_number}</p>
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
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">This action cannot be undone.</p>
              <p className="mt-0.5">
                Bill <strong>{bill.bill_number}</strong> (Final: <strong>{formatINR(bill.final_amount)}</strong>, Received:{' '}
                <strong>{formatINR(bill.received_amount)}</strong>) will be marked CANCELLED and excluded from daily collection totals.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300 mb-1.5">
              Cancellation Reason *
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason for cancelling this bill (e.g. Duplicate entry, wrong service billed)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
            />
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Keep Bill
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isValid}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
              {isSubmitting ? 'Cancelling...' : 'Confirm Cancel'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CancelBillModal;


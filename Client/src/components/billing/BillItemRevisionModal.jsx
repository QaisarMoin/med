import React, { useState, useEffect } from 'react';
import { X, Pencil, Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI } from '../../services/api';
import { formatINR, round2, getErrorMessage } from '../../utils/billing.util';

const BillItemRevisionModal = ({
  mode = 'edit', // 'edit' | 'remove'
  bill,
  item,
  onClose,
  onSuccess,
}) => {
  const isRemove = mode === 'remove';

  const [qty, setQty] = useState(item?.qty ? String(item.qty) : '1');
  const [price, setPrice] = useState(item?.price !== undefined ? String(item.price) : '0');
  const [discount, setDiscount] = useState(item?.discount !== undefined ? String(item.discount) : '0');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setQty(item?.qty !== undefined ? String(item.qty) : '1');
    setPrice(item?.price !== undefined ? String(item.price) : '0');
    setDiscount(item?.discount !== undefined ? String(item.discount) : '0');
    setReason('');
  }, [item?.id, item?.qty, item?.price, item?.discount, mode]);

  if (!bill || !item) return null;

  const gstPercent = Number(item.gst_percent || 0);
  const oldNet = round2(item.net_price);
  const oldItemGst =
    item.gst_amount !== undefined && item.gst_amount !== null
      ? round2(item.gst_amount)
      : round2((oldNet * gstPercent) / 100);
  const oldItemTotal = round2(oldNet + oldItemGst);

  const parsedQty = parseInt(qty, 10) || 0;
  const parsedPrice = Math.max(0, round2(price));
  const parsedDiscount = Math.max(0, round2(discount));
  const newGross = round2(parsedQty * parsedPrice);
  const discountExceedsGross = parsedDiscount > newGross;
  const newNet = discountExceedsGross ? 0 : round2(newGross - parsedDiscount);
  const newItemGst = round2((newNet * gstPercent) / 100);
  const newItemTotal = round2(newNet + newItemGst);

  const projectedFinal = isRemove
    ? round2(Number(bill.final_amount) - oldItemTotal)
    : round2(Number(bill.final_amount) - oldItemTotal + newItemTotal);
  const receivedAmount = round2(bill.received_amount);
  const belowReceived = projectedFinal < receivedAmount;
  const isLastItem = isRemove && (bill.items?.length || 0) <= 1;

  const trimmedReason = reason.trim();
  const isReasonValid = trimmedReason.length >= 3;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!isReasonValid) {
      toast.error('Revision reason is mandatory (minimum 3 characters)');
      return;
    }

    if (isLastItem) {
      toast.error('Cannot remove the last remaining item from a bill');
      return;
    }

    if (!isRemove) {
      if (!Number.isInteger(parsedQty) || parsedQty < 1) {
        toast.error('Quantity must be at least 1');
        return;
      }
      if (parsedPrice < 0) {
        toast.error('Price cannot be negative');
        return;
      }
      if (discountExceedsGross) {
        toast.error(`Discount cannot exceed gross amount (${formatINR(newGross)})`);
        return;
      }
    }

    if (belowReceived) {
      toast.error(
        `New final amount (${formatINR(projectedFinal)}) cannot be less than already received (${formatINR(receivedAmount)}). Pehle payment ya refund handle karein.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = isRemove
        ? await billingAPI.removeBillItem(bill.id, item.id, trimmedReason)
        : await billingAPI.updateBillItem(bill.id, item.id, {
            qty: parsedQty,
            price: parsedPrice,
            discount: parsedDiscount,
            reason: trimmedReason,
          });
      toast.success(
        res?.message || (isRemove ? 'Bill item removed successfully' : 'Bill item updated successfully')
      );
      onSuccess?.(res?.data || null);
      onClose?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to revise bill item'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-6 py-4 text-white flex items-center justify-between ${
            isRemove
              ? 'bg-gradient-to-r from-rose-600 to-red-600'
              : 'bg-gradient-to-r from-amber-600 to-orange-600'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {isRemove ? <Trash2 className="w-5 h-5" /> : <Pencil className="w-5 h-5" />}
            <div>
              <h2 className="text-base font-bold">
                {isRemove ? 'Remove Bill Item' : 'Edit Bill Item'}
              </h2>
              <p className="text-xs opacity-90">
                Bill #{bill.bill_number} &middot; {item.service_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close revision modal"
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!isRemove ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300 mb-1">
                  Qty *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300 mb-1">
                  Price (₹) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300 mb-1">
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200">
              <p className="font-bold">{item.service_name}</p>
              <p className="mt-1">
                Qty: {item.qty} &middot; Net: {formatINR(item.net_price)}
                {gstPercent > 0 ? ` + ${gstPercent}% GST (${formatINR(oldItemGst)})` : ''}
              </p>
            </div>
          )}

          {/* Impact Preview */}
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 text-xs space-y-1">
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Projected Bill Final</span>
              <strong className="font-mono text-gray-900 dark:text-white">{formatINR(projectedFinal)}</strong>
            </div>
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Already Received</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                {formatINR(receivedAmount)}
              </span>
            </div>
          </div>

          {(belowReceived || isLastItem || discountExceedsGross) && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <p>
                {isLastItem
                  ? 'A bill must keep at least 1 item. Cancel the bill instead of removing the last item.'
                  : discountExceedsGross
                    ? 'Discount cannot exceed gross item amount.'
                    : `New final amount cannot be less than already received (${formatINR(receivedAmount)}). Pehle payment ya refund handle karein.`}
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300 mb-1.5">
              Revision Reason *
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason for modifying this bill item..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            />
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isReasonValid || belowReceived || isLastItem || discountExceedsGross}
              className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-white text-sm font-bold transition-colors disabled:opacity-50 ${
                isRemove ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isRemove ? (
                <Trash2 className="w-4 h-4" />
              ) : (
                <Pencil className="w-4 h-4" />
              )}
              {isSubmitting
                ? 'Saving...'
                : isRemove
                  ? 'Confirm Remove'
                  : 'Save Revision'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default BillItemRevisionModal;

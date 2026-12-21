// Billing utilities: role/module gating, Indian currency formatting, IST dates, and preview calculations
import { getTodayIST as getTodayISTDate, formatDateTimeIST } from './date.util';
import { resolveProtectedFileUrl } from './fileUrl.util';

export const BILLING_MODULE_KEY = 'billing';
export const BILLING_VIEW_ROLES = ['admin', 'receptionist', 'doctor'];
export const BILLING_WRITE_ROLES = ['admin', 'receptionist'];
export const BILLING_ADMIN_ROLES = ['admin'];

export const PAYMENT_MODES = ['CASH', 'UPI', 'CARD', 'OTHER'];
export const BILL_STATUSES = ['PAID', 'PARTIAL', 'PENDING', 'CANCELLED'];
export const SERVICE_CATEGORIES = ['consultation', 'procedure', 'lab', 'other'];

const SERVICE_PRIORITY_RANK = {
  '1-High': 0,
  '2-Medium': 1,
  '3-Low': 2,
  none: 3,
};

export const sortServicesByPriority = (services = [], compareWithinPriority = () => 0) => {
  return [...services].sort((a, b) => {
    const priorityDiff =
      (SERVICE_PRIORITY_RANK[a?.priority] ?? SERVICE_PRIORITY_RANK.none) -
      (SERVICE_PRIORITY_RANK[b?.priority] ?? SERVICE_PRIORITY_RANK.none);
    return priorityDiff || compareWithinPriority(a, b);
  });
};

/**
 * Checks whether the current user can access the billing module.
 * Honors server `accessible_modules` (`billing`) while staying compatible
 * when backend `getAccessibleModules` has not added the key yet.
 */
export const hasBillingModuleAccess = (user) => {
  if (!user) return false;
  if (Array.isArray(user.accessible_modules) && user.accessible_modules.includes(BILLING_MODULE_KEY)) {
    return true;
  }
  const role = String(user.role || '').toLowerCase();
  return BILLING_VIEW_ROLES.includes(role);
};

export const canCreateOrPayBill = (user) => {
  const role = String(user?.role || '').toLowerCase();
  return BILLING_WRITE_ROLES.includes(role);
};

export const canCancelBill = (user) => {
  const role = String(user?.role || '').toLowerCase();
  return BILLING_ADMIN_ROLES.includes(role);
};

export const canManageServices = (user) => {
  const role = String(user?.role || '').toLowerCase();
  return BILLING_ADMIN_ROLES.includes(role);
};

export const canEditOrRemoveBillItem = (user) => {
  const role = String(user?.role || '').toLowerCase();
  return BILLING_ADMIN_ROLES.includes(role);
};

export const round2 = (num) => {
  const n = Number(num || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

export const isCustomServicePrice = (item, servicesById = {}) => {
  if (!item?.service_id) return false;
  const catalogPrice = item.catalog_default_price ?? servicesById[String(item.service_id)]?.default_price;
  if (catalogPrice === null || catalogPrice === undefined) return false;
  return round2(item.price) !== round2(catalogPrice);
};

/**
 * Formats an amount in Indian numbering format with 2 decimals, e.g. `₹ 3,800.00`.
 */
export const formatINR = (amount) => {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = Math.abs(safe).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-₹ ${formatted}` : `₹ ${formatted}`;
};

/**
 * Current date in YYYY-MM-DD (Asia/Kolkata), matching Server getClinicTodayDate().
 */
export const getTodayIST = () => {
  return getTodayISTDate();
};

export const formatBillDate = (dateValue) => {
  if (!dateValue) return '—';
  return formatDateTimeIST(dateValue, 'DD MMM YYYY, hh:mm a', String(dateValue));
};

export const maskPhone = (phone) => {
  if (!phone) return '—';
  const str = String(phone).trim();
  if (str.length <= 4) return str;
  return `${str.slice(0, 2)}${'X'.repeat(Math.max(2, str.length - 4))}${str.slice(-2)}`;
};

/**
 * Resolves a clinic asset path (such as `/uploads/...`) to the authenticated `/api/files/...` endpoint.
 */
export const resolveClinicAssetUrl = (assetPath) => {
  return resolveProtectedFileUrl(assetPath);
};

/**
 * Computes bill totals preview matching Server `billing.service.js` `createBill` rules.
 * Final authoritative totals always come from the server response.
 */
export const computeBillTotalsPreview = (items = [], payments = [], servicesById = {}) => {
  let billedAmount = 0;
  let discountAmount = 0;
  let gstAmount = 0;

  const computedItems = (items || []).map((item) => {
    const qty = Math.max(0, parseInt(item?.qty, 10) || 0);
    const price = Math.max(0, round2(item?.price));
    const gross = round2(qty * price);
    const discount = Math.max(0, round2(item?.discount));
    const net = round2(Math.max(0, gross - discount));

    const svc = item?.service_id ? servicesById[String(item.service_id)] : null;
    const gstPercent = Number(
      item?.gst_percent !== undefined && item?.gst_percent !== null
        ? item.gst_percent
        : (svc?.gst_percent || 0)
    );
    const itemGst = round2((net * gstPercent) / 100);

    billedAmount = round2(billedAmount + gross);
    discountAmount = round2(discountAmount + discount);
    gstAmount = round2(gstAmount + itemGst);

    return {
      gross,
      discount,
      net_price: net,
      gst_percent: gstPercent,
      item_gst: itemGst,
      discount_exceeds_gross: discount > gross,
    };
  });

  const finalAmount = round2(billedAmount - discountAmount + gstAmount);
  const receivedAmount = (payments || []).reduce(
    (sum, p) => round2(sum + Math.max(0, round2(p?.amount))),
    0
  );
  const balanceAmount = round2(finalAmount - receivedAmount);
  const status =
    receivedAmount > finalAmount
      ? 'OVERPAID'
      : balanceAmount === 0
        ? 'PAID'
        : receivedAmount > 0
          ? 'PARTIAL'
          : 'PENDING';

  return {
    items: computedItems,
    billed_amount: billedAmount,
    gst_amount: gstAmount,
    discount_amount: discountAmount,
    final_amount: finalAmount,
    received_amount: receivedAmount,
    balance_amount: Math.max(0, balanceAmount),
    raw_balance_amount: balanceAmount,
    overpaid: receivedAmount > finalAmount,
    status,
  };
};

/**
 * Computes combined live bill totals preview when adding new items to an existing bill.
 */
export const computeAddItemsBillPreview = (bill, newItems = [], servicesById = {}) => {
  const added = computeBillTotalsPreview(newItems, [], servicesById);
  const newBilled = round2(Number(bill?.billed_amount || 0) + added.billed_amount);
  const newDiscount = round2(Number(bill?.discount_amount || 0) + added.discount_amount);
  const newGst = round2(Number(bill?.gst_amount || 0) + added.gst_amount);
  const newFinal = round2(newBilled - newDiscount + newGst);
  const received = round2(bill?.received_amount || 0);
  const newBalance = round2(newFinal - received);
  const newStatus =
    newBalance === 0
      ? 'PAID'
      : received > 0
        ? 'PARTIAL'
        : 'PENDING';

  return {
    added,
    new_billed_amount: newBilled,
    new_discount_amount: newDiscount,
    new_gst_amount: newGst,
    new_final_amount: newFinal,
    received_amount: received,
    new_balance_amount: Math.max(0, newBalance),
    new_status: newStatus,
  };
};

export const getErrorMessage = (error, fallback = 'Something went wrong') => {
  return error?.response?.data?.message || error?.message || fallback;
};


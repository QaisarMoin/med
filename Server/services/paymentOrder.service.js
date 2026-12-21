const crypto = require('crypto');
const moment = require('moment-timezone');
const { executeQuery, executeTransaction } = require('../config/db');
const { CLINIC_TIMEZONE, getClinicNowDateTime } = require('../utils/clinicDate.util');

const SUBSCRIPTION_GST_RATE = 0.18;
const SUBSCRIPTION_GST_PERCENT = 18;

const CHECKOUT_PRICES = {
  monthly: { single: 799, multiple: 1599, extra: 499 },
  yearly: { single: 679, multiple: 1359, extra: 424 },
};

const DIRECT_PLAN_BASE_INR = {
  single_monthly: CHECKOUT_PRICES.monthly.single,
  single_annually: CHECKOUT_PRICES.yearly.single * 12,
  multi_monthly: CHECKOUT_PRICES.monthly.multiple,
  multi_annually: CHECKOUT_PRICES.yearly.multiple * 12,
};

/**
 * Single authoritative server-side GST calculation rule (18% GST on pre-tax INR subtotal).
 */
function calculateSubscriptionGstBreakdown(subtotalInr) {
  const subtotal = Math.max(0, Math.round(Number(subtotalInr) || 0));
  const gst = Math.round(subtotal * SUBSCRIPTION_GST_RATE);
  const totalInr = subtotal + gst;
  const totalPaise = Math.round(totalInr * 100);
  return {
    subtotal,
    gstRate: SUBSCRIPTION_GST_RATE,
    gstPercent: SUBSCRIPTION_GST_PERCENT,
    gst,
    totalInr,
    totalPaise,
  };
}

const DIRECT_PLAN_AMOUNTS_PAISE = {
  single_monthly: calculateSubscriptionGstBreakdown(DIRECT_PLAN_BASE_INR.single_monthly).totalPaise,
  single_annually: calculateSubscriptionGstBreakdown(DIRECT_PLAN_BASE_INR.single_annually).totalPaise,
  multi_monthly: calculateSubscriptionGstBreakdown(DIRECT_PLAN_BASE_INR.multi_monthly).totalPaise,
  multi_annually: calculateSubscriptionGstBreakdown(DIRECT_PLAN_BASE_INR.multi_annually).totalPaise,
};

let _paymentTableReady = false;

async function ensurePaymentOrdersTable() {
  if (_paymentTableReady) return;
  await executeQuery(`
    CREATE TABLE IF NOT EXISTS payment_orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      razorpay_order_id VARCHAR(100) NOT NULL UNIQUE,
      razorpay_payment_id VARCHAR(100) NULL UNIQUE,
      clinic_id INT NOT NULL,
      user_id INT NOT NULL,
      action_type ENUM('NEW', 'UPGRADE', 'ADD_DOCTOR', 'RENEWAL') NOT NULL DEFAULT 'UPGRADE',
      plan_type VARCHAR(64) NOT NULL,
      billing_cycle VARCHAR(32) NULL,
      extra_doctors INT NOT NULL DEFAULT 0,
      is_add_slots_mode TINYINT(1) NOT NULL DEFAULT 0,
      added_slots INT NOT NULL DEFAULT 0,
      expected_amount_paise INT NOT NULL,
      status ENUM('created', 'verified', 'consumed', 'failed') NOT NULL DEFAULT 'created',
      webhook_event_id VARCHAR(128) NULL UNIQUE,
      verified_at DATETIME NULL,
      consumed_at DATETIME NULL,
      created_at DATETIME NOT NULL,
      INDEX idx_payment_orders_clinic (clinic_id),
      INDEX idx_payment_orders_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  _paymentTableReady = true;
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay signatures.
 */
function timingSafeHmacEquals(payload, secret, providedHex) {
  if (!payload || !secret || !providedHex || typeof providedHex !== 'string') {
    return false;
  }
  const expectedHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(providedHex.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function verifyRazorpayPaymentSignature(orderId, paymentId, signature) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    throw new Error('Razorpay secret not configured');
  }
  return timingSafeHmacEquals(`${orderId}|${paymentId}`, keySecret, signature);
}

function verifyRazorpayWebhookSignature(rawBodyBuffer, signatureHeader) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    throw new Error('RAZORPAY_WEBHOOK_SECRET is not configured');
  }
  return timingSafeHmacEquals(rawBodyBuffer, webhookSecret, signatureHeader);
}

/**
 * Server-side authoritative proration credit calculation matching authController.calculateUpgrade.
 */
function computeRemainingCreditsInr(clinic) {
  if (!clinic || clinic.subscription_status !== 'active' || !clinic.subscription_end_date) {
    return 0;
  }

  const nowMoment = moment().tz(CLINIC_TIMEZONE);
  const endMoment = moment(clinic.subscription_end_date).tz(CLINIC_TIMEZONE);

  let lastPaidMoment = clinic.last_payment_date
    ? moment(clinic.last_payment_date).tz(CLINIC_TIMEZONE)
    : null;
  if (!lastPaidMoment || !lastPaidMoment.isValid()) {
    lastPaidMoment = endMoment.clone();
    if (clinic.billing_cycle === 'yearly') {
      lastPaidMoment.subtract(1, 'year');
    } else {
      lastPaidMoment.subtract(1, 'month');
    }
  }

  const totalDuration = endMoment.diff(lastPaidMoment);
  const remainingTime = endMoment.diff(nowMoment);
  if (remainingTime <= 0 || totalDuration <= 0) {
    return 0;
  }

  const cycleKey = clinic.billing_cycle === 'yearly' ? 'yearly' : 'monthly';
  const prices = CHECKOUT_PRICES[cycleKey];
  let currentPrice = clinic.plan_type === 'multiple'
    ? prices.multiple + ((clinic.extra_doctors || 0) * prices.extra)
    : prices.single;

  if (cycleKey === 'yearly') {
    currentPrice = currentPrice * 12;
  }

  const baseValue = Number(clinic.last_payment_amount) || currentPrice;
  const ratio = Math.min(1, Math.max(0, remainingTime / totalDuration));
  return Math.floor(baseValue * ratio);
}

/**
 * Compute authoritative checkout amount (INR & paise) from DB clinic state and requested plan options.
 * Never trusts client-supplied amounts.
 */
async function calculateDynamicCheckoutAmount(clinicId, options = {}) {
  const clinics = await executeQuery(
    `SELECT id, plan_type, billing_cycle, subscription_status, subscription_end_date, extra_doctors, last_payment_amount, last_payment_date
     FROM clinics WHERE id = ?`,
    [clinicId]
  );
  if (!clinics || clinics.length === 0) {
    throw new Error('Clinic not found');
  }
  const clinic = clinics[0];

  const planType = options.planType === 'multiple' ? 'multiple' : (options.planType === 'single' ? 'single' : null);
  const billingCycle = options.billingCycle === 'yearly' ? 'yearly' : (options.billingCycle === 'monthly' ? 'monthly' : null);
  const isAddSlotsMode = Boolean(options.isAddSlotsMode);
  const addedSlots = Math.max(0, parseInt(options.addedSlots ?? options.extraDoctors ?? 0, 10) || 0);
  const extraDoctors = Math.max(0, parseInt(options.extraDoctors ?? 0, 10) || 0);

  if (!planType || !billingCycle) {
    throw new Error('Valid planType (single|multiple) and billingCycle (monthly|yearly) are required');
  }
  if (isAddSlotsMode && addedSlots <= 0) {
    throw new Error('addedSlots must be greater than 0 when adding doctor slots');
  }
  if (planType === 'single' && !isAddSlotsMode && extraDoctors > 0) {
    throw new Error('Single doctor plan does not support extra doctors');
  }

  const cyclePrices = CHECKOUT_PRICES[billingCycle];
  let baseSubtotal = cyclePrices[planType];

  if (isAddSlotsMode) {
    baseSubtotal = addedSlots * cyclePrices.extra;
  } else if (planType === 'multiple') {
    baseSubtotal += extraDoctors * cyclePrices.extra;
  }

  if (billingCycle === 'yearly') {
    baseSubtotal = baseSubtotal * 12;
  }

  const credits = isAddSlotsMode ? 0 : computeRemainingCreditsInr(clinic);
  const netSubtotal = Math.max(0, baseSubtotal - credits);
  const { subtotal, gst, gstPercent, totalInr, totalPaise } = calculateSubscriptionGstBreakdown(netSubtotal);

  return {
    totalInr,
    totalPaise,
    credits,
    baseSubtotal,
    subtotal,
    gst,
    gstPercent,
    planType,
    billingCycle,
    extraDoctors,
    isAddSlotsMode,
    addedSlots,
  };
}

async function createOrderRecord({
  razorpay_order_id,
  clinic_id,
  user_id,
  action_type = 'UPGRADE',
  plan_type,
  billing_cycle = null,
  extra_doctors = 0,
  is_add_slots_mode = false,
  added_slots = 0,
  expected_amount_paise,
}) {
  await ensurePaymentOrdersTable();
  const nowIst = getClinicNowDateTime();
  await executeQuery(
    `INSERT INTO payment_orders (
      razorpay_order_id, clinic_id, user_id, action_type, plan_type, billing_cycle,
      extra_doctors, is_add_slots_mode, added_slots, expected_amount_paise, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', ?)`,
    [
      razorpay_order_id,
      clinic_id,
      user_id,
      action_type,
      plan_type,
      billing_cycle,
      extra_doctors,
      is_add_slots_mode ? 1 : 0,
      added_slots,
      expected_amount_paise,
      nowIst,
    ]
  );
}

async function markOrderVerified({ razorpay_order_id, razorpay_payment_id, clinic_id = null, webhook_event_id = null }) {
  await ensurePaymentOrdersTable();
  if (!verifyRazorpayPaymentSignature && !webhook_event_id) {
    throw new Error('Invalid verification context');
  }

  const rows = await executeQuery(
    `SELECT * FROM payment_orders WHERE razorpay_order_id = ?`,
    [razorpay_order_id]
  );
  if (!rows || rows.length === 0) {
    throw new Error('Payment order not found');
  }
  const order = rows[0];
  if (clinic_id && Number(order.clinic_id) !== Number(clinic_id)) {
    throw new Error('Payment order does not belong to this clinic');
  }

  // Reject replay of same payment_id on a different order
  const existingPay = await executeQuery(
    `SELECT id, razorpay_order_id FROM payment_orders WHERE razorpay_payment_id = ?`,
    [razorpay_payment_id]
  );
  if (existingPay.length > 0 && existingPay[0].razorpay_order_id !== razorpay_order_id) {
    throw new Error('Payment ID already associated with another order');
  }

  const nowIst = getClinicNowDateTime();
  if (order.status === 'created') {
    await executeQuery(
      `UPDATE payment_orders
       SET status = 'verified',
           razorpay_payment_id = ?,
           webhook_event_id = COALESCE(webhook_event_id, ?),
           verified_at = ?
       WHERE razorpay_order_id = ? AND status = 'created'`,
      [razorpay_payment_id, webhook_event_id, nowIst, razorpay_order_id]
    );
  }
  return order;
}

/**
 * Verify & atomically consume a payment order before granting plan/subscription changes.
 * Accepts either:
 *  - a pre-verified/webhook-verified order in payment_orders, OR
 *  - razorpay_order_id + razorpay_payment_id + razorpay_signature verified on the spot against the DB order.
 */
async function consumePaymentForClinic({
  clinic_id,
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature = null,
  expected_amount_paise = null,
}) {
  await ensurePaymentOrdersTable();
  if (!razorpay_order_id || !razorpay_payment_id) {
    throw new Error('Verified Razorpay order_id and payment_id are required');
  }

  const queries = [];
  const rows = await executeQuery(
    `SELECT * FROM payment_orders WHERE razorpay_order_id = ?`,
    [razorpay_order_id]
  );
  if (!rows || rows.length === 0) {
    throw new Error('Payment order record not found');
  }
  const order = rows[0];

  if (Number(order.clinic_id) !== Number(clinic_id)) {
    throw new Error('Payment order does not belong to this clinic');
  }
  if (order.status === 'consumed') {
    throw new Error('Payment order has already been applied');
  }
  if (
    expected_amount_paise !== null &&
    expected_amount_paise !== undefined &&
    Number(order.expected_amount_paise) !== Number(expected_amount_paise)
  ) {
    throw new Error('Payment amount mismatch with selected plan');
  }

  if (order.status === 'created') {
    if (!razorpay_signature || !verifyRazorpayPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      throw new Error('Invalid Razorpay payment signature');
    }
  } else if (order.status === 'verified') {
    if (order.razorpay_payment_id && order.razorpay_payment_id !== razorpay_payment_id) {
      throw new Error('Payment ID mismatch for verified order');
    }
  } else {
    throw new Error('Payment order is not in a payable state');
  }

  const nowIst = getClinicNowDateTime();
  queries.push({
    query: `UPDATE payment_orders
            SET status = 'consumed',
                razorpay_payment_id = COALESCE(razorpay_payment_id, ?),
                verified_at = COALESCE(verified_at, ?),
                consumed_at = ?
            WHERE id = ? AND status IN ('created', 'verified')`,
    params: [razorpay_payment_id, nowIst, nowIst, order.id],
  });

  const [updateRes] = await executeTransaction(queries);
  if (!updateRes || updateRes.affectedRows === 0) {
    throw new Error('Payment order has already been consumed');
  }

  return order;
}

module.exports = {
  SUBSCRIPTION_GST_RATE,
  SUBSCRIPTION_GST_PERCENT,
  CHECKOUT_PRICES,
  DIRECT_PLAN_BASE_INR,
  DIRECT_PLAN_AMOUNTS_PAISE,
  calculateSubscriptionGstBreakdown,
  computeRemainingCreditsInr,
  ensurePaymentOrdersTable,
  timingSafeHmacEquals,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  calculateDynamicCheckoutAmount,
  createOrderRecord,
  markOrderVerified,
  consumePaymentForClinic,
};

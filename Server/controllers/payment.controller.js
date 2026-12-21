const Razorpay = require('razorpay');
const {
  DIRECT_PLAN_BASE_INR,
  DIRECT_PLAN_AMOUNTS_PAISE,
  calculateSubscriptionGstBreakdown,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  calculateDynamicCheckoutAmount,
  createOrderRecord,
  markOrderVerified,
  ensurePaymentOrdersTable,
} = require('../services/paymentOrder.service');
const { executeQuery } = require('../config/db');
const { getClinicNowDateTime } = require('../utils/clinicDate.util');
const auditService = require('../services/audit.service');

// Initialize Razorpay instance
const getRazorpayInstance = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error('Razorpay keys not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env');
  }

  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

// Plan definitions (consistent 18% server-side GST via calculateSubscriptionGstBreakdown)
const PLANS = {
  single_monthly:  { name: 'Single Doctor — Monthly',    baseInr: DIRECT_PLAN_BASE_INR.single_monthly,  amount: DIRECT_PLAN_AMOUNTS_PAISE.single_monthly,  planType: 'single',   billingCycle: 'monthly' },
  single_annually: { name: 'Single Doctor — Annual',     baseInr: DIRECT_PLAN_BASE_INR.single_annually, amount: DIRECT_PLAN_AMOUNTS_PAISE.single_annually, planType: 'single',   billingCycle: 'yearly' },
  multi_monthly:   { name: 'Multiple Doctors — Monthly', baseInr: DIRECT_PLAN_BASE_INR.multi_monthly,   amount: DIRECT_PLAN_AMOUNTS_PAISE.multi_monthly,   planType: 'multiple', billingCycle: 'monthly' },
  multi_annually:  { name: 'Multiple Doctors — Annual',  baseInr: DIRECT_PLAN_BASE_INR.multi_annually,  amount: DIRECT_PLAN_AMOUNTS_PAISE.multi_annually,  planType: 'multiple', billingCycle: 'yearly' },
};

/**
 * POST /api/payment/create-order
 * Body: { plan: 'single_monthly' | 'single_annually' | 'multi_monthly' | 'multi_annually' }
 */
const createOrder = async (req, res) => {
  try {
    const { plan } = req.body;
    const clinicId = req.user?.clinic_id;
    const userId = req.user?.id;

    if (!clinicId || !userId) {
      return res.status(403).json({ success: false, message: 'No clinic associated with account.' });
    }

    if (!plan || !PLANS[plan]) {
      return res.status(400).json({ success: false, message: 'Invalid plan selected.' });
    }

    const razorpay = getRazorpayInstance();
    const planInfo = PLANS[plan];
    const breakdown = calculateSubscriptionGstBreakdown(planInfo.baseInr);

    const order = await razorpay.orders.create({
      amount: breakdown.totalPaise,
      currency: 'INR',
      receipt: `rcpt_${clinicId}_${Date.now()}`,
      notes: { plan, clinic_id: String(clinicId) },
    });

    await createOrderRecord({
      razorpay_order_id: order.id,
      clinic_id: clinicId,
      user_id: userId,
      action_type: 'UPGRADE',
      plan_type: planInfo.planType,
      billing_cycle: planInfo.billingCycle,
      extra_doctors: 0,
      is_add_slots_mode: false,
      added_slots: 0,
      expected_amount_paise: breakdown.totalPaise,
    });

    return res.status(200).json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      amountInr: breakdown.totalInr,
      subtotalInr: breakdown.subtotal,
      gstInr: breakdown.gst,
      gstPercent: breakdown.gstPercent,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      planName: planInfo.name,
    });
  } catch (err) {
    console.error('❌ Payment create-order error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to create payment order. Please try again.' });
  }
};

/**
 * POST /api/payment/verify
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }
 */
const verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const clinicId = req.user?.clinic_id;

    if (!clinicId) {
      return res.status(403).json({ success: false, message: 'No clinic associated with account.' });
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Missing payment fields.' });
    }

    if (!verifyRazorpayPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      auditService.logSecurityEvent({
        eventType: 'PAYMENT_VERIFY_FAILED',
        actorUserId: req.user?.id,
        clinicId,
        ipAddress: req.ip,
        targetType: 'payment_order',
        targetId: razorpay_order_id,
        outcome: 'DENIED'
      });
      return res.status(400).json({ success: false, message: 'Payment verification failed.' });
    }

    await markOrderVerified({
      razorpay_order_id,
      razorpay_payment_id,
      clinic_id: clinicId,
    });

    auditService.logSecurityEvent({
      eventType: 'PAYMENT_VERIFIED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'payment_order',
      targetId: razorpay_order_id,
      outcome: 'SUCCESS',
      details: { payment_id: razorpay_payment_id }
    });

    return res.status(200).json({
      success: true,
      message: 'Payment verified successfully.',
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
    });
  } catch (err) {
    console.error('❌ Payment verify error:', err.message);
    return res.status(400).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/payment/create-dynamic-order
 * Calculates order amount strictly on the server from DB clinic state & plan selection.
 */
const createDynamicOrder = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    const userId = req.user?.id;
    if (!clinicId || !userId) {
      return res.status(403).json({ success: false, message: 'No clinic associated with account.' });
    }

    const checkout = await calculateDynamicCheckoutAmount(clinicId, req.body);

    // Server-verified free upgrade/proration scenario: no payment needed if amount is 0
    if (checkout.totalPaise === 0) {
      return res.status(200).json({
        success: true,
        isFree: true,
        amount: 0,
        message: 'No payment required.',
      });
    }

    const razorpay = getRazorpayInstance();

    const order = await razorpay.orders.create({
      amount: checkout.totalPaise,
      currency: 'INR',
      receipt: `rcpt_dyn_${clinicId}_${Date.now()}`,
      notes: {
        clinic_id: String(clinicId),
        plan_type: checkout.planType,
        billing_cycle: checkout.billingCycle,
        is_add_slots_mode: String(checkout.isAddSlotsMode),
      },
    });

    await createOrderRecord({
      razorpay_order_id: order.id,
      clinic_id: clinicId,
      user_id: userId,
      action_type: checkout.isAddSlotsMode ? 'ADD_DOCTOR' : 'UPGRADE',
      plan_type: checkout.planType,
      billing_cycle: checkout.billingCycle,
      extra_doctors: checkout.extraDoctors,
      is_add_slots_mode: checkout.isAddSlotsMode,
      added_slots: checkout.addedSlots,
      expected_amount_paise: checkout.totalPaise,
    });

    return res.status(200).json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      amountInr: checkout.totalInr,
      subtotalInr: checkout.subtotal,
      gstInr: checkout.gst,
      gstPercent: checkout.gstPercent,
      creditsInr: checkout.credits,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error('❌ Payment create-dynamic-order error:', err.message);
    const isValidation = err.message.includes('required') || err.message.includes('Invalid');
    const statusCode = isValidation ? 400 : 500;
    return res.status(statusCode).json({
      success: false,
      message: isValidation ? err.message : 'Failed to initialize payment order. Please try again.'
    });
  }
};

/**
 * POST /api/payment/webhook
 * Raw-body Razorpay webhook with X-Razorpay-Signature verification and idempotency.
 */
const handleWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');

    if (!signature || !verifyRazorpayWebhookSignature(rawBody, signature)) {
      auditService.logSecurityEvent({
        eventType: 'PAYMENT_WEBHOOK_REJECTED',
        ipAddress: req.ip,
        targetType: 'razorpay_webhook',
        outcome: 'DENIED'
      });
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    const eventPayload = JSON.parse(rawBody.toString('utf8'));
    const eventType = eventPayload?.event;
    const paymentEntity = eventPayload?.payload?.payment?.entity;
    const orderEntity = eventPayload?.payload?.order?.entity;
    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id;
    const eventId = req.headers['x-razorpay-event-id'] || (paymentId ? `${eventType}:${paymentId}` : null);

    await ensurePaymentOrdersTable();

    // Idempotency check on webhook_event_id
    if (eventId) {
      const existingEvents = await executeQuery(
        `SELECT id FROM payment_orders WHERE webhook_event_id = ?`,
        [eventId]
      );
      if (existingEvents.length > 0) {
        return res.status(200).json({ success: true, duplicate: true, message: 'Webhook event already processed' });
      }
    }

    if ((eventType === 'payment.captured' || eventType === 'order.paid') && orderId && paymentId) {
      const rows = await executeQuery(
        `SELECT * FROM payment_orders WHERE razorpay_order_id = ?`,
        [orderId]
      );
      if (rows.length > 0) {
        const order = rows[0];
        const capturedAmount = Number(paymentEntity?.amount || orderEntity?.amount_paid || 0);
        if (capturedAmount >= Number(order.expected_amount_paise)) {
          await markOrderVerified({
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            clinic_id: order.clinic_id,
            webhook_event_id: eventId,
          });
        }
      }
    } else if (eventType === 'payment.failed' && orderId) {
      await executeQuery(
        `UPDATE payment_orders
         SET status = 'failed', webhook_event_id = COALESCE(webhook_event_id, ?)
         WHERE razorpay_order_id = ? AND status = 'created'`,
        [eventId, orderId]
      );
    }

    auditService.logSecurityEvent({
      eventType: 'PAYMENT_WEBHOOK_EVENT',
      ipAddress: req.ip,
      targetType: 'razorpay_webhook',
      targetId: eventId || orderId || paymentId || null,
      outcome: 'SUCCESS',
      details: { eventType }
    });

    return res.status(200).json({ success: true, received: true, processedAt: getClinicNowDateTime() });
  } catch (err) {
    console.error('❌ Razorpay webhook error:', err.message);
    const isConfigMissing = err.message.includes('RAZORPAY_WEBHOOK_SECRET');
    const code = isConfigMissing ? 500 : 400;
    return res.status(code).json({
      success: false,
      message: isConfigMissing ? 'Payment webhook configuration error.' : 'Invalid webhook payload'
    });
  }
};

module.exports = { createOrder, verifyPayment, createDynamicOrder, handleWebhook };

const { executeQuery, pool } = require('../config/db');
const fs = require('fs');
const path = require('path');
const moment = require('moment-timezone');
const { CLINIC_TIMEZONE, getClinicNowDateTime } = require('../utils/clinicDate.util');
const { safeErrorMeta } = require('../utils/logRedactor.util');

const logToFile = (msg) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [BillingScheduler] ${msg}`);
  if (process.env.NODE_ENV !== 'development') return;
  const logPath = path.join(__dirname, '../debug.log');
  fs.appendFile(logPath, `[${timestamp}] [BillingScheduler] ${msg}\n`, (err) => {
    if (err) console.error('Error writing to debug.log:', err.message);
  });
};

const PLANS = {
  SINGLE_DOCTOR_MONTHLY: { id: 'SINGLE_DOCTOR_MONTHLY', basePrice: 799, days: 30, perDoctorCost: 0 },
  SINGLE_DOCTOR_YEARLY: { id: 'SINGLE_DOCTOR_YEARLY', basePrice: 8148, days: 365, perDoctorCost: 0 },
  MULTI_DOCTOR_MONTHLY: { id: 'MULTI_DOCTOR_MONTHLY', basePrice: 1599, days: 30, perDoctorCost: 499 },
  MULTI_DOCTOR_YEARLY: { id: 'MULTI_DOCTOR_YEARLY', basePrice: 16308, days: 365, perDoctorCost: 5088 },
};

/**
 * Main routine for checking and running automated subscription payments and expirations.
 * This checks:
 * 1. Trial clinics whose trial has expired.
 * 2. Active clinics whose billing end date has passed.
 */
async function runAutomatedBilling() {
  logToFile('⚡ Running automated subscription billing checks...');
  const connection = await pool.getConnection();
  
  try {
    const now = getClinicNowDateTime();

    // 1. Process Trial Expirations
    const trialClinics = await executeQuery(
      `SELECT c.*, u.email as admin_email, u.mobile_number as admin_phone 
       FROM clinics c
       LEFT JOIN users u ON c.doctor_id = u.id 
       WHERE c.subscription_status = 'trial' AND c.trial_end_date <= ?`,
      [now]
    );

    logToFile(`Found ${trialClinics.length} trial clinics whose trial period has completed.`);

    for (const clinic of trialClinics) {
      logToFile(`Processing Trial Clinic ID: ${clinic.id}`);
      
      if (!clinic.auto_renew) {
        // User explicitly cancelled the trial auto-renewal
        logToFile(`Clinic ID ${clinic.id} has auto-renew disabled. Setting to expired.`);
        await expireSubscription(connection, clinic.id);
        continue;
      }

      // Check card details
      if (!clinic.card_number || !clinic.card_holder_name) {
        logToFile(`Clinic ID ${clinic.id} has no valid payment method saved. Setting to expired.`);
        await recordFailedTransaction(
          connection, 
          clinic.id, 
          clinic.target_plan_type, 
          clinic.target_billing_cycle, 
          0, 
          'No payment details saved at registration'
        );
        await expireSubscription(connection, clinic.id);
        continue;
      }

      // Charge payment and activate plan
      try {
        const planKey = `${clinic.target_plan_type === 'multiple' ? 'MULTI' : 'SINGLE'}_DOCTOR_${clinic.target_billing_cycle === 'yearly' ? 'YEARLY' : 'MONTHLY'}`;
        const plan = PLANS[planKey];
        
        let amount = plan.basePrice;
        // If multiple doctor plan, add cost of any configured extra doctors
        if (clinic.target_plan_type === 'multiple') {
          amount += (clinic.extra_doctors || 0) * plan.perDoctorCost;
        }

        logToFile(`Simulating recurring charge of INR ${amount} on saved card ****${clinic.card_number.slice(-4)}`);
        
        // Update subscription in DB
        const newEndDate = moment().tz(CLINIC_TIMEZONE).add(plan.days, 'days').format('YYYY-MM-DD HH:mm:ss');
        const paidAt = getClinicNowDateTime();

        await connection.query(
          `UPDATE clinics SET 
            subscription_status = 'active', 
            subscription_end_date = ?, 
            plan_type = ?, 
            billing_cycle = ?, 
            last_payment_amount = ?,
            last_payment_date = ?
           WHERE id = ?`,
          [newEndDate, clinic.target_plan_type, clinic.target_billing_cycle, amount, paidAt, clinic.id]
        );

        // Record successful transaction in history
        const planName = clinic.target_plan_type === 'multiple'
          ? `Pro ${clinic.target_billing_cycle === 'yearly' ? 'Yearly' : 'Monthly'} (Incl. Admin + 3 Doctors) [Auto-Paid]`
          : `Starter ${clinic.target_billing_cycle === 'yearly' ? 'Yearly' : 'Monthly'} (Incl. Admin) [Auto-Paid]`;

        const paymentId = `pay_auto_${Math.random().toString(36).substring(2, 10)}${Date.now().toString().slice(-4)}`;
        const maskedCard = `Card ending in ${clinic.card_number.slice(-4)}`;

        await connection.query(
          `INSERT INTO subscription_history (clinic_id, plan, payment_id, payment_method, payment_email, payment_contact, amount_paid, status, type, extra_doctors_count, created_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', 'NEW', ?, ?)`,
          [clinic.id, planName, paymentId, maskedCard, clinic.admin_email || clinic.email, clinic.phone || clinic.admin_phone, amount, clinic.extra_doctors || 0, paidAt]
        );

        logToFile(`Successfully charged and activated clinic ID ${clinic.id} subscription. Next due: ${newEndDate}`);
      } catch (chargeErr) {
        logToFile(`Error processing charge for clinic ID ${clinic.id}: ${chargeErr.message}`);
        await expireSubscription(connection, clinic.id);
      }
    }

    // 2. Process Active Subscription Renewals
    const activeClinics = await executeQuery(
      `SELECT c.*, u.email as admin_email, u.mobile_number as admin_phone 
       FROM clinics c
       LEFT JOIN users u ON c.doctor_id = u.id 
       WHERE c.subscription_status = 'active' AND c.subscription_end_date <= ?`,
      [now]
    );

    logToFile(`Found ${activeClinics.length} active clinics whose billing cycle has expired.`);

    for (const clinic of activeClinics) {
      logToFile(`Processing Active Clinic Renewal ID: ${clinic.id}`);
      
      if (!clinic.auto_renew) {
        logToFile(`Clinic ID ${clinic.id} has auto-renew disabled (cancelled). Expiring subscription.`);
        await expireSubscription(connection, clinic.id);
        continue;
      }

      // Check card details
      if (!clinic.card_number || !clinic.card_holder_name) {
        logToFile(`Clinic ID ${clinic.id} has no valid payment method saved. Setting to expired.`);
        await recordFailedTransaction(
          connection, 
          clinic.id, 
          clinic.plan_type, 
          clinic.billing_cycle, 
          0, 
          'No payment details saved'
        );
        await expireSubscription(connection, clinic.id);
        continue;
      }

      // Charge payment and renew plan
      try {
        const planKey = `${clinic.plan_type === 'multiple' ? 'MULTI' : 'SINGLE'}_DOCTOR_${clinic.billing_cycle === 'yearly' ? 'YEARLY' : 'MONTHLY'}`;
        const plan = PLANS[planKey];
        
        let amount = plan.basePrice;
        if (clinic.plan_type === 'multiple') {
          amount += (clinic.extra_doctors || 0) * plan.perDoctorCost;
        }

        logToFile(`Simulating auto-renewal charge of INR ${amount} on saved card ****${clinic.card_number.slice(-4)}`);
        
        const newEndDate = moment().tz(CLINIC_TIMEZONE).add(plan.days, 'days').format('YYYY-MM-DD HH:mm:ss');
        const paidAt = getClinicNowDateTime();

        await connection.query(
          `UPDATE clinics SET 
            subscription_end_date = ?, 
            last_payment_amount = ?,
            last_payment_date = ?
           WHERE id = ?`,
          [newEndDate, amount, paidAt, clinic.id]
        );

        // Record successful renewal in history
        const planName = clinic.plan_type === 'multiple'
          ? `Pro ${clinic.billing_cycle === 'yearly' ? 'Yearly' : 'Monthly'} (Incl. Admin + 3 Doctors) [Auto-Renewed]`
          : `Starter ${clinic.billing_cycle === 'yearly' ? 'Yearly' : 'Monthly'} (Incl. Admin) [Auto-Renewed]`;

        const paymentId = `pay_renew_${Math.random().toString(36).substring(2, 10)}${Date.now().toString().slice(-4)}`;
        const maskedCard = `Card ending in ${clinic.card_number.slice(-4)}`;

        await connection.query(
          `INSERT INTO subscription_history (clinic_id, plan, payment_id, payment_method, payment_email, payment_contact, amount_paid, status, type, extra_doctors_count, created_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', 'RENEWAL', ?, ?)`,
          [clinic.id, planName, paymentId, maskedCard, clinic.admin_email || clinic.email, clinic.phone || clinic.admin_phone, amount, clinic.extra_doctors || 0, paidAt]
        );

        logToFile(`Successfully renewed clinic ID ${clinic.id} subscription. Next due: ${newEndDate}`);
      } catch (chargeErr) {
        logToFile(`Error processing renewal charge for clinic ID ${clinic.id}: ${chargeErr.message}`);
        await expireSubscription(connection, clinic.id);
      }
    }

  } catch (err) {
    logToFile(`CRITICAL ERROR in Billing Scheduler: ${err.message}`);
    console.error('Critical billing scheduler error:', safeErrorMeta(err));
  } finally {
    connection.release();
    logToFile('⚡ Finished automated subscription billing checks.');
  }
}

/**
 * Expire a subscription and suspend its associated users
 */
async function expireSubscription(connection, clinicId) {
  try {
    logToFile(`Expiring subscription for clinic ID: ${clinicId}`);
    
    // Update clinic status
    await connection.query(
      `UPDATE clinics SET subscription_status = 'expired' WHERE id = ?`,
      [clinicId]
    );

    // Suspend receptionist and doctors of the clinic
    await connection.query(
      `UPDATE users 
       SET billing_status = 'suspended_by_plan' 
       WHERE clinic_id = ? AND role IN ('doctor', 'receptionist')`,
      [clinicId]
    );
    
    logToFile(`Successfully suspended doctor and receptionist billing_status for clinic ID: ${clinicId}`);
  } catch (err) {
    logToFile(`Error during clinic expiration for ID ${clinicId}: ${err.message}`);
  }
}

/**
 * Record a failed payment transaction
 */
async function recordFailedTransaction(connection, clinicId, planType, billingCycle, amount, reason) {
  try {
    const planName = planType === 'multiple' 
      ? `Pro ${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} (Auto-Renew Failed)`
      : `Starter ${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} (Auto-Renew Failed)`;

    const paymentId = `pay_failed_${Math.random().toString(36).substring(2, 10)}`;

    await connection.query(
      `INSERT INTO subscription_history (clinic_id, plan, payment_id, amount_paid, status, type, created_at) 
       VALUES (?, ?, ?, ?, 'failed', 'RENEWAL', ?)`,
       [clinicId, planName, paymentId, amount || 0, getClinicNowDateTime()]
    );
    logToFile(`Recorded failed transaction for clinic ID ${clinicId}. Reason: ${reason}`);
  } catch (err) {
    logToFile(`Error recording failed transaction: ${err.message}`);
  }
}

module.exports = {
  runAutomatedBilling
};

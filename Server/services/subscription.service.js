const { executeQuery, executeTransaction } = require('../config/db');
const trackingService = require('./tracking.service');
const moment = require('moment-timezone');
const { CLINIC_TIMEZONE, getClinicNowDateTime } = require('../utils/clinicDate.util');
const { SAFE_CLINIC_COLUMNS } = require('../utils/clinicColumns.util');
const { calculateSubscriptionGstBreakdown } = require('./paymentOrder.service');

const toMomentIST = (val) => {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(val.trim()) && !val.includes('Z') && !/[+-]\d{2}:?\d{2}$/.test(val)) {
        return moment.tz(val.trim().replace('T', ' ').slice(0, 19), 'YYYY-MM-DD HH:mm:ss', CLINIC_TIMEZONE);
    }
    return moment(val).tz(CLINIC_TIMEZONE);
};

const PLANS = {
    SINGLE_DOCTOR_MONTHLY: { id: 'SINGLE_DOCTOR_MONTHLY', priority: 1, basePrice: 799, days: 30, perDoctorCost: 0, maxDoctors: 1 },
    SINGLE_DOCTOR_YEARLY: { id: 'SINGLE_DOCTOR_YEARLY', priority: 2, basePrice: 8148, days: 365, perDoctorCost: 0, maxDoctors: 1 },
    MULTI_DOCTOR_MONTHLY: { id: 'MULTI_DOCTOR_MONTHLY', priority: 3, basePrice: 1599, days: 30, perDoctorCost: 499, maxDoctors: null },
    MULTI_DOCTOR_YEARLY: { id: 'MULTI_DOCTOR_YEARLY', priority: 4, basePrice: 16308, days: 365, perDoctorCost: 5088, maxDoctors: null },
};

/**
 * Fetch clinic subscription details
 */
async function getClinicSubscription(clinicId) {
    const clinics = await executeQuery(`SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`, [clinicId]);
    return clinics[0];
}

/**
 * 1. Calculate Proration
 * Formula: remaining_value = (remaining_days / total_days) × current_plan_price
 */
function calculateProration(clinic) {
    if (!clinic || !clinic.plan_type || clinic.plan_type === 'trial' || clinic.subscription_status !== 'active') {
        return 0; // Expired, trial, or no subscription
    }
    
    const currentPlan = PLANS[clinic.plan_type];
    if (!currentPlan) return 0;
    
    const now = moment().tz(CLINIC_TIMEZONE);
    const end = toMomentIST(clinic.subscription_end_date);
    if (!end || !end.isValid() || end.isSameOrBefore(now)) return 0; // Already expired

    const remainingDays = Math.ceil(end.diff(now, 'milliseconds') / (1000 * 60 * 60 * 24));
    
    // Calculate current plan true price (including extra doctors)
    let currentPlanTotalValue = currentPlan.basePrice;
    if (currentPlan.priority >= 3) {
        currentPlanTotalValue += (clinic.extra_doctors || 0) * currentPlan.perDoctorCost;
    }
    
    const remainingValue = (remainingDays / currentPlan.days) * currentPlanTotalValue;
    return remainingValue;
}

/**
 * 2. Calculate Upgrade Cost
 * Formula: final_payable = new_plan_price - remaining_value
 */
function calculateUpgradeCost(clinic, newPlanId) {
    const newPlan = PLANS[newPlanId];
    if (!newPlan) throw new Error("Invalid plan selection");

    const currentPlan = PLANS[clinic.plan_type];
    const nowIst = moment().tz(CLINIC_TIMEZONE);
    const currentEndIst = toMomentIST(clinic.subscription_end_date);
    const isCurrentlyActive = clinic.subscription_status === 'active' && Boolean(currentEndIst && currentEndIst.isValid() && currentEndIst.isAfter(nowIst));

    // Enforce explicit 2D upgrade rules
    if (isCurrentlyActive && currentPlan) {
        const isCycleDowngrade = currentPlan.id.includes('YEARLY') && newPlan.id.includes('MONTHLY');
        const isTierDowngrade = currentPlan.id.includes('MULTI_DOCTOR') && newPlan.id.includes('SINGLE_DOCTOR');
        
        if (currentPlan.id === newPlan.id) {
            throw new Error("You are already subscribed to this exact plan.");
        }
        if (isCycleDowngrade) {
            throw new Error("Cannot downgrade billing cycle from Yearly to Monthly while active.");
        }
        if (isTierDowngrade) {
            throw new Error("Cannot downgrade from Multiple Doctor to Single Doctor while active.");
        }
    }

    let remainingValue = calculateProration(clinic);

    // Calculate new plan price
    let newPlanPrice = newPlan.basePrice;
    
    // Carry over extra doctors if applicable
    if (newPlan.priority >= 3 && clinic.extra_doctors > 0) {
        newPlanPrice += clinic.extra_doctors * newPlan.perDoctorCost;
    }

    let rawSubtotal = Math.max(0, newPlanPrice - remainingValue);
    const gstBreakdown = calculateSubscriptionGstBreakdown(rawSubtotal);
    return {
        subtotal: gstBreakdown.subtotal,
        gst: gstBreakdown.gst,
        gstPercent: gstBreakdown.gstPercent,
        payable: gstBreakdown.totalInr,
        payablePaise: gstBreakdown.totalPaise,
        remainingValue,
        newPlanPrice
    };
}

/**
 * 3. Upgrade Plan
 * Validates, calculating cost, and updates DB via Transaction.
 */
async function upgradePlan(clinicId, newPlanId) {
    const clinic = await getClinicSubscription(clinicId);
    if (!clinic) throw new Error("Clinic not found");

    const { payable, newPlanPrice } = calculateUpgradeCost(clinic, newPlanId);
    const newPlan = PLANS[newPlanId];
    
    const billingCycle = newPlanId.includes('YEARLY') ? 'yearly' : 'monthly';
    const nowMoment = moment().tz(CLINIC_TIMEZONE);
    const startDate = nowMoment.format('YYYY-MM-DD HH:mm:ss');
    const endDate = nowMoment.clone().add(newPlan.days, 'days').format('YYYY-MM-DD HH:mm:ss');
    
    // Re-adjust extra doctors
    let extraDoctors = clinic.extra_doctors || 0;
    if (newPlan.priority <= 2) {
        extraDoctors = 0; // SINGLE_DOCTOR plan max is 1 base doctor, 0 extra
    }

    const existingEnd = toMomentIST(clinic.subscription_end_date);
    const type = (clinic.plan_type === 'trial' || clinic.plan_type === null || !clinic.subscription_status || clinic.subscription_status === 'expired' || !existingEnd || !existingEnd.isValid() || existingEnd.isBefore(nowMoment)) 
        ? 'NEW' : 'UPGRADE';

    const queries = [
        {
            // Update clinic subscription details (store pre-GST plan base value in last_payment_amount for proration consistency)
            query: `UPDATE clinics SET 
                    plan_type = ?, 
                    billing_cycle = ?, 
                    subscription_status = 'active', 
                    trial_start_date = IFNULL(trial_start_date, ?),
                    subscription_end_date = ?,
                    extra_doctors = ?,
                    last_payment_amount = ?,
                    last_payment_date = ?
                    WHERE id = ?`,
            params: [newPlanId, billingCycle, startDate, endDate, extraDoctors, newPlanPrice, startDate, clinicId]
        },
        {
            // Audit history
            query: `INSERT INTO subscription_history (clinic_id, plan, amount_paid, type, extra_doctors_count, created_at, status)
                    VALUES (?, ?, ?, ?, ?, ?, 'paid')`,
            params: [clinicId, newPlanId, payable, type, extraDoctors, startDate]
        }
    ];

    await executeTransaction(queries);

    // Fire server-side conversion tracking event (Purchase)
    trackingService.trackEvent({
      event: 'Purchase',
      eventId: `sub_${clinicId}_${Date.now()}`,
      user: { email: clinic.email, phone: clinic.phone },
      customData: { value: payable, currency: 'INR', plan: newPlanId, type: type }
    }).catch(err => console.warn('Subscription tracking warning:', err.message));

    return { success: true, finalPayable: payable, newPlan: newPlanId, newEndDate: endDate };
}

function calculateAddDoctorCost(clinic, count = 1) {
    if (!clinic) throw new Error("Clinic not found");
    if (!clinic.subscription_status || clinic.subscription_status !== 'active') {
        throw new Error("Must have an active subscription to add doctors");
    }

    const currentPlan = PLANS[clinic.plan_type];
    if (!currentPlan || currentPlan.priority <= 2) {
        throw new Error("Cannot add extra doctors on a SINGLE_DOCTOR plan. Please upgrade to a MULTI_DOCTOR plan first.");
    }

    const parsedCount = parseInt(count, 10);
    if (!Number.isInteger(parsedCount) || parsedCount <= 0) {
        throw new Error("Count must be greater than 0");
    }

    const baseCost = currentPlan.perDoctorCost * parsedCount;
    const gstBreakdown = calculateSubscriptionGstBreakdown(baseCost);
    return {
        count: parsedCount,
        subtotal: gstBreakdown.subtotal,
        gst: gstBreakdown.gst,
        gstPercent: gstBreakdown.gstPercent,
        totalInr: gstBreakdown.totalInr,
        totalPaise: gstBreakdown.totalPaise,
    };
}

/**
 * 4. Add Doctor
 * Instantly charge per_doctor_cost (+ 18% GST) & store count in DB without overwriting plan proration base.
 */
async function addDoctor(clinicId, count = 1) {
    const clinic = await getClinicSubscription(clinicId);
    const costDetails = calculateAddDoctorCost(clinic, count);
    const newExtraDoctorsCount = (clinic.extra_doctors || 0) + costDetails.count;

    const nowIst = getClinicNowDateTime();
    const queries = [
        {
            query: `UPDATE clinics SET 
                    extra_doctors = ?
                    WHERE id = ?`,
            params: [newExtraDoctorsCount, clinicId]
        },
        {
            query: `INSERT INTO subscription_history (clinic_id, plan, amount_paid, type, extra_doctors_count, created_at, status)
                    VALUES (?, ?, ?, 'ADD_DOCTOR', ?, ?, 'paid')`,
            params: [clinicId, clinic.plan_type, costDetails.totalInr, newExtraDoctorsCount, nowIst]
        }
    ];

    await executeTransaction(queries);
    return {
        success: true,
        subtotal: costDetails.subtotal,
        gst: costDetails.gst,
        gstPercent: costDetails.gstPercent,
        amountCharged: costDetails.totalInr,
        totalExtraDoctors: newExtraDoctorsCount,
    };
}

/**
 * 5. Calculate Renewal
 */
async function calculateRenewal(clinicId) {
    const clinic = await getClinicSubscription(clinicId);
    if (!clinic) throw new Error("Clinic not found");

    const currentPlan = PLANS[clinic.plan_type];
    if (!currentPlan) throw new Error("No active plan to renew");

    let baseRenewalPrice = currentPlan.basePrice;
    if (currentPlan.priority >= 3) {
        baseRenewalPrice += (clinic.extra_doctors || 0) * currentPlan.perDoctorCost;
    }
    const gstBreakdown = calculateSubscriptionGstBreakdown(baseRenewalPrice);

    return {
        subtotal: gstBreakdown.subtotal,
        gst: gstBreakdown.gst,
        gstPercent: gstBreakdown.gstPercent,
        renewalPrice: gstBreakdown.totalInr,
        renewalPricePaise: gstBreakdown.totalPaise,
        baseRenewalPrice,
        plan: currentPlan.id,
        extraDoctors: clinic.extra_doctors || 0
    };
}

/**
 * 6. Helper: process payment confirmation specifically for renewals
 * (Upgrades and Add docs internally handle history inside their functions,
 *  but renewal just extends date)
 */
async function renewSubscription(clinicId) {
    const clinic = await getClinicSubscription(clinicId);
    if (!clinic) throw new Error("Clinic not found");

    const { renewalPrice, baseRenewalPrice, plan } = await calculateRenewal(clinicId);
    const planDetails = PLANS[plan];

    const nowMoment = moment().tz(CLINIC_TIMEZONE);
    const nowIst = nowMoment.format('YYYY-MM-DD HH:mm:ss');
    let currentEndMoment = toMomentIST(clinic.subscription_end_date);
    if (!currentEndMoment || !currentEndMoment.isValid() || currentEndMoment.isBefore(nowMoment)) {
        currentEndMoment = nowMoment;
    }
    
    // Add time from the CURRENT end date
    const newEndDate = currentEndMoment.clone().add(planDetails.days, 'days').format('YYYY-MM-DD HH:mm:ss');

    const queries = [
        {
            query: `UPDATE clinics SET 
                    subscription_status = 'active',
                    subscription_end_date = ?,
                    last_payment_amount = ?,
                    last_payment_date = ?
                    WHERE id = ?`,
            params: [newEndDate, baseRenewalPrice, nowIst, clinicId]
        },
        {
            query: `INSERT INTO subscription_history (clinic_id, plan, amount_paid, type, extra_doctors_count, created_at, status)
                    VALUES (?, ?, ?, 'RENEWAL', ?, ?, 'paid')`,
            params: [clinicId, plan, renewalPrice, clinic.extra_doctors || 0, nowIst]
        }
    ];

    await executeTransaction(queries);
    return { success: true, renewalAmount: renewalPrice, newEndDate };
}

module.exports = {
    PLANS,
    getClinicSubscription,
    calculateProration,
    calculateUpgradeCost,
    calculateAddDoctorCost,
    upgradePlan,
    addDoctor,
    calculateRenewal,
    renewSubscription
};

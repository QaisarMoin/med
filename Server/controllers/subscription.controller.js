const subscriptionService = require('../services/subscription.service');
const { getClinicSubscription } = subscriptionService;
const { executeQuery } = require('../config/db');
const { consumePaymentForClinic } = require('../services/paymentOrder.service');
const auditService = require('../services/audit.service');

/**
 * Get current subscription details
 */
exports.getCurrentSubscription = async (req, res, next) => {
    try {
        // Clinic validation from the authenticated user
        const clinicId = req.user.clinic_id;
        if (!clinicId) {
            return res.status(400).json({ success: false, message: 'User does not belong to a clinic' });
        }

        const clinic = await getClinicSubscription(clinicId);
        if (!clinic) {
            return res.status(404).json({ success: false, message: 'Clinic not found' });
        }

        // --- Calculate Slots ---
        const currentPlan = subscriptionService.PLANS[clinic.plan_type];
        const baseSlots = currentPlan?.maxDoctors || (clinic.plan_type?.includes('MULTI') ? 4 : 1);
        const maxSlots = baseSlots + (clinic.extra_doctors || 0);

        // Count only doctors (admin is excluded)
        const countRes = await executeQuery('SELECT COUNT(*) as count FROM users WHERE clinic_id = ? AND role = "doctor"', [clinicId]);
        const currentDoctorCount = countRes[0].count;
        // ----------------------

        res.status(200).json({
            success: true,
            data: {
                plan: clinic.plan_type,
                status: clinic.subscription_status,
                billingCycle: clinic.billing_cycle,
                startDate: clinic.trial_start_date,
                endDate: clinic.subscription_end_date,
                extraDoctors: clinic.extra_doctors,
                lastPaymentAmount: clinic.last_payment_amount,
                lastPaymentDate: clinic.last_payment_date,
                maxSlots,
                currentDoctorCount,
                autoRenew: !!clinic.auto_renew,
                cardHolderName: null,
                cardNumberMasked: null,
                cardExpiry: null,
                targetPlanType: clinic.target_plan_type,
                targetBillingCycle: clinic.target_billing_cycle
            }
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Calculate upgrade cost
 */
exports.calculateUpgrade = async (req, res, next) => {
    try {
        const clinicId = req.user.clinic_id;
        const { newPlan } = req.body;

        if (!newPlan) {
            return res.status(400).json({ success: false, message: 'New plan is required' });
        }

        const clinic = await getClinicSubscription(clinicId);
        if (!clinic) return res.status(404).json({ success: false, message: 'Clinic not found' });

        const costDetails = subscriptionService.calculateUpgradeCost(clinic, newPlan);
        
        res.status(200).json({
            success: true,
            data: costDetails
        });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
};

/**
 * Process Upgrade
 */
exports.processUpgrade = async (req, res, next) => {
    try {
        const clinicId = req.user.clinic_id;
        const { newPlan, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        if (!newPlan) return res.status(400).json({ success: false, message: 'New plan is required' });

        const clinic = await getClinicSubscription(clinicId);
        if (!clinic) return res.status(404).json({ success: false, message: 'Clinic not found' });

        const { payable, payablePaise } = subscriptionService.calculateUpgradeCost(clinic, newPlan);
        if (payable > 0) {
            await consumePaymentForClinic({
                clinic_id: clinicId,
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature,
                expected_amount_paise: payablePaise,
            });
        }

        const upgradeResult = await subscriptionService.upgradePlan(clinicId, newPlan);
        auditService.logSecurityEvent({
            eventType: 'SUBSCRIPTION_UPGRADED',
            actorUserId: req.user?.id,
            clinicId,
            ipAddress: req.ip,
            targetType: 'subscription',
            targetId: newPlan,
            outcome: 'SUCCESS'
        });
        
        res.status(200).json({
            success: true,
            data: upgradeResult
        });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
};

/**
 * Add Doctor
 */
exports.addDoctor = async (req, res, next) => {
    try {
        const clinicId = req.user.clinic_id;
        const count = parseInt(req.body.count, 10) || 1;
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        const clinic = await getClinicSubscription(clinicId);
        if (!clinic) return res.status(404).json({ success: false, message: 'Clinic not found' });
        const costDetails = subscriptionService.calculateAddDoctorCost(clinic, count);

        await consumePaymentForClinic({
            clinic_id: clinicId,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            expected_amount_paise: costDetails.totalPaise,
        });

        const result = await subscriptionService.addDoctor(clinicId, count);
        auditService.logSecurityEvent({
            eventType: 'SUBSCRIPTION_SLOTS_ADDED',
            actorUserId: req.user?.id,
            clinicId,
            ipAddress: req.ip,
            targetType: 'subscription',
            outcome: 'SUCCESS',
            details: { addedCount: count }
        });

        res.status(200).json({
            success: true,
            data: result
        });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
};

/**
 * Calculate Renewal
 */
exports.calculateRenewal = async (req, res, next) => {
    try {
        const clinicId = req.user.clinic_id;
        
        const result = await subscriptionService.calculateRenewal(clinicId);

        res.status(200).json({
            success: true,
            data: result
        });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
};

/**
 * Process Renewal
 */
exports.processRenewal = async (req, res, next) => {
    try {
        const clinicId = req.user.clinic_id;
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        const renewalQuote = await subscriptionService.calculateRenewal(clinicId);

        await consumePaymentForClinic({
            clinic_id: clinicId,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            expected_amount_paise: renewalQuote.renewalPricePaise,
        });

        const result = await subscriptionService.renewSubscription(clinicId);
        auditService.logSecurityEvent({
            eventType: 'SUBSCRIPTION_RENEWED',
            actorUserId: req.user?.id,
            clinicId,
            ipAddress: req.ip,
            targetType: 'subscription',
            outcome: 'SUCCESS'
        });

        res.status(200).json({
            success: true,
            data: result
        });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
};

/**
 * Fetch all available plans
 */
exports.getPlans = (req, res) => {
    res.status(200).json({
        success: true,
        data: subscriptionService.PLANS
    });
};

/**
 * Update auto renew setting (cancel/reactivate subscription)
 */
exports.updateAutoRenew = async (req, res, next) => {
    try {
        const clinicId = req.user.clinic_id;
        const { autoRenew } = req.body;

        if (autoRenew === undefined) {
            return res.status(400).json({ success: false, message: 'autoRenew parameter is required' });
        }

        await executeQuery(
            'UPDATE clinics SET auto_renew = ? WHERE id = ?',
            [autoRenew ? 1 : 0, clinicId]
        );
        auditService.logSecurityEvent({
            eventType: 'SUBSCRIPTION_AUTORENEW_UPDATED',
            actorUserId: req.user?.id,
            clinicId,
            ipAddress: req.ip,
            targetType: 'subscription',
            outcome: 'SUCCESS',
            details: { autoRenew: !!autoRenew }
        });

        res.status(200).json({
            success: true,
            message: `Auto-renewal successfully ${autoRenew ? 'enabled' : 'disabled (cancelled)'}`
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Update clinic payment method (raw card storage & trial reset disabled for security).
 */
exports.updateCardDetails = async (req, res, next) => {
    return res.status(400).json({
        success: false,
        message: 'Raw card storage is disabled. Please complete upgrades and renewals through Razorpay Checkout.'
    });
};

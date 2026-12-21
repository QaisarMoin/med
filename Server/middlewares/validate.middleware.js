const Joi = require('joi');
// Added by Qaisar: Fix require for createResponse which is exported as part of an object
const { createResponse } = require('../utils/response.util');

// Validation middleware factory
const validate = (schema, property = 'body', options = {}) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
      ...options
    });

    if (error) {
      const errorMessage = error.details
        .map(detail => detail.message)
        .join(', ');

      return res.status(400).json(
        createResponse(false, null, `Validation error: ${errorMessage}`, 400)
      );
    }

    req[property] = value;
    next();
  };
};

// Shared billing line-item validation schema (reused by bill creation & add-items flows)
const billingLineItemSchema = Joi.object({
  service_id: Joi.number().integer().positive().optional().allow(null),
  doctor_id: Joi.number().integer().positive().optional().allow(null),
  service_name: Joi.string().trim().min(1).max(255).required(),
  qty: Joi.number().integer().min(1).required(),
  price: Joi.number().min(0).precision(2).required(),
  discount: Joi.number().min(0).precision(2).optional().default(0)
});

// Common validation schemas
const schemas = {
  // Patient validation schema
  patient: Joi.object({
    name: Joi.string().min(2).max(100).optional(),
    age: Joi.number().integer().min(0).max(150).optional().allow('', null), // auto-derived from date_of_birth server-side
    gender: Joi.string().valid('male', 'female', 'other').optional(),
    // Phone is optional — voice input may produce non-numeric text, so we allow any string
    phone: Joi.string().max(30).optional().allow('', null),
    email: Joi.string().email().optional().allow('', null),
    address: Joi.string().max(500).optional().allow('', null),
    chief_complaint: Joi.string().optional().allow('', null),
    // Allow doctor_id and status to pass through from frontend
    doctor_id: Joi.number().integer().positive().optional().allow(null),
    clinic_id: Joi.any().optional(),
    status: Joi.string().valid('in', 'in progress', 'hold', 'completed', 'cancelled', 'historical', 'scheduled').optional().allow('', null),
    vital_status: Joi.string().valid('normal', 'urgent', 'critical').optional().allow('', null),

    // REDESIGN: Allow consultation_fees and vitals through the validator
    consultation_fees: Joi.number().optional().allow('', null),
    bp: Joi.string().optional().allow('', null),
    temperature: Joi.string().optional().allow('', null),
    sugar: Joi.string().optional().allow('', null),
    weight: Joi.alternatives().try(Joi.string().allow('', null), Joi.number().min(1).max(635)).optional().allow(null),
    spo2: Joi.string().optional().allow('', null),
    visit_type: Joi.string().valid('new', 'revisit').optional().default('new'),
    visit_purpose: Joi.string().valid('consultation', 'service').optional().default('consultation'),
    consent_given: Joi.boolean().truthy('true', 1, '1', 'yes').falsy('false', 0, '0', 'no', '').optional().allow('', null).default(false),
    reports: Joi.any().optional().allow(null),
    birth_history: Joi.any().optional().allow(null),
    date_of_birth: Joi.date().iso().optional().allow(null, ''),
    age_mode: Joi.boolean().optional(),
    age_unit: Joi.string().valid('years', 'months', 'days').optional().allow('', null),
    appointment_date: Joi.date().iso().optional().allow(null, ''),
    previous_visit_date: Joi.date().iso().optional().allow(null, ''),
    patient_clinic_type: Joi.string().max(100).optional().allow('', null),
    head_circumference_cm: Joi.number().min(10).max(80).optional().allow(null, ''),
    patient_code: Joi.string().max(50).optional().allow('', null),
    registration_idempotency_key: Joi.string().trim().max(64).optional().allow('', null),
    phone_hash: Joi.string().max(64).optional().allow('', null),
    isLiveVisit: Joi.boolean().truthy('true', 1, '1', 'yes').falsy('false', 0, '0', 'no', '').optional().allow('', null).default(false),
    height: Joi.alternatives().try(Joi.string().allow('', null), Joi.number().min(1).max(250)).optional().allow(null),
    height_cm: Joi.alternatives().try(Joi.number().min(1).max(250), Joi.string().allow('', null)).optional().allow(null),
    pulse_rate: Joi.string().optional().allow('', null),
    diagnosis: Joi.string().optional().allow('', null),
    diagnosis_provisional: Joi.string().optional().allow('', null),
    doctor_notes: Joi.string().optional().allow('', null),
    diagnosis_notes: Joi.string().optional().allow('', null),
    milestones: Joi.string().optional().allow('', null),
    captchaToken: Joi.string().trim().max(2048).optional().allow('', null),
    cf_turnstile_token: Joi.string().trim().max(2048).optional().allow('', null),
    _hp: Joi.string().max(255).optional().allow('', null),
    development_history: Joi.string().optional().allow('', null),
    neuro_notes: Joi.string().optional().allow('', null),
    examination: Joi.string().optional().allow('', null),
    medications_history: Joi.string().optional().allow('', null),
    medications: Joi.any().optional().allow(null),
    tests_recommended: Joi.any().optional().allow(null),
    vitals: Joi.any().optional().allow(null),
    consultation_id: Joi.number().integer().positive().optional().allow(null),
    preserve_status: Joi.boolean().optional(),
    sync_demographics: Joi.boolean().optional(),
    doctor_advice: Joi.any().optional().allow(null),
    allergies: Joi.string().optional().allow('', null),
    opd_billing: Joi.object({
      collect: Joi.boolean().optional().default(false),
      fee: Joi.number().min(0).precision(2).optional().allow(null, ''),
      service_id: Joi.alternatives().try(
        Joi.number().integer().positive(),
        Joi.valid('', null)
      ).optional(),
      payments: Joi.array().items(
        Joi.object({
          mode: Joi.string().valid('CASH', 'UPI', 'CARD', 'OTHER').required(),
          amount: Joi.number().positive().precision(2).required(),
          reference_no: Joi.string().trim().max(100).optional().allow('', null)
        })
      ).optional().default([])
    }).optional().allow(null),
    service_billing: Joi.object({
      items: Joi.array().min(1).items(billingLineItemSchema).required(),
      payments: Joi.array().items(
        Joi.object({
          mode: Joi.string().valid('CASH', 'UPI', 'CARD', 'OTHER').required(),
          amount: Joi.number().positive().precision(2).required(),
          reference_no: Joi.string().trim().max(100).optional().allow('', null)
        })
      ).optional().default([])
    }).optional().allow(null)
  }),

  // Consultation validation schema - aligned with frontend Doctor module
  consultation: Joi.object({
    patientId: Joi.number().integer().positive().required(),
    doctorId: Joi.number().integer().positive().optional().allow(null),
    diagnosisProvisional: Joi.string().max(1000).optional().allow('', null),
    diagnosisNotes: Joi.string().max(2000).optional().allow('', null),
    history: Joi.string().max(5000).optional().allow('', null),
    chiefComplaint: Joi.string().max(5000).optional().allow('', null),
    developmentHistory: Joi.string().max(5000).optional().allow('', null),
    examination: Joi.string().max(5000).optional().allow('', null),
    // Consultation saves can arrive from legacy/edit flows as serialized JSON.
    // Keep the accepted shapes aligned with consultation.service.js, which stores
    // either an object or an already-serialized vitals string.
    vitals: Joi.alternatives().try(Joi.object(), Joi.string().max(5000)).optional().allow(null),
    testsRecommended: Joi.array().items(
      Joi.object({
        id: Joi.alternatives().try(Joi.number(), Joi.string()).optional(),
        name: Joi.string().min(1).max(200).required(),
        category: Joi.string().optional().allow('', null).default('other'),
        urgency: Joi.string().optional().allow('', null).default('routine'),
        instructions: Joi.string().max(500).optional().allow('', null),
        status: Joi.string().optional().allow('', null),
        display_order: Joi.number().optional()
      }).unknown(true)
    ).optional().default([]),
    medications: Joi.array().items(
      Joi.object({
        id: Joi.alternatives().try(Joi.number(), Joi.string()).optional(),
        medicine_id: Joi.number().integer().positive().optional().allow(null),
        name: Joi.string().min(1).max(200).required(),
        generic_name: Joi.string().max(200).optional().allow('', null),
        medicine_type: Joi.string().max(50).optional().allow('', null),
        strength: Joi.string().max(100).optional().allow('', null),
        composition: Joi.string().max(300).optional().allow('', null),
        route: Joi.string().max(50).optional().allow('', null),
        dosage: Joi.string().max(100).optional().allow('', null),
        dose_unit: Joi.string().max(30).optional().allow('', null), // [DOSE-UNIT]
        pattern: Joi.string().max(50).optional().allow('', null), // [DOSE-UNIT-2]
        quantity: Joi.alternatives().try(Joi.number(), Joi.string().max(30)).optional().allow('', null),
        sos_reason: Joi.string().max(500).optional().allow('', null),
        minimum_interval: Joi.alternatives().try(Joi.number(), Joi.string().max(30)).optional().allow('', null),
        minimum_interval_unit: Joi.string().max(20).optional().allow('', null),
        maximum_dose_per_day: Joi.alternatives().try(Joi.number(), Joi.string().max(30)).optional().allow('', null),
        timing: Joi.alternatives().try(
          Joi.array().items(Joi.string()),
          Joi.object(),
          Joi.string()
        ).optional().allow(null),
        foodRelation: Joi.string().max(50).optional().allow('', null),
        duration: Joi.string().max(50).optional().allow('', null),
        instructions: Joi.string().max(500).optional().allow('', null),
        status: Joi.string().optional().allow('', null),
        display_order: Joi.number().optional()
      }).unknown(true)
    ).optional().default([]),
    doctorAdvice: Joi.alternatives().try(
      Joi.array().items(Joi.object({
        id: Joi.alternatives().try(Joi.number(), Joi.string()).optional(),
        text: Joi.string().max(2000).optional().allow('', null),
        status: Joi.string().optional()
      }).unknown(true)).optional().default([]),
      Joi.string().max(2000).optional().allow('', null)
    ).optional(),
    followUpDays: Joi.alternatives().try(
      Joi.string().max(100).allow('', null),
      Joi.number().min(0).max(3650)
    ).optional().default('0'),
    followUpValue: Joi.number().integer().min(0).max(3650).optional().allow(null, ''),
    followUpUnit: Joi.string().valid('days', 'weeks', 'months').optional().allow(null, ''),
    followUpInstructions: Joi.string().max(500).optional().allow('', null),
    aiAnalysis: Joi.object().optional().allow(null)
  }).unknown(true),

  // Consultation query parameters
  consultationQuery: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    startDate: Joi.date().optional(),
    endDate: Joi.date().optional()
  }),

  // Billing: Clinic Service create/update
  billingServiceCreate: Joi.object({
    name: Joi.string().trim().min(1).max(255).required(),
    category: Joi.string().trim().max(100).optional().allow('', null),
    doctor_id: Joi.number().integer().positive().optional().allow(null),
    priority: Joi.string().valid('none', '1-High', '2-Medium', '3-Low').optional().default('none'),
    default_price: Joi.number().min(0).precision(2).required(),
    gst_percent: Joi.number().min(0).max(100).precision(2).optional().default(0)
  }),

  billingServiceUpdate: Joi.object({
    name: Joi.string().trim().min(1).max(255).optional(),
    category: Joi.string().trim().max(100).optional().allow('', null),
    doctor_id: Joi.number().integer().positive().optional().allow(null),
    priority: Joi.string().valid('none', '1-High', '2-Medium', '3-Low').optional(),
    default_price: Joi.number().min(0).precision(2).optional(),
    gst_percent: Joi.number().min(0).max(100).precision(2).optional(),
    is_active: Joi.number().integer().valid(0, 1).optional()
  }).min(1),

  billingServiceQuery: Joi.object({
    active: Joi.alternatives().try(
      Joi.number().integer().valid(0, 1),
      Joi.string().valid('0', '1', 'true', 'false')
    ).optional(),
    doctor_id: Joi.number().integer().positive().optional().allow('', null)
  }),

  // Billing: Create Bill (Bill cum Receipt)
  billingBillCreate: Joi.object({
    patient_id: Joi.number().integer().positive().required(),
    consultation_id: Joi.number().integer().positive().optional().allow(null),
    doctor_id: Joi.number().integer().positive().optional().allow(null),
    referred_by: Joi.string().trim().max(255).optional().allow('', null),
    bill_type: Joi.string().valid('OPD', 'SERVICE').optional().default('SERVICE'),
    merge_today_bill: Joi.boolean().optional().default(false),
    idempotency_key: Joi.string().trim().max(64).optional().allow('', null),
    items: Joi.array().min(1).items(billingLineItemSchema).required(),
    payments: Joi.array().items(
      Joi.object({
        mode: Joi.string().valid('CASH', 'UPI', 'CARD', 'OTHER').required(),
        amount: Joi.number().positive().precision(2).required(),
        reference_no: Joi.string().trim().max(100).optional().allow('', null)
      })
    ).optional().default([])
  }),

  // Billing: List Bills query
  billingBillQuery: Joi.object({
    from: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional().allow('', null),
    to: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional().allow('', null),
    all_dates: Joi.alternatives().try(Joi.boolean(), Joi.string().valid('0', '1', 'true', 'false', '')).optional(),
    status: Joi.string().valid('PAID', 'PARTIAL', 'PENDING', 'CANCELLED').optional().allow('', null),
    bill_type: Joi.string().valid('OPD', 'SERVICE').optional().allow('', null),
    payment_mode: Joi.string().valid('CASH', 'UPI', 'CARD', 'OTHER').optional().allow('', null),
    service_id: Joi.number().integer().positive().optional().allow('', null),
    search: Joi.string().trim().max(100).optional().allow('', null),
    doctor_id: Joi.number().integer().positive().optional().allow('', null),
    patient_code: Joi.string().trim().max(50).optional().allow('', null),
    patient_id: Joi.number().integer().positive().optional().allow('', null),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  }),

  // Billing: Patient Billing Summary query
  billingPatientSummaryQuery: Joi.object({
    patient_id: Joi.number().integer().positive().optional().allow('', null)
  }),

  // Billing: Add Payment to existing Bill
  billingPaymentAdd: Joi.object({
    mode: Joi.string().valid('CASH', 'UPI', 'CARD', 'OTHER').required(),
    amount: Joi.number().positive().precision(2).required(),
    reference_no: Joi.string().trim().max(100).optional().allow('', null)
  }),

  // Billing: Cancel Bill (reason mandatory)
  billingCancel: Joi.object({
    reason: Joi.string().trim().min(3).max(500).required()
  }),

  // Billing: Add items to existing bill (Phase 3)
  billingItemsAdd: Joi.object({
    items: Joi.array().min(1).items(billingLineItemSchema).required(),
    payments: Joi.array().items(
      Joi.object({
        mode: Joi.string().valid('CASH', 'UPI', 'CARD', 'OTHER').required(),
        amount: Joi.number().positive().precision(2).required(),
        reference_no: Joi.string().trim().max(100).optional().allow('', null)
      })
    ).optional().default([])
  }),

  // Billing: Update existing bill item (Admin only, reason mandatory)
  billingItemUpdate: Joi.object({
    qty: Joi.number().integer().min(1).optional(),
    price: Joi.number().min(0).precision(2).optional(),
    discount: Joi.number().min(0).precision(2).optional(),
    reason: Joi.string().trim().min(3).max(500).required()
  }).or('qty', 'price', 'discount'),

  // Billing: Remove existing bill item (Admin only, reason mandatory)
  billingItemDelete: Joi.object({
    reason: Joi.string().trim().min(3).max(500).required()
  }),

  // Billing: Daily Collection report query
  billingDailyReportQuery: Joi.object({
    date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional().allow('', null)
  }),

  // Billing: OPD fee lookup query
  billingOpdFeeQuery: Joi.object({
    doctor_id: Joi.number().integer().positive().optional().allow('', null)
  }),

  // Clinic Profile: Bill Print Settings
  clinicBillSettings: Joi.object({
    bill_header_mode: Joi.string().valid('with_header', 'without_header').optional(),
    bill_header_height: Joi.alternatives().try(
      Joi.number().integer().min(0).max(150),
      Joi.valid('', null)
    ).optional(),
    remove_bill_header: Joi.alternatives().try(
      Joi.boolean(),
      Joi.string().valid('true', 'false', '1', '0', '')
    ).optional(),
    show_self_reg_qr_on_rx: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().valid('true', 'false', '1', '0', '')
    ).optional(),
    show_history_portal_qr_on_rx: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().valid('true', 'false', '1', '0', '')
    ).optional(),
    email_notifications_enabled: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().valid('true', 'false', '1', '0', '')
    ).optional(),
    whatsapp_notifications_enabled: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().valid('true', 'false', '1', '0', '')
    ).optional()
  }),

  // --- H8: Auth, Staff, Payment, Subscription, Demo, Feedback, Tracking, WhatsApp, Patient Portal, Queue ---
  authRegister: Joi.object({
    name: Joi.string().trim().min(2).max(120).required(),
    email: Joi.string().trim().email().max(255).required(),
    password: Joi.string().min(6).max(128).required(),
    gender: Joi.string().valid('male', 'female', 'other', 'Male', 'Female', 'Other').optional().allow('', null),
    organization_name: Joi.string().trim().max(255).optional().allow('', null),
    mobile_number: Joi.string().trim().max(20).optional().allow('', null),
    clinic_name: Joi.string().trim().max(255).optional().allow('', null),
    clinic_address: Joi.string().trim().max(500).optional().allow('', null),
    clinic_phone: Joi.string().trim().max(20).optional().allow('', null),
    target_plan_type: Joi.string().valid('single', 'multiple').optional().allow('', null),
    target_billing_cycle: Joi.string().valid('monthly', 'yearly').optional().allow('', null),
    role: Joi.string().max(32).optional().allow('', null),
    clinic_id: Joi.any().optional(),
    captchaToken: Joi.string().trim().max(2048).optional().allow('', null),
    cf_turnstile_token: Joi.string().trim().max(2048).optional().allow('', null),
    _hp: Joi.string().max(255).optional().allow('', null),
  }),

  authLogin: Joi.object({
    email: Joi.string().trim().email().max(255).required(),
    password: Joi.string().min(1).max(128).required(),
  }),

  authOAuthExchange: Joi.object({
    code: Joi.string().trim().min(16).max(128).required(),
  }),

  authForgotPassword: Joi.object({
    email: Joi.string().trim().email().max(255).required(),
  }),

  authResetPassword: Joi.object({
    token: Joi.string().trim().min(16).max(256).required(),
    newPassword: Joi.string().min(6).max(128).required(),
  }),

  authUpgradePlan: Joi.object({
    planType: Joi.string().valid('single', 'multiple').required(),
    billingCycle: Joi.string().valid('monthly', 'yearly').required(),
    extraDoctors: Joi.number().integer().min(0).max(500).optional().default(0),
    amountPaid: Joi.number().min(0).optional(),
    isAddSlotsMode: Joi.boolean().optional().default(false),
    addedSlots: Joi.number().integer().min(0).max(500).optional().default(0),
    razorpay_order_id: Joi.string().trim().max(120).optional().allow('', null),
    razorpay_payment_id: Joi.string().trim().max(120).optional().allow('', null),
    razorpay_signature: Joi.string().trim().max(256).optional().allow('', null),
    payment_id: Joi.string().trim().max(120).optional().allow('', null),
    payment_method: Joi.string().trim().max(64).optional().allow('', null),
    payment_email: Joi.string().trim().max(255).optional().allow('', null),
    payment_contact: Joi.string().trim().max(30).optional().allow('', null),
    selectedDoctors: Joi.array().items(Joi.number().integer().positive()).optional().allow(null),
    doctorIdToReactivate: Joi.number().integer().positive().optional().allow(null),
  }),

  authPaymentFailure: Joi.object({
    planType: Joi.string().trim().max(64).optional().allow('', null),
    billingCycle: Joi.string().trim().max(32).optional().allow('', null),
    amount: Joi.number().min(0).optional().allow(null),
    reason: Joi.string().trim().max(500).optional().allow('', null),
    payment_id: Joi.string().trim().max(120).optional().allow('', null),
    order_id: Joi.string().trim().max(120).optional().allow('', null),
  }),

  staffRegister: Joi.object({
    name: Joi.string().trim().min(2).max(120).required(),
    email: Joi.string().trim().email().max(255).required(),
    password: Joi.string().min(6).max(128).required(),
    confirmPassword: Joi.string().max(128).optional().allow('', null),
    gender: Joi.string().valid('male', 'female', 'other', 'Male', 'Female', 'Other').optional().allow('', null),
    mobile_number: Joi.string().trim().max(20).optional().allow('', null),
    role: Joi.string().valid('doctor', 'receptionist').optional().allow('', null),
  }),

  staffUpdate: Joi.object({
    name: Joi.string().trim().min(2).max(120).optional(),
    email: Joi.string().trim().email().max(255).optional(),
    gender: Joi.string().valid('male', 'female', 'other', 'Male', 'Female', 'Other').optional().allow('', null),
    mobile_number: Joi.string().trim().max(20).optional().allow('', null),
  }).min(1),

  staffToggleStatus: Joi.object({
    status: Joi.string().valid('active', 'inactive').required(),
  }),

  paymentCreateOrder: Joi.object({
    plan: Joi.string().valid('single_monthly', 'single_annually', 'multi_monthly', 'multi_annually').required(),
  }),

  paymentDynamicOrder: Joi.object({
    planType: Joi.string().valid('single', 'multiple').required(),
    billingCycle: Joi.string().valid('monthly', 'yearly').required(),
    extraDoctors: Joi.number().integer().min(0).max(500).optional().default(0),
    isAddSlotsMode: Joi.boolean().optional().default(false),
    addedSlots: Joi.number().integer().min(0).max(500).optional().default(0),
  }),

  paymentVerify: Joi.object({
    razorpay_order_id: Joi.string().trim().min(5).max(120).required(),
    razorpay_payment_id: Joi.string().trim().min(5).max(120).required(),
    razorpay_signature: Joi.string().trim().min(10).max(256).required(),
  }),

  subscriptionCalculateUpgrade: Joi.object({
    newPlan: Joi.string().valid('SINGLE_DOCTOR_MONTHLY', 'SINGLE_DOCTOR_YEARLY', 'MULTI_DOCTOR_MONTHLY', 'MULTI_DOCTOR_YEARLY').required(),
  }),

  subscriptionProcessUpgrade: Joi.object({
    newPlan: Joi.string().valid('SINGLE_DOCTOR_MONTHLY', 'SINGLE_DOCTOR_YEARLY', 'MULTI_DOCTOR_MONTHLY', 'MULTI_DOCTOR_YEARLY').required(),
    razorpay_order_id: Joi.string().trim().max(120).optional().allow('', null),
    razorpay_payment_id: Joi.string().trim().max(120).optional().allow('', null),
    razorpay_signature: Joi.string().trim().max(256).optional().allow('', null),
  }),

  subscriptionAddDoctor: Joi.object({
    count: Joi.number().integer().min(1).max(100).default(1),
    razorpay_order_id: Joi.string().trim().min(5).max(120).required(),
    razorpay_payment_id: Joi.string().trim().min(5).max(120).required(),
    razorpay_signature: Joi.string().trim().min(10).max(256).required(),
  }),

  subscriptionProcessRenewal: Joi.object({
    razorpay_order_id: Joi.string().trim().min(5).max(120).required(),
    razorpay_payment_id: Joi.string().trim().min(5).max(120).required(),
    razorpay_signature: Joi.string().trim().min(10).max(256).required(),
  }),

  subscriptionAutoRenew: Joi.object({
    autoRenew: Joi.boolean().required(),
  }),

  demoBook: Joi.object({
    fullName: Joi.string().trim().min(2).max(120).required(),
    email: Joi.string().trim().email().max(255).required(),
    company: Joi.string().trim().min(2).max(255).required(),
    companySize: Joi.string().trim().max(64).optional().allow('', null),
    phone: Joi.string().trim().max(20).optional().allow('', null),
    message: Joi.string().trim().max(2000).optional().allow('', null),
    captchaToken: Joi.string().trim().max(2048).optional().allow('', null),
    cf_turnstile_token: Joi.string().trim().max(2048).optional().allow('', null),
    _hp: Joi.string().max(255).optional().allow('', null),
  }),

  feedbackSubmit: Joi.object({
    rating: Joi.number().integer().min(0).max(5).optional().allow(null),
    category: Joi.string().trim().max(100).optional().allow('', null),
    message: Joi.string().trim().min(1).max(2000).required(),
  }),

  trackingEvent: Joi.object({
    event: Joi.string().trim().min(1).max(100).required(),
    event_id: Joi.string().trim().max(128).optional().allow('', null),
    user: Joi.object({
      email: Joi.string().trim().max(255).optional().allow('', null),
      phone: Joi.string().trim().max(30).optional().allow('', null),
      name: Joi.string().trim().max(120).optional().allow('', null),
    }).optional().default({}),
    custom_data: Joi.object().unknown(true).optional().default({}),
    page: Joi.object({
      url: Joi.string().trim().max(1000).optional().allow('', null),
    }).optional().default({}),
    fbp: Joi.string().trim().max(255).optional().allow('', null),
    fbc: Joi.string().trim().max(255).optional().allow('', null),
    consent_given: Joi.boolean().optional(),
  }),

  whatsappTest: Joi.object({
    test_phone: Joi.string().trim().min(6).max(25).required(),
  }),

  whatsappSendText: Joi.object({
    to: Joi.string().trim().min(6).max(25).required(),
    message: Joi.string().trim().min(1).max(4096).required(),
  }),

  whatsappSendReminder: Joi.object({
    to: Joi.string().trim().min(6).max(25).required(),
    patient_name: Joi.string().trim().min(1).max(120).required(),
    clinic_name: Joi.string().trim().min(1).max(255).required(),
  }),

  whatsappSendDocument: Joi.object({
    to: Joi.string().trim().min(6).max(25).required(),
    document_url: Joi.string().trim().uri().max(1000).required(),
    filename: Joi.string().trim().min(1).max(255).required(),
    caption: Joi.string().trim().max(1024).optional().allow('', null),
  }),

  whatsappSendPrescription: Joi.object({
    to: Joi.string().trim().min(6).max(25).required(),
    patient_name: Joi.string().trim().min(1).max(120).required(),
    clinic_name: Joi.string().trim().min(1).max(255).required(),
    doctor_name: Joi.string().trim().min(1).max(120).required(),
    prescription_url: Joi.string().trim().uri().max(1000).optional().allow('', null),
  }),

  whatsappTriggerBirthday: Joi.object({}).default({}),

  portalCheck: Joi.object({
    identifier: Joi.string().trim().min(3).max(255).required(),
  }),

  portalSendOtp: Joi.object({
    identifier: Joi.string().trim().min(3).max(255).required(),
    captchaToken: Joi.string().trim().max(2048).optional().allow('', null),
    cf_turnstile_token: Joi.string().trim().max(2048).optional().allow('', null),
    _hp: Joi.string().max(255).optional().allow('', null),
  }),

  portalVerifyOtp: Joi.object({
    identifier: Joi.string().trim().min(3).max(255).required(),
    otp: Joi.string().trim().min(4).max(12).required(),
  }),

  portalLoginPassword: Joi.object({
    identifier: Joi.string().trim().min(3).max(255).required(),
    password: Joi.string().min(1).max(128).required(),
  }),

  portalSetPassword: Joi.object({
    password: Joi.string().min(6).max(128).required(),
    patientCode: Joi.string().trim().max(50).optional().allow('', null),
  }),

  queueVerify: Joi.object({
    phone: Joi.string().trim().min(7).max(20).required(),
    clinic_id: Joi.number().integer().positive().optional(),
    clinicId: Joi.number().integer().positive().optional(),
  }).or('clinic_id', 'clinicId'),

  queueUpdateStatus: Joi.object({
    status: Joi.string().valid('in', 'in progress', 'hold', 'completed', 'cancelled', 'scheduled').required(),
  }),

  patientVitalStatus: Joi.object({
    vital_status: Joi.string().valid('normal', 'urgent', 'critical').required(),
  }),

  clinicDeleteAccount: Joi.object({
    password: Joi.string().min(1).max(128).required(),
    confirmation: Joi.string().valid('DELETE CLINIC').required(),
    reason: Joi.string().trim().max(500).optional().allow('', null),
  }),
};

const validatePatient = (req, res, next) => {
  const schema = (req.method === 'POST')
    ? schemas.patient.fork(['gender'], (s) => s.required().messages({
      'any.required': 'Gender is compulsory for patient registration',
      'string.empty': 'Gender is compulsory for patient registration'
    }))
    : schemas.patient;
  return validate(schema)(req, res, next);
};

module.exports = {
  validate,
  validatePatient,
  validateConsultation: validate(schemas.consultation),
  validateConsultationQuery: validate(schemas.consultationQuery, 'query'),
  schemas
};

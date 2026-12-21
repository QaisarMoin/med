const { generateClinicPublicToken } = require('./publicToken.util');

const clinicColumns = [
  'id',
  'name',
  'logo',
  'header_image',
  'footer_image',
  'watermark_image',
  'bill_header_image',
  'bill_header_mode',
  'bill_header_height',
  'address',
  'city',
  'state',
  'pincode',
  'country',
  'phone',
  'email',
  'website',
  'doctor_id',
  'opening_time',
  'closing_time',
  'working_days',
  'appointment_duration',
  'consultation_fees',
  'prescription_template',
  'primary_color',
  'secondary_color',
  'prescription_timing_slots',
  'sidebar_heading',
  'sidebar_points',
  'preprinted_sidebar_position',
  'preprinted_header_height',
  'preprinted_footer_height',
  'show_self_reg_qr_on_rx',
  'show_history_portal_qr_on_rx',
  'email_notifications_enabled',
  'whatsapp_notifications_enabled',
  'plan_type',
  'billing_cycle',
  'subscription_status',
  'trial_start_date',
  'trial_end_date',
  'subscription_end_date',
  'extra_doctors',
  'auto_renew',
  'target_plan_type',
  'target_billing_cycle',
  'last_payment_amount',
  'last_payment_date',
  'created_at',
  'updated_at',
  "IF(email_password IS NOT NULL AND email_password != '', 1, 0) AS has_email_password",
];

const SAFE_CLINIC_COLUMNS = clinicColumns.join(', ');

const SENSITIVE_CLINIC_FIELDS = [
  'card_holder_name',
  'card_number',
  'card_expiry',
  'card_cvv',
  'email_password',
];

const sanitizeClinicObject = (clinic) => {
  if (!clinic || typeof clinic !== 'object') return clinic;
  const safe = { ...clinic };
  const hasEmailPassword = Boolean(safe.has_email_password) || Boolean(safe.email_password);
  for (const field of SENSITIVE_CLINIC_FIELDS) {
    delete safe[field];
  }
  safe.has_email_password = hasEmailPassword;
  if (safe.id && (process.env.ENCRYPTION_KEY || process.env.JWT_SECRET)) {
    safe.public_token = generateClinicPublicToken(safe.id);
  }
  return safe;
};

module.exports = {
  SAFE_CLINIC_COLUMNS,
  SENSITIVE_CLINIC_FIELDS,
  sanitizeClinicObject,
};

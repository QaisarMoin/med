/**
 * WhatsApp Business Cloud API Service (FINAL - CORRECTED)
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const moment = require('moment-timezone');
const { CLINIC_TIMEZONE } = require('../utils/clinicDate.util');
const { maskPhone, safeErrorMeta } = require('../utils/logRedactor.util');

const WA_API_BASE = 'https://graph.facebook.com/v21.0';
const PRESCRIPTION_UPLOAD_ROOT = path.resolve(__dirname, '../uploads/prescriptions');

/* ---------------------------------- */
/* CONFIG */
/* ---------------------------------- */

const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

const isConfigured = () => Boolean(ACCESS_TOKEN && PHONE_NUMBER_ID);

const getHeaders = () => ({
  Authorization: `Bearer ${ACCESS_TOKEN}`,
  'Content-Type': 'application/json',
});

/* ---------------------------------- */
/* HELPERS */
/* ---------------------------------- */

const normalizePhone = (phone) => {
  if (!phone) throw new Error('Phone number is required');

  let cleaned = String(phone).replace(/\D/g, '');

  if (cleaned.length === 11 && cleaned.startsWith('0')) {
    cleaned = cleaned.slice(1);
  }

  if (cleaned.length === 10) {
    cleaned = '91' + cleaned;
  }

  if (!cleaned.startsWith('91') || cleaned.length !== 12) {
    throw new Error(`Invalid phone number: ${phone}`);
  }

  return cleaned;
};

/* ---------------------------------- */
/* CORE FUNCTION */
/* ---------------------------------- */

const sendMessage = async (payload) => {
  if (!isConfigured()) {
    throw new Error('WhatsApp credentials missing in .env');
  }

  const url = `${WA_API_BASE}/${PHONE_NUMBER_ID}/messages`;

  try {
    const { data } = await axios.post(url, payload, {
      headers: getHeaders(),
      timeout: 15000,
    });

    return data;
  } catch (err) {
    const metaError = err?.response?.data?.error;
    if (metaError?.code === 190 || metaError?.message?.includes('access token') || metaError?.message?.includes('Session has expired')) {
      err.isWhatsAppTokenExpired = true;
      err.message = 'WhatsApp authentication token has expired. Please contact support or reconfigure WhatsApp integration.';
    } else if (metaError?.message) {
      err.message = `WhatsApp API Error: ${metaError.message}`;
    }
    console.error('❌ WhatsApp API Error:', {
      ...safeErrorMeta(err),
      upstreamType: metaError?.type,
    });
    throw err;
  }
};

/* ---------------------------------- */
/* MESSAGE TYPES */
/* ---------------------------------- */

const sendTextMessage = async (to, body) => {
  const phone = normalizePhone(to);

  return sendMessage({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'text',
    text: {
      preview_url: false,
      body,
    },
  });
};

const sendDocumentMessage = async (to, documentUrlOrId, filename, caption = '', isId = false) => {
  const phone = normalizePhone(to);

  return sendMessage({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'document',
    document: isId ? {
      id: documentUrlOrId,
      filename,
      caption,
    } : {
      link: documentUrlOrId,
      filename,
      caption,
    },
  });
};

const sendTemplateMessage = async (to, templateName, components = [], languageCode = 'en') => {
  const phone = normalizePhone(to);

  return sendMessage({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'template',
    template: {
      name: templateName,

      // 🔥 IMPORTANT: match EXACT Meta language
      language: { code: languageCode || 'en' },

      ...(components?.length && { components }),
    },
  });
};

/* ---------------------------------- */
/* BUSINESS USE CASES */
/* ---------------------------------- */

// 🔥 FINAL REMINDER FUNCTION
// const sendWaitingReminder = async (to, patientName, clinicName) => {
//   const components = [
//     {
//       type: 'header',
//       parameters: [
//         {
//           type: 'text',
//           text: clinicName, // {{drname}}
//         },
//       ],
//     },
//     {
//       type: 'body',
//       parameters: [
//         {
//           type: 'text',
//           text: patientName, // {{name}}
//         },
//       ],
//     },
//   ];

//   return sendTemplateMessage(to, 'reminder', components);
// };
const sendWaitingReminder = async (to, patientName, clinicName) => {
  const components = [
    {
      type: 'header',
      parameters: [
        {
          type: 'text',
          text: clinicName,           // Maps → {{drname}} in header
          parameter_name: 'drname',
        },
      ],
    },
    {
      type: 'body',
      parameters: [
        {
          type: 'text',
          text: patientName,          // Maps → {{name}} in body
          parameter_name: 'name',
        },
      ],
    },
  ];

  return sendTemplateMessage(to, 'reminder', components);
};

/* ---------------------------------- */
/* OTHER FUNCTIONS (UNCHANGED) */
/* ---------------------------------- */

// Uses the Meta-approved 'reminder' template (only template available)
// Header → {{drname}} = Clinic Name, Body → {{name}} = Patient Name
const sendStatusChangeNotification = async (to, patientName, clinicName, status) => {
  // Both status changes & waiting reminders use the same 'reminder' template
  const components = [
    {
      type: 'header',
      parameters: [
        {
          type: 'text',
          text: clinicName,
          parameter_name: 'drname',
        },
      ],
    },
    {
      type: 'body',
      parameters: [
        {
          type: 'text',
          text: patientName,
          parameter_name: 'name',
        },
      ],
    },
  ];

  return sendTemplateMessage(to, 'reminder', components);
};

const uploadMedia = async (filePath, mimeType = 'application/pdf') => {
  if (!isConfigured()) throw new Error('WhatsApp credentials missing');

  const resolvedFile = path.resolve(String(filePath || ''));
  if (!resolvedFile.startsWith(PRESCRIPTION_UPLOAD_ROOT + path.sep)) {
    throw new Error('Invalid local media file path');
  }
  
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('file', fs.createReadStream(filePath));
  form.append('type', mimeType);

  const url = `${WA_API_BASE}/${PHONE_NUMBER_ID}/media`;

  try {
    const { data } = await axios.post(url, form, {
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        ...form.getHeaders()
      },
      timeout: 30000,
    });
    return data.id; // Returns the media ID generated by Meta
  } catch (err) {
    const metaError = err?.response?.data?.error;
    if (metaError?.code === 190 || metaError?.message?.includes('access token') || metaError?.message?.includes('Session has expired')) {
      err.isWhatsAppTokenExpired = true;
      err.message = 'WhatsApp authentication token has expired. Please contact support or reconfigure WhatsApp integration.';
    } else if (metaError?.message) {
      err.message = `WhatsApp Media Upload Error: ${metaError.message}`;
    }
    console.error('WhatsApp Media Upload Error:', err?.response?.data || err.message);
    throw err;
  }
};

const sendPrescriptionNotification = async (
  to,
  patientName,
  clinicName,
  doctorName,
  filePath
) => {
  // 1. Upload media locally to WhatsApp API to securely bypassing localhost
  let mediaId;
  try {
    mediaId = await uploadMedia(filePath, 'application/pdf');
    console.log(`[NOTIFY] 📎 Successfully uploaded media to WhatsApp, ID: ${mediaId}`);
  } catch(e) {
    console.warn(`[NOTIFY] ⚠️ Failed to upload media locally to WA.`);
    throw e;
  }

  // 2. Inject the Media ID inside the newly activated Template Header alongside Body parameters
  const components = [
    {
      type: 'header',
      parameters: [
        {
          type: 'document',
          document: {
            id: mediaId,
            filename: `Prescription_${String(patientName || 'Patient').trim().replace(/\s+/g, '_')}.pdf`,
          },
        },
      ],
    },
    {
      type: 'body',
      parameters: [
        { type: 'text', text: String(patientName) }, // {{1}}
        { type: 'text', text: String(clinicName) },  // {{2}}
        { type: 'text', text: String(clinicName) },  // {{3}}
        { type: 'text', text: String(patientName) }, // {{4}}
        { type: 'text', text: String(clinicName) },  // {{5}}
        { type: 'text', text: String(clinicName) },  // {{6}}
      ],
    },
  ];

  // 3. Send the unified Template + PDF Message
  let templateRes;
  try {
    templateRes = await sendTemplateMessage(to, 'consultation_completed', components);
    console.log(`[NOTIFY] ✅ Template dispatched perfectly with Document Header attached!`);
  } catch (tpErr) {
    console.error(`[NOTIFY] ❌ Template WhatsApp FAILED:`, tpErr?.response?.data || tpErr.message);
    throw tpErr;
  }

  return templateRes;
};

const testConnection = async (phone) => {
  return sendTextMessage(phone, '✅ WhatsApp working!');
};

const sendPatientStatusUpdate = async (to, patientName, clinicName, status) => {
  if(status == "in") status = "waiting";
  const components = [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: String(patientName) }, // {{1}}
        { type: 'text', text: String(clinicName) },  // {{2}}
        { type: 'text', text: String(status) },      // {{3}}
        { type: 'text', text: String(clinicName) },  // {{4}}
        { type: 'text', text: String(patientName) }, // {{5}}
        { type: 'text', text: String(clinicName) },  // {{6}}
        { type: 'text', text: String(status) },      // {{7}}
        { type: 'text', text: String(clinicName) },  // {{8}}
      ],
    },
  ];

  return sendTemplateMessage(to, 'patient_status_update', components);
};

/**
 * Send Happy Birthday wish to pediatric neurology clinic patients.
 * Uses Meta template 'pediatric_birthday_wish' (Hindi).
 * 
 * Meta WhatsApp Template Text (Hindi / देवनागरी):
 * -------------------------------------------------------------------------------------
 * 🎉🎂 जन्मदिन की हार्दिक शुभकामनाएं, {patient_name}! 🎂🎉
 * आज का दिन बहुत खास है — आप {age} साल के हो गए! 🥳✨
 * {clinic_name} परिवार की तरफ से आपको दिल से ढेर सारी शुभकामनाएं! आप हमेशा ऐसे ही स्वस्थ, खुश और ऊर्जावान बने रहें — यही हमारी सबसे बड़ी दुआ है। 💙
 * ज़िंदगी के इस नए अध्याय की बहुत-बहुत बधाई। आप और आपके अपने इस खास दिन को खूब प्यार और खुशियों के साथ मनाएं! 🎈
 * जन्मदिन की एक बार फिर हार्दिक शुभकामनाएं! 🌟
 * — टीम {clinic_name} ❤️
 * -------------------------------------------------------------------------------------
 */
const sendPediatricBirthdayWish = async (to, patientName, age, clinicName) => {
  const cleanName = String(patientName || 'Child').trim();
  const cleanAge = String(age || '1').trim();
  const cleanClinic = String(clinicName || 'Clinic').trim();

  const components = [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: cleanName, parameter_name: 'patient_name' },
        { type: 'text', text: cleanAge, parameter_name: 'age' },
        { type: 'text', text: cleanClinic, parameter_name: 'clinic_name' },
        { type: 'text', text: cleanClinic, parameter_name: 'team_clinic_name' },
      ],
    },
  ];

  // Send strictly via Meta approved template 'pediatric_birthday_wish' (no fallback)
  // Template language defaults to 'hi' (Hindi). Can be overridden via WHATSAPP_BIRTHDAY_TEMPLATE_LANG in .env
  const langCode = process.env.WHATSAPP_BIRTHDAY_TEMPLATE_LANG || 'hi';
  const res = await sendTemplateMessage(to, 'pediatric_birthday_wish', components, langCode);
  return { success: true, method: 'template', response: res };
};

/**
 * Helper to format date cleanly for WhatsApp templates (e.g., '05 Nov 2026')
 */
const formatDisplayDate = (dateVal) => {
  if (!dateVal) return '';
  try {
    const m = moment(dateVal).tz(CLINIC_TIMEZONE);
    if (!m.isValid()) return String(dateVal);
    return m.format('DD MMM YYYY');
  } catch (e) {
    return String(dateVal);
  }
};

/**
 * Send Appointment Confirmation via WhatsApp using template 'appointment_confirmed'.
 * Meta Template Variables:
 * {{1}} - Patient Name
 * {{2}} - Clinic Name
 * {{3}} - Appointment Date
 * {{4}} - Clinic Name (Sign-off)
 * 
 * Crash-safe: Handles unapproved template error gracefully without breaking system.
 */
const sendAppointmentConfirmation = async (to, patientName, clinicName, appointmentDate) => {
  try {
    const formattedDate = formatDisplayDate(appointmentDate);
    const cleanPatient = String(patientName || 'Patient').trim();
    const cleanClinic = String(clinicName || 'Clinic').trim();

    const components = [
      {
        type: 'body',
        parameters: [
          { type: 'text', text: cleanPatient, parameter_name: 'patient_name' },
          { type: 'text', text: cleanClinic, parameter_name: 'clinic_name' },
          { type: 'text', text: formattedDate, parameter_name: 'appointment_date' },
          { type: 'text', text: cleanClinic, parameter_name: 'team_clinic_name' },
        ],
      },
    ];

    return await sendTemplateMessage(to, 'appointment_confirmed', components);
  } catch (err) {
    const metaError = err?.response?.data?.error;
    const isTemplateNotApproved =
      metaError?.code === 132001 ||
      metaError?.code === 100 ||
      metaError?.message?.includes('does not exist') ||
      metaError?.message?.includes('not approved') ||
      metaError?.error_subcode === 2388040;

    console.error(`[WHATSAPP] ❌ Appointment confirmation WhatsApp failed for ${maskPhone(to)}:`, {
      channel: 'WhatsApp',
      recipient: maskPhone(to),
      template: 'appointment_confirmed',
      status: isTemplateNotApproved ? 'PENDING_META_APPROVAL' : 'FAILED',
      reason: isTemplateNotApproved
        ? 'Template "appointment_confirmed" is not yet approved in Meta WhatsApp Manager'
        : (metaError?.message || err.message),
      errorCode: metaError?.code,
    });
    throw err;
  }
};

/**
 * Send Follow-Up Visit Reminder via WhatsApp.
 * Tries dedicated Meta template 'follow_up_reminder' first; if not yet approved in Meta,
 * automatically falls back to the approved 'reminder' template (same as sendWaitingReminder).
 */
const sendFollowUpReminder = async (to, patientName, clinicName, followUpDate) => {
  const cleanPatient = String(patientName || 'Patient').trim();
  const cleanClinic = String(clinicName || 'Clinic').trim();
  const formattedDate = formatDisplayDate(followUpDate) || String(followUpDate || '');

  const components = [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: cleanPatient, parameter_name: 'patient_name' },
        { type: 'text', text: cleanClinic, parameter_name: 'clinic_name' },
        { type: 'text', text: formattedDate, parameter_name: 'follow_up_date' },
      ],
    },
  ];

  try {
    return await sendTemplateMessage(to, 'follow_up_reminder', components);
  } catch (err) {
    const metaError = err?.response?.data?.error;
    const isTemplateNotApproved =
      metaError?.code === 132001 ||
      metaError?.code === 100 ||
      metaError?.error_subcode === 2388040 ||
      /does not exist|not approved/i.test(metaError?.message || err.message || '');

    if (isTemplateNotApproved) {
      console.warn(`[WHATSAPP] ⚠️ Template "follow_up_reminder" not approved/found in Meta. Falling back to approved "reminder" template for ${maskPhone(to)}.`);
      return await sendWaitingReminder(to, cleanPatient, cleanClinic);
    }

    throw err;
  }
};

/* ---------------------------------- */
/* EXPORTS */
/* ---------------------------------- */

module.exports = {
  sendTextMessage,
  sendDocumentMessage,
  sendTemplateMessage,
  sendWaitingReminder,
  sendFollowUpReminder,
  sendStatusChangeNotification,
  sendPrescriptionNotification,
  sendPatientStatusUpdate,
  sendPediatricBirthdayWish,
  sendAppointmentConfirmation,
  testConnection,
  normalizePhone,
  isConfigured,
};
/**
 * WhatsApp Controller
 * Handles WhatsApp messaging actions from authenticated clinic users
 */

const whatsappService = require('../services/whatsapp.service');
const birthdayWishService = require('../services/birthdayWish.service');
const { createResponse } = require('../utils/response.util');
const { validateSafeHttpsUrl } = require('../utils/ssrfGuard.util');

// ─── Test Connection ──────────────────────────────────────────────────────────
const testConnection = async (req, res) => {
  try {
    const { test_phone } = req.body;

    if (!test_phone) {
      return res.status(400).json(
        createResponse(false, null, 'test_phone is required', 400)
      );
    }

    if (!whatsappService.isConfigured()) {
      return res.status(400).json(
        createResponse(false, null, 'WhatsApp is not configured. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to your .env file.', 400)
      );
    }

    const result = await whatsappService.testConnection(test_phone);
    return res.status(200).json(
      createResponse(true, result, 'Test message sent successfully! Check your WhatsApp.')
    );
  } catch (error) {
    console.error('WhatsApp test connection error:', error?.response?.data || error.message);
    const errMessage = error?.response?.data?.error?.message || error.message || 'Failed to send test message';
    return res.status(500).json(createResponse(false, null, errMessage, 500));
  }
};

// ─── Get Connection Status ────────────────────────────────────────────────────
const getStatus = async (req, res) => {
  try {
    const configured = whatsappService.isConfigured();
    return res.status(200).json(
      createResponse(true, { configured }, configured ? 'WhatsApp is configured' : 'WhatsApp is not configured')
    );
  } catch (error) {
    console.error('WhatsApp getStatus error:', error.message);
    return res.status(500).json(createResponse(false, null, error.message || 'Failed to get status', 500));
  }
};

// ─── Send Text Message ────────────────────────────────────────────────────────
const sendText = async (req, res) => {
  try {
    if (!whatsappService.isConfigured()) {
      return res.status(400).json(
        createResponse(false, null, 'WhatsApp is not configured', 400)
      );
    }

    const { to, message } = req.body;
    if (!to || !message) {
      return res.status(400).json(
        createResponse(false, null, 'to and message are required', 400)
      );
    }

    const result = await whatsappService.sendTextMessage(to, message);
    return res.status(200).json(createResponse(true, result, 'Message sent successfully'));
  } catch (error) {
    console.error('WhatsApp sendText error:', error?.response?.data || error.message);
    const errMessage = error?.response?.data?.error?.message || error.message || 'Failed to send message';
    return res.status(500).json(createResponse(false, null, errMessage, 500));
  }
};

// ─── Send Consultation Reminder ───────────────────────────────────────────────
const sendReminder = async (req, res) => {
  try {
    if (!whatsappService.isConfigured()) {
      return res.status(400).json(
        createResponse(false, null, 'WhatsApp is not configured', 400)
      );
    }

    const { to, patient_name, clinic_name } = req.body;
    if (!to || !patient_name || !clinic_name) {
      return res.status(400).json(
        createResponse(false, null, 'to, patient_name, and clinic_name are required', 400)
      );
    }

    const result = await whatsappService.sendWaitingReminder(to, patient_name, clinic_name);
    return res.status(200).json(createResponse(true, result, 'Reminder sent successfully'));
  } catch (error) {
    console.error('WhatsApp sendReminder error:', error?.response?.data || error.message);
    const errMessage = error?.response?.data?.error?.message || error.message || 'Failed to send reminder';
    return res.status(500).json(createResponse(false, null, errMessage, 500));
  }
};

// ─── Send Document/PDF ────────────────────────────────────────────────────────
const sendDocument = async (req, res) => {
  try {
    if (!whatsappService.isConfigured()) {
      return res.status(400).json(
        createResponse(false, null, 'WhatsApp is not configured', 400)
      );
    }

    const { to, document_url, filename, caption } = req.body;
    if (!to || !document_url || !filename) {
      return res.status(400).json(
        createResponse(false, null, 'to, document_url, and filename are required', 400)
      );
    }

    const safeUrl = await validateSafeHttpsUrl(document_url);
    const result = await whatsappService.sendDocumentMessage(to, safeUrl.toString(), filename, caption || '');
    return res.status(200).json(createResponse(true, result, 'Document sent successfully'));
  } catch (error) {
    console.error('WhatsApp sendDocument error:', error?.response?.data?.error?.message || error.message);
    const status = error.statusCode || 500;
    const errMessage = status === 400 ? error.message : 'Failed to send document';
    return res.status(status).json(createResponse(false, null, errMessage, status));
  }
};

// ─── Send Prescription ─────────────────────────────────────────────────────────
const sendPrescription = async (req, res) => {
  try {
    if (!whatsappService.isConfigured()) {
      return res.status(400).json(
        createResponse(false, null, 'WhatsApp is not configured', 400)
      );
    }

    const { to, patient_name, clinic_name, doctor_name, prescription_url } = req.body;
    if (!to || !patient_name || !clinic_name || !doctor_name || !prescription_url) {
      return res.status(400).json(
        createResponse(false, null, 'to, patient_name, clinic_name, doctor_name, and prescription_url are required', 400)
      );
    }

    const safeUrl = await validateSafeHttpsUrl(prescription_url);
    const safeFilename = `Prescription_${String(patient_name).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const result = await whatsappService.sendDocumentMessage(
      to,
      safeUrl.toString(),
      safeFilename,
      `Prescription from ${clinic_name} (${doctor_name})`
    );
    return res.status(200).json(createResponse(true, result, 'Prescription sent successfully'));
  } catch (error) {
    console.error('WhatsApp sendPrescription error:', error?.response?.data?.error?.message || error.message);
    const status = error.statusCode || 500;
    const errMessage = status === 400 ? error.message : 'Failed to send prescription';
    return res.status(status).json(createResponse(false, null, errMessage, status));
  }
};

// ─── Get Today's Birthday Patients (Preview) ───────────────────────────────────
const getTodayBirthdayPatients = async (req, res) => {
  try {
    // Scope strictly to authenticated user's own clinic (prevents cross-tenant IDOR)
    const clinicId = req.user?.clinic_id;
    if (!clinicId) {
      return res.status(403).json(createResponse(false, null, 'No clinic associated with this account', 403));
    }

    const patients = await birthdayWishService.getEligibleBirthdayPatients(clinicId);
    return res.status(200).json(
      createResponse(true, patients, `Found ${patients.length} birthday patient(s) today`)
    );
  } catch (error) {
    console.error('getTodayBirthdayPatients error:', error.message);
    return res.status(500).json(createResponse(false, null, error.message || 'Failed to get birthday patients', 500));
  }
};

// ─── Trigger Birthday Wishes Job (On-Demand / Test) ───────────────────────────
const triggerBirthdayWishes = async (req, res) => {
  try {
    // Scope strictly to authenticated user's own clinic (prevents cross-tenant IDOR)
    const clinicId = req.user?.clinic_id;
    if (!clinicId) {
      return res.status(403).json(createResponse(false, null, 'No clinic associated with this account', 403));
    }

    const results = await birthdayWishService.sendDailyBirthdayWishes(clinicId);
    return res.status(200).json(
      createResponse(true, results, `Birthday wishes dispatched. Sent: ${results.sent}, Skipped: ${results.skipped}, Failed: ${results.failed}`)
    );
  } catch (error) {
    console.error('triggerBirthdayWishes error:', error.message);
    return res.status(500).json(createResponse(false, null, error.message || 'Failed to trigger birthday wishes', 500));
  }
};

module.exports = {
  testConnection,
  getStatus,
  sendText,
  sendReminder,
  sendDocument,
  sendPrescription,
  getTodayBirthdayPatients,
  triggerBirthdayWishes,
};
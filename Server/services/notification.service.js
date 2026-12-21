'use strict';

const whatsappService = require('./whatsapp.service');
const mailerService = require('./mailer.service');
const { executeQuery } = require('../config/db');
const { decrypt } = require('../utils/encryption.util');
const { maskPhone, maskEmail, safeErrorMeta } = require('../utils/logRedactor.util');

/**
 * Fetches live clinic-wise notification channel toggles from the database.
 * Fail-open: returns { email: true, whatsapp: true } if clinicId is missing,
 * values are null/undefined, or the DB query fails.
 * @param {string|number} clinicId - The ID of the clinic
 * @returns {Promise<{ email: boolean, whatsapp: boolean }>}
 */
const getClinicNotificationSettings = async (clinicId) => {
  const defaults = { email: true, whatsapp: true };
  if (!clinicId) return defaults;

  try {
    const rows = await executeQuery(
      'SELECT email_notifications_enabled, whatsapp_notifications_enabled FROM clinics WHERE id = ?',
      [clinicId]
    );
    if (!rows || rows.length === 0) return defaults;

    const row = rows[0];
    return {
      email: row.email_notifications_enabled === null || row.email_notifications_enabled === undefined
        ? true
        : Boolean(Number(row.email_notifications_enabled)),
      whatsapp: row.whatsapp_notifications_enabled === null || row.whatsapp_notifications_enabled === undefined
        ? true
        : Boolean(Number(row.whatsapp_notifications_enabled))
    };
  } catch (err) {
    console.error(`[NOTIFY] ⚠️ Failed to load notification settings for clinic ${clinicId} (defaulting ON):`, err.message);
    return defaults;
  }
};

/**
 * Sends a status update notification via WhatsApp and Email.
 * @param {string|number} patientId - The ID of the patient
 * @param {string|number} clinicId - The ID of the clinic
 * @param {string} status - The new status (e.g., 'in', 'hold', 'completed', 'cancelled')
 * @param {Array} attachments - Optional attachments for the email
 */
const sendStatusUpdateNotification = async (patientId, clinicId, status, attachments = []) => {
  // Do not send notifications for 'in progress'
  if (status === 'in progress') return;

  try {
    const settings = await getClinicNotificationSettings(clinicId);
    if (!settings.whatsapp && !settings.email) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: whatsapp)`);
      console.log(`Notification skipped (disabled by clinic ${clinicId}: email)`);
      return;
    }

    // 1. Fetch patient and clinic info in parallel
    const [patRes, clRes] = await Promise.all([
      executeQuery('SELECT name, phone FROM patients WHERE id = ? AND is_deleted = 0', [patientId]),
      executeQuery('SELECT name FROM clinics WHERE id = ?', [clinicId])
    ]);

    const patient = patRes[0];
    const clinic = clRes[0];

    if (!patient || !clinic) {
      console.warn(`[NOTIFY] ⚠️  Patient or Clinic not found for ID: ${patientId}/${clinicId}. Skipping.`);
      return;
    }

    const decryptedPhone = decrypt(patient.phone);
    const decryptedName = decrypt(patient.name);

    // 2. Deliver via WhatsApp (if enabled and phone provided)
    if (!settings.whatsapp) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: whatsapp)`);
    } else if (decryptedPhone) {
      try {
        await whatsappService.sendPatientStatusUpdate(decryptedPhone, decryptedName, clinic.name, status);
        console.log(`[NOTIFY] ✅ WhatsApp Status Update (${status}) dispatched for patient #${patientId} (${maskPhone(decryptedPhone)})`);
      } catch (waErr) {
        console.error(`[NOTIFY] ❌ WhatsApp FAILED | Patient #${patientId} | Phone: "${maskPhone(decryptedPhone)}" | Status: "${status}" | Channel: WhatsApp | Error:`, waErr?.response?.data?.error?.message || waErr.message);
      }
    }

    // 3. Deliver via Email (if enabled)
    if (!settings.email) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: email)`);
    } else {
      try {
        const emailSent = await mailerService.sendStatusChangeEmail(patientId, clinicId, status, attachments);
        if (emailSent) {
          console.log(`[NOTIFY] ✅ Email Status Update (${status}) dispatched for patient ID ${patientId}`);
        } else {
          console.log(`[NOTIFY] ℹ️ Email Status Update (${status}) skipped for patient ID ${patientId} (SMTP unconfigured or patient has no email)`);
        }
      } catch (mailErr) {
        console.error(`[NOTIFY] ❌ Email FAILED | Patient ID: ${patientId} | Status: "${status}" | Channel: Email | Error:`, mailErr.message);
      }
    }

  } catch (error) {
    console.error('[NOTIFY] ❌ Failed to trigger status notifications:', error.message);
  }
};

/**
 * Sends booking confirmation via WhatsApp and Email for future-dated appointments.
 * Crash-safe: failures in WhatsApp or Email are caught independently and never throw.
 * @param {object} patient - Patient object (with name, phone, email, clinic_id, doctor_id)
 * @param {string|Date} appointmentDate - The scheduled appointment date
 */
const sendAppointmentConfirmation = async (patient, appointmentDate) => {
  try {
    if (!patient) return;

    const clinicId = patient.clinic_id;
    const settings = await getClinicNotificationSettings(clinicId);
    if (!settings.whatsapp && !settings.email) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: whatsapp)`);
      console.log(`Notification skipped (disabled by clinic ${clinicId}: email)`);
      return;
    }

    const [clinicResult, doctorResult] = await Promise.all([
      clinicId ? executeQuery('SELECT name, email, email_password FROM clinics WHERE id = ?', [clinicId]) : Promise.resolve([]),
      patient.doctor_id ? executeQuery('SELECT name, email FROM users WHERE id = ?', [patient.doctor_id]) : Promise.resolve([])
    ]);

    const clinic = clinicResult[0] || { name: 'Clinic' };
    const doctor = doctorResult[0] || null;

    const patientName = decrypt(patient.name) || 'Patient';
    const patientPhone = decrypt(patient.phone) || null;
    const patientEmail = decrypt(patient.email) || null;
    const clinicName = clinic.name || 'Clinic';
    const doctorName = doctor?.name || null;
    const apptDate = appointmentDate || patient.appointment_date;

    const patientIdLabel = patient.id ? `#${patient.id}` : 'new';

    // 1. Channel: WhatsApp (Independent try/catch)
    if (!settings.whatsapp) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: whatsapp)`);
    } else if (patientPhone) {
      try {
        await whatsappService.sendAppointmentConfirmation(patientPhone, patientName, clinicName, apptDate);
        console.log(`[NOTIFY] ✅ WhatsApp confirmation sent | Patient: ${patientIdLabel} | Phone: "${maskPhone(patientPhone)}"`);
      } catch (waErr) {
        console.error(`[NOTIFY] ❌ WhatsApp FAILED | Patient: ${patientIdLabel} | Phone: "${maskPhone(patientPhone)}" | Channel: WhatsApp | Error:`, waErr?.response?.data?.error?.message || waErr.message);
      }
    } else {
      console.log(`[NOTIFY] ℹ️ WhatsApp confirmation skipped for patient ${patientIdLabel}: No phone number provided.`);
    }

    // 2. Channel: Email (Independent try/catch - runs even if WhatsApp failed)
    if (!settings.email) {
      console.log(`Notification skipped (disabled by clinic ${clinicId}: email)`);
    } else if (patientEmail) {
      try {
        const emailSent = await mailerService.sendAppointmentConfirmationEmail(patientEmail, patientName, clinic, apptDate, doctorName);
        if (emailSent) {
          console.log(`[NOTIFY] ✅ Email confirmation sent | Patient: ${patientIdLabel} | Email: "${maskEmail(patientEmail)}"`);
        } else {
          console.log(`[NOTIFY] ℹ️ Email confirmation skipped for patient ${patientIdLabel} (SMTP credentials missing or placeholder)`);
        }
      } catch (mailErr) {
        console.error(`[NOTIFY] ❌ Email FAILED | Patient: ${patientIdLabel} | Email: "${maskEmail(patientEmail)}" | Channel: Email | Error:`, mailErr.message);
      }
    } else {
      console.log(`[NOTIFY] ℹ️ Email confirmation skipped for patient ${patientIdLabel}: No email provided.`);
    }

  } catch (error) {
    console.error('[NOTIFY] ❌ Unexpected error in sendAppointmentConfirmation:', error.message);
  }
};

/**
 * Sends registration welcome emails to patient and doctor.
 * @param {object} patient - The patient object
 */
const sendRegistrationNotifications = async (patient) => {
  try {
    const settings = await getClinicNotificationSettings(patient?.clinic_id);
    if (!settings.email) {
      console.log(`Notification skipped (disabled by clinic ${patient?.clinic_id}: email)`);
      return;
    }

    // If patient is scheduled for a future date, appointment confirmation email already sent to patient;
    // suppress duplicate welcome email for patient but keep notifying the assigned doctor.
    const isScheduled = patient.status === 'scheduled';
    const patientForWelcome = isScheduled ? { ...patient, email: null } : patient;

    const [clinicResult, doctorResult] = await Promise.all([
      executeQuery('SELECT name, email, email_password FROM clinics WHERE id = ?', [patient.clinic_id]),
      patient.doctor_id ? executeQuery('SELECT email FROM users WHERE id = ?', [patient.doctor_id]) : Promise.resolve([])
    ]);
    
    const clinic = clinicResult[0];
    const doctorEmail = doctorResult[0]?.email || null;

    if (clinic) {
      await mailerService.sendRegistrationEmails(patientForWelcome, doctorEmail, clinic);
    }
  } catch (err) {
    console.error('[NOTIFY] ❌ Failed to send registration emails:', safeErrorMeta(err));
  }
};

module.exports = {
  getClinicNotificationSettings,
  sendStatusUpdateNotification,
  sendAppointmentConfirmation,
  sendRegistrationNotifications
};

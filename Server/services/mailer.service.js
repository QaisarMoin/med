const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { executeQuery } = require('../config/db');
const fs = require('fs');
const path = require('path');
const { decrypt } = require('../utils/encryption.util');
const moment = require('moment-timezone');
const { CLINIC_TIMEZONE } = require('../utils/clinicDate.util');
const { maskEmail, safeErrorMeta } = require('../utils/logRedactor.util');


// Cache for nodemailer transporters to avoid creating them on every request
const transporters = new Map();

/**
 * Get or create a transporter for a specific clinic or system SMTP
 */
const getTransporter = (options = {}) => {
  const email = options.email || process.env.SMTP_EMAIL;
  const password = options.password || process.env.SMTP_PASS;
  
  let host = options.host;
  let port = Number(options.port || (options.host ? 465 : process.env.SMTP_PORT || 465));

  if (!host) {
    if (email && email.toLowerCase().endsWith('@gmail.com')) {
      host = 'smtp.gmail.com';
      port = 465;
    } else {
      host = process.env.SMTP_HOST || 'mail.medbrainix.com';
      port = Number(process.env.SMTP_PORT || 465);
    }
  }

  const secure = port === 465; // 465 = true, 587 = false
  const passFingerprint = password
    ? crypto.createHash('sha256').update(String(password)).digest('hex').slice(0, 12)
    : 'none';

  const cacheKey = `${email}:${host}:${port}:${secure}:${passFingerprint}`;
  
  if (transporters.has(cacheKey)) return transporters.get(cacheKey);

  const transporterOptions = {
    host: host,
    port: port,
    secure: secure,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    auth: {
      user: email,
      pass: password,
    },
    tls: {
      rejectUnauthorized: false
    }
  };

  const transporter = nodemailer.createTransport(transporterOptions);
  transporters.set(cacheKey, transporter);
  return transporter;
};

/**
 * Sends mail with automatic fallback to central system SMTP if clinic credentials fail
 */
const sendMailWithFallback = async (transporter, mailOptions, clinicName, hasClinicCredentials) => {
  try {
    return await transporter.sendMail(mailOptions);
  } catch (err) {
    const isAuthError = err.code === 'EAUTH' || 
                        err.responseCode === 535 || 
                        err.message?.includes('535') || 
                        err.message?.includes('Invalid login') || 
                        err.message?.includes('BadCredentials');
    if (hasClinicCredentials && isAuthError) {
      const sysEmail = process.env.SMTP_EMAIL;
      const sysPass = process.env.SMTP_PASS;
      const sysIsPlaceholder =
        !sysEmail ||
        !sysPass ||
        sysEmail.includes('your_system_smtp') ||
        sysPass.includes('your_16_char');
      if (sysIsPlaceholder) {
        throw err;
      }
      console.warn(`[MAILER] ⚠️ Clinic SMTP auth failed for "${clinicName}": ${err.message}. Automatically falling back to central SMTP.`);
      const fallbackTransporter = getTransporter({
        email: sysEmail,
        password: sysPass,
        host: process.env.SMTP_HOST || 'mail.medbrainix.com',
        port: Number(process.env.SMTP_PORT || 465)
      });
      const fallbackOptions = {
        ...mailOptions,
        from: `"${clinicName}" <${sysEmail}>`,
        replyTo: mailOptions.from
      };
      const result = await fallbackTransporter.sendMail(fallbackOptions);
      console.log(`[MAILER] ✅ Email successfully delivered to ${maskEmail(mailOptions.to)} via central SMTP fallback!`);
      return result;
    }
    throw err;
  }
};

/**
 * Resolves clinic SMTP credentials (consistently decrypting clinic.email_password)
 * and falls back to central .env SMTP when clinic credentials are not configured.
 */
const resolveClinicSmtpCredentials = (clinic) => {
  const clinicEmail = clinic?.email ? String(clinic.email).trim() : '';
  const clinicPassword = clinic?.email_password ? decrypt(clinic.email_password) : '';
  const hasClinicCredentials = Boolean(clinicEmail && clinicPassword);
  const senderEmail = hasClinicCredentials ? clinicEmail : process.env.SMTP_EMAIL;
  const senderPass = hasClinicCredentials ? clinicPassword : process.env.SMTP_PASS;
  const isPlaceholder =
    !senderEmail ||
    !senderPass ||
    senderEmail.includes('your_system_smtp') ||
    senderPass.includes('your_16_char');
  return {
    hasClinicCredentials,
    senderEmail,
    senderPass,
    isPlaceholder,
  };
};

/**
 * Sends a welcome/registration email to the patient and a notification to the assigned doctor.
 */
const sendRegistrationEmails = async (patient, doctorEmail, clinic) => {
  try {
    const { name: patientName, email: patientEmail } = patient;
    const { name: clinicName } = clinic;
    const { hasClinicCredentials, senderEmail, senderPass, isPlaceholder } = resolveClinicSmtpCredentials(clinic);

    if (!senderEmail || !senderPass || isPlaceholder) {
      console.warn(`⚠️ Registration email skipped for clinic "${clinicName}": ${isPlaceholder ? 'Placeholder credentials detected in .env' : 'No credentials provided'}.`);
      return false;
    }

    // Create or get a dynamic transporter using the resolved credentials
    const transporter = getTransporter({
      email: senderEmail,
      password: senderPass
    });

    const fromString = `"${clinicName}" <${senderEmail}>`;
    const promises = [];

    // 1. Send Email to the Patient (if they provided an email)
    if (patientEmail) {
      const patientMailOptions = {
        from: fromString,
        to: patientEmail,
        subject: `✅ Welcome to ${clinicName} - Registration Confirmed`,
        html: `
          <!DOCTYPE html>
          <html>
          <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
          <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;padding:40px 16px;">
              <tr><td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border-radius:24px;overflow:hidden;box-shadow:0 12px 50px rgba(0,0,0,0.12);">
                  <!-- Header -->
                  <tr>
                    <td style="background:linear-gradient(135deg,#6366f1 0%,#8b5cf6 100%);padding:44px 40px 36px;text-align:center;">
                      <div style="font-size:52px;margin-bottom:14px;line-height:1;">🏥</div>
                      <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:800;letter-spacing:-0.5px;">${clinicName}</h1>
                      <p style="margin:8px 0 0;color:rgba(255,255,255,0.75);font-size:13px;letter-spacing:0.5px;text-transform:uppercase;">Healthcare Management System</p>
                    </td>
                  </tr>
                  <!-- Badge -->
                  <tr>
                    <td style="background:#ffffff;text-align:center;padding:0;">
                      <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
                        <tr>
                          <td style="background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;padding:10px 32px;border-radius:0 0 20px 20px;font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">
                            ✅ &nbsp; Registration Confirmed
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <!-- Body -->
                  <tr>
                    <td style="background:#ffffff;padding:36px 44px 28px;">
                      <p style="margin:0 0 4px;font-size:14px;color:#9ca3af;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Dear Patient</p>
                      <h2 style="margin:0 0 20px;font-size:22px;color:#111827;font-weight:700;">${patientName}</h2>
                      <p style="font-size:15px;color:#374151;line-height:1.75;margin:0 0 24px;">
                        We're delighted to welcome you to <strong>${clinicName}</strong>. Your consultation has been <strong style="color:#6366f1;">successfully registered</strong> and you have been added to the queue.
                      </p>
                      <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:28px;">
                        <tr>
                          <td style="background:#f5f3ff;border:1px solid rgba(99,102,241,0.2);border-left:4px solid #6366f1;border-radius:12px;padding:20px 22px;">
                            <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#6366f1;text-transform:uppercase;letter-spacing:0.5px;">📋 &nbsp; What's Next?</p>
                            <p style="margin:0;font-size:14px;color:#4b5563;line-height:1.6;">Your assigned doctor has been notified. Please come prepared with any relevant medical records and attend at your scheduled time.</p>
                          </td>
                        </tr>
                      </table>
                      <hr style="border:none;border-top:1px solid #e5e7eb;margin:0 0 24px;">
                      <p style="font-size:13px;color:#9ca3af;margin:0;line-height:1.6;">If you have any questions, please contact <strong>${clinicName}</strong> directly.</p>
                    </td>
                  </tr>
                  <!-- Footer -->
                  <tr>
                    <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:28px 44px;text-align:center;">
                      <p style="margin:0 0 2px;font-size:13px;color:#9ca3af;">This is an automated notification from</p>
                      <p style="margin:0 0 16px;font-size:15px;font-weight:700;color:#6366f1;">${clinicName} Care System</p>
                      <p style="margin:0;font-size:11px;color:#d1d5db;">Please do not reply to this automated email.</p>
                    </td>
                  </tr>
                </table>
              </td></tr>
            </table>
          </body>
          </html>
        `
      };
      
      promises.push(sendMailWithFallback(transporter, patientMailOptions, clinicName, hasClinicCredentials));
    }

    // 2. Send Notification to the Doctor (if they have an email)
    if (doctorEmail) {
      const doctorMailOptions = {
        from: fromString,
        to: doctorEmail,
        subject: `New Patient Registered: ${patientName}`,
        html: `
          <!DOCTYPE html>
          <html>
          <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
          <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;padding:40px 16px;">
              <tr><td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border-radius:24px;overflow:hidden;box-shadow:0 12px 50px rgba(0,0,0,0.12);">
                  <tr>
                    <td style="background:linear-gradient(135deg,#6366f1 0%,#8b5cf6 100%);padding:44px 40px 36px;text-align:center;">
                      <div style="font-size:52px;margin-bottom:14px;line-height:1;">👨‍⚕️</div>
                      <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:800;">${clinicName}</h1>
                      <p style="margin:8px 0 0;color:rgba(255,255,255,0.75);font-size:13px;letter-spacing:0.5px;text-transform:uppercase;">Doctor Notification</p>
                    </td>
                  </tr>
                  <tr>
                    <td style="background:#ffffff;padding:36px 44px 28px;">
                      <p style="font-size:16px;color:#374151;margin:0 0 16px;">Hello Doctor,</p>
                      <p style="font-size:15px;color:#6b7280;line-height:1.75;margin:0 0 20px;">A new patient has been registered at <strong>${clinicName}</strong> and assigned to you.</p>
                      <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:28px;">
                        <tr>
                          <td style="background:#f5f3ff;border-left:4px solid #6366f1;border-radius:12px;padding:20px 22px;">
                            <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#6366f1;">👤 Patient Name</p>
                            <p style="margin:0;font-size:18px;font-weight:700;color:#111827;">${patientName}</p>
                            <p style="margin:6px 0 0;font-size:13px;color:#9ca3af;">Added to waiting queue</p>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:28px 44px;text-align:center;">
                      <p style="margin:0 0 2px;font-size:13px;color:#9ca3af;">This is an automated notification from</p>
                      <p style="margin:0;font-size:15px;font-weight:700;color:#6366f1;">${clinicName} Automated System</p>
                    </td>
                  </tr>
                </table>
              </td></tr>
            </table>
          </body>
          </html>
        `
      };

      promises.push(sendMailWithFallback(transporter, doctorMailOptions, clinicName, hasClinicCredentials));
    }

    if (promises.length === 0) {
      return false;
    }

    const results = await Promise.allSettled(promises);
    results.forEach((res, idx) => {
      if (res.status === 'rejected') {
        console.error(`❌ Registration email [${idx}] failed:`, safeErrorMeta(res.reason));
      }
    });
    const anySent = results.some((res) => res.status === 'fulfilled');
    if (anySent) {
      console.log(`✅ Registration email process completed for clinic "${clinicName}" via ${hasClinicCredentials ? 'clinic SMTP' : 'central SMTP'}.`);
    }
    return anySent;
  } catch (error) {
    console.error('❌ Error sending registration emails via Nodemailer:', safeErrorMeta(error));
    return false;
  }
};

/**
 * Returns a beautiful, status-specific HTML email template.
 * Color themes per status:
 *   completed → Green  (#10b981)
 *   in        → Blue   (#3b82f6 / #6366f1)
 *   hold      → Amber  (#f59e0b)
 *   cancelled → Red    (#ef4444)
 */
const buildStatusEmailTemplate = (patientName, clinicName, newStatus) => {
  const statusConfig = {
    completed: {
      gradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
      accentColor: '#10b981',
      badgeBg: '#ecfdf5',
      borderColor: '#10b981',
      icon: '✅',
      headerIcon: '🎉',
      badge: 'Consultation Completed',
      message: `We're happy to inform you that your consultation at <strong>${clinicName}</strong> has been successfully <strong style="color:#10b981;">completed</strong>.`,
      info: "We hope you feel better soon! Please follow your doctor's prescribed instructions carefully.",
      infoIcon: '💊',
      infoTitle: 'Follow-Up Reminder',
      infoBody: 'Take your prescribed medications on time and attend any follow-up appointments scheduled by your doctor.',
      subject: `✅ Your Consultation is Complete - ${clinicName}`
    },
    in: {
      gradient: 'linear-gradient(135deg, #3b82f6 0%, #6366f1 100%)',
      accentColor: '#3b82f6',
      badgeBg: '#eff6ff',
      borderColor: '#3b82f6',
      icon: '🔔',
      headerIcon: '🏥',
      badge: "Now In Queue",
      message: `Great news! You have been placed in the <strong style="color:#3b82f6;">active waiting queue</strong> at <strong>${clinicName}</strong>.`,
      info: 'Please remain nearby and wait for the receptionist or doctor to call your name.',
      infoIcon: '⏳',
      infoTitle: 'What to Expect',
      infoBody: 'The doctor will see you as soon as possible. Please keep your phone handy and stay in the waiting area.',
      subject: `🔔 You're in the Queue - ${clinicName}`
    },
    hold: {
      gradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
      accentColor: '#d97706',
      badgeBg: '#fffbeb',
      borderColor: '#f59e0b',
      icon: '⏸️',
      headerIcon: '⏸️',
      badge: 'Consultation On Hold',
      message: `Your consultation at <strong>${clinicName}</strong> has been temporarily placed <strong style="color:#d97706;">on hold</strong>.`,
      info: 'This is usually a temporary status. Please speak to the receptionist for further details.',
      infoIcon: '📞',
      infoTitle: 'Action Required',
      infoBody: 'Please contact the clinic reception desk to get more information about your hold status and next steps.',
      subject: `⏸️ Consultation On Hold - ${clinicName}`
    },
    cancelled: {
      gradient: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
      accentColor: '#ef4444',
      badgeBg: '#fef2f2',
      borderColor: '#ef4444',
      icon: '❌',
      headerIcon: '❌',
      badge: 'Consultation Cancelled',
      message: `We regret to inform you that your consultation at <strong>${clinicName}</strong> has been <strong style="color:#ef4444;">cancelled</strong>.`,
      info: 'If this cancellation was unexpected or made in error, please contact the clinic immediately.',
      infoIcon: '📋',
      infoTitle: 'Need to Reschedule?',
      infoBody: 'Contact the clinic reception to reschedule your appointment or to clarify the cancellation reason.',
      subject: `❌ Consultation Cancelled - ${clinicName}`
    }
  };

  const c = statusConfig[newStatus];
  if (!c) return null;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${c.badge} - ${clinicName}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;padding:40px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border-radius:24px;overflow:hidden;box-shadow:0 12px 50px rgba(0,0,0,0.12);">

        <!-- ===== HEADER ===== -->
        <tr>
          <td style="background:${c.gradient};padding:44px 40px 36px;text-align:center;">
            <div style="font-size:52px;margin-bottom:14px;line-height:1;">${c.headerIcon}</div>
            <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:800;letter-spacing:-0.5px;">${clinicName}</h1>
            <p style="margin:8px 0 0;color:rgba(255,255,255,0.75);font-size:13px;letter-spacing:0.5px;text-transform:uppercase;">Healthcare Management System</p>
          </td>
        </tr>

        <!-- ===== STATUS BADGE ===== -->
        <tr>
          <td style="background:#ffffff;text-align:center;padding:0;">
            <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
              <tr>
                <td style="background:${c.gradient};color:#ffffff;padding:10px 32px;border-radius:0 0 20px 20px;font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">
                  ${c.icon} &nbsp; ${c.badge}
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- ===== MAIN BODY ===== -->
        <tr>
          <td style="background:#ffffff;padding:36px 44px 28px;">
            <p style="margin:0 0 4px;font-size:14px;color:#9ca3af;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Dear Patient</p>
            <h2 style="margin:0 0 20px;font-size:22px;color:#111827;font-weight:700;">${patientName}</h2>
            <p style="font-size:15px;color:#374151;line-height:1.75;margin:0 0 16px;">${c.message}</p>
            <p style="font-size:15px;color:#6b7280;line-height:1.75;margin:0 0 28px;">${c.info}</p>

            <!-- Info Box -->
            <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:28px;">
              <tr>
                <td style="background:${c.badgeBg};border:1px solid ${c.borderColor}33;border-left:4px solid ${c.borderColor};border-radius:12px;padding:20px 22px;">
                  <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:${c.accentColor};text-transform:uppercase;letter-spacing:0.5px;">
                    ${c.infoIcon} &nbsp; ${c.infoTitle}
                  </p>
                  <p style="margin:0;font-size:14px;color:#4b5563;line-height:1.6;">${c.infoBody}</p>
                </td>
              </tr>
            </table>

            <hr style="border:none;border-top:1px solid #e5e7eb;margin:0 0 24px;">
            <p style="font-size:13px;color:#9ca3af;margin:0;line-height:1.6;">
              If you have any concerns or questions, please contact <strong>${clinicName}</strong> directly.
            </p>
          </td>
        </tr>

        <!-- ===== FOOTER ===== -->
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:28px 44px;text-align:center;">
            <p style="margin:0 0 2px;font-size:13px;color:#9ca3af;">This is an automated notification from</p>
            <p style="margin:0 0 16px;font-size:15px;font-weight:700;color:${c.accentColor};">${clinicName} Care System</p>
            <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
              <tr>
                <td style="border:2px solid ${c.accentColor};border-radius:50px;padding:6px 20px;">
                  <span style="font-size:12px;color:${c.accentColor};font-weight:600;">${c.icon} &nbsp; ${c.badge}</span>
                </td>
              </tr>
            </table>
            <p style="margin:16px 0 0;font-size:11px;color:#d1d5db;">Please do not reply to this automated email.</p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { html, subject: c.subject };
};

/**
 * Sends a status update email to the patient dynamically based on their new queue state.
 * 
 * @param {Number} patientId - The ID of the patient
 * @param {Number} clinicId - The ID of the clinic
 * @param {String} newStatus - The new status ('in', 'completed', 'hold', 'cancelled', 'in progress')
 * @param {Array} attachments - Optional list of attachments for nodemailer
 */
const sendStatusChangeEmail = async (patientId, clinicId, newStatus, attachments = []) => {
  // Do not send emails for 'in progress'
  if (newStatus === 'in progress') return false;

  try {
    const patients = await executeQuery('SELECT name, email, doctor_id FROM patients WHERE id = ? AND is_deleted = 0', [patientId]);
    if (!patients.length) {
      console.warn(`⚠️ Patient with ID ${patientId} not found. Skipping email.`);
      return false;
    }
    const patient = { ...patients[0] };
    patient.name = decrypt(patient.name);
    patient.email = decrypt(patient.email);

    // NOTE: Auto-attach removed — filename now includes timestamp (rx-{id}-{timestamp}.pdf)
    // Prescription PDF is explicitly passed via 'attachments' param from deliverPrescription()

    if (!patient.email) {
      console.warn(`⚠️ Patient (ID ${patientId}) has no email address. Skipping email.`);
      return false;
    }

    const clinics = await executeQuery('SELECT name, email, email_password FROM clinics WHERE id = ?', [clinicId]);
    if (!clinics.length) {
      console.warn(`⚠️ Clinic with ID ${clinicId} not found. Skipping email.`);
      return false;
    }
    const clinic = clinics[0];
    const { hasClinicCredentials, senderEmail, senderPass, isPlaceholder } = resolveClinicSmtpCredentials(clinic);

    if (!senderEmail || !senderPass || isPlaceholder) {
      console.warn(`⚠️ SMTP delivery skipped for "${clinic.name}": ${isPlaceholder ? 'Placeholder credentials detected in .env' : 'No credentials provided'}.`);
      console.warn(`   👉 Please set SMTP_EMAIL and SMTP_PASS in Server/.env or Clinic Profile.`);
      return false;
    }

    const transporter = getTransporter({
      email: senderEmail,
      password: senderPass
    });

    const fromString = `"${clinic.name}" <${senderEmail}>`;

    const template = buildStatusEmailTemplate(patient.name, clinic.name, newStatus);
    if (!template) return false; // Unhandled status

    const mailOptions = {
      from: fromString,
      to: patient.email,
      subject: template.subject,
      html: template.html,
      attachments: attachments // Add attachments support
    };

    await sendMailWithFallback(transporter, mailOptions, clinic.name, hasClinicCredentials);
    console.log(`✅ Status email ('${newStatus}') sent for patient ID ${patientId} (clinic ID ${clinicId}).`);
    return true;

  } catch (error) {
    console.error(`❌ Error sending status email ('${newStatus}') via Nodemailer:`, safeErrorMeta(error));
    return false;
  }
};

/**
 * Send a reminder email to a patient who has been waiting for > 2 hours
 */
const sendWaitingReminderEmail = async (patientId, clinicId) => {
  try {
    const patients = await executeQuery(
      'SELECT name, email FROM patients WHERE id = ? AND is_deleted = 0',
      [patientId]
    );
    if (patients.length === 0 || !patients[0].email) return false;

    const patient = { ...patients[0] };
    patient.name = decrypt(patient.name);
    patient.email = decrypt(patient.email);

    const clinics = await executeQuery(
      'SELECT name, email, email_password FROM clinics WHERE id = ?',
      [clinicId]
    );
    if (clinics.length === 0) return false;
    const clinic = clinics[0];
    const { hasClinicCredentials, senderEmail, senderPass, isPlaceholder } = resolveClinicSmtpCredentials(clinic);

    if (!senderEmail || !senderPass || isPlaceholder) {
      return false;
    }

    const transporter = getTransporter({
      email: senderEmail,
      password: senderPass
    });

    const mailOptions = {
      from: `"${clinic.name}" <${senderEmail}>`,
      to: patient.email,
      subject: `🕒 Update on your consultation at ${clinic.name}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #eee; padding: 20px; border-radius: 10px;">
          <h2 style="color: #2c3e50;">Still Waiting? We Apologize!</h2>
          <p>Hello <strong>${patient.name}</strong>,</p>
          <p>We noticed you've been in our waiting list for over 2 hours at <strong>${clinic.name}</strong>. We sincerely apologize for the delay.</p>
          <p>Your consultation is still active in our queue. We are working hard to get to you as soon as possible.</p>
          <div style="background: #fff8e1; border-left: 5px solid #ffc107; padding: 15px; margin: 20px 0;">
            <strong>Status:</strong> Waiting in Queue
          </div>
          <p>Please stay nearby or feel free to check with the receptionist for an estimated time.</p>
          <p>Thank you for your patience and cooperation.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="font-size: 12px; color: #777;">Sent via MedBrainix Automated Support</p>
        </div>
      `,
    };

    await sendMailWithFallback(transporter, mailOptions, clinic.name, hasClinicCredentials);
    return true;
  } catch (err) {
    console.error('Error sending waiting reminder email:', safeErrorMeta(err));
    return false;
  }
};

/**
 * Send a follow-up visit reminder email 1 day before the scheduled follow-up date
 */
const sendFollowUpReminderEmail = async (patientId, clinicId, followUpDate) => {
  try {
    const patients = await executeQuery(
      'SELECT name, email FROM patients WHERE id = ? AND is_deleted = 0',
      [patientId]
    );
    if (patients.length === 0 || !patients[0].email) return false;

    const patient = { ...patients[0] };
    patient.name = decrypt(patient.name);
    patient.email = decrypt(patient.email);
    if (!patient.email) return false;

    const clinics = await executeQuery(
      'SELECT name, email, email_password FROM clinics WHERE id = ?',
      [clinicId]
    );
    if (clinics.length === 0) return false;
    const clinic = clinics[0];
    const { hasClinicCredentials, senderEmail, senderPass, isPlaceholder } = resolveClinicSmtpCredentials(clinic);

    if (!senderEmail || !senderPass || isPlaceholder) {
      return false;
    }

    const transporter = getTransporter({
      email: senderEmail,
      password: senderPass
    });

    const formattedDate = formatAppointmentDate(followUpDate) || String(followUpDate || '');
    const mailOptions = {
      from: `"${clinic.name}" <${senderEmail}>`,
      to: patient.email,
      subject: `📅 Follow-Up Visit Reminder (${formattedDate}) - ${clinic.name}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #eee; padding: 20px; border-radius: 10px;">
          <h2 style="color: #4f46e5;">Follow-Up Visit Reminder</h2>
          <p>Hello <strong>${patient.name || 'Patient'}</strong>,</p>
          <p>This is a friendly reminder from <strong>${clinic.name}</strong> that your scheduled follow-up consultation is tomorrow.</p>
          <div style="background: #eef2ff; border-left: 5px solid #4f46e5; padding: 15px; margin: 20px 0;">
            <strong>Follow-Up Date:</strong> ${formattedDate}
          </div>
          <p>Please carry your previous prescription and any recommended lab reports when you visit the clinic.</p>
          <p>Wishing you good health!</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="font-size: 12px; color: #777;">Sent via MedBrainix Automated Follow-Up Support</p>
        </div>
      `,
    };

    await sendMailWithFallback(transporter, mailOptions, clinic.name, hasClinicCredentials);
    return true;
  } catch (err) {
    console.error('Error sending follow-up reminder email:', safeErrorMeta(err));
    return false;
  }
};

/**
 * Send an email notification when a new demo is booked on landing page.
 * Sends details to admin/team and a confirmation email to the lead.
 */
const sendDemoLeadEmail = async (demoData) => {
  try {
    const { fullName, email: leadEmail, company, companySize, message } = demoData;

    const senderEmail = process.env.SMTP_EMAIL;
    const senderPass = process.env.SMTP_PASS;

    const isPlaceholder = (!senderEmail || !senderPass || senderEmail.includes('your_system_smtp') || senderPass.includes('your_16_char'));

    if (isPlaceholder) {
      console.warn(`⚠️ Demo Lead email skipped: Set valid SMTP_EMAIL and SMTP_PASS in Server/.env.`);
      return false;
    }

    const transporter = getTransporter({
      email: senderEmail,
      password: senderPass
    });

    // Dynamically read fresh .env file from disk to ensure live recipients are always up-to-date
    let demoNotificationEnv = process.env.DEMO_NOTIFICATION_EMAIL;
    try {
      const dotenvObj = require('dotenv');
      const envPath = path.join(__dirname, '../.env');
      if (fs.existsSync(envPath)) {
        const parsedEnv = dotenvObj.parse(fs.readFileSync(envPath));
        if (parsedEnv.DEMO_NOTIFICATION_EMAIL) {
          demoNotificationEnv = parsedEnv.DEMO_NOTIFICATION_EMAIL;
        }
      }
    } catch (e) {}

    const rawRecipients = demoNotificationEnv || process.env.ADMIN_EMAIL || senderEmail;
    const recipientList = Array.from(new Set(rawRecipients.split(',').map(e => e.trim()).filter(Boolean)));
    if (recipientList.length === 0) recipientList.push(senderEmail);

    const submissionTime = moment().tz(CLINIC_TIMEZONE).format('MM/DD/YYYY, hh:mm:ss A');

    // HTML Template for Admin/Team Lead Notification
    const adminHtml = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="UTF-8"></head>
      <body style="font-family: Arial, sans-serif; background-color: #f4f6f8; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.08);">
          <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); padding: 25px; text-align: center; color: white;">
            <h2 style="margin: 0; font-size: 22px;">🎉 New Demo Lead Received!</h2>
            <p style="margin: 5px 0 0 0; opacity: 0.9; font-size: 14px;">MedBrainix Landing Page Submission</p>
          </div>
          <div style="padding: 25px;">
            <table style="width: 100%; border-collapse: collapse; font-size: 15px;">
              <tr>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; font-weight: bold; color: #4a5568; width: 35%;">Full Name:</td>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; color: #1a202c;">${fullName}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; font-weight: bold; color: #4a5568;">Email Address:</td>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; color: #1a202c;"><a href="mailto:${leadEmail}" style="color: #4f46e5; text-decoration: none;">${leadEmail}</a></td>
              </tr>
              <tr>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; font-weight: bold; color: #4a5568;">Clinic / Company:</td>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; color: #1a202c;">${company || 'Not Provided'}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; font-weight: bold; color: #4a5568;">Team Size:</td>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; color: #1a202c;">${companySize || 'Not Provided'}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; font-weight: bold; color: #4a5568;">Submission Date:</td>
                <td style="padding: 10px 0; border-bottom: 1px solid #edf2f7; color: #1a202c;">${submissionTime} (IST)</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #4a5568; vertical-align: top;">Message:</td>
                <td style="padding: 10px 0; color: #1a202c; white-space: pre-wrap;">${message || 'No additional message provided.'}</td>
              </tr>
            </table>
          </div>
          <div style="background: #f8fafc; padding: 15px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
            Sent by MedBrainix Automated Lead System
          </div>
        </div>
      </body>
      </html>
    `;

    // 1. Team Notification Email (using Array of strings for 'to', exactly like working monitor script)
    const adminMailOptions = {
      from: senderEmail,
      to: recipientList,
      subject: `🚨 New Demo Request: ${fullName} (${company || 'N/A'})`,
      html: adminHtml
    };

    // 2. Confirmation Email to the Lead
    const leadMailOptions = {
      from: senderEmail,
      to: leadEmail,
      subject: `Thank you for booking a demo with MedBrainix!`,
      html: `
        <!DOCTYPE html>
        <html>
        <head><meta charset="UTF-8"></head>
        <body style="font-family: Arial, sans-serif; background-color: #f4f6f8; margin: 0; padding: 20px;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.08);">
            <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); padding: 30px; text-align: center; color: white;">
              <h2 style="margin: 0; font-size: 24px;">Thank You, ${fullName}!</h2>
              <p style="margin: 8px 0 0 0; opacity: 0.9; font-size: 15px;">We've received your request for a MedBrainix demo.</p>
            </div>
            <div style="padding: 30px; color: #334155; line-height: 1.6;">
              <p style="font-size: 16px; margin-top: 0;">Hi <strong>${fullName}</strong>,</p>
              <p>Thank you for reaching out to us. Our team is excited to show you how MedBrainix can transform your clinical workflow!</p>
              <p>One of our product specialists will reach out to you shortly at <strong>${leadEmail}</strong> to schedule a convenient time for your personalized walk-through.</p>
              <div style="background: #f1f5f9; border-left: 4px solid #4f46e5; padding: 15px; margin: 20px 0; border-radius: 0 8px 8px 0;">
                <strong>Request Summary:</strong><br/>
                Clinic/Company: ${company || 'N/A'}<br/>
                Team Size: ${companySize || 'N/A'}
              </div>
              <p style="margin-bottom: 0;">Best regards,<br/><strong>The MedBrainix Team</strong></p>
            </div>
            <div style="background: #f8fafc; padding: 15px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
              © ${new Date().getFullYear()} MedBrainix. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `
    };

    // Send team notification email and lead confirmation email
    const results = await Promise.allSettled([
      transporter.sendMail(adminMailOptions),
      transporter.sendMail(leadMailOptions)
    ]);

    if (results[0].status === 'fulfilled') {
      console.log(`✅ Demo lead email sent to ${recipientList.length} team recipient(s). MessageId:`, results[0].value.messageId);
    } else {
      console.error('❌ Failed to send team demo lead email:', safeErrorMeta(results[0].reason));
    }

    if (results[1].status === 'fulfilled') {
      console.log(`✅ Demo confirmation email sent to lead (${maskEmail(leadEmail)}). MessageId:`, results[1].value.messageId);
    } else {
      console.error('❌ Failed to send lead confirmation email:', safeErrorMeta(results[1].reason));
    }

    return true;
  } catch (err) {
    console.error('Error in sendDemoLeadEmail service:', safeErrorMeta(err));
    return false;
  }
};

/**
 * Format date for Appointment Confirmation Email
 */
const formatAppointmentDate = (dateVal) => {
  if (!dateVal) return '';
  try {
    const m = moment(dateVal).tz(CLINIC_TIMEZONE);
    if (!m.isValid()) return String(dateVal);
    return m.format('dddd, MMMM D, YYYY');
  } catch (e) {
    return String(dateVal);
  }
};

/**
 * Builds HTML email template for future appointment confirmation.
 */
const buildAppointmentConfirmationEmail = (patientName, clinicName, appointmentDate, doctorName = null) => {
  const formattedDate = formatAppointmentDate(appointmentDate);
  const subject = `📅 Appointment Confirmed for ${patientName} - ${clinicName}`;
  const html = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
    <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:40px 16px;">
        <tr><td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border-radius:24px;overflow:hidden;box-shadow:0 12px 50px rgba(0,0,0,0.12);background:#ffffff;">
            <!-- Header -->
            <tr>
              <td style="background:linear-gradient(135deg,#0284c7 0%,#4f46e5 100%);padding:44px 40px 36px;text-align:center;">
                <div style="font-size:52px;margin-bottom:14px;line-height:1;">📅</div>
                <h1 style="margin:0;color:#ffffff;font-size:26px;font-weight:800;letter-spacing:-0.5px;">${clinicName}</h1>
                <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:13px;letter-spacing:0.5px;text-transform:uppercase;">Appointment Booking Confirmation</p>
              </td>
            </tr>
            <!-- Badge -->
            <tr>
              <td style="background:#ffffff;text-align:center;padding:0;">
                <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
                  <tr>
                    <td style="background:linear-gradient(135deg,#0284c7,#4f46e5);color:#fff;padding:10px 32px;border-radius:0 0 20px 20px;font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">
                      🗓️ &nbsp; Appointment Confirmed
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <!-- Content -->
            <tr>
              <td style="padding:36px 40px 30px;">
                <p style="margin:0 0 16px;color:#0f172a;font-size:18px;font-weight:700;">Dear ${patientName},</p>
                <p style="margin:0 0 24px;color:#334155;font-size:15px;line-height:1.65;">
                  Your upcoming consultation at <strong>${clinicName}</strong> has been successfully booked. Here are your appointment details:
                </p>
                <!-- Detail Box -->
                <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;margin-bottom:24px;overflow:hidden;">
                  <tr>
                    <td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#64748b;font-weight:600;width:40%;">
                      📅 Scheduled Date:
                    </td>
                    <td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;font-size:15px;color:#0284c7;font-weight:800;">
                      ${formattedDate}
                    </td>
                  </tr>
                  ${doctorName ? `
                  <tr>
                    <td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#64748b;font-weight:600;">
                      👨‍⚕️ Consulting Doctor:
                    </td>
                    <td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;font-size:15px;color:#1e293b;font-weight:700;">
                      Dr. ${doctorName}
                    </td>
                  </tr>` : ''}
                  <tr>
                    <td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#64748b;font-weight:600;">
                      🏥 Healthcare Facility:
                    </td>
                    <td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;font-size:15px;color:#1e293b;font-weight:600;">
                      ${clinicName}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:16px 20px;font-size:14px;color:#64748b;font-weight:600;">
                      📌 Booking Status:
                    </td>
                    <td style="padding:16px 20px;font-size:14px;color:#059669;font-weight:700;">
                      Confirmed (Scheduled)
                    </td>
                  </tr>
                </table>
                <!-- Instructions / What to expect -->
                <div style="background:#eff6ff;border-left:4px solid #3b82f6;padding:16px 20px;border-radius:0 12px 12px 0;margin-bottom:24px;">
                  <strong style="color:#1e40af;font-size:14px;display:block;margin-bottom:6px;">🔔 What happens on your appointment day?</strong>
                  <p style="margin:0;color:#1e3a8a;font-size:13.5px;line-height:1.5;">
                    On the day of your visit, you don't need to do anything extra — you'll be added to today's patient list automatically. Please arrive 10–15 minutes early.
                  </p>
                </div>
                <p style="margin:0;color:#64748b;font-size:13.5px;line-height:1.6;">
                  If you need to reschedule or have questions, please reach out directly to the clinic reception.
                </p>
              </td>
            </tr>
            <!-- Footer -->
            <tr>
              <td style="background:#f8fafc;padding:22px 40px;border-top:1px solid #e2e8f0;text-align:center;">
                <p style="margin:0;color:#94a3b8;font-size:12px;">© ${new Date().getFullYear()} ${clinicName}. Powered by MedBrainix Healthcare AI.</p>
              </td>
            </tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
  `;
  return { subject, html };
};

/**
 * Sends Appointment Confirmation Email to the patient.
 * Completely crash-safe: catches errors internally and logs clearly.
 */
const sendAppointmentConfirmationEmail = async (patientEmail, patientName, clinic, appointmentDate, doctorName = null) => {
  try {
    const clinicName = clinic?.name || 'Clinic';
    const { hasClinicCredentials, senderEmail, senderPass, isPlaceholder } = resolveClinicSmtpCredentials(clinic);

    if (!senderEmail || !senderPass || isPlaceholder) {
      console.warn(`[MAILER] ⚠️ Appointment confirmation email skipped for ${maskEmail(patientEmail)}: ${isPlaceholder ? 'Placeholder credentials detected in .env' : 'No credentials provided'}.`);
      return false;
    }

    const transporter = getTransporter({
      email: senderEmail,
      password: senderPass
    });

    const fromString = `"${clinicName}" <${senderEmail}>`;
    const template = buildAppointmentConfirmationEmail(patientName, clinicName, appointmentDate, doctorName);

    const mailOptions = {
      from: fromString,
      to: patientEmail,
      subject: template.subject,
      html: template.html
    };

    await sendMailWithFallback(transporter, mailOptions, clinicName, hasClinicCredentials);
    console.log(`[MAILER] ✅ Appointment confirmation email delivered to ${maskEmail(patientEmail)}`);
    return true;
  } catch (error) {
    console.error(`[MAILER] ❌ Appointment confirmation email failed for ${maskEmail(patientEmail)}:`, error.message);
    return false;
  }
};

/**
 * Sends a 6-digit Patient History Portal OTP email.
 * Uses clinic SMTP credentials if configured, else system SMTP fallback.
 */
const sendPatientPortalOtpEmail = async (patientEmail, patientName, clinic, otp) => {
  try {
    const clinicName = clinic?.name || 'Clinic';
    const { hasClinicCredentials, senderEmail, senderPass, isPlaceholder } = resolveClinicSmtpCredentials(clinic);

    if (!senderEmail || !senderPass || isPlaceholder) {
      console.warn(`[MAILER] ⚠️ Patient Portal OTP email skipped for "${maskEmail(patientEmail)}": SMTP credentials missing.`);
      return false;
    }

    const transporter = getTransporter({ email: senderEmail, password: senderPass });
    const mailOptions = {
      from: `"${clinicName}" <${senderEmail}>`,
      to: patientEmail,
      subject: `${otp} is your ${clinicName} Patient Portal verification code`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #4f46e5; margin: 0 0 12px;">${clinicName}</h2>
          <p style="color: #374151; font-size: 14px;">Hello ${patientName || 'Patient'},</p>
          <p style="color: #374151; font-size: 14px;">Use this one-time verification code to access your visit & prescription history:</p>
          <div style="margin: 20px 0; padding: 14px; background: #eef2ff; border-radius: 10px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #312e81;">
            ${otp}
          </div>
          <p style="color: #6b7280; font-size: 12px;">This code expires in 10 minutes. Do not share it with anyone.</p>
        </div>
      `
    };

    await sendMailWithFallback(transporter, mailOptions, clinicName, hasClinicCredentials);
    return true;
  } catch (error) {
    console.error(`[MAILER] ❌ Patient Portal OTP email failed for ${maskEmail(patientEmail)}:`, error.message);
    return false;
  }
};

const sendPasswordResetEmail = async (toEmail, userName, resetUrl) => {
  try {
    const senderEmail = process.env.SMTP_EMAIL;
    const senderPass = process.env.SMTP_PASS;
    const isPlaceholder = (!senderEmail || !senderPass || senderEmail.includes('your_system_smtp') || senderPass.includes('your_16_char'));
    if (isPlaceholder) {
      console.warn(`[MAILER] ⚠️ Password reset email skipped for ${maskEmail(toEmail)}: SMTP credentials missing.`);
      return false;
    }

    const transporter = getTransporter({ email: senderEmail, password: senderPass });
    const mailOptions = {
      from: `"MedBrainix Security" <${senderEmail}>`,
      to: toEmail,
      subject: 'Reset your MedBrainix password',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #4f46e5; margin: 0 0 12px;">MedBrainix Password Reset</h2>
          <p style="color: #374151; font-size: 14px;">Hello ${userName || 'User'},</p>
          <p style="color: #374151; font-size: 14px;">We received a request to reset your password. Click the button below within 20 minutes to choose a new password:</p>
          <p style="margin: 22px 0;">
            <a href="${resetUrl}" style="background: #4f46e5; color: #fff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold;">Reset Password</a>
          </p>
          <p style="color: #6b7280; font-size: 12px;">If you did not request this, you can safely ignore this email. This link works once and expires in 20 minutes.</p>
        </div>
      `
    };
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error(`[MAILER] ❌ Password reset email failed for ${maskEmail(toEmail)}:`, error.message);
    return false;
  }
};

module.exports = {
  sendRegistrationEmails,
  sendStatusChangeEmail,
  sendWaitingReminderEmail,
  sendFollowUpReminderEmail,
  sendDemoLeadEmail,
  sendAppointmentConfirmationEmail,
  sendPatientPortalOtpEmail,
  sendPasswordResetEmail
};

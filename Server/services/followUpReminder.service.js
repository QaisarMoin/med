const { executeQuery } = require('../config/db');
const mailerService = require('./mailer.service');
const whatsappService = require('./whatsapp.service');
const { getClinicNotificationSettings } = require('./notification.service');
const { decrypt } = require('../utils/encryption.util');
const { getClinicDateOffset } = require('../utils/clinicDate.util');

/**
 * Daily follow-up reminder cron handler:
 * Finds active consultations whose follow_up_date is tomorrow (CURDATE() + INTERVAL 1 DAY),
 * dispatches WhatsApp and Email notifications, and marks follow_up_reminder_sent = 1
 * only when at least one delivery channel succeeded.
 */
const checkAndSendFollowUpReminders = async () => {
  try {
    console.log('🕒 [Cron] Checking for follow-ups due tomorrow...');

    const tomorrowDate = getClinicDateOffset(1);
    const rows = await executeQuery(`
      SELECT c.id AS consultation_id, c.patient_id, DATE_FORMAT(c.follow_up_date, '%Y-%m-%d') AS follow_up_date,
             p.id AS pid, p.name, p.phone, p.email, p.clinic_id,
             cl.name AS clinic_name
      FROM consultations c
      JOIN patients p ON p.id = c.patient_id
      JOIN clinics cl ON cl.id = p.clinic_id
      WHERE c.follow_up_date = ?
        AND c.follow_up_status = 'ACTIVE'
        AND c.follow_up_reminder_sent = 0
        AND c.is_deleted = 0
        AND p.is_deleted = 0
        AND (
          COALESCE(cl.email_notifications_enabled, 1) = 1
          OR COALESCE(cl.whatsapp_notifications_enabled, 1) = 1
        )
    `, [tomorrowDate]);

    if (rows.length === 0) {
      console.log('✅ No follow-up reminders due.');
      return { total: 0, sent: 0, sentIds: [] };
    }

    console.log(`📌 Found ${rows.length} follow-up reminder(s) due tomorrow.`);

    const sentIds = [];
    for (const r of rows) {
      try {
        const patientName = decrypt(r.name);
        const patientPhone = decrypt(r.phone);
        const patientEmail = decrypt(r.email);

        const settings = await getClinicNotificationSettings(r.clinic_id);
        if (!settings.whatsapp && !settings.email) {
          console.log(`Notification skipped (disabled by clinic ${r.clinic_id}: whatsapp)`);
          console.log(`Notification skipped (disabled by clinic ${r.clinic_id}: email)`);
          continue;
        }

        const tasks = [];
        if (!settings.whatsapp) {
          console.log(`Notification skipped (disabled by clinic ${r.clinic_id}: whatsapp)`);
        } else if (patientPhone) {
          tasks.push(
            whatsappService
              .sendFollowUpReminder(patientPhone, patientName, r.clinic_name, r.follow_up_date)
              .then((res) => Boolean(res !== false))
          );
        }
        if (!settings.email) {
          console.log(`Notification skipped (disabled by clinic ${r.clinic_id}: email)`);
        } else if (patientEmail) {
          tasks.push(
            mailerService
              .sendFollowUpReminderEmail(r.pid, r.clinic_id, r.follow_up_date)
              .then((res) => Boolean(res))
          );
        }

        if (tasks.length === 0) continue;

        const results = await Promise.allSettled(tasks);
        const anyChannelSucceeded = results.some(
          (res) => res.status === 'fulfilled' && res.value === true
        );

        if (anyChannelSucceeded) {
          sentIds.push(r.consultation_id);
        } else {
          console.warn(`⚠️ No channel succeeded for follow-up consultation ${r.consultation_id}; leaving follow_up_reminder_sent = 0.`);
        }
      } catch (rowErr) {
        console.error(`❌ Error processing follow-up reminder for consultation ${r.consultation_id}:`, rowErr.message);
      }
    }

    if (sentIds.length > 0) {
      const ph = sentIds.map(() => '?').join(',');
      await executeQuery(
        `UPDATE consultations SET follow_up_reminder_sent = 1 WHERE id IN (${ph})`,
        sentIds
      );
    }

    return { total: rows.length, sent: sentIds.length, sentIds };
  } catch (err) {
    console.error('❌ Follow-up reminder cron error:', err.message);
    return { total: 0, sent: 0, sentIds: [], error: err.message };
  }
};

module.exports = { checkAndSendFollowUpReminders };

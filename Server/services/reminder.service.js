const { executeQuery } = require('../config/db');
const mailerService = require('./mailer.service');
const whatsappService = require('./whatsapp.service');
const { getClinicNotificationSettings } = require('./notification.service');
const { decrypt } = require('../utils/encryption.util');
const { getClinicTodayDate, getClinicNowSubtract } = require('../utils/clinicDate.util');
const { maskPhone, maskEmail } = require('../utils/logRedactor.util');


/**
 * Core logic to find patients waiting > 2 hours and notify them.
 * This runs periodically via a cron job.
 */
const checkAndSendReminders = async () => {
    try {
        console.log('🕒 [Cron] Checking for patients waiting > 2 hours...');

        // 1. Find patients in 'in' status who have been waiting >= 120 minutes 
        // who haven't received the reminder yet today.
        // Optimization: Use index-friendly range comparisons
        const twoHoursAgo = getClinicNowSubtract(120, 'minutes');
        const todayStart = `${getClinicTodayDate()} 00:00:00`;
        const patients = await executeQuery(`
            SELECT p.id, p.name, p.phone, p.email, p.clinic_id, p.status,
                   c.name AS clinic_name
            FROM patients p
            JOIN clinics c ON p.clinic_id = c.id
            WHERE p.status = 'in'
              AND p.is_deleted = 0
              AND p.reminder_2hr_sent = 0
              AND (
                COALESCE(c.email_notifications_enabled, 1) = 1
                OR COALESCE(c.whatsapp_notifications_enabled, 1) = 1
              )
              AND COALESCE(p.queue_entered_at, p.created_at) <= ?
              AND COALESCE(p.queue_entered_at, p.created_at) >= ?
        `, [twoHoursAgo, todayStart]);

        if (patients.length === 0) {
            console.log('✅ No patients matching reminder criteria at this time.');
            return;
        }

        console.log(`📌 Found ${patients.length} patient() requiring reminders.`);

        const sentIds = [];

        for (const p of patients) {
            try {
                const patientName = decrypt(p.name);
                const patientPhone = decrypt(p.phone);
                const patientEmail = decrypt(p.email);

                const settings = await getClinicNotificationSettings(p.clinic_id);
                if (!settings.whatsapp && !settings.email) {
                    console.log(`Notification skipped (disabled by clinic ${p.clinic_id}: whatsapp)`);
                    console.log(`Notification skipped (disabled by clinic ${p.clinic_id}: email)`);
                    continue;
                }

                console.log(`➡️ Sending 2-hr reminder for Patient ID: ${p.id}`);
                const tasks = [];

                // - Channel 1: WhatsApp
                if (!settings.whatsapp) {
                    console.log(`Notification skipped (disabled by clinic ${p.clinic_id}: whatsapp)`);
                } else if (patientPhone) {
                    tasks.push(
                        whatsappService.sendWaitingReminder(patientPhone, patientName, p.clinic_name)
                            .then((res) => {
                                const ok = res !== false;
                                if (ok) console.log(`   ✅ WA reminder sent to patient #${p.id} (${maskPhone(patientPhone)})`);
                                return ok;
                            })
                            .catch(e => {
                                console.error(`   ❌ WA reminder error: ${e.message}`);
                                return false;
                            })
                    );
                }

                // - Channel 2: Email
                if (!settings.email) {
                    console.log(`Notification skipped (disabled by clinic ${p.clinic_id}: email)`);
                } else if (patientEmail) {
                    tasks.push(
                        mailerService.sendWaitingReminderEmail(p.id, p.clinic_id)
                            .then(sent => {
                                if (sent) console.log(`   ✅ Email reminder sent to patient #${p.id} (${maskEmail(patientEmail)})`);
                                return Boolean(sent);
                            })
                            .catch(e => {
                                console.error(`   ❌ Email reminder error: ${e.message}`);
                                return false;
                            })
                    );
                }

                if (tasks.length === 0) continue;

                const results = await Promise.allSettled(tasks);
                const anyChannelSucceeded = results.some(
                    (res) => res.status === 'fulfilled' && res.value === true
                );

                if (anyChannelSucceeded) {
                    sentIds.push(p.id);
                } else {
                    console.warn(`   ⚠️ No channel succeeded for 2-hr reminder patient #${p.id}; leaving reminder_2hr_sent = 0.`);
                }
            } catch (err) {
                console.error(`   ❌ Unexpected error processing reminder for patient ${p.id}:`, err.message);
            }
        }

        // - Mark as sent so we don't repeat for this patient session in bulk
        if (sentIds.length > 0) {
            const placeholders = sentIds.map(() => '?').join(',');
            await executeQuery(`UPDATE patients SET reminder_2hr_sent = 1 WHERE id IN (${placeholders})`, sentIds);
        }
    } catch (globalErr) {
        console.error('❌ Critical error in reminder service cron:', globalErr.message);
    }
};

module.exports = { checkAndSendReminders };

const cron = require('node-cron');
const { executeQuery } = require('../config/db');
const { decrypt } = require('../utils/encryption.util');
const whatsappService = require('./whatsapp.service');
const { getClinicNotificationSettings } = require('./notification.service');
const { getClinicDateComponents, getClinicNowDateTime } = require('../utils/clinicDate.util');
const { maskPhone } = require('../utils/logRedactor.util');

/**
 * Helper: Calculate current completed age or turning age
 * @param {string|Date} dob 
 * @param {number} fallbackAge 
 * @returns {number}
 */
const calculateAge = (dob, fallbackAge = 1) => {
  if (dob) {
    const birth = new Date(dob);
    const { year: currentYear } = getClinicDateComponents();
    if (!isNaN(birth.getTime())) {
      let age = currentYear - birth.getFullYear();
      if (age > 0) return age;
    }
  }
  const parsed = parseInt(fallbackAge);
  return !isNaN(parsed) && parsed > 0 ? parsed : 1;
};

/**
 * Fetch all patients celebrating their birthday today from clinics with
 * 'pediatric_neurology' clinic type.
 * 
 * @param {number|null} [filterClinicId=null] - Optional clinic filter
 * @returns {Promise<Array>} Decrypted patient list with send status
 */
const getEligibleBirthdayPatients = async (filterClinicId = null) => {
  const { year: currentYear, month: currentMonth, day: currentDay } = getClinicDateComponents();

  let sql = `
    SELECT DISTINCT
      p.id AS patient_id,
      p.name AS encrypted_name,
      p.phone AS encrypted_phone,
      p.date_of_birth,
      p.age,
      p.clinic_id,
      c.name AS clinic_name,
      bwl.id AS log_id,
      bwl.status AS wish_status,
      bwl.delivery_method,
      bwl.sent_at AS wish_sent_at
    FROM patients p
    JOIN clinics c ON p.clinic_id = c.id
    JOIN clinic_selected_types cst ON c.id = cst.clinic_id
    JOIN clinic_type_master ctm ON cst.type_id = ctm.id
    LEFT JOIN birthday_wishes_log bwl ON (bwl.patient_id = p.id AND bwl.wish_year = ?)
    WHERE ctm.subtype_key = 'pediatric_neurology'
      AND ctm.is_active = 1
      AND p.is_deleted = 0
      AND p.date_of_birth IS NOT NULL
      AND MONTH(p.date_of_birth) = ?
      AND DAY(p.date_of_birth) = ?
  `;

  const params = [currentYear, currentMonth, currentDay];

  if (filterClinicId) {
    sql += ` AND p.clinic_id = ?`;
    params.push(filterClinicId);
  }

  sql += ` ORDER BY p.id ASC`;

  const rows = await executeQuery(sql, params);

  return rows.map(r => {
    let name = 'Child';
    let phone = '';

    try { name = decrypt(r.encrypted_name) || 'Child'; } catch (e) { name = r.encrypted_name; }
    try { phone = decrypt(r.encrypted_phone) || ''; } catch (e) { phone = r.encrypted_phone; }

    const age = calculateAge(r.date_of_birth, r.age);
    const alreadySent = r.wish_status === 'SENT';

    return {
      patient_id: r.patient_id,
      name,
      phone,
      date_of_birth: r.date_of_birth,
      age,
      clinic_id: r.clinic_id,
      clinic_name: r.clinic_name || 'Clinic',
      already_sent: alreadySent,
      delivery_method: r.delivery_method,
      sent_at: r.wish_sent_at
    };
  });
};

/**
 * Execute automated Birthday Wish dispatch.
 * Sends WhatsApp wishes to eligible patients who have not yet received one this year.
 * 
 * @param {number|null} [clinicId=null] - Optional clinic filter
 * @returns {Promise<{ total: number, sent: number, skipped: number, failed: number, details: Array }>}
 */
const sendDailyBirthdayWishes = async (clinicId = null) => {
  const { year: currentYear } = getClinicDateComponents();
  console.log(`[BIRTHDAY-CRON] 🎂 Starting Pediatric Neurology Birthday Wish job for year ${currentYear}...`);

  const patients = await getEligibleBirthdayPatients(clinicId);
  const results = {
    total: patients.length,
    sent: 0,
    skipped: 0,
    failed: 0,
    details: []
  };

  if (patients.length === 0) {
    console.log(`[BIRTHDAY-CRON] No birthday patients found today for Pediatric Neurology clinics.`);
    return results;
  }

  for (const patient of patients) {
    if (patient.already_sent) {
      console.log(`[BIRTHDAY-CRON] ⏩ Skipping patient #${patient.patient_id} — wish already sent this year.`);
      results.skipped++;
      results.details.push({
        patient_id: patient.patient_id,
        name: patient.name,
        status: 'SKIPPED',
        reason: 'Already sent this year'
      });
      continue;
    }

    if (!patient.phone) {
      console.warn(`[BIRTHDAY-CRON] ⚠️ Patient #${patient.patient_id} has no phone number.`);
      results.failed++;
      results.details.push({
        patient_id: patient.patient_id,
        name: patient.name,
        status: 'FAILED',
        reason: 'No phone number'
      });
      continue;
    }

    const settings = await getClinicNotificationSettings(patient.clinic_id);
    if (!settings.whatsapp) {
      console.log(`Notification skipped (disabled by clinic ${patient.clinic_id}: whatsapp)`);
      results.skipped++;
      results.details.push({
        patient_id: patient.patient_id,
        name: patient.name,
        status: 'SKIPPED',
        reason: 'WhatsApp notifications disabled by clinic'
      });
      continue;
    }

    try {
      console.log(`[BIRTHDAY-CRON] 📨 Sending birthday wish to patient #${patient.patient_id} (${maskPhone(patient.phone)}) for clinic #${patient.clinic_id}...`);

      const sendRes = await whatsappService.sendPediatricBirthdayWish(
        patient.phone,
        patient.name,
        patient.age,
        patient.clinic_name
      );

      // Record successful dispatch in log (strictly prevents duplicate sends this year)
      const sentAt = getClinicNowDateTime();
      await executeQuery(
        `INSERT INTO birthday_wishes_log 
          (patient_id, clinic_id, wish_year, phone, patient_name, status, delivery_method, sent_at)
         VALUES (?, ?, ?, ?, ?, 'SENT', ?, ?)
         ON DUPLICATE KEY UPDATE 
          status = 'SENT',
          delivery_method = VALUES(delivery_method),
          sent_at = VALUES(sent_at),
          error_message = NULL`,
        [
          patient.patient_id,
          patient.clinic_id,
          currentYear,
          patient.phone,
          patient.name,
          sendRes.method || 'template',
          sentAt
        ]
      );

      results.sent++;
      results.details.push({
        patient_id: patient.patient_id,
        name: patient.name,
        phone: patient.phone,
        status: 'SENT',
        method: sendRes.method
      });
      console.log(`[BIRTHDAY-CRON] ✅ Successfully sent birthday wish to patient #${patient.patient_id}`);
    } catch (sendErr) {
      console.error(`[BIRTHDAY-CRON] ❌ Failed to send birthday wish to patient #${patient.patient_id}:`, sendErr.message);

      // Log failure in database for audit
      try {
        const failedAt = getClinicNowDateTime();
        await executeQuery(
          `INSERT INTO birthday_wishes_log 
            (patient_id, clinic_id, wish_year, phone, patient_name, status, error_message, sent_at)
           VALUES (?, ?, ?, ?, ?, 'FAILED', ?, ?)
           ON DUPLICATE KEY UPDATE 
            error_message = VALUES(error_message)`,
          [
            patient.patient_id,
            patient.clinic_id,
            currentYear,
            patient.phone,
            patient.name,
            sendErr.message,
            failedAt
          ]
        );
      } catch (logErr) {
        console.error('[BIRTHDAY-CRON] Failed to log failure:', logErr.message);
      }

      results.failed++;
      results.details.push({
        patient_id: patient.patient_id,
        name: patient.name,
        status: 'FAILED',
        error: sendErr.message
      });
    }
  }

  console.log(`[BIRTHDAY-CRON] 🏁 Job finished. Total: ${results.total}, Sent: ${results.sent}, Skipped: ${results.skipped}, Failed: ${results.failed}`);
  return results;
};

/**
 * Initialize daily 09:00 AM Cron Schedule for Pediatric Birthday Wishes.
 */
const initBirthdayWishCron = () => {
  // Cron syntax: 0 9 * * * (Daily at 09:00 AM)
  cron.schedule('0 9 * * *', async () => {
    console.log('[CRON-TRIGGER] ⏰ Triggering scheduled 09:00 AM Pediatric Birthday Wishes...');
    try {
      await sendDailyBirthdayWishes();
    } catch (err) {
      console.error('[CRON-TRIGGER] ❌ Error executing daily birthday wishes cron:', err);
    }
  }, { timezone: 'Asia/Kolkata' });

  console.log('✅ Daily Pediatric Birthday Wishes cron initialized (Scheduled for 09:00 AM every day)');
};

module.exports = {
  initBirthdayWishCron,
  sendDailyBirthdayWishes,
  getEligibleBirthdayPatients
};

const fs = require('fs');
const path = require('path');
const { executeQuery } = require('../config/db');
const { createResponse } = require('../utils/response.util');
const { getClinicNowDateTime } = require('../utils/clinicDate.util');
const { encrypt } = require('../utils/encryption.util');
const jwt = require('jsonwebtoken');
const { sanitizeClinicObject, SAFE_CLINIC_COLUMNS } = require('../utils/clinicColumns.util');
const { buildFileTokens } = require('../utils/fileAccess.util');
const { generateClinicPublicToken } = require('../utils/publicToken.util');
const { softDeleteClinicAccount } = require('../services/clinicDeletion.service');
const { revokeToken } = require('../utils/tokenRevocation.util');
const auditService = require('../services/audit.service');

const SIGNATURES_DIR = path.resolve(__dirname, '../uploads/signatures');

const safeDeleteClinicUpload = (relativePath) => {
  try {
    if (!relativePath || typeof relativePath !== 'string') return;
    if (!relativePath.startsWith('/uploads/signatures/')) return;
    const filename = path.basename(relativePath);
    const fullPath = path.resolve(SIGNATURES_DIR, filename);
    if (!fullPath.startsWith(SIGNATURES_DIR + path.sep)) return;
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (err) {
    console.warn('safeDeleteClinicUpload warning:', err.message);
  }
};

const normalizeClinicResponseFields = (clinic) => {
  if (clinic.sidebar_points) {
    try {
      clinic.sidebar_points = typeof clinic.sidebar_points === 'string'
        ? JSON.parse(clinic.sidebar_points)
        : clinic.sidebar_points;
    } catch {
      clinic.sidebar_points = [];
    }
  } else {
    clinic.sidebar_points = [];
  }

  clinic.primary_color = isValidHexColor(clinic.primary_color) ? clinic.primary_color : '#2b6cb0';
  clinic.secondary_color = isValidHexColor(clinic.secondary_color) ? clinic.secondary_color : '#2d3748';
  try {
    const slots = typeof clinic.prescription_timing_slots === 'string'
      ? JSON.parse(clinic.prescription_timing_slots)
      : clinic.prescription_timing_slots;
    const allowed = ['morning', 'afternoon', 'evening', 'night'];
    clinic.prescription_timing_slots = Array.isArray(slots) && slots.length
      ? allowed.filter(slot => slots.includes(slot))
      : allowed;
  } catch {
    clinic.prescription_timing_slots = ['morning', 'afternoon', 'evening', 'night'];
  }
  clinic.preprinted_sidebar_position = clinic.preprinted_sidebar_position || 'left';
  clinic.preprinted_header_height = clinic.preprinted_header_height !== null && clinic.preprinted_header_height !== undefined ? Number(clinic.preprinted_header_height) : 56;
  clinic.preprinted_footer_height = clinic.preprinted_footer_height !== null && clinic.preprinted_footer_height !== undefined ? Number(clinic.preprinted_footer_height) : 30;
  clinic.bill_header_image = clinic.bill_header_image || null;
  clinic.bill_header_mode = clinic.bill_header_mode === 'without_header' ? 'without_header' : 'with_header';
  clinic.bill_header_height = clinic.bill_header_height !== null && clinic.bill_header_height !== undefined ? Number(clinic.bill_header_height) : null;
  clinic.show_self_reg_qr_on_rx = Boolean(clinic.show_self_reg_qr_on_rx);
  clinic.show_history_portal_qr_on_rx = Boolean(clinic.show_history_portal_qr_on_rx);
  clinic.email_notifications_enabled = clinic.email_notifications_enabled === null || clinic.email_notifications_enabled === undefined
    ? true
    : Boolean(Number(clinic.email_notifications_enabled));
  clinic.whatsapp_notifications_enabled = clinic.whatsapp_notifications_enabled === null || clinic.whatsapp_notifications_enabled === undefined
    ? true
    : Boolean(Number(clinic.whatsapp_notifications_enabled));
  return sanitizeClinicObject(clinic);
};

const toBoolFlag = (v) => v === true || v === 1 || v === '1' || v === 'true';

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

const isValidHexColor = (color) => {
  return typeof color === 'string' && HEX_COLOR_REGEX.test(color.trim());
};

// Auto-detect image natural aspect ratio height in mm for standard A4 width (210mm)
const detectImageHeightMm = (filePath) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    let width = null, height = null;
    // PNG signature: 89 50 4E 47
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
      width = buf.readUInt32BE(16);
      height = buf.readUInt32BE(20);
    } else if (buf[0] === 0xFF && buf[1] === 0xD8) {
      // JPEG
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xFF) break;
        const marker = buf[i + 1];
        if (marker === 0xC0 || marker === 0xC1 || marker === 0xC2) {
          height = buf.readUInt16BE(i + 5);
          width = buf.readUInt16BE(i + 7);
          break;
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
    if (width && height && width > 0) {
      return Math.round(210 * (height / width));
    }
  } catch (err) {
    console.warn('detectImageHeightMm error:', err.message);
  }
  return null;
};

// Get Clinic Profile
const getClinicProfile = async (req, res) => {
  try {
    const { clinic_id } = req.user;

    if (!clinic_id) {
      return res.status(404).json(createResponse(false, null, 'No clinic associated with this user', 404));
    }

    const query = `SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`;
    const clinics = await executeQuery(query, [clinic_id]);

    if (clinics.length === 0) {
      return res.status(404).json(createResponse(false, null, 'Clinic not found', 404));
    }

    const clinic = normalizeClinicResponseFields({ ...clinics[0] });
    clinic.file_tokens = buildFileTokens(
      [clinic.logo, clinic.header_image, clinic.footer_image, clinic.watermark_image, clinic.bill_header_image],
      clinic.id
    );
    clinic.public_token = generateClinicPublicToken(clinic.id);

    res.status(200).json(createResponse(true, clinic, 'Clinic profile retrieved successfully'));
  } catch (error) {
    console.error('Get clinic profile error:', error);
    res.status(500).json(createResponse(false, null, 'Failed to retrieve clinic profile', 500));
  }
};

// Update Clinic Profile
const updateClinicProfile = async (req, res) => {
  try {
    const { clinic_id, role } = req.user;

    if (role !== 'admin') {
      return res.status(403).json(createResponse(false, null, 'Only admins can update clinic profile', 403));
    }

    if (!clinic_id) {
      return res.status(404).json(createResponse(false, null, 'No clinic associated with this user', 404));
    }

    // Extract fields
    let {
      name, address, city, state, pincode, country,
      phone, email, email_password, website, opening_time, closing_time,
      working_days, appointment_duration, consultation_fees, prescription_template,
      sidebar_heading, sidebar_points,
      primary_color, secondary_color,
      prescription_timing_slots,
      preprinted_sidebar_position, preprinted_header_height, preprinted_footer_height,
      bill_header_mode, bill_header_height, remove_bill_header,
      show_self_reg_qr_on_rx, show_history_portal_qr_on_rx,
      email_notifications_enabled, whatsapp_notifications_enabled
    } = req.body;

    // Validate hex colors if provided
    if (primary_color !== undefined && primary_color !== null && primary_color !== '') {
      if (!isValidHexColor(primary_color)) {
        return res.status(400).json(createResponse(false, null, 'Invalid primary_color format. Expected hex code e.g. #2b6cb0', 400));
      }
    }
    if (secondary_color !== undefined && secondary_color !== null && secondary_color !== '') {
      if (!isValidHexColor(secondary_color)) {
        return res.status(400).json(createResponse(false, null, 'Invalid secondary_color format. Expected hex code e.g. #2d3748', 400));
      }
    }

    // Check if new images uploaded
    const files = req.files || {};
    let logoPath = null;
    let headerImagePath = null;
    let footerImagePath = null;
    let watermarkImagePath = null;
    let billHeaderImagePath = null;
    const shouldRemoveBillHeader = remove_bill_header === true || remove_bill_header === 'true' || remove_bill_header === '1' || remove_bill_header === 1;
    let oldBillHeaderImage = null;

    if (files['bill_header_image']?.[0] || shouldRemoveBillHeader) {
      const existingRows = await executeQuery('SELECT bill_header_image FROM clinics WHERE id = ?', [clinic_id]);
      oldBillHeaderImage = existingRows?.[0]?.bill_header_image || null;
    }

    if (files['logo'] && files['logo'][0]) {
      logoPath = `/uploads/signatures/${files['logo'][0].filename}`;
    }
    if (files['header_image'] && files['header_image'][0]) {
      headerImagePath = `/uploads/signatures/${files['header_image'][0].filename}`;
      if (preprinted_header_height === undefined || preprinted_header_height === null || preprinted_header_height === '') {
        const detectedMm = detectImageHeightMm(files['header_image'][0].path);
        if (detectedMm) preprinted_header_height = detectedMm;
      }
    }
    if (files['footer_image'] && files['footer_image'][0]) {
      footerImagePath = `/uploads/signatures/${files['footer_image'][0].filename}`;
      if (preprinted_footer_height === undefined || preprinted_footer_height === null || preprinted_footer_height === '') {
        const detectedMm = detectImageHeightMm(files['footer_image'][0].path);
        if (detectedMm) preprinted_footer_height = detectedMm;
      }
    }
    if (files['watermark_image'] && files['watermark_image'][0]) {
      watermarkImagePath = `/uploads/signatures/${files['watermark_image'][0].filename}`;
    }
    if (files['bill_header_image'] && files['bill_header_image'][0]) {
      billHeaderImagePath = `/uploads/signatures/${files['bill_header_image'][0].filename}`;
      if (bill_header_height === undefined || bill_header_height === null || bill_header_height === '') {
        const detectedMm = detectImageHeightMm(files['bill_header_image'][0].path);
        if (detectedMm !== null && detectedMm >= 0 && detectedMm <= 150) {
          bill_header_height = detectedMm;
        }
      }
    }

    // Build the dynamic update query
    let updateQuery = `UPDATE clinics SET updated_at = ?`;
    const params = [getClinicNowDateTime()];

    if (name) { updateQuery += `, name = ?`; params.push(name); }
    if (address !== undefined) { updateQuery += `, address = ?`; params.push(address); }
    if (city !== undefined) { updateQuery += `, city = ?`; params.push(city); }
    if (state !== undefined) { updateQuery += `, state = ?`; params.push(state); }
    if (pincode !== undefined) { updateQuery += `, pincode = ?`; params.push(pincode); }
    if (country !== undefined) { updateQuery += `, country = ?`; params.push(country); }
    if (phone !== undefined) { updateQuery += `, phone = ?`; params.push(phone); }
    if (email !== undefined) { updateQuery += `, email = ?`; params.push(email); }
    if (email_password !== undefined && String(email_password).trim() !== '') {
      updateQuery += `, email_password = ?`;
      params.push(encrypt(String(email_password).trim()));
    }
    if (website !== undefined) { updateQuery += `, website = ?`; params.push(website); }
    if (opening_time !== undefined) { updateQuery += `, opening_time = ?`; params.push(opening_time); }
    if (closing_time !== undefined) { updateQuery += `, closing_time = ?`; params.push(closing_time); }
    if (working_days !== undefined) { updateQuery += `, working_days = ?`; params.push(working_days); }
    if (appointment_duration !== undefined) { updateQuery += `, appointment_duration = ?`; params.push(parseInt(appointment_duration) || 15); }
    if (consultation_fees !== undefined) { updateQuery += `, consultation_fees = ?`; params.push(parseFloat(consultation_fees) || 0); }

    if (logoPath) { updateQuery += `, logo = ?`; params.push(logoPath); }
    if (headerImagePath) { updateQuery += `, header_image = ?`; params.push(headerImagePath); }
    if (footerImagePath) { updateQuery += `, footer_image = ?`; params.push(footerImagePath); }
    if (watermarkImagePath) { updateQuery += `, watermark_image = ?`; params.push(watermarkImagePath); }
    if (billHeaderImagePath) {
      updateQuery += `, bill_header_image = ?`;
      params.push(billHeaderImagePath);
    } else if (shouldRemoveBillHeader) {
      updateQuery += `, bill_header_image = NULL`;
    }
    if (bill_header_mode !== undefined && bill_header_mode !== null && bill_header_mode !== '') {
      updateQuery += `, bill_header_mode = ?`;
      params.push(bill_header_mode === 'without_header' ? 'without_header' : 'with_header');
    }
    if (bill_header_height !== undefined) {
      if (bill_header_height === null || bill_header_height === '') {
        updateQuery += `, bill_header_height = NULL`;
      } else {
        const cleanBillHeader = parseInt(bill_header_height, 10);
        if (!isNaN(cleanBillHeader) && cleanBillHeader >= 0 && cleanBillHeader <= 150) {
          updateQuery += `, bill_header_height = ?`;
          params.push(cleanBillHeader);
        }
      }
    }
    if (prescription_template !== undefined) { updateQuery += `, prescription_template = ?`; params.push(prescription_template); }

    // Prescription Colors
    if (primary_color !== undefined) {
      const cleanPrimary = typeof primary_color === 'string' ? primary_color.trim() : '';
      updateQuery += `, primary_color = ?`;
      params.push(cleanPrimary || '#2b6cb0');
    }
    if (secondary_color !== undefined) {
      const cleanSecondary = typeof secondary_color === 'string' ? secondary_color.trim() : '';
      updateQuery += `, secondary_color = ?`;
      params.push(cleanSecondary || '#2d3748');
    }
    if (prescription_timing_slots !== undefined) {
      let slots = prescription_timing_slots;
      if (typeof slots === 'string') {
        try { slots = JSON.parse(slots); } catch { slots = []; }
      }
      const allowed = ['morning', 'afternoon', 'evening', 'night'];
      const cleanSlots = Array.isArray(slots) ? allowed.filter(slot => slots.includes(slot)) : [];
      if (cleanSlots.length < 1 || cleanSlots.length > 4) {
        return res.status(400).json(createResponse(false, null, 'Choose between 1 and 4 medication timing slots', 400));
      }
      updateQuery += `, prescription_timing_slots = ?`;
      params.push(JSON.stringify(cleanSlots));
    }

    // Loophole 3 Fix: sidebar_heading stored as plain text, sidebar_points JSON.stringify'd before saving
    if (sidebar_heading !== undefined) { updateQuery += `, sidebar_heading = ?`; params.push(sidebar_heading); }
    if (sidebar_points !== undefined) {
      let pointsToSave = sidebar_points;
      if (Array.isArray(sidebar_points)) {
        pointsToSave = JSON.stringify(sidebar_points);
      } else if (typeof sidebar_points === 'string') {
        // Validate it's valid JSON before saving; if not, save as empty array
        try { JSON.parse(sidebar_points); pointsToSave = sidebar_points; } catch { pointsToSave = '[]'; }
      }
      updateQuery += `, sidebar_points = ?`;
      params.push(pointsToSave);
    }

    if (preprinted_sidebar_position !== undefined) {
      const cleanPos = preprinted_sidebar_position === 'right' ? 'right' : 'left';
      updateQuery += `, preprinted_sidebar_position = ?`;
      params.push(cleanPos);
    }
    if (preprinted_header_height !== undefined) {
      const cleanHeader = parseInt(preprinted_header_height, 10);
      updateQuery += `, preprinted_header_height = ?`;
      params.push(isNaN(cleanHeader) || cleanHeader < 0 ? 56 : cleanHeader);
    }
    if (preprinted_footer_height !== undefined) {
      const cleanFooter = parseInt(preprinted_footer_height, 10);
      updateQuery += `, preprinted_footer_height = ?`;
      params.push(isNaN(cleanFooter) || cleanFooter < 0 ? 30 : cleanFooter);
    }
    if (show_self_reg_qr_on_rx !== undefined && show_self_reg_qr_on_rx !== '') {
      updateQuery += `, show_self_reg_qr_on_rx = ?`;
      params.push(toBoolFlag(show_self_reg_qr_on_rx) ? 1 : 0);
    }
    if (show_history_portal_qr_on_rx !== undefined && show_history_portal_qr_on_rx !== '') {
      updateQuery += `, show_history_portal_qr_on_rx = ?`;
      params.push(toBoolFlag(show_history_portal_qr_on_rx) ? 1 : 0);
    }
    if (email_notifications_enabled !== undefined && email_notifications_enabled !== '') {
      updateQuery += `, email_notifications_enabled = ?`;
      params.push(toBoolFlag(email_notifications_enabled) ? 1 : 0);
    }
    if (whatsapp_notifications_enabled !== undefined && whatsapp_notifications_enabled !== '') {
      updateQuery += `, whatsapp_notifications_enabled = ?`;
      params.push(toBoolFlag(whatsapp_notifications_enabled) ? 1 : 0);
    }

    updateQuery += ` WHERE id = ?`;
    params.push(clinic_id);

    await executeQuery(updateQuery, params);

    if (oldBillHeaderImage && (billHeaderImagePath || shouldRemoveBillHeader) && oldBillHeaderImage !== billHeaderImagePath) {
      safeDeleteClinicUpload(oldBillHeaderImage);
    }

    // Fetch updated clinic and normalize fields before responding
    const clinics = await executeQuery(`SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`, [clinic_id]);
    const updatedClinic = normalizeClinicResponseFields({ ...clinics[0] });
    updatedClinic.file_tokens = buildFileTokens(
      [updatedClinic.logo, updatedClinic.header_image, updatedClinic.footer_image, updatedClinic.watermark_image, updatedClinic.bill_header_image],
      updatedClinic.id
    );

    res.status(200).json(createResponse(true, updatedClinic, 'Clinic profile updated successfully'));

  } catch (error) {
    console.error('Update clinic profile error:', error);
    res.status(500).json(createResponse(false, null, 'Failed to update clinic profile', 500));
  }
};

// Get Public Clinic Profile (Unauthenticated)
const getPublicClinic = async (req, res) => {
  try {
    const { clinicId } = req.params;

    const clinicQuery = `SELECT id, name, logo, header_image, footer_image, address, city, state, pincode, country, phone, email, website, opening_time, closing_time, working_days, appointment_duration, primary_color, secondary_color FROM clinics WHERE id = ?`;
    const clinics = await executeQuery(clinicQuery, [clinicId]);

    if (clinics.length === 0) {
      return res.status(404).json(createResponse(false, null, 'Clinic not found', 404));
    }

    const clinic = clinics[0];

    const doctorsQuery = `
      SELECT u.id, u.name, u.profile_picture, dp.designation, dp.degree 
      FROM users u
      LEFT JOIN doctor_profiles dp ON u.id = dp.user_id
      WHERE u.clinic_id = ? AND u.role IN ('doctor', 'admin') AND u.status = 'active'
    `;
    const doctors = await executeQuery(doctorsQuery, [clinicId]);
    const file_tokens = buildFileTokens(
      [clinic.logo, clinic.header_image, clinic.footer_image, ...doctors.map(d => d.profile_picture)],
      clinic.id
    );

    res.status(200).json(createResponse(true, { ...clinic, doctors, file_tokens }, 'Public clinic profile retrieved successfully'));
  } catch (error) {
    console.error('Get public clinic profile error:', error);
    res.status(500).json(createResponse(false, null, 'Failed to retrieve public clinic profile', 500));
  }
};

// Get Subscription History
const getSubscriptionHistory = async (req, res) => {
  try {
    const { clinic_id } = req.user;

    if (!clinic_id) {
      return res.status(404).json(createResponse(false, null, 'No clinic associated with this user', 404));
    }

    const query = `
      SELECT id, plan, payment_id, payment_method, payment_email, payment_contact, amount_paid, status, type, extra_doctors_count, created_at 
      FROM subscription_history 
      WHERE clinic_id = ? 
      ORDER BY created_at DESC
    `;
    const history = await executeQuery(query, [clinic_id]);

    res.status(200).json(createResponse(true, history, 'Subscription history retrieved successfully'));
  } catch (error) {
    console.error('Get subscription history error:', error);
    res.status(500).json(createResponse(false, null, 'Failed to retrieve subscription history', 500));
  }
};

// Delete Clinic Account (Admin-triggered soft-delete + retention tracking)
const deleteClinicAccount = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    const adminUserId = req.user?.id;
    if (!clinicId || !adminUserId) {
      return res.status(403).json(createResponse(false, null, 'No clinic associated with account', 403));
    }

    const { password, reason } = req.body;
    const result = await softDeleteClinicAccount({
      clinicId,
      adminUserId,
      password,
      reason: reason || null,
    });

    // Immediately revoke current admin JWT
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (token) {
      const decoded = jwt.decode(token);
      await revokeToken(token, decoded);
    }

    auditService.logSecurityEvent({
      eventType: 'CLINIC_ACCOUNT_DELETED',
      actorUserId: adminUserId,
      clinicId,
      ipAddress: req.ip,
      targetType: 'clinic',
      targetId: String(clinicId),
      outcome: 'SUCCESS',
      details: { status: result.status, retentionEligibleAt: result.retentionEligibleAt },
    });

    return res.status(200).json(
      createResponse(true, result, 'Clinic account deactivated and scheduled for deletion')
    );
  } catch (error) {
    const status = error.statusCode || 500;
    const message = status < 500 ? error.message : 'Failed to process account deletion';
    return res.status(status).json(createResponse(false, null, message, status));
  }
};

module.exports = {
  getClinicProfile,
  updateClinicProfile,
  getPublicClinic,
  getSubscriptionHistory,
  deleteClinicAccount,
  isValidHexColor
};

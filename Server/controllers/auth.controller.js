const jwt = require('jsonwebtoken');
const authService = require('../services/auth.service');
const { executeQuery } = require('../config/db');
const { createResponse } = require('../utils/response.util');
const { formatUserResponse } = require('../utils/auth.util');
const { SAFE_CLINIC_COLUMNS, sanitizeClinicObject } = require('../utils/clinicColumns.util');
const { buildFileTokens } = require('../utils/fileAccess.util');
const { safeErrorMeta, maskEmail } = require('../utils/logRedactor.util');
const auditService = require('../services/audit.service');
const { revokeToken } = require('../utils/tokenRevocation.util');
const { getSafeClientUrl } = require('../utils/clientOrigin.util');
const moment = require('moment-timezone');
const { CLINIC_TIMEZONE, getClinicNowDateTime } = require('../utils/clinicDate.util');
const fs = require('fs');
const path = require('path');

const logToFile = (msg) => {
  if (process.env.NODE_ENV !== 'development') return;
  const logPath = path.join(__dirname, '../debug.log');
  const timestamp = new Date().toISOString();
  fs.appendFile(logPath, `[${timestamp}] ${msg}\n`, (err) => {
    if (err) console.error('Error writing to debug.log:', err.message);
  });
};

// Handle Google OAuth success callback
const googleAuthCallback = async (req, res) => {
  try {
    // Get user data from Passport (attached by Google strategy)
    const googleProfile = req.user;
    
    if (!googleProfile) {
      return res.status(400).json(
        createResponse(false, null, 'Google authentication failed', 400)
      );
    }
    
    // Handle Google OAuth (login or registration)
    const user = await authService.handleGoogleAuth(googleProfile);
    
    // Generate auth response with JWT token
    const authResponse = await authService.generateAuthResponse(user);
    
    // Quick Fix: Attach clinic_info on fresh login so PDF receipts work without F5 refresh
    if (user.clinic_id) {
      const clinicRes = await executeQuery(`SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`, [user.clinic_id]);
      if (clinicRes.length > 0) {
        const safeClinic = sanitizeClinicObject(clinicRes[0]);
        safeClinic.file_tokens = buildFileTokens(
          [safeClinic.logo, safeClinic.header_image, safeClinic.footer_image, safeClinic.watermark_image, safeClinic.bill_header_image, user.profile_picture],
          safeClinic.id
        );
        authResponse.user.clinic_info = safeClinic;
      }
    }
    
    // Issue short-lived single-use exchange code instead of passing JWT/user in redirect URL (2.7)
    const exchangeCode = authService.createOAuthExchangeCode(authResponse);
    const redirectUrl = `${getSafeClientUrl()}/auth/callback?success=true&code=${encodeURIComponent(exchangeCode)}`;
    
    res.redirect(redirectUrl);
  } catch (error) {
    console.error('Google auth callback error:', safeErrorMeta(error));
    const safeClientUrl = getSafeClientUrl();
    
    // Handle specific error for inactive users
    if (error.message.includes('deactivated') || error.message.includes('suspended') || error.message.includes('expired') || error.message.includes('verified')) {
      const redirectUrl = `${safeClientUrl}/auth/callback?success=false&error=${encodeURIComponent(error.message)}`;
      return res.redirect(redirectUrl);
    }
    
    // Handle other errors
    const redirectUrl = `${safeClientUrl}/auth/callback?success=false&error=${encodeURIComponent('Authentication failed. Please try again.')}`;
    res.redirect(redirectUrl);
  }
};

// Exchange one-time OAuth code for JWT + user JSON over POST
const exchangeGoogleCode = async (req, res) => {
  try {
    const { code } = req.body;
    const authResponse = authService.exchangeOAuthCode(code);
    if (!authResponse) {
      return res.status(401).json(
        createResponse(false, null, 'Invalid or expired OAuth authorization code', 401)
      );
    }
    return res.status(200).json(
      createResponse(true, authResponse, 'OAuth login completed')
    );
  } catch (error) {
    console.error('OAuth code exchange error:', safeErrorMeta(error));
    return res.status(500).json(
      createResponse(false, null, 'Failed to complete authentication', 500)
    );
  }
};

// Handle Google OAuth failure
const googleAuthFailure = (req, res) => {
  const error = req.query.error || 'Authentication failed';
  const redirectUrl = `${getSafeClientUrl()}/auth/callback?success=false&error=${encodeURIComponent(error)}`;
  
  res.redirect(redirectUrl);
};

// Logout user & revoke active JWT (2.5)
const logout = async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (token) {
      const decoded = jwt.decode(token);
      await revokeToken(token, decoded);
    }

    if (req.session && typeof req.session.destroy === 'function') {
      await new Promise((resolve) => req.session.destroy(() => resolve()));
    }

    await authService.logoutUser();

    auditService.logSecurityEvent({
      eventType: 'USER_LOGOUT',
      actorUserId: req.user?.id || null,
      clinicId: req.user?.clinic_id || null,
      ipAddress: req.ip,
      outcome: 'SUCCESS'
    });
    
    res.status(200).json(
      createResponse(true, null, 'Logged out successfully')
    );
  } catch (error) {
    console.error('Logout error:', safeErrorMeta(error));
    
    res.status(500).json(
      createResponse(false, null, 'Logout failed', 500)
    );
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    await authService.requestPasswordReset(email, getSafeClientUrl());
  } catch (error) {
    console.error('Forgot password error:', safeErrorMeta(error));
  }
  return res.status(200).json(
    createResponse(true, null, 'If an account exists for that email, password reset instructions have been sent.')
  );
};

const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    await authService.resetPasswordWithToken(token, newPassword);
    return res.status(200).json(
      createResponse(true, null, 'Password has been reset successfully. Please log in with your new password.')
    );
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json(
      createResponse(false, null, status === 400 ? error.message : 'Failed to reset password', status)
    );
  }
};

// Get current user profile (protected route)
const getProfile = async (req, res) => {
  try {
    // User is attached to request by JWT middleware
    const userId = req.user.id;
    
    // Get user from database (without password)
    const user = await authService.findUserByEmail(req.user.email);
    
    if (!user) {
      return res.status(404).json(
        createResponse(false, null, 'User not found', 404)
      );
    }
    
    // Formatted user response via helper (removes password, adds modules)
    const userWithModules = formatUserResponse(user);
    
    // Added by Qaisar: Attach global clinic info for Print Receipts and headers
    let clinic_info = null;
    if (userWithModules.clinic_id) {
      const clinicRes = await executeQuery(`SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`, [userWithModules.clinic_id]);
      if (clinicRes.length > 0) {
        clinic_info = sanitizeClinicObject(clinicRes[0]);
        clinic_info.file_tokens = buildFileTokens(
          [clinic_info.logo, clinic_info.header_image, clinic_info.footer_image, clinic_info.watermark_image, clinic_info.bill_header_image, userWithModules.profile_picture],
          clinic_info.id
        );
      }
    }
    
    res.status(200).json(
      createResponse(true, { ...userWithModules, clinic_info }, 'Profile retrieved successfully')
    );
  } catch (error) {
    console.error('Get profile error:', error);
    
    res.status(500).json(
      createResponse(false, null, 'Failed to retrieve profile', 500)
    );
  }
};

// Health check for auth service
const authHealthCheck = async (req, res) => {
  try {
    res.status(200).json(
      createResponse(true, {
        service: 'authentication',
        status: 'healthy',
        timestamp: new Date().toISOString(),
        googleOAuth: {
          configured: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
        }
      }, 'Authentication service is healthy')
    );
  } catch (error) {
    console.error('Auth health check error:', error);
    
    res.status(500).json(
      createResponse(false, null, 'Authentication service unhealthy', 500)
    );
  }
};

// Added by Qaisar: Local authentication - Register
const register = async (req, res) => {
  try {
    const { role: _ignoredRole, clinic_id: _ignoredClinicId, status: _ignoredStatus, billing_status: _ignoredBillingStatus, ...safeBody } = req.body || {};
    const userData = {
      ...safeBody,
      role: 'admin',
      clinic_id: null
    };
    
    // Basic validation
    if (!userData.email || !userData.password || !userData.name) {
      return res.status(400).json(
        createResponse(false, null, 'Name, email, and password are required', 400)
      );
    }

    // Call service to register
    const user = await authService.registerUser(userData);
    
    // Generate auth response with JWT token
    const authResponse = authService.generateAuthResponse(user);
    
    res.status(201).json(
      createResponse(true, authResponse, 'Registration successful', 201)
    );
  } catch (error) {
    console.error('Registration error:', error);
    if (error.message === 'Email already registered') {
       return res.status(409).json(
         createResponse(false, null, error.message, 409)
       );
    }
    
    res.status(500).json(
      createResponse(false, null, 'Registration failed', 500)
    );
  }
};

// Added by Qaisar: Local authentication - Login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Basic validation
    if (!email || !password) {
      return res.status(400).json(
        createResponse(false, null, 'Email and password are required', 400)
      );
    }

    // Call service to login
    const user = await authService.loginUser(email, password);
    
    if (!user) {
      auditService.logSecurityEvent({
        eventType: 'LOGIN_FAILED',
        ipAddress: req.ip,
        targetType: 'user',
        targetId: maskEmail(email),
        outcome: 'DENIED',
        details: { reason: 'invalid_credentials' }
      });
      return res.status(401).json(
        createResponse(false, null, 'Invalid email or password', 401)
      );
    }

    auditService.logSecurityEvent({
      eventType: 'LOGIN_SUCCESS',
      actorUserId: user.id,
      clinicId: user.clinic_id,
      ipAddress: req.ip,
      targetType: 'user',
      targetId: String(user.id),
      outcome: 'SUCCESS'
    });
    
    // Generate auth response with JWT token
    const authResponse = authService.generateAuthResponse(user);
    
    // Quick Fix: Attach clinic_info on fresh login so PDF receipts work without F5 refresh
    if (user.clinic_id) {
      const clinicRes = await executeQuery(`SELECT ${SAFE_CLINIC_COLUMNS} FROM clinics WHERE id = ?`, [user.clinic_id]);
      if (clinicRes.length > 0) {
        const safeClinic = sanitizeClinicObject(clinicRes[0]);
        safeClinic.file_tokens = buildFileTokens(
          [safeClinic.logo, safeClinic.header_image, safeClinic.footer_image, safeClinic.watermark_image, safeClinic.bill_header_image, user.profile_picture],
          safeClinic.id
        );
        authResponse.user.clinic_info = safeClinic;
      }
    }
    
    res.status(200).json(
      createResponse(true, authResponse, 'Login successful')
    );
  } catch (error) {
    console.error('Login error:', error);
    
    if (error.message.includes('deactivated') || error.message.includes('login with Google') || error.message.includes('suspended') || error.message.includes('expired')) {
      return res.status(403).json(
        createResponse(false, null, error.message, 403)
      );
    }
    
    res.status(500).json(
      createResponse(false, null, 'Login failed', 500)
    );
  }
};

// Added by Qaisar: Register Receptionist controller (Restricted endpoint)
const registerReceptionist = async (req, res) => {
  try {
    const userData = req.body;
    
    // Basic validation
    if (!userData.email || !userData.password || !userData.name) {
      return res.status(400).json(
        createResponse(false, null, 'Name, email, and password are required', 400)
      );
    }

    // Attempt to register the receptionist role through the service layer
    const user = await authService.registerReceptionist(userData);
    
    // Generate auth response if we want the token immediately (optional for receptionists being created by doctors, but commonly expected format)
    const authResponse = authService.generateAuthResponse(user);
    
    res.status(201).json(
      createResponse(true, authResponse, 'Receptionist registered successfully', 201)
    );
  } catch (error) {
    console.error('Receptionist Registration error:', error);
    if (error.message === 'Email already registered') {
       return res.status(409).json(
         createResponse(false, null, error.message, 409)
       );
    }
    
    res.status(500).json(
      createResponse(false, null, 'Receptionist Registration failed', 500)
    );
  }
};

// Added by Qaisar: Complete Tutorial
const completeTutorial = async (req, res) => {
  try {
    const userId = req.user.id;
    
    await executeQuery('UPDATE users SET tutorial_completed = TRUE WHERE id = ?', [userId]);

    res.status(200).json(
      createResponse(true, null, 'Tutorial marked as completed')
    );
  } catch (error) {
    console.error('Complete tutorial error:', error);
    res.status(500).json(
      createResponse(false, null, 'Failed to update tutorial status', 500)
    );
  }
};

// Added by Qaisar: Accept Consultation
const acceptConsultation = async (req, res) => {
  try {
    const userId = req.user.id;
    
    await executeQuery('UPDATE users SET consultation_accepted = TRUE WHERE id = ?', [userId]);

    res.status(200).json(
      createResponse(true, null, 'Consultation agreement accepted')
    );
  } catch (error) {
    console.error('Accept consultation error:', error);
    res.status(500).json(
      createResponse(false, null, 'Failed to update consultation status', 500)
    );
  }
};

const {
  calculateDynamicCheckoutAmount,
  computeRemainingCreditsInr,
  consumePaymentForClinic,
} = require('../services/paymentOrder.service');

// Upgrade Plan (requires verified Razorpay payment or server-verified ₹0 proration)
const upgradePlan = async (req, res) => {
  try {
    const userId = req.user.id;
    if (req.user?.role !== 'admin') {
      return res.status(403).json(createResponse(false, null, 'Only clinic admins can manage subscriptions', 403));
    }

    // Get user's clinic_id
    const userRes = await executeQuery('SELECT clinic_id FROM users WHERE id = ?', [userId]);
    if (userRes.length === 0 || !userRes[0].clinic_id) {
       return res.status(400).json(createResponse(false, null, 'No associated clinic found', 400));
    }

    const clinicId = userRes[0].clinic_id;
    const {
      planType,
      billingCycle,
      extraDoctors,
      isAddSlotsMode,
      addedSlots,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      payment_id,
      payment_method,
      payment_email,
      payment_contact,
      selectedDoctors,
      doctorIdToReactivate
    } = req.body;

    // Recompute authoritative checkout total on the server (never trust req.body.amountPaid)
    const serverCheckout = await calculateDynamicCheckoutAmount(clinicId, {
      planType,
      billingCycle,
      extraDoctors,
      isAddSlotsMode,
      addedSlots,
    });

    const resolvedPaymentId = razorpay_payment_id || payment_id || null;
    if (serverCheckout.totalPaise > 0) {
      await consumePaymentForClinic({
        clinic_id: clinicId,
        razorpay_order_id,
        razorpay_payment_id: resolvedPaymentId,
        razorpay_signature,
        expected_amount_paise: serverCheckout.totalPaise,
      });
    }

    const authoritativeAmountPaid = serverCheckout.totalInr;

    // Fetch current clinic details to check existing end date
    const clinicRes = await executeQuery('SELECT subscription_end_date, extra_doctors FROM clinics WHERE id = ?', [clinicId]);
    const currentEndDate = clinicRes[0]?.subscription_end_date;
    const currentExtra = clinicRes[0]?.extra_doctors || 0;
    const isActive = currentEndDate && moment(currentEndDate).tz(CLINIC_TIMEZONE).isAfter(moment().tz(CLINIC_TIMEZONE));

    let finalSubscriptionEndDate;
    let finalExtraDoctors;

    if (serverCheckout.isAddSlotsMode && isActive) {
      // ✅ If just adding slots to an active plan, DO NOT reset the end date
      finalSubscriptionEndDate = currentEndDate;
      // ✅ Accumulate extra doctors instead of overwriting
      finalExtraDoctors = currentExtra + serverCheckout.addedSlots;
    } else {
      // 🆕 For NEW plans or UPGRADES (or if expired), calculate a fresh end date from today
      const daysToAdd = serverCheckout.billingCycle === 'yearly' ? 365 : 30;
      finalSubscriptionEndDate = moment().tz(CLINIC_TIMEZONE).add(daysToAdd, 'days').format('YYYY-MM-DD HH:mm:ss');
      // ✅ Completely overwrite extra doctors based on new configuration
      finalExtraDoctors = serverCheckout.extraDoctors;
    }

    const paidAtIst = getClinicNowDateTime();
    if (serverCheckout.isAddSlotsMode && isActive) {
      // Preserve existing cycle's last_payment_amount and last_payment_date so future proration credits stay accurate
      await executeQuery(
        `UPDATE clinics SET 
          subscription_status = 'active', 
          subscription_end_date = ?, 
          plan_type = ?, 
          billing_cycle = ?, 
          extra_doctors = ?
         WHERE id = ?`,
        [finalSubscriptionEndDate, serverCheckout.planType, serverCheckout.billingCycle, finalExtraDoctors, clinicId]
      );
    } else {
      await executeQuery(
        `UPDATE clinics SET 
          subscription_status = 'active', 
          subscription_end_date = ?, 
          plan_type = ?, 
          billing_cycle = ?, 
          extra_doctors = ?,
          last_payment_amount = ?,
          last_payment_date = ?
         WHERE id = ?`,
        [finalSubscriptionEndDate, serverCheckout.planType, serverCheckout.billingCycle, finalExtraDoctors, serverCheckout.baseSubtotal, paidAtIst, clinicId]
      );
    }

    // If switching/downgrading to single plan, suspend all existing doctors (admin is role 'admin' so they are spared)
    if (!serverCheckout.isAddSlotsMode && serverCheckout.planType === 'single') {
      await executeQuery(`
        UPDATE users 
        SET billing_status = 'suspended_by_plan' 
        WHERE clinic_id = ? AND role IN ('doctor', 'receptionist')
      `, [clinicId]);
    } else if (!serverCheckout.isAddSlotsMode && serverCheckout.planType === 'multiple' && Array.isArray(selectedDoctors)) {
      if (selectedDoctors.length > 0) {
        const placeholders = selectedDoctors.map(() => '?').join(',');

        // Suspend unselected ones
        await executeQuery(`
          UPDATE users 
          SET billing_status = 'suspended_by_plan' 
          WHERE clinic_id = ? AND role = 'doctor' AND id NOT IN (${placeholders})
        `, [clinicId, ...selectedDoctors]);

        // Reactivate selected ones
        await executeQuery(`
          UPDATE users 
          SET billing_status = 'active'
          WHERE clinic_id = ? AND role = 'doctor' AND id IN (${placeholders})
        `, [clinicId, ...selectedDoctors]);
      } else {
        // User selected NO doctors, suspend all doctors
        await executeQuery(`
          UPDATE users 
          SET billing_status = 'suspended_by_plan' 
          WHERE clinic_id = ? AND role = 'doctor'
        `, [clinicId]);
      }

      // Since it's a multiple plan, all receptionists get reactivated automatically
      await executeQuery(`
        UPDATE users 
        SET billing_status = 'active' 
        WHERE clinic_id = ? AND role = 'receptionist'
      `, [clinicId]);
    }

    // Generate invoice record based on transaction type
    if (serverCheckout.isAddSlotsMode) {
      const slotPlanName = `${serverCheckout.planType === 'multiple' ? 'Pro' : 'Starter'} ${serverCheckout.billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} (+${serverCheckout.addedSlots || 1} Dr)`;
      await executeQuery(
        `INSERT INTO subscription_history (clinic_id, plan, payment_id, payment_method, payment_email, payment_contact, amount_paid, status, type, extra_doctors_count, created_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', 'ADD_DOCTOR', ?, ?)`,
         [clinicId, slotPlanName, resolvedPaymentId, payment_method || null, payment_email || null, payment_contact || null, authoritativeAmountPaid, serverCheckout.addedSlots || 1, paidAtIst]
      );
    } else {
      const planName = serverCheckout.planType === 'multiple'
        ? `Pro ${serverCheckout.billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} (Incl. Admin + 3 Doctors)`
        : `Starter ${serverCheckout.billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} (Incl. Admin)`;
      await executeQuery(
        `INSERT INTO subscription_history (clinic_id, plan, payment_id, payment_method, payment_email, payment_contact, amount_paid, status, type, extra_doctors_count, created_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', 'NEW', ?, ?)`,
         [clinicId, planName, resolvedPaymentId, payment_method || null, payment_email || null, payment_contact || null, authoritativeAmountPaid, serverCheckout.extraDoctors || 0, paidAtIst]
      );
    }

    // Attempt to automatically reactivate the requested doctor if specified
    if (doctorIdToReactivate) {
      await executeQuery(`
        UPDATE users 
        SET billing_status = 'active'
        WHERE clinic_id = ? AND id = ? AND role = 'doctor'
      `, [clinicId, doctorIdToReactivate]);
    }

    auditService.logSecurityEvent({
      eventType: 'PLAN_UPGRADE',
      actorUserId: userId,
      clinicId,
      ipAddress: req.ip,
      targetType: 'subscription',
      targetId: serverCheckout.planType,
      outcome: 'SUCCESS',
      details: { billingCycle: serverCheckout.billingCycle, isAddSlotsMode: !!serverCheckout.isAddSlotsMode }
    });

    return res.status(200).json(
      createResponse(true, null, 'Plan upgraded and invoice generated successfully')
    );
  } catch (error) {
    logToFile('ERROR in upgradePlan: ' + error.message);
    console.error('Upgrade plan error:', error.message);
    const statusCode = /verified|payment|required|invalid|mismatch|already|clinic/i.test(error.message) ? 400 : 500;
    return res.status(statusCode).json(
      createResponse(false, null, statusCode === 400 ? error.message : 'Failed to update plan status', statusCode)
    );
  }
};

const calculateUpgrade = async (req, res) => {
  try {
    const userId = req.user.id;

    const userRes = await executeQuery('SELECT clinic_id FROM users WHERE id = ?', [userId]);
    if (!userRes || userRes.length === 0 || !userRes[0].clinic_id) {
      return res.status(200).json(createResponse(true, { credits: 0 }));
    }
    const clinicId = userRes[0].clinic_id;

    const clinicRes = await executeQuery('SELECT * FROM clinics WHERE id = ?', [clinicId]);
    const clinic = clinicRes[0];
    if (!clinic) {
      return res.status(200).json(createResponse(true, { credits: 0 }));
    }

    const credits = computeRemainingCreditsInr(clinic);
    res.status(200).json(createResponse(true, { credits }));
  } catch (error) {
    res.status(500).json(createResponse(false, null, error.message, 500));
  }
};

const recordPaymentFailure = async (req, res) => {
  logToFile(`recordPaymentFailure START: user=${req.user?.id} planType=${req.body?.planType || 'unknown'} billingCycle=${req.body?.billingCycle || 'unknown'}`);
  try {
    const userId = req.user.id;
    
    const userRes = await executeQuery('SELECT clinic_id FROM users WHERE id = ?', [userId]);
    if (userRes.length === 0 || !userRes[0].clinic_id) {
       return res.status(400).json(createResponse(false, null, 'No associated clinic found', 400));
    }
    
    const clinicId = userRes[0].clinic_id;
    const { 
      planType, 
      billingCycle, 
      amount, 
      reason,
      payment_id,
      order_id
    } = req.body;
    
    const planName = planType === 'multiple' 
      ? `Pro ${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} (Failed)`
      : `Starter ${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} (Failed)`;

    await executeQuery(
      `INSERT INTO subscription_history (clinic_id, plan, payment_id, amount_paid, status, type, created_at) 
       VALUES (?, ?, ?, ?, 'failed', 'NEW', ?)`,
       [clinicId, planName, payment_id || order_id || null, amount || 0, getClinicNowDateTime()]
    );

    return res.status(200).json(
      createResponse(true, null, 'Failed payment recorded successfully')
    );
  } catch (error) {
    logToFile('ERROR in recordPaymentFailure: ' + error.message);
    console.error('Record payment failure error:', safeErrorMeta(error));
    res.status(500).json(
      createResponse(false, null, 'Failed to record payment failure', 500)
    );
  }
};

const getClinicStaff = async (req, res) => {
  try {
    const userId = req.user.id;
    
    const userRes = await executeQuery('SELECT clinic_id FROM users WHERE id = ?', [userId]);
    const clinicId = userRes[0].clinic_id;
    
    // Fetch all users for this clinic including admin (primary doctor), doctors, and receptionists
    const staff = await executeQuery(
      'SELECT id, name, email, role, status, billing_status, profile_picture FROM users WHERE clinic_id = ? AND role IN ("doctor", "receptionist", "admin")',
      [clinicId]
    );
    
    res.status(200).json(createResponse(true, staff));
  } catch (error) {
    res.status(500).json(createResponse(false, null, 'Failed to fetch clinic staff', 500));
  }
};

module.exports = {
  googleAuthCallback,
  googleAuthFailure,
  exchangeGoogleCode,
  forgotPassword,
  resetPassword,
  logout,
  getProfile,
  authHealthCheck,
  register,
  login,
  registerReceptionist,
  completeTutorial,
  acceptConsultation,
  upgradePlan,
  recordPaymentFailure,
  calculateUpgrade,
  getClinicStaff
};

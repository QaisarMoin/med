const crypto = require('crypto');
const { pool, executeQuery } = require('../config/db');
const { hashPassword, generateDefaultPassword, comparePassword } = require('../utils/password.util');
const { generateToken } = require('../utils/jwt.util');
const { formatUserResponse } = require('../utils/auth.util');
const trackingService = require('./tracking.service');
const clinicTypeService = require('./clinicType.service');
const mailerService = require('./mailer.service');
const moment = require('moment-timezone');
const { CLINIC_TIMEZONE, getClinicNowDateTime, getClinicNowAdd } = require('../utils/clinicDate.util');
const { maskEmail, safeErrorMeta } = require('../utils/logRedactor.util');

// Short-lived one-time OAuth exchange store (60s TTL, single-use)
const oauthExchangeStore = new Map();
const OAUTH_CODE_TTL_MS = 60 * 1000;

const createOAuthExchangeCode = (authResponse) => {
  const now = Date.now();
  for (const [k, v] of oauthExchangeStore.entries()) {
    if (v.expiresAt <= now) oauthExchangeStore.delete(k);
  }
  const code = crypto.randomBytes(32).toString('hex');
  oauthExchangeStore.set(code, {
    authResponse,
    expiresAt: now + OAUTH_CODE_TTL_MS,
  });
  return code;
};

const exchangeOAuthCode = (code) => {
  if (!code || typeof code !== 'string') return null;
  const entry = oauthExchangeStore.get(code);
  oauthExchangeStore.delete(code); // Always single-use
  if (!entry || entry.expiresAt <= Date.now()) {
    return null;
  }
  return entry.authResponse;
};

const ensurePasswordResetTable = async () => {
  await executeQuery(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      token_hash CHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      used_at DATETIME DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_token_hash (token_hash),
      INDEX idx_reset_user (user_id)
    )
  `);
};

// Find user by email
const findUserByEmail = async (email) => {
  try {
    const query = `
      SELECT id, name, email, gender, organization_name, password, status, billing_status,
             google_id, profile_picture, email_verified, role, clinic_id, tutorial_completed, consultation_accepted, created_at, updated_at
      FROM users 
      WHERE email = ?
    `;
    
    const users = await executeQuery(query, [email]);
    return users.length > 0 ? users[0] : null;
  } catch (error) {
    console.error('Error finding user by email:', safeErrorMeta(error));
    throw error;
  }
};

// Check if user is allowed to access the system (plan logic, disabled, etc.)
const checkUserAccess = async (user) => {
  if (user.status !== 'active') {
    throw new Error('Your account is deactivated. Please contact Doaguru Team.');
  }
  if (user.billing_status === 'suspended_by_plan') {
    throw new Error('Your account is suspended due to clinic plan constraints. Please contact your administrator.');
  }
  
  if (user.role !== 'admin' && user.clinic_id) {
    const clinicRes = await executeQuery('SELECT subscription_status, subscription_end_date, trial_end_date FROM clinics WHERE id = ?', [user.clinic_id]);
    if (clinicRes.length > 0) {
      const clinic = clinicRes[0];
      const isTrial = clinic.subscription_status === 'trial';
      const rawEnd = isTrial ? clinic.trial_end_date : clinic.subscription_end_date;
      const endMoment = rawEnd
        ? (typeof rawEnd === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(rawEnd.trim()) && !rawEnd.includes('Z') && !/[+-]\d{2}:?\d{2}$/.test(rawEnd)
            ? moment.tz(rawEnd.trim().replace('T', ' ').slice(0, 19), 'YYYY-MM-DD HH:mm:ss', CLINIC_TIMEZONE)
            : moment(rawEnd).tz(CLINIC_TIMEZONE))
        : null;
      const nowMoment = moment().tz(CLINIC_TIMEZONE);
      if ((endMoment && endMoment.isValid() && nowMoment.isAfter(endMoment)) || clinic.subscription_status === 'expired') {
        throw new Error('Clinic subscription has expired. Please contact your administrator.');
      }
    }
  }
};

// Find user by Google ID
const findUserByGoogleId = async (googleId) => {
  try {
    const query = `
      SELECT id, name, email, gender, organization_name, password, status, billing_status,
             google_id, profile_picture, email_verified, role, clinic_id, tutorial_completed, consultation_accepted, created_at, updated_at
      FROM users 
      WHERE google_id = ?
    `;
    
    const users = await executeQuery(query, [googleId]);
    return users.length > 0 ? users[0] : null;
  } catch (error) {
    console.error('Error finding user by Google ID:', safeErrorMeta(error));
    throw error;
  }
};

// Create new user from Google OAuth
const createGoogleUser = async (googleProfile) => {
  try {
    const { email, name, googleId, profilePicture, verified } = googleProfile;
    
    // Generate default password and hash it
    const defaultPassword = generateDefaultPassword();
    const hashedPassword = await hashPassword(defaultPassword);
    
    const nowIst = getClinicNowDateTime();
    const query = `
      INSERT INTO users (
        name, email, password, status, billing_status, google_id, profile_picture, 
        email_verified, created_at, updated_at
      ) VALUES (?, ?, ?, 'active', 'active', ?, ?, ?, ?, ?)
    `;
    
    const params = [
      name,
      email,
      hashedPassword,
      googleId,
      profilePicture || null,
      verified || false,
      nowIst,
      nowIst
    ];
    
    const result = await executeQuery(query, params);
    
    // Return the created user without password
    return await findUserByEmail(email);
  } catch (error) {
    console.error('Error creating Google user:', safeErrorMeta(error));
    throw error;
  }
};

// Handle Google OAuth login/registration
const handleGoogleAuth = async (googleProfile) => {
  try {
    const { email, googleId } = googleProfile;
    
    // First check if user exists by Google ID
    let user = await findUserByGoogleId(googleId);
    
    if (user) {
      // User exists with Google ID - check access
      await checkUserAccess(user);
      
      console.log('Existing Google user logged in:', user.id, maskEmail(email));
      return user;
    }
    
    // Check if user exists by email (might have been created manually)
    user = await findUserByEmail(email);
    
    if (user) {
      // User exists by email but no Google ID - require verified Google email before linking (2.3)
      if (!googleProfile.verified) {
        throw new Error('Google account email must be verified before linking an existing account.');
      }

      // User exists by email but no Google ID - update with Google ID
      const updateQuery = `
        UPDATE users 
        SET google_id = ?, profile_picture = ?, email_verified = ?, updated_at = ?
        WHERE id = ?
      `;
      
      await executeQuery(updateQuery, [
        googleId,
        googleProfile.profilePicture || user.profile_picture,
        googleProfile.verified || user.email_verified,
        getClinicNowDateTime(),
        user.id
      ]);
      
      // Check access
      await checkUserAccess(user);
      
      console.log('Existing email user linked to Google:', user.id, maskEmail(email));
      return await findUserByEmail(email);
    }
    
    // User doesn't exist - require verified Google email before creating user (2.3)
    if (!googleProfile.verified) {
      throw new Error('Google account email must be verified before registration.');
    }

    // User doesn't exist - create new user
    console.log('Creating new Google user:', maskEmail(email));
    user = await createGoogleUser(googleProfile);
    
    return user;
  } catch (error) {
    console.error('Google auth error:', safeErrorMeta(error));
    throw error;
  }
};

// Generate user response with JWT token
const generateAuthResponse = (user) => {
  try {
    const userPayload = formatUserResponse(user);
    
    // Generate JWT token
    const token = generateToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      clinic_id: user.clinic_id
    });
    
    return {
      user: userPayload,
      token,
      expiresIn: '24h'
    };
  } catch (error) {
    console.error('Error generating auth response:', error);
    throw error;
  }
};

// Logout user (dummy implementation for now)
const logoutUser = async () => {
  // In a real implementation, you might:
  // - Add token to blacklist
  // - Clear session data
  // - Update last logout time
  
  console.log('User logged out successfully');
  return { message: 'Logged out successfully' };
};

// Added by Qaisar: Register a new user with email and password, creating a clinic if Doctor
const registerUser = async (userData) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const { 
      email, password, name, gender, organization_name, role, 
      clinic_name, clinic_address, clinic_phone, clinic_id, mobile_number,
      target_plan_type, target_billing_cycle
    } = userData;

    // Check if user already exists
    const existingUserQuery = 'SELECT id FROM users WHERE email = ?';
    const [existingUsers] = await connection.query(existingUserQuery, [email]);
    if (existingUsers.length > 0) {
      throw new Error('Email already registered');
    }

    // Hash the password
    const hashedPassword = await hashPassword(password);

    // Default to 'doctor' unless explicitly provided
    let userRole = 'doctor';
    if (role === 'receptionist' || role === 'Receptionist') userRole = 'receptionist';
    else if (role === 'admin' || role === 'Admin') userRole = 'admin';

    // Insert user into database
    const nowIst = getClinicNowDateTime();
    const insertUserQuery = `
      INSERT INTO users (
        name, email, password, gender, organization_name, mobile_number, status,
        email_verified, role, clinic_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', false, ?, ?, ?, ?)
    `;
    // For receptionists and doctors registered by an admin, they MUST have a clinic_id assigned
    const finalClinicId = (userRole === 'receptionist' || userRole === 'doctor') ? (clinic_id || null) : null;
    
    const userParams = [
      name, email, hashedPassword, gender || null, organization_name || null, mobile_number || null, userRole, finalClinicId, nowIst, nowIst
    ];
    
    const [userResult] = await connection.query(insertUserQuery, userParams);
    const newUserId = userResult.insertId;

    let finalResultClinicId = finalClinicId;
    // If the user is an admin, they are creating a new clinic
    if (userRole === 'admin') {
      const cName = clinic_name || organization_name || `${name}'s Clinic`;
      const trialEndIst = getClinicNowAdd(14, 'days');

      const insertClinicQuery = `
        INSERT INTO clinics (
          name, address, phone, doctor_id, trial_start_date, trial_end_date, subscription_status,
          auto_renew, target_plan_type, target_billing_cycle,
          created_at, updated_at
        ) 
        VALUES (?, ?, ?, ?, ?, ?, 'trial', 1, ?, ?, ?, ?)
      `;
      
      const [clinicResult] = await connection.query(insertClinicQuery, [
        cName, 
        clinic_address || null, 
        clinic_phone || null, 
        newUserId,
        nowIst,
        trialEndIst,
        target_plan_type || 'single',
        target_billing_cycle || 'monthly',
        nowIst,
        nowIst
      ]);
      const newClinicId = clinicResult.insertId;
      finalResultClinicId = newClinicId;

      // Update the user's clinic_id to link them to their newly created clinic
      await connection.query('UPDATE users SET clinic_id = ? WHERE id = ?', [newClinicId, newUserId]);

      // Automatically assign default 'General Clinic' to the new clinic
      try {
        await clinicTypeService.assignDefaultGeneralClinic(newClinicId, connection);
      } catch (typeErr) {
        console.warn('Warning: Failed to assign default General Clinic type on registration:', typeErr.message);
      }
    }

    // Return the created user without an extra DB hop
    await connection.commit();

    // Fire server-side tracking event for CompleteRegistration
    trackingService.trackEvent({
      event: 'CompleteRegistration',
      eventId: `signup_${newUserId}`,
      user: { email, name, phone: mobile_number },
      customData: { role: userRole, clinic_id: finalResultClinicId }
    }).catch(err => console.warn('Registration tracking warning:', err.message));

    return {
      id: newUserId,
      name,
      email,
      gender: gender || null,
      organization_name: organization_name || null,
      password: hashedPassword,
      status: 'active',
      billing_status: 'active',
      google_id: null,
      profile_picture: null,
      email_verified: 0,
      role: userRole,
      clinic_id: finalResultClinicId,
      tutorial_completed: 0,
      consultation_accepted: 0,
      created_at: new Date(),
      updated_at: new Date()
    };
  } catch (error) {
    await connection.rollback();
    console.error('Error registering user:', error);
    throw error;
  } finally {
    connection.release();
  }
};

// Added by Qaisar: Login user with email and password
const loginUser = async (email, password) => {
  try {
    // Find user by email
    const user = await findUserByEmail(email);
    
    // If no user found, return null (handled by controller as invalid credentials)
    if (!user) {
      return null;
    }

    // Checking if user has a password (they might be a Google-only auth user if they haven't set a password)
    if (!user.password) {
       throw new Error('Please login with Google.');
    }

    // Compare provided password with hashed password
    const isMatch = await comparePassword(password, user.password);
    
    if (!isMatch) {
      return null;
    }

    // Check access
    await checkUserAccess(user);

    return user;
  } catch (error) {
    console.error('Login error:', error);
    throw error;
  }
};

const requestPasswordReset = async (email, clientBaseUrl) => {
  const user = await findUserByEmail(String(email || '').trim().toLowerCase());
  if (!user || user.status !== 'active') {
    return; // Identical response prevents account enumeration
  }

  await ensurePasswordResetTable();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 20 * 60 * 1000); // 20-minute single-use token

  await executeQuery('DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL', [user.id]);
  await executeQuery(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [user.id, tokenHash, expiresAt]
  );

  const resetUrl = `${String(clientBaseUrl || '').replace(/\/$/, '')}/reset-password?token=${rawToken}`;
  await mailerService.sendPasswordResetEmail(user.email, user.name, resetUrl);
};

const resetPasswordWithToken = async (rawToken, newPassword) => {
  await ensurePasswordResetTable();
  const tokenHash = crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
  const rows = await executeQuery(
    'SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?',
    [tokenHash]
  );

  if (!rows || rows.length === 0) {
    const err = new Error('Invalid or expired password reset token.');
    err.statusCode = 400;
    throw err;
  }

  const record = rows[0];
  if (record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
    const err = new Error('Invalid or expired password reset token.');
    err.statusCode = 400;
    throw err;
  }

  const hashedPassword = await hashPassword(newPassword);
  const upd = await executeQuery(
    'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ? AND used_at IS NULL',
    [record.id]
  );
  if (!upd || upd.affectedRows === 0) {
    const err = new Error('Password reset token has already been used.');
    err.statusCode = 400;
    throw err;
  }

  await executeQuery(
    'UPDATE users SET password = ?, updated_at = ? WHERE id = ?',
    [hashedPassword, getClinicNowDateTime(), record.user_id]
  );
};

module.exports = {
  findUserByEmail,
  findUserByGoogleId,
  createGoogleUser,
  handleGoogleAuth,
  generateAuthResponse,
  createOAuthExchangeCode,
  exchangeOAuthCode,
  requestPasswordReset,
  resetPasswordWithToken,
  logoutUser,
  registerUser,
  loginUser
};

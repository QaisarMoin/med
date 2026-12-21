const jwt = require('jsonwebtoken');
const moment = require('moment-timezone');
const { createResponse } = require('../utils/response.util');
const { executeQuery } = require('../config/db');
const { CLINIC_TIMEZONE } = require('../utils/clinicDate.util');
const { isTokenRevoked } = require('../utils/tokenRevocation.util');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('FATAL: JWT_SECRET environment variable is required');
  }
  return secret;
};

// Fail fast if JWT_SECRET is missing at startup
const JWT_SECRET = getJwtSecret();

// Routes allowed even when a clinic's trial/subscription has expired
const SUBSCRIPTION_ALLOWLIST_PREFIXES = [
  '/api/auth',
  '/api/subscription',
  '/api/payment',
  '/api/health',
  '/api/clinic',
];

const isSubscriptionAllowlisted = (req) => {
  const fullPath = `${req.baseUrl || ''}${req.path || ''}`.toLowerCase();
  if (!fullPath) return false;
  return SUBSCRIPTION_ALLOWLIST_PREFIXES.some(
    (prefix) => fullPath === prefix || fullPath.startsWith(`${prefix}/`)
  );
};

const isClinicSubscriptionExpired = (clinic) => {
  if (!clinic || !clinic.subscription_status) return false;
  if (clinic.subscription_status === 'expired') return true;
  const rawEnd =
    clinic.subscription_status === 'trial'
      ? clinic.trial_end_date
      : clinic.subscription_end_date;
  if (!rawEnd) return false;
  const trimmed = typeof rawEnd === 'string' ? rawEnd.trim() : '';
  const endMoment =
    trimmed &&
    /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(trimmed) &&
    !trimmed.includes('Z') &&
    !/[+-]\d{2}:?\d{2}$/.test(trimmed)
      ? moment.tz(trimmed.replace('T', ' ').slice(0, 19), 'YYYY-MM-DD HH:mm:ss', CLINIC_TIMEZONE)
      : moment(rawEnd).tz(CLINIC_TIMEZONE);
  return endMoment.isValid() && moment().tz(CLINIC_TIMEZONE).isAfter(endMoment);
};

// Authenticate user and treat as doctor (single-login model)
const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json(
        createResponse(false, null, 'Authorization token required', 401)
      );
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    let decoded;
    try {
      const verifyOptions = { algorithms: ['HS256'] };
      if (process.env.JWT_ENFORCE_ISS_AUD === 'true') {
        verifyOptions.issuer = 'audio-doctor';
        verifyOptions.audience = 'audio-doctor-users';
      }
      decoded = jwt.verify(token, getJwtSecret(), verifyOptions);
      if (decoded.iss && decoded.iss !== 'audio-doctor') {
        throw new Error('Invalid token issuer');
      }
      if (decoded.aud && decoded.aud !== 'audio-doctor-users') {
        throw new Error('Invalid token audience');
      }
    } catch (jwtError) {
      return res.status(401).json(
        createResponse(false, null, 'Invalid or expired token. Please log in again.', 401)
      );
    }

    if (isTokenRevoked(token, decoded)) {
      return res.status(401).json(
        createResponse(false, null, 'Session has been logged out. Please log in again.', 401)
      );
    }

    // Verify user exists in database and is not suspended by clinic plan limits
    const userQuery = 'SELECT id, name, email, role, clinic_id, organization_name, billing_status FROM users WHERE id = ? AND status = ?';
    const users = await executeQuery(userQuery, [decoded.id, 'active']);

    if (users.length === 0) {
      return res.status(401).json(
        createResponse(false, null, 'User account not found or deactivated', 401)
      );
    }

    const user = users[0];

    if (user.billing_status === 'suspended_by_plan') {
      return res.status(401).json(
        createResponse(
          false,
          null,
          'Your account is suspended due to clinic plan constraints. Please contact your administrator.',
          401
        )
      );
    }

    // C8: Enforce clinic subscription/trial status server-side on non-allowlisted routes
    if (user.clinic_id && !isSubscriptionAllowlisted(req)) {
      const clinicRows = await executeQuery(
        'SELECT subscription_status, trial_end_date, subscription_end_date FROM clinics WHERE id = ?',
        [user.clinic_id]
      );
      if (clinicRows && clinicRows.length > 0 && isClinicSubscriptionExpired(clinicRows[0])) {
        return res.status(403).json(
          createResponse(false, null, 'Clinic subscription has expired. Please renew your plan to continue.', 403)
        );
      }
    }

    // Attach user info as doctor info (single-login model)
    req.doctor = {
      id: user.id, // userId becomes doctorId
      name: user.name,
      email: user.email,
      role: user.role,
      clinic_id: user.clinic_id,
      organization_name: user.organization_name
    };

    // Also attach to req.user for generic routes
    req.user = req.doctor;

    next();
  } catch (error) {
    console.error('Auth middleware error:', error.message);
    return res.status(500).json(
      createResponse(false, null, 'Authentication failed', 500)
    );
  }
};

// Added by Qaisar: Middleware to restrict access based on user role
const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    // Check if user object exists (authenticateUser must run first)
    if (!req.user || !req.user.role) {
      return res.status(403).json(
        createResponse(false, null, 'Access denied. Role not verified.', 403)
      );
    }

    // Check if the user's role is in the allowed string array
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json(
        createResponse(false, null, `Access denied. Requires one of roles: ${allowedRoles.join(', ')}`, 403)
      );
    }

    // Role passes, proceed to controller
    next();
  };
};

module.exports = {
  authenticateUser, // This replaces authenticateDoctor
  requireRole,
  JWT_SECRET
};

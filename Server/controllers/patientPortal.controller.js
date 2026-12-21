const jwt = require('jsonwebtoken');
const patientPortalService = require('../services/patientPortal.service');
const { createResponse } = require('../utils/response.util');
const { revokeToken, isTokenRevoked } = require('../utils/tokenRevocation.util');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('FATAL: JWT_SECRET environment variable is required');
  }
  return secret;
};

const handlePortalError = (res, error, fallbackMsg) => {
  const status = error.statusCode || 500;
  return res.status(status).json(
    createResponse(false, null, error.message || fallbackMsg, status)
  );
};

// Middleware verifying patient portal JWT scoped to clinicId
const authenticatePatientPortal = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return res.status(401).json(createResponse(false, null, 'Patient portal authentication required', 401));
    }
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'audio-doctor',
      audience: 'patient-portal'
    });
    if (decoded.type !== 'patient_portal') {
      return res.status(403).json(createResponse(false, null, 'Invalid portal token type', 403));
    }
    if (isTokenRevoked(token, decoded)) {
      return res.status(401).json(createResponse(false, null, 'Session has been logged out. Please login again.', 401));
    }
    const paramClinicId = Number(req.params.clinicId);
    if (paramClinicId && Number(decoded.clinic_id) !== paramClinicId) {
      return res.status(403).json(createResponse(false, null, 'Token does not belong to this clinic', 403));
    }
    req.portalUser = decoded;
    next();
  } catch (err) {
    return res.status(401).json(createResponse(false, null, 'Session expired. Please login again.', 401));
  }
};

const getClinicInfo = async (req, res) => {
  try {
    const { clinicId } = req.params;
    const clinic = await patientPortalService.getClinicPublicInfo(clinicId);
    if (!clinic) {
      return res.status(404).json(createResponse(false, null, 'Clinic not found', 404));
    }
    res.status(200).json(createResponse(true, clinic, 'Clinic details fetched'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to load clinic details');
  }
};

const checkIdentifier = async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { identifier } = req.body;
    const result = await patientPortalService.checkIdentifier(clinicId, identifier);
    res.status(200).json(createResponse(true, result, result.exists ? 'Patient found' : 'Patient not found'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to check patient identifier');
  }
};

const sendOtp = async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { identifier } = req.body;
    const result = await patientPortalService.sendOtp(clinicId, identifier);
    res.status(200).json(createResponse(true, result, 'OTP sent successfully'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to send OTP');
  }
};

const verifyOtp = async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { identifier, otp } = req.body;
    const result = await patientPortalService.verifyOtpAndLogin(clinicId, identifier, otp);
    res.status(200).json(createResponse(true, result, 'OTP verified successfully'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to verify OTP');
  }
};

const loginWithPassword = async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { identifier, password } = req.body;
    const result = await patientPortalService.loginWithPassword(clinicId, identifier, password);
    res.status(200).json(createResponse(true, result, 'Login successful'));
  } catch (error) {
    return handlePortalError(res, error, 'Login failed');
  }
};

const getProfile = async (req, res) => {
  try {
    const clinicId = req.portalUser.clinic_id;
    const result = await patientPortalService.getPortalProfile(clinicId, req.portalUser.patient_codes);
    res.status(200).json(createResponse(true, result, 'Portal profile fetched'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to fetch portal profile');
  }
};

const getHistory = async (req, res) => {
  try {
    const clinicId = req.portalUser.clinic_id;
    const allowedCodes = req.portalUser.patient_codes || [];
    const targetCode = req.query.patientCode || allowedCodes[0];
    const result = await patientPortalService.getPatientVisitHistory(clinicId, targetCode, allowedCodes);
    res.status(200).json(createResponse(true, result, 'Patient visit history fetched'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to load visit history');
  }
};

const setPassword = async (req, res) => {
  try {
    const clinicId = req.portalUser.clinic_id;
    const allowedCodes = req.portalUser.patient_codes || [];
    const { password, patientCode } = req.body;
    const result = await patientPortalService.setPortalPassword(clinicId, allowedCodes, password, patientCode || null);
    res.status(200).json(createResponse(true, result, 'Portal password updated successfully'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to update password');
  }
};

const logoutPortal = async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (token) {
      const decoded = jwt.decode(token);
      await revokeToken(token, decoded);
    }
    return res.status(200).json(createResponse(true, null, 'Logged out from patient portal'));
  } catch (error) {
    return handlePortalError(res, error, 'Failed to logout');
  }
};

module.exports = {
  authenticatePatientPortal,
  getClinicInfo,
  checkIdentifier,
  sendOtp,
  verifyOtp,
  loginWithPassword,
  getProfile,
  getHistory,
  setPassword,
  logoutPortal
};


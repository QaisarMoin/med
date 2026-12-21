const express = require('express');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const patientPortalController = require('../controllers/patientPortal.controller');
const { asyncHandler } = require('../middlewares/error.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');
const { verifyBotProtection } = require('../middlewares/botProtection.middleware');
const { validatePublicClinicToken } = require('../utils/publicToken.util');

const strictValidate = (schema) => validate(schema, 'body', { allowUnknown: false, stripUnknown: false });

const portalAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: false,
  message: {
    success: false,
    message: 'Too many requests. Please wait a few minutes and try again.',
    code: 429
  }
});

const portalOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: false,
  message: {
    success: false,
    message: 'Too many OTP attempts. Please try again after 15 minutes.',
    code: 429
  }
});

router.get('/:clinicId/clinic-info', validatePublicClinicToken, asyncHandler(patientPortalController.getClinicInfo));
router.post('/:clinicId/check', portalAuthLimiter, validatePublicClinicToken, strictValidate(schemas.portalCheck), asyncHandler(patientPortalController.checkIdentifier));
router.post('/:clinicId/send-otp', portalOtpLimiter, validatePublicClinicToken, strictValidate(schemas.portalSendOtp), verifyBotProtection, asyncHandler(patientPortalController.sendOtp));
router.post('/:clinicId/verify-otp', portalAuthLimiter, validatePublicClinicToken, strictValidate(schemas.portalVerifyOtp), asyncHandler(patientPortalController.verifyOtp));
router.post('/:clinicId/login-password', portalAuthLimiter, validatePublicClinicToken, strictValidate(schemas.portalLoginPassword), asyncHandler(patientPortalController.loginWithPassword));

router.get('/:clinicId/profile', patientPortalController.authenticatePatientPortal, asyncHandler(patientPortalController.getProfile));
router.get('/:clinicId/history', patientPortalController.authenticatePatientPortal, asyncHandler(patientPortalController.getHistory));
router.post('/:clinicId/set-password', patientPortalController.authenticatePatientPortal, strictValidate(schemas.portalSetPassword), asyncHandler(patientPortalController.setPassword));
router.post('/:clinicId/logout', asyncHandler(patientPortalController.logoutPortal));

module.exports = router;


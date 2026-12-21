const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');
const { loginLimiter, registerLimiter } = require('../middlewares/rateLimit.middleware');
const { verifyBotProtection } = require('../middlewares/botProtection.middleware');
const { getGoogleAuthUrl, handleGoogleCallback } = require('../config/passport');

const strictValidate = (schema) => validate(schema, 'body', { allowUnknown: false, stripUnknown: false });

// Google OAuth initiation
router.get('/google', getGoogleAuthUrl());

// Google OAuth callback
router.get('/google/callback', handleGoogleCallback(), authController.googleAuthCallback);

// Google OAuth one-time exchange endpoint (POST, avoids JWT in URL)
router.post('/google/exchange', loginLimiter, strictValidate(schemas.authOAuthExchange), authController.exchangeGoogleCode);

// Google OAuth failure
router.get('/google/failure', authController.googleAuthFailure);

// Local Email/Password Registration (rate-limited + Joi validated + bot protected)
router.post('/register', registerLimiter, strictValidate(schemas.authRegister), verifyBotProtection, authController.register);

// Local Email/Password Login (rate-limited + Joi validated)
router.post('/login', loginLimiter, strictValidate(schemas.authLogin), authController.login);

// Forgot / Reset Password (rate-limited, anti-enumeration, single-use expiring token)
router.post('/forgot-password', loginLimiter, strictValidate(schemas.authForgotPassword), authController.forgotPassword);
router.post('/reset-password', loginLimiter, strictValidate(schemas.authResetPassword), authController.resetPassword);

// Logout endpoint
router.post('/logout', authController.logout);

// Protected route - Get current user profile
router.get('/profile', authenticateUser, authController.getProfile);

// Protected route - Complete tutorial
router.post('/complete-tutorial', authenticateUser, authController.completeTutorial);

// Protected route - Accept consultation
router.post('/accept-consultation', authenticateUser, authController.acceptConsultation);

// Protected route - Upgrade Plan
router.post('/upgrade-plan', authenticateUser, strictValidate(schemas.authUpgradePlan), authController.upgradePlan);

// Protected route - Calculate Upgrade Credits
router.get('/calculate-upgrade', authenticateUser, authController.calculateUpgrade);

// Protected route - Record Payment Failure
router.post('/record-payment-failure', authenticateUser, strictValidate(schemas.authPaymentFailure), authController.recordPaymentFailure);

// Protected route - Get Clinic Staff members
router.get('/staff', authenticateUser, authController.getClinicStaff);

// Auth service health check
router.get('/health', authController.authHealthCheck);

module.exports = router;

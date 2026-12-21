const express = require('express');
const router = express.Router();
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { asyncHandler } = require('../middlewares/error.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');
const { whatsappLimiter } = require('../middlewares/rateLimit.middleware');
const whatsappController = require('../controllers/whatsapp.controller');

const strictValidate = (schema) => validate(schema, 'body', { allowUnknown: false, stripUnknown: false });

// GET /api/whatsapp/status — Check if WhatsApp is configured
router.get('/status', authenticateUser, asyncHandler(whatsappController.getStatus));

// POST /api/whatsapp/test — Admin-only test message to verify credentials
router.post('/test', authenticateUser, requireRole(['admin']), whatsappLimiter, strictValidate(schemas.whatsappTest), asyncHandler(whatsappController.testConnection));

// POST /api/whatsapp/send-text — Send a plain text message
router.post('/send-text', authenticateUser, requireRole(['admin', 'doctor', 'receptionist']), whatsappLimiter, strictValidate(schemas.whatsappSendText), asyncHandler(whatsappController.sendText));

// POST /api/whatsapp/send-reminder — Send a consultation appointment reminder
router.post('/send-reminder', authenticateUser, requireRole(['admin', 'doctor', 'receptionist']), whatsappLimiter, strictValidate(schemas.whatsappSendReminder), asyncHandler(whatsappController.sendReminder));

// POST /api/whatsapp/send-document — Send any document (PDF, etc.)
router.post('/send-document', authenticateUser, requireRole(['admin', 'doctor', 'receptionist']), whatsappLimiter, strictValidate(schemas.whatsappSendDocument), asyncHandler(whatsappController.sendDocument));

// POST /api/whatsapp/send-prescription — Send prescription PDF to patient
router.post('/send-prescription', authenticateUser, requireRole(['admin', 'doctor', 'receptionist']), whatsappLimiter, strictValidate(schemas.whatsappSendPrescription), asyncHandler(whatsappController.sendPrescription));

// GET /api/whatsapp/birthday-wishes-today — Admin-only preview of today's eligible birthday patients
router.get('/birthday-wishes-today', authenticateUser, requireRole(['admin']), asyncHandler(whatsappController.getTodayBirthdayPatients));

// POST /api/whatsapp/test-birthday-wishes — Admin-only trigger/test birthday wishes job on-demand
router.post('/test-birthday-wishes', authenticateUser, requireRole(['admin']), whatsappLimiter, strictValidate(schemas.whatsappTriggerBirthday), asyncHandler(whatsappController.triggerBirthdayWishes));

module.exports = router;

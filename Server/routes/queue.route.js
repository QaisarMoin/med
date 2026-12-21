const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const queueController = require('../controllers/queue.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');
const { queueVerifyLimiter } = require('../middlewares/rateLimit.middleware');
const { getJwtSecret } = require('../utils/jwt.util');
const { validatePublicClinicToken } = require('../utils/publicToken.util');

// Middleware for GET /:clinicId: allow clinic-scoped patient queue token (issued by /verify)
// OR authenticated clinic staff via authenticateUser.
const authenticateQueueViewer = (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
      if (decoded && decoded.purpose === 'queue_wait') {
        if (Number(decoded.clinic_id) !== Number(req.params.clinicId)) {
          return res.status(403).json({ success: false, message: 'Access denied for this clinic queue.' });
        }
        req.queueViewer = decoded;
        return next();
      }
    } catch (_) {
      // Fall through to authenticateUser which will reject invalid tokens consistently
    }
  }
  return authenticateUser(req, res, () => {
    if (Number(req.user?.clinic_id) !== Number(req.params.clinicId)) {
      return res.status(403).json({ success: false, message: 'Access denied for this clinic queue.' });
    }
    return next();
  });
};

// Verify patient by phone number (intentionally public, rate-limited + strictly scoped to clinic_id)
router.post('/verify', queueVerifyLimiter, validatePublicClinicToken, validate(schemas.queueVerify, 'body', { allowUnknown: false, stripUnknown: false }), queueController.verifyPatient);

// Get today's aggregated clinic screen queue (authenticated clinic staff)
// IMPORTANT: This MUST be defined before /:clinicId to avoid Express
// greedily matching "clinic-screen" as the :clinicId parameter.
router.get(
  '/clinic-screen/:clinicId',
  authenticateUser,
  (req, res, next) => {
    if (Number(req.user?.clinic_id) !== Number(req.params.clinicId)) {
      return res.status(403).json({ success: false, message: 'Access denied for this clinic screen.' });
    }
    next();
  },
  queueController.getClinicScreenQueue
);

// Get today's full queue for a clinic
router.get('/:clinicId', authenticateQueueViewer, queueController.getTodayQueue);

// --- PROTECTED ROUTES (doctors and receptionists only) ---

// Update a patient's queue status
router.patch(
  '/:patientId/status',
  authenticateUser,
  requireRole(['admin', 'doctor', 'receptionist']),
  validate(schemas.queueUpdateStatus, 'body', { allowUnknown: false, stripUnknown: false }),
  queueController.updateStatus
);

module.exports = router;

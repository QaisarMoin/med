const express = require('express');
const router = express.Router();
const { rateLimit } = require('express-rate-limit');
const patientController = require('../controllers/patient.controller');
const { validatePatient, validate, schemas } = require('../middlewares/validate.middleware');
const { verifyBotProtection } = require('../middlewares/botProtection.middleware');
const { validatePublicClinicToken } = require('../utils/publicToken.util');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { asyncHandler } = require('../middlewares/error.middleware');
const { patientReportsUpload } = require('../middlewares/upload.middleware');
const { verifyUploadedFilesMagic } = require('../utils/fileAccess.util');
const { normalizePhone } = require('../utils/patient.util');

// Added by Qaisar: Apply authentication and role authorization generically to these patient routes
const authAndRoleLayer = [authenticateUser, requireRole(['admin', 'doctor', 'receptionist'])];
const adminOrDoctorLayer = [authenticateUser, requireRole(['admin', 'doctor'])];

// Phone-based rate limiter for public self-registration (15 mins window, max 3 registrations per phone)
const publicRegisterLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 3,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => {
    const rawPhone = req.body?.phone;
    const normalized = rawPhone ? normalizePhone(rawPhone) : null;
    return normalized ? `phone_${normalized}` : (req.ip || 'unknown_ip');
  },
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: 'Too many registration requests for this phone number. Please wait 15 minutes before trying again.',
      code: 429
    });
  }
});

// Patient routes
router.post('/public/create', publicRegisterLimiter, validatePublicClinicToken, validatePatient, verifyBotProtection, asyncHandler(patientController.createPublicPatient));
router.post('/create', ...authAndRoleLayer, validatePatient, asyncHandler(patientController.createPatient));
router.get('/match', ...authAndRoleLayer, asyncHandler(patientController.matchPatients));
router.post('/reports/upload', ...authAndRoleLayer, patientReportsUpload.array('reports', 10), verifyUploadedFilesMagic, asyncHandler(patientController.uploadReports));
router.get('/reports/page', ...authAndRoleLayer, asyncHandler(patientController.getReportPage));
router.delete('/:patientId/reports', ...authAndRoleLayer, asyncHandler(patientController.deleteReport));
router.get('/all', ...authAndRoleLayer, asyncHandler(patientController.getAllPatients));
router.get('/all/admin', ...authAndRoleLayer, asyncHandler(patientController.getAllPatientsAdmin));
router.get('/vitals/thresholds', ...authAndRoleLayer, asyncHandler(patientController.getVitalsThresholds));
router.get('/critical', ...authAndRoleLayer, asyncHandler(patientController.getCriticalPatients));
router.get(
  '/dummy',
  (req, res, next) => {
    if (process.env.NODE_ENV === 'production') {
      return res.status(404).json({ success: false, message: 'Not found' });
    }
    return next();
  },
  asyncHandler(patientController.getDummyPatients)
);
router.get('/migrate-stale', ...authAndRoleLayer, asyncHandler(patientController.migrateStalePatientsToHold));
router.get('/get/:patientId', ...authAndRoleLayer, asyncHandler(patientController.getPatientById));
router.get('/:patientId/vitals-status', ...authAndRoleLayer, asyncHandler(patientController.getPatientVitalsStatus));
router.get('/:patientId/visits', ...authAndRoleLayer, asyncHandler(patientController.getPatientVisits));
router.get('/:patientId/portal-credentials', ...authAndRoleLayer, asyncHandler(patientController.getPortalCredentials));
router.put('/:patientId/portal-credentials', ...authAndRoleLayer, asyncHandler(patientController.updatePortalCredentials));
router.post('/:patientId/portal-preview-token', ...authAndRoleLayer, asyncHandler(patientController.getPortalPreviewToken));
router.put('/update/:patientId', ...authAndRoleLayer, validatePatient, asyncHandler(patientController.updatePatient));
router.put('/vitals/:patientId', ...authAndRoleLayer, asyncHandler(patientController.updateVitals));
router.patch('/status/:patientId', ...authAndRoleLayer, asyncHandler(patientController.updatePatientStatus));
router.patch('/:patientId/vital-status', ...authAndRoleLayer, validate(schemas.patientVitalStatus), asyncHandler(patientController.updateVitalStatus));
router.post('/:patientId/assign-doctor', ...authAndRoleLayer, asyncHandler(patientController.assignPatientToDoctor));
router.patch('/:patientId/assign-doctor', ...authAndRoleLayer, asyncHandler(patientController.assignPatientToDoctor));
router.get('/:patientId/transfers', ...authAndRoleLayer, asyncHandler(patientController.getPatientTransferHistory));
router.patch('/:patientCode/restore', authenticateUser, requireRole(['admin']), asyncHandler(patientController.restorePatient));
router.delete('/delete/:patientId', ...adminOrDoctorLayer, asyncHandler(patientController.deletePatient));

module.exports = router;



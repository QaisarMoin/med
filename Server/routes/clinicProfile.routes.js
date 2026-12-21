const express = require('express');
const router = express.Router();
const clinicProfileController = require('../controllers/clinicProfile.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { schemas, validate } = require('../middlewares/validate.middleware');
const { createResponse } = require('../utils/response.util');
const { verifyUploadedFilesMagic } = require('../utils/fileAccess.util');
const { validatePublicClinicToken } = require('../utils/publicToken.util');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const ALLOWED_CLINIC_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const BILL_HEADER_ALLOWED_TYPES = ALLOWED_CLINIC_IMAGE_TYPES;

// Ensure upload directory exists (sharing the signatures folder for simplicity)
const uploadDir = path.join(__dirname, '../uploads/signatures');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Fixed Multer storage configuration
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename with original extension
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const prefix = file.fieldname === 'bill_header_image' ? 'clinic-bill-header-' : 'clinic-logo-';
    cb(null, prefix + uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter to strictly allow JPG/PNG/WEBP images (blocks image/svg+xml XSS)
const fileFilter = (req, file, cb) => {
  if (ALLOWED_CLINIC_IMAGE_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const msg = file.fieldname === 'bill_header_image'
      ? 'Only JPG, PNG, and WEBP images are allowed for bill header'
      : 'Only JPG, PNG, and WEBP images are allowed (SVG is blocked for security)';
    const err = new Error(msg);
    err.statusCode = 400;
    cb(err, false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB max
  }
});

// GET /api/clinic/public/:clinicId - Fetch public clinic data (token-verified when ?pt= present or strict mode)
router.get('/public/:clinicId', validatePublicClinicToken, clinicProfileController.getPublicClinic);

// DELETE /api/clinic/account - Admin-triggered clinic account soft-deletion (12.3)
router.delete(
  '/account',
  authenticateUser,
  requireRole(['admin']),
  validate(schemas.clinicDeleteAccount, 'body', { allowUnknown: false, stripUnknown: false }),
  clinicProfileController.deleteClinicAccount
);

// GET /api/clinic - Fetch the user's clinic data
router.get('/', authenticateUser, clinicProfileController.getClinicProfile);

// GET /api/clinic/subscription-history - Fetch the clinic's billing/subscription history
router.get('/subscription-history', authenticateUser, clinicProfileController.getSubscriptionHistory);

const validateClinicBillSettings = (req, res, next) => {
  const { error, value } = schemas.clinicBillSettings.validate(req.body || {}, {
    abortEarly: false,
    allowUnknown: true,
    stripUnknown: false,
  });
  if (error) {
    // Clean up any files already written by multer before returning 400
    const allFiles = Object.values(req.files || {}).flat();
    for (const f of allFiles) {
      try {
        if (f?.path && fs.existsSync(f.path)) fs.unlinkSync(f.path);
      } catch (_) { }
    }
    const msg = error.details.map((d) => d.message).join(', ');
    return res.status(400).json(createResponse(false, null, `Validation error: ${msg}`, 400));
  }
  req.body = value;
  return next();
};

// PUT /api/clinic - Update clinic data (requires admin role)
router.put(
  '/',
  authenticateUser,
  requireRole(['admin']),
  upload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'header_image', maxCount: 1 },
    { name: 'footer_image', maxCount: 1 },
    { name: 'watermark_image', maxCount: 1 },
    { name: 'bill_header_image', maxCount: 1 }
  ]),
  verifyUploadedFilesMagic,
  validateClinicBillSettings,
  clinicProfileController.updateClinicProfile
);

module.exports = router;

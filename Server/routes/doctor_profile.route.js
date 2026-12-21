const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middlewares/auth.middleware');
const { asyncHandler } = require('../middlewares/error.middleware');
const { doctorProfileUpload } = require('../middlewares/upload.middleware');
const { verifyUploadedFilesMagic } = require('../utils/fileAccess.util');
const { getProfile, updateProfile } = require('../controllers/doctor_profile.controller');

// GET /api/doctor-profile — all authenticated roles
router.get('/', authenticateUser, asyncHandler(getProfile));

// PUT /api/doctor-profile — all authenticated roles (doctors get extra fields)
router.put(
  '/',
  authenticateUser,
  doctorProfileUpload.fields([
    { name: 'signature', maxCount: 1 },
    { name: 'profile_photo', maxCount: 1 }
  ]),
  verifyUploadedFilesMagic,
  asyncHandler(updateProfile)
);

module.exports = router;

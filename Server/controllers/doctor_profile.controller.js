const profileService = require('../services/doctor_profile.service');
const { createResponse } = require('../utils/response.util');
const path = require('path');
const fs = require('fs');

// GET /api/doctor-profile — fetch current user's full profile
const getProfile = async (req, res) => {
  try {
    const profile = await profileService.getProfile(req.user.id);
    if (!profile) return res.status(404).json(createResponse(false, null, 'Profile not found', 404));
    res.status(200).json(createResponse(true, profile, 'Profile retrieved successfully'));
  } catch (error) {
    throw error;
  }
};

const safeUnlinkUpload = (relativeUploadPath) => {
  if (!relativeUploadPath || !relativeUploadPath.startsWith('/uploads/')) return;
  const fullPath = path.join(__dirname, '..', relativeUploadPath.replace(/^\//, ''));
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch (_) {}
};

// PUT /api/doctor-profile — update name, designation, degrees, registration_number, signature, profile_photo
const updateProfile = async (req, res) => {
  const signatureFile = req.files?.signature?.[0];
  const profilePhotoFile = req.files?.profile_photo?.[0];

  try {
    const userId = req.user.id;
    const { name, designation, degrees, registration_number, remove_profile_photo } = req.body;

    // Enforce 200 KB limit on signature image specifically
    if (signatureFile && signatureFile.size > 200 * 1024) {
      safeUnlinkUpload(`/uploads/signatures/${signatureFile.filename}`);
      if (profilePhotoFile) safeUnlinkUpload(`/uploads/profiles/${profilePhotoFile.filename}`);
      return res.status(400).json(createResponse(false, null, 'Signature image must be under 200 KB', 400));
    }

    const existing = await profileService.getProfile(userId);

    // Parse degrees — frontend sends JSON string
    let parsedDegrees = [];
    try {
      parsedDegrees = degrees ? JSON.parse(degrees) : [];
    } catch {
      parsedDegrees = [];
    }

    // Update name for all roles
    if (name && name.trim()) {
      await profileService.updateUserName(userId, name.trim());
    }

    // Update or remove profile photo for all roles (doctor, admin, receptionist)
    if (profilePhotoFile) {
      const newPhotoPath = `/uploads/profiles/${profilePhotoFile.filename}`;
      await profileService.updateProfilePicture(userId, newPhotoPath);
      if (existing?.profile_picture) {
        safeUnlinkUpload(existing.profile_picture);
      }
    } else if (remove_profile_photo === 'true') {
      await profileService.updateProfilePicture(userId, null);
      if (existing?.profile_picture) {
        safeUnlinkUpload(existing.profile_picture);
      }
    }

    // Update doctor-specific profile fields
    const signaturePath = signatureFile
      ? `/uploads/signatures/${signatureFile.filename}`
      : undefined;

    await profileService.upsertProfile(userId, {
      designation: designation || '',
      degrees: parsedDegrees,
      registrationNumber: registration_number,
      signaturePath
    });

    if (signatureFile && existing?.signature) {
      safeUnlinkUpload(existing.signature);
    }

    const updated = await profileService.getProfile(userId);
    res.status(200).json(createResponse(true, updated, 'Profile updated successfully'));
  } catch (error) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json(createResponse(false, null, 'Uploaded image must be under 2 MB', 400));
    }
    throw error;
  }
};

module.exports = { getProfile, updateProfile };

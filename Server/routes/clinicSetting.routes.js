const express = require('express');
const router = express.Router();
const clinicSettingController = require('../controllers/clinicSetting.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');

// All routes require authentication
router.use(authenticateUser);

const adminOnly = requireRole(['admin']);
const adminOrDoctor = requireRole(['admin', 'doctor']);
const allStaffRoles = requireRole(['admin', 'doctor', 'receptionist']);

// --- MEDICINES ROUTES ---
router.get('/medicines',                 clinicSettingController.getMedicines);            // all roles can read
router.get('/medicines/memory',          clinicSettingController.getMedicineMemory);       // smart memory derived from saved Rx
router.get('/medicines/:id/substitutes', clinicSettingController.getMedicineSubstitutes); // same-salt substitutes
router.post('/medicines',                allStaffRoles, clinicSettingController.addMedicine);
router.put('/medicines/:id',             allStaffRoles, clinicSettingController.updateMedicine);
router.delete('/medicines/:id',          allStaffRoles, clinicSettingController.deleteMedicine);

// --- TESTS ROUTES ---
router.get('/tests',           clinicSettingController.getTests);           // all roles can read
router.get('/tests/memory',    clinicSettingController.getTestMemory);      // smart memory derived from saved Rx
router.get('/clinical/memory', clinicSettingController.getClinicalMemory);  // smart memory for diagnosis/notes/exam/history
router.post('/tests',       allStaffRoles, clinicSettingController.addTest);
router.put('/tests/:id',    allStaffRoles, clinicSettingController.updateTest);
router.delete('/tests/:id', allStaffRoles, clinicSettingController.deleteTest);

// --- PACKAGES ROUTES ---
router.get('/packages',            clinicSettingController.getPackages);   // all roles can read
router.post('/packages',           adminOrDoctor, clinicSettingController.addPackage);
router.put('/packages/:id',        adminOrDoctor, clinicSettingController.updatePackage);
router.put('/packages/:id/verify', adminOrDoctor, clinicSettingController.verifyPackage);
router.delete('/packages/:id',     adminOrDoctor, clinicSettingController.deletePackage);

module.exports = router;

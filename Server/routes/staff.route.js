const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staff.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');

const strictValidate = (schema) => validate(schema, 'body', { allowUnknown: false, stripUnknown: false });

// All staff routes are protected
router.use(authenticateUser);

// --- RECEPTIONISTS ---
router.post('/register', requireRole(['admin']), strictValidate(schemas.staffRegister), staffController.registerReceptionist);
router.get('/receptionists', requireRole(['admin', 'doctor', 'receptionist']), staffController.listReceptionists);
router.put('/:id', requireRole(['admin']), strictValidate(schemas.staffUpdate), staffController.updateReceptionist);
router.patch('/:id/status', requireRole(['admin']), strictValidate(schemas.staffToggleStatus), staffController.toggleStatus);
router.delete('/:id', requireRole(['admin']), staffController.deleteReceptionist);

// --- DOCTORS ---
router.post('/register/doctor', requireRole(['admin']), strictValidate(schemas.staffRegister), staffController.registerDoctor);
router.get('/doctors', requireRole(['admin', 'doctor', 'receptionist']), staffController.listDoctors);
router.put('/doctor/:id', requireRole(['admin']), strictValidate(schemas.staffUpdate), staffController.updateDoctor);
router.patch('/doctor/:id/status', requireRole(['admin']), strictValidate(schemas.staffToggleStatus), staffController.toggleDoctorStatus);
router.patch('/doctor/:id/reactivate', requireRole(['admin']), staffController.reactivateDoctor);
router.delete('/doctor/:id', requireRole(['admin']), staffController.deleteDoctor);

module.exports = router;

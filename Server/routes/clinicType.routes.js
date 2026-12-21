const express = require('express');
const router = express.Router();
const clinicTypeController = require('../controllers/clinicType.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');

// All endpoints require standard authentication
router.use(authenticateUser);

const clinicStaff = requireRole(['admin', 'doctor', 'receptionist']);

// Clinic Types Endpoints
router.get('/types', clinicTypeController.getTypes);
router.get('/selected-types', clinicTypeController.getSelectedTypes);
router.put('/selected-types', clinicStaff, clinicTypeController.saveSelectedTypes);

module.exports = router;

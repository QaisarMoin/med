const express = require('express');
const router = express.Router();
const subscriptionController = require('../controllers/subscription.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');

const strictValidate = (schema) => validate(schema, 'body', { allowUnknown: false, stripUnknown: false });

// Protect all routes — clinic subscription management is admin-only
router.use(authenticateUser);
router.use(requireRole(['admin']));

router.get('/current', subscriptionController.getCurrentSubscription);
router.get('/plans', subscriptionController.getPlans);

router.post('/calculate-upgrade', strictValidate(schemas.subscriptionCalculateUpgrade), subscriptionController.calculateUpgrade);
router.post('/process-upgrade', strictValidate(schemas.subscriptionProcessUpgrade), subscriptionController.processUpgrade);

router.post('/add-doctor', strictValidate(schemas.subscriptionAddDoctor), subscriptionController.addDoctor);

router.post('/calculate-renewal', subscriptionController.calculateRenewal);
router.post('/process-renewal', strictValidate(schemas.subscriptionProcessRenewal), subscriptionController.processRenewal);

router.post('/update-autorenew', strictValidate(schemas.subscriptionAutoRenew), subscriptionController.updateAutoRenew);
router.post('/update-card', subscriptionController.updateCardDetails);

module.exports = router;

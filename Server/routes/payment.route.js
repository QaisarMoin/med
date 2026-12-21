const express = require('express');
const router = express.Router();
const { createOrder, verifyPayment, createDynamicOrder } = require('../controllers/payment.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');

const strictValidate = (schema) => validate(schema, 'body', { allowUnknown: false, stripUnknown: false });

// Protect all payment order & verification routes (admin-only)
// Note: /api/payment/webhook is mounted separately before express.json() with raw-body HMAC verification.
router.use(authenticateUser);
router.use(requireRole(['admin']));

// POST /api/payment/create-order
router.post('/create-order', strictValidate(schemas.paymentCreateOrder), createOrder);

// POST /api/payment/create-dynamic-order
router.post('/create-dynamic-order', strictValidate(schemas.paymentDynamicOrder), createDynamicOrder);

// POST /api/payment/verify
router.post('/verify', strictValidate(schemas.paymentVerify), verifyPayment);

module.exports = router;

const express = require('express');
const router = express.Router();
const aiController = require('../controllers/ai.controller');
const Joi = require('joi');
const { validate } = require('../middlewares/validate.middleware');
const { asyncHandler } = require('../middlewares/error.middleware');
const authMiddleware = require('../middlewares/auth.middleware');
const { aiLimiter } = require('../middlewares/rateLimit.middleware');

// AI extraction validation schema
const aiExtractionSchema = Joi.object({
  text: Joi.string().min(1).max(10000).required(),
  language: Joi.string().valid('en', 'hindi').default('en')
}).unknown(false);

// AI extraction endpoint - protected by authentication, doctor/admin role, and rate limiter
router.post('/extract-medical-data',
  authMiddleware.authenticateUser,
  authMiddleware.requireRole(['admin', 'doctor']),
  aiLimiter,
  validate(aiExtractionSchema, 'body', { allowUnknown: false, stripUnknown: false }),
  asyncHandler(aiController.extractMedicalData)
);

module.exports = router;

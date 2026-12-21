const express = require('express');
const router = express.Router();
const demoController = require('../controllers/demo.controller');
const { validate, schemas } = require('../middlewares/validate.middleware');
const { demoLimiter } = require('../middlewares/rateLimit.middleware');
const { verifyBotProtection } = require('../middlewares/botProtection.middleware');

router.post(
  '/book',
  demoLimiter,
  validate(schemas.demoBook, 'body', { allowUnknown: false, stripUnknown: false }),
  verifyBotProtection,
  demoController.bookDemo
);

module.exports = router;

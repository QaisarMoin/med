const express = require('express');
const router = express.Router();
const trackingController = require('../controllers/tracking.controller');
const { validate, schemas } = require('../middlewares/validate.middleware');

// POST /api/tracking - Record a conversion/tracking event
router.post('/', validate(schemas.trackingEvent, 'body', { allowUnknown: false, stripUnknown: false }), trackingController.handleTrackEvent);

module.exports = router;

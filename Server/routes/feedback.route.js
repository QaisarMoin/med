const express = require('express');
const router = express.Router();
const { submitFeedback, getFeedback } = require('../controllers/feedback.controller');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');

router.post('/', authenticateUser, validate(schemas.feedbackSubmit, 'body', { allowUnknown: false, stripUnknown: false }), submitFeedback);
router.get('/', authenticateUser, getFeedback);

module.exports = router;

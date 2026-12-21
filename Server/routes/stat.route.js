const express = require('express');
const router = express.Router();
const statsController = require('../controllers/stats.controller');
const { authenticateUser } = require('../middlewares/auth.middleware');

router.get('/dashboard', authenticateUser, statsController.getDashboardStats);

module.exports = router;

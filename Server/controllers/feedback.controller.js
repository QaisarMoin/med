const { executeQuery } = require('../config/db');
const { createResponse } = require('../utils/response.util');

// POST /api/feedback — submit feedback
const submitFeedback = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    const userId   = req.user?.id;
    const userRole = req.user?.role;

    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned', 403));

    const { rating, category, message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json(createResponse(false, null, 'Feedback message is required', 400));
    }

    await executeQuery(
      'INSERT INTO feedback (clinic_id, user_id, user_role, rating, category, message) VALUES (?, ?, ?, ?, ?, ?)',
      [clinicId, userId, userRole, rating || null, category || null, message.trim()]
    );

    console.log(`✅ Feedback submitted by user ${userId} (${userRole}) for clinic ${clinicId}`);
    res.status(201).json(createResponse(true, null, 'Thank you for your feedback!', 201));
  } catch (error) {
    console.error('Feedback submit error:', error);
    res.status(500).json(createResponse(false, null, 'Failed to save feedback'));
  }
};

// GET /api/feedback — admin view all clinic feedback
const getFeedback = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned', 403));

    const rows = await executeQuery(
      `SELECT f.*, u.name AS user_name 
       FROM feedback f 
       JOIN users u ON f.user_id = u.id 
       WHERE f.clinic_id = ? 
       ORDER BY f.created_at DESC`,
      [clinicId]
    );

    res.json(createResponse(true, rows, 'Feedback fetched'));
  } catch (error) {
    res.status(500).json(createResponse(false, null, 'Failed to fetch feedback'));
  }
};

module.exports = { submitFeedback, getFeedback };

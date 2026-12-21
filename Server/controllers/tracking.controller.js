const trackingService = require('../services/tracking.service');

/**
 * Handle incoming tracking event requests from the frontend client
 */
const handleTrackEvent = async (req, res) => {
  try {
    const { event, event_id, user = {}, custom_data = {}, page = {} } = req.body;

    if (!event) {
      return res.status(400).json({
        success: false,
        message: 'Event name ("event") is required'
      });
    }

    if (req.headers['x-tracking-consent'] === 'rejected' || req.body?.consent_given === false) {
      return res.status(200).json({
        success: true,
        skipped: true,
        message: 'Tracking skipped (consent not granted)'
      });
    }

    const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const cookies = req.cookies || {};

    const trackingParams = {
      event,
      eventId: event_id,
      user,
      customData: custom_data,
      page,
      context: {
        ip: clientIp,
        userAgent,
        fbp: cookies._fbp || req.body.fbp,
        fbc: cookies._fbc || req.body.fbc
      }
    };

    // Fire tracking asynchronously (non-blocking for fast client response)
    const result = await trackingService.trackEvent(trackingParams);

    return res.status(200).json({
      success: true,
      message: 'Tracking request processed',
      metaResult: result
    });
  } catch (error) {
    console.error('Error in tracking controller:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to process tracking request'
    });
  }
};

module.exports = {
  handleTrackEvent
};

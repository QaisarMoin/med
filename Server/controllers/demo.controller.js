const demoService = require('../services/demo.service');
const mailerService = require('../services/mailer.service');
const trackingService = require('../services/tracking.service');
const { safeErrorMeta } = require('../utils/logRedactor.util');

const bookDemo = async (req, res) => {
  const { fullName, email, company, companySize, message } = req.body;

  // Basic validation (companySize is optional for Pricing page form)
  if (!fullName || !email || !company) {
    return res.status(400).json({
      success: false,
      message: 'Full name, email, and clinic name are required.'
    });
  }

  try {
    const result = await demoService.saveDemoRequest({ fullName, email, company, companySize, message });
    
    // Send email notification to admin & lead
    let emailSent = false;
    try {
      emailSent = await mailerService.sendDemoLeadEmail({ fullName, email, company, companySize, message });
    } catch (mailErr) {
      console.error('⚠️ Error sending demo lead email:', safeErrorMeta(mailErr));
    }

    // Fire server-side conversion tracking event (asynchronous, non-blocking)
    trackingService.trackEvent({
      event: 'Lead',
      eventId: `demo_${result.insertId || Date.now()}`,
      user: { email, name: fullName },
      customData: { clinic_name: company, team_size: companySize },
      context: { ip: req.ip, userAgent: req.headers['user-agent'] }
    }).catch(err => console.warn('Demo tracking warning:', err.message));

    return res.status(201).json({
      success: true,
      emailSent: emailSent,
      message: 'Thank you! Your demo request has been received and confirmation email sent.',
      data: result
    });
  } catch (error) {
    console.error('Error in bookDemo controller:', safeErrorMeta(error));
    return res.status(500).json({
      success: false,
      message: 'Failed to submit demo request. Please try again later.'
    });
  }
};

module.exports = {
  bookDemo
};

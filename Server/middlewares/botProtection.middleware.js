'use strict';

/**
 * 6.3 — Bot Protection Middleware for public forms and OTP endpoints.
 * - Rejects non-empty honeypot fields (_hp / website).
 * - When TURNSTILE_SECRET_KEY is configured (or BOT_PROTECTION_STRICT=true),
 *   verifies Cloudflare Turnstile token server-side with a 5s timeout.
 */
const verifyBotProtection = async (req, res, next) => {
  try {
    const body = req.body || {};

    // 1. Honeypot field check (always active, blocks automated form-fillers)
    if ((typeof body._hp === 'string' && body._hp.trim() !== '') ||
        (typeof body.website === 'string' && body.website.trim() !== '')) {
      return res.status(400).json({
        success: false,
        message: 'Bot verification failed.',
        code: 400,
      });
    }

    const secretKey = process.env.TURNSTILE_SECRET_KEY;
    const isStrict = process.env.BOT_PROTECTION_STRICT === 'true';

    // In test mode without explicit strict flag, allow automated unit/integration tests
    if (process.env.NODE_ENV === 'test' && !isStrict) {
      return next();
    }

    // 2. Verify Turnstile challenge token whenever secret is configured
    if (secretKey || isStrict) {
      if (!secretKey) {
        return res.status(503).json({
          success: false,
          message: 'Bot protection service is not configured.',
          code: 503,
        });
      }

      const token = body.cf_turnstile_token || body.captchaToken || req.headers['x-captcha-token'];
      if (!token || typeof token !== 'string' || !token.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Please complete the security verification check.',
          code: 400,
        });
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const params = new URLSearchParams();
        params.append('secret', secretKey);
        params.append('response', token.trim());
        if (req.ip) params.append('remoteip', req.ip);

        const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        });
        const verifyData = await verifyRes.json();
        if (!verifyData?.success) {
          return res.status(400).json({
            success: false,
            message: 'Security verification failed. Please retry.',
            code: 400,
          });
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    return next();
  } catch (err) {
    console.error('Bot protection verification error:', err.message);
    return res.status(400).json({
      success: false,
      message: 'Security verification failed. Please try again.',
      code: 400,
    });
  }
};

module.exports = {
  verifyBotProtection,
};

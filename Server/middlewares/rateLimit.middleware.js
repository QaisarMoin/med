const { rateLimit } = require('express-rate-limit');

const buildLimiter = ({ windowMs, limit, message, keyGenerator }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    message: {
      success: false,
      message,
      code: 429,
    },
  });

// H6: Strict brute-force protection on login (10 attempts / 15 min per IP + email)
const loginLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    return `${req.ip || 'unknown'}:${email}`;
  },
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
});

// H6: Signup protection (5 registrations / 15 min per IP)
const registerLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many registration attempts from this IP. Please try again after 15 minutes.',
});

// H6: Public waiting queue verify protection (10 checks / 15 min per IP + clinic)
const queueVerifyLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => {
    const clinicId = String(req.body?.clinic_id ?? req.body?.clinicId ?? '').trim();
    return `${req.ip || 'unknown'}:clinic_${clinicId}`;
  },
  message: 'Too many verification attempts. Please wait 15 minutes before trying again.',
});

// H7: AI endpoint rate limit (30 extractions / 15 min per clinic/user)
const aiLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => (req.user?.clinic_id ? `ai_clinic_${req.user.clinic_id}` : req.ip || 'unknown'),
  message: 'AI extraction rate limit exceeded. Please wait before submitting more requests.',
});

// H7: WhatsApp endpoint rate limit (60 messages / 15 min per clinic)
const whatsappLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  keyGenerator: (req) => (req.user?.clinic_id ? `wa_clinic_${req.user.clinic_id}` : req.ip || 'unknown'),
  message: 'WhatsApp rate limit exceeded. Please wait before sending more messages.',
});

// H7: Demo booking & feedback public/spam rate limit (5 / 15 min per IP)
const demoLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many demo requests submitted. Please try again later.',
});

module.exports = {
  loginLimiter,
  registerLimiter,
  queueVerifyLimiter,
  aiLimiter,
  whatsappLimiter,
  demoLimiter,
};

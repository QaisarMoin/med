'use strict';

const PRODUCTION_DEFAULT_ORIGINS = [
  'https://medbrainix.com',
  'https://www.medbrainix.com',
  'https://aidoctorassist.medbrainix.com',
  'https://aidoctorassist.dentalguru.software',
  'https://www.aidoctorassist.dentalguru.software',
  'https://boaster-virtuous-pristine.ngrok-free.dev'
];

const DEV_DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'https://boaster-virtuous-pristine.ngrok-free.dev',
  "http://192.168.1.49:5173",
  'http://localhost:5174',
  'http://localhost:5175',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5175',
  'http://localhost:8081',
];

const parseOriginList = (raw) => {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
};

const isValidHttpOrigin = (candidate) => {
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return parsed.origin === candidate.replace(/\/$/, '');
  } catch {
    return false;
  }
};

/**
 * Returns environment-scoped CORS / redirect origin allowlist.
 * Production reads ALLOWED_ORIGINS / CLIENT_URL + verified production domains; dev/test adds localhost origins.
 */
const getSafeRedirectBaseOrigins = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const envAllowed = parseOriginList(process.env.ALLOWED_ORIGINS).filter(isValidHttpOrigin);
  const list = [...PRODUCTION_DEFAULT_ORIGINS, ...envAllowed];
  if (!isProduction) {
    const devExtra = parseOriginList(process.env.DEV_ALLOWED_ORIGINS).filter(isValidHttpOrigin);
    list.push(...DEV_DEFAULT_ORIGINS, ...devExtra);
  }
  return Array.from(new Set(list.map((o) => o.replace(/\/$/, ''))));
};

const getAllowedOrigins = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const base = getSafeRedirectBaseOrigins();
  const clientEnv = parseOriginList(process.env.CLIENT_URL).filter(isValidHttpOrigin);
  // In production, if ALLOWED_ORIGINS is explicitly configured, only honor ALLOWED_ORIGINS + production defaults
  if (isProduction && parseOriginList(process.env.ALLOWED_ORIGINS).length > 0) {
    return base;
  }
  return Array.from(new Set([...base, ...clientEnv]));
};

/**
 * Validates whether a request Origin is allowed for the active environment.
 */
const isOriginAllowed = (origin) => {
  if (!origin) return false;
  const clean = String(origin).trim().replace(/\/$/, '');
  return getAllowedOrigins().includes(clean);
};

/**
 * Returns a validated frontend origin for OAuth redirects (prevents open redirects).
 */
const getSafeClientUrl = () => {
  const configured = (process.env.CLIENT_URL || '').trim().replace(/\/$/, '');
  const allowedRedirectBases = getSafeRedirectBaseOrigins();
  if (configured && isValidHttpOrigin(configured) && allowedRedirectBases.includes(configured)) {
    return configured;
  }
  return process.env.NODE_ENV === 'production'
    ? 'https://medbrainix.com'
    : 'http://localhost:5173';
};

module.exports = {
  getAllowedOrigins,
  isOriginAllowed,
  getSafeClientUrl,
};

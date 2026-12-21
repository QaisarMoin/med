const crypto = require('crypto');
const axios = require('axios');

/**
 * SHA-256 Hashing helper according to Meta CAPI specification:
 * - Trim leading/trailing whitespace
 * - Convert to lowercase
 * - For phone: keep digits only
 */
const normalize = (val) => String(val || '').trim().toLowerCase();
const normalizePhone = (val) => String(val || '').replace(/[^0-9]/g, '');

const sha256 = (val, isPhone = false) => {
  if (!val) return null;
  const normalized = isPhone ? normalizePhone(val) : normalize(val);
  if (!normalized) return null;
  return crypto.createHash('sha256').update(normalized).digest('hex');
};

/**
 * Build Meta Payload in the format expected by Meta Conversions API
 */
const buildMetaPayload = ({ event, eventId, user = {}, customData = {}, page = {}, context = {} }) => {
  const timestamp = Math.floor(Date.now() / 1000);
  const user_data = {};

  if (context.ip) user_data.client_ip_address = context.ip;
  if (context.userAgent) user_data.client_user_agent = context.userAgent;

  if (user.email) {
    const emHash = sha256(user.email);
    if (emHash) user_data.em = [emHash];
  }
  if (user.phone) {
    const phHash = sha256(user.phone, true);
    if (phHash) user_data.ph = [phHash];
  }
  if (user.firstName || user.name) {
    const name = user.firstName || (user.name ? user.name.split(' ')[0] : '');
    const fnHash = sha256(name);
    if (fnHash) user_data.fn = [fnHash];
  }
  if (user.lastName || (user.name && user.name.split(' ').length > 1)) {
    const lastName = user.lastName || (user.name ? user.name.split(' ').slice(1).join(' ') : '');
    const lnHash = sha256(lastName);
    if (lnHash) user_data.ln = [lnHash];
  }
  if (user.city) {
    const ctHash = sha256(user.city);
    if (ctHash) user_data.ct = [ctHash];
  }
  if (user.state) {
    const stHash = sha256(user.state);
    if (stHash) user_data.st = [stHash];
  }
  if (user.country) {
    const countryHash = sha256(user.country);
    if (countryHash) user_data.country = [countryHash];
  }
  if (user.zip) {
    const zpHash = sha256(user.zip);
    if (zpHash) user_data.zp = [zpHash];
  }
  if (context.fbp) user_data.fbp = context.fbp;
  if (context.fbc) user_data.fbc = context.fbc;

  const dataObj = {
    event_name: event,
    event_time: timestamp,
    action_source: 'website',
    user_data
  };

  if (eventId) dataObj.event_id = String(eventId);
  if (page.url) dataObj.event_source_url = page.url;
  if (customData && Object.keys(customData).length > 0) dataObj.custom_data = customData;

  const payload = { data: [dataObj] };

  const testCode = process.env.META_TEST_EVENT_CODE || process.env.META_TEST_CODE;
  if (testCode) {
    payload.test_event_code = testCode;
  }

  return payload;
};

/**
 * Main Tracking Method (Fail-safe async function)
 */
const trackEvent = async (trackingParams = {}) => {
  try {
    const pixelId = process.env.META_PIXEL_ID;
    const accessToken = process.env.META_ACCESS_TOKEN;

    if (!pixelId || !accessToken) {
      // Gracefully skip tracking if keys are not configured in environment
      return { success: false, skipped: true, reason: 'META_PIXEL_ID or META_ACCESS_TOKEN not set' };
    }

    const payload = buildMetaPayload(trackingParams);
    const apiVersion = process.env.META_API_VERSION || 'v22.0';
    const url = `https://graph.facebook.com/${apiVersion}/${pixelId}/events`;

    const response = await axios.post(url, payload, {
      params: { access_token: accessToken },
      headers: { 'Content-Type': 'application/json' },
      timeout: 5000
    });

    return { success: true, data: response.data };
  } catch (error) {
    const errMsg = error.response?.data?.error?.message || error.message;
    console.warn(`⚠️ [TrackingService] Meta CAPI tracking skipped/failed: ${errMsg}`);
    return { success: false, error: errMsg };
  }
};

module.exports = {
  trackEvent,
  buildMetaPayload,
  sha256
};

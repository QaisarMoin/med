import axios from 'axios';
import { hasTrackingConsent } from './consent.util';

/**
 * Universal Tracking Helper for Frontend
 * 
 * - Respects user tracking consent (does not fire before opt-in)
 * - Triggers browser-side Meta Pixel (if loaded) with deduplication eventID
 * - Triggers server-side Meta Conversions API (via /api/tracking endpoint)
 * - Complete fail-safe try-catch wrapper (never throws or blocks UI)
 */
export const trackEvent = async ({ eventName, eventId, user = {}, customData = {} }) => {
  if (!hasTrackingConsent()) {
    return null;
  }

  const generatedId = eventId || `client_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  // 1. Browser-side Meta Pixel (if fbq script is loaded)
  if (typeof window !== 'undefined' && window.fbq) {
    try {
      window.fbq('track', eventName, customData, { eventID: generatedId });
    } catch (fbqErr) {
      console.warn('Browser fbq warning:', fbqErr);
    }
  }

  // 2. Server-side CAPI via API endpoint
  try {
    const API_BASE_URL = import.meta.env.VITE_API_URL || '';
    const endpoint = `${API_BASE_URL}/api/tracking`;

    await axios.post(
      endpoint,
      {
        event: eventName,
        event_id: generatedId,
        user,
        custom_data: customData,
        consent_given: true,
        page: {
          url: typeof window !== 'undefined' ? window.location.href : ''
        }
      },
      {
        withCredentials: true,
        timeout: 5000,
        headers: { 'X-Tracking-Consent': 'accepted' }
      }
    );
  } catch (err) {
    // Non-blocking warning
    console.warn('Client-to-Server tracking notification skipped/failed:', err?.response?.data?.message || err.message);
  }

  return generatedId;
};

export default trackEvent;

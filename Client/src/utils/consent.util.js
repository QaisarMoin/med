const CONSENT_STORAGE_KEY = 'medbrainix_tracking_consent';
const GTM_CONTAINER_ID = 'GTM-W6SVZHPK';

export const getTrackingConsent = () => {
  try {
    if (typeof window === 'undefined') return null;
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === 'accepted' || val === 'rejected') return val;
    return null;
  } catch {
    return null;
  }
};

export const hasTrackingConsent = () => getTrackingConsent() === 'accepted';

export const loadGtmIfConsented = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!hasTrackingConsent()) return;
  if (window.__medbrainixGtmLoaded) return;

  window.__medbrainixGtmLoaded = true;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_CONTAINER_ID)}`;
  document.head.appendChild(script);
};

export const setTrackingConsent = (choice) => {
  const normalized = choice === 'accepted' ? 'accepted' : 'rejected';
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage errors in restricted modes
  }
  if (normalized === 'accepted') {
    loadGtmIfConsented();
  }
  return normalized;
};

export const pushDataLayerEvent = (payload) => {
  if (!hasTrackingConsent() || typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(payload);
};

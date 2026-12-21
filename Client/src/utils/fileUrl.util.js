const fileTokenStore = new Map();

export const getApiServerOrigin = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/api\/?$/, '');
  }
  if (typeof window !== 'undefined') {
    const { hostname } = window.location;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `http://${hostname}:5050`;
    }
  }
  return 'http://localhost:5050';
};

export const registerFileTokens = (tokenMap) => {
  if (!tokenMap || typeof tokenMap !== 'object') return;
  for (const [uploadPath, token] of Object.entries(tokenMap)) {
    if (typeof uploadPath === 'string' && typeof token === 'string' && token) {
      fileTokenStore.set(uploadPath, token);
    }
  }
};

export const registerFileTokensFromObject = (payload, seen = new Set()) => {
  if (!payload || typeof payload !== 'object' || seen.has(payload)) return;
  seen.add(payload);

  if (Array.isArray(payload)) {
    for (const item of payload) {
      registerFileTokensFromObject(item, seen);
    }
    return;
  }

  if (payload.file_tokens && typeof payload.file_tokens === 'object') {
    registerFileTokens(payload.file_tokens);
  }
  for (const value of Object.values(payload)) {
    if (value && typeof value === 'object') {
      registerFileTokensFromObject(value, seen);
    }
  }
};

/**
 * Converts `/uploads/<type>/<filename>` into authenticated `/api/files/<type>/<filename>` URLs,
 * appending a short-lived scoped `?ft=` token when registered.
 */
export const resolveProtectedFileUrl = (assetPath, explicitToken = null) => {
  if (!assetPath || typeof assetPath !== 'string') return '';
  const trimmed = assetPath.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;

  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const apiBase = getApiServerOrigin();

  const uploadMatch = normalized.match(/^\/uploads\/(signatures|profiles|prescriptions|patient_reports)\/(.+)$/);
  if (uploadMatch) {
    const [, type, filename] = uploadMatch;
    const token = explicitToken || fileTokenStore.get(normalized) || null;
    const baseUrl = `${apiBase}/api/files/${type}/${filename}`;
    return token ? `${baseUrl}?ft=${encodeURIComponent(token)}` : baseUrl;
  }

  return `${apiBase}${normalized}`;
};

export const downloadProtectedFile = async (urlOrPath, filename = 'report') => {
  if (!urlOrPath || typeof window === 'undefined' || typeof document === 'undefined') return;
  const safeName = String(filename || 'report').trim() || 'report';
  const triggerDownload = (href) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = safeName;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (/^(blob:|data:)/i.test(urlOrPath)) {
    triggerDownload(urlOrPath);
    return;
  }

  const targetUrl = /^https?:\/\//i.test(urlOrPath) ? urlOrPath : resolveProtectedFileUrl(urlOrPath);
  const headers = {};
  if (!/(?:\?|&)ft=/.test(targetUrl)) {
    const authToken = localStorage.getItem('token');
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(targetUrl, { headers });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status})`);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    triggerDownload(objectUrl);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
};

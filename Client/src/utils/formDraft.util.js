export const DRAFT_PREFIX = 'medbrainix_draft:';

/**
 * Builds a deterministic, clinic/user/entity-scoped localStorage key for form drafts.
 */
export const buildDraftKey = (formName, { user = null, clinicId = null, entityId = null } = {}) => {
  const resolvedClinic = clinicId ?? user?.clinic_id ?? user?.clinic_info?.id ?? 'anon';
  const resolvedUser = user?.id ?? 'anon';
  const parts = [`${DRAFT_PREFIX}${resolvedClinic}`, resolvedUser, formName];
  if (entityId !== undefined && entityId !== null && entityId !== '') {
    parts.push(String(entityId));
  }
  return parts.join(':');
};

export const readFormDraftEntry = (key) => {
  if (!key || typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'data' in parsed) {
      const updatedAt =
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) && parsed.updatedAt > 0
          ? parsed.updatedAt
          : null;
      return { data: parsed.data, updatedAt };
    }
    return parsed !== null && parsed !== undefined ? { data: parsed, updatedAt: null } : null;
  } catch {
    return null;
  }
};

export const readFormDraft = (key) => {
  const entry = readFormDraftEntry(key);
  return entry ? entry.data : null;
};

/**
 * Compares a local draft entry against a server record's `updated_at` timestamp (in epoch ms).
 * Returns `{ shouldRestore: boolean, conflictSkipped: boolean, data: any }`.
 * - If no server timestamp exists (`serverUpdatedAtMs == null`), restores any valid draft.
 * - If server timestamp exists, only restores when `draftEntry.updatedAt > serverUpdatedAtMs`
 *   so stale or untimestamped drafts never silently overwrite newer database data.
 */
export const resolveFormDraftConflict = (draftEntry, serverUpdatedAtMs = null) => {
  if (!draftEntry || draftEntry.data === null || draftEntry.data === undefined) {
    return { shouldRestore: false, conflictSkipped: false, data: null };
  }
  const hasServerTimestamp =
    typeof serverUpdatedAtMs === 'number' && Number.isFinite(serverUpdatedAtMs) && serverUpdatedAtMs > 0;
  if (!hasServerTimestamp) {
    return { shouldRestore: true, conflictSkipped: false, data: draftEntry.data };
  }
  if (typeof draftEntry.updatedAt === 'number' && draftEntry.updatedAt > serverUpdatedAtMs) {
    return { shouldRestore: true, conflictSkipped: false, data: draftEntry.data };
  }
  return { shouldRestore: false, conflictSkipped: true, data: null };
};

export const writeFormDraft = (key, data, { excludeKeys = [] } = {}) => {
  if (!key || typeof window === 'undefined' || !window.localStorage) return;
  try {
    let payload = data;
    if (excludeKeys.length > 0 && data && typeof data === 'object' && !Array.isArray(data)) {
      payload = { ...data };
      excludeKeys.forEach((k) => {
        delete payload[k];
      });
    }
    window.localStorage.setItem(key, JSON.stringify({ data: payload, updatedAt: Date.now() }));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
};

export const removeFormDraft = (key) => {
  if (!key || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
};

export const clearAllFormDrafts = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const keysToRemove = new Set();
    if (typeof window.localStorage.length === 'number' && typeof window.localStorage.key === 'function') {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(DRAFT_PREFIX)) {
          keysToRemove.add(key);
        }
      }
    }
    Object.keys(window.localStorage).forEach((key) => {
      if (key.startsWith(DRAFT_PREFIX)) {
        keysToRemove.add(key);
      }
    });
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignore storage errors
  }
};

export const confirmClearForm = (
  message = 'Are you sure you want to clear this form? All unsaved changes will be lost.'
) => {
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
  return window.confirm(message);
};

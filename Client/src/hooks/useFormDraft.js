import { useEffect, useRef, useCallback } from 'react';
import { readFormDraft, writeFormDraft, removeFormDraft } from '../utils/formDraft.util';

/**
 * Persists a form's live state to localStorage with a short debounce,
 * synchronously flushing pending changes on tab/route switch or page unload.
 * Call `clearDraft()` after a successful Save/Submit or explicit Clear Form.
 */
export function useFormDraftSync({
  draftKey,
  value,
  enabled = true,
  excludeKeys = [],
  shouldPersist = null,
  delay = 150,
}) {
  const latestRef = useRef({ draftKey, value, enabled, excludeKeys, shouldPersist });
  const dirtyRef = useRef(false);
  const suppressFlushRef = useRef(false);
  const skipNextEffectRef = useRef(false);
  const hydratedSigRef = useRef('');

  latestRef.current = { draftKey, value, enabled, excludeKeys, shouldPersist };

  const flushNow = useCallback(() => {
    const cur = latestRef.current;
    if (!cur.enabled || !cur.draftKey || suppressFlushRef.current) return;
    if (!dirtyRef.current && !readFormDraft(cur.draftKey)) return;
    if (typeof cur.shouldPersist === 'function' && !cur.shouldPersist(cur.value)) {
      if (!readFormDraft(cur.draftKey)) return;
    }
    writeFormDraft(cur.draftKey, cur.value, { excludeKeys: cur.excludeKeys });
  }, []);

  useEffect(() => {
    const sig = enabled && draftKey ? `${draftKey}::1` : '';
    if (!sig) {
      hydratedSigRef.current = '';
      dirtyRef.current = false;
      return;
    }

    // First render after draftKey / enabled becomes active: do not mark initial/DB state as dirty
    if (hydratedSigRef.current !== sig) {
      hydratedSigRef.current = sig;
      dirtyRef.current = Boolean(readFormDraft(draftKey));
      suppressFlushRef.current = false;
      skipNextEffectRef.current = false;
      return;
    }

    if (skipNextEffectRef.current) {
      skipNextEffectRef.current = false;
      return;
    }

    const persists = typeof shouldPersist === 'function' ? shouldPersist(value) : true;
    if (persists) {
      dirtyRef.current = true;
    } else if (!readFormDraft(draftKey)) {
      dirtyRef.current = false;
    }

    const timer = setTimeout(() => {
      flushNow();
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [draftKey, value, enabled, delay, shouldPersist, flushNow]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleBeforeUnload = () => {
      flushNow();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      flushNow();
    };
  }, [flushNow]);

  const clearDraft = useCallback((expectStateReset = true) => {
    suppressFlushRef.current = true;
    dirtyRef.current = false;
    skipNextEffectRef.current = Boolean(expectStateReset);
    removeFormDraft(latestRef.current.draftKey);
    queueMicrotask(() => {
      suppressFlushRef.current = false;
    });
  }, []);

  return { clearDraft, flushNow };
}

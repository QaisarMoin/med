import { useEffect, useRef } from 'react';

/**
 * Visibility-aware polling hook (11.1):
 * - Runs immediately when active (unless immediate = false).
 * - Cleans up interval cleanly on unmount.
 * - Pauses interval when browser tab is hidden and refreshes immediately when tab becomes visible again.
 */
export const useVisibilityPolling = (callback, intervalMs, enabled = true, immediate = true) => {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || !intervalMs || intervalMs <= 0) return undefined;

    let timerId = null;

    const startPolling = () => {
      if (timerId !== null) clearInterval(timerId);
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      timerId = setInterval(() => {
        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
          savedCallback.current?.();
        }
      }, intervalMs);
    };

    const stopPolling = () => {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'hidden') {
        stopPolling();
      } else {
        savedCallback.current?.();
        startPolling();
      }
    };

    if (immediate && (typeof document === 'undefined' || document.visibilityState !== 'hidden')) {
      savedCallback.current?.();
    }
    startPolling();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      stopPolling();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [intervalMs, enabled, immediate]);
};

export default useVisibilityPolling;

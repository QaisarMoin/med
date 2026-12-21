import React, { useEffect, useRef } from 'react';

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

/**
 * Reusable bot protection widget:
 * - Renders an invisible honeypot field to catch automated bots.
 * - When VITE_TURNSTILE_SITE_KEY is configured, renders Cloudflare Turnstile challenge.
 */
const BotProtectionField = ({ honeypotValue = '', onHoneypotChange, onTokenChange }) => {
  const widgetRef = useRef(null);
  const widgetIdRef = useRef(null);
  const onTokenChangeRef = useRef(onTokenChange);

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    if (!SITE_KEY || typeof window === 'undefined' || !widgetRef.current) return;

    const renderWidget = () => {
      if (!window.turnstile || !widgetRef.current || widgetIdRef.current !== null) return;
      widgetIdRef.current = window.turnstile.render(widgetRef.current, {
        sitekey: SITE_KEY,
        callback: (token) => onTokenChangeRef.current?.(token),
        'expired-callback': () => onTokenChangeRef.current?.(''),
        'error-callback': () => onTokenChangeRef.current?.(''),
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else if (!document.querySelector('script[data-turnstile-script="true"]')) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.turnstileScript = 'true';
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else {
      const existingScript = document.querySelector('script[data-turnstile-script="true"]');
      existingScript?.addEventListener('load', renderWidget);
      const timer = setTimeout(renderWidget, 500);
      return () => {
        existingScript?.removeEventListener('load', renderWidget);
        clearTimeout(timer);
      };
    }

    return () => {
      if (widgetIdRef.current !== null && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore unmount cleanup issues
        }
        widgetIdRef.current = null;
      }
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}>
        <label htmlFor="_hp_field">Leave empty</label>
        <input
          id="_hp_field"
          name="_hp"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypotValue}
          onChange={(e) => onHoneypotChange?.(e.target.value)}
        />
      </div>
      {SITE_KEY ? <div ref={widgetRef} className="my-2" /> : null}
    </>
  );
};

export default BotProtectionField;

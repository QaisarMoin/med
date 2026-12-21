import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { getTrackingConsent, loadGtmIfConsented, setTrackingConsent } from '../../utils/consent.util';

const CookieConsentBanner = () => {
  const [status, setStatus] = useState(() => getTrackingConsent());

  useEffect(() => {
    if (status === 'accepted') {
      loadGtmIfConsented();
    }
  }, [status]);

  if (status !== null) return null;

  const handleChoice = (choice) => {
    const saved = setTrackingConsent(choice);
    setStatus(saved);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie and Analytics Consent"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-[9999] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-4 sm:p-5 text-xs sm:text-sm text-gray-700 dark:text-gray-200"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 dark:text-white mb-1">Privacy &amp; Analytics Preferences</p>
          <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
            We use essential storage for secure login and optional analytics cookies only with your consent. Read our{' '}
            <Link to="/privacy-policy" className="text-indigo-600 dark:text-indigo-400 underline font-medium">
              Privacy Policy
            </Link>
            .
          </p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleChoice('rejected')}
              className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition"
            >
              Reject Optional
            </button>
            <button
              type="button"
              onClick={() => handleChoice('accepted')}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition shadow-sm"
            >
              Accept Analytics
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CookieConsentBanner;

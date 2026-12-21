import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

/**
 * SubscriptionGuard Component
 * 
 * Enforces the 14-day trial restrictions and the mandatory
 * one-time tutorial for clinic admins.
 */
const SubscriptionGuard = ({ children }) => {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const isBypassRoute =
    location.pathname === '/consultation' ||
    location.pathname === '/tutorial' ||
    location.pathname === '/payment' ||
    location.pathname === '/subscription';

  const isConsultationAccepted =
    user?.consultation_accepted === true ||
    user?.consultation_accepted === 1 ||
    user?.consultation_accepted === '1';
  const needsConsultationAccept =
    !loading && Boolean(user) && !isBypassRoute && user.role === 'admin' && !isConsultationAccepted;

  const isTutorialCompleted =
    user?.tutorial_completed === true ||
    user?.tutorial_completed === 1 ||
    user?.tutorial_completed === '1';
  const needsTutorial =
    !loading &&
    Boolean(user) &&
    !isBypassRoute &&
    !needsConsultationAccept &&
    user.role === 'admin' &&
    !isTutorialCompleted;

  const shouldEvaluateSubscription =
    !loading && Boolean(user) && !isBypassRoute && !needsConsultationAccept && !needsTutorial;

  // 3. Trial/Subscription Check (All users linked to a clinic)
  let isExpired = false;
  let endDateMs = null;

  if (shouldEvaluateSubscription && user.clinic_info) {
    const { subscription_status, trial_end_date, subscription_end_date } = user.clinic_info;
    isExpired = subscription_status === 'expired';
    let rawDate = null;

    if (subscription_status === 'trial' && trial_end_date) {
      rawDate = trial_end_date;
    } else if (subscription_status === 'active' && subscription_end_date) {
      rawDate = subscription_end_date;
    } else if (subscription_status === 'expired') {
      rawDate = subscription_end_date || trial_end_date;
    }

    if (rawDate) {
      const parsed = new Date(rawDate).getTime();
      if (!Number.isNaN(parsed)) {
        endDateMs = parsed;
      }
    }

    if (endDateMs !== null && nowMs > endDateMs) {
      isExpired = true;
    }
  }

  const [fallbackExpiryStartMs] = useState(() => Date.now());
  const forcedLogoutTime =
    shouldEvaluateSubscription && isExpired && user?.role !== 'admin'
      ? (endDateMs ?? fallbackExpiryStartMs) + 15 * 60 * 1000
      : null;

  // Keep clock in sync with upcoming expiry boundary via timer subscription
  useEffect(() => {
    if (!shouldEvaluateSubscription || isExpired || endDateMs === null) return undefined;
    const delay = Math.max(0, endDateMs - Date.now() + 50);
    // Clamp to 32-bit signed int max for setTimeout safety
    const safeDelay = Math.min(delay, 2147483647);
    const expiryTimer = setTimeout(() => {
      setNowMs(Date.now());
    }, safeDelay);
    return () => clearTimeout(expiryTimer);
  }, [shouldEvaluateSubscription, isExpired, endDateMs]);

  // Handle Logout Effect for Non-Admins (always called unconditionally to satisfy Rules of Hooks)
  useEffect(() => {
    if (shouldEvaluateSubscription && isExpired && user?.role !== 'admin' && forcedLogoutTime) {
      const currentNow = Date.now();
      const timeRemaining = forcedLogoutTime - currentNow;

      if (timeRemaining <= 0) {
        const immediateId = setTimeout(() => {
          setNowMs(Date.now());
          toast.error('Clinic plan expired. Your session has ended.');
          logout();
        }, 0);
        return () => clearTimeout(immediateId);
      }

      // Warn them immediately
      toast(
        `Clinic plan expired. You will be automatically logged out in ${Math.ceil(timeRemaining / 60000)} minutes.`,
        { icon: '⚠️', duration: 5000 }
      );

      const timerId = setTimeout(() => {
        setNowMs(Date.now());
        toast.error('Clinic plan expired. Your session has ended.');
        logout();
      }, timeRemaining);

      return () => clearTimeout(timerId);
    }
    return undefined;
  }, [shouldEvaluateSubscription, isExpired, user?.role, forcedLogoutTime, logout]);

  if (loading || !user) {
    return children;
  }

  // Bypass checks if we are already on onboarding/payment pages to avoid infinite loops
  if (isBypassRoute) {
    return children;
  }

  // 1. Consultation Agreement Check (Admin only)
  if (needsConsultationAccept) {
    return <Navigate to="/consultation" replace />;
  }

  // 2. Tutorial Check (Admin only)
  if (needsTutorial) {
    return <Navigate to="/tutorial" replace />;
  }

  if (user.clinic_info && isExpired) {
    if (user.role === 'admin') {
      return <Navigate to="/payment" replace />;
    } else if (forcedLogoutTime && nowMs > forcedLogoutTime) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
          <div className="text-center p-8 bg-white dark:bg-gray-800 rounded-3xl shadow-xl max-w-md w-full border border-gray-100 dark:border-gray-700">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Plan Expired</h2>
            <p className="text-gray-500 mb-6">Your clinic&apos;s subscription has expired and your 15-minute grace period has ended. Logging you out securely...</p>
            <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent flex items-center justify-center rounded-full animate-spin mx-auto"></div>
          </div>
        </div>
      );
    }
  }

  return children;
};

export default SubscriptionGuard;

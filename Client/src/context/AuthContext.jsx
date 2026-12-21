/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { setAuthData, getAuthData, clearAuthData, handleAuthCallback } from '../utils/auth.util';
import { clearAllFormDrafts } from '../utils/formDraft.util';
import { authAPI } from '../services/api';

// Create Auth Context
const AuthContext = createContext();

// Custom hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Auth Provider Component
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();



  // Check authentication status
  const checkAuthStatus = useCallback(async () => {
    try {
      const authData = getAuthData();
      
      if (authData.isAuthenticated && authData.token) {
        // Set cached user first for immediate load
        if (authData.user) {
          setUser(authData.user);
        }
        setIsAuthenticated(true);

        // Added by Qaisar: Fetch fresh profile in the background to get updated roles/modules
        try {
          const response = await authAPI.getProfile();
          if (response.success && response.data) {
            setAuthData(authData.token, response.data);
            setUser(response.data);
          }
        } catch (profileError) {
          console.error('Failed to fetch fresh profile:', profileError);
        }

      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setLoading(false);
    }
  }, []);

  // Login function
  const login = useCallback((token, userData, redirectPath = null) => {
    try {
      setAuthData(token, userData);
      setUser(userData);
      setIsAuthenticated(true);
      
      // Redirect to intended page or dashboard
      const intendedPath = location.state?.from?.pathname || redirectPath || '/dashboard';
      navigate(intendedPath, { replace: true });
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    }
  }, [navigate, location.state]);

  // Logout function
  const logout = useCallback(async () => {
    try {
      const { token } = getAuthData();
      if (token) {
        const base = import.meta.env.VITE_API_BASE_URL
          ? import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '')
          : `${window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ? 'http://localhost:5050/api' : `http://${window.location.hostname}:5050/api`}`;
        fetch(`${base}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        }).catch(() => {});
      }
      clearAuthData();
      clearAllFormDrafts();
      setUser(null);
      setIsAuthenticated(false);
      
      // Notify other tabs
      localStorage.setItem('logout', Date.now().toString());
      setTimeout(() => localStorage.removeItem('logout'), 100);
      
      // Redirect to login
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Logout failed:', error);
    }
  }, [navigate]);

  // Update current user fields in state & localStorage
  const updateUser = useCallback((patch) => {
    setUser((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : (prev ? { ...prev, ...patch } : prev);
      const authData = getAuthData();
      if (authData?.token && next) {
        setAuthData(authData.token, next);
      }
      return next;
    });
  }, []);

  // Handle OAuth callback
  const handleOAuthCallback = useCallback(async () => {
    const authResult = await handleAuthCallback();
    
    if (authResult) {
      if (authResult.success) {
        // Get auth data after callback
        const authData = getAuthData();
        if (authData.isAuthenticated) {
          login(authData.token, authData.user);
        }
        return { success: true, message: 'Login successful! Welcome to MedBrainix.' };
      } else {
        return { success: false, error: authResult.error };
      }
    }
    return null;
  }, [login]);

  // Check authentication status on mount
  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  // Listen for storage changes (multi-tab sync)
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'logout' && isAuthenticated) {
        // Another tab logged out
        logout();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [logout, isAuthenticated]);

  // Auto Logout after 1 hour (60 minutes) of inactivity with Cross-Tab Activity Sync
  useEffect(() => {
    if (!isAuthenticated) return;

    let inactivityTimer = null;
    const INACTIVITY_LIMIT = 60 * 60 * 1000; // 1 hour in milliseconds

    const scheduleTimer = (duration) => {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(() => {
        // Double check cross-tab activity stored in localStorage before logging out
        const storedLastActivity = parseInt(localStorage.getItem('last_user_activity') || '0', 10);
        const timeSinceActive = Date.now() - storedLastActivity;
        
        if (storedLastActivity > 0 && timeSinceActive < INACTIVITY_LIMIT) {
          // Another tab was active recently! Reschedule for the remaining time.
          scheduleTimer(INACTIVITY_LIMIT - timeSinceActive);
        } else {
          console.log('Session timed out after 1 hour of total inactivity across tabs');
          logout();
        }
      }, duration);
    };

    let lastRecordedActivity = Date.now();
    localStorage.setItem('last_user_activity', lastRecordedActivity.toString());

    const resetTimer = () => {
      const now = Date.now();
      // Throttle localStorage writes to once every 5 seconds to minimize disk/storage overhead
      if (now - lastRecordedActivity >= 5000) {
        lastRecordedActivity = now;
        localStorage.setItem('last_user_activity', now.toString());
      }
      scheduleTimer(INACTIVITY_LIMIT);
    };

    // Listen for storage events so this tab knows when the user is active in other tabs
    const handleStorageActivity = (e) => {
      if (e.key === 'last_user_activity' && e.newValue) {
        lastRecordedActivity = parseInt(e.newValue, 10) || Date.now();
        scheduleTimer(INACTIVITY_LIMIT);
      }
    };

    // Events to track user activity in the current window
    const activityEvents = [
      'mousedown', 'mousemove', 'keydown', 
      'scroll', 'touchstart', 'click'
    ];

    // Initialize timer for 1 hour
    scheduleTimer(INACTIVITY_LIMIT);

    // Add event listeners
    activityEvents.forEach(event => {
      window.addEventListener(event, resetTimer, { passive: true });
    });
    window.addEventListener('storage', handleStorageActivity);

    // Cleanup
    return () => {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      activityEvents.forEach(event => {
        window.removeEventListener(event, resetTimer);
      });
      window.removeEventListener('storage', handleStorageActivity);
    };
  }, [isAuthenticated, logout]);

  // Context value
  const value = {
    user,
    isAuthenticated,
    loading,
    login,
    logout,
    updateUser,
    checkAuthStatus,
    handleOAuthCallback
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;

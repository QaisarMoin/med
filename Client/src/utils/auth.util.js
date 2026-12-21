// Frontend Authentication Utilities
import toast from 'react-hot-toast';

// Store auth data in localStorage
export const setAuthData = (token, user) => {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
};

// Get auth data from localStorage
export const getAuthData = () => {
  const token = localStorage.getItem('token');
  const user = localStorage.getItem('user');
  
  return {
    token,
    user: user ? JSON.parse(user) : null,
    isAuthenticated: !!token
  };
};

// Clear auth data from localStorage
export const clearAuthData = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('last_user_activity');
};

// Check if user is authenticated
export const isAuthenticated = () => {
  const { token } = getAuthData();
  return !!token;
};

// Get current user
export const getCurrentUser = () => {
  const { user } = getAuthData();
  return user;
};

// Setup axios interceptor for API calls
export const setupAuthInterceptor = (axiosInstance) => {
  // Request interceptor to add token
  axiosInstance.interceptors.request.use(
    (config) => {
      const { token } = getAuthData();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => {
      return Promise.reject(error);
    }
  );

  // Response interceptor to handle auth errors
  axiosInstance.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) {
        const errorMsg = error.response?.data?.message || 'Your session has expired. Please log in again.';
        clearAuthData();
        
        // Only redirect to login if we are not already on the login page
        if (window.location.pathname !== '/login') {
          sessionStorage.setItem('auth_flash_message', errorMsg);
          toast.error(errorMsg, { id: 'session-expired-toast', duration: 4000 });
          setTimeout(() => {
            if (window.location.pathname !== '/login') {
              window.location.href = '/login';
            }
          }, 600);
        }
      }
      return Promise.reject(error);
    }
  );
};

const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '');
  }
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return 'http://localhost:5050/api';
  }
  return `http://${hostname}:5050/api`;
};

// Handle Google OAuth callback via one-time code exchange (no JWT/user in URL)
export const handleAuthCallback = async () => {
  const params = new URLSearchParams(window.location.search);
  const success = params.get('success');
  const code = params.get('code');
  const error = params.get('error');

  if (success === 'true' && code) {
    // Immediately strip the one-time code from browser URL history
    window.history.replaceState({}, document.title, window.location.pathname);
    try {
      const res = await fetch(`${getApiBaseUrl()}/auth/google/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.data?.token || !json?.data?.user) {
        return {
          success: false,
          error: json?.message || 'Failed to complete Google authentication',
        };
      }
      setAuthData(json.data.token, json.data.user);
      return {
        success: true,
        message: 'Login successful!',
      };
    } catch (_) {
      return {
        success: false,
        error: 'Failed to process authentication data',
      };
    }
  } else if (error) {
    // Clear URL parameters
    window.history.replaceState({}, document.title, window.location.pathname);
    
    return {
      success: false,
      error: decodeURIComponent(error)
    };
  }

  return null; // No auth callback present
};

// Logout function
export const logout = async () => {
  try {
    const { token } = getAuthData();
    if (token) {
      await fetch(`${getApiBaseUrl()}/auth/logout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
    }
  } catch (error) {
    console.error('Logout error:', error?.message || 'Unknown error');
  } finally {
    // Always clear local data
    clearAuthData();
    // Redirect to login
    window.location.href = '/login';
  }
};

// Protected route component (for React Router)
export const ProtectedRoute = ({ children }) => {
  if (!isAuthenticated()) {
    window.location.href = '/login';
    return null;
  }
  
  return children;
};

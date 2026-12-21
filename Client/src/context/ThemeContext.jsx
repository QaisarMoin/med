/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  // Read saved preference; default to 'dark'
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved ? saved === 'dark' : true;
  });

  useEffect(() => {
    const root = document.documentElement;
    const path = window.location.pathname;
    
    // List of routes that should always be in light mode
    const lightOnlyRoutes = ['/', '/book-demo', '/thank-you', '/public-payment', '/login', '/clinic-signup', '/clinic-login', '/blog'];
    const isLightOnly = lightOnlyRoutes.includes(path) || path.startsWith('/self-register') || path.startsWith('/clinic-screen') || path.startsWith('/waiting') || path.startsWith('/blog') || path.startsWith('/patient-portal');

    if (isDark && !isLightOnly) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    
    if (!isLightOnly) {
      localStorage.setItem('theme', isDark ? 'dark' : 'light');
    }
  }, [isDark]);

  const toggle = () => setIsDark(prev => !prev);

  return (
    <ThemeContext.Provider value={{ isDark, toggle, setIsDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);

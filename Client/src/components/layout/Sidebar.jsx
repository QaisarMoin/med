import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  FileText, 
  Stethoscope, 
  UserSquare, 
  LogOut, 
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Settings,
  Sun,
  Moon,
  CreditCard,
  Smartphone,
  Receipt,
  MessageCircle,
  History,
  IndianRupee
} from 'lucide-react';
import { BILLING_MODULE_KEY, hasBillingModuleAccess } from '../../utils/billing.util';
import Logo from '../../assets/Logo.png';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { getUserAvatar } from '../../utils/avatar.util';
import { clinicSettingsAPI } from '../../services/api';

// Routes where sidebar should auto-collapse to icon-only mode
const AUTO_COLLAPSE_ROUTES = ['/doctor-audio', '/receptionist-audio'];

const Sidebar = ({ onCollapseChange }) => {
  const { user, logout } = useAuth();
  const { isDark, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Collapsed = icon-only mode (desktop)
  const [collapsed, setCollapsed] = useState(false);

  // Auto-collapse when on doctor-audio routes
  useEffect(() => {
    const shouldCollapse = AUTO_COLLAPSE_ROUTES.some(r => location.pathname.startsWith(r));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(shouldCollapse);
  }, [location.pathname]);

  // Notify parent of width changes so main content adjusts
  useEffect(() => {
    onCollapseChange?.(collapsed);
  }, [collapsed, onCollapseChange]);

  // Check if clinic has Pediatric Neurology specialty
  const [isPediatricNeurology, setIsPediatricNeurology] = useState(() => {
    try {
      const cached = localStorage.getItem(`is_pediatric_neuro_${user?.clinic_id || 'curr'}`);
      return cached === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let isMounted = true;
    const checkClinicType = async () => {
      try {
        const [typesRes, selectedRes] = await Promise.all([
          clinicSettingsAPI.getTypes(),
          clinicSettingsAPI.getSelectedTypes()
        ]);
        if (isMounted && typesRes?.success && selectedRes?.success) {
          const allTypes = Array.isArray(typesRes.data)
            ? typesRes.data
            : (typesRes.data?.types || []);
          const selectedIds = Array.isArray(selectedRes.data)
            ? selectedRes.data
            : (selectedRes.data?.selectedTypeIds || []);
          const pedNeuroType = allTypes.find(t => t.subtype_key === 'pediatric_neurology');
          const isPed = Boolean(pedNeuroType && selectedIds.map(Number).includes(Number(pedNeuroType.id)));
          setIsPediatricNeurology(isPed);
          try {
            localStorage.setItem(`is_pediatric_neuro_${user?.clinic_id || 'curr'}`, String(isPed));
          } catch {}
        }
      } catch (err) {
        console.debug('Failed to check clinic type in Sidebar:', err);
      }
    };

    if (user) {
      checkClinicType();
    }
    return () => { isMounted = false; };
  }, [user?.clinic_id]);

  const navigation = [
    { name: 'Dashboard',            icon: LayoutDashboard,  path: '/dashboard',              module: null },
    { name: 'New Consultation',     icon: FileText,         path: '/receptionist-audio',     module: 'new_consultation' },
    { name: 'Previous Patient Register', icon: History,     path: '/previous-patient-register', module: 'new_consultation' },
    { name: 'Doctor Assistant',     icon: Stethoscope,      path: '/doctor-audio',           module: 'doctor_assistant' },
    { name: 'Patient Records',      icon: UserSquare,       path: '/patient-records',        module: 'patient_records' },
    { name: 'Billing & Receipts',   icon: IndianRupee,      path: '/billing',                module: BILLING_MODULE_KEY, requireRole: ['admin', 'receptionist', 'doctor'] },
    { name: 'WhatsApp Integration', icon: MessageCircle,    path: '/whatsapp',               module: null, requireRole: ['admin', 'doctor'], requirePediatric: true, requireWhatsappEnabled: true },
    { name: 'Settings',             icon: Settings,         path: '/settings',               module: null },
    { name: 'Subscription',         icon: Smartphone,       path: '/subscription',           module: null, requireRole: 'admin' },
    { name: 'Invoices',             icon: Receipt,          path: '/invoices',               module: null, requireRole: 'admin' }
  ];

  const getDaysRemaining = () => {
    if (!user?.clinic_info) return null;
    const { subscription_status, trial_end_date, subscription_end_date } = user.clinic_info;
    const endDate = subscription_status === 'trial' ? trial_end_date : subscription_end_date;
    if (!endDate) return null;
    
    const today = new Date();
    const end = new Date(endDate);
    const diffTime = end - today;
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const daysLeft = getDaysRemaining();

  const rawWhatsappEnabled = user?.clinic_info?.whatsapp_notifications_enabled;
  const isWhatsappNotificationsEnabled =
    rawWhatsappEnabled === undefined || rawWhatsappEnabled === null
      ? true
      : Boolean(Number(rawWhatsappEnabled));

  const filteredNavigation = navigation.filter(item => {
    if (item.requireRole) {
      const allowedRoles = Array.isArray(item.requireRole) ? item.requireRole : [item.requireRole];
      if (!allowedRoles.includes(user?.role)) return false;
    }
    if (item.requirePediatric && !isPediatricNeurology) return false;
    if (item.requireWhatsappEnabled && !isWhatsappNotificationsEnabled) return false;
    if (item.module === BILLING_MODULE_KEY) {
      return hasBillingModuleAccess(user);
    }
    if (item.module && !user?.accessible_modules?.includes(item.module)) return false;
    return true;
  });

  const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + '/');

  const sidebarWidth = collapsed ? 'w-16' : 'w-64';

  return (
    <>
      {/* Mobile Hamburger */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-2 rounded-md bg-white dark:bg-gray-800 shadow-md text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:text-white focus:outline-none"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black bg-opacity-50 z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`
          fixed top-0 left-0 h-full bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 z-40
          transition-all duration-300 ease-in-out
          ${sidebarWidth}
          transform ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0
        `}
      >
        <div className="flex flex-col h-full overflow-hidden">

          {/* Logo / Brand */}
          <div className={`border-b border-gray-100 dark:border-gray-700 flex items-center ${collapsed ? 'p-4 justify-center' : 'p-5 justify-between'}`}>
            <div className="flex items-center min-w-0">
              <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center overflow-visible">
                <img src={Logo} alt="MedBrainix Logo" className="w-24 h-20 max-w-none object-contain font-bold" />
              </div>
              {!collapsed && (
                <h1 className="ml-3 text-base font-bold text-gray-900 dark:text-white leading-tight truncate">
                  MedBrainix
                </h1>
              )}
            </div>
            {/* Desktop collapse toggle */}
            <button
              onClick={() => setCollapsed(c => !c)}
              className={`hidden lg:flex items-center justify-center w-6 h-6 rounded-full hover:bg-gray-100 dark:bg-gray-800 text-gray-400 hover:text-gray-700 dark:text-gray-200 transition-colors flex-shrink-0 ${collapsed ? 'mt-2' : ''}`}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
            {filteredNavigation.map((item) => {
              const active = isActive(item.path);
              return (
                <button
                  key={item.name}
                  onClick={() => {
                    navigate(item.path);
                    setMobileOpen(false);
                  }}
                  title={collapsed ? item.name : undefined}
                  className={`
                    w-full flex items-center rounded-xl transition-all duration-200
                    ${collapsed ? 'justify-center px-2 py-3' : 'space-x-3 px-4 py-3'}
                    ${active ? 'bg-brand-50 dark:bg-brand-900/20 text-brand-500 dark:text-brand-400' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 hover:text-gray-900 dark:hover:text-white'}
                  `}
                >
                  <item.icon className={`w-5 h-5 flex-shrink-0 ${active ? 'text-brand-500 dark:text-brand-400' : ''}`} />
                  {!collapsed && (
                    <div className="flex-1 flex items-center justify-between min-w-0">
                      <span className="font-medium truncate">{item.name}</span>
                      {item.name === 'Subscription' && daysLeft !== null && daysLeft <= 7 && (
                        <span className={`
                          ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold
                          ${daysLeft <= 3 ? 'bg-red-500 text-white animate-pulse' : 'bg-amber-500 text-white'}
                        `}>
                          {daysLeft > 0 ? `${daysLeft}d` : 'Expire'}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </nav>

          {/* User + Logout */}
          <div className={`border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 ${collapsed ? 'p-2' : 'p-4'}`}>
            {/* Avatar */}
            <div className={`flex items-center mb-2 ${collapsed ? 'justify-center' : 'px-2'}`}>
              <img 
                src={getUserAvatar(user)} 
                alt="user avatar" 
                className="w-10 h-10 rounded-full border-2 border-white shadow-sm flex-shrink-0 object-cover bg-white dark:bg-gray-800"
              />
              {!collapsed && (
                <div className="ml-3 overflow-hidden">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{user?.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate capitalize">{user?.role || 'User'}</p>
                </div>
              )}
            </div>
            {/* Theme Toggle */}
            <button
              onClick={toggle}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className={`
                w-full flex items-center rounded-xl py-2.5 mb-1 text-gray-600 dark:text-gray-300 hover:text-yellow-500 hover:bg-yellow-50 transition-all duration-200
                ${collapsed ? 'justify-center px-2' : 'space-x-3 px-4'}
              `}
            >
              {isDark
                ? <Sun className="w-5 h-5 flex-shrink-0 text-yellow-400" />
                : <Moon className="w-5 h-5 flex-shrink-0 text-brand-500" />
              }
              {!collapsed && (
                <span className="font-medium">
                  {isDark ? 'Light Mode' : 'Dark Mode'}
                </span>
              )}
            </button>
            {/* Logout */}
            <button
              onClick={logout}
              title={collapsed ? 'Logout' : undefined}
              className={`
                w-full flex items-center rounded-xl py-2.5 text-gray-600 dark:text-gray-300 hover:text-red-600 hover:bg-red-50 transition-all duration-200
                ${collapsed ? 'justify-center px-2' : 'space-x-3 px-4'}
              `}
            >
              <LogOut className="w-5 h-5 flex-shrink-0" />
              {!collapsed && <span className="font-medium">Logout</span>}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;

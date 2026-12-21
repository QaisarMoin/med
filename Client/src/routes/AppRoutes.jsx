import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import PrivateRoute from './PrivateRoute';
import SubscriptionGuard from '../components/SubscriptionGuard';

// Import page components
import DoctorLogin from '../pages/Login';
import ClinicLogin from '../pages/ClinicLogin';
import ClinicSignup from '../pages/ClinicSignup'; // Added by Qaisar: Clinic Admin registration
import Dashboard from '../pages/Dashboard';
import ClinicDashboard from '../pages/ClinicDashboard'; // Added by Qaisar: Clinic Admin landing page
import ReceptionistAudio from '../components/ReceptionistAudio';
import DoctorAudio from '../components/DoctorAudio';
import PatientRecords from '../pages/PatientRecords'; // --Qaisar
import Settings from '../pages/Settings'; // Unified Settings module
import PatientWaiting from '../pages/PatientWaiting'; // Public patient waiting queue
import PatientHistoryPortal from '../pages/PatientHistoryPortal'; // Public patient visit & prescription history portal
import SelfRegister from '../pages/SelfRegister'; // Added Public Patient Self Registration
import ClinicScreen from '../pages/ClinicScreen'; // Added Public Clinic TV Screen
import TutorialPage from '../pages/TutorialPage'; // Added for fresh admins
import ConsultationPage from '../pages/ConsultationPage'; // Added for professional agreement
import PaymentPage from '../pages/PaymentPage'; // Added for expired trials
import Subscription from '../pages/Subscription'; // Added for managing subscription
import Invoices from '../pages/Invoices'; // Added for billing history
import BillingPage from '../pages/BillingPage'; // Patient Consultation Billing & Receipts
import WhatsAppSettings from '../pages/WhatsAppSettings'; // WhatsApp integration
import PreviousPatientRegister from '../pages/PreviousPatientRegister'; // Previous/historical patient registration
// Landing page is now integrated into Client
import LandingPage from '../landing-page/LandingPage';
import BookDemo from '../landing-page/pages/BookDemo';
import ThankYou from '../landing-page/pages/ThankYou';
import PublicPaymentPage from '../landing-page/pages/PublicPaymentPage';
import Blog from '../landing-page/pages/Blog';
import SingleBlog from '../landing-page/pages/SingleBlog';
import PrivacyPolicy from '../landing-page/pages/PrivacyPolicy';
import TermsOfService from '../landing-page/pages/TermsOfService';

import PageTransition from '../components/common/PageTransition';

// Layouts and Sections
import DashboardLayout from '../components/layout/DashboardLayout';
import DashboardHome from '../components/dashboard/DashboardHome';

const LegacySettingsRedirect = ({ to }) => {
  const loc = useLocation();
  return <Navigate to={to} replace state={loc.state} />;
};

// OAuth Callback Component
const OAuthCallback = () => {
  const { isAuthenticated } = useAuth();
  
  // If already authenticated, redirect to dashboard
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  
  // The Login component will handle the OAuth callback
  return <DoctorLogin />;
};

const AppRoutes = () => {
  const { isAuthenticated, user } = useAuth();
  const { isDark } = useTheme();
  const location = useLocation();

  const rawWhatsappEnabled = user?.clinic_info?.whatsapp_notifications_enabled;
  const isWhatsappNotificationsEnabled =
    rawWhatsappEnabled === undefined || rawWhatsappEnabled === null
      ? true
      : Boolean(Number(rawWhatsappEnabled));

  useEffect(() => {
    const root = document.documentElement;
    // List of routes that should always be in light mode
    const lightOnlyRoutes = ['/', '/book-demo', '/thank-you', '/public-payment', '/login', '/clinic-signup', '/clinic-login', '/consultation', '/blog', '/privacy-policy', '/terms-of-service'];
    const isLightOnly = lightOnlyRoutes.includes(location.pathname) || 
                       location.pathname.startsWith('/self-register') || 
                       location.pathname.startsWith('/clinic-screen') || 
                       location.pathname.startsWith('/waiting') ||
                       location.pathname.startsWith('/patient-portal');

    if (isLightOnly) {
      root.classList.remove('dark');
    } else if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [location.pathname, isDark]);

  return (
    <Routes>
      {/* Public Routes */}
      <Route 
        path="/login" 
        element={
          isAuthenticated ? <Navigate to="/dashboard" replace /> : <PageTransition key={location.pathname}><DoctorLogin /></PageTransition>
        } 
      />

      {/* Added by Qaisar: Clinic Admin Registration */}
      <Route 
        path="/clinic-signup" 
        element={
          isAuthenticated ? <Navigate to="/dashboard" replace /> : <PageTransition key={location.pathname}><ClinicSignup /></PageTransition>
        } 
      />

      {/* Added by Qaisar: Clinic Admin Login */}
      <Route 
        path="/clinic-login" 
        element={
          isAuthenticated ? <Navigate to="/dashboard" replace /> : <PageTransition key={location.pathname}><ClinicLogin /></PageTransition>
        } 
      />

      {/* Public patient waiting room — no login required */}
      <Route path="/waiting" element={<PatientWaiting />} />
      <Route path="/waiting/:clinicId" element={<PatientWaiting />} />

      {/* Public patient history & prescription portal — OTP / Password login */}
      <Route path="/patient-portal/:clinicId" element={<PatientHistoryPortal />} />

      {/* Public patient self-registration — no login required */}
      <Route path="/self-register/:clinicId" element={<SelfRegister />} />
      
      {/* Public Clinic TV Screen — no login required */}
      <Route path="/clinic-screen/:clinicId" element={<ClinicScreen />} />
      
      {/* Public Landing Pages */}
      <Route path="/" element={<PageTransition key={location.pathname}><LandingPage /></PageTransition>} />
      <Route path="/book-demo" element={<PageTransition key={location.pathname}><BookDemo /></PageTransition>} />
      <Route path="/thank-you" element={<PageTransition key={location.pathname}><ThankYou /></PageTransition>} />
      <Route path="/public-payment" element={<PageTransition key={location.pathname}><PublicPaymentPage /></PageTransition>} />
      <Route path="/blog" element={<PageTransition key={location.pathname}><Blog /></PageTransition>} />
      <Route path="/blog/:id" element={<PageTransition key={location.pathname}><SingleBlog /></PageTransition>} />
      <Route path="/privacy-policy" element={<PageTransition key={location.pathname}><PrivacyPolicy /></PageTransition>} />
      <Route path="/terms-of-service" element={<PageTransition key={location.pathname}><TermsOfService /></PageTransition>} />
      {/* OAuth Callback Route */}
      <Route 
        path="/auth/callback" 
        element={<OAuthCallback />} 
      />

      {/* Subscription Required Pages */}
      <Route 
        path="/consultation" 
        element={
          <PrivateRoute>
             <ConsultationPage />
          </PrivateRoute>
        }
      />
      <Route 
        path="/tutorial" 
        element={
          <PrivateRoute>
             <TutorialPage />
          </PrivateRoute>
        }
      />
      <Route 
        path="/payment" 
        element={
          <PrivateRoute>
             <PaymentPage />
          </PrivateRoute>
        }
      />
      
      {/* Protected Routes wrapped in DashboardLayout & SubscriptionGuard */}
      <Route 
        element={
          <PrivateRoute>
            <SubscriptionGuard>
              <DashboardLayout />
            </SubscriptionGuard>
          </PrivateRoute>
        }
      >
        {/* Removed 'index' route to prevent conflict with the root LandingPage */}
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="receptionist-audio" element={<ReceptionistAudio />} />
        <Route path="doctor-audio" element={<DoctorAudio />} />
        <Route path="doctor-audio/:patientId" element={<DoctorAudio />} />
        <Route path="patient-records" element={<PatientRecords />} />
        <Route path="clinic-dashboard" element={<ClinicDashboard />} />

        {/* Unified Settings Module */}
        <Route path="settings" element={<Settings />} />
        <Route path="settings/team" element={<Settings />} />
        <Route path="settings/team/:subTab" element={<Settings />} />
        <Route path="settings/catalog" element={<Settings />} />
        <Route path="settings/catalog/:subTab" element={<Settings />} />
        <Route path="settings/clinic" element={<Settings />} />
        <Route path="settings/profile" element={<Settings />} />

        {/* Backward-compatible legacy Settings redirects */}
        <Route path="clinic-admin" element={<LegacySettingsRedirect to="/settings/team" />} />
        <Route path="clinic-settings" element={<LegacySettingsRedirect to="/settings/catalog" />} />
        <Route path="clinic-profile" element={<LegacySettingsRedirect to="/settings/clinic" />} />
        <Route path="profile" element={<LegacySettingsRedirect to="/settings/profile" />} />
        <Route path="subscription" element={<Subscription />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="billing" element={<BillingPage />} />
        <Route
          path="whatsapp"
          element={isWhatsappNotificationsEnabled ? <WhatsAppSettings /> : <Navigate to="/dashboard" replace />}
        />
        <Route path="previous-patient-register" element={<PreviousPatientRegister />} />
      </Route>

      {/* Catch all route */}
      <Route
        path="*"
        element={
          <Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />
        }
      />
    </Routes>
  );
};

export default AppRoutes;

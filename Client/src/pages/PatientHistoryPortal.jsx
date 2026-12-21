import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import toast from 'react-hot-toast';
import {
  Phone, Mail, Lock, Eye, EyeOff, KeyRound, ShieldCheck, ArrowRight,
  Stethoscope, Calendar, Pill, FlaskConical, Activity, FileText, Printer,
  LogOut, Users, CheckCircle2, Clock, RefreshCw, X, Image as ImageIcon,
  ExternalLink, ClipboardList, Download
} from 'lucide-react';
import { patientPortalAPI } from '../services/api';
import { resolveProtectedFileUrl, registerFileTokens, downloadProtectedFile } from '../utils/fileUrl.util';
import { escapeHtml } from '../utils/htmlSanitizer.util';
import { parsePrintLines } from '../utils/bulletText.util';
import { formatFollowUpDisplay } from '../utils/followUp.util';
import BotProtectionField from '../components/common/BotProtectionField';

import { printPrescription as printDefault } from '../components/doctor/PrintPrescription';
import { printPrescription as printNoFooter } from '../components/doctor/PrintPrescriptionNoFooter';
import { printPrescription as printNoHeader } from '../components/doctor/PrintPrescriptionNoHeader';
import { printPrescription as printNoHeaderNoFooter } from '../components/doctor/PrintPrescriptionNoHeaderNoFooter';
import { printPrescription as printOnlyBigHeader } from '../components/doctor/PrintPrescriptionOnlyBigHeader';
import { printPrescription as printSidebarLayout } from '../components/doctor/PrintPrescriptionSidebarLayout';
import { formatDateIST } from '../utils/date.util';

const getBackendOrigin = () => {
  const apiBase = import.meta.env.VITE_API_BASE_URL;
  if (apiBase) return apiBase.replace(/\/api\/?$/, '');
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  return `http://${hostname}:5050`;
};

const fmtDate = (d) => {
  if (!d) return '—';
  return formatDateIST(d, 'DD MMM YYYY', String(d));
};

const formatTiming = (timing) => {
  if (!timing) return '—';
  if (Array.isArray(timing)) return timing.length ? timing.join(' · ') : '—';
  return String(timing);
};

export default function PatientHistoryPortal() {
  const { clinicId } = useParams();
  const publicToken = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pt') : null;
  const storageKey = `medbrainix_portal_token_${clinicId}`;

  const [clinicInfo, setClinicInfo] = useState(null);
  const [clinicLoading, setClinicLoading] = useState(true);

  // Auth flow state: 'check' | 'password' | 'otp' | 'portal'
  const [step, setStep] = useState('check');
  const [identifier, setIdentifier] = useState('');
  const [checkMeta, setCheckMeta] = useState(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpDeliveryInfo, setOtpDeliveryInfo] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [botToken, setBotToken] = useState('');

  // Authenticated portal state (supports direct staff preview handoff via URL hash)
  const [initialHashParams] = useState(() => {
    if (typeof window === 'undefined' || !window.location.hash) return { staffToken: '', patientCode: '' };
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    return {
      staffToken: hashParams.get('staffToken') || '',
      patientCode: hashParams.get('patientCode') || '',
    };
  });
  const [portalToken, setPortalToken] = useState(() => {
    if (initialHashParams.staffToken) {
      sessionStorage.setItem(storageKey, initialHashParams.staffToken);
      return initialHashParams.staffToken;
    }
    return sessionStorage.getItem(storageKey) || '';
  });
  const [profiles, setProfiles] = useState([]);
  const [selectedCode, setSelectedCode] = useState(() => initialHashParams.patientCode || '');
  const [historyData, setHistoryData] = useState({ patient: null, visits: [] });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedVisitIdx, setSelectedVisitIdx] = useState(0);

  // Set / change password modal inside portal
  const [showSetPasswordModal, setShowSetPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handlePrintReport = (url, name, isPdf) => {
    if (!url) return;
    if (isPdf) {
      const pdfWin = window.open(url, '_blank', 'noopener,noreferrer');
      if (pdfWin) {
        try {
          pdfWin.focus();
        } catch {
          // Cross-origin PDF viewers use their built-in print icon
        }
      }
      return;
    }

    const printWin = window.open('', '_blank', 'width=900,height=720');
    if (!printWin) {
      toast.error('Please allow popups to print this document');
      return;
    }
    const safeTitle = escapeHtml(name || 'Patient Report');
    const safeSrc = escapeHtml(url);
    printWin.document.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
    <style>
      body { margin: 0; padding: 16px; display: flex; flex-direction: column; align-items: center; font-family: sans-serif; background: #fff; }
      h4 { margin: 0 0 12px; font-size: 13px; color: #374151; }
      img { max-width: 100%; max-height: 92vh; object-fit: contain; }
      @media print { body { padding: 0; } h4 { display: none; } img { max-height: 100vh; } }
    </style>
  </head>
  <body>
    <h4>${safeTitle}</h4>
    <img src="${safeSrc}" alt="${safeTitle}" onload="setTimeout(function(){ window.focus(); window.print(); }, 250);" />
  </body>
</html>`);
    printWin.document.close();
  };

  // Report image lightbox preview
  const [previewReport, setPreviewReport] = useState(null);

  // Load clinic info on mount
  useEffect(() => {
    let active = true;
    setClinicLoading(true);
    patientPortalAPI.getClinicInfo(clinicId, publicToken)
      .then((res) => {
        if (active && res?.success) setClinicInfo(res.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setClinicLoading(false);
      });
    return () => { active = false; };
  }, [clinicId]);

  // Resend OTP countdown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleLogout = useCallback(() => {
    if (portalToken) {
      patientPortalAPI.logout(clinicId, portalToken).catch(() => {});
    }
    sessionStorage.removeItem(storageKey);
    setPortalToken('');
    setProfiles([]);
    setSelectedCode('');
    setHistoryData({ patient: null, visits: [] });
    setPassword('');
    setOtp('');
    setAuthError('');
    setStep('check');
  }, [storageKey]);

  const loadPortalSession = useCallback(async (tok) => {
    try {
      const res = await patientPortalAPI.getProfile(clinicId, tok);
      if (res?.success && res.data) {
        if (res.data.clinic) setClinicInfo(res.data.clinic);
        const list = res.data.profiles || [];
        setProfiles(list);
        if (list.length > 0) {
          setSelectedCode(prev => (prev && list.some(p => p.patient_code === prev) ? prev : list[0].patient_code));
        }
        setStep('portal');
      } else {
        handleLogout();
      }
    } catch {
      handleLogout();
    }
  }, [clinicId, handleLogout]);

  // Restore session if token exists and strip one-time staffToken hash from address bar
  useEffect(() => {
    if (initialHashParams.staffToken && typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [initialHashParams.staffToken]);

  useEffect(() => {
    if (portalToken) {
      loadPortalSession(portalToken);
    }
  }, [portalToken, loadPortalSession]);

  // Fetch selected patient's visit history
  useEffect(() => {
    if (step !== 'portal' || !portalToken || !selectedCode) return;
    let active = true;
    setHistoryLoading(true);
    patientPortalAPI.getHistory(clinicId, selectedCode, portalToken)
      .then((res) => {
        if (active && res?.success) {
          setHistoryData(res.data || { patient: null, visits: [] });
        }
      })
      .catch((err) => {
        if (err?.response?.status === 401) handleLogout();
        else toast.error('Failed to load visit history');
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => { active = false; };
  }, [step, portalToken, selectedCode, clinicId, handleLogout]);

  const triggerOtpSend = async (idValue) => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await patientPortalAPI.sendOtp(clinicId, idValue, {
        _hp: honeypot,
        ...(botToken ? { cf_turnstile_token: botToken } : {}),
      }, publicToken);
      setOtpDeliveryInfo(res.data);
      setResendCooldown(30);
      setStep('otp');
      toast.success('OTP sent successfully!');
    } catch (err) {
      setAuthError(err?.response?.data?.message || 'Failed to send OTP. Please contact clinic reception.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCheckIdentifier = async (e) => {
    e.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed) {
      setAuthError('Please enter your mobile number or email address');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await patientPortalAPI.checkIdentifier(clinicId, trimmed, publicToken);
      const data = res?.data;
      if (!data?.exists) {
        setAuthError('No patient record found with this mobile number or email in this clinic.');
        return;
      }
      setCheckMeta(data);
      if (data.hasPassword) {
        setStep('password');
      } else {
        setAuthLoading(false);
        await triggerOtpSend(trimmed);
      }
    } catch (err) {
      setAuthError(err?.response?.data?.message || 'Unable to verify your details.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    if (!password) {
      setAuthError('Please enter your password');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await patientPortalAPI.loginWithPassword(clinicId, identifier.trim(), password, publicToken);
      const tok = res?.data?.token;
      if (tok) {
        sessionStorage.setItem(storageKey, tok);
        setPortalToken(tok);
        toast.success('Logged in successfully!');
      }
    } catch (err) {
      setAuthError(err?.response?.data?.message || 'Invalid password.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setAuthError('Please enter the 6-digit OTP');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await patientPortalAPI.verifyOtp(clinicId, identifier.trim(), otp.trim(), publicToken);
      const tok = res?.data?.token;
      if (tok) {
        sessionStorage.setItem(storageKey, tok);
        setPortalToken(tok);
        toast.success('Verified successfully!');
      }
    } catch (err) {
      setAuthError(err?.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSavePortalPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setSavingPassword(true);
    try {
      await patientPortalAPI.setPassword(clinicId, newPassword, selectedCode, portalToken);
      setProfiles(prev => prev.map(p => (p.patient_code === selectedCode ? { ...p, hasPassword: true } : p)));
      setNewPassword('');
      setConfirmPassword('');
      setShowSetPasswordModal(false);
      toast.success('Portal password saved! You can use it next time.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleOpenPrintVisit = (visit) => {
    if (clinicInfo?.file_tokens) registerFileTokens(clinicInfo.file_tokens);
    if (historyData?.file_tokens) registerFileTokens(historyData.file_tokens);
    const formattedConsult = {
      id: visit.consultation_id || visit.patient_id,
      patientId: visit.patient_id,
      chiefComplaint: visit.chief_complaint || '',
      diagnosisProvisional: visit.diagnosis_provisional || '',
      diagnosisNotes: visit.diagnosis_notes || '',
      developmentHistory: visit.development_history || '',
      examination: visit.examination || '',
      testsRecommended: visit.tests_recommended || [],
      medications: visit.medications || [],
      doctorAdvice: visit.doctor_advice || [],
      followUpDays: visit.follow_up_days || '0',
      followUpValue: visit.follow_up_value ?? null,
      followUpUnit: visit.follow_up_unit ?? null,
      followUpDate: visit.follow_up_date || null,
      followUpInstructions: visit.follow_up_instructions || '',
      followUpStatus: visit.follow_up_status || 'ACTIVE',
      vitals: visit.vitals || {},
      history: visit.clinical_history || '',
      status: visit.status,
      created_at: visit.consultation_created_at || visit.visit_created_at
    };

    const docProf = {
      name: visit.doctor_name || '',
      designation: visit.doctor_designation || '',
      degrees: visit.doctor_degrees || [],
      registration_number: visit.doctor_registration_number || '',
      signature: visit.doctor_signature || null,
      organization_name: clinicInfo?.name || '',
      clinic_id: clinicInfo?.id || clinicId,
      clinic_info: clinicInfo || {}
    };

    const template = clinicInfo?.prescription_template || 'PrintPrescription';
    const patientObj = historyData.patient;
    if (template === 'PrintPrescriptionNoFooter') {
      printNoFooter(patientObj, formattedConsult, docProf);
    } else if (template === 'PrintPrescriptionNoHeader') {
      printNoHeader(patientObj, formattedConsult, docProf);
    } else if (template === 'PrintPrescriptionNoHeaderNoFooter') {
      printNoHeaderNoFooter(patientObj, formattedConsult, docProf);
    } else if (template === 'PrintPrescriptionOnlyBigHeader') {
      printOnlyBigHeader(patientObj, formattedConsult, docProf);
    } else if (template === 'PrintPrescriptionSidebarLayout') {
      printSidebarLayout(patientObj, formattedConsult, docProf);
    } else if (template === 'PrintPrescriptionPreprintedSidebar') {
      printSidebarLayout(patientObj, formattedConsult, docProf, { stackedLayout: true });
    } else {
      printDefault(patientObj, formattedConsult, docProf);
    }
  };

  const activeProfile = profiles.find(p => p.patient_code === selectedCode) || profiles[0] || null;
  const clinicLogoUrl = clinicInfo?.logo
    ? resolveProtectedFileUrl(clinicInfo.logo, clinicInfo.file_tokens?.[clinicInfo.logo])
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0f1117] text-gray-900 dark:text-gray-100">
      <Helmet>
        <title>{clinicInfo?.name ? `${clinicInfo.name} — Patient History Portal` : 'Patient History Portal | MedBrainix'}</title>
      </Helmet>

      {/* Top Clinic Bar */}
      <header className="bg-white dark:bg-[#161922] border-b border-gray-200 dark:border-gray-800 sticky top-0 z-30 shadow-xs">
        <div className="w-full px-4 sm:px-6 lg:px-10 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {clinicLogoUrl ? (
              <img src={clinicLogoUrl} alt={clinicInfo?.name} className="w-10 h-10 rounded-xl object-contain border border-gray-200 dark:border-gray-700 bg-white p-0.5 shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-white truncate">
                {clinicLoading ? 'Loading clinic...' : (clinicInfo?.name || 'Patient History Portal')}
              </h1>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                {[clinicInfo?.address, clinicInfo?.city, clinicInfo?.phone].filter(Boolean).join(' · ') || 'Patient Visit & Prescription Portal'}
              </p>
            </div>
          </div>

          {step === 'portal' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSetPasswordModal(true)}
                className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{activeProfile?.hasPassword ? 'Change Password' : 'Set Password'}</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-10 py-6 flex flex-col">
        {step !== 'portal' ? (
          <div className="flex-1 flex items-center justify-center py-4">
          <div className="w-full max-w-md bg-white dark:bg-[#1a1d27] rounded-3xl shadow-xl border border-gray-200/80 dark:border-gray-800 p-6 sm:p-8">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
              {step === 'check' ? <ShieldCheck className="w-6 h-6" /> : step === 'password' ? <Lock className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
            </div>

            <h2 className="text-xl font-black text-gray-900 dark:text-white">
              {step === 'check' && 'Access Your Medical History'}
              {step === 'password' && 'Enter Your Password'}
              {step === 'otp' && 'Enter Verification OTP'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-6 leading-relaxed">
              {step === 'check' && 'Enter your registered 10-digit mobile number or email address to view your visits, lab tests, and prescriptions.'}
              {step === 'password' && `Account found (${checkMeta?.maskedPhone || checkMeta?.maskedEmail || identifier}). Enter your portal password to continue.`}
              {step === 'otp' && (
                <span>
                  A 6-digit code has been sent to{' '}
                  {[
                    otpDeliveryInfo?.whatsappSent && otpDeliveryInfo?.maskedPhone ? `WhatsApp (${otpDeliveryInfo.maskedPhone})` : null,
                    otpDeliveryInfo?.emailSent && otpDeliveryInfo?.maskedEmail ? `Email (${otpDeliveryInfo.maskedEmail})` : null
                  ].filter(Boolean).join(' & ') || 'your registered contact'}
                </span>
              )}
            </p>

            {authError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {authError}
              </div>
            )}

            {step === 'check' && (
              <form onSubmit={handleCheckIdentifier} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                    Mobile Number or Email
                  </label>
                  <div className="relative">
                    {identifier.includes('@') ? (
                      <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    ) : (
                      <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    )}
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => { setIdentifier(e.target.value); setAuthError(''); }}
                      placeholder="e.g. 9876543210 or name@email.com"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#11131a] text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 outline-none text-sm font-medium"
                      autoFocus
                    />
                  </div>
                </div>
                <BotProtectionField
                  honeypotValue={honeypot}
                  onHoneypotChange={setHoneypot}
                  onTokenChange={setBotToken}
                />
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3 rounded-xl !bg-indigo-600 hover:!bg-indigo-700 !text-white font-bold text-sm shadow-md shadow-indigo-500/20 flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                >
                  <span>{authLoading ? 'Checking...' : 'Continue'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {step === 'password' && (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    Portal Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setAuthError(''); }}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm font-medium"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3 rounded-xl !bg-indigo-600 hover:!bg-indigo-700 !text-white font-bold text-sm shadow-md disabled:opacity-50 transition-colors"
                >
                  {authLoading ? 'Signing in...' : 'Login'}
                </button>
                <div className="flex items-center justify-between pt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => { setStep('check'); setPassword(''); setAuthError(''); }}
                    className="text-gray-500 hover:text-gray-700 font-semibold"
                  >
                    ← Change Phone/Email
                  </button>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => triggerOtpSend(identifier.trim())}
                    className="text-indigo-600 hover:text-indigo-700 font-bold"
                  >
                    Login with OTP instead
                  </button>
                </div>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    6-Digit OTP Code
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    inputMode="numeric"
                    value={otp}
                    onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setAuthError(''); }}
                    placeholder="••••••"
                    className="w-full text-center tracking-[0.5em] text-xl font-black py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                    autoFocus
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3 rounded-xl !bg-indigo-600 hover:!bg-indigo-700 !text-white font-bold text-sm shadow-md disabled:opacity-50 transition-colors"
                >
                  {authLoading ? 'Verifying...' : 'Verify & View History'}
                </button>
                <div className="flex items-center justify-between pt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => { setStep('check'); setOtp(''); setAuthError(''); }}
                    className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-semibold"
                  >
                    ← Change Phone/Email
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || authLoading}
                    onClick={() => triggerOtpSend(identifier.trim())}
                    className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 font-bold disabled:text-gray-400 flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}
          </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Family Member Switcher when multiple patients share phone/email */}
            {profiles.length > 1 && (
              <div className="bg-white rounded-2xl border border-indigo-100 p-4 shadow-sm">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-indigo-600" />
                  Select Patient Profile ({profiles.length} family members linked)
                </p>
                <div className="flex flex-wrap gap-2">
                  {profiles.map((p) => {
                    const isActive = p.patient_code === selectedCode;
                    return (
                      <button
                        key={p.patient_code}
                        type="button"
                        onClick={() => { setSelectedCode(p.patient_code); setSelectedVisitIdx(0); }}
                        className={`px-4 py-2 rounded-xl border text-left transition-all ${
                          isActive
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-gray-50 text-gray-800 border-gray-200 hover:border-indigo-300'
                        }`}
                      >
                        <p className="text-xs font-extrabold">{p.name}</p>
                        <p className={`text-[10px] ${isActive ? 'text-indigo-100' : 'text-gray-500'}`}>
                          {p.patient_code} · {p.age}Y · {p.gender}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Prompt to set password if none configured */}
            {activeProfile && !activeProfile.hasPassword && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">Set a Portal Password</p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">Create a password so next time you can sign in directly without waiting for OTP.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSetPasswordModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0"
                >
                  Create Password
                </button>
              </div>
            )}

            {/* Patient Banner */}
            {historyData.patient && (
              <div className="bg-white rounded-3xl border border-gray-100 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-xl font-black text-gray-900">{historyData.patient.name}</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {historyData.patient.patient_code}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {historyData.patient.age} yrs · {historyData.patient.gender} · DOB: {fmtDate(historyData.patient.date_of_birth)}
                    {historyData.patient.email ? ` · ${historyData.patient.email}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-center px-4 py-2 bg-indigo-50/60 rounded-2xl border border-indigo-100">
                    <p className="text-lg font-black text-indigo-700">{historyData.visits?.length || 0}</p>
                    <p className="text-[10px] font-bold text-gray-500 uppercase">Total Visits</p>
                  </div>
                </div>
              </div>
            )}

            {/* Visits Timeline */}
            {historyLoading ? (
              <div className="bg-white rounded-3xl p-12 text-center text-sm font-semibold text-gray-400 border border-gray-100">
                Loading your medical history...
              </div>
            ) : !historyData.visits || historyData.visits.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 text-center border border-gray-100">
                <ClipboardList className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-gray-600">No visits found yet.</p>
              </div>
            ) : (() => {
              const activeIdx = Math.min(selectedVisitIdx, historyData.visits.length - 1);
              const v = historyData.visits[activeIdx];
              const hasConsult = Boolean(v.consultation_id || v.diagnosis_provisional || v.medications?.length || v.tests_recommended?.length);
              const vitalsEntries = Object.entries(v.vitals || {}).filter(([, val]) => val !== null && val !== undefined && val !== '');

              return (
                <div className="space-y-4">
                  {/* Prescription / Visit Selector Tabs */}
                  <div className="bg-white dark:bg-[#161922] rounded-2xl border border-gray-200 dark:border-gray-800 p-3 shadow-xs">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2.5 flex items-center gap-1.5">
                      <ClipboardList className="w-3.5 h-3.5 text-indigo-500" />
                      Select Prescription / Visit ({historyData.visits.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                      {historyData.visits.map((visit, idx) => {
                        const isSelected = idx === activeIdx;
                        const docLabel = visit.doctor_name
                          ? (/^dr\.?\s/i.test(visit.doctor_name) ? visit.doctor_name : `Dr. ${visit.doctor_name}`)
                          : 'Doctor Not Assigned';
                        const complaintLabel = visit.chief_complaint || visit.diagnosis_provisional || 'OPD Visit';
                        return (
                          <button
                            key={`${visit.patient_id}-${visit.consultation_id || idx}`}
                            type="button"
                            onClick={() => setSelectedVisitIdx(idx)}
                            className={`text-left p-3 rounded-xl border transition-all min-w-0 ${
                              isSelected
                                ? '!bg-indigo-600 !border-indigo-600 !text-white shadow-md'
                                : 'bg-slate-50 dark:bg-[#1e2230] border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 text-gray-800 dark:text-gray-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className={`text-xs font-extrabold flex items-center gap-1 ${isSelected ? '!text-white' : 'text-indigo-600 dark:text-indigo-400'}`}>
                                <Calendar className="w-3 h-3 shrink-0" />
                                {fmtDate(visit.visit_date)}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase shrink-0 ${
                                isSelected
                                  ? 'bg-white/20 !text-white'
                                  : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                              }`}>
                                {visit.status}
                              </span>
                              {visit.reports?.length > 0 && (
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 flex items-center gap-1 ${
                                  isSelected
                                    ? 'bg-white/20 !text-white'
                                    : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                }`}>
                                  <FileText className="w-3 h-3" />
                                  {visit.reports.length} {visit.reports.length === 1 ? 'report' : 'reports'}
                                </span>
                              )}
                            </div>
                            <p className={`text-xs font-bold truncate ${isSelected ? '!text-white' : 'text-gray-900 dark:text-white'}`}>
                              {docLabel}
                            </p>
                            <p className={`text-[11px] truncate mt-0.5 ${isSelected ? '!text-indigo-100' : 'text-gray-500 dark:text-gray-400'}`}>
                              {complaintLabel}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Prescription Detail Card */}
                  <div className="bg-white dark:bg-[#161922] rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden">
                      {/* Card Top Bar */}
                      <div className="px-5 py-4 bg-slate-50 dark:bg-[#1f2330] border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 flex-wrap">
                          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#161922] border border-gray-200 dark:border-gray-700 text-xs font-extrabold text-gray-800 dark:text-gray-100 flex items-center gap-1.5 shadow-xs">
                            <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            {fmtDate(v.visit_date)}
                          </div>
                          <div>
                            <p className="text-sm font-extrabold text-gray-900 dark:text-white flex items-center gap-1.5">
                              <Stethoscope className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              {v.doctor_name ? (/^dr\.?\s/i.test(v.doctor_name) ? v.doctor_name : `Dr. ${v.doctor_name}`) : 'Doctor Not Assigned'}
                            </p>
                            {v.doctor_designation && (
                              <p className="text-[11px] text-gray-500 dark:text-gray-400">{v.doctor_designation}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            {v.status}
                          </span>
                          {hasConsult && (
                            <button
                              type="button"
                              onClick={() => handleOpenPrintVisit(v)}
                              className="px-3.5 py-1.5 rounded-xl !bg-indigo-600 hover:!bg-indigo-700 !text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Print Prescription
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-5 space-y-5">
                        {/* Chief Complaint & Diagnosis */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#1e2230] border border-gray-100 dark:border-gray-800 min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">Chief Complaint</p>
                            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{v.chief_complaint || '—'}</p>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-indigo-50/40 dark:bg-[#1e2230] border border-indigo-100 dark:border-gray-800 min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-400 mb-1">Diagnosis</p>
                            <p className="text-sm font-bold text-gray-900 dark:text-white whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{v.diagnosis_provisional || 'Pending / Not Recorded'}</p>
                            {v.diagnosis_notes && (
                              <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{v.diagnosis_notes}</p>
                            )}
                          </div>
                        </div>

                        {/* Vitals */}
                        {(vitalsEntries.length > 0 || v.head_circumference_cm || v.height_cm) && (
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1.5">
                              <Activity className="w-3.5 h-3.5 text-rose-500" /> Recorded Vitals
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {vitalsEntries.map(([k, val]) => (
                                <span key={k} className="px-3 py-1 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200">
                                  <span className="uppercase text-gray-400 mr-1">{k.replace(/_/g, ' ')}:</span>
                                  {String(val)}
                                </span>
                              ))}
                              {v.height_cm && !v.vitals?.height && (
                                <span className="px-3 py-1 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200">
                                  <span className="uppercase text-gray-400 mr-1">HEIGHT:</span>{v.height_cm} cm
                                </span>
                              )}
                              {v.head_circumference_cm && (
                                <span className="px-3 py-1 rounded-xl bg-purple-50 border border-purple-200 text-xs font-semibold text-purple-800">
                                  <span className="uppercase text-purple-500 mr-1">HC:</span>{v.head_circumference_cm} cm
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Medicines */}
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1.5">
                            <Pill className="w-3.5 h-3.5 text-purple-600" /> Prescribed Medicines ({v.medications?.length || 0})
                          </p>
                          {v.medications && v.medications.length > 0 ? (
                            <div className="overflow-x-auto rounded-2xl border border-gray-200">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-gray-50 text-[10px] uppercase font-bold text-gray-500 border-b border-gray-200">
                                  <tr>
                                    <th className="px-3.5 py-2.5">Medicine</th>
                                    <th className="px-3.5 py-2.5">Dosage</th>
                                    <th className="px-3.5 py-2.5">Timing</th>
                                    <th className="px-3.5 py-2.5">Duration</th>
                                    <th className="px-3.5 py-2.5">Instructions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                  {v.medications.map((m, mi) => (
                                    <tr key={mi} className="hover:bg-gray-50/50">
                                      <td className="px-3.5 py-2.5 font-bold text-gray-900">{m.name}</td>
                                      <td className="px-3.5 py-2.5 text-gray-700">{m.dosage || '—'}</td>
                                      <td className="px-3.5 py-2.5 text-gray-700 capitalize">{formatTiming(m.timing || m.frequency)}</td>
                                      <td className="px-3.5 py-2.5 text-gray-700">{m.duration || '—'}</td>
                                      <td className="px-3.5 py-2.5 text-gray-600">
                                        {[m.foodRelation || m.food_relation, m.instructions || m.medium_instructions].filter(Boolean).join(' · ') || '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="text-xs text-gray-400 italic">No medicines prescribed on this visit.</p>
                          )}
                        </div>

                        {/* Recommended Tests */}
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1.5">
                            <FlaskConical className="w-3.5 h-3.5 text-teal-600" /> Recommended Tests ({v.tests_recommended?.length || 0})
                          </p>
                          {v.tests_recommended && v.tests_recommended.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {v.tests_recommended.map((t, ti) => (
                                <span key={ti} className="px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-xs font-bold text-teal-800">
                                  {t.name || t}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-gray-400 italic">No diagnostic tests recommended.</p>
                          )}
                        </div>

                        {/* Advice & Follow-up */}
                        {(v.doctor_advice?.length > 0 || v.follow_up_instructions || formatFollowUpDisplay(v)) && (
                          <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Doctor Advice &amp; Follow-Up
                            </p>
                            {v.doctor_advice?.length > 0 && (
                              <ul className="list-disc list-inside text-xs text-gray-700 space-y-0.5">
                                {v.doctor_advice.flatMap((adv, ai) => {
                                  const raw = typeof adv === 'string' ? adv : adv?.text;
                                  const lines = parsePrintLines(raw);
                                  const items = lines.length > 0 ? lines : [raw].filter(Boolean);
                                  return items.map((line, li) => <li key={`${ai}-${li}`}>{line}</li>);
                                })}
                              </ul>
                            )}
                            {formatFollowUpDisplay(v, { includeDate: true }) && (
                              <p className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" /> Next Follow-up: {formatFollowUpDisplay(v, { includeDate: true })}
                              </p>
                            )}
                            {v.follow_up_instructions && (
                              <p className="text-xs text-gray-600">{v.follow_up_instructions}</p>
                            )}
                          </div>
                        )}

                        {/* Uploaded Reports */}
                        {v.reports && v.reports.length > 0 && (
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-blue-600" /> Attached Reports ({v.reports.length})
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {v.reports.map((rep, ri) => {
                                const url = resolveProtectedFileUrl(rep.path, historyData.file_tokens?.[rep.path]);
                                const isPdf = rep.type === 'pdf' || String(rep.name || '').toLowerCase().endsWith('.pdf');
                                const reportLabel = rep.name || `Report ${ri + 1}`;
                                return (
                                  <div
                                    key={ri}
                                    className="inline-flex items-center rounded-xl bg-blue-50 border border-blue-200 overflow-hidden"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isPdf) window.open(url, '_blank', 'noopener,noreferrer');
                                        else setPreviewReport({ url, name: reportLabel, isPdf });
                                      }}
                                      className="px-2.5 py-1.5 hover:bg-blue-100 text-xs font-bold text-blue-800 flex items-center gap-2 transition-colors"
                                    >
                                      {isPdf ? (
                                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                      ) : (
                                        <img
                                          src={url}
                                          alt=""
                                          loading="lazy"
                                          className="w-8 h-8 shrink-0 rounded-md border border-blue-200 object-cover"
                                        />
                                      )}
                                      <span className="truncate max-w-[180px]">{reportLabel}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handlePrintReport(url, reportLabel, isPdf)}
                                      title={`Print ${reportLabel}`}
                                      aria-label={`Print ${reportLabel}`}
                                      className="px-2.5 py-2 border-l border-blue-200 hover:bg-blue-100 text-blue-700 flex items-center justify-center transition-colors"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => downloadProtectedFile(url, reportLabel)}
                                      title={`Download ${reportLabel}`}
                                      aria-label={`Download ${reportLabel}`}
                                      className="px-2.5 py-2 border-l border-blue-200 hover:bg-blue-100 text-blue-700 flex items-center justify-center transition-colors"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </main>

      {/* Set / Change Password Modal */}
      {showSetPasswordModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowSetPasswordModal(false)}>
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-black text-gray-900">
                {activeProfile?.hasPassword ? 'Change Portal Password' : 'Set Portal Password'}
              </h3>
              <button type="button" onClick={() => setShowSetPasswordModal(false)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePortalPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">New Password (min 6 chars)</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-indigo-400"
                  placeholder="Enter new password"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Confirm Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-indigo-400"
                  placeholder="Re-enter password"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowSetPasswordModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100">
                  Cancel
                </button>
                <button type="submit" disabled={savingPassword} className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50">
                  {savingPassword ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Image Preview */}
      {previewReport && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setPreviewReport(null)}>
          <div className="max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 border-b flex items-center justify-between gap-3">
              <p className="text-xs font-bold text-gray-800 truncate">{previewReport.name}</p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadProtectedFile(previewReport.url, previewReport.name)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReport(previewReport.url, previewReport.name, previewReport.isPdf)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button type="button" onClick={() => setPreviewReport(null)} className="p-1 text-gray-400 hover:text-gray-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-gray-900 flex justify-center max-h-[80vh] overflow-auto">
              <img src={previewReport.url} alt={previewReport.name} className="max-w-full max-h-[75vh] object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


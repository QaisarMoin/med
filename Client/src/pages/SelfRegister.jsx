import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { clinicProfileAPI, patientAPI } from '../services/api';
import toast from 'react-hot-toast';
import { Building2, UserCircle2, Loader2, CheckCircle2, User, Calendar, Phone, Mail, MapPin, ChevronRight, Stethoscope, Globe, AlertCircle, RotateCcw } from 'lucide-react';
import { Helmet } from 'react-helmet';
import { formatDateIST, getTodayIST, toISTDateString } from '../utils/date.util';
import { computeDobFromAge } from '../utils/patientTitle.util';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../utils/formDraft.util';
import { useFormDraftSync } from '../hooks/useFormDraft';
import BotProtectionField from '../components/common/BotProtectionField';

const SERVER_BASE = import.meta.env.VITE_API_BASE_URL 
  ? import.meta.env.VITE_API_BASE_URL.replace('/api', '')
  : window.location.origin;

const SelfRegister = () => {
  const { clinicId } = useParams();
  const publicToken = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pt') : null;
  // eslint-disable-next-line no-unused-vars
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [clinic, setClinic] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const registrationIdempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `self-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const [success, setSuccess] = useState(false);
  const [patientData, setPatientData] = useState(null);
  const [formError, setFormError] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [botToken, setBotToken] = useState('');

  const selfRegDraftKey = buildDraftKey('self_register', { clinicId: clinicId || 'default' });
  const EMPTY_SELF_REG = {
    name: '',
    date_of_birth: '',
    age: '',
    dob_mode: 'dob',
    age_input: '',
    age_unit: 'years',
    gender: 'male',
    phone: '',
    email: '',
    address: '',
    doctor_id: '',
    appointment_date: getTodayIST(),
    consent_given: false
  };
  const [formData, setFormData] = useState(() => {
    const saved = readFormDraft(selfRegDraftKey);
    return saved ? { ...EMPTY_SELF_REG, ...saved } : EMPTY_SELF_REG;
  });

  const { clearDraft: clearSelfRegDraft } = useFormDraftSync({
    draftKey: selfRegDraftKey,
    value: formData,
    enabled: Boolean(clinicId) && !success,
    shouldPersist: (v) => Boolean(v?.name || v?.date_of_birth || v?.phone || v?.email || v?.address || v?.consent_given),
  });

  useEffect(() => {
    const fetchClinicData = async () => {
      try {
        const res = await clinicProfileAPI.getPublicClinic(clinicId, publicToken);
        if (res?.data) {
          setClinic(res.data);
          setDoctors(res.data.doctors || []);
          
          if (res.data.doctors?.length === 1) {
            setFormData(prev => ({ ...prev, doctor_id: prev.doctor_id || res.data.doctors[0].id }));
          }
        }
      // eslint-disable-next-line no-unused-vars
      } catch (err) {
        toast.error('Clinic not found or invalid link.', { duration: 4000 });
      } finally {
        setLoading(false);
      }
    };
    if (clinicId) fetchClinicData();
  }, [clinicId]);

  const handleChange = (e) => {
    let { name, value, type, checked } = e.target;
    if (name === 'phone') {
      value = value.replace(/\D/g, '').slice(0, 10);
    }
    setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const isAgeMode = formData.dob_mode === 'age';
    let submitDob = formData.date_of_birth;
    let submitAge = formData.age;

    if (isAgeMode) {
      if (!formData.age_input) {
        toast.error('Please enter patient age.');
        return;
      }
      const computed = computeDobFromAge(formData.age_input, formData.age_unit || 'years');
      submitDob = computed.dateOfBirth || submitDob;
      submitAge = computed.ageYears !== '' ? computed.ageYears : submitAge;
    } else if (submitDob && (submitAge === '' || submitAge === null || submitAge === undefined)) {
      const today = new Date();
      const birthDate = new Date(submitDob);
      let years = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) years -= 1;
      submitAge = String(Math.max(0, years));
    }

    if (!formData.name || !submitDob || submitAge === '' || submitAge === null || submitAge === undefined || !formData.phone || !formData.doctor_id || !formData.appointment_date) {
      toast.error('Please fill all required fields (including DOB or Age).');
      return;
    }

    if (formData.phone.length !== 10) {
      toast.error('Phone number must be exactly 10 digits.');
      return;
    }

    if (!formData.consent_given) {
      toast.error('Please provide consent to proceed.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFormError('');
    try {
      const res = await patientAPI.createPublicPatient({
        ...formData,
        date_of_birth: submitDob,
        age: Number(submitAge),
        age_mode: isAgeMode,
        age_unit: formData.age_unit || 'years',
        clinic_id: clinicId,
        registration_idempotency_key: registrationIdempotencyKeyRef.current,
        _hp: honeypot,
        ...(botToken ? { cf_turnstile_token: botToken } : {})
      }, publicToken);
      registrationIdempotencyKeyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `self-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setPatientData(res.data?.data || res.data);
      clearSelfRegDraft(true);
      setSuccess(true);
      toast.success('Registration successful!');
    } catch (err) {
      const msg = err?.response?.data?.message || 'Registration failed. Please try again.';
      setFormError(msg);
      toast.error(msg, { duration: 6000 });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900/50 flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-blue-600 dark:text-blue-400" />
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900/50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-6 shadow-sm">
          <Building2 className="w-10 h-10" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">Clinic Not Found</h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg max-w-md">The URL appears to be invalid or the clinic does not exist. Please scan the QR code again.</p>
      </div>
    );
  }

  if (success) {
    const todayIst = getTodayIST();
    const isScheduledFuture = patientData?.status === 'scheduled' || (patientData?.appointment_date && toISTDateString(patientData.appointment_date) > todayIst);

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-900 flex flex-col items-center justify-center p-6">

        <div className="bg-white dark:bg-gray-800 bg-opacity-10 backdrop-blur-md max-w-md w-full rounded-3xl p-8 shadow-2xl border border-white border-opacity-20 text-center relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-blue-400 to-indigo-400"></div>
          
          <div className="w-24 h-24 bg-green-50 bg-green-50 dark:bg-green-900/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-12 h-12 text-green-500" />
          </div>
          
          <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white mb-2">
            {isScheduledFuture ? 'Appointment Booked!' : "You're Registered!"}
          </h2>
          <p className="text-gray-600 dark:text-gray-300 text-lg mb-8">
            {isScheduledFuture 
              ? `Your appointment is confirmed for ${formatDateIST(patientData.appointment_date, 'D MMM YYYY')}.` 
              : 'Please wait for your name to be called.'}
          </p>

          <div className="bg-blue-50 bg-blue-50 dark:bg-blue-900/20 rounded-2xl p-6 mb-8 text-left space-y-4">
            <div className="flex items-center gap-3">
              <UserCircle2 className="w-6 h-6 text-blue-600 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Patient Name</p>
                <p className="font-semibold text-gray-900 dark:text-white text-lg">{patientData?.name}</p>
              </div>
            </div>
            
            <div className="h-px bg-blue-100 w-full my-4"></div>
            
            <div className="flex items-center gap-3">
              <Building2 className="w-6 h-6 text-indigo-600 text-indigo-600 dark:text-indigo-400" />
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Clinic</p>
                <p className="font-semibold text-gray-900 dark:text-white">{clinic.name}</p>
              </div>
            </div>

            {patientData?.appointment_date && (
              <>
                <div className="h-px bg-blue-100 w-full my-4"></div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-6 h-6 text-indigo-600 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Appointment Date</p>
                    <p className="font-semibold text-gray-900 dark:text-white">
                      {formatDateIST(patientData.appointment_date, 'D MMM YYYY')}
                      {isScheduledFuture ? ' (Scheduled)' : " (Today's Queue)"}
                    </p>
                  </div>
                </div>
              </>
            )}

            {patientData?.date_of_birth && (
              <>
                <div className="h-px bg-blue-100 w-full my-4"></div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-6 h-6 text-indigo-600 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Date of Birth / Age</p>
                    <p className="font-semibold text-gray-900 dark:text-white">
                      {formatDateIST(patientData.date_of_birth, 'D MMM YYYY')}
                      {patientData.age !== undefined && patientData.age !== null ? ` (${patientData.age} yr)` : ''}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>

          <button 
            onClick={() => {
              setFormData({ 
                name: '', 
                date_of_birth: '', 
                age: '', 
                dob_mode: 'dob',
                age_input: '',
                age_unit: 'years',
                gender: 'male', 
                phone: '', 
                email: '', 
                address: '', 
                doctor_id: formData.doctor_id, 
                appointment_date: getTodayIST(),
                consent_given: false 
              });
              setPatientData(null);
              setSuccess(false);
            }}
            className="w-full px-6 py-3.5 bg-blue-500 hover:bg-blue-400 text-white font-bold rounded-xl transition-all active:scale-95 shadow-lg text-lg"
          >
            Register Another Patient
          </button>

          {clinic?.website && (
            <div className="mt-5 pt-4 border-t border-white/10 text-center">
              <a
                href={clinic.website.startsWith('http') ? clinic.website : `https://${clinic.website}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-blue-300 hover:text-white text-sm font-semibold transition-colors"
              >
                <Globe className="w-4 h-4" />
                Visit Website
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-900 flex flex-col font-sans">
      <Helmet>
              <title>Clinic SelfRegistration - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 bg-opacity-10 backdrop-blur-md border-b border-white border-opacity-10 shrink-0 sticky top-0 z-30 shadow-sm">
        <div className="max-w-2xl mx-auto px-6 py-4 flex items-center gap-4">
          {clinic.logo ? (
            <img src={`${SERVER_BASE}${clinic.logo}`} alt="Clinic Logo" className="w-14 h-14 object-contain rounded-lg border border-white border-opacity-20 bg-white dark:bg-gray-800" />
          ) : (
            <div className="w-12 h-12 bg-blue-500 bg-opacity-20 border border-blue-400 border-opacity-30 rounded-lg flex items-center justify-center text-blue-100 shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold text-white leading-tight">{clinic.name}</h1>
            <p className="text-blue-200 font-medium text-sm flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4 text-blue-300" /> Self Registration
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-6 relative z-10">
        <div className="max-w-xl mx-auto space-y-4 relative">
          
          {/* Clinic Website Button - Top, right below header & above form */}
          {clinic?.website && (
            <div className="flex justify-end">
              <a
                href={clinic.website.startsWith('http') ? clinic.website : `https://${clinic.website}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm transition-all backdrop-blur-md border border-white/20 shadow-md hover:scale-105 active:scale-95"
              >
                <Globe className="w-4 h-4 text-blue-300" />
                Visit Website
              </a>
            </div>
          )}

          <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 sm:p-8 shadow-2xl border border-gray-100 dark:border-gray-700">
            <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white mb-2">Welcome!</h2>
            <p className="text-gray-500 dark:text-gray-400 mb-8 max-w-sm">Please fill out this form to register yourself or schedule an appointment.</p>
            
            <form onSubmit={handleSubmit} className="space-y-8">
              
              {/* Select Doctor & Appointment Date */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold tracking-wider text-gray-500 dark:text-gray-400 uppercase flex items-center gap-2">
                  <Stethoscope className="w-4 h-4" /> 
                  1. Choose Doctor & Appointment Date
                </h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">Doctor *</label>
                    <div className="relative">
                      <UserCircle2 className="w-5 h-5 absolute left-3 top-3.5 text-gray-400 pointer-events-none" />
                      <select
                        name="doctor_id"
                        value={formData.doctor_id}
                        onChange={handleChange}
                        className="w-full pl-10 pr-10 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all cursor-pointer font-medium text-gray-900 dark:text-white"
                        required
                      >
                        <option value="" disabled>Select Doctor</option>
                        {doctors.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.name} {doc.designation ? `(${doc.designation})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">Appointment Date *</label>
                    <div className="relative">
                      <Calendar className="w-5 h-5 absolute left-3 top-3.5 text-gray-400 pointer-events-none" />
                      <input
                        type="date"
                        name="appointment_date"
                        value={formData.appointment_date}
                        min={getTodayIST()}
                        onChange={handleChange}
                        className="w-full pl-10 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all font-medium text-gray-900 dark:text-white"
                        required
                      />
                    </div>
                    {formData.appointment_date && formData.appointment_date > getTodayIST() ? (
                      <p className="mt-1 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                        📅 Scheduled appointment for upcoming date
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                        ✓ Today's appointment (Live Queue)
                      </p>
                    )}
                  </div>
                </div>

                {doctors.length === 0 && (
                   <div className="p-4 bg-orange-50 text-orange-600 rounded-xl border border-orange-100 flex items-center gap-3 mt-2">
                      <Loader2 className="w-5 h-5 animate-spin"/>
                      No doctors currently available.
                   </div>
                )}
              </div>


              <div className="space-y-5 pt-6 border-t border-gray-100 dark:border-gray-700">
                <h3 className="text-sm font-bold tracking-wider text-gray-500 dark:text-gray-400 uppercase flex items-center gap-2">
                  <User className="w-4 h-4" /> 
                  2. Patient Details
                </h3>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">Full Name *</label>
                  <div className="relative flex items-center">
                    <User className="w-5 h-5 absolute left-3 text-gray-400" />
                    <input
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="e.g. John Doe"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all font-medium text-gray-900 dark:text-white"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200">
                        {formData.dob_mode === 'age' ? 'Age *' : 'Date of Birth *'}
                      </label>
                      <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5 border border-gray-200 dark:border-gray-700">
                        <button
                          type="button"
                          onClick={() => {
                            if (formData.dob_mode !== 'dob') {
                              setFormData(prev => ({ ...prev, dob_mode: 'dob', age_input: '', date_of_birth: '', age: '' }));
                            }
                          }}
                          className={`px-2.5 py-0.5 text-[11px] font-bold rounded-md transition-colors ${
                            formData.dob_mode !== 'age'
                              ? 'bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-xs'
                              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                          }`}
                        >
                          DOB
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (formData.dob_mode !== 'age') {
                              setFormData(prev => ({ ...prev, dob_mode: 'age', date_of_birth: '', age: '', age_input: '' }));
                            }
                          }}
                          className={`px-2.5 py-0.5 text-[11px] font-bold rounded-md transition-colors ${
                            formData.dob_mode === 'age'
                              ? 'bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-xs'
                              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                          }`}
                        >
                          Age
                        </button>
                      </div>
                    </div>
                    {formData.dob_mode !== 'age' ? (
                      <>
                        <div className="relative flex items-center">
                          <Calendar className="w-5 h-5 absolute left-3 text-gray-400 pointer-events-none" />
                          <input
                            type="date"
                            name="date_of_birth"
                            value={formData.date_of_birth}
                            max={getTodayIST()}
                            onChange={(e) => {
                              const dob = e.target.value; // YYYY-MM-DD
                              let calcAge = '';
                              if (dob) {
                                const today = new Date();
                                const birthDate = new Date(dob);
                                let years = today.getFullYear() - birthDate.getFullYear();
                                const monthDiff = today.getMonth() - birthDate.getMonth();
                                if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) years -= 1;
                                calcAge = String(Math.max(0, years));
                              }
                              setFormData(prev => ({
                                ...prev,
                                dob_mode: 'dob',
                                age_input: '',
                                date_of_birth: dob,
                                age: calcAge
                              }));
                            }}
                            className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all font-medium text-gray-900 dark:text-white"
                            required
                          />
                        </div>
                        {formData.date_of_birth && (() => {
                          const dob = new Date(formData.date_of_birth);
                          const now = new Date();
                          const totalMonths = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth()) - (now.getDate() < dob.getDate() ? 1 : 0);
                          const years = Math.floor(totalMonths / 12);
                          const months = totalMonths % 12;
                          return (
                            <p className="mt-1 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                              Age: {years > 0 ? `${years} yr ` : ''}{months > 0 ? `${months} mo` : years === 0 ? '< 1 month' : ''}
                            </p>
                          );
                        })()}
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            name="age_input"
                            aria-label="Age"
                            min="1"
                            max={(formData.age_unit || 'years') === 'years' ? 150 : (formData.age_unit || 'years') === 'months' ? 120 : 365}
                            value={formData.age_input ?? ''}
                            onChange={(e) => {
                              const unit = formData.age_unit || 'years';
                              const raw = e.target.value.replace(/[^\d]/g, '');
                              const maxLimit = unit === 'years' ? 150 : unit === 'months' ? 120 : 365;
                              const num = raw ? Math.min(maxLimit, parseInt(raw, 10)) : '';
                              const { dateOfBirth, ageYears } = computeDobFromAge(num, unit);
                              setFormData(prev => ({
                                ...prev,
                                dob_mode: 'age',
                                age_input: num === '' ? '' : String(num),
                                age_unit: unit,
                                date_of_birth: dateOfBirth || '',
                                age: ageYears
                              }));
                            }}
                            placeholder="Enter age"
                            className="w-24 flex-1 min-w-0 px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all font-medium text-gray-900 dark:text-white"
                            required
                          />
                          <select
                            aria-label="Age unit"
                            value={formData.age_unit || 'years'}
                            onChange={(e) => {
                              const nextUnit = e.target.value;
                              const { dateOfBirth, ageYears } = computeDobFromAge(formData.age_input ?? '', nextUnit);
                              setFormData(prev => ({
                                ...prev,
                                dob_mode: 'age',
                                age_unit: nextUnit,
                                date_of_birth: dateOfBirth || '',
                                age: ageYears
                              }));
                            }}
                            className="w-[105px] shrink-0 px-3 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all cursor-pointer font-medium text-gray-900 dark:text-white"
                          >
                            <option value="years">Years</option>
                            <option value="months">Months</option>
                            <option value="days">Days</option>
                          </select>
                        </div>
                        {formData.date_of_birth && (
                          <p className="mt-1 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                            Approx. DOB: {formatDateIST(formData.date_of_birth, 'D MMM YYYY')}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">Gender *</label>
                    <select
                      name="gender"
                      value={formData.gender}
                      onChange={handleChange}
                      className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all cursor-pointer font-medium text-gray-900 dark:text-white appearance-none"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">Phone Number *</label>
                  <div className="relative flex items-center">
                    <Phone className="w-5 h-5 absolute left-3 text-gray-400" />
                    <input
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      type="tel"
                      required
                      maxLength={10}
                      pattern="\d{10}"
                      inputMode="numeric"
                      placeholder="10-digit mobile number"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all font-medium text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5 flex justify-between">
                    <span>Email Address</span>
                    <span className="text-gray-400 font-normal">Optional</span>
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="w-5 h-5 absolute left-3 text-gray-400" />
                    <input
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="For digital prescriptions"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5 flex justify-between">
                    <span>Address/City</span>
                    <span className="text-gray-400 font-normal">Optional</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-5 h-5 absolute left-3 top-3.5 text-gray-400" />
                    <textarea
                      name="address"
                      value={formData.address}
                      onChange={handleChange}
                      placeholder="Enter city or area"
                      rows={2}
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 focus:border-blue-500 rounded-xl outline-none focus:ring-4 focus:ring-blue-50 transition-all text-gray-900 dark:text-white resize-none leading-relaxed"
                    />
                  </div>
                </div>

              </div>

              {/* Consent Section */}
              <div className="pt-4 border-t border-gray-100 dark:border-gray-700">
                <label className="flex items-start gap-3 cursor-pointer group">
                  <input
                    type="checkbox"
                    name="consent_given"
                    checked={formData.consent_given}
                    onChange={handleChange}
                    className="mt-1 w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer"
                    required
                  />
                  <span className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed group-hover:text-gray-900 dark:group-hover:text-white transition-colors">
                    I hereby provide my <strong>informed consent</strong> for the digital processing of my health records and use of AI-assisted consultation services as per the clinic's privacy policy.
                  </span>
                </label>
              </div>

              <BotProtectionField
                honeypotValue={honeypot}
                onHoneypotChange={setHoneypot}
                onTokenChange={setBotToken}
              />

              {formError && (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 flex items-start gap-3 animate-fadeIn">
                  <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold">Registration Notice</p>
                    <p className="text-xs mt-0.5 font-medium">{formError}</p>
                  </div>
                </div>
              )}

              <div className="pt-2 pb-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearForm('Are you sure you want to clear this registration form? All entered details will be lost.')) {
                      return;
                    }
                    clearSelfRegDraft(true);
                    const singleDocId = doctors.length === 1 ? doctors[0].id : '';
                    setFormData({ ...EMPTY_SELF_REG, doctor_id: singleDocId });
                    setFormError('');
                    toast.success('Form cleared');
                  }}
                  disabled={submitting}
                  className="sm:w-auto flex items-center justify-center gap-2 px-5 py-4 bg-white dark:bg-gray-800 hover:bg-rose-50 text-gray-700 dark:text-gray-200 hover:text-rose-600 border border-gray-200 dark:border-gray-700 font-bold rounded-2xl transition-all"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Clear Form</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting || !formData.doctor_id || doctors.length === 0}
                  className="flex-1 flex items-center justify-center gap-2 px-6 py-4 bg-blue-500 hover:bg-blue-600 active:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold rounded-2xl shadow-lg transform hover:-translate-y-0.5 transition-all outline-none"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Submitting...
                    </>
                  ) : (
                    <>
                      Register for Consultation <ChevronRight className="w-5 h-5" />
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>

          <div className="text-center pb-8 pt-4">
            <p className="text-sm font-medium text-blue-200/60">Powered by <span className="text-blue-300 font-semibold">MedBrainix</span></p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SelfRegister;

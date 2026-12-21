import axios from 'axios';
import axiosRetry from 'axios-retry';
import toast from 'react-hot-toast';
import { v4 as uuidv4 } from 'uuid';
import { setupAuthInterceptor } from '../utils/auth.util';
import { registerFileTokensFromObject } from '../utils/fileUrl.util';

// Production mein absolute backend URL use karo
// Development / Mobile LAN mein hostname se resolve karo (e.g. http://192.168.1.28:5050/api)
const getBaseUrl = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return 'http://localhost:5050/api';
  }
  return `http://${hostname}:5050/api`;
};

const BASE_URL = getBaseUrl();


const isNgrokBase = /ngrok/i.test(String(BASE_URL || ''));

// Create axios instance with base configuration
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000, // Increased to 30s to prevent timeouts on slow cPanel tasks
  headers: {
    'Content-Type': 'application/json',
    ...(isNgrokBase ? { 'ngrok-skip-browser-warning': 'true' } : {}),
  },
});


// Configure automatic retries for failed requests
axiosRetry(api, {
  retries: 2,
  retryDelay: axiosRetry.exponentialDelay,
  retryCondition: (error) => {
    // 1. Opt-out check for background interval polling endpoints
    if (error.config?.headers?.['X-No-Retry'] === 'true' || error.config?.headers?.['x-no-retry'] === 'true') {
      console.warn(`[RETRY-PREVENT] Skipping retry for polling endpoint: ${error.config.url}`);
      return false;
    }

    // 2. Never retry paid, billing, or non-idempotent POST endpoints (prevents duplicates & runaway costs)
    if (error.config && error.config.method?.toLowerCase() === 'post') {
      const url = error.config.url || '';
      const noRetryPostEndpoints = [
        'patient/create',
        'auth/register',
        'patient/public/create',
        'staff/register',
        'billing/bills',
        'ai/extract-medical-data',
        'whatsapp/',
        'payment/',
        'subscription/',
        'demo/book',
        'patient-portal/'
      ];
      if (noRetryPostEndpoints.some(endpoint => url.includes(endpoint))) {
        console.warn(`[RETRY-PREVENT] Skipping retry for non-idempotent/paid endpoint: ${url}`);
        return false;
      }
    }

    // 3. Retry on network errors or 5xx server errors for idempotent reads
    return axiosRetry.isNetworkOrIdempotentRequestError(error) ||
      (error.response && error.response.status >= 500);
  },
  onRetry: (retryCount, error, requestConfig) => {
    // Toast notification for API retry attempts
    const maxRetries = 3;
    toast.loading(`[API-RETRY] Connection issue... Retrying attempt ${retryCount}/${maxRetries}`, {
      id: 'api-retry-toast',
      duration: 4000
    });
    console.warn(`API Auto-Retry attempt ${retryCount} for ${requestConfig.url}`);
  }
});

// Setup authentication interceptor
setupAuthInterceptor(api);

// Request interceptor to add auth token (future use)
api.interceptors.request.use(
  (config) => {
    // Added by Qaisar Moin: No Request Tracking (error aaya → pata nahi kaunsi request) - FIX
    // Make ID readable: req-[endpoint]-[short-uuid]
    const endpoint = config.url ? config.url.split('/').pop().split('?')[0] : 'unknown';
    const shortId = uuidv4().split('-')[0];
    config.headers['X-Request-ID'] = `req-${endpoint}-${shortId}`;

    // const token = localStorage.getItem('token');
    // if (token) {
    //   config.headers.Authorization = `Bearer ${token}`;
    // }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    // Clear any active retry toast on success
    toast.dismiss('api-retry-toast');
    if (response?.data && typeof response.data === 'object') {
      registerFileTokensFromObject(response.data);
    }
    return response.data;
  },
  (error) => {
    toast.dismiss('api-retry-toast'); // Clear loading toast before showing error

    // Extract request ID for tracking
    const reqId = error.config?.headers?.['X-Request-ID'] || 'UNKNOWN_REQ_ID';

    const message = error.response?.data?.message || error.message || 'An error occurred';
    console.error(`API Error [ReqID: ${reqId}]:`, message);

    return Promise.reject(error);
  }
);

// API endpoints
export const consultationAPI = {
  // Save consultation
  saveConsultation: async (consultationData) => {
    return await api.post('/consultation/save', consultationData);
  },

  // Get consultations by patient ID
  getConsultationsByPatientId: async (patientId, options = {}) => {
    const params = new URLSearchParams();
    if (options.page) params.append('page', options.page);
    if (options.limit) params.append('limit', options.limit);
    if (options.startDate) params.append('startDate', options.startDate);
    if (options.endDate) params.append('endDate', options.endDate);

    return await api.get(`/consultation/${patientId}?${params}`);
  },

  // Get latest consultation for patient
  getLatestConsultation: async (patientId) => {
    return await api.get(`/consultation/${patientId}/latest`);
  },

  // Get specific consultation by ID
  getConsultationById: async (consultationId) => {
    return await api.get(`/consultation/detail/${consultationId}`);
  },

  // Upload prescription PDF and trigger WhatsApp
  uploadPrescription: async (formData) => {
    return await api.post('/consultation/upload-prescription', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  }
};

// Patient API endpoints
export const patientAPI = {
  // Create new patient (Public)
  createPublicPatient: async (patientData, publicToken = null) => {
    const payload = { ...patientData };
    if ('consent_given' in payload) payload.consent_given = Boolean(payload.consent_given);
    const config = publicToken ? { headers: { 'X-Clinic-Token': publicToken } } : undefined;
    return await api.post('/patient/public/create', payload, config);
  },

  // Create new patient
  createPatient: async (patientData) => {
    const payload = { ...patientData };
    if ('consent_given' in payload) payload.consent_given = Boolean(payload.consent_given);
    return await api.post('/patient/create', payload);
  },

  // Match patients by phone, name, DOB, or age (Phase 4)
  matchPatient: async (params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.phone) searchParams.append('phone', params.phone);
    if (params.name) searchParams.append('name', params.name);
    if (params.date_of_birth) searchParams.append('date_of_birth', params.date_of_birth);
    if (params.age !== undefined && params.age !== null && params.age !== '') searchParams.append('age', params.age);
    if (params.age_mode) searchParams.append('age_mode', 'true');
    if (params.age_unit) searchParams.append('age_unit', params.age_unit);
    return await api.get(`/patient/match?${searchParams}`);
  },

  getAllPatients: async (options = {}) => {
    const params = new URLSearchParams();
    if (options.page) params.append('page', options.page);
    if (options.limit) params.append('limit', options.limit);
    if (options.search) params.append('search', options.search);
    if (options.deduplicate) params.append('deduplicate', 'true');
    if (options.status) params.append('status', options.status);
    if (options.todayOnly) params.append('todayOnly', 'true');
    if (options.source) params.append('source', options.source);
    if (options.registered_by && options.registered_by !== 'all') params.append('registered_by', options.registered_by);

    return await api.get(`/patient/all?${params}`);
  },

  // Get ALL clinic patients (Admin only — no doctor filter)
  getAllPatientsAdmin: async (options = {}) => {
    const params = new URLSearchParams();
    if (options.page) params.append('page', options.page);
    if (options.limit) params.append('limit', options.limit);
    if (options.search) params.append('search', options.search);
    if (options.deduplicate) params.append('deduplicate', 'true');
    if (options.status) params.append('status', options.status);
    if (options.todayOnly) params.append('todayOnly', 'true');
    if (options.source) params.append('source', options.source);
    if (options.registered_by && options.registered_by !== 'all') params.append('registered_by', options.registered_by);

    return await api.get(`/patient/all/admin?${params}`);
  },

  // Get patient by ID
  getPatientById: async (patientId) => {
    return await api.get(`/patient/get/${patientId}`);
  },

  // Update patient
  updatePatient: async (patientId, patientData) => {
    const payload = { ...patientData };
    if ('consent_given' in payload) payload.consent_given = Boolean(payload.consent_given);
    return await api.put(`/patient/update/${patientId}`, payload);
  },

  updateVitals: async (patientId, vitalsData) => {
    return await api.put(`/patient/vitals/${patientId}`, vitalsData);
  },

  // Get critical vitals thresholds from backend
  getVitalsThresholds: async () => {
    return await api.get('/patient/vitals/thresholds');
  },

  // Get patients with backend-flagged critical vitals
  getCriticalPatients: async (options = {}) => {
    const params = new URLSearchParams();
    if (options.page) params.append('page', options.page);
    if (options.limit) params.append('limit', options.limit);
    if (options.todayOnly !== undefined) params.append('todayOnly', String(options.todayOnly));
    if (options.deduplicate !== undefined) params.append('deduplicate', String(options.deduplicate));
    if (options.search) params.append('search', options.search);
    if (options.from) params.append('from', options.from);
    if (options.to) params.append('to', options.to);
    return await api.get(`/patient/critical?${params}`);
  },

  // Get backend-evaluated vitals status for a single patient
  getVitalsStatus: async (patientId) => {
    return await api.get(`/patient/${patientId}/vitals-status`);
  },

  // Update patient triage / queue priority ('normal', 'urgent', 'critical')
  updateVitalStatus: async (patientId, vitalStatus) => {
    return await api.patch(`/patient/${patientId}/vital-status`, { vital_status: vitalStatus });
  },

  // Get all visits sharing a patient's patient_code (for granular deletion/review)
  getPatientVisits: async (patientId) => {
    return await api.get(`/patient/${patientId}/visits`);
  },

  // Delete patient (supports mode: 'visit' | 'date' | 'all', visitDate, visitIds)
  deletePatient: async (patientId, options = {}) => {
    return await api.delete(`/patient/delete/${patientId}`, { data: options });
  },

  // Update patient status (lifecycle: in → in progress → completed / hold)
  updateStatus: async (patientId, status) => {
    return await api.patch(`/patient/status/${patientId}`, { status });
  },

  // Assign / Transfer patient to another doctor
  assignDoctor: async (patientId, data) => {
    return await api.post(`/patient/${patientId}/assign-doctor`, data);
  },

  // Get patient transfer / reassignment history
  getTransferHistory: async (patientId) => {
    return await api.get(`/patient/${patientId}/transfers`);
  },

  // Upload patient reports (PDFs up to 10MB, Images up to 5MB)
  uploadReports: async (formData) => {
    return await api.post('/patient/reports/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // Delete patient report
  deleteReport: async (patientId, reportPath) => {
    return await api.delete(`/patient/${patientId}/reports`, {
      data: { reportPath }
    });
  },

  // Admin-only restore of soft-deleted patient record(s)
  restorePatient: async (patientCodeOrId, options = {}) => {
    return await api.patch(`/patient/${encodeURIComponent(patientCodeOrId)}/restore`, options);
  },

  // Get & update patient portal login credentials (Receptionist / Doctor / Admin)
  getPortalCredentials: async (patientId) => {
    return await api.get(`/patient/${patientId}/portal-credentials`);
  },
  updatePortalCredentials: async (patientId, payload) => {
    return await api.put(`/patient/${patientId}/portal-credentials`, payload);
  },
  getPortalPreviewToken: async (patientId) => {
    return await api.post(`/patient/${patientId}/portal-preview-token`);
  },

  // Batch-migrate stale 'in' patients (from previous days) to 'hold'
  // migrateStalePatientsToHold: async () => {
  //   return await api.get('/patient/migrate-stale');
  // },

  // --Qaisar: Fetch dummy patients (no DB required) — swap to getAllPatients when DB is ready
  getDummyPatients: async (search = '') => {
    const params = search ? `?search=${encodeURIComponent(search)}` : '';
    return await api.get(`/patient/dummy${params}`);
  }
};

// Patient waiting queue — public endpoints, no auth token needed
export const queueAPI = {
  // Verify a patient by phone number (public)
  verify: async (phone) =>
    await api.post('/queue/verify', { phone }),

  // Get today's full queue for a clinic (public) - Polled frequently
  getQueue: async (clinicId) =>
    await api.get(`/queue/${clinicId}`, { headers: { 'X-No-Retry': 'true' } }),

  // Get aggregated today's queue for TV Screen (public) - Polled frequently
  getClinicScreenQueue: async (clinicId) =>
    await api.get(`/queue/clinic-screen/${clinicId}`, { headers: { 'X-No-Retry': 'true' } }),

  // Update a patient's queue status (protected — receptionist/doctor)
  updateStatus: async (patientId, status) =>
    await api.patch(`/queue/${patientId}/status`, { status }),
};

// Added by Qaisar: Auth API endpoints
export const authAPI = {
  // Register new user
  register: async (userData) => {
    return await api.post('/auth/register', userData);
  },

  // Login user
  login: async (credentials) => {
    return await api.post('/auth/login', credentials);
  },

  // Exchange one-time Google OAuth code for JWT + user
  exchangeGoogleCode: async (code) => {
    return await api.post('/auth/google/exchange', { code });
  },

  // Logout & revoke active JWT
  logout: async () => {
    return await api.post('/auth/logout');
  },

  // Get current user profile
  getProfile: async () => {
    return await api.get('/auth/profile');
  }
};

// Staff Management API (CRUD for doctors and receptionists)
export const staffAPI = {
  // --- RECEPTIONISTS ---
  getReceptionists: async (search) => {
    return await api.get(`/staff/receptionists${search ? `?search=${search}` : ''}`);
  },

  register: async (userData) => {
    return await api.post('/staff/register', userData);
  },

  updateReceptionist: async (id, data) => {
    return await api.put(`/staff/${id}`, data);
  },

  toggleStatus: async (id, status) => {
    return await api.patch(`/staff/${id}/status`, { status });
  },

  deleteReceptionist: async (id) => {
    return await api.delete(`/staff/${id}`);
  },

  // --- DOCTORS ---
  getDoctors: async (search) => {
    return await api.get(`/staff/doctors${search ? `?search=${search}` : ''}`);
  },

  registerDoctor: async (userData) => {
    return await api.post('/staff/register/doctor', userData);
  },

  updateDoctor: async (id, data) => {
    return await api.put(`/staff/doctor/${id}`, data);
  },

  toggleDoctorStatus: async (id, status) => {
    return await api.patch(`/staff/doctor/${id}/status`, { status });
  },

  reactivateDoctor: async (id) => {
    return await api.patch(`/staff/doctor/${id}/reactivate`);
  },

  deleteDoctor: async (id) => {
    return await api.delete(`/staff/doctor/${id}`);
  }
};

// Dashboard stats (real counts for patients, staff, consultations, chart)
export const statsAPI = {
  getDashboardStats: async (options = {}) => {
    const params = new URLSearchParams();
    if (options.staff_id && options.staff_id !== 'all') params.append('staff_id', options.staff_id);
    const queryStr = params.toString();
    return await api.get(`/stat/dashboard${queryStr ? `?${queryStr}` : ''}`, { headers: { 'X-No-Retry': 'true' } });
  }
};

// Doctor Profile API — name, designation, degrees, signature
export const doctorProfileAPI = {
  getProfile: async () => {
    return await api.get('/doctor-profile');
  },
  updateProfile: async (formData) => {
    return await api.put('/doctor-profile', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  }
};

// Health check API
export const healthAPI = {
  checkHealth: async () => {
    return await api.get('/health');
  },

  checkDatabase: async () => {
    return await api.get('/health/db');
  }
};

// Clinic Settings API (Medicines & Tests)
export const clinicSettingsAPI = {
  // Medicines
  getMedicines: async () => {
    return await api.get('/settings/medicines');
  },
  getMedicineMemory: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.doctorId) query.set('doctorId', String(params.doctorId));
    const qs = query.toString();
    return await api.get(`/settings/medicines/memory${qs ? `?${qs}` : ''}`);
  },
  getMedicineSubstitutes: async (id) => {
    return await api.get(`/settings/medicines/${id}/substitutes`);
  },
  addMedicine: async (data) => {
    return await api.post('/settings/medicines', data);
  },
  updateMedicine: async (id, data) => {
    return await api.put(`/settings/medicines/${id}`, data);
  },
  deleteMedicine: async (id) => {
    return await api.delete(`/settings/medicines/${id}`);
  },

  // Tests
  getTests: async () => {
    return await api.get('/settings/tests');
  },
  getTestMemory: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.doctorId) query.set('doctorId', String(params.doctorId));
    const qs = query.toString();
    return await api.get(`/settings/tests/memory${qs ? `?${qs}` : ''}`);
  },
  getClinicalMemory: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.doctorId) query.set('doctorId', String(params.doctorId));
    const qs = query.toString();
    return await api.get(`/settings/clinical/memory${qs ? `?${qs}` : ''}`);
  },
  addTest: async (data) => {
    return await api.post('/settings/tests', data);
  },
  updateTest: async (id, data) => {
    return await api.put(`/settings/tests/${id}`, data);
  },
  deleteTest: async (id) => {
    return await api.delete(`/settings/tests/${id}`);
  },

  // Clinic Types (Specialties)
  getTypes: async () => {
    return await api.get('/clinic-settings/types');
  },
  getSelectedTypes: async () => {
    return await api.get('/clinic-settings/selected-types');
  },
  saveSelectedTypes: async (typeIds) => {
    return await api.put('/clinic-settings/selected-types', { typeIds });
  },

  // Packages (Clinical Order Sets / Medicine Courses)
  getPackages: async () => {
    return await api.get('/settings/packages');
  },
  addPackage: async (data) => {
    return await api.post('/settings/packages', data);
  },
  updatePackage: async (id, data) => {
    return await api.put(`/settings/packages/${id}`, data);
  },
  verifyPackageReview: async (id) => {
    return await api.put(`/settings/packages/${id}/verify`);
  },
  deletePackage: async (id) => {
    return await api.delete(`/settings/packages/${id}`);
  }
};

// Clinic Global Profile API (Admin only / Public)
export const clinicProfileAPI = {
  getPublicClinic: async (clinicId, publicToken = null) => {
    const params = publicToken ? { pt: publicToken } : undefined;
    return await api.get(`/clinic/public/${clinicId}`, { params });
  },
  getProfile: async () => {
    return await api.get('/clinic');
  },
  getSubscriptionHistory: async () => {
    return await api.get('/clinic/subscription-history');
  },
  updateProfile: async (formData) => {
    return await api.put('/clinic', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  deleteAccount: async ({ password, confirmation, reason }) => {
    return await api.delete('/clinic/account', {
      data: { password, confirmation, reason }
    });
  }
};

// WhatsApp Business API
export const whatsappAPI = {
  getStatus: () => api.get('/whatsapp/status'),
  testConnection: (testPhone) => api.post('/whatsapp/test', { test_phone: testPhone }),
  sendText: (to, message) => api.post('/whatsapp/send-text', { to, message }),
  sendReminder: (data) => api.post('/whatsapp/send-reminder', data),
  sendDocument: (data) => api.post('/whatsapp/send-document', data),
  sendPrescription: (data) => api.post('/whatsapp/send-prescription', data),
  getBirthdayWishesToday: () => api.get('/whatsapp/birthday-wishes-today'),
  triggerBirthdayWishes: () => api.post('/whatsapp/test-birthday-wishes', {}),
};

// Patient Consultation Billing & Receipts API
export const billingAPI = {
  listServices: async (params = {}) => {
    const cleanParams = {};
    if (params.active !== undefined && params.active !== '') cleanParams.active = params.active;
    if (params.doctor_id) cleanParams.doctor_id = params.doctor_id;
    return await api.get('/billing/services', { params: cleanParams });
  },
  getOpdFee: async (doctorId) => {
    const params = doctorId ? { doctor_id: doctorId } : {};
    return await api.get('/billing/opd-fee', { params });
  },
  createService: async (data) => await api.post('/billing/services', data),
  updateService: async (id, data) => await api.put(`/billing/services/${id}`, data),
  deleteService: async (id) => await api.delete(`/billing/services/${id}`),

  createBill: async (data) => await api.post('/billing/bills', data),
  listBills: async (params = {}) => {
    const cleanParams = {};
    if (params.from) cleanParams.from = params.from;
    if (params.to) cleanParams.to = params.to;
    if (params.all_dates !== undefined && params.all_dates !== '') cleanParams.all_dates = params.all_dates;
    if (params.status) cleanParams.status = params.status;
    if (params.doctor_id) cleanParams.doctor_id = params.doctor_id;
    if (params.patient_code) cleanParams.patient_code = params.patient_code;
    if (params.patient_id) cleanParams.patient_id = params.patient_id;
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;
    return await api.get('/billing/bills', { params: cleanParams });
  },
  getBill: async (id) => await api.get(`/billing/bills/${id}`),
  getPatientSummary: async (patientCode, params = {}) => {
    const encodedCode = encodeURIComponent(patientCode || 'unassigned');
    const cleanParams = {};
    if (params.patient_id) cleanParams.patient_id = params.patient_id;
    return await api.get(`/billing/patients/${encodedCode}/summary`, { params: cleanParams });
  },
  addPayment: async (id, data) => await api.post(`/billing/bills/${id}/payments`, data),
  addItems: async (id, items, payments = []) =>
    await api.post(`/billing/bills/${id}/items`, {
      items,
      ...(Array.isArray(payments) && payments.length > 0 ? { payments } : {}),
    }),
  updateBillItem: async (billId, itemId, data) =>
    await api.patch(`/billing/bills/${billId}/items/${itemId}`, data),
  removeBillItem: async (billId, itemId, reason) =>
    await api.delete(`/billing/bills/${billId}/items/${itemId}`, { data: { reason } }),
  cancelBill: async (id, reason) => await api.patch(`/billing/bills/${id}/cancel`, { reason }),
  dailyCollection: async (date, config = {}) => {
    const params = date ? { date } : {};
    return await api.get('/billing/reports/daily-collection', { params, ...config });
  },
};

export default api;

// Patient History Portal — public + patient-scoped JWT endpoints
export const patientPortalAPI = {
  getClinicInfo: async (clinicId, pt = null) => {
    const res = await axios.get(`${BASE_URL}/patient-portal/${clinicId}/clinic-info`, {
      params: pt ? { pt } : undefined,
    });
    registerFileTokensFromObject(res.data);
    return res.data;
  },
  checkIdentifier: async (clinicId, identifier, pt = null) => {
    const res = await axios.post(
      `${BASE_URL}/patient-portal/${clinicId}/check`,
      { identifier },
      pt ? { headers: { 'X-Clinic-Token': pt } } : undefined
    );
    return res.data;
  },
  sendOtp: async (clinicId, identifier, botPayload = {}, pt = null) => {
    const res = await axios.post(
      `${BASE_URL}/patient-portal/${clinicId}/send-otp`,
      {
        identifier,
        ...botPayload,
      },
      pt ? { headers: { 'X-Clinic-Token': pt } } : undefined
    );
    return res.data;
  },
  logout: async (clinicId, portalToken) => {
    if (!portalToken) return;
    await axios.post(
      `${BASE_URL}/patient-portal/${clinicId}/logout`,
      {},
      { headers: { Authorization: `Bearer ${portalToken}` } }
    );
  },
  verifyOtp: async (clinicId, identifier, otp, pt = null) => {
    const res = await axios.post(
      `${BASE_URL}/patient-portal/${clinicId}/verify-otp`,
      { identifier, otp },
      pt ? { headers: { 'X-Clinic-Token': pt } } : undefined
    );
    return res.data;
  },
  loginWithPassword: async (clinicId, identifier, password, pt = null) => {
    const res = await axios.post(
      `${BASE_URL}/patient-portal/${clinicId}/login-password`,
      { identifier, password },
      pt ? { headers: { 'X-Clinic-Token': pt } } : undefined
    );
    return res.data;
  },
  getProfile: async (clinicId, portalToken) => {
    const res = await axios.get(`${BASE_URL}/patient-portal/${clinicId}/profile`, {
      headers: { Authorization: `Bearer ${portalToken}` }
    });
    return res.data;
  },
  getHistory: async (clinicId, patientCode, portalToken) => {
    const res = await axios.get(`${BASE_URL}/patient-portal/${clinicId}/history`, {
      params: { patientCode },
      headers: { Authorization: `Bearer ${portalToken}` }
    });
    registerFileTokensFromObject(res.data);
    return res.data;
  },
  setPassword: async (clinicId, password, patientCode, portalToken) => {
    const res = await axios.post(
      `${BASE_URL}/patient-portal/${clinicId}/set-password`,
      { password, patientCode },
      { headers: { Authorization: `Bearer ${portalToken}` } }
    );
    return res.data;
  }
};

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { resolveProtectedFileUrl } from '../utils/fileUrl.util';
import { escapeHtml } from '../utils/htmlSanitizer.util';
import { clinicProfileAPI } from '../services/api';
import toast from 'react-hot-toast';
import { Building2, MapPin, Phone, Mail, Globe, Clock, CalendarDays, Upload, Check, X, Loader2, ImagePlus, QrCode, MonitorPlay, Key, MessageSquare, Users, Palette, RotateCcw, Ruler, ClipboardList, Receipt, Trash2, Lock, Bell } from 'lucide-react';
import FeedbackModal from '../components/common/FeedbackModal';
import QRCode from 'react-qr-code';
import { generateQrSvgString } from '../utils/qrSvg';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../utils/formDraft.util';
import { useFormDraftSync } from '../hooks/useFormDraft';

const SERVER_BASE = import.meta.env.VITE_API_BASE_URL 
  ? import.meta.env.VITE_API_BASE_URL.replace('/api', '')
  : (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
      ? `http://${window.location.hostname}:5050`
      : 'http://localhost:5050');


const ClinicProfile = () => {
  const { user, checkAuthStatus } = useAuth();
  const isAdmin = user?.role === 'admin';
  const clinicDraftKey = buildDraftKey('clinic_profile', { user });
  const fileInputRef = useRef(null);
  const headerInputRef = useRef(null);
  const footerInputRef = useRef(null);
  const watermarkInputRef = useRef(null);
  const billHeaderInputRef = useRef(null);
  
  const [loading, setLoading] = useState(true);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasEmailPassword, setHasEmailPassword] = useState(false);
  const [publicToken, setPublicToken] = useState(() => user?.clinic_info?.public_token || '');

  const publicTokenQuery = publicToken ? `?pt=${encodeURIComponent(publicToken)}` : '';
  const selfRegisterUrl = user?.clinic_id ? `${window.location.origin}/self-register/${user.clinic_id}${publicTokenQuery}` : '';
  const waitingPortalUrl = user?.clinic_id ? `${window.location.origin}/waiting/${user.clinic_id}${publicTokenQuery}` : `${window.location.origin}/waiting`;
  const historyPortalUrl = user?.clinic_id ? `${window.location.origin}/patient-portal/${user.clinic_id}${publicTokenQuery}` : '';

  const EMPTY_CLINIC_FORM = {
    name: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    country: 'India',
    phone: '',
    email: '',
    email_password: '',
    website: '',
    opening_time: '09:00',
    closing_time: '21:00',
    working_days: 'Mon,Tue,Wed,Thu,Fri,Sat',
    appointment_duration: 15,
    consultation_fees: 500,
    prescription_template: 'PrintPrescription',
    sidebar_heading: 'उपचार',
    sidebar_points: [],
    primary_color: '#2b6cb0',
    secondary_color: '#2d3748',
    prescription_timing_slots: ['morning', 'afternoon', 'evening', 'night'],
    preprinted_sidebar_position: 'left',
    preprinted_header_height: 56,
    preprinted_footer_height: 30,
    bill_header_mode: 'with_header',
    bill_header_height: '',
    show_self_reg_qr_on_rx: false,
    show_history_portal_qr_on_rx: false,
    email_notifications_enabled: true,
    whatsapp_notifications_enabled: true
  };

  // Clinic Form State
  const [formData, setFormData] = useState(EMPTY_CLINIC_FORM);

  const { clearDraft: clearClinicDraft } = useFormDraftSync({
    draftKey: clinicDraftKey,
    value: formData,
    enabled: !loading && Boolean(user?.id),
    excludeKeys: ['email_password'],
  });

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);

  const [headerFile, setHeaderFile] = useState(null);
  const [headerPreview, setHeaderPreview] = useState(null);

  const [footerFile, setFooterFile] = useState(null);
  const [footerPreview, setFooterPreview] = useState(null);

  const [watermarkFile, setWatermarkFile] = useState(null);
  const [watermarkPreview, setWatermarkPreview] = useState(null);

  const [billHeaderFile, setBillHeaderFile] = useState(null);
  const [billHeaderPreview, setBillHeaderPreview] = useState(null);
  const [removeBillHeader, setRemoveBillHeader] = useState(false);
  const [billHeaderImgError, setBillHeaderImgError] = useState(false);

  const getFullLogoUrl = (path) => {
    if (!path) return null;
    return resolveProtectedFileUrl(path);
  };

  const calculateHeightMmFromImageUrl = (url) => {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          // A4 width is 210mm. Height in mm when stretched full page width:
          const heightMm = Math.round(210 * (img.naturalHeight / img.naturalWidth));
          resolve(heightMm);
        } else {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  };

  useEffect(() => {
    const fetchClinic = async () => {
      try {
        const res = await clinicProfileAPI.getProfile();
        const data = res?.data || res;
        if (data?.public_token) setPublicToken(data.public_token);
        
        const loadedClinicForm = {
          name: data.name || '',
          address: data.address || '',
          city: data.city || '',
          state: data.state || '',
          pincode: data.pincode || '',
          country: data.country || 'India',
          phone: data.phone || '',
          email: data.email || '',
          email_password: '',
          website: data.website || '',
          opening_time: data.opening_time?.substring(0, 5) || '09:00', // slice from 09:00:00 to 09:00
          closing_time: data.closing_time?.substring(0, 5) || '21:00',
          working_days: data.working_days || 'Mon,Tue,Wed,Thu,Fri,Sat',
          appointment_duration: data.appointment_duration || 15,
          consultation_fees: data.consultation_fees || 500,
          prescription_template: data.prescription_template || 'PrintPrescription',
          // Loophole 6 Fix: sidebar fields loaded from backend (backend already parses JSON to array)
          sidebar_heading: data.sidebar_heading || 'उपचार',
          sidebar_points: Array.isArray(data.sidebar_points) ? data.sidebar_points : (() => {
            if (typeof data.sidebar_points === 'string' && data.sidebar_points.trim()) {
              try { return JSON.parse(data.sidebar_points); } catch { return []; }
            }
            return [];
          })(),
          primary_color: data.primary_color || '#2b6cb0',
          secondary_color: data.secondary_color || '#2d3748',
          prescription_timing_slots: Array.isArray(data.prescription_timing_slots) && data.prescription_timing_slots.length
            ? data.prescription_timing_slots
            : ['morning', 'afternoon', 'evening', 'night'],
          preprinted_sidebar_position: data.preprinted_sidebar_position || 'left',
          preprinted_header_height: data.preprinted_header_height !== null && data.preprinted_header_height !== undefined ? Number(data.preprinted_header_height) : 56,
          preprinted_footer_height: data.preprinted_footer_height !== null && data.preprinted_footer_height !== undefined ? Number(data.preprinted_footer_height) : 30,
          bill_header_mode: data.bill_header_mode === 'without_header' ? 'without_header' : 'with_header',
          bill_header_height: data.bill_header_height !== null && data.bill_header_height !== undefined ? String(data.bill_header_height) : '',
          show_self_reg_qr_on_rx: Boolean(data.show_self_reg_qr_on_rx),
          show_history_portal_qr_on_rx: Boolean(data.show_history_portal_qr_on_rx),
          email_notifications_enabled: data.email_notifications_enabled === undefined || data.email_notifications_enabled === null ? true : Boolean(data.email_notifications_enabled),
          whatsapp_notifications_enabled: data.whatsapp_notifications_enabled === undefined || data.whatsapp_notifications_enabled === null ? true : Boolean(data.whatsapp_notifications_enabled)
        };
        const savedDraft = readFormDraft(clinicDraftKey);
        if (savedDraft) {
          setFormData({ ...loadedClinicForm, ...savedDraft });
          toast.success('Unsaved clinic profile draft restored');
        } else {
          setFormData(loadedClinicForm);
        }
        setHasEmailPassword(Boolean(data.has_email_password));

        if (data.logo) {
          setLogoPreview(getFullLogoUrl(data.logo));
        }
        if (data.header_image) {
          const fullHeaderUrl = getFullLogoUrl(data.header_image);
          setHeaderPreview(fullHeaderUrl);
          // If no custom header height was explicitly saved by user, auto-calculate from existing image
          if (!data.preprinted_header_height) {
            calculateHeightMmFromImageUrl(fullHeaderUrl).then(mm => {
              if (mm) setFormData(prev => ({ ...prev, preprinted_header_height: mm }));
            });
          }
        }
        if (data.footer_image) {
          const fullFooterUrl = getFullLogoUrl(data.footer_image);
          setFooterPreview(fullFooterUrl);
          // If no custom footer height was explicitly saved by user, auto-calculate from existing image
          if (!data.preprinted_footer_height) {
            calculateHeightMmFromImageUrl(fullFooterUrl).then(mm => {
              if (mm) setFormData(prev => ({ ...prev, preprinted_footer_height: mm }));
            });
          }
        }
        if (data.watermark_image) {
          setWatermarkPreview(getFullLogoUrl(data.watermark_image));
        }
        if (data.bill_header_image) {
          setBillHeaderPreview(getFullLogoUrl(data.bill_header_image));
          setBillHeaderImgError(false);
        } else {
          setBillHeaderPreview(null);
        }
        setRemoveBillHeader(false);
      // eslint-disable-next-line no-unused-vars
      } catch (err) {
        toast.error('Could not load clinic profile.');
      } finally {
        setLoading(false);
      }
    };

    fetchClinic();
  }, []);

  const handleChange = (e) => {
    let { name, value } = e.target;
    if (name === 'phone' || name === 'pincode') {
      value = value.replace(/\D/g, '').slice(0, name === 'phone' ? 10 : 6);
    }
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // Sidebar bullet point helpers
  const handleAddSidebarPoint = () => {
    setFormData(prev => ({ ...prev, sidebar_points: [...prev.sidebar_points, ''] }));
  };
  const handleSidebarPointChange = (index, value) => {
    setFormData(prev => {
      const updated = [...prev.sidebar_points];
      updated[index] = value;
      return { ...prev, sidebar_points: updated };
    });
  };
  const handleRemoveSidebarPoint = (index) => {
    setFormData(prev => {
      const updated = prev.sidebar_points.filter((_, i) => i !== index);
      return { ...prev, sidebar_points: updated };
    });
  };

  const handleLogoChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { // 2MB
      toast.error('Logo image must be under 2MB');
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleHeaderChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { // 2MB
      toast.error('Header image must be under 2MB');
      return;
    }
    setHeaderFile(file);
    const objectUrl = URL.createObjectURL(file);
    setHeaderPreview(objectUrl);

    // Auto-calculate height in mm on A4 (210mm width)
    const calculatedMm = await calculateHeightMmFromImageUrl(objectUrl);
    if (calculatedMm && calculatedMm > 0) {
      setFormData(prev => ({ ...prev, preprinted_header_height: calculatedMm }));
      toast.success(`Header blank space auto-calculated to ${calculatedMm}mm`, { icon: '📐' });
    }
  };

  const handleFooterChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { // 2MB
      toast.error('Footer image must be under 2MB');
      return;
    }
    setFooterFile(file);
    const objectUrl = URL.createObjectURL(file);
    setFooterPreview(objectUrl);

    // Auto-calculate height in mm on A4 (210mm width)
    const calculatedMm = await calculateHeightMmFromImageUrl(objectUrl);
    if (calculatedMm && calculatedMm > 0) {
      setFormData(prev => ({ ...prev, preprinted_footer_height: calculatedMm }));
      toast.success(`Footer blank space auto-calculated to ${calculatedMm}mm`, { icon: '📐' });
    }
  };

  const handleWatermarkChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { // 2MB
      toast.error('Watermark image must be under 2MB');
      return;
    }
    setWatermarkFile(file);
    setWatermarkPreview(URL.createObjectURL(file));
  };

  const handleBillHeaderChange = async (e) => {
    if (!isAdmin) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Only JPG, PNG, and WEBP images are allowed for bill header');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Bill header image must be under 5MB');
      return;
    }
    setBillHeaderFile(file);
    setRemoveBillHeader(false);
    setBillHeaderImgError(false);
    const objectUrl = URL.createObjectURL(file);
    setBillHeaderPreview(objectUrl);

    if (formData.bill_header_height === '' || formData.bill_header_height === null || formData.bill_header_height === undefined) {
      const calculatedMm = await calculateHeightMmFromImageUrl(objectUrl);
      if (calculatedMm !== null && calculatedMm >= 0 && calculatedMm <= 150) {
        setFormData((prev) => ({ ...prev, bill_header_height: String(calculatedMm) }));
      }
    }
  };

  const handleRemoveBillHeader = () => {
    if (!isAdmin) return;
    setBillHeaderFile(null);
    setBillHeaderPreview(null);
    setRemoveBillHeader(true);
    setBillHeaderImgError(false);
    if (billHeaderInputRef.current) {
      billHeaderInputRef.current.value = '';
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isAdmin) {
      toast.error('Only admins can update clinic profile');
      return;
    }
    if (!formData.name.trim()) { toast.error('Clinic Name is required'); return; }

    if (formData.bill_header_height !== '' && formData.bill_header_height !== null && formData.bill_header_height !== undefined) {
      const h = Number(formData.bill_header_height);
      if (!Number.isInteger(h) || h < 0 || h > 150) {
        toast.error('Bill header top space must be a whole number between 0 and 150 mm');
        return;
      }
    }

    // Phone validation
    if (formData.phone && formData.phone.length !== 10) {
      toast.error('Mobile number must be exactly 10 digits');
      return;
    }

    // Email validation
    if (formData.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email)) {
        toast.error('Please enter a valid email address');
        return;
      }
    }
    
    setSaving(true);
    try {
      const fd = new FormData();
      Object.keys(formData).forEach(key => {
        if (key === 'sidebar_points') {
          // Always send sidebar_points as JSON string
          fd.append('sidebar_points', JSON.stringify(formData.sidebar_points));
        } else if (key === 'prescription_timing_slots') {
          fd.append(key, JSON.stringify(formData.prescription_timing_slots));
        } else if (key === 'email_password' && !String(formData[key] || '').trim()) {
          // Preserve existing encrypted SMTP password when left blank
        } else if (formData[key] !== null && formData[key] !== undefined) {
          fd.append(key, formData[key]);
        }
      });
      if (logoFile) {
        fd.append('logo', logoFile);
      }
      if (headerFile) {
        fd.append('header_image', headerFile);
      }
      if (footerFile) {
        fd.append('footer_image', footerFile);
      }
      if (watermarkFile) {
        fd.append('watermark_image', watermarkFile);
      }
      if (billHeaderFile) {
        fd.append('bill_header_image', billHeaderFile);
      } else if (removeBillHeader) {
        fd.append('remove_bill_header', 'true');
      }

      const res = await clinicProfileAPI.updateProfile(fd);
      const updatedData = res?.data || res;
      
      setLogoFile(null); // Clear pending upload state
      setHeaderFile(null);
      setFooterFile(null);
      setWatermarkFile(null);
      setBillHeaderFile(null);
      setRemoveBillHeader(false);
      
      if (updatedData.logo) {
        setLogoPreview(getFullLogoUrl(updatedData.logo));
      }
      if (updatedData.header_image) {
        setHeaderPreview(getFullLogoUrl(updatedData.header_image));
      }
      if (updatedData.footer_image) {
        setFooterPreview(getFullLogoUrl(updatedData.footer_image));
      }
      if (updatedData.watermark_image) {
        setWatermarkPreview(getFullLogoUrl(updatedData.watermark_image));
      }
      if (updatedData.bill_header_image) {
        setBillHeaderPreview(getFullLogoUrl(updatedData.bill_header_image));
        setBillHeaderImgError(false);
      } else {
        setBillHeaderPreview(null);
      }
      setFormData((prev) => ({
        ...prev,
        bill_header_mode: updatedData.bill_header_mode === 'without_header' ? 'without_header' : 'with_header',
        bill_header_height:
          updatedData.bill_header_height !== null && updatedData.bill_header_height !== undefined
            ? String(updatedData.bill_header_height)
            : '',
        show_self_reg_qr_on_rx: Boolean(updatedData.show_self_reg_qr_on_rx),
        show_history_portal_qr_on_rx: Boolean(updatedData.show_history_portal_qr_on_rx),
        email_notifications_enabled: updatedData.email_notifications_enabled === undefined || updatedData.email_notifications_enabled === null ? true : Boolean(updatedData.email_notifications_enabled),
        whatsapp_notifications_enabled: updatedData.whatsapp_notifications_enabled === undefined || updatedData.whatsapp_notifications_enabled === null ? true : Boolean(updatedData.whatsapp_notifications_enabled),
      }));
      
      clearClinicDraft(false);
      await checkAuthStatus(); // <--- Refresh user profile globally so PDF receipts use new logo/address immediately
      toast.success('Clinic profile updated successfully!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update clinic profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="lg:h-[calc(100vh-5rem)] lg:h-screen h-auto flex flex-col w-full bg-gray-300 p-4 gap-4 overflow-y-auto  rounded-tl-3xl ">
      {/* Header Section */}
      <div className="flex-shrink-0 flex justify-between items-center bg-white p-2.5 sm:p-4 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="p-1 sm:p-2 bg-indigo-50 text-indigo-600 rounded-xl">
            <Building2 className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[clamp(14px,2.2vh,22px)] font-bold text-gray-900 leading-tight truncate">Clinic Profile</h1>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3">
          {/* Feedback Button */}
          <button
            onClick={() => setFeedbackOpen(true)}
            title="Share Feedback"
            className="flex items-center gap-1.5 px-3 py-2 text-[clamp(10px,1.2vh,12px)] font-bold text-purple-600 border border-purple-200 rounded-full hover:bg-purple-50 transition-colors bg-white shadow-sm"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Feedback</span>
          </button>

          <div className="px-2 py-1 sm:px-3 sm:py-1.5 bg-green-50 text-green-600 border border-green-200 rounded-full text-[clamp(8px,1vh,11px)] font-bold flex items-center gap-1 sm:gap-1.5">
            <div className="w-1 h-1 sm:w-1.5 sm:h-1.5 bg-green-500 rounded-full animate-pulse"></div>
            AI Assist
          </div>
          <div className="hidden xs:flex px-2 py-1 sm:px-3 sm:py-1.5 bg-gray-50 text-gray-600 border border-gray-200 rounded-full text-[clamp(8px,1vh,11px)] font-bold items-center gap-1 sm:gap-1.5 cursor-pointer hover:bg-gray-100">
            <Globe className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> EN / हिंदी
          </div>
          {isAdmin ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!confirmClearForm('Are you sure you want to clear this clinic profile form? All unsaved fields will be reset.')) {
                    return;
                  }
                  clearClinicDraft(true);
                  setFormData(EMPTY_CLINIC_FORM);
                  toast.success('Clinic profile form cleared');
                }}
                disabled={saving}
                className="flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-2 bg-white hover:bg-rose-50 text-gray-700 hover:text-rose-600 border border-gray-200 rounded-xl text-[10px] sm:text-xs font-bold disabled:opacity-60 transition-all shrink-0"
              >
                <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Clear Form</span>
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-1 px-3 py-1.5 sm:px-5 sm:py-2 bg-indigo-600 text-white rounded-xl text-[10px] sm:text-sm font-bold hover:bg-indigo-700 disabled:opacity-60 transition-all shadow-md shadow-indigo-200 shrink-0"
              >
                {saving ? <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 animate-spin" /> : <Check className="w-3 h-3 sm:w-4 sm:h-4" />}
                <span className="hidden sm:inline">Save Changes</span>
                <span className="sm:hidden">Save</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 px-3 py-1.5 bg-gray-100 text-gray-500 rounded-xl text-xs font-semibold border border-gray-200">
              <Lock className="w-3.5 h-3.5" /> Admin only
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="w-full grid grid-cols-12 gap-3 sm:gap-4">
        
        {/* ROW 1: Logo Box (col-span-3) */}
        <div className="col-span-12 lg:col-span-3 bg-white rounded-2xl p-3 sm:p-4 shadow-sm border border-gray-100 flex flex-col h-auto">
          <h3 className="text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
            <div className="p-1.5 bg-indigo-50 rounded-lg text-indigo-500"><ImagePlus className="w-4 h-4" /></div>
            Clinic Logo
          </h3>
          
          <div 
            onClick={() => fileInputRef.current?.click()}
            className="w-full aspect-square max-h-[120px] sm:max-h-[140px] border-2 border-dashed border-indigo-200 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/50 transition-all group overflow-hidden bg-white relative mx-auto"
          >
            {logoPreview ? (
              <img src={logoPreview} alt="Clinic Logo" className="w-full h-full object-contain p-2" />
            ) : (
              <div className="text-center p-2">
                <div className="w-10 h-10 bg-indigo-500 rounded-full flex items-center justify-center mx-auto mb-2 text-white shadow-md shadow-indigo-200">
                  <Upload className="w-5 h-5" />
                </div>
                <p className="text-sm text-indigo-600 font-bold">Change Logo</p>
                <p className="text-[10px] text-indigo-300 font-medium mt-1">Click to upload</p>
              </div>
            )}
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
               <p className="text-white text-sm font-bold">Change Logo</p>
            </div>
          </div>
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleLogoChange} className="hidden" />
          <p className="text-[10px] text-gray-400 text-center mt-3 mx-2 leading-tight font-medium">Recommended: 500 × 500 px (1:1 Square PNG/JPG) under 2MB</p>
        </div>
        
        {/* ROW 1: General Info (col-span-5) */}
        <div className="col-span-12 lg:col-span-5 bg-white rounded-2xl p-3 sm:p-4 shadow-sm border border-gray-100 flex flex-col h-auto">
          <h3 className="text-xs sm:text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
            <div className="p-1.5 bg-blue-50 rounded-lg text-blue-500"><Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
            General Information
          </h3>
          <div className="flex-1 flex flex-col justify-between">
            <div className="grid grid-cols-2 gap-x-3 sm:gap-x-4 gap-y-2">
              <div className="col-span-2">
                <label className="block text-[clamp(9px,1.2vh,11px)] font-bold text-gray-500 mb-0.5 tracking-wider uppercase">Clinic Name *</label>
                <input
                  name="name" value={formData.name} onChange={handleChange} required
                  className="w-full border border-gray-200 rounded-lg px-2 sm:px-3 py-1 sm:py-1.5 text-[clamp(11px,1.6vh,15px)] focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-300 font-medium"
                  placeholder="e.g. Sunrise Medical Center"
                />
              </div>
              
              <div>
                <label className="block text-[clamp(9px,1.2vh,11px)] font-bold text-gray-500 mb-0.5 tracking-wider uppercase">Phone Number</label>
                <div className="relative">
                  <Phone className="w-3 h-3 text-gray-400 absolute left-2 sm:left-3 top-1/2 -translate-y-1/2" />
                  <input
                    name="phone" value={formData.phone} onChange={handleChange}
                    maxLength={10}
                    className="w-full border border-gray-200 rounded-lg pl-7 sm:pl-8 pr-2 py-1 sm:py-1.5 text-[clamp(11px,1.6vh,15px)] focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-300 font-medium"
                    placeholder="10-digit phone"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[clamp(9px,1.2vh,11px)] font-bold text-gray-500 mb-0.5 tracking-wider uppercase">Contact Email</label>
                <div className="relative">
                  <Mail className="w-3 h-3 text-gray-400 absolute left-2 sm:left-3 top-1/2 -translate-y-1/2" />
                  <input
                    name="email" type="email" autoComplete="off" value={formData.email} onChange={handleChange}
                    className="w-full border border-gray-200 rounded-lg pl-7 sm:pl-8 pr-2 py-1 sm:py-1.5 text-[clamp(11px,1.6vh,15px)] focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-300 font-medium"
                    placeholder="email@..."
                  />
                </div>
              </div>

              <div>
                <label className="block text-[9px] sm:text-[10px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Email App Password (Optional)</label>
                <div className="relative">
                  <Key className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-400 absolute left-2 sm:left-3 top-1/2 -translate-y-1/2" />
                  <input
                    name="email_password" type="password" autoComplete="new-password" value={formData.email_password} onChange={handleChange}
                    className="w-full border border-gray-200 rounded-lg pl-7 sm:pl-8 pr-2 sm:pr-3 py-1.5 sm:py-2 text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-300 font-medium"
                    placeholder={hasEmailPassword ? 'Saved (enter new password to replace)' : 'Google 16-char app password...'}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[9px] sm:text-[10px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Website URL</label>
                <div className="relative">
                  <Globe className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-400 absolute left-2 sm:left-3 top-1/2 -translate-y-1/2" />
                  <input
                    name="website" type="url" value={formData.website} onChange={handleChange}
                    className="w-full border border-gray-200 rounded-lg pl-7 sm:pl-8 pr-2 sm:pr-3 py-1.5 sm:py-2 text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-300 font-medium"
                    placeholder="https://..."
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 1: Location Box (col-span-4) */}
        <div className="col-span-12 lg:col-span-4 bg-white rounded-2xl p-3 sm:p-4 shadow-sm border border-gray-100 flex flex-col h-auto">
          <h3 className="text-xs sm:text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
            <div className="p-1.5 bg-orange-50 rounded-lg text-orange-500"><MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
            Location
          </h3>
          <div className="flex-1 flex flex-col justify-between">
            <div className="grid grid-cols-2 gap-x-3 sm:gap-x-4 gap-y-2">
              <div className="col-span-2">
                <label className="block text-[clamp(9px,1.2vh,11px)] font-bold text-gray-500 mb-0.5 tracking-wider uppercase">Full Address</label>
                <input
                  name="address" value={formData.address} onChange={handleChange}
                  className="w-full border border-gray-200 rounded-lg px-2 sm:px-3 py-1 sm:py-1.5 text-[clamp(11px,1.6vh,15px)] focus:ring-2 focus:ring-orange-500 outline-none placeholder-gray-300 font-medium"
                  placeholder="Street address..."
                />
              </div>
              
              <div>
                <label className="block text-[9px] sm:text-[10px] font-bold text-gray-500 mb-1 tracking-wider uppercase">City</label>
                <input name="city" value={formData.city} onChange={handleChange} className="w-full border border-gray-200 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-none placeholder-gray-300 font-medium" />
              </div>

              <div>
                <label className="block text-[clamp(9px,1.2vh,11px)] font-bold text-gray-500 mb-0.5 tracking-wider uppercase">State</label>
                <input name="state" value={formData.state} onChange={handleChange} className="w-full border border-gray-200 rounded-lg px-2 sm:px-3 py-1 sm:py-1.5 text-[clamp(11px,1.6vh,15px)] focus:ring-2 focus:ring-orange-500 outline-none placeholder-gray-300 font-medium" />
              </div>

              <div>
                <label className="block text-[9px] sm:text-[10px] font-bold text-gray-500 mb-1 tracking-wider uppercase">PIN Code</label>
                <input name="pincode" value={formData.pincode} onChange={handleChange} className="w-full border border-gray-200 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-none placeholder-gray-300 font-medium" />
              </div>

              <div>
                <label className="block text-[9px] sm:text-[10px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Country</label>
                <input name="country" value={formData.country} onChange={handleChange} className="w-full border border-gray-200 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-none placeholder-gray-300 font-medium" />
              </div>
            </div>
          </div>
        </div>

        {/* ROW 2: Timings Box (Full Width col-span-12) */}
        <div className="col-span-12 bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-gray-100 flex flex-col justify-between h-auto">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs sm:text-sm font-bold text-gray-800 flex items-center gap-2">
                <div className="p-1.5 bg-amber-50 rounded-lg text-amber-500"><Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
                Working Hours & Setup
              </h3>

              <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-50/70 border border-amber-200/80 rounded-full text-[10px] sm:text-xs font-medium text-amber-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Clinic is currently <strong className="text-emerald-700 font-bold">Open</strong> · Closes at {formData.closing_time || '09:00 PM'}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              <div>
                <label className="block text-[8px] sm:text-[9px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Opening Time</label>
                <div className="relative">
                  <Clock className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input type="time" name="opening_time" value={formData.opening_time} onChange={handleChange} className="w-full border border-gray-200 rounded-lg pl-7 pr-2 py-1.5 text-xs sm:text-sm focus:ring-2 focus:ring-amber-500 outline-none font-medium text-gray-700" />
                </div>
              </div>
              
              <div>
                <label className="block text-[8px] sm:text-[9px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Closing Time</label>
                <div className="relative">
                  <Clock className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input type="time" name="closing_time" value={formData.closing_time} onChange={handleChange} className="w-full border border-gray-200 rounded-lg pl-7 pr-2 py-1.5 text-xs sm:text-sm focus:ring-2 focus:ring-amber-500 outline-none font-medium text-gray-700" />
                </div>
              </div>

              <div>
                <label className="block text-[8px] sm:text-[9px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Working Days</label>
                <div className="relative">
                  <CalendarDays className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input name="working_days" value={formData.working_days} onChange={handleChange} className="w-full border border-gray-200 rounded-lg pl-8 pr-2 py-1.5 text-xs sm:text-sm focus:ring-2 focus:ring-amber-500 outline-none placeholder-gray-300 font-medium" placeholder="Mon,Tue,Wed..." />
                </div>
              </div>

              <div>
                <label className="block text-[8px] sm:text-[9px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Appt. Duration (min)</label>
                <div className="relative">
                  <Clock className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input type="number" name="appointment_duration" value={formData.appointment_duration} onChange={handleChange} className="w-full border border-gray-200 rounded-lg pl-8 pr-2 py-1.5 text-xs sm:text-sm focus:ring-2 focus:ring-amber-500 outline-none font-medium text-gray-700" placeholder="15" />
                </div>
              </div>

              <div>
                <label className="block text-[8px] sm:text-[9px] font-bold text-gray-500 mb-1 tracking-wider uppercase">Consultation Fees</label>
                <div className="relative">
                  <span className="text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-xs">₹</span>
                  <input type="number" name="consultation_fees" value={formData.consultation_fees} onChange={handleChange} className="w-full border border-gray-200 rounded-lg pl-7 pr-2 py-1.5 text-xs sm:text-sm focus:ring-2 focus:ring-amber-500 outline-none font-medium text-gray-700" placeholder="500" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: Portals Sub-Grid */}
        <div className="col-span-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4 items-stretch">

        {/* Self-Registration Portal */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex flex-col justify-between overflow-y-auto no-scrollbar h-full">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
              <div className="p-1.5 bg-purple-50 rounded-lg text-purple-500"><QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
              Self-Registration Portal
            </h3>
            
            <div className="flex gap-3 sm:gap-4">
              <div className="bg-purple-50 dark:bg-purple-900/30 p-2 sm:p-2.5 rounded-2xl border-2 border-dashed border-purple-200 dark:border-white/40 flex-shrink-0">
                <QRCode value={selfRegisterUrl} size={60} sm:size={70} fgColor="#8b5cf6" bgColor="transparent" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                 <p className="text-[clamp(10px,1.3vh,12px)] text-gray-500 font-medium leading-tight mb-2">
                   Patients can scan this QR code to securely register themselves.
                 </p>
                 <label className="block text-[clamp(8.5px,1.1vh,10.5px)] font-bold text-gray-400 tracking-wider uppercase">Registration Link</label>
              </div>
            </div>
            
            <div className="mt-3 flex items-center gap-1.5 sm:gap-2">
              <div className="flex-1 border border-gray-200 rounded-lg px-2 sm:px-3 py-1.5 bg-gray-50 flex items-center overflow-hidden">
                <Globe className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-400 mr-1.5 sm:mr-2 flex-shrink-0" />
                <span className="text-[10px] sm:text-[11px] text-gray-500 font-medium truncate inline-block">
                   {user?.clinic_id ? `${window.location.origin.replace(/^https?:\/\//, '')}/self-reg...` : 'URL missing'}
                </span>
              </div>
              <button 
                type="button"
                onClick={() => {
                  if (selfRegisterUrl) {
                    navigator.clipboard.writeText(selfRegisterUrl);
                    toast.success('Link copied!');
                  }
                }}
                className="px-2 py-1.5 border border-purple-200 text-purple-600 bg-purple-50 rounded-lg text-[10px] sm:text-[11px] font-bold hover:bg-purple-100 flex items-center gap-1 transition-colors shrink-0"
               >
                 Copy
              </button>
            </div>

            <label className="mt-2.5 flex items-center gap-2 text-[11px] font-semibold text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(formData.show_self_reg_qr_on_rx)}
                onChange={(e) => setFormData((prev) => ({ ...prev, show_self_reg_qr_on_rx: e.target.checked }))}
                className="w-3.5 h-3.5 rounded text-purple-600 border-gray-300 focus:ring-purple-500"
              />
              <span>Show QR on Prescription</span>
            </label>
          </div>
          
          <button
             type="button"
             onClick={() => {
                if (!selfRegisterUrl) return;
                const printWindow = window.open('', '_blank');
                const qrUrl = selfRegisterUrl;
                printWindow.document.write(`
                   <html>
                     <head>
                       <title>Registration QR - ${escapeHtml(formData.name)}</title>
                       <style>
                         @page { margin: 10mm; size: A4; }
                         body { 
                           margin: 40; padding: 0; 
                           display: flex; flex-direction: column; align-items: center; justify-content: center; 
                           height: 100vh; font-family: 'Segoe UI', Arial, sans-serif; 
                           background-color: white; color: black;
                           overflow: hidden;
                         }
                         .container { text-align: center; width: 90%; }
                         h1 { font-size: 3rem; margin: 0 0 5px 0; color: #4f46e5; font-weight: 800; text-transform: uppercase; letter-spacing: -1px; }
                         .hindi-msg { font-size: 1.8rem; margin-bottom: 20px; color: #6d28d9; font-weight: 700; }
                         .clinic-name { font-size: 1.6rem; margin-bottom: 5px; color: #1e293b; font-weight: 600; }
                         .qr-box { 
                           padding: 30px; border: 4px solid #4f46e5; border-radius: 40px; 
                           display: inline-block; margin: 20px 0;
                           background: #f5f3ff;
                         }
                         .footer-container { margin-top: 30px; border-top: 2px solid #e2e8f0; padding-top: 20px; width: 100%; }
                         .url { font-family: monospace; font-size: 1.4rem; margin-bottom: 10px; color: black; font-weight: bold; }
                         .brand { font-size: 1.2rem; font-weight: 800; color: black; letter-spacing: 1px; }
                         .powered-by { font-size: 1rem; color: black; opacity: 0.9; margin-top: 4px; font-weight: 600; }
                       </style>
                     </head>
                     <body>
                        <div class="container">
                          <h1>Scan to Register</h1>
                          <div class="hindi-msg">पंजीकरण के लिए स्कैन करें</div>
                          
                          <div class="clinic-name">Welcome to ${escapeHtml(formData.name || 'Our Clinic')}</div>
                          <div className="clinic-name-hindi">${escapeHtml(formData.name || 'क्लिनिक')} में आपका स्वागत है</div>

                          <div class="qr-box">
                            ${generateQrSvgString(qrUrl, 300, '#4f46e5', '#f5f3ff')}
                          </div>

                          <div class="footer-container">
                            <div class="url">${qrUrl.replace(/^https?:\/\//, '')}</div>
                            <div class="brand">MedBrainix</div>
                            <div class="powered-by">Powered by Doaguru</div>
                          </div>
                        </div>
                       <script>window.onload = function() { window.onafterprint = function(){ window.close(); }; setTimeout(window.print, 500); }</script>
                     </body>
                   </html>
                 `);
                printWindow.document.close();
             }}
             className="w-full mt-3 py-2 bg-indigo-500 text-white text-[10px] sm:text-xs font-bold rounded-xl hover:bg-indigo-600 transition shadow-sm flex items-center justify-center gap-2 flex-shrink-0"
          >
             <QrCode className="w-3.5 h-3.5" /> Print QR Display
          </button>
        </div>

        {/* TV Screen Portal */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex flex-col justify-between overflow-y-auto no-scrollbar h-full">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
              <div className="p-1.5 bg-brand-50 rounded-lg text-brand-500"><MonitorPlay className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
              TV Screen Portal
            </h3>
            
            <div className="flex gap-3 sm:gap-4 ">
              <div className="bg-brand-50 dark:bg-brand-900/30 p-2 sm:p-2.5 rounded-2xl border-2 border-dashed border-brand-200 dark:border-white/40 flex-shrink-0">
                <QRCode value={user?.clinic_id ? `${window.location.origin}/clinic-screen/${user.clinic_id}` : ''} size={60} sm:size={70} fgColor="#10b981" bgColor="transparent" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                 <p className="text-[10px] sm:text-[11px] text-gray-500 font-medium leading-tight mb-2">
                   Display waitlist on any smart TV in your waiting room.
                 </p>
                 <label className="block text-[8px] sm:text-[9px] font-bold text-gray-400 tracking-wider uppercase">TV Link</label>
              </div>
            </div>
            
            <div className="mt-3 flex items-center gap-2">
              <div className="flex-1 border border-gray-200 rounded-lg px-2 sm:px-3 py-1 bg-gray-50 flex items-center overflow-hidden">
                <MonitorPlay className="w-3 h-3 text-gray-400 mr-2 flex-shrink-0" />
                <span className="text-[clamp(9px,1.2vh,11px)] text-gray-500 font-medium truncate inline-block">
                  {user?.clinic_id ? `${window.location.origin}/clinic-screen/${user.clinic_id}` : 'URL not available'}
                </span>
              </div>
              <button 
                type="button"
                onClick={() => {
                  if(user?.clinic_id) {
                    navigator.clipboard.writeText(`${window.location.origin}/clinic-screen/${user.clinic_id}`);
                    toast.success('Link copied!');
                  }
                }}
                className="px-3 py-1.5 border border-brand-200 text-brand-600 bg-brand-50 rounded-lg text-[11px] font-bold hover:bg-brand-100 flex items-center gap-1 transition-colors"
               >
                 Copy
              </button>
            </div>
          </div>
          
          <button
             type="button"
             onClick={() => {
               if(user?.clinic_id) window.open(`/clinic-screen/${user.clinic_id}`, '_blank');
             }}
             className="w-full mt-3 py-2 bg-slate-800 text-white text-[10px] sm:text-xs font-bold rounded-xl hover:bg-slate-900 transition shadow-sm flex items-center justify-center gap-2 flex-shrink-0"
          >
             <MonitorPlay className="w-3.5 h-3.5" /> Open Screen Portal
          </button>
        </div>

        {/* Patient Waiting Portal */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex flex-col justify-between overflow-y-auto no-scrollbar h-full">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
              <div className="p-1.5 bg-blue-50 rounded-lg text-blue-500"><Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
              Patient Waiting Portal
            </h3>
            
            <div className="flex gap-3 sm:gap-4">
              <div className="bg-blue-50 dark:bg-blue-900/30 p-2 sm:p-2.5 rounded-2xl border-2 border-dashed border-blue-200 dark:border-white/40 flex-shrink-0">
                <QRCode value={waitingPortalUrl} size={60} sm:size={70} fgColor="#3b82f6" bgColor="transparent" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                 <p className="text-[10px] sm:text-[11px] text-gray-500 font-medium leading-tight mb-2">
                   Live queue track for patients to see their position from their phones.
                 </p>
                 <label className="block text-[8px] sm:text-[9px] font-bold text-gray-400 tracking-wider uppercase">Waiting Link</label>
              </div>
            </div>
            
            <div className="mt-3 flex items-center gap-2">
              <div className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 bg-gray-50 flex items-center overflow-hidden">
                <Globe className="w-3.5 h-3.5 text-gray-400 mr-2 flex-shrink-0" />
                <span className="text-[clamp(10px,1.3vh,12.5px)] text-gray-500 font-medium truncate inline-block">
                  {user?.clinic_id ? `${window.location.origin.replace(/^https?:\/\//, '')}/waiting/${user.clinic_id}` : `${window.location.origin.replace(/^https?:\/\//, '')}/waiting`}
                </span>
              </div>
              <button 
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(waitingPortalUrl);
                  toast.success('Link copied!');
                }}
                className="px-3 py-1.5 border border-blue-200 text-blue-600 bg-blue-50 rounded-lg text-[clamp(10px,1.3vh,12.5px)] font-bold hover:bg-blue-100 flex items-center gap-1 transition-colors"
               >
                 Copy
              </button>
            </div>
          </div>
          
          <button
             type="button"
             onClick={() => {
               const printWindow = window.open('', '_blank');
               const qrUrl = waitingPortalUrl;
               printWindow.document.write(`
                   <html>
                     <head>
                       <title>Waiting Room QR - ${escapeHtml(formData.name)}</title>
                       <style>
                         @page { margin: 10mm; size: A4; }
                         body { 
                           margin: 0; padding: 0; 
                           display: flex; flex-direction: column; align-items: center; justify-content: center; 
                           height: 100vh; font-family: 'Segoe UI', Arial, sans-serif; 
                           background-color: white; color: black;
                           overflow: hidden;
                         }
                         .container { text-align: center; width: 90%; }
                         h1 { font-size: 2.8rem; margin: 0 0 5px 0; color: #2563eb; font-weight: 800; text-transform: uppercase; letter-spacing: -1px; }
                         .hindi-msg { font-size: 1.6rem; margin-bottom: 20px; color: #0369a1; font-weight: 700; }
                         .clinic-info { font-size: 1.4rem; margin-bottom: 5px; color: #1e293b; font-weight: 600; }
                         .qr-box { 
                           padding: 30px; border: 4px solid #2563eb; border-radius: 40px; 
                           display: inline-block; margin: 20px 0;
                           background: #f0f9ff;
                         }
                         .footer-container { margin-top: 30px; border-top: 2px solid #e2e8f0; padding-top: 20px; width: 100%; }
                         .url { font-family: monospace; font-size: 1.4rem; margin-bottom: 10px; color: black; font-weight: bold; }
                         .brand { font-size: 1.2rem; font-weight: 800; color: black; letter-spacing: 1px; }
                         .powered-by { font-size: 1rem; color: black; opacity: 0.9; margin-top: 4px; font-weight: 600; }
                       </style>
                     </head>
                     <body>
                        <div class="container">
                          <h1>Patient Waiting Room</h1>
                          <div class="hindi-msg">मरीज प्रतीक्षा कक्ष</div>
                          
                          <div class="clinic-info">Live Queue Tracking at ${escapeHtml(formData.name || 'Our Clinic')}</div>
                          <div class="clinic-info-hindi">${escapeHtml(formData.name || 'क्लिनिक')} में अपनी लाइव कतार स्थिति देखें</div>

                          <div class="qr-box">
                            ${generateQrSvgString(qrUrl, 300, '#2563eb', '#f0f9ff')}
                          </div>

                          <div class="footer-container">
                            <div class="url">${qrUrl.replace(/^https?:\/\//, '')}</div>
                            <div class="brand">MedBrainix</div>
                            <div class="powered-by">Powered by Doaguru</div>
                          </div>
                        </div>
                       <script>window.onload = function() { window.onafterprint = function(){ window.close(); }; setTimeout(window.print, 500); }</script>
                     </body>
                   </html>
                 `);
               printWindow.document.close();
             }}
             className="w-full mt-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition shadow-sm flex items-center justify-center gap-2 flex-shrink-0"
          >
             <QrCode className="w-3.5 h-3.5" /> Print Waiting Portal
          </button>
        </div>

        {/* Previous Patient Portal */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100 flex flex-col justify-between overflow-y-auto no-scrollbar h-full">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
              <div className="p-1.5 bg-amber-50 rounded-lg text-amber-600"><ClipboardList className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
              Previous Patient Portal
            </h3>

            <div className="flex gap-3 sm:gap-4">
              <div className="bg-amber-50 p-2 sm:p-2.5 rounded-2xl border-2 border-dashed border-amber-200 flex-shrink-0 flex items-center justify-center w-16 h-16">
                <ClipboardList className="w-8 h-8 text-amber-400" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                <p className="text-[10px] sm:text-[11px] text-gray-500 font-medium leading-tight mb-2">
                  Register historical patients with full past medical records &amp; reports.
                </p>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 border border-amber-200 rounded-full text-[9px] font-bold text-amber-700 w-fit">
                  Staff Only
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-1.5 sm:gap-2">
              <div className="flex-1 border border-gray-200 rounded-lg px-2 sm:px-3 py-1.5 bg-gray-50 flex items-center overflow-hidden">
                <Globe className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-400 mr-1.5 sm:mr-2 flex-shrink-0" />
                <span className="text-[10px] sm:text-[11px] text-gray-500 font-medium truncate inline-block">
                  {window.location.origin.replace(/^https?:\/\//, '')}/previous-patient-register
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/previous-patient-register`);
                  toast.success('Link copied!');
                }}
                className="px-2 py-1.5 border border-amber-200 text-amber-700 bg-amber-50 rounded-lg text-[10px] sm:text-[11px] font-bold hover:bg-amber-100 flex items-center gap-1 transition-colors shrink-0"
              >
                Copy
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.open('/previous-patient-register', '_blank')}
            className="w-full mt-3 py-2 bg-amber-500 text-white text-[10px] sm:text-xs font-bold rounded-xl hover:bg-amber-600 transition shadow-sm flex items-center justify-center gap-2 flex-shrink-0"
          >
            <ClipboardList className="w-3.5 h-3.5" /> Open Portal
          </button>
        </div>

        {/* Patient History Portal */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-emerald-100 flex flex-col justify-between overflow-y-auto no-scrollbar h-full">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
              <div className="p-1.5 bg-emerald-50 rounded-lg text-emerald-600"><QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4" /></div>
              Patient History Portal
            </h3>

            <div className="flex gap-3 sm:gap-4">
              <div className="bg-emerald-50 dark:bg-emerald-900/30 p-2 sm:p-2.5 rounded-2xl border-2 border-dashed border-emerald-200 dark:border-white/40 flex-shrink-0">
                <QRCode value={historyPortalUrl} size={60} sm:size={70} fgColor="#059669" bgColor="transparent" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                <p className="text-[clamp(10px,1.3vh,12px)] text-gray-500 font-medium leading-tight mb-2">
                  Patients can scan to view their visit history, tests, &amp; prescriptions via OTP or password.
                </p>
                <label className="block text-[clamp(8.5px,1.1vh,10.5px)] font-bold text-gray-400 tracking-wider uppercase">Portal Link</label>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-1.5 sm:gap-2">
              <div className="flex-1 border border-gray-200 rounded-lg px-2 sm:px-3 py-1.5 bg-gray-50 flex items-center overflow-hidden">
                <Globe className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-400 mr-1.5 sm:mr-2 flex-shrink-0" />
                <span className="text-[10px] sm:text-[11px] text-gray-500 font-medium truncate inline-block">
                  {user?.clinic_id ? `${window.location.origin.replace(/^https?:\/\//, '')}/patient-portal/${user.clinic_id}` : 'URL missing'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (historyPortalUrl) {
                    navigator.clipboard.writeText(historyPortalUrl);
                    toast.success('History Portal link copied!');
                  }
                }}
                className="px-2 py-1.5 border border-emerald-200 text-emerald-700 bg-emerald-50 rounded-lg text-[10px] sm:text-[11px] font-bold hover:bg-emerald-100 flex items-center gap-1 transition-colors shrink-0"
              >
                Copy
              </button>
            </div>

            <label className="mt-2.5 flex items-center gap-2 text-[11px] font-semibold text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(formData.show_history_portal_qr_on_rx)}
                onChange={(e) => setFormData((prev) => ({ ...prev, show_history_portal_qr_on_rx: e.target.checked }))}
                className="w-3.5 h-3.5 rounded text-emerald-600 border-gray-300 focus:ring-emerald-500"
              />
              <span>Show QR on Prescription</span>
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!historyPortalUrl) return;
              const printWindow = window.open('', '_blank');
              const qrUrl = historyPortalUrl;
              printWindow.document.write(`
                <html>
                  <head>
                    <title>Patient History Portal QR - ${escapeHtml(formData.name)}</title>
                    <style>
                      @page { margin: 10mm; size: A4; }
                      body { margin: 40; padding: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: 'Segoe UI', Arial, sans-serif; background: white; color: black; overflow: hidden; }
                      .container { text-align: center; width: 90%; }
                      h1 { font-size: 2.6rem; margin: 0 0 6px 0; color: #059669; font-weight: 800; text-transform: uppercase; }
                      .hindi-msg { font-size: 1.6rem; margin-bottom: 18px; color: #047857; font-weight: 700; }
                      .clinic-name { font-size: 1.5rem; margin-bottom: 5px; color: #1e293b; font-weight: 600; }
                      .qr-box { padding: 30px; border: 4px solid #059669; border-radius: 40px; display: inline-block; margin: 20px 0; background: #ecfdf5; }
                      .footer-container { margin-top: 30px; border-top: 2px solid #e2e8f0; padding-top: 20px; width: 100%; }
                      .url { font-family: monospace; font-size: 1.3rem; margin-bottom: 10px; color: black; font-weight: bold; }
                      .brand { font-size: 1.2rem; font-weight: 800; color: black; }
                    </style>
                  </head>
                  <body>
                    <div class="container">
                      <h1>Patient History Portal</h1>
                      <div class="hindi-msg">अपनी विज़िट और पर्चे की हिस्ट्री देखें</div>
                      <div class="clinic-name">${escapeHtml(formData.name || 'Our Clinic')}</div>
                      <div class="qr-box">
                        ${generateQrSvgString(qrUrl, 300, '#059669', '#ecfdf5')}
                      </div>
                      <div class="footer-container">
                        <div class="url">${qrUrl.replace(/^https?:\/\//, '')}</div>
                        <div class="brand">MedBrainix</div>
                      </div>
                    </div>
                    <script>window.onload = function() { window.onafterprint = function(){ window.close(); }; setTimeout(window.print, 500); }</script>
                  </body>
                </html>
              `);
              printWindow.document.close();
            }}
            className="w-full mt-3 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 transition shadow-sm flex items-center justify-center gap-2 flex-shrink-0"
          >
            <QrCode className="w-3.5 h-3.5" /> Print History QR
          </button>
        </div>

          </div>{/* end portals sub-grid */}
        </div>{/* end col-span-12 portals wrapper */}

        {/* ROW 3: Prescription Images */}
        <div className="col-span-12 bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex flex-col h-auto">
          <h3 className="text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
            <div className="p-1.5 bg-indigo-50 rounded-lg text-indigo-500"><ImagePlus className="w-4 h-4" /></div>
            Prescription Header & Footer
          </h3>

          <div className="mb-4 bg-gray-50 border border-gray-200 rounded-xl p-3">
            <label className="block text-[clamp(9px,1.2vh,11px)] font-bold text-gray-500 mb-1 tracking-wider uppercase">Default Prescription Template</label>
            <p className="text-[10px] text-gray-500 mb-2 font-medium">Select which layout to use as the default across your clinic when printing prescriptions.</p>
            <select
              name="prescription_template"
              value={formData.prescription_template}
              onChange={handleChange}
              className="w-full sm:w-1/2 border border-gray-200 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 text-[clamp(11px,1.6vh,14px)] focus:ring-2 focus:ring-indigo-500 outline-none font-medium bg-white"
            >
              <option value="PrintPrescription">Default (Header &amp; Footer)</option>
              <option value="PrintPrescriptionNoFooter">Header Only (No Footer)</option>
              <option value="PrintPrescriptionNoHeader">Footer Only (No Header)</option>
              <option value="PrintPrescriptionNoHeaderNoFooter">Blank Letterhead (No Header &amp; No Footer)</option>
              <option value="PrintPrescriptionOnlyBigHeader">Only Big Header (Custom)</option>
              <option value="PrintPrescriptionSidebarLayout">Sidebar Specialties Layout (Left Points + Right Rx)</option>
              <option value="PrintPrescriptionPreprintedSidebar">Pre-printed Pad (Sidebar Left/Right + Custom Spacing)</option>
            </select>
          </div>

          {/* Universal Header & Footer Spacing / Dimensions (mm) — Available for ALL Templates */}
          <div className="mb-4 bg-teal-50/50 border border-teal-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-base">📐</span>
              <div>
                <label className="block text-[clamp(10px,1.3vh,12px)] font-bold text-teal-800 tracking-wider uppercase">
                  Top Header &amp; Bottom Footer Blank Space (mm)
                </label>
                <p className="text-[11px] text-gray-500 font-medium">
                  Sets exact millimeter space for header &amp; footer across all prescription templates. Auto-calculate from your uploaded images or enter custom mm for physical stationery alignment.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl pt-1">
              {/* Top Header Blank Height */}
              <div className="bg-white p-3 rounded-xl border border-teal-100 shadow-2xs">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-gray-700">
                    Top Header Blank Space (mm)
                  </label>
                  {headerPreview && (
                    <button
                      type="button"
                      onClick={async () => {
                        const mm = await calculateHeightMmFromImageUrl(headerPreview);
                        if (mm) {
                          setFormData(prev => ({ ...prev, preprinted_header_height: mm }));
                          toast.success(`Header space auto-calculated: ${mm}mm`, { icon: '📐' });
                        } else {
                          toast.error('Could not detect header image size');
                        }
                      }}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold hover:underline cursor-pointer"
                      title="Calculate exact mm based on current header image"
                    >
                      ⚡ Auto-calculate from Image
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-gray-500 mb-1.5">Auto-calculated from Header Image (or set custom mm).</p>
                <div className="relative">
                  <input
                    type="number"
                    name="preprinted_header_height"
                    value={formData.preprinted_header_height ?? 56}
                    onChange={handleChange}
                    min="0"
                    max="150"
                    step="1"
                    className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-400 outline-none font-medium bg-white pr-10"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">mm</span>
                </div>
              </div>

              {/* Bottom Footer Blank Height */}
              <div className="bg-white p-3 rounded-xl border border-teal-100 shadow-2xs">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-gray-700">
                    Bottom Footer Blank Space (mm)
                  </label>
                  {footerPreview && (
                    <button
                      type="button"
                      onClick={async () => {
                        const mm = await calculateHeightMmFromImageUrl(footerPreview);
                        if (mm) {
                          setFormData(prev => ({ ...prev, preprinted_footer_height: mm }));
                          toast.success(`Footer space auto-calculated: ${mm}mm`, { icon: '📐' });
                        } else {
                          toast.error('Could not detect footer image size');
                        }
                      }}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold hover:underline cursor-pointer"
                      title="Calculate exact mm based on current footer image"
                    >
                      ⚡ Auto-calculate from Image
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-gray-500 mb-1.5">Auto-calculated from Footer Image (or set custom mm).</p>
                <div className="relative">
                  <input
                    type="number"
                    name="preprinted_footer_height"
                    value={formData.preprinted_footer_height ?? 30}
                    onChange={handleChange}
                    min="0"
                    max="100"
                    step="1"
                    className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-400 outline-none font-medium bg-white pr-10"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">mm</span>
                </div>
              </div>
            </div>
          </div>

          {formData.prescription_template === 'PrintPrescriptionPreprintedSidebar' && (
            <div className="mb-4 bg-teal-50/40 border border-teal-200 rounded-xl p-4 space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-base">📄</span>
                <div>
                  <label className="block text-[clamp(10px,1.3vh,12px)] font-bold text-teal-800 tracking-wider uppercase">Pre-printed Pad Stationary Settings</label>
                  <p className="text-[11px] text-gray-500 font-medium">For physical letterheads with pre-printed sidebars, headers &amp; footers. The software leaves the chosen areas completely blank so your content prints cleanly without overlap.</p>
                </div>
              </div>

              {/* Sidebar Position Radio / Segmented Button */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wide">Pre-printed Sidebar Position</label>
                <p className="text-[11px] text-gray-500 mb-2.5">Select which side of your physical letterhead has the pre-printed sidebar. The software will leave 27% empty space on that side and print the prescription on the opposite side.</p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                  {/* Left Sidebar Option */}
                  <div
                    onClick={() => setFormData(prev => ({ ...prev, preprinted_sidebar_position: 'left' }))}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                      formData.preprinted_sidebar_position === 'left'
                        ? 'border-indigo-600 bg-white shadow-sm ring-2 ring-indigo-100'
                        : 'border-gray-200 bg-white/70 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="preprinted_sidebar_position"
                      value="left"
                      checked={formData.preprinted_sidebar_position === 'left'}
                      onChange={() => {}}
                      className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-gray-900 block">Left Sidebar Space (Print on Right)</span>
                      <span className="text-[11px] text-gray-500 mt-0.5 block leading-normal">
                        Pre-printed pad has sidebar on the <b>Left</b>. Content prints in the 73% right column.
                      </span>
                    </div>
                  </div>

                  {/* Right Sidebar Option */}
                  <div
                    onClick={() => setFormData(prev => ({ ...prev, preprinted_sidebar_position: 'right' }))}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                      formData.preprinted_sidebar_position === 'right'
                        ? 'border-indigo-600 bg-white shadow-sm ring-2 ring-indigo-100'
                        : 'border-gray-200 bg-white/70 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="preprinted_sidebar_position"
                      value="right"
                      checked={formData.preprinted_sidebar_position === 'right'}
                      onChange={() => {}}
                      className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-gray-900 block">Right Sidebar Space (Print on Left)</span>
                      <span className="text-[11px] text-gray-500 mt-0.5 block leading-normal">
                        Pre-printed pad has sidebar on the <b>Right</b>. Content prints in the 73% left column.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {formData.prescription_template === 'PrintPrescriptionSidebarLayout' && (
            <div className="mb-4 bg-indigo-50/40 border border-indigo-200 rounded-xl p-3">
              <label className="block text-[clamp(9px,1.2vh,11px)] font-bold text-indigo-700 mb-1 tracking-wider uppercase">Sidebar Layout — Custom Settings</label>
              <p className="text-[10px] text-gray-500 mb-3 font-medium">The sidebar heading and bullet points will appear on the left column of your prescription.</p>

              {/* Sidebar Heading */}
              <div className="mb-3">
                <label className="block text-xs font-semibold text-gray-600 mb-1">Sidebar Heading</label>
                <input
                  type="text"
                  name="sidebar_heading"
                  value={formData.sidebar_heading}
                  onChange={handleChange}
                  placeholder="e.g. उपचार, Specialties, Services"
                  className="w-full sm:w-2/3 border border-indigo-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-400 outline-none font-medium bg-white"
                />
              </div>

              {/* Bullet Points Manager */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold text-gray-600">Bullet Points ({formData.sidebar_points.length})</label>
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({
                      ...prev,
                      sidebar_points: ['General Medicine', 'Pediatrics', 'Gynecology', 'Orthopedics', 'ENT', 'Skin & Hair', 'Eye Care', 'Dental', 'Diabetes Care', 'Cardiology', 'Neurology', 'Urology', 'Gastroenterology', 'Pulmonology', 'Psychiatry', 'Physiotherapy', 'Nutrition & Diet', 'Pathology', 'Radiology']
                    }))}
                    className="text-[10px] px-2 py-0.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-600 font-bold rounded-lg transition"
                  >
                    Pre-fill Defaults
                  </button>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {formData.sidebar_points.map((point, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-indigo-400 font-bold text-sm">•</span>
                      <input
                        type="text"
                        value={point}
                        onChange={e => handleSidebarPointChange(idx, e.target.value)}
                        placeholder={`Point ${idx + 1}`}
                        className="flex-1 border border-gray-200 rounded-lg px-2 py-1 text-xs focus:ring-2 focus:ring-indigo-400 outline-none bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveSidebarPoint(idx)}
                        className="text-red-400 hover:text-red-600 font-bold text-sm px-1 flex-shrink-0"
                        title="Remove"
                      >✕</button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleAddSidebarPoint}
                  className="mt-2 px-3 py-1 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 text-xs font-bold rounded-lg transition"
                >
                  + Add Point
                </button>
              </div>
            </div>
          )}


          {/* Prescription Theme & Color Scheme */}
          <div className="mb-4 bg-gradient-to-br from-indigo-50/70 via-blue-50/40 to-purple-50/40 border border-indigo-100 rounded-2xl p-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2.5 border-b border-indigo-100/80">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-indigo-600 text-white rounded-lg shadow-xs">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-gray-800 tracking-wide uppercase">Prescription Color Theme &amp; Accents</h4>
                  <p className="text-[11px] text-gray-500 font-medium">Customize primary and secondary colors across all prescription layouts and PDF exports.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, primary_color: '#2b6cb0', secondary_color: '#2d3748' }))}
                className="self-start sm:self-auto flex items-center gap-1.5 text-[11px] px-2.5 py-1 bg-white hover:bg-indigo-50 text-indigo-700 font-bold rounded-lg border border-indigo-200 transition shadow-xs"
              >
                <RotateCcw className="w-3 h-3" /> Reset Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Primary Color Card */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full inline-block shadow-xs" style={{ backgroundColor: formData.primary_color || '#2b6cb0' }}></span>
                      Primary Color (Headings &amp; Lines)
                    </span>
                    <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 uppercase">
                      {formData.primary_color || '#2b6cb0'}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mb-2.5 leading-snug">
                    Controls Clinic Name, Section Titles, Lines/Borders, Table Headers, Rx symbol (℞), and Sidebar Bullets.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      name="primary_color"
                      value={formData.primary_color || '#2b6cb0'}
                      onChange={handleChange}
                      className="w-10 h-8 rounded-lg cursor-pointer border border-gray-300 p-0.5 bg-white flex-shrink-0"
                    />
                    <input
                      type="text"
                      name="primary_color"
                      value={formData.primary_color || '#2b6cb0'}
                      onChange={handleChange}
                      placeholder="#2b6cb0"
                      maxLength={7}
                      className="flex-1 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-indigo-400 outline-none bg-white"
                    />
                  </div>

                  {/* Presets */}
                  <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mr-1">Presets:</span>
                    {[
                      { name: 'Medical Blue', color: '#2b6cb0' },
                      { name: 'Navy Blue', color: '#1e3a8a' },
                      { name: 'Teal Green', color: '#0d9488' },
                      { name: 'Emerald', color: '#047857' },
                      { name: 'Crimson Red', color: '#b91c1c' },
                      { name: 'Royal Purple', color: '#6d28d9' },
                      { name: 'Slate Gray', color: '#334155' }
                    ].map(p => (
                      <button
                        key={p.color}
                        type="button"
                        title={p.name}
                        onClick={() => setFormData(prev => ({ ...prev, primary_color: p.color }))}
                        style={{ backgroundColor: p.color }}
                        className={`w-5 h-5 rounded-full border transition-transform ${formData.primary_color?.toLowerCase() === p.color.toLowerCase() ? 'ring-2 ring-offset-1 ring-indigo-500 scale-110 border-white' : 'border-gray-300 hover:scale-110'}`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Secondary Color Card */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full inline-block shadow-xs" style={{ backgroundColor: formData.secondary_color || '#2d3748' }}></span>
                      Secondary Color (Text &amp; Details)
                    </span>
                    <span className="text-[11px] font-mono font-bold text-gray-700 bg-gray-100 px-2 py-0.5 rounded border border-gray-200 uppercase">
                      {formData.secondary_color || '#2d3748'}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mb-2.5 leading-snug">
                    Controls Prescription Body Text, Patient Info, Medicines list, Tests, Advice, Follow-up, and Doctor Signature details.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      name="secondary_color"
                      value={formData.secondary_color || '#2d3748'}
                      onChange={handleChange}
                      className="w-10 h-8 rounded-lg cursor-pointer border border-gray-300 p-0.5 bg-white flex-shrink-0"
                    />
                    <input
                      type="text"
                      name="secondary_color"
                      value={formData.secondary_color || '#2d3748'}
                      onChange={handleChange}
                      placeholder="#2d3748"
                      maxLength={7}
                      className="flex-1 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-indigo-400 outline-none bg-white"
                    />
                  </div>

                  {/* Presets */}
                  <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mr-1">Presets:</span>
                    {[
                      { name: 'Dark Slate', color: '#2d3748' },
                      { name: 'Pure Black', color: '#111827' },
                      { name: 'Navy Charcoal', color: '#1e293b' },
                      { name: 'Dark Gray', color: '#374151' },
                      { name: 'Muted Brown', color: '#44403c' }
                    ].map(p => (
                      <button
                        key={p.color}
                        type="button"
                        title={p.name}
                        onClick={() => setFormData(prev => ({ ...prev, secondary_color: p.color }))}
                        style={{ backgroundColor: p.color }}
                        className={`w-5 h-5 rounded-full border transition-transform ${formData.secondary_color?.toLowerCase() === p.color.toLowerCase() ? 'ring-2 ring-offset-1 ring-indigo-500 scale-110 border-white' : 'border-gray-300 hover:scale-110'}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Live Mini Preview Bar */}
            <div className="mt-3 p-3 bg-white rounded-xl border border-indigo-100/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Live Preview:</span>
                <div
                  className="font-bold px-2.5 py-1 rounded-md text-xs border-l-[3px] shadow-2xs"
                  style={{
                    color: formData.primary_color || '#2b6cb0',
                    borderColor: formData.primary_color || '#2b6cb0',
                    backgroundColor: `${formData.primary_color || '#2b6cb0'}14`
                  }}
                >
                  ℞ RX - MEDICATIONS
                </div>
                <div
                  className="font-semibold text-xs flex items-center gap-2"
                  style={{ color: formData.secondary_color || '#2d3748' }}
                >
                  <span>Paracetamol 500mg (1 Tab - TDS)</span>
                  <span className="text-[10px] opacity-75">· 5 Days</span>
                </div>
              </div>
              <span className="text-[10px] text-gray-400 italic">Click &quot;Save Changes&quot; to apply across all prescription prints.</span>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-4 w-4 text-purple-600" />
              <div className="flex-1">
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-800">Medicine Timing Options</h4>
                <p className="mt-1 text-[11px] text-gray-500">Choose which time-of-day checkboxes doctors can use. Frequency codes follow this order.</p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  {[
                    { key: 'morning', label: 'Morning' },
                    { key: 'afternoon', label: 'Afternoon' },
                    { key: 'evening', label: 'Evening' },
                    { key: 'night', label: 'Night' },
                  ].map(({ key, label }) => {
                    const selected = formData.prescription_timing_slots || [];
                    const checked = selected.includes(key);
                    return (
                      <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setFormData(prev => {
                            const current = prev.prescription_timing_slots || [];
                            const next = checked ? current.filter(slot => slot !== key) : [...current, key];
                            if (!next.length) {
                              toast.error('At least one timing option is required');
                              return prev;
                            }
                            return { ...prev, prescription_timing_slots: ['morning', 'afternoon', 'evening', 'night'].filter(slot => next.includes(slot)) };
                          })}
                          className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10px] text-gray-400">Selected: {(formData.prescription_timing_slots || []).length} options</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Header Box */}
            <div className="border border-gray-200 rounded-xl p-3 flex flex-col">
               <div className="flex items-center justify-between mb-2">
                 <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">Prescription Header Image</label>
                 <span className="text-[10px] font-bold px-1.5 py-0.5 bg-teal-50 text-teal-700 rounded border border-teal-200">{formData.preprinted_header_height ?? 56} mm</span>
               </div>
               <div 
                  onClick={() => headerInputRef.current?.click()}
                  className="w-full h-[120px] border-2 border-dashed border-indigo-200 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/50 transition-all group overflow-hidden bg-white relative"
               >
                  {headerPreview ? (
                    <img src={headerPreview} alt="Header" className="w-full h-full object-contain p-1" />
                  ) : (
                    <div className="text-center p-2">
                      <div className="w-8 h-8 bg-indigo-500 rounded-full flex items-center justify-center mx-auto mb-2 text-white">
                        <Upload className="w-4 h-4" />
                      </div>
                      <p className="text-xs text-indigo-600 font-bold">Upload Header</p>
                    </div>
                  )}
               </div>
               <input ref={headerInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleHeaderChange} className="hidden" />
               <p className="text-[10px] text-gray-400 mt-2 font-medium">Recommended: 1200 × 280 px (Ratio ~4:1) under 2MB</p>
            </div>

            {/* Footer Box */}
            <div className="border border-gray-200 rounded-xl p-3 flex flex-col">
               <div className="flex items-center justify-between mb-2">
                 <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">Prescription Footer Image</label>
                 <span className="text-[10px] font-bold px-1.5 py-0.5 bg-teal-50 text-teal-700 rounded border border-teal-200">{formData.preprinted_footer_height ?? 30} mm</span>
               </div>
               <div 
                  onClick={() => footerInputRef.current?.click()}
                  className="w-full h-[120px] border-2 border-dashed border-indigo-200 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/50 transition-all group overflow-hidden bg-white relative"
               >
                  {footerPreview ? (
                    <img src={footerPreview} alt="Footer" className="w-full h-full object-contain p-1" />
                  ) : (
                    <div className="text-center p-2">
                      <div className="w-8 h-8 bg-indigo-500 rounded-full flex items-center justify-center mx-auto mb-2 text-white">
                        <Upload className="w-4 h-4" />
                      </div>
                      <p className="text-xs text-indigo-600 font-bold">Upload Footer</p>
                    </div>
                  )}
               </div>
               <input ref={footerInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFooterChange} className="hidden" />
               <p className="text-[10px] text-gray-400 mt-2 font-medium">Recommended: 1200 × 180 px (Ratio 6:1) under 2MB</p>
            </div>

            {/* Watermark Box */}
            <div className="border border-gray-200 rounded-xl p-3 flex flex-col">
               <label className="block text-xs font-bold text-gray-600 mb-2 uppercase tracking-wider">Rx Watermark (Logo Only)</label>
               <div 
                  onClick={() => watermarkInputRef.current?.click()}
                  className="w-full h-[120px] border-2 border-dashed border-indigo-200 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/50 transition-all group overflow-hidden bg-white relative"
               >
                  {watermarkPreview ? (
                    <img src={watermarkPreview} alt="Watermark" className="w-full h-full object-contain p-2" />
                  ) : (
                    <div className="text-center p-2">
                      <div className="w-8 h-8 bg-indigo-500 rounded-full flex items-center justify-center mx-auto mb-2 text-white">
                        <Upload className="w-4 h-4" />
                      </div>
                      <p className="text-xs text-indigo-600 font-bold">Upload Watermark</p>
                      <p className="text-[9px] text-gray-400 font-medium mt-0.5">Icon only, no text</p>
                    </div>
                  )}
               </div>
               <input ref={watermarkInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleWatermarkChange} className="hidden" />
               <p className="text-[10px] text-gray-400 mt-2 font-medium">Square icon emblem (transparent PNG) for prescription body under 2MB</p>
            </div>

          </div>
        </div>

        {/* ROW 4: Bill Print Settings (Separate from Prescription Images; no footer/watermark) */}
        <div className="col-span-12 bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-gray-100 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                <div className="p-1.5 bg-emerald-50 rounded-lg text-emerald-600">
                  <Receipt className="w-4 h-4" />
                </div>
                Bill Print Settings
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5 font-medium">
                Configure billing receipt header independently of prescription templates (no footer or watermark).
              </p>
            </div>
            {!isAdmin && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 text-gray-500 text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" /> Admin only
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Default Mode Selector + Top Space */}
            <div className="lg:col-span-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
                  Default Bill Print Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setFormData((prev) => ({ ...prev, bill_header_mode: 'with_header' }))}
                    className={`text-left p-3 rounded-xl border-2 transition-all ${
                      formData.bill_header_mode === 'with_header'
                        ? 'border-emerald-600 bg-emerald-50/60'
                        : 'border-gray-200 bg-gray-50/50 hover:border-gray-300'
                    } ${!isAdmin ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <p className="text-xs font-bold text-gray-900">With Header</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Prints Bill Header image (or clinic text fallback).
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setFormData((prev) => ({ ...prev, bill_header_mode: 'without_header' }))}
                    className={`text-left p-3 rounded-xl border-2 transition-all ${
                      formData.bill_header_mode === 'without_header'
                        ? 'border-emerald-600 bg-emerald-50/60'
                        : 'border-gray-200 bg-gray-50/50 hover:border-gray-300'
                    } ${!isAdmin ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <p className="text-xs font-bold text-gray-900">Without Header</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Blank top space for pre-printed letterhead.
                    </p>
                  </button>
                </div>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Top Space for Without Header Mode (mm)
                </label>
                <p className="text-[10px] text-gray-500 mb-2">
                  Blank vertical gap left at the top when printing on pre-printed stationery (default 40 mm if blank, 0–150 mm).
                </p>
                <div className="relative max-w-[200px]">
                  <input
                    type="number"
                    name="bill_header_height"
                    disabled={!isAdmin}
                    value={formData.bill_header_height}
                    onChange={handleChange}
                    min="0"
                    max="150"
                    step="1"
                    placeholder="40"
                    className="w-full border border-gray-200 rounded-lg px-3 py-1.5 pr-10 text-sm focus:ring-2 focus:ring-emerald-400 outline-none font-medium bg-white disabled:bg-gray-100"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                    mm
                  </span>
                </div>
              </div>
            </div>

            {/* Bill Header Image Upload / Preview / Remove */}
            <div className="lg:col-span-7 border border-gray-200 rounded-xl p-3.5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Bill Header Image
                </label>
                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => billHeaderInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {billHeaderPreview ? 'Replace Header' : 'Upload Header'}
                    </button>
                    {billHeaderPreview && (
                      <button
                        type="button"
                        onClick={handleRemoveBillHeader}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div
                onClick={() => isAdmin && billHeaderInputRef.current?.click()}
                className={`w-full h-[130px] border-2 border-dashed border-emerald-200 rounded-xl flex flex-col items-center justify-center overflow-hidden bg-gray-50/50 relative ${
                  isAdmin ? 'cursor-pointer hover:border-emerald-400 hover:bg-emerald-50/40' : 'opacity-70 cursor-not-allowed'
                }`}
              >
                {billHeaderPreview && !billHeaderImgError ? (
                  <img
                    src={billHeaderPreview}
                    alt="Bill Header Preview"
                    className="w-full h-full object-contain p-1.5"
                    onError={() => setBillHeaderImgError(true)}
                  />
                ) : (
                  <div className="text-center p-3">
                    <div className="w-8 h-8 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-2 text-white">
                      <Upload className="w-4 h-4" />
                    </div>
                    <p className="text-xs text-emerald-700 font-bold">
                      {removeBillHeader ? 'Header will be removed on Save' : 'Upload Bill Header Image'}
                    </p>
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      JPG, PNG, or WEBP under 5MB
                    </p>
                  </div>
                )}
              </div>

              <input
                ref={billHeaderInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleBillHeaderChange}
                className="hidden"
              />

              <p className="text-[10px] text-gray-500 mt-2 font-medium">
                Hint: Best results with wide A4 width &amp; compact height (e.g. 2480 &times; 400 px). Click &quot;Save Changes&quot; above to apply.
              </p>
            </div>
          </div>
        </div>

        {/* ROW 5: Notification Settings */}
        <div className="col-span-12 w-full min-w-0 bg-white dark:bg-gray-800 rounded-2xl p-4 sm:p-5 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                <div className="p-1.5 bg-blue-50 dark:bg-blue-900/30 rounded-lg text-blue-600 dark:text-blue-400">
                  <Bell className="w-4 h-4" />
                </div>
                Notification Settings
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 font-medium">
                Control automated email and WhatsApp notifications for this clinic.
              </p>
            </div>
            {!isAdmin && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" /> Admin only
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
            <label
              className={`flex items-center justify-between gap-4 p-4 rounded-xl border transition-colors select-none w-full min-w-0 ${
                isAdmin
                  ? 'cursor-pointer border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-500 bg-white dark:bg-gray-800/50'
                  : 'opacity-70 cursor-not-allowed border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/30'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-blue-500 dark:text-blue-400 shrink-0" />
                  <span>Email Notifications</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                  Welcome emails, appointment confirmations, status updates, prescriptions, and reminders.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="text-[11px] font-bold uppercase tracking-wide select-none"
                  style={{ color: formData.email_notifications_enabled ? '#22c55e' : '#94a3b8' }}
                >
                  {formData.email_notifications_enabled ? 'ON' : 'OFF'}
                </span>
                <div className="relative inline-flex items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(formData.email_notifications_enabled)}
                    disabled={!isAdmin}
                    aria-checked={Boolean(formData.email_notifications_enabled)}
                    onChange={(e) => setFormData((prev) => ({ ...prev, email_notifications_enabled: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <span
                    aria-hidden="true"
                    data-state={formData.email_notifications_enabled ? 'on' : 'off'}
                    style={{
                      width: '48px',
                      height: '24px',
                      backgroundColor: formData.email_notifications_enabled ? '#22c55e' : '#64748b',
                      border: `1px solid ${formData.email_notifications_enabled ? '#16a34a' : '#94a3b8'}`,
                      borderRadius: '9999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      position: 'relative',
                      flexShrink: 0,
                      transition: 'background-color 200ms ease, border-color 200ms ease',
                      opacity: !isAdmin ? 0.5 : 1,
                    }}
                    className="peer-focus-visible:ring-2 peer-focus-visible:ring-green-500 peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-gray-800"
                  >
                    <span
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '9999px',
                        backgroundColor: '#ffffff',
                        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
                        display: 'inline-block',
                        transform: formData.email_notifications_enabled ? 'translateX(24px)' : 'translateX(2px)',
                        transition: 'transform 200ms ease',
                        pointerEvents: 'none',
                      }}
                    />
                  </span>
                </div>
              </div>
            </label>

            <label
              className={`flex items-center justify-between gap-4 p-4 rounded-xl border transition-colors select-none w-full min-w-0 ${
                isAdmin
                  ? 'cursor-pointer border-gray-200 dark:border-gray-700 hover:border-emerald-300 dark:hover:border-emerald-500 bg-white dark:bg-gray-800/50'
                  : 'opacity-70 cursor-not-allowed border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/30'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                  <span>WhatsApp Notifications</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                  Appointment confirmations, status updates, prescriptions, reminders, and birthday wishes.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="text-[11px] font-bold uppercase tracking-wide select-none"
                  style={{ color: formData.whatsapp_notifications_enabled ? '#22c55e' : '#94a3b8' }}
                >
                  {formData.whatsapp_notifications_enabled ? 'ON' : 'OFF'}
                </span>
                <div className="relative inline-flex items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(formData.whatsapp_notifications_enabled)}
                    disabled={!isAdmin}
                    aria-checked={Boolean(formData.whatsapp_notifications_enabled)}
                    onChange={(e) => setFormData((prev) => ({ ...prev, whatsapp_notifications_enabled: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <span
                    aria-hidden="true"
                    data-state={formData.whatsapp_notifications_enabled ? 'on' : 'off'}
                    style={{
                      width: '48px',
                      height: '24px',
                      backgroundColor: formData.whatsapp_notifications_enabled ? '#22c55e' : '#64748b',
                      border: `1px solid ${formData.whatsapp_notifications_enabled ? '#16a34a' : '#94a3b8'}`,
                      borderRadius: '9999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      position: 'relative',
                      flexShrink: 0,
                      transition: 'background-color 200ms ease, border-color 200ms ease',
                      opacity: !isAdmin ? 0.5 : 1,
                    }}
                    className="peer-focus-visible:ring-2 peer-focus-visible:ring-green-500 peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-gray-800"
                  >
                    <span
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '9999px',
                        backgroundColor: '#ffffff',
                        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
                        display: 'inline-block',
                        transform: formData.whatsapp_notifications_enabled ? 'translateX(24px)' : 'translateX(2px)',
                        transition: 'transform 200ms ease',
                        pointerEvents: 'none',
                      }}
                    />
                  </span>
                </div>
              </div>
            </label>
          </div>

          <p className="w-full text-xs text-gray-500 dark:text-gray-400 font-medium">
            Note: OTP aur Password Reset emails hamesha chalu rahenge. Click &quot;Save Changes&quot; above to apply.
          </p>
        </div>

      </form>

      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
};

export default ClinicProfile;

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2, AlertCircle, Building2, MapPin, Clock, IndianRupee, QrCode } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../../context/AuthContext';
import { clinicProfileAPI } from '../../../services/api';
import { resolveProtectedFileUrl, registerFileTokens } from '../../../utils/fileUrl.util';
import { buildDraftKey, readFormDraft } from '../../../utils/formDraft.util';
import { useFormDraftSync } from '../../../hooks/useFormDraft';
import { calculateHeightMmFromImageUrl } from './clinicConfigUtils';
import GeneralInformationSection from './GeneralInformationSection';
import LocationSection from './LocationSection';
import WorkingHoursSection from './WorkingHoursSection';
import ConsultationSettingsSection from './ConsultationSettingsSection';
import PatientPortalsSection from './PatientPortalsSection';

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
  whatsapp_notifications_enabled: true,
};

const GENERAL_KEYS = ['name', 'phone', 'email', 'email_password', 'website'];
const LOCATION_KEYS = ['address', 'city', 'state', 'pincode', 'country'];
const HOURS_KEYS = ['opening_time', 'closing_time', 'working_days', 'appointment_duration'];
const CONSULT_KEYS = [
  'consultation_fees',
  'prescription_template',
  'sidebar_heading',
  'sidebar_points',
  'primary_color',
  'secondary_color',
  'prescription_timing_slots',
  'preprinted_sidebar_position',
  'preprinted_header_height',
  'preprinted_footer_height',
  'bill_header_mode',
  'bill_header_height',
];

const SECTION_HASH_MAP = {
  '#clinic-general': 'general',
  '#clinic-location': 'location',
  '#clinic-hours': 'hours',
  '#clinic-consultation': 'consultation',
  '#clinic-portals': 'portals',
};

const isSubsetDirty = (a, b, keys) =>
  keys.some((k) => JSON.stringify(a?.[k] ?? '') !== JSON.stringify(b?.[k] ?? ''));

const mapResponseToForm = (data = {}) => ({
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
  opening_time: data.opening_time?.substring(0, 5) || '09:00',
  closing_time: data.closing_time?.substring(0, 5) || '21:00',
  working_days: data.working_days || 'Mon,Tue,Wed,Thu,Fri,Sat',
  appointment_duration: data.appointment_duration || 15,
  consultation_fees: data.consultation_fees ?? 500,
  prescription_template: data.prescription_template || 'PrintPrescription',
  sidebar_heading: data.sidebar_heading || 'उपचार',
  sidebar_points: Array.isArray(data.sidebar_points)
    ? data.sidebar_points
    : typeof data.sidebar_points === 'string' && data.sidebar_points.trim()
      ? (() => {
        try {
          return JSON.parse(data.sidebar_points);
        } catch {
          return [];
        }
      })()
      : [],
  primary_color: data.primary_color || '#2b6cb0',
  secondary_color: data.secondary_color || '#2d3748',
  prescription_timing_slots:
    Array.isArray(data.prescription_timing_slots) && data.prescription_timing_slots.length
      ? data.prescription_timing_slots
      : ['morning', 'afternoon', 'evening', 'night'],
  preprinted_sidebar_position: data.preprinted_sidebar_position || 'left',
  preprinted_header_height:
    data.preprinted_header_height !== null && data.preprinted_header_height !== undefined
      ? Number(data.preprinted_header_height)
      : 56,
  preprinted_footer_height:
    data.preprinted_footer_height !== null && data.preprinted_footer_height !== undefined
      ? Number(data.preprinted_footer_height)
      : 30,
  bill_header_mode: data.bill_header_mode === 'without_header' ? 'without_header' : 'with_header',
  bill_header_height:
    data.bill_header_height !== null && data.bill_header_height !== undefined
      ? String(data.bill_header_height)
      : '',
  show_self_reg_qr_on_rx: Boolean(data.show_self_reg_qr_on_rx),
  show_history_portal_qr_on_rx: Boolean(data.show_history_portal_qr_on_rx),
  email_notifications_enabled:
    data.email_notifications_enabled === undefined || data.email_notifications_enabled === null
      ? true
      : Boolean(data.email_notifications_enabled),
  whatsapp_notifications_enabled:
    data.whatsapp_notifications_enabled === undefined ||
      data.whatsapp_notifications_enabled === null
      ? true
      : Boolean(data.whatsapp_notifications_enabled),
});

const ClinicConfigurationTab = ({ onDirtyChange, onRegisterDiscard }) => {
  const { user, checkAuthStatus } = useAuth();
  const location = useLocation();
  const isAdmin = user?.role === 'admin';
  const clinicDraftKey = useMemo(() => buildDraftKey('clinic_profile', { user }), [user]);

  const [activeSection, setActiveSection] = useState(
    () => SECTION_HASH_MAP[location.hash] || 'general'
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [savingSection, setSavingSection] = useState(null);
  const [savingToggles, setSavingToggles] = useState({});
  const [savedToggles, setSavedToggles] = useState({});
  const inFlightTogglesRef = useRef(new Set());
  const toggleSavedTimersRef = useRef({});
  const [hasEmailPassword, setHasEmailPassword] = useState(false);
  const [publicToken, setPublicToken] = useState(() => user?.clinic_info?.public_token || '');

  const [formData, setFormData] = useState(EMPTY_CLINIC_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState(EMPTY_CLINIC_FORM);

  // Saved URLs (for reset on Discard) and live preview URLs
  const [savedPreviews, setSavedPreviews] = useState({
    logo: null,
    header: null,
    footer: null,
    watermark: null,
    billHeader: null,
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

  const { clearDraft: clearClinicDraft } = useFormDraftSync({
    draftKey: clinicDraftKey,
    value: formData,
    enabled: !loading && Boolean(user?.id) && isAdmin,
    excludeKeys: [
      'email_password',
      'email_notifications_enabled',
      'whatsapp_notifications_enabled',
      'show_self_reg_qr_on_rx',
      'show_history_portal_qr_on_rx',
    ],
  });

  useEffect(() => {
    const mapped = SECTION_HASH_MAP[location.hash];
    if (mapped) setActiveSection(mapped);
  }, [location.hash]);

  useEffect(() => {
    const timers = toggleSavedTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);

  const fetchClinic = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await clinicProfileAPI.getProfile();
      const data = res?.data || res;
      if (data?.file_tokens) registerFileTokens(data.file_tokens);
      if (data?.public_token) setPublicToken(data.public_token);

      const loaded = mapResponseToForm(data);
      setSavedSnapshot(loaded);

      const savedDraft = readFormDraft(clinicDraftKey);
      if (savedDraft) {
        setFormData({ ...loaded, ...savedDraft });
      } else {
        setFormData(loaded);
      }
      setHasEmailPassword(Boolean(data?.has_email_password));

      const nextPreviews = {
        logo: data?.logo ? resolveProtectedFileUrl(data.logo, data.file_tokens?.[data.logo]) : null,
        header: data?.header_image
          ? resolveProtectedFileUrl(data.header_image, data.file_tokens?.[data.header_image])
          : null,
        footer: data?.footer_image
          ? resolveProtectedFileUrl(data.footer_image, data.file_tokens?.[data.footer_image])
          : null,
        watermark: data?.watermark_image
          ? resolveProtectedFileUrl(data.watermark_image, data.file_tokens?.[data.watermark_image])
          : null,
        billHeader: data?.bill_header_image
          ? resolveProtectedFileUrl(
            data.bill_header_image,
            data.file_tokens?.[data.bill_header_image]
          )
          : null,
      };
      setSavedPreviews(nextPreviews);
      setLogoPreview(nextPreviews.logo);
      setHeaderPreview(nextPreviews.header);
      setFooterPreview(nextPreviews.footer);
      setWatermarkPreview(nextPreviews.watermark);
      setBillHeaderPreview(nextPreviews.billHeader);
      setRemoveBillHeader(false);
      setBillHeaderImgError(false);

      if (nextPreviews.header && !data?.preprinted_header_height) {
        calculateHeightMmFromImageUrl(nextPreviews.header).then((mm) => {
          if (mm) setFormData((prev) => ({ ...prev, preprinted_header_height: mm }));
        });
      }
      if (nextPreviews.footer && !data?.preprinted_footer_height) {
        calculateHeightMmFromImageUrl(nextPreviews.footer).then((mm) => {
          if (mm) setFormData((prev) => ({ ...prev, preprinted_footer_height: mm }));
        });
      }
    } catch {
      setLoadError('Unable to load clinic configuration. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [clinicDraftKey]);

  useEffect(() => {
    fetchClinic();
  }, [fetchClinic]);

  const generalDirty = useMemo(
    () => isSubsetDirty(formData, savedSnapshot, GENERAL_KEYS) || Boolean(logoFile),
    [formData, savedSnapshot, logoFile]
  );
  const locationDirty = useMemo(
    () => isSubsetDirty(formData, savedSnapshot, LOCATION_KEYS),
    [formData, savedSnapshot]
  );
  const hoursDirty = useMemo(
    () => isSubsetDirty(formData, savedSnapshot, HOURS_KEYS),
    [formData, savedSnapshot]
  );
  const consultDirty = useMemo(
    () =>
      isSubsetDirty(formData, savedSnapshot, CONSULT_KEYS) ||
      Boolean(headerFile || footerFile || watermarkFile || billHeaderFile || removeBillHeader),
    [formData, savedSnapshot, headerFile, footerFile, watermarkFile, billHeaderFile, removeBillHeader]
  );

  const anyDirty = generalDirty || locationDirty || hoursDirty || consultDirty;

  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  useEffect(() => {
    onDirtyChangeRef.current?.(anyDirty);
  }, [anyDirty]);

  useEffect(() => () => {
    onDirtyChangeRef.current?.(false);
  }, []);

  useEffect(() => {
    if (!onRegisterDiscard) return undefined;
    onRegisterDiscard(() => {
      setFormData(savedSnapshot);
      setLogoFile(null);
      setLogoPreview(savedPreviews.logo);
      setHeaderFile(null);
      setHeaderPreview(savedPreviews.header);
      setFooterFile(null);
      setFooterPreview(savedPreviews.footer);
      setWatermarkFile(null);
      setWatermarkPreview(savedPreviews.watermark);
      setBillHeaderFile(null);
      setBillHeaderPreview(savedPreviews.billHeader);
      setRemoveBillHeader(false);
      setBillHeaderImgError(false);
      clearClinicDraft();
    });
    return () => onRegisterDiscard(null);
  }, [onRegisterDiscard, savedSnapshot, savedPreviews, clearClinicDraft]);

  const handleAutoSaveToggle = async (key, nextValue) => {
    if (!isAdmin) return;
    if (inFlightTogglesRef.current.has(key)) return;

    const prevValue = Boolean(formData[key]);
    const boolNext = Boolean(nextValue);

    inFlightTogglesRef.current.add(key);
    setFormData((prev) => ({ ...prev, [key]: boolNext }));
    setSavingToggles((prev) => ({ ...prev, [key]: true }));
    setSavedToggles((prev) => ({ ...prev, [key]: false }));
    if (toggleSavedTimersRef.current[key]) {
      clearTimeout(toggleSavedTimersRef.current[key]);
    }

    try {
      const fd = new FormData();
      fd.append(key, String(boolNext));
      const res = await clinicProfileAPI.updateProfile(fd);
      const updated = res?.data || res;
      const mapped = mapResponseToForm(updated);
      const confirmed = Boolean(mapped[key]);

      setSavedSnapshot((prev) => ({ ...prev, [key]: confirmed }));
      setFormData((prev) => ({ ...prev, [key]: confirmed }));
      setSavedToggles((prev) => ({ ...prev, [key]: true }));
      toggleSavedTimersRef.current[key] = setTimeout(() => {
        setSavedToggles((prev) => ({ ...prev, [key]: false }));
      }, 2200);
      await checkAuthStatus();
    } catch (err) {
      setFormData((prev) => ({ ...prev, [key]: prevValue }));
      toast.error(err?.response?.data?.message || 'Failed to update setting. Reverted.');
    } finally {
      inFlightTogglesRef.current.delete(key);
      setSavingToggles((prev) => ({ ...prev, [key]: false }));
    }
  };

  const discardKeys = (keys, section) => {
    setFormData((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        next[k] = savedSnapshot[k];
      });
      return next;
    });
    if (section === 'general') {
      setLogoFile(null);
      setLogoPreview(savedPreviews.logo);
    }
    if (section === 'consultation') {
      setHeaderFile(null);
      setHeaderPreview(savedPreviews.header);
      setFooterFile(null);
      setFooterPreview(savedPreviews.footer);
      setWatermarkFile(null);
      setWatermarkPreview(savedPreviews.watermark);
      setBillHeaderFile(null);
      setBillHeaderPreview(savedPreviews.billHeader);
      setRemoveBillHeader(false);
      setBillHeaderImgError(false);
    }
    clearClinicDraft();
  };

  const saveSection = async (sectionName, keys, files = {}) => {
    if (!isAdmin) return;

    if (sectionName === 'general') {
      if (!formData.name?.trim()) return toast.error('Clinic Name is required');
      if (formData.phone && formData.phone.length !== 10) {
        return toast.error('Phone number must be exactly 10 digits');
      }
      if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        return toast.error('Please enter a valid contact email');
      }
    }

    if (sectionName === 'hours') {
      const dur = Number(formData.appointment_duration);
      if (!Number.isFinite(dur) || dur < 5 || dur > 180) {
        return toast.error('Appointment duration must be between 5 and 180 minutes');
      }
    }

    if (sectionName === 'consultation') {
      if (formData.bill_header_height !== '' && formData.bill_header_height !== null) {
        const h = Number(formData.bill_header_height);
        if (!Number.isInteger(h) || h < 0 || h > 150) {
          return toast.error('Bill header height must be a whole number between 0 and 150 mm');
        }
      }
    }

    setSavingSection(sectionName);
    try {
      const fd = new FormData();
      keys.forEach((key) => {
        if (key === 'sidebar_points' || key === 'prescription_timing_slots') {
          fd.append(key, JSON.stringify(formData[key] || []));
        } else if (key === 'email_password') {
          if (String(formData.email_password || '').trim()) {
            fd.append(key, formData.email_password);
          }
        } else if (formData[key] !== null && formData[key] !== undefined) {
          fd.append(key, formData[key]);
        }
      });

      if (files.logo) fd.append('logo', files.logo);
      if (files.header_image) fd.append('header_image', files.header_image);
      if (files.footer_image) fd.append('footer_image', files.footer_image);
      if (files.watermark_image) fd.append('watermark_image', files.watermark_image);
      if (files.bill_header_image) fd.append('bill_header_image', files.bill_header_image);
      else if (files.remove_bill_header) fd.append('remove_bill_header', 'true');

      const res = await clinicProfileAPI.updateProfile(fd);
      const updated = res?.data || res;
      if (updated?.file_tokens) registerFileTokens(updated.file_tokens);

      const mappedUpdated = mapResponseToForm(updated);
      setSavedSnapshot((prev) => {
        const nextSnap = { ...prev };
        keys.forEach((k) => {
          nextSnap[k] = mappedUpdated[k];
        });
        return nextSnap;
      });
      setFormData((prev) => {
        const nextForm = { ...prev };
        keys.forEach((k) => {
          nextForm[k] = mappedUpdated[k];
        });
        return nextForm;
      });

      if (sectionName === 'general') {
        if (formData.email_password?.trim()) setHasEmailPassword(true);
        setLogoFile(null);
        if (updated?.logo) {
          const url = resolveProtectedFileUrl(updated.logo, updated.file_tokens?.[updated.logo]);
          setLogoPreview(url);
          setSavedPreviews((p) => ({ ...p, logo: url }));
        }
      }

      if (sectionName === 'consultation') {
        setHeaderFile(null);
        setFooterFile(null);
        setWatermarkFile(null);
        setBillHeaderFile(null);
        setRemoveBillHeader(false);
        const hUrl = updated?.header_image
          ? resolveProtectedFileUrl(updated.header_image, updated.file_tokens?.[updated.header_image])
          : savedPreviews.header;
        const fUrl = updated?.footer_image
          ? resolveProtectedFileUrl(updated.footer_image, updated.file_tokens?.[updated.footer_image])
          : savedPreviews.footer;
        const wUrl = updated?.watermark_image
          ? resolveProtectedFileUrl(updated.watermark_image, updated.file_tokens?.[updated.watermark_image])
          : savedPreviews.watermark;
        const bUrl = updated?.bill_header_image
          ? resolveProtectedFileUrl(
            updated.bill_header_image,
            updated.file_tokens?.[updated.bill_header_image]
          )
          : null;
        setHeaderPreview(hUrl);
        setFooterPreview(fUrl);
        setWatermarkPreview(wUrl);
        setBillHeaderPreview(bUrl);
        setSavedPreviews((p) => ({
          ...p,
          header: hUrl,
          footer: fUrl,
          watermark: wUrl,
          billHeader: bUrl,
        }));
      }

      clearClinicDraft();
      await checkAuthStatus();
      toast.success('Section saved successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save changes');
    } finally {
      setSavingSection(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-16 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading clinic configuration...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-2xl p-8 text-center space-y-3">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{loadError}</p>
        <button
          type="button"
          onClick={fetchClinic}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const sections = [
    { key: 'general', hash: '#clinic-general', label: 'General Info', icon: Building2, dirty: generalDirty },
    { key: 'location', hash: '#clinic-location', label: 'Location', icon: MapPin, dirty: locationDirty },
    { key: 'hours', hash: '#clinic-hours', label: 'Working Hours', icon: Clock, dirty: hoursDirty },
    { key: 'consultation', hash: '#clinic-consultation', label: 'Consultation & Print', icon: IndianRupee, dirty: consultDirty },
    { key: 'portals', hash: '#clinic-portals', label: 'Patient Portals', icon: QrCode, dirty: false },
  ];

  const handleSelectSection = (sec) => {
    setActiveSection(sec.key);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}${sec.hash}`);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 items-start">
      <nav
        aria-label="Clinic configuration sections"
        className="w-full lg:w-56 shrink-0 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700 p-1.5 shadow-xs flex lg:flex-col gap-1 overflow-x-auto scrollbar-hide lg:sticky lg:top-4"
      >
        {sections.map((sec) => {
          const SecIcon = sec.icon;
          const active = activeSection === sec.key;
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => handleSelectSection(sec)}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 lg:w-full text-left ${active
                  ? 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-700/60'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50 border border-transparent'
                }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <SecIcon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400'}`} />
                <span className="truncate">{sec.label}</span>
              </span>
              {sec.dirty && (
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title="Unsaved changes" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex-1 min-w-0 w-full">
        {activeSection === 'general' && (
          <GeneralInformationSection
            formData={formData}
            setFormData={setFormData}
            logoPreview={logoPreview}
            setLogoFile={setLogoFile}
            setLogoPreview={setLogoPreview}
            hasEmailPassword={hasEmailPassword}
            isDirty={generalDirty}
            isSaving={savingSection === 'general'}
            canEdit={isAdmin}
            onSave={() => saveSection('general', GENERAL_KEYS, { logo: logoFile })}
            onDiscard={() => discardKeys(GENERAL_KEYS, 'general')}
          />
        )}

        {activeSection === 'location' && (
          <LocationSection
            formData={formData}
            setFormData={setFormData}
            isDirty={locationDirty}
            isSaving={savingSection === 'location'}
            canEdit={isAdmin}
            onSave={() => saveSection('location', LOCATION_KEYS)}
            onDiscard={() => discardKeys(LOCATION_KEYS, 'location')}
          />
        )}

        {activeSection === 'hours' && (
          <WorkingHoursSection
            formData={formData}
            setFormData={setFormData}
            isDirty={hoursDirty}
            isSaving={savingSection === 'hours'}
            canEdit={isAdmin}
            onSave={() => saveSection('hours', HOURS_KEYS)}
            onDiscard={() => discardKeys(HOURS_KEYS, 'hours')}
          />
        )}

        {activeSection === 'consultation' && (
          <ConsultationSettingsSection
            formData={formData}
            setFormData={setFormData}
            mediaState={{
              headerPreview, setHeaderFile, setHeaderPreview,
              footerPreview, setFooterFile, setFooterPreview,
              watermarkPreview, setWatermarkFile, setWatermarkPreview,
              billHeaderPreview, setBillHeaderFile, setBillHeaderPreview,
              removeBillHeader, setRemoveBillHeader,
              billHeaderImgError, setBillHeaderImgError,
            }}
            isDirty={consultDirty}
            isSaving={savingSection === 'consultation'}
            canEdit={isAdmin}
            onSave={() =>
              saveSection('consultation', CONSULT_KEYS, {
                header_image: headerFile,
                footer_image: footerFile,
                watermark_image: watermarkFile,
                bill_header_image: billHeaderFile,
                remove_bill_header: removeBillHeader,
              })
            }
            onDiscard={() => discardKeys(CONSULT_KEYS, 'consultation')}
            onAutoSaveToggle={handleAutoSaveToggle}
            savingToggles={savingToggles}
            savedToggles={savedToggles}
            hasEmailPassword={hasEmailPassword}
          />
        )}

        {activeSection === 'portals' && (
          <PatientPortalsSection
            clinicId={user?.clinic_id}
            clinicName={formData.name || user?.clinic_info?.name}
            publicToken={publicToken}
            formData={formData}
            canEdit={isAdmin}
            onAutoSaveToggle={handleAutoSaveToggle}
            savingToggles={savingToggles}
            savedToggles={savedToggles}
          />
        )}
      </div>
    </div>
  );
};

export default ClinicConfigurationTab;

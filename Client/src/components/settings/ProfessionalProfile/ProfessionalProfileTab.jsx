import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  User, Mail, Calendar, ShieldCheck, Stethoscope, Award, FileSignature,
  Upload, Camera, Trash2, Plus, X, Loader2, Check, RotateCcw, Building2, AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../../context/AuthContext';
import { doctorProfileAPI } from '../../../services/api';
import { resolveProtectedFileUrl, registerFileTokens } from '../../../utils/fileUrl.util';
import { formatDateIST } from '../../../utils/date.util';
import { buildDraftKey, readFormDraft } from '../../../utils/formDraft.util';
import { useFormDraftSync } from '../../../hooks/useFormDraft';

const ROLE_LABELS = {
  admin: 'Clinic Administrator',
  doctor: 'Doctor',
  receptionist: 'Receptionist',
};

const ProfessionalProfileTab = ({ onDirtyChange, onRegisterDiscard }) => {
  const { user, updateUser } = useAuth();
  const isDoctorOrAdmin = user?.role === 'doctor' || user?.role === 'admin';
  const signatureInputRef = useRef(null);
  const photoInputRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState(null);
  const [savedSnapshot, setSavedSnapshot] = useState({
    name: '',
    designation: '',
    registrationNumber: '',
    degrees: [],
    photoPreview: null,
    signaturePreview: null,
  });

  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [degrees, setDegrees] = useState([]);
  const [degreeInput, setDegreeInput] = useState('');

  const [profilePhotoPreview, setProfilePhotoPreview] = useState(null);

  const [signatureFile, setSignatureFile] = useState(null);
  const [signaturePreview, setSignaturePreview] = useState(null);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [applyingSignature, setApplyingSignature] = useState(false);

  const profileDraftKey = useMemo(() => buildDraftKey('doctor_profile', { user }), [user]);

  const { clearDraft: clearProfileDraft } = useFormDraftSync({
    draftKey: profileDraftKey,
    value: { name, designation, registrationNumber, degrees },
    enabled: !loading && Boolean(user?.id),
  });

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await doctorProfileAPI.getProfile();
      const data = res?.data || res;
      if (data?.file_tokens) registerFileTokens(data.file_tokens);
      setProfile(data);

      const photoUrl = data?.profile_picture
        ? data.profile_picture.startsWith('http')
          ? data.profile_picture
          : resolveProtectedFileUrl(data.profile_picture, data.file_tokens?.[data.profile_picture])
        : null;
      const sigUrl = data?.signature
        ? resolveProtectedFileUrl(data.signature, data.file_tokens?.[data.signature])
        : null;

      const snapshot = {
        name: data?.name || '',
        designation: data?.designation || '',
        registrationNumber: data?.registration_number || '',
        degrees: Array.isArray(data?.degrees) ? data.degrees : [],
        photoPreview: photoUrl,
        signaturePreview: sigUrl,
      };
      setSavedSnapshot(snapshot);

      const savedDraft = readFormDraft(profileDraftKey);
      if (savedDraft) {
        setName(savedDraft.name ?? snapshot.name);
        setDesignation(savedDraft.designation ?? snapshot.designation);
        setRegistrationNumber(savedDraft.registrationNumber ?? snapshot.registrationNumber);
        setDegrees(Array.isArray(savedDraft.degrees) ? savedDraft.degrees : snapshot.degrees);
      } else {
        setName(snapshot.name);
        setDesignation(snapshot.designation);
        setRegistrationNumber(snapshot.registrationNumber);
        setDegrees(snapshot.degrees);
      }

      setProfilePhotoPreview(photoUrl);
      setSignaturePreview(sigUrl);
      setSignatureFile(null);
    } catch {
      setLoadError('Could not load professional profile.');
    } finally {
      setLoading(false);
    }
  }, [profileDraftKey]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const isDirty = useMemo(() => {
    if (name.trim() !== savedSnapshot.name.trim()) return true;
    if (isDoctorOrAdmin) {
      if (designation !== savedSnapshot.designation) return true;
      if (registrationNumber.trim() !== savedSnapshot.registrationNumber.trim()) return true;
      if (JSON.stringify(degrees) !== JSON.stringify(savedSnapshot.degrees)) return true;
    }
    return false;
  }, [
    name,
    designation,
    registrationNumber,
    degrees,
    savedSnapshot,
    isDoctorOrAdmin,
  ]);

  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  useEffect(() => {
    onDirtyChangeRef.current?.(isDirty);
  }, [isDirty]);

  useEffect(() => () => {
    onDirtyChangeRef.current?.(false);
  }, []);

  const buildPersistedFieldsFormData = () => {
    const fd = new FormData();
    fd.append('name', (savedSnapshot.name || name || '').trim() || 'User');
    fd.append('designation', savedSnapshot.designation || '');
    fd.append('registration_number', (savedSnapshot.registrationNumber || '').trim());
    fd.append('degrees', JSON.stringify(savedSnapshot.degrees || []));
    return fd;
  };

  const handleProfilePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Only JPEG, PNG, and WEBP images are allowed');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Profile photo must be under 2 MB');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setProfilePhotoPreview(objectUrl);
    setUploadingPhoto(true);

    try {
      const fd = buildPersistedFieldsFormData();
      fd.append('profile_photo', file);
      const res = await doctorProfileAPI.updateProfile(fd);
      const updated = res?.data || res;
      if (updated?.file_tokens) registerFileTokens(updated.file_tokens);

      const nextPhotoUrl = updated?.profile_picture
        ? updated.profile_picture.startsWith('http')
          ? updated.profile_picture
          : resolveProtectedFileUrl(updated.profile_picture, updated.file_tokens?.[updated.profile_picture])
        : objectUrl;

      setProfile((prev) => ({ ...prev, ...updated }));
      setProfilePhotoPreview(nextPhotoUrl);
      setSavedSnapshot((prev) => ({ ...prev, photoPreview: nextPhotoUrl }));
      updateUser?.({ profile_picture: updated?.profile_picture || null });
      toast.success('Profile photo updated');
    } catch (err) {
      setProfilePhotoPreview(savedSnapshot.photoPreview);
      toast.error(err?.response?.data?.message || 'Failed to upload profile photo');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = async () => {
    const prevPreview = profilePhotoPreview;
    setProfilePhotoPreview(null);
    setUploadingPhoto(true);
    if (photoInputRef.current) photoInputRef.current.value = '';

    try {
      const fd = buildPersistedFieldsFormData();
      fd.append('remove_profile_photo', 'true');
      const res = await doctorProfileAPI.updateProfile(fd);
      const updated = res?.data || res;
      setProfile((prev) => ({ ...prev, ...updated }));
      setSavedSnapshot((prev) => ({ ...prev, photoPreview: null }));
      updateUser?.({ profile_picture: null });
      toast.success('Profile photo removed');
    } catch (err) {
      setProfilePhotoPreview(prevPreview);
      toast.error(err?.response?.data?.message || 'Failed to remove profile photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSignatureChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Only PNG, JPEG, and WEBP images are allowed');
      return;
    }
    if (file.size > 200 * 1024) {
      toast.error('Signature image must be under 200 KB');
      return;
    }
    setSignatureFile(file);
    setSignaturePreview(URL.createObjectURL(file));
  };

  const handleApplySignature = async () => {
    if (!signatureFile || applyingSignature) return;
    setApplyingSignature(true);
    try {
      const fd = buildPersistedFieldsFormData();
      fd.append('signature', signatureFile);
      const res = await doctorProfileAPI.updateProfile(fd);
      const updated = res?.data || res;
      if (updated?.file_tokens) registerFileTokens(updated.file_tokens);

      const nextSigUrl = updated?.signature
        ? resolveProtectedFileUrl(updated.signature, updated.file_tokens?.[updated.signature])
        : signaturePreview;

      setProfile((prev) => ({ ...prev, ...updated }));
      setSignaturePreview(nextSigUrl);
      setSignatureFile(null);
      setSavedSnapshot((prev) => ({ ...prev, signaturePreview: nextSigUrl }));
      if (signatureInputRef.current) signatureInputRef.current.value = '';
      toast.success('Signature saved and applied to prescriptions');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save signature');
    } finally {
      setApplyingSignature(false);
    }
  };

  const handleCancelSignature = () => {
    setSignatureFile(null);
    setSignaturePreview(savedSnapshot.signaturePreview);
    if (signatureInputRef.current) signatureInputRef.current.value = '';
  };

  const handleAddDegree = () => {
    const val = degreeInput.trim();
    if (!val) return;
    if (degrees.some((d) => d.toLowerCase() === val.toLowerCase())) {
      toast.error('Qualification already added');
      return;
    }
    setDegrees((prev) => [...prev, val]);
    setDegreeInput('');
  };

  const handleDiscard = useCallback(() => {
    setName(savedSnapshot.name);
    setDesignation(savedSnapshot.designation);
    setRegistrationNumber(savedSnapshot.registrationNumber);
    setDegrees(savedSnapshot.degrees);
    setDegreeInput('');
    clearProfileDraft(true);
  }, [savedSnapshot, clearProfileDraft]);

  useEffect(() => {
    if (!onRegisterDiscard) return undefined;
    onRegisterDiscard(handleDiscard);
    return () => onRegisterDiscard(null);
  }, [onRegisterDiscard, handleDiscard]);

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!name.trim()) {
      toast.error('Full name is required');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('designation', designation);
      fd.append('registration_number', registrationNumber.trim());
      fd.append('degrees', JSON.stringify(degrees));

      const res = await doctorProfileAPI.updateProfile(fd);
      const updated = res?.data || res;
      if (updated?.file_tokens) registerFileTokens(updated.file_tokens);

      setProfile(updated);
      setSavedSnapshot((prev) => ({
        ...prev,
        name: updated?.name || name.trim(),
        designation: updated?.designation || '',
        registrationNumber: updated?.registration_number || '',
        degrees: Array.isArray(updated?.degrees) ? updated.degrees : [],
      }));

      setName(updated?.name || name.trim());
      setDesignation(updated?.designation || '');
      setRegistrationNumber(updated?.registration_number || '');
      setDegrees(Array.isArray(updated?.degrees) ? updated.degrees : []);

      updateUser?.({
        name: updated?.name || name.trim(),
      });
      clearProfileDraft(false);
      toast.success('Profile details saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-16 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading your profile...</p>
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
          onClick={loadProfile}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Top Action Strip (for Name / Professional Details) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 px-4 py-3 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
              Your Individual Profile
            </h2>
            {isDirty && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                Unsaved
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Personal and medical credentials attached strictly to your user account.
          </p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          {isDirty && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDiscard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Discard
            </button>
          )}
          <button
            type="submit"
            disabled={!isDirty || saving}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              isDirty
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-400 cursor-not-allowed'
            }`}
          >
            {saving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Save Details</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Card 1: Personal Information */}
      <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100 dark:border-gray-700">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Personal Information</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">Your profile photo, display name, and login role.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Avatar */}
          <div className="lg:col-span-4 flex items-center gap-4">
            <div className="relative w-20 h-20 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 overflow-hidden flex items-center justify-center flex-shrink-0">
              {profilePhotoPreview ? (
                <img
                  src={profilePhotoPreview}
                  alt={name || 'Profile'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-9 h-9 text-gray-400" />
              )}
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleProfilePhotoChange}
              className="hidden"
            />

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-60"
                >
                  {uploadingPhoto ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Camera className="w-3.5 h-3.5" />
                      {profilePhotoPreview ? 'Change Photo' : 'Upload Photo'}
                    </>
                  )}
                </button>
                {profilePhotoPreview && !uploadingPhoto && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-gray-400">
                JPG, PNG or WEBP under 2 MB · Saves automatically
              </p>
            </div>
          </div>

          {/* Account Fields */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Full Name"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                Account Email
              </label>
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100/70 dark:bg-gray-900/70 text-sm text-gray-600 dark:text-gray-300">
                <Mail className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <span className="truncate">{profile?.email || user?.email || '—'}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                Account Role
              </label>
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100/70 dark:bg-gray-900/70 text-sm font-medium text-gray-700 dark:text-gray-200">
                <ShieldCheck className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                <span>{ROLE_LABELS[user?.role] || user?.role || 'Staff'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Card 2 & 3: Professional Information & Signature (Doctors / Admins) */}
      {isDoctorOrAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Professional Information */}
          <section className="lg:col-span-7 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100 dark:border-gray-700">
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                <Stethoscope className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                  Professional Information
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Printed directly under your doctor details on prescriptions.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                  Designation / Role Title
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Consultant Physician"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Job title printed below your name (add degrees separately below).
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Medical Registration No.
                  </label>
                  <span className="text-[10px] font-medium text-gray-400">Shown on Rx</span>
                </div>
                <input
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder="e.g. MMC-2019-44821"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
            </div>

            {/* Degrees / Qualifications */}
            <div className="space-y-2.5 pt-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-indigo-500" />
                Degrees & Qualifications
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={degreeInput}
                  onChange={(e) => setDegreeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDegree();
                    }
                  }}
                  placeholder="e.g. MBBS, MD (General Medicine), DCH"
                  className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
                <button
                  type="button"
                  onClick={handleAddDegree}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-gray-400 mr-0.5">Quick add:</span>
                {['MBBS', 'MD', 'MS', 'BDS', 'MDS', 'BAMS', 'BHMS', 'DCH', 'DGO'].map((preset) => {
                  const alreadyAdded = degrees.some(
                    (d) => d.toLowerCase() === preset.toLowerCase()
                  );
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => setDegrees((prev) => [...prev, preset])}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        alreadyAdded
                          ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 cursor-default'
                          : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400'
                      }`}
                    >
                      {alreadyAdded ? `✓ ${preset}` : `+ ${preset}`}
                    </button>
                  );
                })}
              </div>

              {degrees.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {degrees.map((deg, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800"
                    >
                      <span>{deg}</span>
                      <button
                        type="button"
                        onClick={() => setDegrees((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${deg}`}
                        className="p-0.5 rounded-full hover:bg-indigo-200/60 dark:hover:bg-indigo-800 text-indigo-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 italic">No qualifications added yet.</p>
              )}
            </div>
          </section>

          {/* Doctor Signature */}
          <section className="lg:col-span-5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100 dark:border-gray-700">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">
                  <FileSignature className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                    Doctor Signature
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Used on digital prescriptions (PNG recommended, under 200 KB).
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-600 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                  <span>Prescription Print Preview</span>
                  <span>PNG / White BG</span>
                </div>
                <div className="h-28 flex items-center justify-center overflow-hidden">
                  {signaturePreview ? (
                    <img
                      src={signaturePreview}
                      alt="Doctor Signature Preview"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div className="text-center space-y-1 text-gray-400">
                      <FileSignature className="w-8 h-8 mx-auto opacity-40" />
                      <p className="text-xs">No signature uploaded</p>
                    </div>
                  )}
                </div>
                <p className="text-[10px] text-center text-gray-400 border-t border-gray-100 pt-1.5">
                  Printed at bottom-right above Dr. {name || 'Name'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <input
                ref={signatureInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleSignatureChange}
                className="hidden"
              />
              {signatureFile ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 text-center font-medium">
                    Review your signature preview above before applying to prescriptions.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={applyingSignature}
                      onClick={handleCancelSignature}
                      className="px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={applyingSignature}
                      onClick={handleApplySignature}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors disabled:opacity-60"
                    >
                      {applyingSignature ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Applying...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Apply Signature</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => signatureInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  {signaturePreview ? 'Replace Signature Image' : 'Upload Signature Image'}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Card 4: Additional Information */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Member Since
            </p>
            <p className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">
              {profile?.created_at ? formatDateIST(profile.created_at, 'DD MMMM YYYY') : 'N/A'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-900/30 text-teal-600 dark:text-teal-400">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Associated Clinic
            </p>
            <p className="text-sm font-bold text-gray-900 dark:text-white truncate mt-0.5">
              {profile?.clinic_name || user?.clinic_info?.name || 'MedBrainix Clinic'}
            </p>
          </div>
        </div>
      </section>
    </form>
  );
};

export default ProfessionalProfileTab;

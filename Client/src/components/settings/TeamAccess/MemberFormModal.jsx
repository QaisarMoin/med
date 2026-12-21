import React, { useState, useEffect } from 'react';
import { User, Mail, Lock, Phone, CheckCircle, UserPlus, Pencil, X, RotateCcw, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { staffAPI } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../../../utils/formDraft.util';
import { useFormDraftSync } from '../../../hooks/useFormDraft';

const EMPTY_FORM = {
  name: '',
  email: '',
  mobile_number: '',
  password: '',
  confirmPassword: '',
  gender: 'Male',
};

function validateMember(form, isEdit = false) {
  if (!form.name?.trim() || !form.email?.trim()) return 'Name and email are required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Invalid email format.';
  if (!form.mobile_number || String(form.mobile_number).trim().length < 7) {
    return 'A valid mobile number is required.';
  }
  if (!isEdit) {
    if (!form.password || !form.confirmPassword) return 'Password fields are required.';
    if (form.password.length < 8) return 'Password must be at least 8 characters.';
    if (form.password !== form.confirmPassword) return 'Passwords do not match.';
  }
  return null;
}

export default function MemberFormModal({
  isOpen,
  mode = 'add', // 'add' | 'edit'
  roleType = 'doctor', // 'doctor' | 'receptionist'
  targetUser = null,
  onClose,
  onSuccess,
}) {
  const { user } = useAuth();
  const isEdit = mode === 'edit' && Boolean(targetUser);
  const roleLabel = roleType === 'doctor' ? 'Doctor' : 'Receptionist';

  const draftKey = isOpen
    ? isEdit
      ? buildDraftKey('staff_edit', { user, entityId: `${roleType}_${targetUser.id}` })
      : buildDraftKey('staff_register', { user, entityId: roleType })
    : null;

  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (isEdit) {
      const base = {
        name: targetUser.name || '',
        email: targetUser.email || '',
        gender: targetUser.gender || 'Male',
        mobile_number: targetUser.mobile_number || '',
        password: '',
        confirmPassword: '',
      };
      const saved = draftKey ? readFormDraft(draftKey) : null;
      setForm(saved ? { ...base, ...saved } : base);
    } else {
      const saved = draftKey ? readFormDraft(draftKey) : null;
      setForm({ ...EMPTY_FORM, ...(saved || {}), password: '', confirmPassword: '' });
    }
  }, [isOpen, isEdit, targetUser?.id, roleType]);

  const { clearDraft } = useFormDraftSync({
    draftKey,
    value: form,
    enabled: Boolean(isOpen && user?.id && draftKey),
    excludeKeys: ['password', 'confirmPassword'],
    shouldPersist: isEdit
      ? undefined
      : (f) => Boolean((f?.name || '').trim() || (f?.email || '').trim() || (f?.mobile_number || '').trim()),
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    let { name, value } = e.target;
    if (name === 'mobile_number') {
      value = value.replace(/\D/g, '').slice(0, 10);
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validateMember(form, isEdit);
    if (err) {
      toast.error(err);
      return;
    }
    setSubmitting(true);
    try {
      if (isEdit) {
        const payload = {
          name: form.name.trim(),
          email: form.email.trim(),
          gender: form.gender,
          mobile_number: form.mobile_number,
        };
        if (roleType === 'doctor') await staffAPI.updateDoctor(targetUser.id, payload);
        else await staffAPI.updateReceptionist(targetUser.id, payload);
        clearDraft(true);
        toast.success(`${roleLabel} updated!`);
      } else {
        const payload = {
          ...form,
          name: form.name.trim(),
          email: form.email.trim(),
          role: roleType,
        };
        if (roleType === 'doctor') await staffAPI.registerDoctor(payload);
        else await staffAPI.register(payload);
        clearDraft(true);
        toast.success(`${roleLabel} "${payload.name}" registered!`);
      }
      onSuccess?.();
      onClose?.();
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          (isEdit ? 'Update failed.' : 'Registration failed.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClear = () => {
    if (
      !confirmClearForm(
        isEdit
          ? 'Are you sure you want to clear this edit form?'
          : `Are you sure you want to clear this ${roleLabel.toLowerCase()} registration form?`
      )
    ) {
      return;
    }
    clearDraft(true);
    setForm(EMPTY_FORM);
    toast.success('Form cleared');
  };

  const inputCls =
    'w-full pl-10 pr-3.5 py-2.5 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/60 text-gray-900 dark:text-white rounded-xl outline-none text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all';

  return (
    <div
      className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-modal-title"
      onClick={() => !submitting && onClose?.()}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              {isEdit ? <Pencil className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            </div>
            <div>
              <h2 id="member-modal-title" className="text-base font-bold text-gray-900 dark:text-white">
                {isEdit ? `Edit ${roleLabel}` : `Register ${roleLabel}`}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {isEdit
                  ? targetUser?.email
                  : `Create an active ${roleLabel.toLowerCase()} account for your clinic.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose?.()}
            aria-label="Close modal"
            className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="member-name" className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="member-name"
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                placeholder={`Enter ${roleLabel.toLowerCase()}'s full name`}
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="member-email" className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="member-email"
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                required
                placeholder="email@example.com"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="member-mobile" className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="member-mobile"
                  type="tel"
                  name="mobile_number"
                  value={form.mobile_number}
                  onChange={handleChange}
                  required
                  placeholder="9876543210"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-gender" className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                Gender <span className="text-rose-500">*</span>
              </label>
              <select
                id="member-gender"
                name="gender"
                value={form.gender}
                onChange={handleChange}
                required
                className="w-full px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/60 text-gray-900 dark:text-white rounded-xl outline-none text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          {!isEdit && (
            <>
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/50 text-xs">
                <span className="font-medium text-gray-600 dark:text-gray-300">Assigned Role</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
                  <CheckCircle className="w-3.5 h-3.5" />
                  {roleLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="member-password" className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="member-password"
                      type="password"
                      name="password"
                      value={form.password}
                      onChange={handleChange}
                      required
                      placeholder="Min 8 chars"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="member-confirm-password" className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="member-confirm-password"
                      type="password"
                      name="confirmPassword"
                      value={form.confirmPassword}
                      onChange={handleChange}
                      required
                      placeholder="••••••••"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              onClick={handleClear}
              disabled={submitting}
              className="px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-semibold text-xs hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Form</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold text-sm hover:bg-gray-50 dark:hover:bg-gray-700/60 transition-colors"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Saving...' : isEdit ? 'Save Changes' : `Register ${roleLabel}`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

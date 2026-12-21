import React, { useRef, useState } from 'react';
import { Building2, Upload, Eye, EyeOff, Mail, Phone, Globe, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import SectionCard from './SectionCard';
import { inputCls, labelCls } from './clinicConfigUtils';

const GeneralInformationSection = ({
  formData,
  setFormData,
  logoPreview,
  setLogoFile,
  setLogoPreview,
  hasEmailPassword,
  isDirty,
  isSaving,
  canEdit,
  onSave,
  onDiscard,
}) => {
  const fileInputRef = useRef(null);
  const [showEmailPass, setShowEmailPass] = useState(false);

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Clinic logo must be under 2 MB');
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  return (
    <SectionCard
      id="clinic-general"
      icon={Building2}
      title="General Information"
      description="Primary clinic branding, contact number, email credentials, and website."
      isDirty={isDirty}
      isSaving={isSaving}
      canEdit={canEdit}
      onSave={onSave}
      onDiscard={onDiscard}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Logo Uploader */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 bg-gray-50/60 dark:bg-gray-900/30">
          <div className="w-24 h-24 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex items-center justify-center overflow-hidden shadow-xs mb-3">
            {logoPreview ? (
              <img
                src={logoPreview}
                alt="Clinic Logo"
                className="w-full h-full object-contain p-1.5"
              />
            ) : (
              <Building2 className="w-9 h-9 text-gray-300 dark:text-gray-600" />
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleLogoChange}
            className="hidden"
          />
          {canEdit && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              {logoPreview ? 'Change Logo' : 'Upload Logo'}
            </button>
          )}
          <p className="text-[11px] text-gray-400 mt-1.5 text-center">
            PNG, JPG, WEBP under 2 MB
          </p>
        </div>

        {/* Fields */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={labelCls}>Clinic Name *</label>
            <input
              type="text"
              value={formData.name}
              disabled={!canEdit}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. City Care Multi-Specialty Clinic"
              className={inputCls}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`${labelCls} mb-0`}>Phone Number (10 Digits)</label>
              <span className="text-[10px] font-medium text-gray-400">Optional</span>
            </div>
            <div className="relative">
              <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={formData.phone}
                disabled={!canEdit}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                  }))
                }
                placeholder="9876543210"
                className={`${inputCls} pl-10`}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`${labelCls} mb-0`}>Contact Email</label>
              <span className="text-[10px] font-medium text-gray-400">Optional</span>
            </div>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                value={formData.email}
                disabled={!canEdit}
                onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="clinic@example.com"
                className={`${inputCls} pl-10`}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`${labelCls} mb-0`}>Email App Password (SMTP)</label>
              {hasEmailPassword ? (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Configured
                </span>
              ) : (
                <span className="text-[10px] font-medium text-gray-400">Optional</span>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showEmailPass ? 'text' : 'password'}
                value={formData.email_password}
                disabled={!canEdit}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, email_password: e.target.value }))
                }
                placeholder={
                  hasEmailPassword
                    ? '•••••••••••• (Leave blank to keep existing)'
                    : '16-character Google App Password'
                }
                autoComplete="new-password"
                className={`${inputCls} pl-10 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowEmailPass((prev) => !prev)}
                aria-label={showEmailPass ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                {showEmailPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              Not your normal Gmail password — use a Google App Password only if sending clinic emails.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`${labelCls} mb-0`}>Website URL</label>
              <span className="text-[10px] font-medium text-gray-400">Optional</span>
            </div>
            <div className="relative">
              <Globe className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={formData.website}
                disabled={!canEdit}
                onChange={(e) => setFormData((prev) => ({ ...prev, website: e.target.value }))}
                placeholder="https://yourclinic.com"
                className={`${inputCls} pl-10`}
              />
            </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
};

export default GeneralInformationSection;

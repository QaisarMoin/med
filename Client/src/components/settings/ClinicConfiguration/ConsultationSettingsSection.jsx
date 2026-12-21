import React, { useRef, useState } from 'react';
import {
  IndianRupee, Mail, MessageSquare, FileText, Receipt, Palette, Upload, Trash2, Plus, X, ChevronDown, ChevronUp, Loader2, Check,
} from 'lucide-react';
import toast from 'react-hot-toast';
import SectionCard from './SectionCard';
import {
  PRESCRIPTION_TEMPLATES,
  PRIMARY_COLOR_PRESETS,
  SECONDARY_COLOR_PRESETS,
  TIMING_SLOT_OPTIONS,
  calculateHeightMmFromImageUrl,
  inputCls,
  labelCls,
} from './clinicConfigUtils';

const DEFAULT_SIDEBAR_POINTS = [
  'General Medicine', 'Pediatrics', 'Gynecology', 'Orthopedics', 'ENT',
  'Skin & Hair', 'Eye Care', 'Dental', 'Diabetes Care', 'Cardiology',
  'Neurology', 'Urology', 'Gastroenterology', 'Pulmonology', 'Psychiatry',
  'Physiotherapy', 'Nutrition & Diet', 'Pathology', 'Radiology',
];

const TEMPLATE_DESCRIPTIONS = {
  PrintPrescription: 'Standard digital letterhead — prints your uploaded Header & Footer banner images.',
  PrintPrescriptionNoFooter: 'Prints your Header banner at the top and keeps the bottom empty.',
  PrintPrescriptionNoHeader: 'Prints only the Footer banner; ideal if using a pre-printed clinic top pad.',
  PrintPrescriptionNoHeaderNoFooter: 'For plain/pre-printed letterhead pads — leaves both top and bottom blank.',
  PrintPrescriptionOnlyBigHeader: 'Full-width prominent clinic header layout without footer.',
  PrintPrescriptionSidebarLayout: 'Splits page into a narrow left specialties column + wide right Rx area.',
  PrintPrescriptionPreprintedSidebar: 'For physical pads that already have a pre-printed left or right column + top/bottom.',
};

const FEE_PRESETS = [300, 500, 800, 1000];
const HEIGHT_PRESETS = {
  preprinted_header_height: [35, 56, 75],
  preprinted_footer_height: [20, 30, 45],
};

function PrescriptionLayoutThumbnail({ formData, headerPreview, footerPreview }) {
  const tpl = formData.prescription_template || 'PrintPrescription';
  const primary = formData.primary_color || '#2b6cb0';
  const secondary = formData.secondary_color || '#2d3748';
  const showHeader = !['PrintPrescriptionNoHeader', 'PrintPrescriptionNoHeaderNoFooter', 'PrintPrescriptionPreprintedSidebar'].includes(tpl);
  const showFooter = !['PrintPrescriptionNoFooter', 'PrintPrescriptionNoHeaderNoFooter', 'PrintPrescriptionOnlyBigHeader', 'PrintPrescriptionPreprintedSidebar'].includes(tpl);
  const isSidebar = tpl === 'PrintPrescriptionSidebarLayout' || tpl === 'PrintPrescriptionPreprintedSidebar';
  const sidebarRight = tpl === 'PrintPrescriptionPreprintedSidebar' && formData.preprinted_sidebar_position === 'right';
  const isPreprinted = tpl === 'PrintPrescriptionPreprintedSidebar' || tpl === 'PrintPrescriptionNoHeaderNoFooter';

  return (
    <div className="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Live A4 Layout Preview
        </span>
        <span className="text-[10px] font-medium text-gray-400">
          {isPreprinted ? 'Pre-printed Pad' : 'Digital Pad'}
        </span>
      </div>

      {/* Miniature A4 Sheet */}
      <div className="mx-auto w-full max-w-[180px] aspect-[210/297] rounded-lg bg-white border border-gray-300 shadow-xs p-2 flex flex-col justify-between overflow-hidden text-[7px] text-slate-700">
        {/* Top / Header */}
        {showHeader ? (
          <div
            className="h-6 rounded flex items-center justify-center px-1.5 overflow-hidden border"
            style={{ borderColor: `${primary}44`, backgroundColor: `${primary}14` }}
          >
            {headerPreview ? (
              <img src={headerPreview} alt="Header preview" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="font-bold truncate" style={{ color: primary }}>
                {formData.name || 'CLINIC HEADER'}
              </span>
            )}
          </div>
        ) : (
          <div className="h-5 rounded border border-dashed border-amber-300 bg-amber-50/60 flex items-center justify-center text-[6.5px] font-semibold text-amber-700">
            Blank Top ({formData.preprinted_header_height ?? 56}mm)
          </div>
        )}

        {/* Middle Body */}
        <div className={`flex-1 flex gap-1.5 my-1.5 ${sidebarRight ? 'flex-row-reverse' : 'flex-row'}`}>
          {isSidebar && (
            <div
              className={`w-[28%] rounded p-1 flex flex-col gap-0.5 ${
                tpl === 'PrintPrescriptionPreprintedSidebar'
                  ? 'border border-dashed border-amber-300 bg-amber-50/50 items-center justify-center text-amber-700'
                  : 'border'
              }`}
              style={
                tpl === 'PrintPrescriptionPreprintedSidebar'
                  ? undefined
                  : { borderColor: `${primary}44`, backgroundColor: `${primary}0d` }
              }
            >
              {tpl === 'PrintPrescriptionPreprintedSidebar' ? (
                <span className="text-[6px] font-semibold text-center leading-tight">Preprinted Sidebar</span>
              ) : (
                <>
                  <span className="font-bold truncate text-[6.5px]" style={{ color: primary }}>
                    {formData.sidebar_heading || 'Specialties'}
                  </span>
                  <div className="h-1 w-4/5 rounded bg-slate-300" />
                  <div className="h-1 w-3/5 rounded bg-slate-200" />
                  <div className="h-1 w-4/5 rounded bg-slate-200" />
                </>
              )}
            </div>
          )}

          <div className="flex-1 flex flex-col justify-between border border-slate-100 rounded p-1.5">
            <div className="space-y-1">
              <div className="flex justify-between items-center pb-0.5 border-b" style={{ borderColor: `${primary}33` }}>
                <span className="font-bold" style={{ color: primary }}>Rx</span>
                <span className="text-[6px]" style={{ color: secondary }}>Patient Info</span>
              </div>
              <div className="h-1.5 w-3/4 rounded" style={{ backgroundColor: `${secondary}33` }} />
              <div className="h-1 w-full rounded bg-slate-200" />
              <div className="h-1 w-5/6 rounded bg-slate-200" />
              <div className="flex gap-0.5 pt-0.5">
                {(formData.prescription_timing_slots || ['morning', 'night']).map((s) => (
                  <span
                    key={s}
                    className="px-1 rounded text-[5.5px] font-bold uppercase text-white"
                    style={{ backgroundColor: primary }}
                  >
                    {s[0]}
                  </span>
                ))}
              </div>
            </div>
            <div className="text-right text-[6px] font-semibold" style={{ color: secondary }}>
              Dr. Signature
            </div>
          </div>
        </div>

        {/* Bottom / Footer */}
        {showFooter ? (
          <div
            className="h-4 rounded flex items-center justify-center px-1 border overflow-hidden"
            style={{ borderColor: `${primary}33`, backgroundColor: `${primary}0d` }}
          >
            {footerPreview ? (
              <img src={footerPreview} alt="Footer preview" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-[6px] font-medium" style={{ color: secondary }}>
                Clinic Footer
              </span>
            )}
          </div>
        ) : (
          <div className="h-4 rounded border border-dashed border-amber-300 bg-amber-50/60 flex items-center justify-center text-[6px] font-semibold text-amber-700">
            Blank Bottom ({formData.preprinted_footer_height ?? 30}mm)
          </div>
        )}
      </div>
    </div>
  );
}

const ConsultationSettingsSection = ({
  formData,
  setFormData,
  mediaState,
  isDirty,
  isSaving,
  canEdit,
  onSave,
  onDiscard,
  onAutoSaveToggle,
  savingToggles = {},
  savedToggles = {},
  hasEmailPassword = false,
}) => {
  const {
    headerPreview, setHeaderFile, setHeaderPreview,
    footerPreview, setFooterFile, setFooterPreview,
    watermarkPreview, setWatermarkFile, setWatermarkPreview,
    billHeaderPreview, setBillHeaderFile, setBillHeaderPreview,
    removeBillHeader, setRemoveBillHeader,
    billHeaderImgError, setBillHeaderImgError,
  } = mediaState;

  const [showPrintConfig, setShowPrintConfig] = useState(true);
  const [showBillConfig, setShowBillConfig] = useState(true);

  const headerInputRef = useRef(null);
  const footerInputRef = useRef(null);
  const watermarkInputRef = useRef(null);
  const billHeaderInputRef = useRef(null);

  const handleStationaryUpload = async (e, { setFile, setPreview, heightField, label }) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error(`${label} image must be under 2 MB`);
      return;
    }
    setFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);

    if (heightField) {
      const mm = await calculateHeightMmFromImageUrl(objectUrl);
      if (mm && mm > 0) {
        setFormData((prev) => ({ ...prev, [heightField]: mm }));
        toast.success(`${label} height auto-calculated to ${mm} mm`);
      }
    }
  };

  const handleBillHeaderChange = async (e) => {
    if (!canEdit) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Only JPG, PNG, and WEBP images are allowed for bill header');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Bill header image must be under 5 MB');
      return;
    }
    setBillHeaderFile(file);
    setRemoveBillHeader(false);
    setBillHeaderImgError(false);
    const objectUrl = URL.createObjectURL(file);
    setBillHeaderPreview(objectUrl);

    if (!formData.bill_header_height) {
      const mm = await calculateHeightMmFromImageUrl(objectUrl);
      if (mm !== null && mm >= 0 && mm <= 150) {
        setFormData((prev) => ({ ...prev, bill_header_height: String(mm) }));
      }
    }
  };

  const toggleTimingSlot = (slotKey) => {
    if (!canEdit) return;
    const current = Array.isArray(formData.prescription_timing_slots)
      ? formData.prescription_timing_slots
      : ['morning', 'afternoon', 'evening', 'night'];
    const exists = current.includes(slotKey);
    const next = exists ? current.filter((k) => k !== slotKey) : [...current, slotKey];
    if (next.length === 0) {
      toast.error('Keep at least one medication timing slot active');
      return;
    }
    const ordered = ['morning', 'afternoon', 'evening', 'night'].filter((k) =>
      next.includes(k)
    );
    setFormData((prev) => ({ ...prev, prescription_timing_slots: ordered }));
  };

  return (
    <SectionCard
      id="clinic-consultation"
      icon={IndianRupee}
      title="Consultation, Notifications & Print Settings"
      description="Default OPD consultation fee, automated notifications, prescription letterhead layout, and billing print format."
      isDirty={isDirty}
      isSaving={isSaving}
      canEdit={canEdit}
      onSave={onSave}
      onDiscard={onDiscard}
    >
      <div className="space-y-6">
        {/* Fees & Notifications */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4">
            <label className={labelCls}>Standard Consultation Fee (INR)</label>
            <div className="relative">
              <IndianRupee className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="number"
                min={0}
                step="1"
                value={formData.consultation_fees}
                disabled={!canEdit}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, consultation_fees: e.target.value }))
                }
                placeholder="500"
                className={`${inputCls} pl-10`}
              />
            </div>
            {canEdit && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {FEE_PRESETS.map((fee) => (
                  <button
                    key={fee}
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({ ...prev, consultation_fees: fee }))
                    }
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      Number(formData.consultation_fees) === fee
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                    }`}
                  >
                    ₹{fee}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                key: 'email_notifications_enabled',
                label: 'Email Notifications',
                desc: 'Appointment alerts, receipts, and reminders.',
                icon: Mail,
              },
              {
                key: 'whatsapp_notifications_enabled',
                label: 'WhatsApp Notifications',
                desc: 'Queue updates and digital prescriptions.',
                icon: MessageSquare,
              },
            ].map((item) => {
              const Icon = item.icon;
              const enabled = Boolean(formData[item.key]);
              const isToggling = Boolean(savingToggles[item.key]);
              const isJustSaved = Boolean(savedToggles[item.key]);
              return (
                <label
                  key={item.key}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                    canEdit && !isToggling
                      ? 'cursor-pointer border-gray-200 dark:border-gray-700 hover:border-indigo-300 dark:hover:border-indigo-700 bg-gray-50/50 dark:bg-gray-900/30'
                      : 'opacity-70 cursor-not-allowed border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
                      <Icon className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                      <span>{item.label}</span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{item.desc}</p>
                    {item.key === 'email_notifications_enabled' && (!formData.email?.trim() || !hasEmailPassword) && (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 font-medium">
                        Add Contact Email &amp; App Password in General Info to send emails.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {isToggling ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Saving...
                      </span>
                    ) : isJustSaved ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="w-3 h-3" />
                        Saved
                      </span>
                    ) : (
                      <span
                        className={`text-[11px] font-bold uppercase ${
                          enabled ? 'text-emerald-500' : 'text-gray-400'
                        }`}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </span>
                    )}
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={!canEdit || isToggling}
                      onChange={(e) => onAutoSaveToggle?.(item.key, e.target.checked)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                        enabled ? 'bg-emerald-500 justify-end' : 'bg-gray-300 dark:bg-gray-600 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Prescription Print Configuration */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowPrintConfig((prev) => !prev)}
            className="w-full px-4 py-3 bg-gray-50/80 dark:bg-gray-900/40 flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-500" />
              <span className="text-sm font-bold text-gray-900 dark:text-white">
                Prescription Print & Letterhead Design
              </span>
            </div>
            {showPrintConfig ? (
              <ChevronUp className="w-4 h-4 text-gray-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-400" />
            )}
          </button>

          {showPrintConfig && (
            <div className="p-4 sm:p-5 space-y-5 border-t border-gray-200 dark:border-gray-700">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-8 space-y-4">
                  <div>
                    <label className={labelCls}>Prescription Template</label>
                    <select
                      value={formData.prescription_template}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, prescription_template: e.target.value }))
                      }
                      className={`${inputCls} cursor-pointer`}
                    >
                      {PRESCRIPTION_TEMPLATES.map((tpl) => (
                        <option key={tpl.value} value={tpl.value}>{tpl.label}</option>
                      ))}
                    </select>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5">
                      {TEMPLATE_DESCRIPTIONS[formData.prescription_template] || 'Select a layout matching your clinic paper or digital pad.'}
                    </p>
                  </div>

                  <div>
                    <label className={labelCls}>Medication Timing Columns</label>
                    <p className="text-[11px] text-gray-400 mb-1.5">
                      Choose which dose-time columns appear on printed prescriptions.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {TIMING_SLOT_OPTIONS.map((slot) => {
                        const active = (formData.prescription_timing_slots || []).includes(slot.key);
                        return (
                          <button
                            key={slot.key}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => toggleTimingSlot(slot.key)}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                            }`}
                          >
                            {slot.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-4">
                  <PrescriptionLayoutThumbnail
                    formData={formData}
                    headerPreview={headerPreview}
                    footerPreview={footerPreview}
                  />
                </div>
              </div>

              {/* Preprinted Sidebar Option */}
              {formData.prescription_template === 'PrintPrescriptionPreprintedSidebar' && (
                <div className="p-4 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    Pre-printed Pad Sidebar Position
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { value: 'left', label: 'Left Sidebar Space (Print on Right 73%)' },
                      { value: 'right', label: 'Right Sidebar Space (Print on Left 73%)' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          setFormData((prev) => ({ ...prev, preprinted_sidebar_position: opt.value }))
                        }
                        className={`p-3 rounded-xl border text-left text-xs font-semibold transition-colors ${
                          formData.preprinted_sidebar_position === opt.value
                            ? 'border-teal-600 bg-white dark:bg-gray-800 text-teal-800 dark:text-teal-200 ring-1 ring-teal-500'
                            : 'border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-800/50 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Sidebar Layout Manager */}
              {formData.prescription_template === 'PrintPrescriptionSidebarLayout' && (
                <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800 space-y-3">
                  <div>
                    <label className={labelCls}>Sidebar Heading</label>
                    <input
                      type="text"
                      value={formData.sidebar_heading}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, sidebar_heading: e.target.value }))
                      }
                      placeholder="e.g. Specialties / Services"
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className={labelCls}>
                        Sidebar Points ({(formData.sidebar_points || []).length})
                      </label>
                      {canEdit && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({ ...prev, sidebar_points: DEFAULT_SIDEBAR_POINTS }))
                            }
                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Pre-fill Defaults
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                sidebar_points: [...(prev.sidebar_points || []), ''],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Point
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                      {(formData.sidebar_points || []).map((pt, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={pt}
                            disabled={!canEdit}
                            onChange={(e) => {
                              const next = [...formData.sidebar_points];
                              next[idx] = e.target.value;
                              setFormData((prev) => ({ ...prev, sidebar_points: next }));
                            }}
                            placeholder={`Point ${idx + 1}`}
                            className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                          />
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  sidebar_points: prev.sidebar_points.filter((_, i) => i !== idx),
                                }))
                              }
                              aria-label="Remove point"
                              className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Stationary Uploads + Spacing */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Letterhead Header',
                    preview: headerPreview,
                    inputRef: headerInputRef,
                    onFile: (e) =>
                      handleStationaryUpload(e, {
                        setFile: setHeaderFile,
                        setPreview: setHeaderPreview,
                        heightField: 'preprinted_header_height',
                        label: 'Header',
                      }),
                    heightField: 'preprinted_header_height',
                    heightLabel: 'Header Space (mm)',
                    maxHeight: 150,
                  },
                  {
                    title: 'Letterhead Footer',
                    preview: footerPreview,
                    inputRef: footerInputRef,
                    onFile: (e) =>
                      handleStationaryUpload(e, {
                        setFile: setFooterFile,
                        setPreview: setFooterPreview,
                        heightField: 'preprinted_footer_height',
                        label: 'Footer',
                      }),
                    heightField: 'preprinted_footer_height',
                    heightLabel: 'Footer Space (mm)',
                    maxHeight: 100,
                  },
                  {
                    title: 'Rx Watermark',
                    preview: watermarkPreview,
                    inputRef: watermarkInputRef,
                    onFile: (e) =>
                      handleStationaryUpload(e, {
                        setFile: setWatermarkFile,
                        setPreview: setWatermarkPreview,
                        label: 'Watermark',
                      }),
                  },
                ].map((box) => (
                  <div
                    key={box.title}
                    className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {box.title}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => box.inputRef.current?.click()}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {box.preview ? 'Replace' : 'Upload'}
                        </button>
                      )}
                    </div>
                    <input
                      ref={box.inputRef}
                      type="file"
                      accept="image/*"
                      onChange={box.onFile}
                      className="hidden"
                    />
                    <div className="h-20 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 flex items-center justify-center overflow-hidden">
                      {box.preview ? (
                        <img src={box.preview} alt={box.title} className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-[11px] text-gray-400">No image uploaded</span>
                      )}
                    </div>
                    {box.heightField && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <label className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                            {box.heightLabel}
                          </label>
                          <span className="text-[10px] text-gray-400">25mm ≈ 1 inch</span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={box.maxHeight}
                          value={formData[box.heightField] ?? 0}
                          disabled={!canEdit}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              [box.heightField]: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                        />
                        {canEdit && HEIGHT_PRESETS[box.heightField] && (
                          <div className="flex flex-wrap gap-1">
                            {HEIGHT_PRESETS[box.heightField].map((mm) => (
                              <button
                                key={mm}
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({ ...prev, [box.heightField]: mm }))
                                }
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                                  Number(formData[box.heightField]) === mm
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                                }`}
                              >
                                {mm}mm
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Colors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    field: 'primary_color',
                    label: 'Primary Theme Color (Headings & Borders)',
                    presets: PRIMARY_COLOR_PRESETS,
                    fallback: '#2b6cb0',
                  },
                  {
                    field: 'secondary_color',
                    label: 'Secondary Text Color (Body & Details)',
                    presets: SECONDARY_COLOR_PRESETS,
                    fallback: '#2d3748',
                  },
                ].map((c) => (
                  <div
                    key={c.field}
                    className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-indigo-500" />
                        {c.label}
                      </span>
                      <span className="text-[11px] font-mono text-gray-500 uppercase">
                        {formData[c.field] || c.fallback}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={formData[c.field] || c.fallback}
                        disabled={!canEdit}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, [c.field]: e.target.value }))
                        }
                        className="w-9 h-8 rounded cursor-pointer border border-gray-300 dark:border-gray-600 p-0.5 bg-white"
                      />
                      <input
                        type="text"
                        maxLength={7}
                        value={formData[c.field] || c.fallback}
                        disabled={!canEdit}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, [c.field]: e.target.value }))
                        }
                        className="flex-1 px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {c.presets.map((p) => (
                        <button
                          key={p.color}
                          type="button"
                          disabled={!canEdit}
                          title={p.name}
                          onClick={() =>
                            setFormData((prev) => ({ ...prev, [c.field]: p.color }))
                          }
                          style={{ backgroundColor: p.color }}
                          className={`w-5 h-5 rounded-full border ${
                            (formData[c.field] || '').toLowerCase() === p.color.toLowerCase()
                              ? 'ring-2 ring-offset-1 ring-indigo-500 border-white'
                              : 'border-gray-300 dark:border-gray-600'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bill & Receipt Print Settings */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBillConfig((prev) => !prev)}
            className="w-full px-4 py-3 bg-gray-50/80 dark:bg-gray-900/40 flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-bold text-gray-900 dark:text-white">
                Bill & Receipt Print Settings
              </span>
            </div>
            {showBillConfig ? (
              <ChevronUp className="w-4 h-4 text-gray-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-400" />
            )}
          </button>

          {showBillConfig && (
            <div className="p-4 sm:p-5 space-y-4 border-t border-gray-200 dark:border-gray-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Bill Print Mode</label>
                  <select
                    value={formData.bill_header_mode}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, bill_header_mode: e.target.value }))
                    }
                    className={`${inputCls} cursor-pointer`}
                  >
                    <option value="with_header">With Clinic Header Banner</option>
                    <option value="without_header">Blank Top Space (Pre-printed Bill Pad)</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={`${labelCls} mb-0`}>Top Blank / Header Height (0-150 mm)</label>
                    <span className="text-[10px] text-gray-400">Optional · Auto-sized if blank</span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    value={formData.bill_header_height}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, bill_header_height: e.target.value }))
                    }
                    placeholder="Auto if left blank"
                    className={inputCls}
                  />
                  {canEdit && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {[30, 50, 70].map((mm) => (
                        <button
                          key={mm}
                          type="button"
                          onClick={() =>
                            setFormData((prev) => ({ ...prev, bill_header_height: String(mm) }))
                          }
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                            Number(formData.bill_header_height) === mm
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                          }`}
                        >
                          {mm}mm
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={labelCls}>Bill Header Banner Image</label>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => billHeaderInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {billHeaderPreview && !removeBillHeader ? 'Replace' : 'Upload'}
                      </button>
                      {billHeaderPreview && !removeBillHeader && (
                        <button
                          type="button"
                          onClick={() => {
                            setBillHeaderFile(null);
                            setBillHeaderPreview(null);
                            setRemoveBillHeader(true);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      )}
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
                <div className="h-24 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 bg-gray-50/50 dark:bg-gray-900/30 flex items-center justify-center overflow-hidden p-2">
                  {billHeaderPreview && !removeBillHeader && !billHeaderImgError ? (
                    <img
                      src={billHeaderPreview}
                      alt="Bill Header"
                      onError={() => setBillHeaderImgError(true)}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-gray-400">
                      JPG, PNG or WEBP under 5 MB (recommended 2480 x 400 px)
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
};

export default ConsultationSettingsSection;

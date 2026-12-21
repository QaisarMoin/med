import React from 'react';
import QRCode from 'react-qr-code';
import {
  QrCode, MonitorPlay, Clock, History, ClipboardList, Copy, ExternalLink, Printer, Users, Loader2, Check,
} from 'lucide-react';
import toast from 'react-hot-toast';
import SectionCard from './SectionCard';
import { openPortalQrPrintWindow } from './clinicConfigUtils';

const PatientPortalsSection = ({
  clinicId,
  clinicName,
  publicToken,
  formData,
  canEdit,
  onAutoSaveToggle,
  savingToggles = {},
  savedToggles = {},
}) => {
  const tokenQuery = publicToken ? `?pt=${encodeURIComponent(publicToken)}` : '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const portals = [
    {
      id: 'self-register',
      name: 'Self-Registration Portal',
      description: 'Patients scan at reception to register themselves and join the queue.',
      url: clinicId ? `${origin}/self-register/${clinicId}${tokenQuery}` : '',
      openPath: clinicId ? `/self-register/${clinicId}${tokenQuery}` : '',
      icon: Users,
      accent: '#4f46e5',
      rxToggleKey: 'show_self_reg_qr_on_rx',
      rxToggleLabel: 'Show QR on printed Rx',
      printable: true,
      printSteps: [
        'Open camera or QR scanner on your phone',
        'Scan the QR code to open the self-registration page',
        'Submit patient details to receive your OPD token',
      ],
    },
    {
      id: 'tv-screen',
      name: 'TV Screen Portal',
      description: 'Live waiting room queue display designed for lobby TVs and large monitors.',
      url: clinicId ? `${origin}/clinic-screen/${clinicId}` : '',
      openPath: clinicId ? `/clinic-screen/${clinicId}` : '',
      icon: MonitorPlay,
      accent: '#10b981',
      printable: false,
    },
    {
      id: 'waiting-portal',
      name: 'Patient Waiting Portal',
      description: 'Mobile queue tracker letting waiting patients check live token progress.',
      url: clinicId ? `${origin}/waiting/${clinicId}${tokenQuery}` : `${origin}/waiting`,
      openPath: clinicId ? `/waiting/${clinicId}${tokenQuery}` : '/waiting',
      icon: Clock,
      accent: '#3b82f6',
      printable: true,
      printSteps: [
        'Scan this code after registration',
        'View your real-time queue position from anywhere',
      ],
    },
    {
      id: 'previous-patient',
      name: 'Previous Patient Portal',
      description: 'Quick follow-up check-in page for returning clinic patients.',
      url: `${origin}/previous-patient-register`,
      openPath: '/previous-patient-register',
      icon: ClipboardList,
      accent: '#8b5cf6',
      printable: false,
    },
    {
      id: 'patient-history',
      name: 'Patient History Portal',
      description: 'Allows patients to securely view past visits and download prescriptions.',
      url: clinicId ? `${origin}/patient-portal/${clinicId}${tokenQuery}` : '',
      openPath: clinicId ? `/patient-portal/${clinicId}${tokenQuery}` : '',
      icon: History,
      accent: '#0d9488',
      rxToggleKey: 'show_history_portal_qr_on_rx',
      rxToggleLabel: 'Show QR on printed Rx',
      printable: true,
      printSteps: [
        'Scan this QR code to open the Patient History Portal',
        'Verify with your registered details to access past prescriptions',
      ],
    },
  ];

  const handleCopy = async (portal) => {
    if (!portal.url) {
      toast.error('Portal URL is unavailable');
      return;
    }
    try {
      await navigator.clipboard.writeText(portal.url);
      toast.success(`${portal.name} link copied`);
    } catch {
      toast.error('Unable to copy link');
    }
  };

  const handlePrint = (portal) => {
    if (!portal.url) return;
    const opened = openPortalQrPrintWindow({
      title: portal.name,
      clinicName,
      subtitle: portal.description,
      qrUrl: portal.url,
      accentColor: portal.accent,
      steps: portal.printSteps,
    });
    if (!opened) toast.error('Pop-up blocked — allow pop-ups to print the QR poster');
  };

  return (
    <SectionCard
      id="clinic-portals"
      icon={QrCode}
      title="Patient Portals"
      description="Shareable clinic portal links, QR posters, and instant prescription QR visibility toggles."
      canEdit={false}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {portals.map((portal) => {
          const Icon = portal.icon;
          const isReady = Boolean(portal.url);

          return (
            <div
              key={portal.id}
              className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/40 p-4 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-3">
                {/* Header & Status */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${portal.accent}1a`, color: portal.accent }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white leading-tight">
                        {portal.name}
                      </h4>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase flex-shrink-0 ${isReady
                      ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-500'
                      }`}
                  >
                    {isReady ? 'Active' : 'Unavailable'}
                  </span>
                </div>

                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  {portal.description}
                </p>

                {/* QR + URL */}
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                  <div className="p-1.5 rounded-lg bg-white flex-shrink-0">
                    {isReady ? (
                      <QRCode value={portal.url} size={56} fgColor={portal.accent} bgColor="#ffffff" />
                    ) : (
                      <div className="w-14 h-14 flex items-center justify-center text-gray-300">
                        <QrCode className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                      Portal URL
                    </p>
                    <p
                      className="text-[11px] font-mono text-gray-600 dark:text-gray-300 truncate mt-0.5"
                      title={portal.url}
                    >
                      {portal.url || 'URL not available'}
                    </p>
                  </div>
                </div>

                {/* Rx QR Toggle (Auto-saved) */}
                {portal.rxToggleKey && (
                  <label
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 ${canEdit && !savingToggles[portal.rxToggleKey] ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'
                      }`}
                  >
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-200">
                      {portal.rxToggleLabel}
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      {savingToggles[portal.rxToggleKey] && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Saving...
                        </span>
                      )}
                      {!savingToggles[portal.rxToggleKey] && savedToggles[portal.rxToggleKey] && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <Check className="w-3 h-3" />
                          Saved
                        </span>
                      )}
                      <input
                        type="checkbox"
                        checked={Boolean(formData[portal.rxToggleKey])}
                        disabled={!canEdit || Boolean(savingToggles[portal.rxToggleKey])}
                        onChange={(e) => onAutoSaveToggle?.(portal.rxToggleKey, e.target.checked)}
                        className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                      />
                    </span>
                  </label>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-2 border-t border-gray-200/70 dark:border-gray-700/70">
                <button
                  type="button"
                  disabled={!isReady}
                  onClick={() => handleCopy(portal)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>

                <button
                  type="button"
                  disabled={!isReady}
                  onClick={() => window.open(portal.openPath, '_blank', 'noopener,noreferrer')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open
                </button>

                {portal.printable && (
                  <button
                    type="button"
                    disabled={!isReady}
                    onClick={() => handlePrint(portal)}
                    title="Print QR Poster"
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 disabled:opacity-50 transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    QR
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
};

export default PatientPortalsSection;

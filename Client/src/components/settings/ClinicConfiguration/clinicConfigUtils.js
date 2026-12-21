import { escapeHtml } from '../../../utils/htmlSanitizer.util';
import { generateQrSvgString } from '../../../utils/qrSvg';

export const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const PRESCRIPTION_TEMPLATES = [
  { value: 'PrintPrescription', label: 'Default (Header & Footer)' },
  { value: 'PrintPrescriptionNoFooter', label: 'Header Only (No Footer)' },
  { value: 'PrintPrescriptionNoHeader', label: 'Footer Only (No Header)' },
  { value: 'PrintPrescriptionNoHeaderNoFooter', label: 'Blank Letterhead (No Header & No Footer)' },
  { value: 'PrintPrescriptionOnlyBigHeader', label: 'Only Big Header (Custom)' },
  { value: 'PrintPrescriptionSidebarLayout', label: 'Sidebar Specialties Layout (Left Points + Right Rx)' },
  { value: 'PrintPrescriptionPreprintedSidebar', label: 'Pre-printed Pad (Sidebar Left/Right + Custom Spacing)' },
];

export const PRIMARY_COLOR_PRESETS = [
  { name: 'Medical Blue', color: '#2b6cb0' },
  { name: 'Navy Blue', color: '#1e3a8a' },
  { name: 'Teal Green', color: '#0d9488' },
  { name: 'Emerald', color: '#047857' },
  { name: 'Crimson Red', color: '#b91c1c' },
  { name: 'Royal Purple', color: '#6d28d9' },
  { name: 'Slate Gray', color: '#334155' },
];

export const SECONDARY_COLOR_PRESETS = [
  { name: 'Dark Slate', color: '#2d3748' },
  { name: 'Pure Black', color: '#111827' },
  { name: 'Navy Charcoal', color: '#1e293b' },
  { name: 'Dark Gray', color: '#374151' },
  { name: 'Muted Brown', color: '#44403c' },
];

export const TIMING_SLOT_OPTIONS = [
  { key: 'morning', label: 'Morning (M)' },
  { key: 'afternoon', label: 'Afternoon (A)' },
  { key: 'evening', label: 'Evening (E)' },
  { key: 'night', label: 'Night (N)' },
];

export const calculateHeightMmFromImageUrl = (url) =>
  new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(Math.round(210 * (img.naturalHeight / img.naturalWidth)));
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

export const openPortalQrPrintWindow = ({
  title,
  clinicName,
  subtitle,
  qrUrl,
  accentColor = '#4f46e5',
  steps = [],
}) => {
  const printWin = window.open('', '_blank', 'width=640,height=800');
  if (!printWin) return false;

  const qrSvg = generateQrSvgString(qrUrl, { size: 220, fgColor: '#0f172a' });
  const stepsHtml = steps
    .map(
      (step, idx) =>
        `<li style="margin:6px 0;"><strong>${idx + 1}.</strong> ${escapeHtml(step)}</li>`
    )
    .join('');

  printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(title)} - ${escapeHtml(clinicName || 'Clinic')}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; text-align: center; padding: 36px; background: #fff; color: #0f172a; }
    .card { max-width: 440px; margin: 0 auto; border: 2px solid ${escapeHtml(accentColor)}33; border-radius: 24px; padding: 28px; }
    .clinic { font-size: 20px; font-weight: 800; margin: 0 0 6px; color: #0f172a; }
    .portal { font-size: 14px; font-weight: 700; color: ${escapeHtml(accentColor)}; margin: 0 0 18px; text-transform: uppercase; letter-spacing: 0.06em; }
    .qr-box { display: inline-block; padding: 16px; border: 1px solid #e2e8f0; border-radius: 16px; background: #fff; }
    .subtitle { font-size: 13px; color: #475569; margin: 16px 0 8px; }
    ul { text-align: left; font-size: 12px; color: #334155; background: #f8fafc; padding: 14px 18px; border-radius: 12px; list-style: none; margin: 14px 0 0; }
    .url { font-size: 11px; color: #64748b; word-break: break-all; margin-top: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <p class="clinic">${escapeHtml(clinicName || 'MedBrainix Clinic')}</p>
    <p class="portal">${escapeHtml(title)}</p>
    <div class="qr-box">${qrSvg}</div>
    ${subtitle ? `<p class="subtitle">${escapeHtml(subtitle)}</p>` : ''}
    ${stepsHtml ? `<ul>${stepsHtml}</ul>` : ''}
    <p class="url">${escapeHtml(qrUrl)}</p>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  printWin.document.close();
  return true;
};

export const inputCls =
  'w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 disabled:opacity-60';

export const labelCls =
  'block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5';

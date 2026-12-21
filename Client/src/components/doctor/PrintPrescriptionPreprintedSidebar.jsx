/**
 * PrintPrescriptionPreprintedSidebar.jsx
 * Professional Pre-printed Letterhead Prescription Template with Left/Right Sidebar Offset
 * Designed for clinics with pre-printed letterheads/pads having a sidebar on Left or Right.
 * Prints:
 *  - NO Header image/text (leaves configurable blank top space in mm)
 *  - NO Footer image/text (leaves configurable blank bottom space in mm)
 *  - NO Watermark (pre-printed pads already have stationary watermark/logos)
 *  - Sidebar Blank Offset on Left OR Right (27% width left empty, Rx content printed on opposite 73%)
 * MedBrainix AI Doctor System
 */

import React, { useState } from 'react';
import { generateQrSvgString } from '../../utils/qrSvg';
import { getPatientHCDisplay } from '../../utils/growthChartData';
import { formatDateIST } from '../../utils/date.util';
import { generatePrescriptionBlob as generateSidebarPrescriptionBlob } from './PrintPrescriptionSidebarLayout';
import {
  normalizeFollowUpValue,
  isZeroFollowUpValue,
  formatFollowUpHTML,
  formatClinicalFieldHtml,
  formatAdviceEntryHtml,
  getBulletPrintCss,
  buildClinicalEntries,
  getPrescriptionMedicineDisplay,
  getMedicationRouteFrequencyText
} from './PrintPrescription';
import {
  formatDoseQuantity,
  getDoseUnitDisplay,
  formatFoodRelationHtml,
  getFieldRules,
  getFrequencyDisplay,
  getSpecialInstructionLines,
  resolveTimingSlots,
} from '../../utils/medicationFormat.util';
import { parsePrintLines } from '../../utils/bulletText.util';
import { resolveProtectedFileUrl } from '../../utils/fileUrl.util';
import { sanitizePrintData } from '../../utils/htmlSanitizer.util';
import {
  estimateTestItemPx,
  estimateSequentialLayoutFallback,
  measureSequentialLayoutPx,
  paginateSequentialFlow
} from '../../utils/prescriptionPagination';

const SERVER_BASE = import.meta.env.VITE_API_BASE_URL
  ? import.meta.env.VITE_API_BASE_URL.replace('/api', '')
  : (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
    ? `http://${window.location.hostname}:5050`
    : 'http://localhost:5050');

const TIMING_LABELS = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  night: "Night",
};

const formatTiming = (timing) => {
  if (!timing) return "—";
  const arr = Array.isArray(timing)
    ? timing
    : Object.keys(timing).filter((k) => timing[k]);
  return arr.map((t) => TIMING_LABELS[t] || t).join(" · ") || "—";
};

const groupByCategory = (tests = []) =>
  tests.reduce((acc, t) => {
    const cat = typeof t === 'string' ? 'General' : (t.category || "General");
    const testObj = typeof t === 'string' ? { name: t, status: 'ACTIVE' } : t;
    (acc[cat] = acc[cat] || []).push(testObj);
    return acc;
  }, {});

export const buildPrintSnapshot = (consultation) => {
  const c = consultation || {};
  return {
    diagnosisProvisional: c.diagnosisProvisional || '',
    diagnosisNotes: c.diagnosisNotes || '',
    developmentHistory: c.developmentHistory || '',
    examination: c.examination || '',
    vitals: c.vitals || {},
    doctorAdvice: Array.isArray(c.doctorAdvice) ? c.doctorAdvice.map(a => ({ id: a.id, text: a.text, status: a.status || 'ACTIVE' })) : [],
    followUpDays: normalizeFollowUpValue(c.followUpDays),
    followUpValue: c.followUpValue ?? null,
    followUpUnit: c.followUpUnit ?? null,
    followUpDate: c.followUpDate ?? null,
    followUpInstructions: c.followUpInstructions || '',
    followUpStatus: c.followUpStatus || 'ACTIVE',
    medications: (c.medications || []).map(m => ({ id: m.id, name: m.name, dosage: m.dosage, duration: m.duration, status: m.status || 'ACTIVE' })),
    testsRecommended: (c.testsRecommended || []).map(t => (typeof t === 'string' ? { name: t, status: 'ACTIVE', category: 'General', urgency: 'routine', instructions: '' } : { id: t.id, name: t.name, status: t.status || 'ACTIVE', category: t.category || 'General', urgency: t.urgency || 'routine', instructions: t.instructions || '' }))
  };
};

export const hexToRgba = (hex, alpha = 1) => {
  if (!hex || typeof hex !== 'string') return `rgba(43, 108, 176, ${alpha})`;
  let c = hex.replace('#', '').trim();
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  const num = parseInt(c, 16);
  if (isNaN(num)) return `rgba(43, 108, 176, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const getPreprintedSidebarStyles = (
  primaryColor = '#2b6cb0',
  secondaryColor = '#2d3748',
  sidebarPosition = 'left',
  headerHeight = 56,
  footerHeight = 30,
  isPdf = false
) => {
  const primaryTintBg = hexToRgba(primaryColor, 0.08);
  const primaryTintBorder = hexToRgba(primaryColor, 0.25);

  const secondaryTintBg = hexToRgba(secondaryColor, 0.035);
  const secondaryBorder = hexToRgba(secondaryColor, 0.18);
  const secondaryLightBorder = hexToRgba(secondaryColor, 0.10);
  const secondaryGradient = `linear-gradient(180deg, ${hexToRgba(secondaryColor, 0.02)} 0%, ${hexToRgba(secondaryColor, 0.05)} 100%)`;

  const sidebarBorderCss = isPdf
    ? (sidebarPosition === 'right'
        ? `border-left: 2px solid ${primaryTintBorder}; padding: 2px 2px 2px 8px; visibility: visible;`
        : `border-right: 2px solid ${primaryTintBorder}; padding: 2px 8px 2px 2px; visibility: visible;`)
    : 'border: none; padding: 0; visibility: hidden;';

  const rxAreaPaddingCss = sidebarPosition === 'right' ? 'padding: 0 10px 0 0;' : 'padding: 0 0 0 10px;';

  return `
* { box-sizing: border-box; margin: 0; padding: 0; }

@page {
  size: A4 portrait;
  margin: 0 !important;
}

html, body {
  width: 210mm;
  height: auto;
  min-height: 297mm;
  font-family: 'Segoe UI', Arial, sans-serif;
  color: ${secondaryColor};
  background: #fff;
  margin: 0;
  padding: 0;
  overflow: visible;
}

.page {
  position: relative;
  width: 210mm;
  height: 297mm;
  max-height: 297mm;
  padding: 0;
  background: #fff;
  margin: 0 auto;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  overflow: hidden;
  page-break-before: avoid !important;
  page-break-inside: avoid !important;
  break-before: avoid !important;
  break-inside: avoid !important;
}
.page:not(:last-child) {
  page-break-after: always !important;
  break-after: page !important;
}
.page:last-child {
  page-break-after: auto !important;
  break-after: auto !important;
}
.page.no-header-pad { padding-top: 7mm !important; }
.page.no-footer-pad { padding-bottom: 8px !important; }

.page-content-padding {
  padding: 0 6mm;
  box-sizing: border-box;
  width: 100%;
}

.page-top {
  width: 100%;
  flex-shrink: 0;
  margin-bottom: 9mm;
}
.page.clinic-blank-mode .page-top,
.page.no-header-pad .page-top {
  margin-bottom: 4px;
}

.preprinted-header-placeholder {
  width: 100%;
  height: ${headerHeight}mm;
  min-height: ${headerHeight}mm;
  max-height: ${headerHeight}mm;
  overflow: hidden;
  background: transparent;
}

.page-body {
  width: 100%;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.page-bottom {
  width: 100%;
  flex-shrink: 0;
  margin-top: auto;
  margin-bottom: 0;
  padding-bottom: 0;
}

.clinic-header-container { width: 100%; overflow: hidden; margin-bottom: 3px; display: flex; align-items: flex-start; justify-content: center; }
.clinic-header-img { width: 100% !important; height: 100% !important; max-height: 100% !important; object-fit: contain !important; object-position: top center !important; display: block !important; }
.clinic-footer-container { width: 100%; overflow: hidden; margin-top: auto; padding-bottom: 0; margin-bottom: 0; box-sizing: border-box; display: flex; align-items: flex-end; justify-content: center; }
.clinic-footer-img { width: 100% !important; height: 100% !important; max-height: 100% !important; object-fit: contain !important; object-position: bottom center !important; display: block !important; }
.header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${primaryColor}; padding-bottom: 4px; margin-bottom: 4px; min-height: 80px; width: 100%; }
.header-info h1 { font-size: 18px; color: ${primaryColor}; margin: 0 0 3px 0; font-weight: 800; }
.header-info p { font-size: 11px; color: ${secondaryColor}; opacity: 0.9; margin: 0; line-height: 1.35; }

.page-bottom {
  width: 100%;
  flex-shrink: 0;
  margin-top: auto;
  margin-bottom: 0;
  padding-bottom: 0;
}

.preprinted-footer-placeholder {
  width: 100%;
  height: ${footerHeight}mm;
  min-height: ${footerHeight}mm;
  max-height: ${footerHeight}mm;
  overflow: hidden;
  background: transparent;
}

/* ═══ Pre-printed Pad Patient Line (Matches physical stationery slots) ═══ */
.preprinted-patient-row {
  position: relative;
  top: -1.5mm;
  display: flex;
  align-items: center;
  width: 100%;
  height: 22px;
  font-size: 13.5px;
  color: #1a202c;
  white-space: nowrap;
  box-sizing: border-box;
  overflow: visible;
  line-height: 1.1;
}
.preprinted-slot-name {
  width: 47.5%;
  min-width: 47.5%;
  max-width: 47.5%;
  display: flex;
  align-items: center;
  overflow: hidden;
  white-space: nowrap;
}
.preprinted-spacer-name {
  display: inline-block;
  width: 25mm;
  min-width: 25mm;
  flex-shrink: 0;
}
.preprinted-slot-age {
  width: 15.5%;
  min-width: 15.5%;
  max-width: 15.5%;
  display: flex;
  align-items: center;
  overflow: hidden;
  white-space: nowrap;
}
.preprinted-spacer-age {
  display: inline-block;
  width: 15.5mm;
  min-width: 15.5mm;
  flex-shrink: 0;
}
.preprinted-slot-sex {
  width: 12%;
  min-width: 12%;
  max-width: 12%;
  display: flex;
  align-items: center;
  overflow: hidden;
  white-space: nowrap;
}
.preprinted-spacer-sex {
  display: inline-block;
  width: 9.5mm;
  min-width: 9.5mm;
  flex-shrink: 0;
}
.preprinted-slot-date {
  width: 25%;
  min-width: 25%;
  max-width: 25%;
  display: flex;
  align-items: center;
  overflow: hidden;
  white-space: nowrap;
}
.preprinted-spacer-date {
  display: inline-block;
  width: 13mm;
  min-width: 13mm;
  flex-shrink: 0;
}
.preprinted-val {
  font-weight: 700;
  color: #1a202c;
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.patient-info-bar { width: 100%; margin-bottom: 3px; height: 25px; overflow: hidden; }
.patient-info-line { display: flex; align-items: center; gap: 14px; width: 100%; padding: 1px 2px 3px 2px; border-bottom: 1.5px solid ${primaryTintBorder}; font-size: 11px !important; color: ${secondaryColor}; white-space: nowrap; }
.patient-info-item { display: inline-flex; align-items: center; gap: 4px; }
.patient-info-item .p-lbl { font-weight: 700; color: ${secondaryColor}; font-size: 11px !important; }
.patient-info-item .p-val { color: ${secondaryColor}; font-weight: 500; font-size: 11px !important; }

.patient-box { border: none; padding: 1px 0; background: transparent; width: 100%; }
.patient-box p { font-size: 11px !important; line-height: 1.3; margin: 1.5px 0; color: ${secondaryColor}; word-break: break-word; overflow-wrap: anywhere; }
.patient-box b { color: ${secondaryColor}; font-weight: 800; font-size: 11px !important; }
${getBulletPrintCss({ clinicalFontSize: '11px', clinicalColor: secondaryColor, important: true })}

.stacked-section { width: 100%; margin-bottom: 3px; }

.vitals-box { border: none; padding: 1px 0; background: transparent; margin-bottom: 3px; page-break-inside: avoid; }
.vitals-title { font-size: 10.5px !important; font-weight: 800; color: ${primaryColor} !important; text-transform: uppercase; letter-spacing: 0.5px; border-left: 2px solid ${primaryColor}; padding-left: 5px; margin-bottom: 2px; line-height: 1.2; }
.vitals-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 1fr)); gap: 4px; }
.vitals-inline { display: flex; flex-wrap: wrap; gap: 0; padding: 1px 0 1px 5px; font-size: 11px !important; line-height: 1.25; color: ${secondaryColor}; }
.vitals-inline span { white-space: nowrap; font-size: 11px !important; }
.vitals-inline span + span::before { content: '|'; color: #718096; margin: 0 6px; }
.vitals-inline b { font-size: 11px !important; margin-right: 2px; color: ${secondaryColor}; font-weight: 800; }
.vital-item { text-align: left; border: none; padding: 1px 0; background: transparent; }
.vital-item small { font-size: 9px !important; text-transform: uppercase; color: ${secondaryColor}; opacity: 0.75; letter-spacing: 0.4px; display: block; font-weight: 700; }
.vital-item p { font-weight: 800; font-size: 11px !important; color: ${secondaryColor}; margin: 0; line-height: 1.2; }

.section-title { font-size: 10.5px !important; font-weight: 800; color: ${primaryColor} !important; text-transform: uppercase; letter-spacing: 0.5px; border-left: 2px solid ${primaryColor}; padding-left: 5px; margin-bottom: 2px; line-height: 1.2; }

.reprint-shift-up { margin-top: 0mm !important; margin-left: 0mm !important; }

table.meds-table { width: 100%; border-collapse: collapse; margin-top: 2px; }
table.meds-table tr { page-break-inside: avoid; }
table.meds-table thead th { background: transparent !important; color: ${primaryColor} !important; text-align: left !important; padding: 3px 4px !important; font-size: 10.5px !important; border: none !important; border-bottom: 1px solid ${primaryTintBorder} !important; font-weight: 700 !important; text-transform: none !important; letter-spacing: normal !important; line-height: 1.25 !important; vertical-align: top !important; }
table.meds-table td { padding: 3px 4px !important; font-size: 10.5px !important; border: none !important; border-bottom: 1px solid ${secondaryLightBorder} !important; color: ${secondaryColor} !important; background: transparent !important; line-height: 1.25 !important; vertical-align: top !important; }
table.meds-table td b { font-size: 10.5px !important; font-weight: 700 !important; color: #1a202c; }
table.meds-table td.med-note,
table.meds-table td.med-note span { font-size: 9.5px !important; color: #4a5568 !important; }
table.meds-table tbody tr,
table.meds-table tbody tr:nth-child(even),
table.meds-table tbody tr:nth-child(odd) { background-color: transparent !important; background: transparent !important; }

/* Chrome Ghost: In Same Paper Mode, hide all table thead borders, background & text */
table.meds-table.chrome-ghost thead,
table.meds-table.chrome-ghost thead tr,
table.meds-table.chrome-ghost thead th,
table.meds-table.chrome-ghost th,
.chrome-ghost th {
  color: transparent !important;
  background: transparent !important;
  border: none !important;
  border-color: transparent !important;
  box-shadow: none !important;
  outline: none !important;
}

/* Chrome Ghost table body: ghost rows (already printed) have transparent borders & text */
.chrome-ghost tbody tr.row-ghost td {
  border-color: transparent !important;
  color: transparent !important;
  background: transparent !important;
}
.chrome-ghost.meds-table tr.empty-row td { border-color: transparent !important; }

/* Newly added rows in samePaperMode: MUST have visible table borders and dark ink */
table.meds-table tbody tr.row-new td,
table.meds-table.chrome-ghost tbody tr.row-new td {
  border: 1px solid ${secondaryLightBorder} !important;
  color: ${secondaryColor} !important;
  background: transparent !important;
  visibility: visible !important;
  opacity: 1 !important;
}
table.meds-table tbody tr.row-new td b,
table.meds-table.chrome-ghost tbody tr.row-new td b {
  color: #1a202c !important;
  font-weight: 700 !important;
  visibility: visible !important;
}

.tests-box { border: none; background: transparent; padding: 2px 0; width: 100%; }
.test-cat-heading { color: ${primaryColor}; font-size: 13.5px !important; font-weight: 800; text-transform: uppercase; display: block; padding: 1px 0 2px 0; line-height: 1.2; }
.tests-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.tests-box.box-ghost .test-item.item-ghost,
.tests-box.box-ghost .test-item.item-ghost * { color: transparent !important; border-color: transparent !important; }

/* Newly added tests in samePaperMode: MUST have visible text and checkbox */
.tests-box.box-ghost .test-item.item-new,
.tests-box.box-ghost .test-item.item-new * {
  color: ${secondaryColor} !important;
  visibility: visible !important;
  opacity: 1 !important;
}
.tests-box.box-ghost .test-item.item-new .test-checkbox {
  border: 1px solid ${secondaryBorder} !important;
  visibility: visible !important;
}

.patient-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.advice-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.followup-box.box-ghost,
.followup-box.box-ghost *,
.followup-box.hide-ink,
.followup-box.hide-ink * { border-color: transparent !important; background: transparent !important; color: transparent !important; visibility: hidden !important; }

table.meds-table tr.empty-row td { height: 18px !important; border: 1px solid ${secondaryLightBorder} !important; color: transparent !important; background: transparent !important; }
tr.row-ghost td { color: transparent !important; border-color: transparent !important; background: transparent !important; text-decoration: none !important; vertical-align: top !important; }
tr.row-ghost td * { color: transparent !important; text-decoration: none !important; }
tr.row-ghost td b,
tr.row-ghost td span { color: transparent !important; text-decoration: none !important; }

/* Normal Cancelled / Discontinued Medications (Strikethrough in Red) */
tr.med-cancelled td,
tr.med-cancelled td b,
tr.med-cancelled td span {
  text-decoration: line-through !important;
  text-decoration-color: #e53e3e !important;
  -webkit-text-decoration-color: #e53e3e !important;
  text-decoration-thickness: 2.5px !important;
  color: #9b2c2c !important;
  opacity: 0.9 !important;
  vertical-align: top !important;
}
tr.med-cancelled {
  background-color: rgba(229, 62, 62, 0.05) !important;
}

/* NEWLY CANCELLED items in samePaperMode — clean single-strike per wrapped line, aligned to top */
tr.newly-cancelled td {
  color: transparent !important;
  border-color: transparent !important;
  background: transparent !important;
  vertical-align: top !important;
  text-decoration: line-through !important;
  text-decoration-color: #e53e3e !important;
  -webkit-text-decoration-color: #e53e3e !important;
  text-decoration-thickness: 2.5px !important;
}
tr.newly-cancelled td b,
tr.newly-cancelled td span {
  color: transparent !important;
}
.test-item { display: flex; align-items: flex-start; position: relative; margin-bottom: 2px; font-size: 11px !important; color: ${secondaryColor}; line-height: 1.3; width: 100%; }
.test-item span { font-size: 11px !important; line-height: 1.3; }
.test-checkbox { width: 10px; height: 10px; min-width: 10px; min-height: 10px; border: 1px solid ${secondaryBorder}; margin-right: 5px; margin-top: 2.5px; border-radius: 2px; display: inline-block; flex-shrink: 0; }

.test-instruction-row { display: flex; align-items: flex-start; position: relative; font-size: 9.5px !important; color: ${secondaryColor}; opacity: 0.9; margin-left: 15px; margin-top: 1px; margin-bottom: 2px; line-height: 1.25; max-width: calc(100% - 15px); }
.test-instruction-row span { font-size: 9.5px !important; line-height: 1.25; }

/* Ghost / already printed on paper: blank ink */
.test-item.item-ghost { color: transparent !important; }
.test-item.item-ghost span { color: transparent !important; }
.test-item.item-ghost .test-checkbox { border-color: transparent !important; background: transparent !important; }
.test-instruction-row.inst-ghost { color: transparent !important; }
.test-instruction-row.inst-ghost span { color: transparent !important; }

/* Newly Cancelled on Same Paper Mode: Hide black text & checkbox ink, draw clean RED STROKE across item text */
.test-item.test-newly-cancelled { color: transparent !important; }
.test-item.test-newly-cancelled span {
  color: transparent !important;
  text-decoration: line-through !important;
  text-decoration-color: #e53e3e !important;
  -webkit-text-decoration-color: #e53e3e !important;
  text-decoration-thickness: 2.5px !important;
}
.test-item.test-newly-cancelled .test-checkbox { border-color: transparent !important; background: transparent !important; text-decoration: none !important; }

.test-instruction-row.inst-newly-cancelled { color: transparent !important; }
.test-instruction-row.inst-newly-cancelled span {
  color: transparent !important;
  text-decoration: line-through !important;
  text-decoration-color: #e53e3e !important;
  -webkit-text-decoration-color: #e53e3e !important;
  text-decoration-thickness: 2px !important;
}

/* Normal Cancelled (fallback if rendered on normal print) */
.test-item.test-cancelled { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important; opacity: 0.85; }
.test-item.test-cancelled span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important; }
.test-instruction-row.inst-cancelled { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; color: #9b2c2c !important; opacity: 0.85; }
.test-instruction-row.inst-cancelled span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; color: #9b2c2c !important; }

.advice-inline { margin-top: 0; width: 100%; }
.advice-box { height: auto; padding: 1px 0; font-size: 11px !important; line-height: 1.3; word-wrap: break-word; overflow-wrap: break-word; color: ${secondaryColor}; width: 100%; border: none; background: transparent; }
.advice-line, .advice-box p, .advice-box div { font-size: 11px !important; line-height: 1.3; margin-bottom: 1.5px; word-wrap: break-word; overflow-wrap: break-word; color: ${secondaryColor}; }

.block-cancelled { text-decoration: line-through; text-decoration-color: #e53e3e; text-decoration-thickness: 2px; color: #9b2c2c !important; background-color: #fff5f5 !important; opacity: 0.85; }
.block-newly-cancelled { color: transparent !important; background-color: transparent !important; position: relative; }
.block-newly-cancelled::after { content: ''; position: absolute; top: 50%; left: 6px; right: 6px; transform: translateY(-50%); height: 3px; background-color: #e53e3e; border-radius: 2px; visibility: visible; }

.bottom-instructions .section-title { font-size: 10.5px !important; border-left-width: 2px; padding-left: 5px; margin-bottom: 2px; }
.followup-box { height: auto; padding: 2px 0; font-size: 10.5px !important; line-height: 1.35; color: ${secondaryColor}; border: none; background: transparent; }
.page-number-line { text-align: right; font-size: 9px !important; font-weight: 700; color: ${secondaryColor}; opacity: 0.85; margin-top: 2px; letter-spacing: 0.3px; }
.followup-box p, .followup-box b { font-size: 10.5px !important; color: ${secondaryColor}; }
.bottom-instructions { margin-top: 2px; margin-bottom: 2px; page-break-inside: avoid; }

.footer-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  width: 100%;
  page-break-inside: avoid;
  margin-bottom: 1px;
}
.footer-portal-info { text-align: left; max-width: 60%; padding-bottom: 1px; }
.portal-qr-group { display: flex; align-items: flex-end; gap: 14px; }
.portal-qr-wrapper { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 3px; }
.portal-qr-code { padding: 2px; background: #ffffff; border: 1px solid #cbd5e0; border-radius: 4px; display: inline-block; line-height: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
.portal-info-row { font-size: 8px; line-height: 1.3; }
.portal-info-label { font-weight: 700; color: ${primaryColor}; margin-right: 3px; font-size: 8px; text-transform: uppercase; letter-spacing: 0.2px; }
.portal-info-url { color: ${secondaryColor}; font-weight: 600; font-size: 8px; word-break: break-all; }
.footer-sig { text-align: center; width: 150px; max-width: 150px; overflow: hidden; margin: 0 6mm 5mm auto; }
.footer-sig img { height: 32px; max-height: 32px; width: 100%; object-fit: contain; display: block; margin: 0 auto 1px auto; }
.sig-name { font-size: 11.5px !important; font-weight: 700; color: ${secondaryColor}; border-top: 1.5px solid ${primaryColor}; padding-top: 2px; min-width: 110px; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sig-details { font-size: 9px !important; color: ${secondaryColor}; opacity: 0.85; line-height: 1.25; margin-top: 1px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.hide-ink { visibility: hidden !important; }
.show-ink { visibility: visible !important; }

/* ═══ FLEX BASED OFFSET & SIDEBAR STYLES ═══ */
.sidebar-layout-body {
  width: 100%;
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  margin: 0;
  padding: 0;
}
.specialties-sidebar-cell {
  width: 27%;
  flex: 0 0 27%;
  min-width: 27%;
  max-width: 27%;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  ${sidebarBorderCss}
}
.rx-main-area-cell {
  width: 73%;
  flex: 1 1 73%;
  min-width: 0;
  max-width: 73%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  ${rxAreaPaddingCss}
  position: relative;
  box-sizing: border-box;
}
.rx-main-area-cell.full-width {
  width: 100%;
  flex: 1 1 100%;
  max-width: 100%;
  padding-left: 0;
  padding-right: 0;
}

.specialties-sidebar {
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
}
.sidebar-heading {
  font-size: 14px !important;
  font-weight: 800 !important;
  color: ${primaryColor} !important;
  margin-bottom: 6px;
  padding-bottom: 3px;
  border-bottom: 1.5px solid ${primaryTintBorder};
  text-align: center;
  letter-spacing: 0.5px;
}
.sidebar-point {
  display: flex;
  align-items: flex-start;
  font-size: 11px !important;
  color: ${secondaryColor};
  margin-bottom: 4px;
  line-height: 1.35;
  font-weight: 500;
}
.sidebar-bullet {
  color: ${primaryColor};
  font-weight: 900;
  margin-right: 4px;
  margin-top: 1px;
  font-size: 11px !important;
  flex-shrink: 0;
}

.rx-main-area { width: 100%; flex: 1 1 auto; min-height: 0; position: relative; display: flex; flex-direction: column; }
.rx-content { position: relative; z-index: 1; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.rx-flow-content { flex: 1 1 auto; min-height: 0; overflow: hidden; }
.rx-bottom-pinned { flex-shrink: 0; padding-top: 4px; }

@media print {
  @page {
    size: A4 portrait;
    margin: 0 !important;
  }
  html, body {
    width: 210mm !important;
    height: auto !important;
    min-height: 297mm !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
    background: #fff;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .page {
    width: 210mm !important;
    height: 297mm !important;
    max-height: 297mm !important;
    padding: 0 !important;
    margin: 0 !important;
    border: none !important;
    box-shadow: none !important;
    overflow: hidden !important;
  }
  .page:not(:last-child) {
    page-break-after: always !important;
    break-after: page !important;
  }
  .page:last-child {
    page-break-after: auto !important;
    break-after: auto !important;
  }
  .page.no-header-pad { padding-top: 7mm !important; }
  .page.no-footer-pad { padding-bottom: 8px !important; }
  .hide-ink { visibility: hidden !important; }
  .show-ink { visibility: visible !important; }
  table.meds-table th,
  table.meds-table td { vertical-align: top !important; }
  tr.med-cancelled td { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; vertical-align: top !important; }
  .test-item.test-cancelled { text-decoration: line-through !important; color: #e53e3e !important; }
  .block-cancelled { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
  tr.newly-cancelled td { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; vertical-align: top !important; }
  tr.newly-cancelled td b,
  tr.newly-cancelled td span { color: transparent !important; }
  .test-item.test-newly-cancelled span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; }
  .test-instruction-row.inst-newly-cancelled span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
  .block-newly-cancelled::after { visibility: visible !important; background-color: #e53e3e !important; }
  table.meds-table.chrome-ghost thead th,
  table.meds-table.chrome-ghost th {
    border: none !important;
    border-color: transparent !important;
    color: transparent !important;
    background: transparent !important;
    box-shadow: none !important;
    outline: none !important;
  }
  table.meds-table tbody tr.row-new td,
  table.meds-table.chrome-ghost tbody tr.row-new td {
    border: 1px solid ${secondaryLightBorder} !important;
    color: ${secondaryColor} !important;
    visibility: visible !important;
  }
  table.meds-table tbody tr.row-new td b,
  table.meds-table.chrome-ghost tbody tr.row-new td b {
    color: #1a202c !important;
    visibility: visible !important;
  }
  .tests-box.box-ghost .test-item.item-new,
  .tests-box.box-ghost .test-item.item-new * {
    color: ${secondaryColor} !important;
    visibility: visible !important;
  }
  .tests-box.box-ghost .test-item.item-new .test-checkbox {
    border: 1px solid ${secondaryBorder} !important;
    visibility: visible !important;
  }
  tr.row-ghost td,
  tr.row-ghost td * {
    color: transparent !important;
    border-color: transparent !important;
    background: transparent !important;
    text-decoration: none !important;
  }
  .followup-box.box-ghost,
  .followup-box.box-ghost *,
  .followup-box.hide-ink,
  .followup-box.hide-ink * {
    color: transparent !important;
    border-color: transparent !important;
    background: transparent !important;
    visibility: hidden !important;
  }
}
`;
};

/**
 * formatPatientAge — calculates accurate age from date_of_birth.
 * Priority: DOB (Days → Months → Years) → stored integer age → "—"
 */
const formatPatientAge = (patient) => {
  if (patient?.date_of_birth) {
    const today = new Date();
    const birth = new Date(patient.date_of_birth);
    const diffMs = today - birth;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 30) {
      return diffDays <= 1 ? '1 Day' : `${diffDays} Days`;
    }
    const months = Math.floor(diffDays / 30.4375);
    if (months < 12) {
      return months === 1 ? '1 Month' : `${months} Months`;
    }
    // Exact years
    let years = today.getFullYear() - birth.getFullYear();
    const mo = today.getMonth() - birth.getMonth();
    if (mo < 0 || (mo === 0 && today.getDate() < birth.getDate())) years--;
    return `${Math.max(1, years)} Yrs`;
  }
  // Fallback: use stored integer age
  if (patient?.age != null) {
    return patient.age === 0 ? '< 1 Yr' : `${patient.age} Yrs`;
  }
  return '—';
};

const buildPreprintedPlan = (rawPatient, rawConsultation, rawDoctorProfile, options = {}) => {
  const { patient, consultationData: consultation, doctorProfile } = sanitizePrintData(rawPatient, rawConsultation, rawDoctorProfile);
  const isPdf = Boolean(options.isPdf);
  const {
    showVitals = true,
    showNotesAndDiagnosis = true,
    showMedications = true,
    showTests = true,
    showAdvice = true,
    showFollowUp = true,
    samePaperMode = false,
    blankPaperMode = false,
    showHeader = true,
    showFooter = true,
    showSidebar = true,
    contShowHeader = showHeader,
    contShowFooter = showFooter,
    contShowSidebar = showSidebar,
    multiPageMode = 'continuation',
    blankHeader = false,
    blankVitalsDiagnosis = false,
    previousSnapshot = null
  } = options;
  const alternateOddEven = multiPageMode === 'alternate';
  const useClinicLayout = isPdf || Boolean(blankPaperMode);

  const clinicInfo = doctorProfile?.clinic_info || {};
  const clinicId = clinicInfo.id || doctorProfile?.clinic_id || clinicInfo.clinic_id || patient?.clinic_id || '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const showSelfRegQr = clinicInfo.show_self_reg_qr_on_rx === true || clinicInfo.show_self_reg_qr_on_rx === 1 || clinicInfo.show_self_reg_qr_on_rx === '1' || clinicInfo.show_self_reg_qr_on_rx === 'true';
  const showHistoryPortalQr = clinicInfo.show_history_portal_qr_on_rx === true || clinicInfo.show_history_portal_qr_on_rx === 1 || clinicInfo.show_history_portal_qr_on_rx === '1' || clinicInfo.show_history_portal_qr_on_rx === 'true';
  const publicTokenQuery = clinicInfo.public_token ? `?pt=${encodeURIComponent(clinicInfo.public_token)}` : '';
  const selfRegisterUrl = (showSelfRegQr && clinicId && origin) ? `${origin}/self-register/${clinicId}${publicTokenQuery}` : '';
  const selfRegisterQrSvg = selfRegisterUrl ? generateQrSvgString(selfRegisterUrl, 44) : '';
  const patientPortalUrl = (showHistoryPortalQr && clinicId && origin) ? `${origin}/patient-portal/${clinicId}${publicTokenQuery}` : '';
  const patientPortalQrSvg = patientPortalUrl ? generateQrSvgString(patientPortalUrl, 44) : '';
  const sidebarPosition = options.preprintedSidebarPosition || clinicInfo.preprinted_sidebar_position || 'left';
  const headerHeight = options.headerHeight ?? options.preprintedHeaderHeight ?? clinicInfo.preprinted_header_height ?? 56;
  const footerHeight = options.footerHeight ?? options.preprintedFooterHeight ?? clinicInfo.preprinted_footer_height ?? 30;
  const primaryColor = options.primaryColor || clinicInfo.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || clinicInfo.secondary_color || '#2d3748';

  const headerImgUrl = clinicInfo.header_image;
  const footerImgUrl = clinicInfo.footer_image;
  const logoUrl = clinicInfo.logo || doctorProfile?.logo || doctorProfile?.clinic_logo;

  const hideTopHeader = samePaperMode || blankHeader;

  // Helpers to identify medication/test across diffs
  // KEY DESIGN: Use id when available (most reliable).
  // Fallback: name+dosage only — duration is excluded because it can appear as
  // "30" in the snapshot but "30 Days" in the live data, causing false mismatches.
  const normDuration = (d) => String(d || '').replace(/\s*(days?|months?|weeks?|years?)\s*/gi, '').trim();
  const getMedKey    = (m) => (m?.id != null ? `id:${m.id}` : `${(m?.name||'').toLowerCase().trim()}|${(m?.dosage||'').toLowerCase().trim()}`);
  const getMedKeyAlt = (m) => `${(m?.name||'').toLowerCase().trim()}`; // name-only fallback
  const getTestKey   = (t) => (typeof t === 'string' ? `n:${t.toLowerCase().trim()}` : (t?.id != null ? `id:${t.id}` : `n:${(t?.name||'').toLowerCase().trim()}`));

  const prevMedMap     = new Map((previousSnapshot?.medications || []).map(m => [getMedKey(m), m.status || 'ACTIVE']));
  const prevMedNameMap = new Map((previousSnapshot?.medications || []).map(m => [getMedKeyAlt(m), m.status || 'ACTIVE']));
  const prevTestMap    = new Map((previousSnapshot?.testsRecommended || []).map(t => [getTestKey(t), (typeof t === 'string' ? 'ACTIVE' : (t.status || 'ACTIVE'))]));
  // Helper: look up prevStatus with primary key first, then name-only fallback
  const getPrevMedStatus = (m) => {
    const primary = prevMedMap.get(getMedKey(m));
    if (primary !== undefined) return primary;
    return prevMedNameMap.get(getMedKeyAlt(m));
  };

  const diagnosisUnchanged = !!previousSnapshot &&
    (previousSnapshot.diagnosisProvisional || '') === (consultation?.diagnosisProvisional || '') &&
    (previousSnapshot.diagnosisNotes || '') === (consultation?.diagnosisNotes || '') &&
    (previousSnapshot.developmentHistory || '') === (consultation?.developmentHistory || '') &&
    (previousSnapshot.examination || '') === (consultation?.examination || '') &&
    JSON.stringify(previousSnapshot.vitals || {}) === JSON.stringify(consultation?.vitals || {});

  const hideVitalsDiag = samePaperMode ? (previousSnapshot ? diagnosisUnchanged : true) : blankVitalsDiagnosis;
  const chromeAlreadyPrinted = samePaperMode && !!previousSnapshot;
  const chromeClass = chromeAlreadyPrinted ? 'hide-ink' : '';
  const prevTestCategorySet = new Set((previousSnapshot?.testsRecommended || []).map(t => t.category || 'General'));

  const today = formatDateIST(new Date(), "DD MMM YYYY");

  const {
    diagnosisProvisional = "",
    diagnosisNotes = "",
    developmentHistory = "",
    examination: rawExamination = "",
    chiefComplaint: rawChiefComplaint = "",
    history: rawHistory = "",
    testsRecommended = [],
    medications = [],
    followUpDays = '0',
    followUpValue = null,
    followUpUnit = null,
    followUpDate = null,
    followUpInstructions = "",
    followUpStatus = "ACTIVE",
    vitals = {}
  } = consultation || {};

  const chiefComplaint = rawChiefComplaint || patient?.chief_complaint || patient?.chiefComplaint || "";
  const history = rawHistory || patient?.history || "";
  const examination = rawExamination || patient?.examination || "";

  const birthHistory = (() => {
    if (!patient?.birth_history) return null;
    if (typeof patient.birth_history === 'string') {
      try { return JSON.parse(patient.birth_history); } catch (e) { return null; }
    }
    return typeof patient.birth_history === 'object' ? patient.birth_history : null;
  })();

  const formatBirthHistorySummary = (bh) => {
    if (!bh) return '';
    const parts = [];
    if (bh.term_status) parts.push(bh.term_status);
    if (bh.birth_weight) parts.push(`BW: ${bh.birth_weight}kg`);
    if (bh.cried_after_birth !== null && bh.cried_after_birth !== undefined) {
      parts.push(bh.cried_after_birth ? 'Cried immediately' : 'Delayed cry');
    }
    if (bh.resuscitation) parts.push('Resuscitation required');
    if (bh.nicu_stay && Number(bh.nicu_stay) > 0) parts.push(`NICU: ${bh.nicu_stay}d`);
    if (bh.vent_support) parts.push(`Vent: ${bh.vent_days ? `${bh.vent_days}d` : 'Yes'}`);
    if (bh.jaundice) parts.push(`Jaundice: ${bh.phototherapy ? 'Phototherapy' : 'Yes'}`);
    if (bh.exchange_transfusion) parts.push('Exch. Transfusion');
    if (bh.neonatal_seizures) parts.push('Seizures');
    if (bh.hypoglycemia) parts.push('Hypoglycemia');
    return parts.join(', ');
  };
  const birthHistorySummary = formatBirthHistorySummary(birthHistory);

  // Helper: is this item re-activated (was CANCELLED in snapshot, now ACTIVE) in same-paper mode?
  const isMedReactivated = (m) => samePaperMode && previousSnapshot && prevMedMap.get(getMedKey(m)) === 'CANCELLED' && m.status !== 'CANCELLED';
  const isTestReactivated = (t) => samePaperMode && previousSnapshot && prevTestMap.get(getTestKey(t)) === 'CANCELLED' && (typeof t === 'string' ? true : t.status !== 'CANCELLED');

  const sortedMedications = [...medications]
    .filter(m => samePaperMode || m.status !== 'CANCELLED')
    .sort((a, b) => {
      // Re-activated items sort to the bottom (like new items) in samePaperMode
      const aReactivated = isMedReactivated(a) ? 1 : 0;
      const bReactivated = isMedReactivated(b) ? 1 : 0;
      if (aReactivated !== bReactivated) return aReactivated - bReactivated;
      const orderA = typeof a.display_order === 'number' ? a.display_order : 999;
      const orderB = typeof b.display_order === 'number' ? b.display_order : 999;
      return orderA - orderB;
    });

  const sortedTests = [...testsRecommended]
    .filter(t => samePaperMode || (typeof t === 'object' && t !== null ? t.status !== 'CANCELLED' : true))
    .sort((a, b) => {
      // Re-activated tests sort to the bottom in samePaperMode
      const aReactivated = isTestReactivated(a) ? 1 : 0;
      const bReactivated = isTestReactivated(b) ? 1 : 0;
      if (aReactivated !== bReactivated) return aReactivated - bReactivated;
      const orderA = typeof a.display_order === 'number' ? a.display_order : 999;
      const orderB = typeof b.display_order === 'number' ? b.display_order : 999;
      return orderA - orderB;
    });

  const hcDisplay = getPatientHCDisplay(patient, vitals);
  const filledVitals = [
    { label: "BP", value: vitals.bp || patient?.bp },
    { label: "PULSE", value: vitals.pulse_rate || patient?.pulse_rate },
    { label: "TEMP", value: (vitals.temperature || patient?.temperature) ? `${vitals.temperature || patient?.temperature}°F` : null },
    { label: "WT", value: (vitals.weight || patient?.weight) ? `${vitals.weight || patient?.weight} kg` : null },
    { label: "HT", value: vitals.height ? `${vitals.height} cm` : null },
    { label: "BMI", value: vitals.bmi },
    { label: "SPO2", value: (vitals.spo2 || patient?.spo2) ? `${vitals.spo2 || patient?.spo2}%` : null },
    { label: "RESP", value: vitals.respiratory_rate ? `${vitals.respiratory_rate}/min` : null },
    { label: "SUGAR", value: vitals.sugar ? `${vitals.sugar} mg/dL` : null },
    { label: "HC", value: hcDisplay.text }
  ].filter(v => Boolean(v.value));

  const vitalsList = filledVitals.length > 0 ? filledVitals : [
    { label: "BP", value: "" },
    { label: "TEMP", value: "" },
    { label: "WT", value: "" },
    { label: "SPO2", value: "" }
  ];

  const medItemEntries = sortedMedications.map((med, idx) => {
    const isCancelled = med.status === 'CANCELLED';
    const cleanInstructions = med.instructions ? med.instructions.replace(/^DOCTOR ADVICE\s*/i, '') : '';
    const prevStatus = getPrevMedStatus(med);
    const isNewlyAdded = med.isSaved === false || prevStatus === undefined;
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && !isNewlyAdded && !isCancelled && !isReactivated && prevStatus === (med.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;
    const rowClass = [
      isCancelledOnSamePaper ? 'newly-cancelled' : (isCancelled ? 'med-cancelled' : ''),
      isUnchangedSincePrint ? 'row-ghost' : '',
      (samePaperMode && isNewlyAdded && !isCancelled) ? 'row-new' : ''
    ].filter(Boolean).join(' ');

    const cancelledStyle = (!samePaperMode && isCancelled) ? 'text-decoration: line-through !important; text-decoration-color: #e53e3e !important; -webkit-text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important;' : '';
    const cancelledRowBg = isCancelledOnSamePaper ? '' : (isCancelled ? 'background-color: rgba(229, 62, 62, 0.05);' : '');

    const { name: printableName, composition } = getPrescriptionMedicineDisplay(med);
    const medRules = getFieldRules(med.medicine_type);
    const isStat = /^stat(?:\b|\s*\()/i.test(String(med.frequency || '').trim());
    const timingSlots = resolveTimingSlots(
      options.timingSlots ?? doctorProfile?.clinic_info?.prescription_timing_slots ?? doctorProfile?.clinic_info?.timing_slots,
      sortedMedications
    );
    const freqDisplay = getFrequencyDisplay(med, timingSlots);
    const freqSubLines = [
      ...(freqDisplay.sub ? [freqDisplay.sub] : []),
      ...getSpecialInstructionLines(med, ''),
    ];
    const freqHtml = `${freqDisplay.main ? `<div style="${cancelledStyle}">${freqDisplay.main}</div>` : ''}${freqSubLines.length ? `<div style="font-size:9px;line-height:1.2;opacity:0.85;margin-top:1px;${cancelledStyle}">${freqSubLines.join(' · ')}</div>` : ''}`;
    const qtyText = med.quantity !== undefined && med.quantity !== null && String(med.quantity).trim() !== '' ? `Qty ${String(med.quantity).trim()}` : '';
    const durationVal = isStat ? '' : (med.duration || '');
    const durationHtml = `${durationVal ? `<div style="${cancelledStyle}">${durationVal}</div>` : ''}${qtyText ? `<div style="font-size:9px;line-height:1.2;opacity:0.85;${cancelledStyle}">${qtyText}</div>` : ''}`;
    const doseText = medRules.dosage
      ? (med.dose_unit ? formatDoseQuantity(med.dosage) : String(med.dosage || '').trim())
      : (!med.dose_unit && String(med.dosage || '').trim() ? String(med.dosage).trim() : '');
    const doseUnitText = medRules.doseUnit ? getDoseUnitDisplay(med) : '';
    const dosageDisplay = doseUnitText || doseText;
    const routeDisplay = medRules.route ? String(med.route || '').trim() : '';
    const makeHtml = (probeAttr = '') => `
      <tr class="${rowClass}" style="${cancelledRowBg}" ${probeAttr}>
        <td style="${cancelledStyle}"><b style="${cancelledStyle}">${printableName}</b>${composition ? `<div style="font-size:9px;line-height:1.15;margin-top:1px;${cancelledStyle}">(${composition})</div>` : ''}</td>
        <td style="${cancelledStyle}">${dosageDisplay}</td>
        <td style="${cancelledStyle}">${freqHtml}</td>
        <td style="${cancelledStyle}">${routeDisplay}</td>
        <td style="${cancelledStyle}">${durationHtml}</td>
        <td style="${cancelledStyle}">${isStat || !medRules.food ? '' : formatFoodRelationHtml(med.foodRelation)}</td>
      </tr>
      ${cleanInstructions ? `
        <tr class="${rowClass}" style="${cancelledRowBg}" ${probeAttr}>
          <td colspan="6" class="med-note" style="${cancelledStyle}">&#x21B3; <span style="${cancelledStyle}">${cleanInstructions}</span></td>
        </tr>
      ` : ""}
    `;
    return { med, idx, makeHtml };
  });

  const renderMedsTable = (entries, isProbe = false) => `
    <table class="meds-table ${chromeAlreadyPrinted ? 'chrome-ghost' : ''}">
      <thead>
        <tr class="${chromeClass}">
          <th style="width: 33%;">Medicine</th>
          <th style="width: 11%;">Dosage</th>
          <th style="width: 17%;">Frequency</th>
          <th style="width: 10%;">Route</th>
          <th style="width: 12%;">Duration</th>
          <th style="width: 17%;">Food</th>
        </tr>
      </thead>
      <tbody>
        ${entries.map((entry) => entry.makeHtml(isProbe ? `data-probe-med="${entry.idx}"` : '')).join("")}
      </tbody>
    </table>
  `;

  const testGroups = groupByCategory(sortedTests);
  const testItemSpecs = [];
  Object.entries(testGroups).forEach(([cat, tests]) => {
    const categoryAlreadyPrinted = chromeAlreadyPrinted && prevTestCategorySet.has(cat);
    tests.forEach((t) => {
      const idx = testItemSpecs.length;
      const isCancelled = t.status === 'CANCELLED';
      const prevStatus = prevTestMap.get(getTestKey(t));
      const isNewlyAdded = t.isSaved === false || prevStatus === undefined;
      const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
      const isUnchangedSincePrint = samePaperMode && previousSnapshot && !isNewlyAdded && !isReactivated && prevStatus === (t.status || 'ACTIVE');
      const isCancelledOnSamePaper = samePaperMode && isCancelled;
      const testItemClass = [
        isUnchangedSincePrint ? 'item-ghost' : '',
        (samePaperMode && isNewlyAdded && !isCancelled) ? 'item-new' : '',
        isCancelledOnSamePaper ? 'test-newly-cancelled' : (isCancelled ? 'test-cancelled' : '')
      ].filter(Boolean).join(' ');

      const instClass = [
        isUnchangedSincePrint ? 'inst-ghost' : '',
        isCancelledOnSamePaper ? 'inst-newly-cancelled' : (isCancelled ? 'inst-cancelled' : '')
      ].filter(Boolean).join(' ');

      const cancelledTestStyle = (!samePaperMode && isCancelled) ? 'text-decoration: line-through !important; text-decoration-color: #e53e3e !important; -webkit-text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important;' : '';

      const makeItemHtml = (probeAttr = '') => `
        <div style="margin-bottom: 2px;" ${probeAttr}>
          <div class="test-item ${testItemClass}" style="${cancelledTestStyle}">
            <span class="test-checkbox"></span>
            <span style="font-weight:600; ${cancelledTestStyle}">${t.name}</span>
            ${(t.urgency && t.urgency.toLowerCase() !== 'routine') ? ` <span style="color:#e53e3e;font-size:8.5px;font-weight:700;margin-left:3px;text-transform:uppercase; ${cancelledTestStyle}">(${t.urgency})</span>` : ''}
          </div>
          ${t.instructions ? `<div class="test-instruction-row ${instClass}" style="${cancelledTestStyle}"><span style="color:${primaryColor};font-weight:800;margin-right:2px;">&#x21B3;</span><span style="${cancelledTestStyle}">${t.instructions}</span></div>` : ''}
        </div>
      `;

      testItemSpecs.push({
        idx,
        cat,
        test: t,
        categoryAlreadyPrinted,
        makeItemHtml,
        heightPx: estimateTestItemPx(t),
        catHeaderPx: 20
      });
    });
  });

  const renderTestsBox = (specs, isProbe = false) => {
    if (specs.length === 0) return '—';
    const grouped = [];
    specs.forEach((spec) => {
      const last = grouped[grouped.length - 1];
      if (!last || last.cat !== spec.cat) {
        grouped.push({ cat: spec.cat, categoryAlreadyPrinted: spec.categoryAlreadyPrinted, items: [spec] });
      } else {
        last.items.push(spec);
      }
    });
    return grouped.map((g) => `
      <div style="margin-bottom: 4px;">
        <b ${isProbe ? `data-probe-cat="${g.cat}"` : ''} class="test-cat-heading ${g.categoryAlreadyPrinted ? 'hide-ink' : ''}">${g.cat}:</b>
        <div style="margin-top: 1px;">
          ${g.items.map((item) => item.makeItemHtml(isProbe ? `data-probe-test="${item.idx}"` : '')).join('')}
        </div>
      </div>
    `).join('');
  };

  const rawAdviceList = Array.isArray(consultation?.doctorAdvice)
    ? consultation.doctorAdvice
    : (typeof consultation?.doctorAdvice === 'string' && consultation.doctorAdvice.trim()
        ? [{ id: 'adv_0', text: consultation.doctorAdvice.trim(), status: 'ACTIVE' }]
        : []);
  const doctorAdviceArray = rawAdviceList
    .filter(adv => samePaperMode || (typeof adv === 'object' && adv !== null ? adv.status !== 'CANCELLED' : true));
  const prevAdviceMap = new Map((previousSnapshot?.doctorAdvice || []).map(adv => [adv.id, adv.status || 'ACTIVE']));
  const chromeAdviceAlreadyPrinted = samePaperMode && previousSnapshot && (previousSnapshot.doctorAdvice || []).length > 0;

  // Re-activated advice: sort to bottom in samePaperMode
  const sortedAdviceArray = samePaperMode && previousSnapshot
    ? [
        ...doctorAdviceArray.filter(adv => prevAdviceMap.get(adv.id) !== 'CANCELLED' || adv.status === 'CANCELLED'),
        ...doctorAdviceArray.filter(adv => prevAdviceMap.get(adv.id) === 'CANCELLED' && adv.status !== 'CANCELLED'),
      ]
    : doctorAdviceArray;

  const adviceEntries = [];
  sortedAdviceArray.forEach((adv) => {
    const isCancelled = adv.status === 'CANCELLED';
    const prevStatus = prevAdviceMap.get(adv.id);
    const isNewlyAdded = adv.isSaved === false || prevStatus === undefined;
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && !isNewlyAdded && !isReactivated && prevStatus === (adv.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;
    const rawText = adv.text || '';
    const parsedLines = parsePrintLines(rawText);
    const lineList = parsedLines.length > 0 ? parsedLines : [rawText];
    lineList.forEach((lineText) => {
      const idx = adviceEntries.length;
      const isPlaceholder = !lineText;
      const makeHtml = (probeAttr = '') => {
        if (isPlaceholder) {
          return `<div class="advice-line" ${probeAttr}>&nbsp;</div>`;
        }
        if (isUnchangedSincePrint) {
          return formatAdviceEntryHtml(lineText, {
            className: 'advice-line rx-bullet-row',
            style: 'color:transparent;',
            extraAttr: probeAttr
          });
        }
        if (isCancelledOnSamePaper) {
          return formatAdviceEntryHtml(lineText, {
            className: 'advice-line rx-bullet-row',
            style: 'color:transparent;text-decoration:line-through;text-decoration-color:#e53e3e;text-decoration-thickness:3px;',
            extraAttr: probeAttr
          });
        }
        return formatAdviceEntryHtml(lineText, {
          className: 'advice-line rx-bullet-row',
          style: 'color:#1a202c !important;visibility:visible !important;',
          extraAttr: probeAttr
        });
      };
      adviceEntries.push({
        idx,
        text: lineText,
        makeHtml
      });
    });
  });

  const renderAdviceSection = (entries, showTitle = true, isProbe = false) => {
    if ((!showAdvice && !samePaperMode) || entries.length === 0) return '';
    const html = entries.map((entry) => entry.makeHtml(isProbe ? `data-probe-advice="${entry.idx}"` : '')).join('');
    return `
      <div class="stacked-section advice-inline" ${isProbe ? 'data-probe-section="advice"' : ''}>
        ${showTitle ? `<div class="section-title ${chromeAdviceAlreadyPrinted ? 'hide-ink' : chromeClass}" ${isProbe ? 'data-probe-advice-title="1"' : ''}>Advice</div>` : ''}
        <div class="patient-box advice-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}">${html}</div>
      </div>`;
  };

  const formatImgSrc = (url) => {
    if (!url) return '';
    return resolveProtectedFileUrl(url);
  };

  const degreesText = Array.isArray(doctorProfile?.degrees)
    ? doctorProfile.degrees.filter(Boolean).join(', ')
    : (typeof doctorProfile?.degrees === 'string' ? doctorProfile.degrees : '');

  const followupPrevStatus = previousSnapshot ? (previousSnapshot.followUpStatus || 'ACTIVE') : 'ACTIVE';
  const isFollowUpCancelled = followUpStatus === 'CANCELLED';
  const isFollowUpNewlyCancelled = samePaperMode && previousSnapshot && followupPrevStatus === 'ACTIVE' && isFollowUpCancelled;
  const isFollowUpNormalCancelled = isFollowUpCancelled && !isFollowUpNewlyCancelled;
  const followUpUnchangedSincePrint = samePaperMode && previousSnapshot &&
    normalizeFollowUpValue(previousSnapshot.followUpDays) === normalizeFollowUpValue(followUpDays) &&
    (previousSnapshot.followUpValue ?? null) === (followUpValue ?? null) &&
    (previousSnapshot.followUpUnit ?? null) === (followUpUnit ?? null) &&
    (previousSnapshot.followUpInstructions || '') === (followUpInstructions || '') &&
    followupPrevStatus === (followUpStatus || 'ACTIVE');

  const followupClass = [
    isFollowUpNormalCancelled ? 'block-cancelled' : '',
    followUpUnchangedSincePrint ? 'hide-ink' : '',
    isFollowUpNewlyCancelled ? 'block-newly-cancelled' : ''
  ].filter(Boolean).join(' ');

  // Follow-up Instructions Component
  const hideFollowUpForZero = isZeroFollowUpValue(followUpDays, followUpValue, followUpUnit) && !String(followUpInstructions || '').trim();
  const showFollowUpEffective = showFollowUp && !hideFollowUpForZero && (samePaperMode || followUpStatus !== 'CANCELLED');
  const followupBlockHTML = showFollowUpEffective ? `
    <div class="bottom-instructions" style="margin-top: 4px; margin-bottom: 2px;">
      <div class="section-title ${chromeClass}">Follow-up</div>
      <div class="patient-box followup-box ${followupClass}">
        ${formatFollowUpHTML(followUpDays, followUpInstructions, followUpValue, followUpUnit, followUpDate)}
      </div>
    </div>
  ` : (samePaperMode ? `<div style="margin-top: 4px; margin-bottom: 2px;"><div class="followup-box" style="border-color:transparent;background:transparent;"></div></div>` : '');

  // Doctor Signature Component (includes Page X of Y when multi-page)
  const buildSignatureBlockHTML = (pageIndex = 0, totalPages = 1) => `
    <div class="${samePaperMode ? 'hide-ink' : ''}" style="margin-top: 4px;">
      <div class="footer-wrapper">
        <div class="footer-portal-info">
          ${(selfRegisterUrl || patientPortalUrl) ? `
            <div class="portal-qr-group">
              ${selfRegisterUrl ? `
                <div class="portal-qr-wrapper">
                  <div class="portal-qr-code">${selfRegisterQrSvg}</div>
                  <div class="portal-info-row">
                    <span class="portal-info-label">Self-Registration</span>
                  </div>
                </div>
              ` : ''}
              ${patientPortalUrl ? `
                <div class="portal-qr-wrapper">
                  <div class="portal-qr-code">${patientPortalQrSvg}</div>
                  <div class="portal-info-row">
                    <span class="portal-info-label">Patient History Portal</span>
                  </div>
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>
        <div class="footer-sig">
          ${doctorProfile?.signature ? `<img src="${formatImgSrc(doctorProfile.signature)}" />` : `<div style="height:25px"></div>`}
          <div class="sig-name">${doctorProfile?.name ? (/^dr\.?\s/i.test(doctorProfile.name.trim()) ? doctorProfile.name.trim() : `Dr. ${doctorProfile.name.trim()}`) : "--"}</div>
          ${degreesText ? `<div class="sig-details">${degreesText}</div>` : ''}
          ${doctorProfile?.designation ? `<div class="sig-details">${doctorProfile.designation}</div>` : ''}
          ${doctorProfile?.registration_number ? `<div class="sig-details">Reg. No.: ${doctorProfile.registration_number}</div>` : ''}
        </div>
      </div>
    </div>
  `;

  // Sidebar Specialties Content (included in WhatsApp PDF mode)
  const sidebarHeading = clinicInfo.sidebar_heading || "OUR SPECIALTIES & SERVICES";
  const sidebarPoints = Array.isArray(clinicInfo.sidebar_points) && clinicInfo.sidebar_points.length > 0
    ? clinicInfo.sidebar_points.filter(p => typeof p === 'string' && p.trim())
    : [
      "Comprehensive Clinical Consultations",
      "Evidence-Based Treatment Plans",
      "Preventive Health Screenings",
      "Chronic Disease Management",
      "Digital Health Records & Follow-up",
      "Emergency First-Response Care"
    ];

  const sidebarHTML = `
    <div class="specialties-sidebar">
      <div class="sidebar-heading">${sidebarHeading}</div>
      ${sidebarPoints.map(point => `<div class="sidebar-point"><span class="sidebar-bullet">&#x2022;</span><span>${point}</span></div>`).join('')}
    </div>
  `;

  // 27% Sidebar Cell builder (per-page): Visible with specialties in PDF/Blank Paper mode, blank offset in preprinted mode, or omitted completely (100% Rx width)
  const buildSidebarCellHTML = (effShowSidebar) => effShowSidebar
    ? (useClinicLayout
        ? `
      <div class="specialties-sidebar-cell">
        ${sidebarHTML}
      </div>
    `
        : `
      <div class="specialties-sidebar-cell" style="padding: 0; visibility: hidden; border: none;">
        <div style="width: 100%; height: 10px;"></div>
      </div>
    `)
    : '';

  // Patient Info Bar builder (per-page):
  // - In PDF / Blank Paper mode (useClinicLayout = true) OR when Pre-printed Header Offset is OFF (!effShowHeader):
  //   Full labels (Name :, Age :, Sex :, Date :, UHID :) with border-bottom
  // - In Pre-printed Paper Print mode with Header ON: Matched 4-slot structure (Name, Age, Sex, Date)
  //   with label spacers to land values directly on the preprinted dotted lines
  const buildPatientInfoHTML = (effShowHeader) => (useClinicLayout || !effShowHeader) ? `
    <div class="page-content-padding">
      <div class="patient-info-bar ${hideTopHeader ? 'hide-ink' : ''}">
        <div class="patient-info-line">
          <span class="patient-info-item"><b class="p-lbl">Name :</b> <span class="p-val">${patient?.name || "—"}</span></span>
          <span class="patient-info-item"><b class="p-lbl">Age :</b> <span class="p-val">${formatPatientAge(patient)}</span></span>
          <span class="patient-info-item"><b class="p-lbl">Sex :</b> <span class="p-val">${patient?.gender || "—"}</span></span>
          ${patient?.phone ? `<span class="patient-info-item"><b class="p-lbl">Phone :</b> <span class="p-val">${patient.phone}</span></span>` : ''}
          <span class="patient-info-item" style="margin-left: auto;"><b class="p-lbl">Date :</b> <span class="p-val">${today}</span></span>
          <span class="patient-info-item"><b class="p-lbl">Patient ID / UHID :</b> <span class="p-val">#${patient?.id || "N/A"}</span></span>
        </div>
      </div>
    </div>
  ` : `
    <div class="page-content-padding">
      <div class="preprinted-patient-row ${hideTopHeader ? 'hide-ink' : ''}">
        <!-- 1. Name Slot: Skips preprinted 'Name : ' label (~16mm) and prints Name on dots -->
        <div class="preprinted-slot-name">
          <span class="preprinted-spacer-name"></span>
          <span class="preprinted-val">${patient?.name || ""}${patient?.id ? ` (#${patient.id})` : ''}</span>
        </div>
        <!-- 2. Age Slot: Skips preprinted 'Age : ' label (~12mm) and prints Age on dots -->
        <div class="preprinted-slot-age">
          <span class="preprinted-spacer-age"></span>
          <span class="preprinted-val">${formatPatientAge(patient) !== '—' ? formatPatientAge(patient) : ""}</span>
        </div>
        <!-- 3. Sex Slot: Skips preprinted 'Sex : ' label (~12mm) and prints Sex on dots -->
        <div class="preprinted-slot-sex">
          <span class="preprinted-spacer-sex"></span>
          <span class="preprinted-val">${patient?.gender || ""}</span>
        </div>
        <!-- 4. Date Slot: Skips preprinted 'Date : ' label (~13mm) and prints Date on dots -->
        <div class="preprinted-slot-date">
          <span class="preprinted-spacer-date"></span>
          <span class="preprinted-val">${today}</span>
        </div>
      </div>
    </div>
  `;

  // Top Header builder (per-page):
  // - In PDF / Blank Paper mode: Render Header image or Clinic details if effShowHeader, else omit completely (full height)
  // - In Pre-printed Paper Print mode: Render blank placeholder of ${headerHeight}mm if effShowHeader, else omit completely (0mm)
  const buildTopHeaderHTML = (effShowHeader) => useClinicLayout
    ? (effShowHeader ? `
      <div class="clinic-header-container ${hideTopHeader ? 'hide-ink' : ''}" style="${headerImgUrl ? `height: ${headerHeight}mm; min-height: ${headerHeight}mm; max-height: ${headerHeight}mm;` : ''}">
        ${headerImgUrl
          ? `<img src="${formatImgSrc(headerImgUrl)}" class="clinic-header-img" />`
          : `<div class="page-content-padding"><div class="header"><div class="header-info"><h1>${clinicInfo.name || doctorProfile?.organization_name || "Medical Clinic"}</h1><p>${[clinicInfo.address, clinicInfo.city, clinicInfo.state, clinicInfo.pincode].filter(Boolean).join(', ')}</p><p>${[clinicInfo.phone ? `&#128222; ${clinicInfo.phone}` : null, clinicInfo.email ? `&#9993;&#65039; ${clinicInfo.email}` : null].filter(Boolean).join(' | ')}</p></div>${logoUrl ? `<img src="${formatImgSrc(logoUrl)}" style="height: 70px; max-height: 70px; width: auto; object-fit: contain;" />` : ''}</div></div>`}
      </div>
    ` : '')
    : (effShowHeader ? `
      <div class="preprinted-header-placeholder"></div>
    ` : '');

  const buildPageBottomHTML = (pageIndex = 0, totalPages = 1, effShowFooter = true) => useClinicLayout ? `
    <div class="page-bottom">
      ${(effShowFooter && footerImgUrl) ? `
        <div class="clinic-footer-container ${samePaperMode ? 'hide-ink' : ''}" style="height: ${footerHeight}mm; min-height: ${footerHeight}mm; max-height: ${footerHeight}mm;">
          <img src="${formatImgSrc(footerImgUrl)}" class="clinic-footer-img" />
        </div>
      ` : ''}
    </div>
  ` : (effShowFooter ? `
    <div class="page-bottom">
      <div class="preprinted-footer-placeholder"></div>
    </div>
  ` : '');

  const hasVitalsBlock = showVitals && vitalsList.length > 0;
  const hasNotesData = Boolean(String(chiefComplaint || '').trim() || String(history || '').trim() || String(developmentHistory || '').trim());
  const hasNotesBlock = showNotesAndDiagnosis && hasNotesData;
  const hasDiagData = Boolean(String(diagnosisProvisional || '').trim() || String(diagnosisNotes || '').trim() || String(examination || '').trim());
  const hasDiagnosisBlock = showNotesAndDiagnosis && hasDiagData;

  const renderVitalsCard = (isProbe = false) => hasVitalsBlock ? `
    <div class="vitals-box ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-block="vitals"' : ''}>
      <div class="vitals-title">Vitals</div>
      <div class="vitals-inline">
        ${vitalsList.map(v => `<span><b>${v.label}:</b> ${v.value || '&nbsp;'}</span>`).join('')}
      </div>
    </div>
  ` : '';

  const noteEntries = buildClinicalEntries(
    [
      ...(chiefComplaint ? [{ label: 'Complaint', value: chiefComplaint, isPlain: true }] : []),
      ...(history ? [{ label: 'History', value: history }] : []),
      ...(developmentHistory ? [{ label: 'Development History', value: developmentHistory }] : []),
    ],
    { probeAttrName: 'data-probe-note' }
  );

  const diagEntries = buildClinicalEntries(
    [
      ...(String(diagnosisProvisional || '').trim() ? [{ label: 'Diagnosis', value: diagnosisProvisional }] : []),
      ...(String(diagnosisNotes || '').trim() ? [{ label: 'Notes', value: diagnosisNotes }] : []),
      ...(String(examination || '').trim() ? [{ label: 'Examination', value: examination }] : []),
    ],
    { probeAttrName: 'data-probe-diag' }
  );

  const renderNotesSection = (entries = [], { showTitle = true, showEmpty = false } = {}, isProbe = false) => {
    if (!showNotesAndDiagnosis) return '';
    if (entries.length === 0 && !showEmpty) return '';
    return `
      <div class="stacked-section" ${isProbe ? 'data-probe-block="notes"' : ''}>
        ${showTitle ? `<div class="section-title ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-notes-title="1"' : ''}>Clinical Notes</div>` : ''}
        <div class="patient-box ${hideVitalsDiag ? 'box-ghost hide-ink' : ''}">
          ${entries.length > 0 ? entries.map((e) => e.makeHtml(isProbe)).join('') : '<p>&nbsp;</p>'}
        </div>
      </div>
    `;
  };

  const renderDiagnosisSection = (entries = [], { showTitle = true, showEmpty = false } = {}, isProbe = false) => {
    if (!hasDiagnosisBlock) return '';
    if (entries.length === 0 && !showEmpty) return '';
    return `
      <div class="stacked-section" ${isProbe ? 'data-probe-block="diagnosis"' : ''}>
        ${showTitle ? `<div class="section-title ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-diag-title="1"' : ''}>Diagnosis</div>` : ''}
        <div class="patient-box ${hideVitalsDiag ? 'box-ghost hide-ink' : ''}">
          ${entries.length > 0 ? entries.map((e) => e.makeHtml(isProbe)).join('') : '<p><b>Diagnosis:</b> —</p>'}
        </div>
      </div>
    `;
  };

  const renderPreprintedPage = ({
    pageIndex,
    totalPages,
    blocks = [],
    pageNotes = [],
    showNotesTitle = true,
    showEmptyNotes = false,
    pageDiagnosis = [],
    showDiagTitle = true,
    showEmptyDiagnosis = false,
    showEmptyMeds = false,
    pageMeds = [],
    showMedsTitle = true,
    showEmptyTests = false,
    pageTests = [],
    showTestsTitle = true,
    pageAdvice = [],
    showAdviceTitle = true,
    isProbe = false,
    isFlowProbe = false,
    probeAttr = ''
  }) => {
    const medsSectionHtml = (showMedications && pageMeds.length > 0) ? `
      <div class="stacked-section ${samePaperMode ? 'reprint-shift-up' : ''}" ${isProbe ? (pageMeds.length > 0 ? 'data-probe-section="meds"' : 'data-probe-meds-empty="1"') : ''}>
        ${showMedsTitle ? `<div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-meds-title="1"' : ''}>Medications</div>` : ''}
        ${renderMedsTable(pageMeds, isProbe)}
      </div>` : '';

    const testsBodyHtml = pageTests.length > 0 ? renderTestsBox(pageTests, isProbe) : '';

    const testsSectionHtml = (showTests && pageTests.length > 0) ? `
      <div class="stacked-section" ${isProbe ? (pageTests.length > 0 ? 'data-probe-section="tests"' : 'data-probe-tests-empty="1"') : ''}>
        ${showTestsTitle ? `<div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-tests-title="1"' : ''}>Investigations</div>` : ''}
        <div class="tests-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}">${testsBodyHtml}</div>
      </div>` : '';

    const adviceSectionHtml = renderAdviceSection(pageAdvice, showAdviceTitle, isProbe);

    const blocksHtml = [
      blocks.includes('vitals') ? renderVitalsCard(isProbe) : '',
      renderNotesSection(pageNotes, { showTitle: showNotesTitle, showEmpty: showEmptyNotes }, isProbe),
      renderDiagnosisSection(pageDiagnosis, { showTitle: showDiagTitle, showEmpty: showEmptyDiagnosis }, isProbe),
    ].join('');

    const showFollowupOnThisPage = Boolean(followupBlockHTML) && (isProbe || (!isFlowProbe && pageIndex === totalPages - 1));
    const showDoctorCredentialsOnThisPage = !isProbe && !isFlowProbe && pageIndex === totalPages - 1;

    const rxContentHTML = `
      <div class="rx-main-area">
        <div class="rx-content">
          <div class="rx-flow-content" ${(isProbe || isFlowProbe) ? 'data-probe-flow="1"' : ''}>
            ${blocksHtml}
            ${medsSectionHtml}
            ${testsSectionHtml}
            ${adviceSectionHtml}
            ${showFollowupOnThisPage ? `<div data-probe-followup="1">${followupBlockHTML}</div>` : ''}
            ${showDoctorCredentialsOnThisPage ? buildSignatureBlockHTML(pageIndex, totalPages) : ''}
          </div>
        </div>
      </div>
    `;

    const useBackSettings = alternateOddEven ? (pageIndex % 2 === 1) : (pageIndex > 0);
    const effShowHeader = useBackSettings ? contShowHeader : showHeader;
    const effShowFooter = useBackSettings ? contShowFooter : showFooter;
    const effShowSidebar = useBackSettings ? contShowSidebar : showSidebar;

    const topHeaderHTML = buildTopHeaderHTML(effShowHeader);
    const patientInfoHTML = buildPatientInfoHTML(effShowHeader);
    const sidebarCellHTML = buildSidebarCellHTML(effShowSidebar);

    const rxAreaCellHTML = `
      <div class="rx-main-area-cell ${!effShowSidebar ? 'full-width' : ''}">
        ${rxContentHTML}
      </div>
    `;

    const pageClasses = [
      'page',
      useClinicLayout ? 'clinic-blank-mode' : '',
      samePaperMode ? 'same-paper-mode' : '',
      !effShowHeader ? 'no-header-pad' : '',
      !effShowFooter ? 'no-footer-pad' : ''
    ].filter(Boolean).join(' ');

    return `
    <div class="${pageClasses} " ${probeAttr}>
      <div class="page-top">
        ${topHeaderHTML}
        ${patientInfoHTML}
      </div>

      <!-- 2-Column Flex Body: Sidebar on Left or Right according to preprinted_sidebar_position -->
      <div class="page-body page-content-padding">
        <div class="sidebar-layout-body">
          ${sidebarPosition === 'right' ? (rxAreaCellHTML + sidebarCellHTML) : (sidebarCellHTML + rxAreaCellHTML)}
        </div>
      </div>

      ${buildPageBottomHTML(pageIndex, totalPages, effShowFooter)}
    </div>`;
  };

  // Paginate sequentially across multiple A4 pages when vertical content overflows
  const stylesForMeasure = getPreprintedSidebarStyles(primaryColor, secondaryColor, sidebarPosition, headerHeight, footerHeight, useClinicLayout);
  const measured = measureSequentialLayoutPx({
    styles: stylesForMeasure,
    blockKeys: ['vitals', 'notes', 'diagnosis'],
    noteItemCount: hasNotesBlock ? noteEntries.length : 0,
    diagItemCount: hasDiagnosisBlock ? diagEntries.length : 0,
    medRowCount: medItemEntries.length,
    testItemSpecs,
    adviceCount: (showAdvice || samePaperMode) ? adviceEntries.length : 0,
    buildProbePageHtml: () => {
      const probe1 = renderPreprintedPage({
        pageIndex: 0,
        totalPages: 2,
        blocks: ['vitals'],
        pageNotes: hasNotesBlock ? noteEntries : [],
        showEmptyNotes: hasNotesBlock && noteEntries.length === 0,
        pageDiagnosis: hasDiagnosisBlock ? diagEntries : [],
        showEmptyDiagnosis: hasDiagnosisBlock && diagEntries.length === 0,
        showEmptyMeds: medItemEntries.length === 0,
        pageMeds: medItemEntries,
        showEmptyTests: testItemSpecs.length === 0,
        pageTests: testItemSpecs,
        pageAdvice: (showAdvice || samePaperMode) ? adviceEntries : [],
        isProbe: true,
        isFlowProbe: true,
        probeAttr: 'data-probe-page="1"'
      });
      const probeN = renderPreprintedPage({
        pageIndex: 1,
        totalPages: 3,
        blocks: [],
        pageNotes: [],
        pageDiagnosis: [],
        showEmptyMeds: false,
        pageMeds: [],
        showEmptyTests: false,
        pageTests: [],
        pageAdvice: [],
        isProbe: false,
        isFlowProbe: true,
        probeAttr: 'data-probe-page="n"'
      });
      return `${probe1}${probeN}`;
    }
  });

  const fallbackP1 = estimateSequentialLayoutFallback({
    pageHeightMm: 297,
    headerHeightMm: useClinicLayout ? (showHeader ? 30 : 0) : (showHeader ? headerHeight : 0),
    footerHeightMm: useClinicLayout ? (showFooter ? 20 : 0) : (showFooter ? footerHeight : 0),
    pageTopMarginMm: (useClinicLayout || !showHeader) ? 2 : 9,
    patientBarMm: 7,
    hasVitals: hasVitalsBlock,
    diagnosisProvisional,
    diagnosisNotes,
    chiefComplaint,
    history,
    developmentHistory,
    examination,
    noteEntries: hasNotesBlock ? noteEntries : [],
    diagEntries: hasDiagnosisBlock ? diagEntries : [],
    meds: sortedMedications,
    tests: testItemSpecs,
    adviceEntries: (showAdvice || samePaperMode) ? adviceEntries : [],
    hasFollowUp: false,
    hasRxGlyph: false
  });
  const fallbackPN = (contShowHeader !== showHeader || contShowFooter !== showFooter)
    ? estimateSequentialLayoutFallback({
        pageHeightMm: 297,
        headerHeightMm: useClinicLayout ? (contShowHeader ? 30 : 0) : (contShowHeader ? headerHeight : 0),
        footerHeightMm: useClinicLayout ? (contShowFooter ? 20 : 0) : (contShowFooter ? footerHeight : 0),
        pageTopMarginMm: (useClinicLayout || !contShowHeader) ? 2 : 9,
        patientBarMm: 7,
        hasVitals: false,
        diagnosisProvisional: '',
        diagnosisNotes: '',
        chiefComplaint: '',
        history: '',
        developmentHistory: '',
        examination: '',
        noteEntries: [],
        diagEntries: [],
        meds: [],
        tests: [],
        adviceEntries: [],
        hasFollowUp: false,
        hasRxGlyph: false
      })
    : null;
  const fallback = fallbackPN ? { ...fallbackP1, pageNMaxPx: fallbackPN.pageNMaxPx } : fallbackP1;

  const layout = measured || fallback;
  const doctorCredentialsReservePx = 108;
  const paginatedPages = paginateSequentialFlow({
    page1MaxPx: layout.page1MaxPx,
    pageNMaxPx: layout.pageNMaxPx,
    alternateOddEven,
    followupInFlow: true,
    followupHeightPx: (layout.followupHeightPx || (showFollowUpEffective ? 52 : 0)) + doctorCredentialsReservePx,
    preBlocks: [
      { key: 'vitals', visible: hasVitalsBlock, heightPx: layout.blocks.vitals || 0 },
    ],
    notes: hasNotesBlock ? {
      items: noteEntries,
      heights: layout.noteHeights || [],
      headerPx: layout.notesSectionHeaderPx || 30,
      contHeaderPx: layout.notesContHeaderPx || 14,
      showWhenEmpty: samePaperMode && noteEntries.length === 0,
      emptyBoxPx: layout.notesEmptyBoxPx || 36
    } : null,
    diagnosis: hasDiagnosisBlock ? {
      items: diagEntries,
      heights: layout.diagHeights || [],
      headerPx: layout.diagSectionHeaderPx || 30,
      contHeaderPx: layout.diagContHeaderPx || 14,
      showWhenEmpty: samePaperMode && diagEntries.length === 0,
      emptyBoxPx: layout.diagEmptyBoxPx || 36
    } : null,
    meds: {
      items: showMedications ? medItemEntries : [],
      heights: layout.medHeights || [],
      headerPx: layout.medSectionHeaderPx || 44,
      contHeaderPx: layout.medContHeaderPx || 30,
      showWhenEmpty: showMedications && medItemEntries.length === 0,
      emptyBoxPx: layout.medEmptyBoxPx || 32
    },
    tests: {
      items: showTests ? (layout.testHeights || testItemSpecs.map(s => ({ ...s, heightPx: 18, catHeaderPx: 20 }))) : [],
      headerPx: layout.testsSectionHeaderPx || 24,
      contHeaderPx: layout.testsContHeaderPx || 12,
      showWhenEmpty: showTests && testItemSpecs.length === 0,
      emptyBoxPx: layout.testsEmptyBoxPx || 28
    },
    advice: {
      items: (showAdvice && adviceEntries.length > 0) || (samePaperMode && adviceEntries.length > 0) ? adviceEntries : [],
      heights: layout.adviceHeights,
      headerPx: layout.adviceSectionHeaderPx,
      contHeaderPx: layout.adviceContHeaderPx
    }
  });

  const totalPages = paginatedPages.length;
  const renderPageHtml = (pageRange = 'all') => {
    const pagesToRender =
      pageRange === 'first'
        ? paginatedPages.filter((p) => p.pageIndex === 0)
        : pageRange === 'rest'
          ? paginatedPages.filter((p) => p.pageIndex > 0)
          : typeof pageRange === 'number' && pageRange >= 1
            ? paginatedPages.filter((p) => p.pageIndex === pageRange - 1)
            : paginatedPages;

    return pagesToRender
      .map((p) =>
        renderPreprintedPage({
          pageIndex: p.pageIndex,
          totalPages,
          blocks: p.blocks,
          pageNotes: p.notes,
          showNotesTitle: p.showNotesTitle,
          showEmptyNotes: p.showEmptyNotes,
          pageDiagnosis: p.diagnosis,
          showDiagTitle: p.showDiagTitle,
          showEmptyDiagnosis: p.showEmptyDiagnosis,
          showEmptyMeds: p.showEmptyMeds,
          pageMeds: p.meds,
          showMedsTitle: p.showMedsTitle,
          showEmptyTests: p.showEmptyTests,
          pageTests: p.tests,
          showTestsTitle: p.showTestsTitle,
          pageAdvice: p.advice,
          showAdviceTitle: p.showAdviceTitle,
          isProbe: false
        })
      )
      .join('\n');
  };

  return { paginatedPages, totalPages, renderPageHtml };
};

export const getPreprintedPageCount = (patient, consultation, doctorProfile, options = {}) =>
  buildPreprintedPlan(patient, consultation, doctorProfile, options).totalPages;

export const buildPrescriptionContent = (patient, consultation, doctorProfile, options = {}) =>
  buildPreprintedPlan(patient, consultation, doctorProfile, options).renderPageHtml(options.pageRange ?? 'all');

export const printPrescription = async (patient, consultationData, doctorProfile, options = {}) => {
  const clinicInfo = doctorProfile?.clinic_info || {};
  const primaryColor = options.primaryColor || clinicInfo.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || clinicInfo.secondary_color || '#2d3748';
  const sidebarPosition = options.preprintedSidebarPosition || clinicInfo.preprinted_sidebar_position || 'left';
  const headerHeight = options.headerHeight ?? options.preprintedHeaderHeight ?? clinicInfo.preprinted_header_height ?? 56;
  const footerHeight = options.footerHeight ?? options.preprintedFooterHeight ?? clinicInfo.preprinted_footer_height ?? 30;

  const content = buildPrescriptionContent(patient, consultationData, doctorProfile, { ...options, isPdf: false }).trim();
  if (!content) {
    return { printed: false, empty: true };
  }
  const styles = getPreprintedSidebarStyles(primaryColor, secondaryColor, sidebarPosition, headerHeight, footerHeight, Boolean(options.blankPaperMode));
  const title = `${patient?.name || 'Prescription'}_PreprintedPad_RX_${formatDateIST(new Date(), 'DD/MM/YYYY')}`;

  // 1. Remove previous print iframe if existing
  let oldIframe = document.getElementById('rx-silent-print-iframe');
  if (oldIframe) {
    try { oldIframe.remove(); } catch (e) {}
  }

  // 2. Create invisible printing iframe
  const iframe = document.createElement('iframe');
  iframe.id = 'rx-silent-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>${title}</title><style>${styles}</style></head><body>${content}</body></html>`);
  doc.close();

  // 3. Wait until all images in iframe are completely decoded
  const images = Array.from(doc.images || []);
  if (images.length > 0) {
    await Promise.all(
      images.map(img => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise(resolve => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      })
    );
  }

  // 4. Trigger print instantly
  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (err) {
      console.error('Silent print trigger failed:', err);
    }
  }, 100);
  return { printed: true, empty: false };
};

export const generatePrescriptionBlob = async (patient, consultationData, doctorProfile, options = {}) => {
  const clinicInfo = doctorProfile?.clinic_info || {};
  const sidebarPosition = options.preprintedSidebarPosition || options.sidebarPosition || clinicInfo.preprinted_sidebar_position || 'left';

  // Per user requirement: WhatsApp PDF document generated for preprinted prescription uses
  // the exact design, formatting, and layout of PrintPrescriptionSidebarLayout.jsx, with the
  // only difference being that the sidebar position matches Clinic Profile (left or right).
  return generateSidebarPrescriptionBlob(patient, consultationData, doctorProfile, {
    ...options,
    sidebarPosition,
    preprintedSidebarPosition: sidebarPosition,
    stackedLayout: true
  });
};

export const PrintPrescriptionPreprintedSidebarModal = ({ isOpen, onClose, patient, consultation, doctorProfile, previousSnapshot = null, onPrintSuccess }) => {
  const [options, setOptions] = useState({
    showVitals: true,
    showNotesAndDiagnosis: true,
    showMedications: true,
    showTests: true,
    showAdvice: true,
    showFollowUp: true,
    samePaperMode: false,
    blankPaperMode: false,
    showHeader: true,
    showFooter: true,
    showSidebar: true,
    contShowHeader: false,
    contShowFooter: false,
    contShowSidebar: false,
    multiPageMode: 'alternate',
    pageRange: 'all',
    blankHeader: false,
    blankVitalsDiagnosis: false,
    previousSnapshot: previousSnapshot || consultation?.lastPrintedSnapshot || null
  });

  const [isPrinting, setIsPrinting] = useState(false);
  const [pageWarning, setPageWarning] = useState('');
  const [totalPages, setTotalPages] = useState(1);

  // Sync previousSnapshot prop into options whenever it changes (e.g. after first print succeeds)
  // Without this useEffect, useState only initializes once and stale null snapshot is used
  // for the second same-paper print even though onPrintSuccess set lastPrintedSnapshot.
  React.useEffect(() => {
    const snap = previousSnapshot || consultation?.lastPrintedSnapshot || consultation?.initialSnapshot || null;
    if (snap) {
      setOptions(prev => ({ ...prev, previousSnapshot: snap }));
    }
  }, [previousSnapshot, consultation?.lastPrintedSnapshot, consultation?.initialSnapshot]);

  // Live-calculate exact page count whenever modal is open or layout/content options change
  React.useEffect(() => {
    if (!isOpen) return;
    try {
      const count = getPreprintedPageCount(patient, consultation, doctorProfile, {
        ...options,
        isPdf: false
      });
      setTotalPages(count);
      setOptions(prev => (
        typeof prev.pageRange === 'number' && prev.pageRange > count
          ? { ...prev, pageRange: 'all' }
          : prev
      ));
    } catch {
      setTotalPages(1);
    }
  }, [
    isOpen,
    patient,
    consultation,
    doctorProfile,
    options.showVitals,
    options.showNotesAndDiagnosis,
    options.showMedications,
    options.showTests,
    options.showAdvice,
    options.showFollowUp,
    options.samePaperMode,
    options.blankPaperMode,
    options.showHeader,
    options.showFooter,
    options.showSidebar,
    options.contShowHeader,
    options.contShowFooter,
    options.contShowSidebar,
    options.multiPageMode,
    options.blankHeader,
    options.blankVitalsDiagnosis,
    options.previousSnapshot
  ]);

  if (!isOpen) return null;

  const clinicInfo = doctorProfile?.clinic_info || {};
  const sidebarPosition = clinicInfo.preprinted_sidebar_position || 'left';
  const headerHeight = clinicInfo.preprinted_header_height ?? 56;
  const footerHeight = clinicInfo.preprinted_footer_height ?? 30;

  const handlePrint = async () => {
    setPageWarning('');
    setIsPrinting(true);
    try {
      const effectiveSnapshot = options.samePaperMode
        ? (options.previousSnapshot || previousSnapshot || consultation?.lastPrintedSnapshot || consultation?.initialSnapshot || null)
        : null;
      const result = await printPrescription(patient, consultation, doctorProfile, {
        ...options,
        previousSnapshot: effectiveSnapshot
      });
      if (result?.empty) {
        setPageWarning('No Page 2+ content — everything already fits on Page 1.');
        return;
      }
      onPrintSuccess?.();
      onClose();
    } catch (err) {
      console.error('Print trigger failed:', err);
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-100 dark:border-gray-700 animate-in fade-in duration-200">
        
        {/* Header */}
        <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-teal-50 to-indigo-50 dark:from-gray-800 dark:to-gray-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-gray-900 dark:text-white text-base flex items-center gap-2">
              <span>🖨️</span> Pre-printed Pad (Sidebar Offset)
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Blank Space: {options.showHeader ? `${headerHeight}mm` : '0mm (Off)'} Header, {options.showFooter ? `${footerHeight}mm` : '0mm (Off)'} Footer | Sidebar:{' '}
              {options.showSidebar
                ? <><span className="font-bold uppercase text-indigo-600 dark:text-indigo-400">{sidebarPosition} Side</span> (Rx on {sidebarPosition === 'left' ? 'Right' : 'Left'})</>
                : <span className="font-bold text-indigo-600 dark:text-indigo-400">Off (Full Width Rx)</span>}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 rounded-lg hover:bg-white/60 dark:hover:bg-gray-700 transition"
          >
            ✕
          </button>
        </div>

        {/* Content Options */}
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Pad Specs Banner */}
          <div className="bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800 rounded-xl p-3.5 text-xs space-y-1">
            <div className="font-bold text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
              <span>{options.blankPaperMode ? '📄' : '📋'}</span>
              {options.blankPaperMode ? 'Blank Paper Mode Active' : 'Pre-printed Stationary Layout Active'}
            </div>
            <p className="text-teal-700/80 dark:text-teal-400 leading-relaxed">
              {options.blankPaperMode
                ? 'Clinic Profile header, footer & sidebar will be printed on blank paper. Unchecked sections will NOT reserve blank space (full width & height used).'
                : <>Neither Header nor Footer will be printed. The software leaves <b>{options.showHeader ? `${headerHeight}mm` : '0mm'}</b> blank at top, <b>{options.showFooter ? `${footerHeight}mm` : '0mm'}</b> blank at bottom, and {options.showSidebar ? <>reserves <b>27%</b> space on the <b>{sidebarPosition.toUpperCase()}</b> side so Rx prints safely on the opposite side</> : <>uses <b>100% full width</b> for Rx (Sidebar Offset off)</>}.</>}
            </p>
          </div>

          {/* Blank Paper Mode + Header/Footer/Sidebar Controls */}
          <div className="space-y-2.5">
            <label className="flex items-start gap-3 p-3 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/50 dark:bg-purple-950/20 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.blankPaperMode}
                onChange={e => setOptions(prev => ({
                  ...prev,
                  blankPaperMode: e.target.checked
                }))}
                className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4 mt-0.5"
              />
              <div className="text-xs">
                <span className="font-bold text-purple-900 dark:text-purple-200 block">Print on Blank Paper (Use Clinic Header, Footer &amp; Sidebar)</span>
                <span className="text-purple-700/80 dark:text-purple-300/80 text-[11px] leading-relaxed block mt-0.5">
                  Prints Clinic Profile&apos;s header, footer &amp; sidebar on plain A4 paper instead of leaving pre-printed pad offsets.
                </span>
              </div>
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  {totalPages > 2 && options.multiPageMode === 'alternate' ? 'Front Side (Pages 1, 3, 5...)' : 'Page 1 (Front Side)'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  { key: 'showHeader', label: options.blankPaperMode ? 'Print Header' : 'Header Offset' },
                  { key: 'showFooter', label: options.blankPaperMode ? 'Print Footer' : 'Footer Offset' },
                  { key: 'showSidebar', label: options.blankPaperMode ? 'Print Sidebar' : 'Sidebar Offset' },
                ].map(item => (
                  <label key={item.key} className="flex items-center gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 cursor-pointer select-none hover:bg-gray-100/70 dark:hover:bg-gray-800">
                    <input
                      type="checkbox"
                      checked={options[item.key]}
                      onChange={e => {
                        setPageWarning('');
                        setOptions(prev => ({ ...prev, [item.key]: e.target.checked }));
                      }}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                    />
                    <span className="text-gray-700 dark:text-gray-200 font-semibold">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Page 2+ / Back Side Manual Layout Controls */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  {totalPages > 2 && options.multiPageMode === 'alternate' ? 'Back Side (Pages 2, 4, 6...)' : 'Page 2+ (Back / Next Sheet)'}
                </span>
                <div className="flex items-center gap-2 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setPageWarning('');
                      setOptions(prev => ({
                        ...prev,
                        contShowHeader: prev.showHeader,
                        contShowFooter: prev.showFooter,
                        contShowSidebar: prev.showSidebar
                      }));
                    }}
                    className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Match Page 1
                  </button>
                  <span className="text-gray-300 dark:text-gray-600">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPageWarning('');
                      setOptions(prev => ({
                        ...prev,
                        contShowHeader: false,
                        contShowFooter: false,
                        contShowSidebar: false
                      }));
                    }}
                    className="text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Blank Back (All Off)
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  { key: 'contShowHeader', label: 'Header', aria: 'Page 2+ Header' },
                  { key: 'contShowFooter', label: 'Footer', aria: 'Page 2+ Footer' },
                  { key: 'contShowSidebar', label: 'Sidebar', aria: 'Page 2+ Sidebar' },
                ].map(item => (
                  <label key={item.key} className="flex items-center gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 cursor-pointer select-none hover:bg-gray-100/70 dark:hover:bg-gray-800">
                    <input
                      type="checkbox"
                      aria-label={item.aria}
                      checked={options[item.key]}
                      onChange={e => {
                        setPageWarning('');
                        setOptions(prev => ({ ...prev, [item.key]: e.target.checked }));
                      }}
                      className="rounded text-teal-600 focus:ring-teal-500 w-4 h-4"
                    />
                    <span className="text-gray-700 dark:text-gray-200 font-semibold">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* 3+ Pages Rule (only shown when prescription spans 3 or more pages) */}
            {totalPages > 2 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider block">
                  3+ Pages Layout Rule ({totalPages} Pages)
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { value: 'alternate', label: 'Alternate Front / Back (1,3.. / 2,4..)' },
                    { value: 'continuation', label: 'All Page 2+ Same' },
                  ].map(item => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setPageWarning('');
                        setOptions(prev => ({ ...prev, multiPageMode: item.value }));
                      }}
                      className={`p-2 rounded-xl border font-semibold transition text-center cursor-pointer ${
                        options.multiPageMode === item.value
                          ? 'border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-500'
                          : 'border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Dynamic Live Print Page Selector */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Pages to Print</span>
                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  Total: {totalPages} {totalPages === 1 ? 'Page' : 'Pages'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPageWarning('');
                    setOptions(prev => ({ ...prev, pageRange: 'all' }));
                  }}
                  className={`px-3 py-2 rounded-xl border font-semibold transition text-center cursor-pointer ${
                    options.pageRange === 'all'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-500'
                      : 'border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                >
                  {totalPages > 1 ? `All Pages (${totalPages})` : 'All Pages (1)'}
                </button>
                {totalPages > 1 && Array.from({ length: totalPages }, (_, idx) => {
                  const pageNum = idx + 1;
                  const isAlternate = options.multiPageMode === 'alternate';
                  const sideTag = isAlternate ? (pageNum % 2 === 1 ? 'Front' : 'Back') : (pageNum === 1 ? 'Front' : '');
                  const label = sideTag ? `Page ${pageNum} (${sideTag})` : `Page ${pageNum}`;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => {
                        setPageWarning('');
                        setOptions(prev => ({ ...prev, pageRange: pageNum }));
                      }}
                      className={`px-3 py-2 rounded-xl border font-semibold transition text-center cursor-pointer ${
                        options.pageRange === pageNum
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-500'
                          : 'border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10.5px] text-gray-500 dark:text-gray-400">
                Only pages actually needed under your current layout are shown — printing any single page never repeats items from other pages.
              </p>
              {pageWarning && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-medium">
                  {pageWarning}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Content to Print</label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { key: 'showVitals', label: 'Vitals' },
                { key: 'showNotesAndDiagnosis', label: 'Clinical Notes & Diagnosis' },
                { key: 'showMedications', label: 'Medications (Rx)' },
                { key: 'showTests', label: 'Investigations / Tests' },
                { key: 'showAdvice', label: 'Doctor Advice' },
                { key: 'showFollowUp', label: 'Follow-up' },
              ].map(item => (
                <label key={item.key} className="flex items-center gap-2 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30 cursor-pointer select-none hover:bg-gray-50 dark:hover:bg-gray-800">
                  <input
                    type="checkbox"
                    checked={options[item.key]}
                    onChange={e => setOptions(prev => ({ ...prev, [item.key]: e.target.checked }))}
                    className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                  />
                  <span className="text-gray-700 dark:text-gray-200 font-medium">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Same Paper Re-print mode */}
          <div className="pt-2 border-t border-gray-100 dark:border-gray-700">
            <label className="flex items-start gap-3 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/30 dark:bg-indigo-950/20 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.samePaperMode}
                onChange={e => setOptions(prev => ({ ...prev, samePaperMode: e.target.checked }))}
                className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 mt-0.5"
              />
              <div className="text-xs">
                <span className="font-bold text-indigo-900 dark:text-indigo-300 block">Same Paper Re-print Mode</span>
                <span className="text-gray-500 dark:text-gray-400 text-[11px] leading-relaxed block mt-0.5">
                  Blanks out items that were already printed on the physical page last time, preventing double printing.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-800/80 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-700 rounded-xl transition"
          >
            Cancel
          </button>
          <button
            onClick={handlePrint}
            disabled={isPrinting}
            className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
          >
            {isPrinting ? (
              <>
                <span className="animate-spin text-sm">↻</span>
                <span>Preparing Print...</span>
              </>
            ) : (
              <>
                <span>🖨️</span>
                <span>Print Prescription</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};

export default PrintPrescriptionPreprintedSidebarModal;

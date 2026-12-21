/**
 * PrintPrescriptionSidebarLayout.jsx
 * 2-Column Sidebar Prescription Template
 * Left: Custom heading + bullet specialties (28%)
 * Right: Full Rx — Vitals, Diagnosis, Medicines (always right), Tests, Advice, Follow-up (72%)
 * MedBrainix AI Doctor System
 *
 * CONSTRAINT: Existing print components are NEVER modified.
 * This file is 100% standalone, adapted from PrintPrescription.jsx patterns.
 */

import React, { useState } from 'react';
import { generateQrSvgString } from '../../utils/qrSvg';
import { getPatientHCDisplay } from '../../utils/growthChartData';
import { formatDateIST } from '../../utils/date.util';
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
  estimateMedicationItemPx,
  estimateTestItemPx,
  estimateAvailableSplitPx,
  measurePrescriptionLayoutPx,
  paginateMedicationsAndTests,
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

/**
 * buildPrintSnapshot — identical to PrintPrescription.jsx version.
 * Sidebar content (heading + points) is NOT part of the snapshot
 * because it never changes between reprints of the same consultation.
 */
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

export const getSidebarPrescriptionStyles = (primaryColor = '#2b6cb0', secondaryColor = '#2d3748', sidebarPosition = 'left') => {
  const primaryTintBg = hexToRgba(primaryColor, 0.08);
  const primaryTintBorder = hexToRgba(primaryColor, 0.25);

  const secondaryTintBg = hexToRgba(secondaryColor, 0.035);
  const secondaryBorder = hexToRgba(secondaryColor, 0.18);
  const secondaryLightBorder = hexToRgba(secondaryColor, 0.10);
  const secondaryGradient = `linear-gradient(180deg, ${hexToRgba(secondaryColor, 0.02)} 0%, ${hexToRgba(secondaryColor, 0.05)} 100%)`;

  const sidebarBorderCss = sidebarPosition === 'right'
    ? `border-left: 2px solid ${primaryTintBorder}; padding: 2px 2px 2px 8px;`
    : `border-right: 2px solid ${primaryTintBorder}; padding: 2px 8px 2px 2px;`;

  const rxAreaPaddingCss = sidebarPosition === 'right'
    ? 'padding: 0 10px 0 0;'
    : 'padding: 0 0 0 10px;';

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
  justify-content: space-between;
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

.page-content-padding {
  padding: 0 4mm;
  box-sizing: border-box;
  width: 100%;
}

.page-top {
  width: 100%;
  flex-shrink: 0;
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

.clinic-header-container {
  width: 100%;
  overflow: hidden;
  margin-bottom: 4px;
  display: flex;
  align-items: flex-start;
  justify-content: center;
}
.clinic-header-img {
  width: 100% !important;
  height: 100% !important;
  max-height: 100% !important;
  object-fit: contain !important;
  object-position: top center !important;
  display: block !important;
}
.clinic-footer-container {
  width: 100%;
  overflow: hidden;
  margin-top: auto;
  padding-bottom: 0;
  margin-bottom: 0;
  box-sizing: border-box;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.clinic-footer-img {
  width: 100% !important;
  height: 100% !important;
  max-height: 100% !important;
  object-fit: contain !important;
  object-position: bottom center !important;
  display: block !important;
}

.header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${primaryColor}; padding-bottom: 4px; margin-bottom: 4px; min-height: 80px; }
.header-info h1 { font-size: 18px; color: ${primaryColor}; margin: 0 0 3px 0; font-weight: 800; }
.header-info p { font-size: 11px; color: ${secondaryColor}; opacity: 0.9; margin: 0; line-height: 1.35; }

.patient-info-bar { width: 100%; margin-bottom: 4px; height: 25px; overflow: hidden; }
.patient-info-line { display: flex; align-items: center; gap: 16px; width: 100%; padding: 2px 2px 4px 2px; border-bottom: 1.5px solid ${primaryTintBorder}; font-size: 11px; color: ${secondaryColor}; white-space: nowrap; }
.patient-info-item { display: inline-flex; align-items: center; gap: 4px; }
.patient-info-item .p-lbl { font-weight: 700; color: ${secondaryColor}; }
.patient-info-item .p-val { color: ${secondaryColor}; font-weight: 500; }

.patient-box { border: none; padding: 2px 0; background: transparent; }
.patient-box p { font-size: 10.5px; line-height: 1.35; margin: 1px 0; color: ${secondaryColor}; word-break: break-word; }
.patient-box b { color: ${secondaryColor}; font-weight: 800; }
${getBulletPrintCss({ clinicalFontSize: '10.5px', clinicalColor: secondaryColor, stackedSelector: '.page.rx-stacked', stackedFontSize: '11px' })}

.vitals-box { border: none; padding: 2px 0; background: transparent; margin-bottom: 4px; page-break-inside: avoid; }
.vitals-title { font-size: 9.5px; font-weight: 800; color: ${primaryColor}; text-transform: uppercase; letter-spacing: 0.6px; border-left: 2px solid ${primaryColor}; padding-left: 4px; margin-bottom: 2px; }
.vitals-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(60px, 1fr)); gap: 4px; }
.vitals-inline { display: flex; flex-wrap: wrap; gap: 0; padding: 1px 0 1px 6px; font-size: 11px; line-height: 1.25; color: ${secondaryColor}; }
.vitals-inline span { white-space: nowrap; }
.vitals-inline span + span::before { content: '|'; color: #718096; margin: 0 6px; }
.vitals-inline b { font-size: 11px; margin-right: 2px; color: ${secondaryColor}; font-weight: 800; }
.vital-item { text-align: left; border: none; padding: 1px 0; background: transparent; }
.vital-item small { font-size: 8.5px; text-transform: uppercase; color: ${secondaryColor}; opacity: 0.75; letter-spacing: 0.4px; display: block; font-weight: 700; }
.vital-item p { font-weight: 800; font-size: 11px; color: ${secondaryColor}; margin: 0; line-height: 1.2; }

.notes-diagnosis-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 4px; }
.section-title { font-size: 11px; font-weight: 800; color: ${primaryColor}; text-transform: uppercase; letter-spacing: 0.6px; border-left: 2px solid ${primaryColor}; padding-left: 4px; margin-bottom: 2px; }

.meds-tests-split { display: flex; gap: 8px; margin-bottom: 4px; align-items: stretch; height: auto; }
.reprint-shift-up { margin-top: 0mm !important; margin-left: 0mm !important; }
.reprint-shift-up .tests-col { margin-left: 0mm !important; }
.meds-col { flex: 7; min-width: 0; }
.tests-col { flex: 3; min-width: 0; display: flex; flex-direction: column; }

table.meds-table { width: 100%; border-collapse: collapse; margin-top: 2px; }
table.meds-table tr { page-break-inside: avoid; }
table.meds-table thead th { background: transparent !important; color: ${primaryColor} !important; text-align: left !important; padding: 3px 4px !important; font-size: 10.5px !important; border: none !important; border-bottom: 1px solid ${primaryTintBorder} !important; font-weight: 700 !important; text-transform: none !important; letter-spacing: normal !important; }
table.meds-table td { padding: 3px 4px !important; font-size: 10.5px !important; border: none !important; border-bottom: 1px solid ${secondaryLightBorder} !important; color: ${secondaryColor} !important; background: transparent !important; }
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

.tests-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.tests-box.box-ghost .test-item.item-ghost { color: transparent !important; }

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
table.meds-table tr.empty-row td { height: 18px !important; border: 1px solid ${secondaryLightBorder} !important; color: transparent !important; background: transparent !important; }
tr.row-ghost td { color: transparent !important; border-color: transparent !important; background: transparent !important; text-decoration: none !important; }
tr.row-ghost td * { color: transparent !important; text-decoration: none !important; }

/* Normal Cancelled / Discontinued Medications (for normal print mode only — shows dark red text) */
tr.med-cancelled td,
tr.med-cancelled td b,
tr.med-cancelled td span {
  text-decoration: line-through !important;
  text-decoration-color: #e53e3e !important;
  -webkit-text-decoration-color: #e53e3e !important;
  text-decoration-thickness: 2.5px !important;
  color: #9b2c2c !important;
  opacity: 0.9 !important;
}
tr.med-cancelled {
  background-color: rgba(229, 62, 62, 0.05) !important;
}

tr.newly-cancelled td { color: transparent !important; border-color: transparent !important; background: transparent !important; position: relative; }
tr.newly-cancelled td::after { content: ''; position: absolute; top: 50%; left: 6px; right: 6px; transform: translateY(-50%); height: 4px; background-color: #e53e3e; border-radius: 2px; visibility: visible; }
.test-item { display: inline-flex; align-items: center; position: relative; margin-bottom: 2px; font-size: 10px; color: ${secondaryColor}; max-width: 100%; }
.test-item span { font-size: 10px; }
.test-checkbox { width: 10px; height: 10px; border: 1px solid ${secondaryBorder}; margin-right: 5px; border-radius: 2px; display: inline-block; flex-shrink: 0; }

.test-instruction-row { display: inline-flex; align-items: center; position: relative; font-size: 9.5px; color: ${secondaryColor}; opacity: 0.9; margin-left: 15px; margin-top: 1px; line-height: 1.25; max-width: calc(100% - 15px); }
.test-instruction-row span { font-size: 9.5px; }

/* Ghost / already printed on paper: blank ink */
.test-item.item-ghost { color: transparent !important; }
.test-item.item-ghost span { color: transparent !important; }
.test-item.item-ghost .test-checkbox { border-color: transparent !important; background: transparent !important; }
.test-instruction-row.inst-ghost { color: transparent !important; }
.test-instruction-row.inst-ghost span { color: transparent !important; }

/* Newly Cancelled on Same Paper Mode: Hide black text & checkbox ink, draw RED STROKE across item */
.test-item.test-newly-cancelled { color: transparent !important; text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; }
.test-item.test-newly-cancelled span { color: transparent !important; text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; }
.test-item.test-newly-cancelled .test-checkbox { border-color: transparent !important; background: transparent !important; }
.test-item.test-newly-cancelled::after { content: ''; position: absolute; top: 50%; left: 0; right: 0; transform: translateY(-50%); height: 0; border-top: 2.5px solid #e53e3e !important; z-index: 10; visibility: visible; }

.test-instruction-row.inst-newly-cancelled { color: transparent !important; text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
.test-instruction-row.inst-newly-cancelled span { color: transparent !important; text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
.test-instruction-row.inst-newly-cancelled::after { content: ''; position: absolute; top: 50%; left: 0; right: 0; transform: translateY(-50%); height: 0; border-top: 2px solid #e53e3e !important; z-index: 10; visibility: visible; }

/* Normal Cancelled (fallback if rendered on normal print) */
.test-item.test-cancelled { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important; opacity: 0.85; }
.test-item.test-cancelled span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important; }
.test-instruction-row.inst-cancelled { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; color: #9b2c2c !important; opacity: 0.85; }
.test-instruction-row.inst-cancelled span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; color: #9b2c2c !important; }

.advice-inline { margin-top: 4px; }
.advice-box { height: auto; padding: 2px 0; font-size: 10.5px; line-height: 1.35; word-wrap: break-word; overflow-wrap: break-word; color: ${secondaryColor}; border: none; background: transparent; }
.advice-box p { font-size: 10.5px; word-wrap: break-word; overflow-wrap: break-word; color: ${secondaryColor}; }
.advice-box div { font-size: 10.5px; line-height: 1.45; word-wrap: break-word; overflow-wrap: break-word; color: ${secondaryColor}; }

.block-cancelled { text-decoration: line-through; text-decoration-color: #e53e3e; text-decoration-thickness: 2.5px; color: #9b2c2c !important; background-color: #fff5f5 !important; opacity: 0.85; }
.block-newly-cancelled { color: transparent !important; background-color: transparent !important; position: relative; }
.block-newly-cancelled::after { content: ''; position: absolute; top: 50%; left: 6px; right: 6px; transform: translateY(-50%); height: 4px; background-color: #e53e3e; border-radius: 2px; visibility: visible; }

.followup-box { height: auto; padding: 2px 0; font-size: 10.5px; line-height: 1.35; color: ${secondaryColor}; border: none; background: transparent; }
.followup-box p { font-size: 10.5px; color: ${secondaryColor}; }
.page-number-line { text-align: right; font-size: 9px; font-weight: 700; color: ${secondaryColor}; opacity: 0.85; margin-top: 2px; letter-spacing: 0.3px; }
.bottom-instructions { margin-top: 2px; margin-bottom: 3px; page-break-inside: avoid; }
.footer-wrapper { display: flex; justify-content: space-between; align-items: flex-end; width: 100%; page-break-inside: avoid; margin-bottom: 2px; }
.footer-portal-info { text-align: left; max-width: 60%; padding-bottom: 2px; }
.portal-qr-group { display: flex; align-items: flex-end; gap: 14px; }
.portal-qr-wrapper { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 3px; }
.portal-qr-code { padding: 2px; background: #ffffff; border: 1px solid #cbd5e0; border-radius: 4px; display: inline-block; line-height: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
.portal-info-row { font-size: 8px; line-height: 1.3; }
.portal-info-label { font-weight: 700; color: ${primaryColor}; margin-right: 3px; font-size: 8px; text-transform: uppercase; letter-spacing: 0.2px; }
.portal-info-url { color: ${secondaryColor}; font-weight: 600; font-size: 8px; word-break: break-all; }
.footer-sig { text-align: center; width: 160px; max-width: 160px; overflow: hidden; margin: 0 6mm 5mm auto; }
.footer-sig img { height: 42px; max-height: 40px; width: 100%; object-fit: contain; display: block; margin: 0 auto 2px auto; }
.sig-name { font-size: 11.5px; font-weight: 700; color: ${secondaryColor}; border-top: 1.5px solid ${primaryColor}; padding-top: 2px; min-width: 120px; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sig-details { font-size: 9px; color: ${secondaryColor}; opacity: 0.85; line-height: 1.25; margin-top: 1px; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.hide-ink { visibility: hidden !important; }
.show-ink { visibility: visible !important; }

/* ═══ SIDEBAR-SPECIFIC STYLES (Table-based for 100% PDF & Print parity) ═══ */
table.sidebar-layout-body {
  width: 100%;
  height: 100%;
  border-collapse: collapse;
  border: none;
  margin: 0;
  padding: 0;
  table-layout: fixed;
}
table.sidebar-layout-body > tbody,
table.sidebar-layout-body > tbody > tr {
  height: 100%;
}
td.specialties-sidebar-cell {
  width: 27%;
  min-width: 27%;
  max-width: 27%;
  height: 100%;
  vertical-align: top;
  ${sidebarBorderCss}
  box-sizing: border-box;
}
td.rx-main-area-cell {
  width: 73%;
  min-width: 73%;
  max-width: 73%;
  height: 100%;
  vertical-align: top;
  ${rxAreaPaddingCss}
  position: relative;
  box-sizing: border-box;
}

/* Loophole 4 & 5: Always in DOM so right column never shifts. Only visibility toggled. */
.specialties-sidebar {
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
}
.sidebar-heading { font-size: 14px; font-weight: 800; color: ${primaryColor}; margin-bottom: 6px; padding-bottom: 3px; border-bottom: 1.5px solid ${primaryTintBorder}; text-align: center; letter-spacing: 0.5px; }
.sidebar-point { display: flex; align-items: flex-start; font-size: 11px; color: ${secondaryColor}; margin-bottom: 4px; line-height: 1.35; font-weight: 500; }
.sidebar-bullet { color: ${primaryColor}; font-weight: 900; margin-right: 4px; margin-top: 1px; font-size: 11px; flex-shrink: 0; }

.rx-main-area { width: 100%; height: 100%; position: relative; display: flex; flex-direction: column; }
.rx-content-flex { position: relative; z-index: 1; flex: 1 1 auto; height: 100%; display: flex; flex-direction: column; }
.rx-bottom-pinned { margin-top: auto; flex-shrink: 0; padding-top: 6px; }
.rx-watermark {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  opacity: 0.16;
  pointer-events: none;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 500px;
  height: 500px;
  max-width: 96%;
  max-height: 94%;
}
.rx-watermark img {
  width: 480px;
  height: 480px;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  display: block;
}
.rx-content { position: relative; z-index: 1; }

/* ═══ STACKED LAYOUT OVERRIDES (Applied for Pre-printed Sidebar WhatsApp PDF when options.stackedLayout = true) ═══ */
.page.rx-stacked .page-body { flex: 1 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
.page.rx-stacked .sidebar-layout-body.rx-stacked-body { width: 100%; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: row; align-items: stretch; margin: 0; padding: 0; }
.page.rx-stacked .specialties-sidebar-cell { width: 27%; flex: 0 0 27%; min-width: 27%; max-width: 27%; box-sizing: border-box; }
.page.rx-stacked .rx-main-area-cell { width: 73%; flex: 1 1 73%; min-width: 0; max-width: 73%; min-height: 0; display: flex; flex-direction: column; position: relative; box-sizing: border-box; }
.page.rx-stacked .rx-main-area,
.page.rx-stacked .rx-content-flex { flex: 1 1 auto; min-height: 0; height: auto; display: flex; flex-direction: column; }
.page.rx-stacked .rx-flow-content { flex: 1 1 auto; min-height: 0; overflow: hidden; }
.page.rx-stacked .stacked-section { width: 100%; margin-bottom: 3px; }
.page.rx-stacked .section-title { font-size: 10.5px !important; border-left: 2px solid ${primaryColor}; padding-left: 5px; margin-bottom: 2px; line-height: 1.2; }
.page.rx-stacked .patient-box { padding: 1px 0; width: 100%; border: none; background: transparent; }
.page.rx-stacked .patient-box p { font-size: 11px !important; line-height: 1.3; margin: 1.5px 0; }
.page.rx-stacked .patient-box b { font-size: 11px !important; }
.page.rx-stacked .vitals-box { padding: 1px 0; margin-bottom: 3px; border: none; background: transparent; }
.page.rx-stacked .vitals-title { font-size: 10.5px !important; margin-bottom: 2px; }
.page.rx-stacked .vital-item small { font-size: 9px !important; }
.page.rx-stacked .vital-item p { font-size: 11px !important; line-height: 1.2; }
.page.rx-stacked .vitals-inline { font-size: 11px !important; line-height: 1.25; }
.page.rx-stacked .vitals-inline b { font-size: 11px !important; }
.page.rx-stacked table.meds-table thead th { padding: 3px 4px !important; font-size: 10.5px !important; line-height: 1.25 !important; }
.page.rx-stacked table.meds-table td { padding: 3px 4px !important; font-size: 10.5px !important; line-height: 1.25 !important; }
.page.rx-stacked table.meds-table td b { font-size: 10.5px !important; }
.page.rx-stacked table.meds-table td.med-note,
.page.rx-stacked table.meds-table td.med-note span { font-size: 9.5px !important; color: #4a5568 !important; }
.page.rx-stacked .tests-box { padding: 1px 0; width: 100%; border: none; background: transparent; }
.page.rx-stacked .test-cat-heading { color: ${primaryColor}; font-size: 10px !important; font-weight: 800; text-transform: uppercase; display: block; padding: 1px 0 2px 0; line-height: 1.2; }
.page.rx-stacked .test-item { display: flex; align-items: flex-start; margin-bottom: 2px; font-size: 11px !important; line-height: 1.3; width: 100%; }
.page.rx-stacked .test-item span { font-size: 11px !important; line-height: 1.3; }
.page.rx-stacked .test-checkbox { width: 10px; height: 10px; min-width: 10px; min-height: 10px; margin-right: 5px; margin-top: 2.5px; }
.page.rx-stacked .test-instruction-row { display: flex; align-items: flex-start; font-size: 9.5px !important; margin-left: 15px; margin-top: 1px; margin-bottom: 2px; line-height: 1.25; max-width: calc(100% - 15px); }
.page.rx-stacked .test-instruction-row span { font-size: 9.5px !important; line-height: 1.25; }
.page.rx-stacked .advice-inline { margin-top: 0; width: 100%; }
.page.rx-stacked .advice-box { padding: 1px 0; font-size: 11px !important; line-height: 1.3; width: 100%; border: none; background: transparent; }
.page.rx-stacked .advice-line,
.page.rx-stacked .advice-box p,
.page.rx-stacked .advice-box div { font-size: 11px !important; line-height: 1.3; margin-bottom: 1.5px; }
.page.rx-stacked .bottom-instructions .section-title { font-size: 10.5px !important; border-left-width: 2px; padding-left: 4px; margin-bottom: 2px; }
.page.rx-stacked .followup-box { padding: 1px 0; font-size: 10.5px !important; line-height: 1.3; border: none; background: transparent; }
.page.rx-stacked .followup-box p,
.page.rx-stacked .followup-box b { font-size: 10.5px !important; }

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
    font-size: 0 !important;
    line-height: 0 !important;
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
    box-sizing: border-box !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: space-between !important;
    font-size: 13px !important;
    line-height: 1.3 !important;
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
  .page-content-padding {
    padding: 0 4mm !important;
    width: 100% !important;
  }
  .specialties-sidebar {
    border-right-color: ${primaryTintBorder} !important;
  }
  th {
    background-color: transparent !important;
    border: none !important;
    border-bottom-color: ${primaryTintBorder} !important;
    color: ${primaryColor} !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .vital-item, .tests-box, .patient-box, .vitals-box {
    background: transparent !important;
    border: none !important;
  }
  td {
    border-color: ${secondaryLightBorder} !important;
    color: ${secondaryColor} !important;
  }
  .sidebar-heading {
    font-size: 14.5px !important;
    margin-bottom: 7px !important;
    color: ${primaryColor} !important;
    border-bottom-color: ${primaryTintBorder} !important;
  }
  .sidebar-point {
    font-size: 11.5px !important;
    line-height: 1.45 !important;
    margin-bottom: 5.5px !important;
    color: ${secondaryColor} !important;
  }
  .sidebar-bullet {
    font-size: 11px !important;
    color: ${primaryColor} !important;
  }
  .section-title {
    color: ${primaryColor} !important;
    border-left-color: ${primaryColor} !important;
  }
  .vitals-title {
    color: ${primaryColor} !important;
  }
  .clinic-header-img {
    width: 100% !important;
    height: 100% !important;
    max-height: 100% !important;
    object-fit: contain !important;
    object-position: top center !important;
    display: block !important;
  }
  .clinic-footer-img {
    width: 100% !important;
    height: 100% !important;
    max-height: 100% !important;
    object-fit: contain !important;
    object-position: bottom center !important;
    display: block !important;
  }
  .clinic-footer-container {
    margin-top: auto !important;
    padding-bottom: 0 !important;
    margin-bottom: 0 !important;
    display: flex !important;
    align-items: flex-end !important;
    justify-content: center !important;
    overflow: hidden !important;
  }
  .rx-watermark {
    position: absolute !important;
    top: 50% !important;
    left: 50% !important;
    transform: translate(-50%, -50%) !important;
    opacity: 0.16 !important;
    pointer-events: none !important;
    z-index: 10 !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    width: 500px !important;
    height: 500px !important;
    max-width: 96% !important;
    max-height: 94% !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .rx-watermark img {
    width: 480px !important;
    height: 480px !important;
    max-width: 100% !important;
    max-height: 100% !important;
    object-fit: contain !important;
    display: block !important;
    opacity: 1 !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .page-bottom {
    margin-top: auto !important;
    width: 100% !important;
    flex-shrink: 0 !important;
    margin-bottom: 0 !important;
    padding-bottom: 0 !important;
  }
  .hide-ink { visibility: hidden !important; }
  .show-ink { visibility: visible !important; }
  tr.med-cancelled td { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
  .test-item.test-cancelled { text-decoration: line-through !important; color: #e53e3e !important; }
  .block-cancelled { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
  tr.newly-cancelled td::after { visibility: visible !important; background-color: #e53e3e !important; }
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
  .cancelled-span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
}
`;
};

export const SIDEBAR_PRESCRIPTION_STYLES = getSidebarPrescriptionStyles();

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

export const buildPrescriptionContent = (rawPatient, rawConsultation, rawDoctorProfile, options = {}) => {
  const { patient, consultationData: consultation, doctorProfile } = sanitizePrintData(rawPatient, rawConsultation, rawDoctorProfile);
  const {
    showHeader = true,
    showFooter = true,
    isBlankLetterhead = false,
    showVitals = true,
    showNotesAndDiagnosis = true,
    showMedications = true,
    showTests = true,
    showAdvice = true,
    showFollowUp = true,
    samePaperMode = false,
    blankHeader = false,
    blankVitalsDiagnosis = false,
    previousSnapshot = null
  } = options;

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
  const headerHeight = options.headerHeight ?? options.preprintedHeaderHeight ?? clinicInfo.preprinted_header_height ?? 56;
  const footerHeight = options.footerHeight ?? options.preprintedFooterHeight ?? clinicInfo.preprinted_footer_height ?? 30;
  const primaryColor = options.primaryColor || clinicInfo.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || clinicInfo.secondary_color || '#2d3748';
  const primaryTintBorder = hexToRgba(primaryColor, 0.25);
  const sidebarPosition = options.sidebarPosition || options.preprintedSidebarPosition || clinicInfo.preprinted_sidebar_position || 'left';

  // Loophole 3: sidebar_points already parsed by backend; safety net for raw string edge case
  let sidebarPoints = [];
  const rawPoints = doctorProfile?.clinic_info?.sidebar_points;
  if (Array.isArray(rawPoints)) {
    sidebarPoints = rawPoints;
  } else if (typeof rawPoints === 'string' && rawPoints.trim()) {
    try { sidebarPoints = JSON.parse(rawPoints); } catch { sidebarPoints = []; }
  }
  const sidebarHeading = doctorProfile?.clinic_info?.sidebar_heading || 'उपचार';

  const hideTopHeader = samePaperMode || blankHeader;

  const getMedKey = (m) => (m?.id != null ? `id:${m.id}` : `${m?.name}|${m?.dosage}|${m?.duration}`);
  const getTestKey = (t) => (typeof t === 'string' ? `n:${t}` : (t?.id != null ? `id:${t.id}` : `n:${t?.name}`));

  const prevMedMap = new Map((previousSnapshot?.medications || []).map(m => [getMedKey(m), m.status || 'ACTIVE']));
  const prevTestMap = new Map((previousSnapshot?.testsRecommended || []).map(t => [getTestKey(t), (typeof t === 'string' ? 'ACTIVE' : (t.status || 'ACTIVE'))]));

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
    { label: "TEMP", value: (vitals.temperature || patient?.temperature) ? `${vitals.temperature || patient?.temperature}F` : null },
    { label: "WT", value: (vitals.weight || patient?.weight) ? `${vitals.weight || patient?.weight} kg` : null },
    { label: "HT", value: vitals.height ? `${vitals.height} cm` : null },
    { label: "BMI", value: vitals.bmi },
    { label: "SPO2", value: (vitals.spo2 || patient?.spo2) ? `${vitals.spo2 || patient?.spo2}%` : null },
    { label: "RESP", value: vitals.respiratory_rate ? `${vitals.respiratory_rate}/min` : null },
    { label: "SUGAR", value: vitals.sugar ? `${vitals.sugar} mg/dL` : null },
    { label: "HC", value: hcDisplay.text }
  ].filter(v => Boolean(v.value));

  const vitalsList = filledVitals.length > 0 ? filledVitals : [
    { label: "BP", value: "" }, { label: "TEMP", value: "" }, { label: "WT", value: "" }, { label: "SPO2", value: "" }
  ];

  const medItemEntries = sortedMedications.map((med, idx) => {
    const isCancelled = med.status === 'CANCELLED';
    const cleanInstructions = med.instructions ? med.instructions.replace(/^DOCTOR ADVICE\s*/i, '') : '';
    const prevStatus = prevMedMap.get(getMedKey(med));
    const isNew = samePaperMode && (med.isSaved === false || prevStatus === undefined);
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && !isNew && prevStatus !== undefined && !isCancelled && !isReactivated && prevStatus === (med.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;
    const rowClass = [
      isCancelledOnSamePaper ? 'newly-cancelled' : '',
      isUnchangedSincePrint ? 'row-ghost' : '',
      (samePaperMode && isNew && !isCancelled) ? 'row-new' : ''
    ].filter(Boolean).join(' ');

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
    const freqHtml = `${freqDisplay.main ? `<div>${freqDisplay.main}</div>` : ''}${freqSubLines.length ? `<div style="font-size:9px;line-height:1.2;opacity:0.85;margin-top:1px;">${freqSubLines.join(' · ')}</div>` : ''}`;
    const qtyText = med.quantity !== undefined && med.quantity !== null && String(med.quantity).trim() !== '' ? `Qty ${String(med.quantity).trim()}` : '';
    const durationVal = isStat ? '' : (med.duration || '');
    const durationHtml = `${durationVal ? `<div>${durationVal}</div>` : ''}${qtyText ? `<div style="font-size:9px;line-height:1.2;opacity:0.85;">${qtyText}</div>` : ''}`;
    const doseText = medRules.dosage
      ? (med.dose_unit ? formatDoseQuantity(med.dosage) : String(med.dosage || '').trim())
      : (!med.dose_unit && String(med.dosage || '').trim() ? String(med.dosage).trim() : '');
    const doseUnitText = medRules.doseUnit ? getDoseUnitDisplay(med) : '';
    const dosageDisplay = doseUnitText || doseText;
    const routeDisplay = medRules.route ? String(med.route || '').trim() : '';
    const makeHtml = (probeAttr = '') => `<tr class="${rowClass}" ${probeAttr}>
            <td><b>${printableName}</b>${composition ? `<div style="font-size:9px;line-height:1.15;margin-top:1px;">(${composition})</div>` : ''}</td>
            <td>${dosageDisplay}</td>
            <td>${freqHtml}</td>
            <td>${routeDisplay}</td>
            <td>${durationHtml}</td>
            <td>${isStat || !medRules.food ? '' : formatFoodRelationHtml(med.foodRelation)}</td>
          </tr>
          ${cleanInstructions ? `<tr class="${rowClass}" ${probeAttr}><td colspan="6" class="med-note"><span style="color:${primaryColor};font-weight:800;font-size:10.5px;margin-right:4px;">&#x21B3;</span><span>${cleanInstructions}</span></td></tr>` : ""}`;
    return { med, idx, makeHtml };
  });

  const renderMedsTable = (entries, isProbe = false) => entries.length === 0
    ? ''
    : `<table class="meds-table ${chromeAlreadyPrinted ? 'chrome-ghost' : ''}">
      <thead class="${chromeClass}">
        <tr>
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
    </table>`;

  const testGroups = groupByCategory(sortedTests);
  const testItemSpecs = [];
  Object.entries(testGroups).forEach(([cat, tests]) => {
    const categoryAlreadyPrinted = chromeAlreadyPrinted && prevTestCategorySet.has(cat);
    tests.forEach((t) => {
      const idx = testItemSpecs.length;
      const isCancelled = t.status === 'CANCELLED';
      const prevStatus = prevTestMap.get(getTestKey(t));
      const isNewTest = samePaperMode && (t.isSaved === false || prevStatus === undefined);
      const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
      const isUnchangedSincePrint = samePaperMode && previousSnapshot && !isNewTest && prevStatus !== undefined && !isCancelled && !isReactivated && prevStatus === (t.status || 'ACTIVE');
      const isCancelledOnSamePaper = samePaperMode && isCancelled;

      const testItemClass = [
        isUnchangedSincePrint ? 'item-ghost' : '',
        (samePaperMode && isNewTest && !isCancelled) ? 'item-new' : '',
        isCancelledOnSamePaper ? 'test-newly-cancelled' : ''
      ].filter(Boolean).join(' ');

      const instClass = [
        isUnchangedSincePrint ? 'inst-ghost' : '',
        isCancelledOnSamePaper ? 'inst-newly-cancelled' : ''
      ].filter(Boolean).join(' ');

      const makeItemHtml = (probeAttr = '') => `<div style="margin-bottom: 3.5px;" ${probeAttr}>
          <div class="test-item ${testItemClass}">
            <span class="test-checkbox"></span>
            <span style="font-weight:600;">${t.name}</span>
            ${(t.urgency && t.urgency.toLowerCase() !== 'routine') ? ` <span style="color:#e53e3e;font-size:9px;font-weight:700;margin-left:4px;text-transform:uppercase;">(${t.urgency})</span>` : ''}
          </div>
          ${t.instructions ? `<div class="test-instruction-row ${instClass}"><span style="color:${primaryColor};font-weight:800;margin-right:2px;">&#x21B3;</span><span>${t.instructions}</span></div>` : ''}
        </div>`;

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
    return grouped.map((g) => `<div style="margin-bottom: 6px;">
      <b ${isProbe ? `data-probe-cat="${g.cat}"` : ''} class="${g.categoryAlreadyPrinted ? 'hide-ink' : ''}" style="color:${primaryColor}; font-size: 10.5px; text-transform: uppercase;">${g.cat}:</b>
      <div style="margin-top: 2px;">
        ${g.items.map((item) => item.makeItemHtml(isProbe ? `data-probe-test="${item.idx}"` : '')).join('')}
      </div>
    </div>`).join('');
  };

  const doctorAdviceArray = (Array.isArray(consultation?.doctorAdvice) ? consultation.doctorAdvice : [])
    .filter(adv => samePaperMode || (typeof adv === 'object' && adv !== null ? adv.status !== 'CANCELLED' : true));
  const prevAdviceMap = new Map((previousSnapshot?.doctorAdvice || []).map(adv => [adv.id, adv.status || 'ACTIVE']));
  const chromeAdviceAlreadyPrinted = samePaperMode && previousSnapshot && (previousSnapshot.doctorAdvice || []).length > 0;

  // Re-activated advice: sort to bottom (ghost at original position handled via filter order)
  const sortedAdviceArray = samePaperMode && previousSnapshot
    ? [
        ...doctorAdviceArray.filter(adv => prevAdviceMap.get(adv.id) !== 'CANCELLED' || adv.status === 'CANCELLED'),
        ...doctorAdviceArray.filter(adv => prevAdviceMap.get(adv.id) === 'CANCELLED' && adv.status !== 'CANCELLED'),
      ]
    : doctorAdviceArray;

  const adviceItemsHTML = sortedAdviceArray.map((adv) => {
    const isCancelled = adv.status === 'CANCELLED';
    const prevStatus = prevAdviceMap.get(adv.id);
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && prevStatus !== undefined && !isCancelled && !isReactivated && prevStatus === (adv.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;
    // Unchanged: ghost (transparent text placeholder to hold space)
    if (isUnchangedSincePrint) {
      return formatAdviceEntryHtml(adv.text, {
        style: 'color:transparent;font-size:10.5px;line-height:1.45;margin-bottom:3px;',
        emptyFallback: '&nbsp;'
      });
    }
    // Cancelled on same paper: transparent text + visible red strikethrough line only (no dark text reprint)
    if (isCancelledOnSamePaper) {
      return formatAdviceEntryHtml(adv.text, {
        style: 'color:transparent;text-decoration:line-through;text-decoration-color:#e53e3e;-webkit-text-decoration-color:#e53e3e;text-decoration-thickness:3px;font-size:10.5px;line-height:1.45;margin-bottom:3px;'
      });
    }
    // Re-activated: print normally (physical paper already has strikethrough, so we reprint visibly)
    return formatAdviceEntryHtml(adv.text, {
      style: 'font-size:10.5px;line-height:1.45;margin-bottom:3px;'
    });
  }).join('');

  const formatImgSrc = (url) => {
    if (!url) return '';
    return resolveProtectedFileUrl(url);
  };

  const headerImgUrl = doctorProfile?.clinic_info?.header_image;
  const footerImgUrl = doctorProfile?.clinic_info?.footer_image;
  const logoUrl = doctorProfile?.clinic_info?.logo || doctorProfile?.logo || doctorProfile?.clinic_logo;
  const watermarkUrl = doctorProfile?.clinic_info?.watermark_image || doctorProfile?.clinic_info?.logo || doctorProfile?.logo || doctorProfile?.clinic_logo;
  const degreesText = Array.isArray(doctorProfile?.degrees)
    ? doctorProfile.degrees.filter(Boolean).join(', ')
    : (typeof doctorProfile?.degrees === 'string' ? doctorProfile.degrees : '');

  const useFullHeaderDOM = samePaperMode || (!isBlankLetterhead && showHeader);
  const useBlankPlaceholder = !samePaperMode && isBlankLetterhead;
  const useFullFooterDOM = samePaperMode || (!isBlankLetterhead && showFooter);
  const useBlankFooterPlaceholder = !samePaperMode && isBlankLetterhead;

  const combinedHeaderFooter = (useFullHeaderDOM && headerImgUrl ? headerHeight : (useBlankPlaceholder ? headerHeight : 25)) + 
    ((useFullFooterDOM && footerImgUrl) || useBlankFooterPlaceholder ? footerHeight : 20);

  // When combined header and footer is large (e.g. 53mm + 53mm = 106mm vs standard ~70mm),
  // dynamically compress meds/tests, advice, and followup boxes so total page stays within 297mm A4 bounds.
  const extraHeaderFooter = Math.max(0, combinedHeaderFooter - 70);
  const medsTestsHeightMm = Math.max(46, Math.round(72 - (extraHeaderFooter * 0.55)));
  const adviceBoxHeightMm = Math.max(16, Math.round(28 - (extraHeaderFooter * 0.30)));
  const followupBoxHeightMm = Math.max(9, Math.round(13 - (extraHeaderFooter * 0.15)));

  const adviceBlockHTML = ((showAdvice && doctorAdviceArray.length > 0) || (samePaperMode && doctorAdviceArray.length > 0)) ? `
    <div class="advice-inline">
      <div class="section-title ${chromeAdviceAlreadyPrinted ? 'hide-ink' : chromeClass}">Advice</div>
      <div class="patient-box advice-box" style="padding: 6px 12px;">${adviceItemsHTML}</div>
    </div>` : '';

  // Loophole 4 & 5: Sidebar stays in DOM (width preserved), only visibility toggled via hide-ink
  const sidebarHidden = samePaperMode || isBlankLetterhead;
  const isPdf = options.isPdf || options.hideWatermark;
  const shouldRenderWatermark = watermarkUrl && !samePaperMode && !isBlankLetterhead && !isPdf;

  const sidebarHTML = `<div class="specialties-sidebar ${sidebarHidden ? 'hide-ink' : ''}">
      <div class="sidebar-heading">${sidebarHeading}</div>
      ${sidebarPoints.map(point => `<div class="sidebar-point"><span class="sidebar-bullet">&#x2022;</span><span>${point}</span></div>`).join('')}
    </div>`;

  const followupPrevStatus = previousSnapshot ? (previousSnapshot.followUpStatus || 'ACTIVE') : 'ACTIVE';
  const isFollowUpCancelled = followUpStatus === 'CANCELLED';
  const isFollowUpNewlyCancelled = samePaperMode && previousSnapshot && followupPrevStatus === 'ACTIVE' && isFollowUpCancelled;
  const isFollowUpNormalCancelled = isFollowUpCancelled && !isFollowUpNewlyCancelled;
  const followUpUnchangedSincePrint = samePaperMode && previousSnapshot &&
    normalizeFollowUpValue(previousSnapshot.followUpDays) === normalizeFollowUpValue(followUpDays) &&
    (previousSnapshot.followUpValue ?? null) === (followUpValue ?? null) &&
    (previousSnapshot.followUpUnit ?? null) === (followUpUnit ?? null) &&
    (previousSnapshot.followUpInstructions || '') === (followUpInstructions || '') &&
    followupPrevStatus === followUpStatus;
  const followupClass = [
    isFollowUpNormalCancelled ? 'block-cancelled' : '',
    followUpUnchangedSincePrint ? 'hide-ink' : '',
    isFollowUpNewlyCancelled ? 'block-newly-cancelled' : ''
  ].filter(Boolean).join(' ');

  const hideFollowUpForZero = isZeroFollowUpValue(followUpDays, followUpValue, followUpUnit) && !String(followUpInstructions || '').trim();
  const showFollowUpEffective = showFollowUp && !hideFollowUpForZero && (samePaperMode || followUpStatus !== 'CANCELLED');

  const stackedLayout = Boolean(options.stackedLayout);

  const adviceEntries = [];
  sortedAdviceArray.forEach((adv) => {
    const isCancelled = adv.status === 'CANCELLED';
    const prevStatus = prevAdviceMap.get(adv.id);
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && prevStatus !== undefined && !isCancelled && !isReactivated && prevStatus === (adv.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;
    const rawText = adv.text || '';
    const parsedLines = parsePrintLines(rawText);
    const lineList = parsedLines.length > 0 ? parsedLines : [rawText];
    lineList.forEach((lineText) => {
      const idx = adviceEntries.length;
      const isPlaceholder = !lineText;
      const makeHtml = (probeAttr = '') => {
        if (isPlaceholder) return `<div class="advice-line" ${probeAttr}>&nbsp;</div>`;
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
            style: 'color:transparent;text-decoration:line-through;text-decoration-color:#e53e3e;-webkit-text-decoration-color:#e53e3e;text-decoration-thickness:3px;',
            extraAttr: probeAttr
          });
        }
        return formatAdviceEntryHtml(lineText, {
          className: 'advice-line rx-bullet-row',
          extraAttr: probeAttr
        });
      };
      adviceEntries.push({ idx, text: lineText, makeHtml });
    });
  });

  if (stackedLayout) {
    const hasVitalsBlock = showVitals && vitalsList.length > 0;
    const hasNotesData = Boolean(String(chiefComplaint || '').trim() || String(history || '').trim() || String(developmentHistory || '').trim());
    const hasNotesBlock = showNotesAndDiagnosis && hasNotesData;
    const hasDiagData = Boolean(String(diagnosisProvisional || '').trim() || String(diagnosisNotes || '').trim() || String(examination || '').trim());
    const hasDiagnosisBlock = showNotesAndDiagnosis && hasDiagData;

    const renderStackedVitals = (isProbe = false) => hasVitalsBlock ? `
      <div class="vitals-box ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-block="vitals"' : ''}>
        <div class="vitals-title">Vitals</div>
        <div class="vitals-inline">
          ${vitalsList.map(v => `<span><b>${v.label}:</b> ${v.value || '&nbsp;'}</span>`).join('')}
        </div>
      </div>` : '';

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

    const renderStackedNotes = (entries = [], { showTitle = true, showEmpty = false } = {}, isProbe = false) => {
      if (!showNotesAndDiagnosis) return '';
      if (entries.length === 0 && !showEmpty) return '';
      return `
        <div class="stacked-section" ${isProbe ? 'data-probe-block="notes"' : ''}>
          ${showTitle ? `<div class="section-title ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-notes-title="1"' : ''}>Clinical Notes</div>` : ''}
          <div class="patient-box ${hideVitalsDiag ? 'box-ghost hide-ink' : ''}">
            ${entries.length > 0 ? entries.map((e) => e.makeHtml(isProbe)).join('') : '<p>&nbsp;</p>'}
          </div>
        </div>`;
    };

    const renderStackedDiagnosis = (entries = [], { showTitle = true, showEmpty = false } = {}, isProbe = false) => {
      if (!hasDiagnosisBlock) return '';
      if (entries.length === 0 && !showEmpty) return '';
      return `
        <div class="stacked-section" ${isProbe ? 'data-probe-block="diagnosis"' : ''}>
          ${showTitle ? `<div class="section-title ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-diag-title="1"' : ''}>Diagnosis</div>` : ''}
          <div class="patient-box ${hideVitalsDiag ? 'box-ghost hide-ink' : ''}">
            ${entries.length > 0 ? entries.map((e) => e.makeHtml(isProbe)).join('') : '<p><b>Diagnosis:</b> —</p>'}
          </div>
        </div>`;
    };

    const renderStackedTestsBox = (specs, isProbe = false) => {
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
      return grouped.map((g) => `<div style="margin-bottom: 4px;">
        <b ${isProbe ? `data-probe-cat="${g.cat}"` : ''} class="test-cat-heading ${g.categoryAlreadyPrinted ? 'hide-ink' : ''}">${g.cat}:</b>
        <div style="margin-top: 1px;">
          ${g.items.map((item) => item.makeItemHtml(isProbe ? `data-probe-test="${item.idx}"` : '')).join('')}
        </div>
      </div>`).join('');
    };

    const renderStackedSidebarPage = ({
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
      const rxCellPadding = sidebarPosition === 'right' ? 'padding: 0 10px 0 0;' : 'padding: 0 0 0 10px;';
      const sidebarBorderCss = sidebarPosition === 'right'
        ? `border-left: 2px solid ${sidebarHidden ? 'transparent' : primaryTintBorder}; padding: 2px 2px 2px 8px;`
        : `border-right: 2px solid ${sidebarHidden ? 'transparent' : primaryTintBorder}; padding: 2px 8px 2px 2px;`;

      const medsHtml = (showMedications && (pageMeds.length > 0 || showEmptyMeds)) ? `
        <div class="stacked-section ${samePaperMode ? 'reprint-shift-up' : ''}" ${isProbe ? (pageMeds.length > 0 ? 'data-probe-section="meds"' : 'data-probe-meds-empty="1"') : ''}>
          ${showMedsTitle ? `<div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-meds-title="1"' : ''}>Medications</div>` : ''}
          ${renderMedsTable(pageMeds, isProbe)}
        </div>` : '';

      const testsBodyHtml = pageTests.length > 0 ? renderStackedTestsBox(pageTests, isProbe) : '';

      const testsHtml = (showTests && pageTests.length > 0) ? `
        <div class="stacked-section" ${isProbe ? (pageTests.length > 0 ? 'data-probe-section="tests"' : 'data-probe-tests-empty="1"') : ''}>
          ${showTestsTitle ? `<div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-tests-title="1"' : ''}>Investigations</div>` : ''}
          <div class="tests-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}">${testsBodyHtml}</div>
        </div>` : '';

      const adviceHtml = ((showAdvice || samePaperMode) && pageAdvice.length > 0) ? `
        <div class="stacked-section advice-inline" ${isProbe ? 'data-probe-section="advice"' : ''}>
          ${showAdviceTitle ? `<div class="section-title ${chromeAdviceAlreadyPrinted ? 'hide-ink' : chromeClass}" ${isProbe ? 'data-probe-advice-title="1"' : ''}>Advice</div>` : ''}
          <div class="patient-box advice-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}">${pageAdvice.map((e) => e.makeHtml(isProbe ? `data-probe-advice="${e.idx}"` : '')).join('')}</div>
        </div>` : '';

      const blocksHtml = [
        blocks.includes('vitals') ? renderStackedVitals(isProbe) : '',
        renderStackedNotes(pageNotes, { showTitle: showNotesTitle, showEmpty: showEmptyNotes }, isProbe),
        renderStackedDiagnosis(pageDiagnosis, { showTitle: showDiagTitle, showEmpty: showEmptyDiagnosis }, isProbe),
      ].join('');

      const showFollowupOnThisPage = showFollowUpEffective && (isProbe || (!isFlowProbe && pageIndex === totalPages - 1));
      const showDoctorCredentialsOnThisPage = !isProbe && !isFlowProbe && pageIndex === totalPages - 1;

      const rxCellHTML = `
        <div class="rx-main-area-cell" style="${rxCellPadding}">
          <div class="rx-main-area">
            ${shouldRenderWatermark ? `<div class="rx-watermark"><img src="${formatImgSrc(watermarkUrl)}" alt="watermark" /></div>` : ''}
            <div class="rx-content rx-content-flex">
              <div class="${chromeClass}" style="font-size:24px;font-weight:900;color:${primaryColor};margin-bottom:4px;line-height:1;">&#x211E;</div>
              <div class="rx-flow-content" ${(isProbe || isFlowProbe) ? 'data-probe-flow="1"' : ''}>
                ${blocksHtml}
                ${medsHtml}
                ${testsHtml}
                ${adviceHtml}
                ${showFollowupOnThisPage ? `
                  <div class="bottom-instructions" ${isProbe ? 'data-probe-followup="1"' : ''}>
                    <div style="margin-bottom: 3px;"><div class="section-title ${chromeClass}">Follow-up</div><div class="patient-box followup-box ${followupClass}">${formatFollowUpHTML(followUpDays, followUpInstructions, followUpValue, followUpUnit, followUpDate)}</div></div>
                  </div>
                ` : (samePaperMode && !isProbe && !isFlowProbe && pageIndex === totalPages - 1 ? `
                  <div class="bottom-instructions">
                    <div style="margin-bottom:3px;"><div class="followup-box" style="border-color:transparent;background:transparent;height:${followupBoxHeightMm}mm;max-height:${followupBoxHeightMm}mm;"></div></div>
                  </div>
                ` : '')}
                ${showDoctorCredentialsOnThisPage ? `
                  <div class="${samePaperMode ? 'hide-ink' : ''}">
                    ${useFullFooterDOM ? `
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
                    ` : ''}
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        </div>`;

      const sidebarDivHTML = `
        <div class="specialties-sidebar-cell" style="${sidebarBorderCss}">
          ${sidebarHTML}
        </div>`;

      return `<div class="page rx-stacked${(!useFullHeaderDOM && !useBlankPlaceholder) ? ' no-header-pad' : ''}" ${probeAttr}>
        <div class="page-top">
          <div class="clinic-header-container ${hideTopHeader ? 'hide-ink' : ''}" style="${(headerImgUrl || useBlankPlaceholder) ? `height: ${headerHeight}mm; min-height: ${headerHeight}mm; max-height: ${headerHeight}mm;` : ''}">
            ${useFullHeaderDOM ? (
        headerImgUrl
          ? `<img src="${formatImgSrc(headerImgUrl)}" class="clinic-header-img" />`
          : `<div class="page-content-padding"><div class="header"><div class="header-info"><h1>${doctorProfile?.clinic_info?.name || doctorProfile?.organization_name || "Medical Clinic"}</h1><p>${[doctorProfile?.clinic_info?.address, doctorProfile?.clinic_info?.city, doctorProfile?.clinic_info?.state, doctorProfile?.clinic_info?.pincode].filter(Boolean).join(', ')}</p><p>${[doctorProfile?.clinic_info?.phone ? `&#128222; ${doctorProfile.clinic_info.phone}` : null, doctorProfile?.clinic_info?.email ? `&#9993;&#65039; ${doctorProfile.clinic_info.email}` : null].filter(Boolean).join(' | ')}</p></div>${logoUrl ? `<img src="${formatImgSrc(logoUrl)}" style="max-height: 70px;" />` : ''}</div></div>`
      ) : (useBlankPlaceholder ? `<div style="height: ${headerHeight}mm;"></div>` : '')}
          </div>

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
        </div>

        <div class="page-body page-content-padding">
          <div class="sidebar-layout-body rx-stacked-body">
            ${sidebarPosition === 'right' ? (rxCellHTML + sidebarDivHTML) : (sidebarDivHTML + rxCellHTML)}
          </div>
        </div>

        <div class="page-bottom">
          ${(useFullFooterDOM && footerImgUrl) || useBlankFooterPlaceholder ? `<div class="clinic-footer-container ${samePaperMode ? 'hide-ink' : ''}" style="height: ${footerHeight}mm; min-height: ${footerHeight}mm; max-height: ${footerHeight}mm;">${(useFullFooterDOM && footerImgUrl) ? `<img src="${formatImgSrc(footerImgUrl)}" class="clinic-footer-img" />` : `<div style="height: ${footerHeight}mm;"></div>`}</div>` : ''}
        </div>
      </div>`;
    };

    const stylesForStacked = getSidebarPrescriptionStyles(primaryColor, secondaryColor, sidebarPosition);
    const measuredStacked = measureSequentialLayoutPx({
      styles: stylesForStacked,
      blockKeys: ['vitals', 'notes', 'diagnosis'],
      noteItemCount: hasNotesBlock ? noteEntries.length : 0,
      diagItemCount: hasDiagnosisBlock ? diagEntries.length : 0,
      medRowCount: medItemEntries.length,
      testItemSpecs,
      adviceCount: (showAdvice || samePaperMode) ? adviceEntries.length : 0,
      buildProbePageHtml: () => {
        const probe1 = renderStackedSidebarPage({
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
        const probeN = renderStackedSidebarPage({
          pageIndex: 1,
          totalPages: 2,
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

    const fallbackStacked = estimateSequentialLayoutFallback({
      pageHeightMm: 297,
      headerHeightMm: (useFullHeaderDOM && headerImgUrl) || useBlankPlaceholder ? headerHeight : 25,
      footerHeightMm: (useFullFooterDOM && footerImgUrl) || useBlankFooterPlaceholder ? footerHeight : 20,
      pageTopMarginMm: 0,
      patientBarMm: 7,
      pageBottomExtraMm: 0,
      hasFollowUp: false,
      hasRxGlyph: true,
      hasVitals: hasVitalsBlock,
      chiefComplaint,
      history,
      developmentHistory,
      diagnosisProvisional,
      diagnosisNotes,
      examination,
      noteEntries: hasNotesBlock ? noteEntries : [],
      diagEntries: hasDiagnosisBlock ? diagEntries : [],
      meds: sortedMedications,
      tests: testItemSpecs,
      adviceEntries: (showAdvice || samePaperMode) ? adviceEntries : []
    });

    const layoutStacked = measuredStacked || fallbackStacked;
    const doctorCredentialsReservePx = 108;
    const stackedPages = paginateSequentialFlow({
      page1MaxPx: layoutStacked.page1MaxPx,
      pageNMaxPx: layoutStacked.pageNMaxPx,
      followupInFlow: true,
      followupHeightPx: (layoutStacked.followupHeightPx || (showFollowUpEffective ? 52 : 0)) + doctorCredentialsReservePx,
      preBlocks: [
        { key: 'vitals', visible: hasVitalsBlock, heightPx: layoutStacked.blocks.vitals || 0 },
      ],
      notes: hasNotesBlock ? {
        items: noteEntries,
        heights: layoutStacked.noteHeights || [],
        headerPx: layoutStacked.notesSectionHeaderPx || 30,
        contHeaderPx: layoutStacked.notesContHeaderPx || 14,
        showWhenEmpty: samePaperMode && noteEntries.length === 0,
        emptyBoxPx: layoutStacked.notesEmptyBoxPx || 36
      } : null,
      diagnosis: hasDiagnosisBlock ? {
        items: diagEntries,
        heights: layoutStacked.diagHeights || [],
        headerPx: layoutStacked.diagSectionHeaderPx || 30,
        contHeaderPx: layoutStacked.diagContHeaderPx || 14,
        showWhenEmpty: samePaperMode && diagEntries.length === 0,
        emptyBoxPx: layoutStacked.diagEmptyBoxPx || 36
      } : null,
      meds: {
        items: showMedications ? medItemEntries : [],
        heights: layoutStacked.medHeights,
        headerPx: layoutStacked.medSectionHeaderPx,
        contHeaderPx: layoutStacked.medContHeaderPx || 30,
        showWhenEmpty: showMedications && medItemEntries.length === 0,
        emptyBoxPx: layoutStacked.medEmptyBoxPx
      },
      tests: {
        items: showTests ? layoutStacked.testHeights : [],
        headerPx: layoutStacked.testsSectionHeaderPx,
        contHeaderPx: layoutStacked.testsContHeaderPx || 12,
        showWhenEmpty: showTests && testItemSpecs.length === 0,
        emptyBoxPx: layoutStacked.testsEmptyBoxPx
      },
      advice: {
        items: (showAdvice && adviceEntries.length > 0) || (samePaperMode && adviceEntries.length > 0) ? adviceEntries : [],
        heights: layoutStacked.adviceHeights,
        headerPx: layoutStacked.adviceSectionHeaderPx,
        contHeaderPx: layoutStacked.adviceContHeaderPx || 12
      }
    });

    const totalStackedPages = stackedPages.length;
    return stackedPages
      .map((p) =>
        renderStackedSidebarPage({
          pageIndex: p.pageIndex,
          totalPages: totalStackedPages,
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
  }

  const renderSidebarPage = ({ pageIndex, totalPages, pageMeds, pageTests, isProbe = false, probeAttr = '' }) => {
    const isFirstPage = pageIndex === 0;
    const showMedsSection = showMedications && pageMeds.length > 0;
    const showTestsSection = showTests && pageTests.length > 0;
    const testsBodyHtml = pageTests.length > 0 ? renderTestsBox(pageTests, isProbe) : '';
    const hasNotesData = [chiefComplaint, history, developmentHistory].some(v => String(v || '').trim());
    const hasDiagData = [diagnosisProvisional, diagnosisNotes, examination].some(v => String(v || '').trim());
    const showFollowupOnThisPage = showFollowUpEffective && (isProbe || pageIndex === totalPages - 1);
    const showDoctorCredentialsOnThisPage = !isProbe && pageIndex === totalPages - 1;

    const rxCellPadding = sidebarPosition === 'right' ? 'padding: 0 10px 0 0;' : 'padding: 0 0 0 10px;';
    const sidebarBorderCss = sidebarPosition === 'right'
      ? `border-left: 2px solid ${sidebarHidden ? 'transparent' : primaryTintBorder}; padding: 2px 2px 2px 8px;`
      : `border-right: 2px solid ${sidebarHidden ? 'transparent' : primaryTintBorder}; padding: 2px 8px 2px 2px;`;

    const rxCellHTML = `
      <td class="rx-main-area-cell" style="width: 73%; vertical-align: top; ${rxCellPadding} position: relative; box-sizing: border-box;">
        <div class="rx-main-area">
          ${shouldRenderWatermark ? `<div class="rx-watermark"><img src="${formatImgSrc(watermarkUrl)}" alt="watermark" /></div>` : ''}
          <div class="rx-content rx-content-flex">
            <div class="${chromeClass}" style="font-size:24px;font-weight:900;color:${primaryColor};margin-bottom:4px;line-height:1;">&#x211E;</div>

            ${isFirstPage ? `
              ${(showVitals && vitalsList.length > 0) || samePaperMode ? `
                <div class="vitals-box ${hideVitalsDiag ? 'hide-ink' : ''}">
                  <div class="vitals-title">Vitals</div>
                  <div class="vitals-inline">
                    ${vitalsList.map(v => `<span><b>${v.label}:</b> ${v.value || '&nbsp;'}</span>`).join('')}
                  </div>
                </div>
              ` : ''}

              ${(showNotesAndDiagnosis && (hasNotesData || hasDiagData)) || samePaperMode ? `
                <div class="notes-diagnosis-row ${hideVitalsDiag ? 'hide-ink' : ''}">
                  ${(hasNotesData || samePaperMode) ? `
                    <div class="patient-box">
                      <div class="section-title">Clinical Notes</div>
                      ${chiefComplaint ? `<p><b>Complaint:</b> ${chiefComplaint}</p>` : ''}
                      ${history ? formatClinicalFieldHtml('History', history) : ''}
                      ${developmentHistory ? formatClinicalFieldHtml('Development History', developmentHistory) : ''}
                    </div>
                  ` : ''}
                  ${(hasDiagData || samePaperMode) ? `
                    <div class="patient-box">
                      <div class="section-title">Diagnosis</div>
                      ${formatClinicalFieldHtml('Diagnosis', diagnosisProvisional)}
                      ${diagnosisNotes ? formatClinicalFieldHtml('Notes', diagnosisNotes) : ''}
                      ${examination ? formatClinicalFieldHtml('Examination', examination) : ''}
                    </div>
                  ` : ''}
                </div>
              ` : ''}
            ` : ''}

            ${(showMedsSection || showTestsSection) ? `
              <div class="meds-tests-split ${samePaperMode ? 'reprint-shift-up' : ''}" ${isProbe ? 'data-probe-split="1"' : ''}>
                ${showMedsSection ? `<div class="meds-col"><div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-meds-title="1"' : ''}>Medications</div>${renderMedsTable(pageMeds, isProbe)}</div>` : ''}
                ${showTestsSection ? `<div class="tests-col"><div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-tests-title="1"' : ''}>Investigations</div><div class="tests-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}">${testsBodyHtml}</div></div>` : ''}
              </div>
            ` : ''}

            ${adviceBlockHTML ? `
              <div style="padding-top: 6px;">
                ${adviceBlockHTML.replace('class="patient-box advice-box"', `class="patient-box advice-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}"`)}
              </div>
            ` : ''}

            ${showFollowupOnThisPage ? `
              <div class="bottom-instructions" style="margin-top: 6px;">
                <div style="margin-bottom: 3px;"><div class="section-title ${chromeClass}">Follow-up</div><div class="patient-box followup-box ${followupClass}">${formatFollowUpHTML(followUpDays, followUpInstructions, followUpValue, followUpUnit, followUpDate)}</div></div>
              </div>
            ` : (samePaperMode && !isProbe && pageIndex === totalPages - 1 ? `
              <div class="bottom-instructions" style="margin-top: 6px;">
                <div style="margin-bottom:3px;"><div class="followup-box" style="border-color:transparent;background:transparent;height:${followupBoxHeightMm}mm;max-height:${followupBoxHeightMm}mm;"></div></div>
              </div>
            ` : '')}

            ${showDoctorCredentialsOnThisPage ? `
              <div class="${samePaperMode ? 'hide-ink' : ''}" style="margin-top: 6px;">
                ${useFullFooterDOM ? `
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
                ` : ''}
              </div>
            ` : ''}
          </div>
        </div>
      </td>`;

    const sidebarCellHTML = `
      <td class="specialties-sidebar-cell" style="width: 27%; vertical-align: top; ${sidebarBorderCss} box-sizing: border-box;">
        ${sidebarHTML}
      </td>`;

    return `<div class="page${(!useFullHeaderDOM && !useBlankPlaceholder) ? ' no-header-pad' : ''}" ${probeAttr}>
      <div class="page-top">
        <div class="clinic-header-container ${hideTopHeader ? 'hide-ink' : ''}" style="${(headerImgUrl || useBlankPlaceholder) ? `height: ${headerHeight}mm; min-height: ${headerHeight}mm; max-height: ${headerHeight}mm;` : ''}">
          ${useFullHeaderDOM ? (
      headerImgUrl
        ? `<img src="${formatImgSrc(headerImgUrl)}" class="clinic-header-img" />`
        : `<div class="page-content-padding"><div class="header"><div class="header-info"><h1>${doctorProfile?.clinic_info?.name || doctorProfile?.organization_name || "Medical Clinic"}</h1><p>${[doctorProfile?.clinic_info?.address, doctorProfile?.clinic_info?.city, doctorProfile?.clinic_info?.state, doctorProfile?.clinic_info?.pincode].filter(Boolean).join(', ')}</p><p>${[doctorProfile?.clinic_info?.phone ? `&#128222; ${doctorProfile.clinic_info.phone}` : null, doctorProfile?.clinic_info?.email ? `&#9993;&#65039; ${doctorProfile.clinic_info.email}` : null].filter(Boolean).join(' | ')}</p></div>${logoUrl ? `<img src="${formatImgSrc(logoUrl)}" style="max-height: 70px;" />` : ''}</div></div>`
    ) : (useBlankPlaceholder ? `<div style="height: ${headerHeight}mm;"></div>` : '')}
        </div>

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
      </div>

      <div class="page-body page-content-padding">
        <table class="sidebar-layout-body" style="width: 100%; border-collapse: collapse; border: none; margin: 0; padding: 0; table-layout: fixed;">
          <tbody>
            <tr>
              ${sidebarPosition === 'right' ? (rxCellHTML + sidebarCellHTML) : (sidebarCellHTML + rxCellHTML)}
            </tr>
          </tbody>
        </table>
      </div>

      <div class="page-bottom">
        ${(useFullFooterDOM && footerImgUrl) || useBlankFooterPlaceholder ? `<div class="clinic-footer-container ${samePaperMode ? 'hide-ink' : ''}" style="height: ${footerHeight}mm; min-height: ${footerHeight}mm; max-height: ${footerHeight}mm;">${(useFullFooterDOM && footerImgUrl) ? `<img src="${formatImgSrc(footerImgUrl)}" class="clinic-footer-img" />` : `<div style="height: ${footerHeight}mm;"></div>`}</div>` : ''}
      </div>
    </div>`;
  };

  const stylesForMeasure = getSidebarPrescriptionStyles(primaryColor, secondaryColor, sidebarPosition);
  const measured = measurePrescriptionLayoutPx({
    styles: stylesForMeasure,
    medRowCount: medItemEntries.length,
    testItemSpecs,
    buildProbePageHtml: () => {
      const probe1 = renderSidebarPage({
        pageIndex: 0,
        totalPages: 2,
        pageMeds: medItemEntries,
        pageTests: testItemSpecs,
        isProbe: true,
        probeAttr: 'data-probe-page="1"'
      });
      const probeN = renderSidebarPage({
        pageIndex: 1,
        totalPages: 2,
        pageMeds: [],
        pageTests: [],
        isProbe: false,
        probeAttr: 'data-probe-page="n"'
      });
      return `${probe1}${probeN}`;
    }
  });

  const fallback = estimateAvailableSplitPx({
    pageHeightMm: 297,
    headerHeightMm: (useFullHeaderDOM && headerImgUrl) || useBlankPlaceholder ? headerHeight : 25,
    footerHeightMm: (useFullFooterDOM && footerImgUrl) || useBlankFooterPlaceholder ? footerHeight : 20,
    pageTopMarginMm: 0,
    patientBarMm: 7,
    hasVitals: (showVitals && vitalsList.length > 0) || samePaperMode,
    diagnosisProvisional,
    diagnosisNotes,
    chiefComplaint,
    history,
    examination,
    doctorAdviceArray: showAdvice ? sortedAdviceArray : [],
    hasFollowUp: showFollowUpEffective,
    hasRxGlyph: true,
    pageBottomExtraMm: useFullFooterDOM ? 22 : 0
  });

  const paginatedPages = paginateMedicationsAndTests({
    medItems: medItemEntries,
    medHeights: measured ? measured.medHeights : medItemEntries.map((e) => estimateMedicationItemPx(e.med)),
    medHeaderPx: measured ? measured.medHeaderPx : fallback.medHeaderPx,
    testItems: measured ? measured.testHeights : testItemSpecs,
    testsTitlePx: measured ? measured.testsTitlePx : fallback.testsTitlePx,
    page1MaxPx: measured ? measured.page1MaxPx : fallback.page1MaxPx,
    pageNMaxPx: measured ? measured.pageNMaxPx : fallback.pageNMaxPx
  });

  const totalPages = paginatedPages.length;
  return paginatedPages
    .map((p) =>
      renderSidebarPage({
        pageIndex: p.pageIndex,
        totalPages,
        pageMeds: p.meds,
        pageTests: p.tests,
        isProbe: false
      })
    )
    .join('\n');
};

export const printPrescription = async (patient, consultationData, doctorProfile, options = {}) => {
  const primaryColor = options.primaryColor || doctorProfile?.clinic_info?.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || doctorProfile?.clinic_info?.secondary_color || '#2d3748';
  const sidebarPosition = options.sidebarPosition || options.preprintedSidebarPosition || doctorProfile?.clinic_info?.preprinted_sidebar_position || 'left';
  const content = buildPrescriptionContent(patient, consultationData, doctorProfile, { ...options, sidebarPosition }).trim();
  const styles = getSidebarPrescriptionStyles(primaryColor, secondaryColor, sidebarPosition);
  const title = `${patient?.name || 'Prescription'}_Sidebar_RX_${formatDateIST(new Date(), 'DD/MM/YYYY')}`;

  // 1. Remove previous print iframe if existing
  let oldIframe = document.getElementById('rx-silent-print-iframe');
  if (oldIframe) {
    try { oldIframe.remove(); } catch (_) {}
  }

  // 2. Create invisible iframe directly in current page (Bypasses popup blocker & about:blank preview freeze)
  const iframe = document.createElement('iframe');
  iframe.id = 'rx-silent-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
  iframe.style.zIndex = '-9999';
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
    } catch (e) {
      console.error('Iframe print error, using fallback:', e);
      const win = window.open("", "_blank", "width=900,height=800");
      if (win) {
        win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>${title}</title><style>${styles}</style></head><body>${content}</body></html>`);
        win.document.close();
        setTimeout(() => { win.focus(); win.print(); }, 400);
      }
    }
  }, 100);
};

export const generatePrescriptionBlob = async (patient, consultationData, doctorProfile, options = {}) => {
  const primaryColor = options.primaryColor || doctorProfile?.clinic_info?.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || doctorProfile?.clinic_info?.secondary_color || '#2d3748';
  const sidebarPosition = options.sidebarPosition || options.preprintedSidebarPosition || doctorProfile?.clinic_info?.preprinted_sidebar_position || 'left';
  const content = buildPrescriptionContent(patient, consultationData, doctorProfile, { ...options, isPdf: true, hideWatermark: true, sidebarPosition }).trim();
  const styles = getSidebarPrescriptionStyles(primaryColor, secondaryColor, sidebarPosition);

  // Clean scoped styles without any global html/body/asterisk selectors so the parent page never shrinks
  const cleanStyles = styles
    .replace(/html,\s*body\s*\{[^}]*\}/gi, '')
    .replace(/\bhtml\s*\{[^}]*\}/gi, '')
    .replace(/\bbody\s*\{[^}]*\}/gi, '')
    .replace(/\*\s*\{[^}]*\}/gi, '');

  const element = document.createElement('div');
  element.className = 'pdf-prescription-wrapper';
  element.innerHTML = `
    <style>
      .pdf-prescription-wrapper {
        box-sizing: border-box;
        width: 210mm;
        height: auto !important;
        max-height: none !important;
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: ${secondaryColor};
        font-family: 'Segoe UI', Arial, sans-serif;
        overflow: visible !important;
      }
      .pdf-prescription-wrapper * {
        box-sizing: border-box;
      }
      ${cleanStyles}
      .pdf-prescription-wrapper .rx-watermark {
        display: none !important;
        visibility: hidden !important;
      }
      .pdf-prescription-wrapper .page {
        width: 100% !important;
        height: 296mm !important;
        max-height: 296mm !important;
        border: none !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        overflow: hidden !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
      }
      .pdf-prescription-wrapper .page:not(:last-child) {
        page-break-after: always !important;
        break-after: page !important;
      }
      .pdf-prescription-wrapper .page:last-child {
        page-break-after: auto !important;
        break-after: auto !important;
      }
      .pdf-prescription-wrapper .page-top {
        width: 100% !important;
        flex-shrink: 0 !important;
      }
      .pdf-prescription-wrapper .page-body {
        width: 100% !important;
        flex: 1 1 auto !important;
        min-height: 0 !important;
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
      }
      .pdf-prescription-wrapper .page-bottom {
        width: 100% !important;
        flex-shrink: 0 !important;
        margin-top: auto !important;
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
      }
      .pdf-prescription-wrapper .clinic-header-container {
        width: 100% !important;
        overflow: hidden !important;
        display: flex !important;
        align-items: flex-start !important;
        justify-content: center !important;
      }
      .pdf-prescription-wrapper .clinic-header-img {
        width: 100% !important;
        height: 100% !important;
        max-height: 100% !important;
        object-fit: contain !important;
        object-position: top center !important;
        display: block !important;
      }
      .pdf-prescription-wrapper .clinic-footer-container {
        width: 100% !important;
        margin-top: auto !important;
        padding-bottom: 0 !important;
        margin-bottom: 0 !important;
        box-sizing: border-box !important;
        display: flex !important;
        align-items: flex-end !important;
        justify-content: center !important;
        overflow: hidden !important;
      }
      .pdf-prescription-wrapper .clinic-footer-img {
        width: 100% !important;
        height: 100% !important;
        max-height: 100% !important;
        object-fit: contain !important;
        object-position: bottom center !important;
        display: block !important;
      }
    </style>
    ${content}
  `;

  try {
    if (!window.html2pdf) throw new Error('html2pdf missing from window');

    // Wait for any images (headers, footers, signatures) to finish loading
    const images = Array.from(element.querySelectorAll('img'));
    if (images.length > 0) {
      await Promise.all(images.map(img => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise(resolve => {
          img.onload = resolve;
          img.onerror = resolve;
          setTimeout(resolve, 2000);
        });
      }));
    }

    const opt = {
      margin: 0,
      filename: `${patient?.name?.replace(/\s+/g, '_') || 'Sidebar'}_Prescription.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        letterRendering: true,
        backgroundColor: '#ffffff',
        scrollX: 0,
        scrollY: 0
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'] }
    };
    const blob = await window.html2pdf().set(opt).from(element).output('blob');
    return blob;
  } catch (err) {
    console.error('PDF Generation Error (Sidebar):', err);
    throw err;
  }
};

export const PrintPrescriptionSidebarLayoutModal = ({ isOpen, onClose, patient, consultation, doctorProfile, previousSnapshot = null, onPrintSuccess }) => {
  const [options, setOptions] = useState({
    showHeader: true, showFooter: true, isBlankLetterhead: false, samePaperMode: false,
    showVitals: true, showNotesAndDiagnosis: true, showMedications: true, showTests: true, showAdvice: true, showFollowUp: true
  });

  if (!isOpen) return null;

  const handleToggle = (key) => {
    setOptions(prev => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === 'isBlankLetterhead') {
        next.showHeader = !next.isBlankLetterhead;
        next.showFooter = !next.isBlankLetterhead;
      }
      return next;
    });
  };

  const handlePrint = async () => {
    // Only pass previousSnapshot when samePaperMode is active — otherwise treat as fresh print
    const effectiveSnapshot = options.samePaperMode
      ? (previousSnapshot || consultation?.lastPrintedSnapshot || consultation?.initialSnapshot || null)
      : null;
    await printPrescription(patient, consultation, doctorProfile, { ...options, previousSnapshot: effectiveSnapshot });
    onPrintSuccess?.();
    onClose();
  };

  const sidebarHeading = doctorProfile?.clinic_info?.sidebar_heading || 'उपचार';
  let sidebarPoints = [];
  const rawPoints = doctorProfile?.clinic_info?.sidebar_points;
  if (Array.isArray(rawPoints)) sidebarPoints = rawPoints;
  else if (typeof rawPoints === 'string' && rawPoints.trim()) {
    try { sidebarPoints = JSON.parse(rawPoints); } catch { sidebarPoints = []; }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-1">
          🗂️ Sidebar Specialties Layout — Print Options
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Left sidebar: <b>{sidebarHeading}</b> ({sidebarPoints.length} points) · Medicines always on Right ℞
        </p>

        <div className="space-y-3 mb-6">
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl">
            <label className="flex items-start space-x-3 cursor-pointer">
              <input type="checkbox" checked={options.samePaperMode} onChange={() => handleToggle('samePaperMode')} className="w-4 h-4 mt-0.5 text-amber-600 rounded focus:ring-amber-500" />
              <div>
                <span className="font-bold text-xs text-amber-900 dark:text-amber-200 block uppercase tracking-wide">🔄 Progressive Re-Print on SAME Physical Paper</span>
                <span className="text-[11px] text-amber-800 dark:text-amber-300 block leading-tight mt-0.5">Blanks out Header, Sidebar, Vitals &amp; Diagnosis so re-feeding the paper won&apos;t double-print!</span>
              </div>
            </label>
          </div>

          <div className="p-3 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-xl">
            <label className="flex items-center space-x-3 cursor-pointer">
              <input type="checkbox" checked={options.isBlankLetterhead} onChange={() => handleToggle('isBlankLetterhead')} className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500" />
              <div>
                <span className="font-bold text-xs text-purple-900 dark:text-purple-200 block">Print on Pre-Printed Hospital Letterhead</span>
                <span className="text-[11px] text-purple-700 dark:text-purple-300">Leaves blank space for pre-printed headers, footers &amp; sidebar on physical OPD paper.</span>
              </div>
            </label>
          </div>

          {!options.isBlankLetterhead && (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center space-x-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                <input type="checkbox" checked={options.showHeader} onChange={() => handleToggle('showHeader')} className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500" />
                <span>Print Header</span>
              </label>
              <label className="flex items-center space-x-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                <input type="checkbox" checked={options.showFooter} onChange={() => handleToggle('showFooter')} className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500" />
                <span>Print Footer / Signature</span>
              </label>
            </div>
          )}

          <div className="border-t border-gray-200 dark:border-gray-800 pt-4">
            <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">Sections To Include</h4>
            <div className="grid grid-cols-2 gap-2 text-xs text-gray-700 dark:text-gray-300">
              <label className="flex items-center space-x-2 cursor-pointer"><input type="checkbox" checked={options.showVitals} onChange={() => handleToggle('showVitals')} className="w-3.5 h-3.5 rounded text-blue-600" /><span>Patient Vitals Box</span></label>
              <label className="flex items-center space-x-2 cursor-pointer"><input type="checkbox" checked={options.showNotesAndDiagnosis} onChange={() => handleToggle('showNotesAndDiagnosis')} className="w-3.5 h-3.5 rounded text-blue-600" /><span>Clinical Notes &amp; Diagnosis</span></label>
              <label className="flex items-center space-x-2 cursor-pointer"><input type="checkbox" checked={options.showMedications} onChange={() => handleToggle('showMedications')} className="w-3.5 h-3.5 rounded text-blue-600" /><span>Medications Table (Right)</span></label>
              <label className="flex items-center space-x-2 cursor-pointer"><input type="checkbox" checked={options.showTests} onChange={() => handleToggle('showTests')} className="w-3.5 h-3.5 rounded text-blue-600" /><span>Tests / Investigations</span></label>
              <label className="flex items-center space-x-2 cursor-pointer"><input type="checkbox" checked={options.showAdvice} onChange={() => handleToggle('showAdvice')} className="w-3.5 h-3.5 rounded text-blue-600" /><span>Doctor Advice</span></label>
              <label className="flex items-center space-x-2 cursor-pointer"><input type="checkbox" checked={options.showFollowUp} onChange={() => handleToggle('showFollowUp')} className="w-3.5 h-3.5 rounded text-blue-600" /><span>Follow-Up Instructions</span></label>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end space-x-3">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 dark:text-gray-300 dark:bg-gray-800 dark:hover:bg-gray-700 rounded-lg transition-colors">Cancel</button>
          <button onClick={handlePrint} className="px-6 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors">🖨️ Print Prescription</button>
        </div>
      </div>
    </div>
  );
};

export default PrintPrescriptionSidebarLayoutModal;

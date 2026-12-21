/**
 * PrintPrescription.jsx
 * Professional Progressive & Living OPD A4 Prescription Template
 * MedBrainix AI Doctor System
 */

import React, { useState } from 'react';
import { generateQrSvgString } from '../../utils/qrSvg';
import { getPatientHCDisplay } from '../../utils/growthChartData';
import { formatDateIST, formatDateTimeIST } from '../../utils/date.util';
import {
  estimateSequentialLayoutFallback,
  measureSequentialLayoutPx,
  paginateSequentialFlow
} from '../../utils/prescriptionPagination';
import {
  normalizeFollowUpValue,
  isZeroFollowUpValue,
  formatFollowUpHTML,
  formatFollowUpDisplay,
} from '../../utils/followUp.util';
import {
  formatClinicalFieldHtml,
  formatAdviceEntryHtml,
  getBulletPrintCss,
  buildClinicalEntries,
  parsePrintLines,
} from '../../utils/bulletText.util';
import { resolveProtectedFileUrl } from '../../utils/fileUrl.util';
import { sanitizePrintData } from '../../utils/htmlSanitizer.util';
// [DOSE-UNIT] [DOSE-UNIT-2]
import {
  formatDoseQuantity,
  getDoseUnitDisplay,
  formatFoodRelationHtml,
  resolveTimingSlots,
  getFrequencyDisplay,
  getSpecialInstructionLines,
  getFieldRules,
} from '../../utils/medicationFormat.util';

export {
  normalizeFollowUpValue,
  isZeroFollowUpValue,
  formatFollowUpHTML,
  formatFollowUpDisplay,
  formatClinicalFieldHtml,
  formatAdviceEntryHtml,
  getBulletPrintCss,
  buildClinicalEntries,
};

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

// This default print template keeps multi-entry clinical fields compact on one line.
// Other prescription templates continue using their existing bulleted presentation.
const formatInlineClinicalFieldHtml = (label, value, { fallback = '' } = {}) => {
  const entries = parsePrintLines(value);
  const displayValue = entries.length > 0 ? entries.join(', ') : fallback;
  return `<p><b>${label}:</b> ${displayValue}</p>`;
};

/**
 * IMPORTANT — Call this and save the result (e.g. consultation.lastPrintedSnapshot in your DB)
 * right after every successful print/reprint. Pass that saved value back in as
 * options.previousSnapshot on the NEXT print of the same consultation. Without this, the
 * diff engine has nothing to compare against and (in samePaperMode) will safely fall back
 * to blanking everything rather than risk double-printing on the physical page.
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

const PRESCRIPTION_STYLES = `
* { box-sizing: border-box; margin: 0; padding: 0; }
@page { size: A4 portrait; margin: 0 !important; }
html, body { width: 210mm; height: auto; min-height: 297mm; font-family: 'Segoe UI', Arial, sans-serif; color: #2d3748; background: #fff; margin: 0; padding: 0; }
.page { position: relative; width: 210mm; height: 297mm; max-height: 297mm; padding: 4mm 7mm 3mm 7mm; background: #fff; margin: 0 auto; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-start; overflow: hidden; }
.page.no-header-pad { padding-top: 7mm; }
.page:not(:last-child) { page-break-after: always !important; break-after: page !important; }
.page:last-child { page-break-after: auto !important; break-after: auto !important; }
.page-top { width: 100%; flex-shrink: 0; }
.page-body { width: 100%; flex: 1 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
.rx-content { width: 100%; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.rx-flow-content { width: 100%; }
.stacked-section { width: 100%; margin-bottom: 3px; }
.stacked-block { margin-bottom: 3px; }
.stacked-section .tests-box { min-height: auto; padding: 2px 0 2px 9px; border: none; border-radius: 0; background: transparent; }
.stacked-section .test-item { display: flex; align-items: flex-start; width: 100%; }
.page-bottom { width: 100%; flex-shrink: 0; margin-top: auto; padding-top: 2px; }

/* Letterhead Header & Footer Images */
.clinic-header-container { width: calc(100% + 14mm); margin-left: -7mm; overflow: hidden; margin-bottom: 2px; display: block; }
.clinic-header-img { width: 100%; min-width: 100%; height: auto; max-height: none; object-fit: contain; object-position: top center; display: block; flex: 0 0 100%; }
.clinic-footer-container { width: calc(100% + 14mm); margin-left: -7mm; overflow: hidden; margin-top: auto; padding-bottom: 0; margin-bottom: 0; box-sizing: border-box; display: block; }
.clinic-footer-img { width: 100%; min-width: 100%; height: auto; max-height: none; object-fit: contain; object-position: bottom center; display: block; flex: 0 0 100%; }

.header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #2b6cb0; padding-bottom: 4px; margin-bottom: 4px; min-height: 76px; max-height: 95px; overflow: hidden; }
.header-info h1 { font-size: 18px; color: #2b6cb0; margin: 0 0 2px 0; font-weight: 800; }
.header-info p { font-size: 10.5px; color: #4a5568; margin: 0; line-height: 1.3; }
.doctor-info { margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
.dr-name { font-size: 12.5px; font-weight: 700; color: #2d3748; margin: 0; }
.dr-extra { font-size: 10.5px; color: #718096; margin: 1px 0 0 0; }

.patient-info-bar { display: grid; grid-template-columns: 1.2fr 1fr; gap: 10px; margin-bottom: 4px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
.patient-box { border: none; padding: 2px 0; border-radius: 0; background: transparent; word-break: break-word; overflow-wrap: anywhere; }
.patient-box p { font-size: 11.5px; line-height: 1.2; margin: 1px 0; color: #2d3748; word-break: break-word; overflow-wrap: anywhere; }
.patient-box b { font-size: 11.5px; color: #1a202c; }
.clinical-lines p { border-bottom: 1px solid #e2e8f0; padding-bottom: 2px; margin: 1px 0; }
${getBulletPrintCss({ clinicalFontSize: '11.5px', clinicalColor: '#2d3748' })}

/* Compact single-line vitals, matching the clinic-pad prescription style */
.vitals-box { border: none; border-radius: 0; padding: 2px 0; background: transparent; margin-bottom: 3px; page-break-inside: avoid; }
.vitals-title { font-size: 10.5px; font-weight: 700; color: #2b6cb0; text-transform: uppercase; letter-spacing: 0.35px; border-left: 2px solid #2b6cb0; padding-left: 4px; margin-bottom: 2px; line-height: 1.15; }
.vitals-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(60px, 1fr)); gap: 3px; padding-left: 8px; }
.vitals-inline { display: flex; flex-wrap: wrap; gap: 0; padding: 1px 0; font-size: 11.5px; line-height: 1.2; color: #1a202c; }
.vitals-inline span { white-space: nowrap; }
.vitals-inline span + span::before { content: '|'; color: #718096; margin: 0 6px; }
.vitals-inline b { font-size: 11.5px; margin-right: 2px; }
.vital-item { text-align: center; border: none; padding: 2px 4px; border-radius: 0; background: transparent; }
.vital-item small { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #4a5568; letter-spacing: 0.4px; display: block; line-height: 1.15; }
.vital-item p { font-weight: 800; font-size: 11.5px; color: #1a202c; margin-top: 0; line-height: 1.2; }

/* Stacked Clinical Notes & Diagnosis */
.notes-diagnosis-row { display: block; margin-bottom: 3px; }
.section-title { font-size: 10.5px; font-weight: 700; color: #2b6cb0; text-transform: uppercase; letter-spacing: 0.35px; border-left: 2px solid #2b6cb0; padding-left: 4px; margin-bottom: 2px; line-height: 1.15; }

/* Split Medications (70%) & Tests (30%) Layout */
.meds-tests-split { display: flex; gap: 10px; margin-bottom: 3px; align-items: stretch; height: auto; }
.reprint-shift-up { margin-top: 0mm !important; margin-left: 0mm !important; } /* Adjusted offset for same paper reprint */
.reprint-shift-up .tests-col { margin-left: 0mm !important; } /* Additional right shift for tests only */
.meds-col { flex: 7; min-width: 0; }
.tests-col { flex: 3; min-width: 0; display: flex; flex-direction: column; }

table.meds-table { width: 100%; border-collapse: collapse; margin-top: 2px; table-layout: fixed; } /* [DOSE-UNIT] */
table.meds-table tr { page-break-inside: avoid; }
th { background: transparent; color: #2b6cb0; text-align: left; padding: 3px 4px; font-size: 10.5px; border: none; border-bottom: 1px solid #cbd5e0; font-weight: 600; line-height: 1.15; }
td { padding: 3px 4px; font-size: 11.5px; border: none; border-bottom: 1px solid #e2e8f0; color: #1a202c; background: transparent; line-height: 1.15; vertical-align: top; }
table.meds-table th, table.meds-table td { padding: 3px 3px; overflow-wrap: anywhere; word-break: break-word; } /* [DOSE-UNIT] */
table.meds-table th { font-size: 10px; white-space: normal; overflow-wrap: break-word; word-break: normal; } /* [DOSE-UNIT] */
table.meds-table td { font-size: 11px; } /* [DOSE-UNIT] */
table.meds-table td.c, table.meds-table th.c { text-align: center; } /* [DOSE-UNIT] */
table.meds-table .med-sub { font-size: 9px; color: #4a5568; line-height: 1.15; margin-top: 1px; } /* [DOSE-UNIT] */
td.med-note, td.med-note span { font-size: 10.5px; color: #4a5568; }
.med-composition { font-size: 9px; font-weight: 400; line-height: 1.15; margin-top: 1px; }

/* In same-paper reprint mode: ghost all structural chrome (borders, headings, box outlines) */
.chrome-ghost th { color: transparent !important; background: transparent !important; border-color: transparent !important; }
.chrome-ghost tbody tr:not(.newly-cancelled):not(.med-cancelled) td { border-color: transparent !important; }
.chrome-ghost.meds-table tr.empty-row td { border-color: transparent !important; }
.tests-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.tests-box.box-ghost .test-item.item-ghost { color: transparent !important; }
.patient-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.advice-box.box-ghost { border-color: transparent !important; background: transparent !important; }

/* Reserved blank space rows for progressive re-prints */
tr.empty-row td { height: 21px; border: 1px solid #f1f5f9; color: transparent; background: transparent; }

/* GHOST rows/items: already printed on the physical page last time & unchanged this time.
   DOM stays (so table/row positions & alignment stay identical between prints) but NO ink is laid down,
   so re-feeding the same physical paper does not double-print unchanged text. */
tr.row-ghost td { color: transparent !important; border-color: transparent !important; background: transparent !important; text-decoration: none !important; }
tr.row-ghost td * { color: transparent !important; text-decoration: none !important; }
tr.row-ghost td b,
tr.row-ghost td span { color: transparent !important; text-decoration: none !important; }

/* Normal Cancelled / Discontinued Medications (Strikethrough in Red) */
tr.med-cancelled td,
tr.med-cancelled td b,
tr.med-cancelled td span,
tr.med-cancelled td div {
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

/* NEWLY CANCELLED items in samePaperMode */
tr.newly-cancelled td { color: transparent !important; border-color: transparent !important; background: transparent !important; position: relative; }
tr.newly-cancelled td::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 6px;
  right: 6px;
  transform: translateY(-50%);
  height: 4px;
  background-color: #e53e3e;
  border-radius: 2px;
  visibility: visible;
}
.test-item { display: inline-flex; align-items: center; position: relative; margin-bottom: 2px; font-size: 12px; line-height: 1.2; color: #1a202c; max-width: 100%; }
.test-item span { font-size: 12px; line-height: 1.2; }
.test-checkbox { width: 11px; height: 11px; min-width: 11px; min-height: 11px; border: 1.2px solid #4a5568; margin-right: 7px; margin-top: 3px; border-radius: 2px; display: inline-block; flex-shrink: 0; }

.test-instruction-row { display: inline-flex; align-items: center; position: relative; font-size: 10.5px; color: #4a5568; margin-left: 18px; margin-top: 0; line-height: 1.2; max-width: calc(100% - 18px); }
.test-instruction-row span { font-size: 10.5px; line-height: 1.2; }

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

/* Doctor Advice — borderless plain text */
.advice-inline { margin-top: 4px; }
.advice-box { height: auto; min-height: 0; border: none; background: transparent; padding: 2px 0 2px 8px; font-size: 11.5px; line-height: 1.2; word-wrap: break-word; overflow-wrap: break-word; color: #1a202c; }
.advice-box p { font-size: 11.5px; line-height: 1.2; word-wrap: break-word; overflow-wrap: break-word; }
.advice-box div { font-size: 11.5px; line-height: 1.2; word-wrap: break-word; overflow-wrap: break-word; }

/* Cancelled Blocks Styling */
.block-cancelled { text-decoration: line-through; text-decoration-color: #e53e3e; text-decoration-thickness: 3px; color: #9b2c2c !important; background-color: #fff5f5 !important; opacity: 0.85; }
.block-newly-cancelled { color: transparent !important; background-color: transparent !important; position: relative; }
.block-newly-cancelled::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 6px;
  right: 6px;
  transform: translateY(-50%);
  height: 4px;
  background-color: #e53e3e;
  border-radius: 2px;
  visibility: visible;
}

/* Follow-up Instructions — tight borderless flow text */
.followup-box { height: auto; min-height: 0; border: none; background: transparent; padding: 2px 0 2px 8px; font-size: 11.5px; line-height: 1.2; color: #1a202c; }
.followup-box p, .followup-box b { font-size: 11.5px; line-height: 1.2; }

/* Bottom Instructions Container */
.bottom-instructions { margin-top: 2px; margin-bottom: 2px; page-break-inside: avoid; }

.footer-wrapper { display: flex; justify-content: space-between; align-items: flex-end; width: 100%; page-break-inside: avoid; margin: 4px 0 2px; }
.footer-portal-info { text-align: left; max-width: 65%; padding-bottom: 1px; }
.portal-qr-group { display: flex; align-items: flex-end; gap: 14px; }
.portal-qr-wrapper { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; }
.portal-qr-code { padding: 2px; background: #ffffff; border: 1px solid #cbd5e0; border-radius: 4px; display: inline-block; line-height: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
.portal-info-row { font-size: 8px; line-height: 1.25; }
.portal-info-label { font-weight: 700; color: #2b6cb0; margin-right: 3px; font-size: 8px; text-transform: uppercase; letter-spacing: 0.2px; }
.portal-info-url { color: #2d3748; font-weight: 600; font-size: 8px; word-break: break-all; }
.footer-sig { text-align: center; width: 150px; max-width: 150px; overflow: hidden; margin: 0 6mm 5mm auto; }
.footer-sig img { height: 44px; max-height: 44px; width: 100%; object-fit: contain; display: block; margin: 0 auto 2px auto; }
.sig-spacer { height: 46px; } /* [DOSE-UNIT-2] */
.sig-name { font-size: 11px; font-weight: 600; color: #2d3748; border-top: 1px solid #2d3748; padding-top: 3px; min-width: 120px; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sig-details { font-size: 9.5px; color: #4a5568; line-height: 1.25; margin-top: 1px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.layout-table { width: 100%; min-height: 287mm; border: none !important; margin: 0 !important; border-collapse: collapse; }
.layout-table > tbody { height: 100%; }
.layout-table > thead > tr, .layout-table > tbody > tr, .layout-table > tfoot > tr { page-break-inside: auto !important; }
.layout-table > thead > tr > td, .layout-table > tbody > tr > td, .layout-table > tfoot > tr > td { border: none !important; padding: 0 !important; background: transparent !important; vertical-align: top; }

/* Hide Ink mode for incremental paper reuse (prevents double printing) */
.hide-ink { visibility: hidden !important; }
.show-ink { visibility: visible !important; }

@media print {
  @page { size: A4 portrait; margin: 0 !important; }
  html, body { width: 210mm; height: auto !important; margin: 0; padding: 0; background: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .page { width: 210mm !important; height: 297mm !important; max-height: 297mm !important; padding: 4mm 7mm 3mm 7mm !important; margin: 0 !important; border: none !important; box-shadow: none !important; overflow: hidden !important; }
  .page.no-header-pad { padding-top: 7mm !important; }
  .hide-ink { visibility: hidden !important; }
  .show-ink { visibility: visible !important; }
  tr.med-cancelled td { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
  .test-item.test-cancelled { text-decoration: line-through !important; color: #e53e3e !important; }
  .block-cancelled { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
  tr.newly-cancelled td::after { visibility: visible !important; background-color: #e53e3e !important; }
  .block-newly-cancelled::after { visibility: visible !important; background-color: #e53e3e !important; }
  .cancelled-span { text-decoration: line-through !important; text-decoration-color: #e53e3e !important; text-decoration-thickness: 2px !important; }
}
`;

const buildPrescriptionStyles = (primaryColor, secondaryColor) => PRESCRIPTION_STYLES
  .replaceAll('#2b6cb0', primaryColor)
  .replaceAll('#2d3748', secondaryColor);

export const getPrescriptionMedicineDisplay = (med = {}) => {
  const rawComposition = String(med.composition || med.generic_name || med.genericName || med.salt_name || med.salt || '').trim();
  const strength = String(med.strength || '').trim();
  const composition = rawComposition && strength && !rawComposition.toLowerCase().includes(strength.toLowerCase())
    ? `${rawComposition} ${strength}`
    : rawComposition;
  const medicineType = String(med.medicine_type || med.medicineType || '').trim().toLowerCase();
  const typePrefixes = {
    tablet: 'TAB.', tab: 'TAB.', syrup: 'SYP.', injection: 'INJ.', capsule: 'CAP.', cap: 'CAP.',
    ointment: 'CRM.', cream: 'CRM.', drops: 'DROP.', drop: 'DROP.', powder: 'POW.', inhaler: 'INH.'
  };
  const typePrefix = typePrefixes[medicineType] || '';
  const medicineName = String(med.name || '—').trim();
  const alreadyPrefixed = /^(?:tab(?:let)?|syp|syrup|inj(?:ection)?|cap(?:sule)?|crm|cream|oint(?:ment)?|drop|pow(?:der)?|inh(?:aler)?)\.?\s+/i.test(medicineName);
  return {
    name: typePrefix && !alreadyPrefixed ? `${typePrefix} ${medicineName}` : medicineName,
    composition
  };
};

export const getMedicationRouteFrequencyText = (med = {}, timingText = '') => {
  const frequency = String(med.frequency || '').trim();
  const isStat = /^stat(?:\b|\s*\()/i.test(frequency);
  const isSos = /^sos(?:\b|\s*\()/i.test(frequency);
  const interval = [med.minimum_interval, med.minimum_interval_unit].filter(Boolean).join(' ');
  return [
    med.route,
    frequency,
    isStat ? 'Give immediately (one-time dose)' : (String(timingText || '').trim() === '—' ? '' : timingText),
    med.quantity != null && med.quantity !== '' ? `Qty ${med.quantity}` : '',
    isSos ? med.sos_reason : '',
    isSos && interval ? `Min interval ${interval}` : '',
    isSos && med.maximum_dose_per_day ? `Max ${med.maximum_dose_per_day}/day` : ''
  ].map(value => String(value || '').trim()).filter(Boolean).join(' · ');
};

export const getMedicationScheduleText = (med = {}, timingText = '') => {
  const isStat = /^stat(?:\b|\s*\()/i.test(String(med.frequency || '').trim());
  return [
    getMedicationRouteFrequencyText(med, timingText),
    isStat ? '' : med.foodRelation,
    isStat ? '' : med.duration
  ].map(value => String(value || '').trim()).filter(Boolean).join(' · ');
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
    // previousSnapshot = the exact data object that was used for the LAST successful print of this
    // consultation (see buildPrintSnapshot() below). Pass it whenever samePaperMode is true so the
    // engine knows what's already sitting on the physical paper and only prints the diff.
    previousSnapshot = null
  } = options;

  const hideTopHeader = samePaperMode || blankHeader;

  // Helpers to identify a medication/test across prints even if array order changes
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

  // In samePaperMode: if we have a previous snapshot, only blank vitals/diagnosis when nothing changed.
  // If nothing to diff against, fall back to the old safe behaviour (always blank).
  const hideVitalsDiag = samePaperMode ? (previousSnapshot ? diagnosisUnchanged : true) : blankVitalsDiagnosis;

  // Static "chrome" — section titles & table column headers — is identical on every print.
  // On a genuine 2nd+ print of the SAME physical paper, that chrome is already sitting on the
  // page in ink, so it must be ghosted too, or it doubles/bolds exactly like the data rows do.
  // Only the very first print (no previousSnapshot) needs it visible.
  const chromeAlreadyPrinted = samePaperMode && !!previousSnapshot;
  const chromeClass = chromeAlreadyPrinted ? 'hide-ink' : '';

  const prevTestCategorySet = new Set((previousSnapshot?.testsRecommended || []).map(t => t.category || 'General'));

  const printedAt = formatDateTimeIST(new Date(), 'DD MMM YYYY, hh:mm A');

  const {
    diagnosisProvisional = "",
    diagnosisNotes = "",
    developmentHistory = "",
    examination: rawExamination = "",
    chiefComplaint: rawChiefComplaint = "",
    history: rawHistory = "",
    testsRecommended = [],
    medications = [],
    doctorAdvice = "",
    doctorAdviceStatus = "ACTIVE",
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

  // Sort medications by display_order to preserve sequence invariance across visits
  const sortedMedications = [...medications]
    .filter(m => samePaperMode || m.status !== 'CANCELLED')
    .sort((a, b) => {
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
      const aReactivated = isTestReactivated(a) ? 1 : 0;
      const bReactivated = isTestReactivated(b) ? 1 : 0;
      if (aReactivated !== bReactivated) return aReactivated - bReactivated;
      const orderA = typeof a.display_order === 'number' ? a.display_order : 999;
      const orderB = typeof b.display_order === 'number' ? b.display_order : 999;
      return orderA - orderB;
    });

  const hcDisplay = getPatientHCDisplay(patient, vitals);
  const bmiValue = Number.parseFloat(vitals.bmi) || (() => {
    const weightKg = Number.parseFloat(vitals.weight || patient?.weight);
    const heightCm = Number.parseFloat(vitals.height || patient?.height || patient?.height_cm);
    return Number.isFinite(weightKg) && weightKg > 0 && Number.isFinite(heightCm) && heightCm > 0
      ? Number((weightKg / ((heightCm / 100) ** 2)).toFixed(1))
      : null;
  })();
  const bmiCategory = (() => {
    const age = Number.parseFloat(patient?.age);
    if (!bmiValue || !Number.isFinite(age) || age < 18) return '';
    if (bmiValue < 16) return 'Severe thinness';
    if (bmiValue < 17) return 'Moderate thinness';
    if (bmiValue < 18.5) return 'Mild thinness';
    if (bmiValue < 25) return 'Normal';
    if (bmiValue < 30) return 'Overweight';
    if (bmiValue < 35) return 'Obese Class I';
    if (bmiValue < 40) return 'Obese Class II';
    return 'Obese Class III';
  })();
  const filledVitals = [
    { label: "BP", value: vitals.bp || patient?.bp },
    { label: "PULSE", value: vitals.pulse_rate || patient?.pulse_rate },
    { label: "TEMP", value: (vitals.temperature || patient?.temperature) ? `${vitals.temperature || patient?.temperature}°F` : null },
    { label: "WT", value: (vitals.weight || patient?.weight) ? `${vitals.weight || patient?.weight} kg` : null },
    { label: "HT", value: vitals.height ? `${vitals.height} cm` : null },
    { label: "BMI", value: bmiValue ? `${bmiValue} kg/m²${bmiCategory ? ` (${bmiCategory})` : ''}` : null },
    { label: "SPO2", value: (vitals.spo2 || patient?.spo2) ? `${vitals.spo2 || patient?.spo2}%` : null },
    { label: "RESP", value: vitals.respiratory_rate ? `${vitals.respiratory_rate}/min` : null },
    { label: "SUGAR", value: vitals.sugar ? `${vitals.sugar} mg/dL` : null },
    { label: "HC", value: hcDisplay.text }
  ].filter(v => Boolean(v.value));

  const vitalsList = filledVitals;

  const hasClinicalText = (value) => parsePrintLines(value).length > 0;

  // [DOSE-UNIT] Resolve clinic timing slots (option -> clinic_info -> default 3 slots + used)
  const timingSlots = resolveTimingSlots(
    options.timingSlots ?? doctorProfile?.clinic_info?.prescription_timing_slots,
    sortedMedications
  );

  const stripHtmlForMeasure = (val) =>
    String(val ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .trim();

  const maxLineLength = (val) => {
    const plain = stripHtmlForMeasure(val);
    if (!plain) return 0;
    return plain.split('\n').reduce((max, line) => Math.max(max, line.trim().length), 0);
  };

  // [DOSE-UNIT] Build ordered medication row entries (single row per medicine, Notes in last column)
  const medEntries = sortedMedications.map((med, idx) => {
    const isCancelled = med.status === 'CANCELLED';
    const cleanInstructions = med.instructions ? med.instructions.replace(/^DOCTOR ADVICE\s*/i, '') : '';
    const prevStatus = prevMedMap.get(getMedKey(med));
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && prevStatus !== undefined && !isReactivated && prevStatus === (med.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;

    const rowClass = [
      isCancelledOnSamePaper ? 'med-cancelled' : '',
      isUnchangedSincePrint ? 'row-ghost' : ''
    ].filter(Boolean).join(' ');

    const cancelledStyle = isCancelledOnSamePaper ? 'text-decoration: line-through !important; text-decoration-color: #e53e3e !important; -webkit-text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important;' : '';
    const cancelledRowBg = isCancelledOnSamePaper ? 'background-color: rgba(229, 62, 62, 0.05);' : '';
    const { name: printableMedicineName, composition } = getPrescriptionMedicineDisplay(med);
    const instruction = String(cleanInstructions || '').trim();
    const isStat = /^stat(?:\b|\s*\()/i.test(String(med.frequency || '').trim());
    const rules = getFieldRules(med.medicine_type); // [DOSE-UNIT-2]
    const freqDisplay = getFrequencyDisplay(med, timingSlots);
    const freqSubLines = [
      ...(freqDisplay.sub ? [freqDisplay.sub] : []),
      ...getSpecialInstructionLines(med, ''),
    ];
    const dosageText = rules.dosage
      ? (med.dose_unit ? formatDoseQuantity(med.dosage) : String(med.dosage || '').trim())
      : (!med.dose_unit && String(med.dosage || '').trim() ? String(med.dosage).trim() : '');
    const doseUnitText = rules.doseUnit ? getDoseUnitDisplay(med) : '';
    const dosageDisplay = doseUnitText || dosageText;
    const routeText = rules.route ? String(med.route || '').trim() : '';
    const foodHtml = rules.food && !isStat ? formatFoodRelationHtml(med.foodRelation) : '';
    const durationText = isStat ? '' : String(med.duration || '').trim();
    const qtyText = med.quantity !== undefined && med.quantity !== null && String(med.quantity).trim() !== ''
      ? String(med.quantity).trim()
      : '';

    return {
      idx,
      med,
      // [DOSE-UNIT-2] Track per-column presence for auto-hiding empty columns in normal print
      hasCol: {
        dosage: Boolean(dosageDisplay),
        frequency: Boolean(freqDisplay.main || freqSubLines.length > 0),
        route: Boolean(routeText),
        duration: Boolean(durationText || qtyText),
        food: Boolean(foodHtml),
        notes: Boolean(instruction),
      },
      // Approximate visual character length per column for dynamic width balancing in normal print
      colLen: {
        sno: Math.max(4, String(idx + 1).length),
        medicine: Math.max(maxLineLength(printableMedicineName) * 1.08, maxLineLength(composition) * 0.85),
        dosage: maxLineLength(dosageDisplay),
        frequency: Math.max(maxLineLength(freqDisplay.main), maxLineLength(freqSubLines.join(' · ')) * 0.82),
        route: maxLineLength(routeText),
        duration: Math.max(maxLineLength(durationText), qtyText ? (`Qty ${qtyText}`).length * 0.82 : 0),
        food: maxLineLength(foodHtml),
        notes: maxLineLength(instruction),
      },
      renderHtml: (isProbe = false, visibleCols = null) => {
        const show = (key) => !visibleCols || visibleCols[key];
        return `
        <tr class="${rowClass}" style="${cancelledRowBg}" ${isProbe ? `data-probe-med="${idx}"` : ''}>
          <td class="c" style="${cancelledStyle}">${idx + 1}</td>
          <td style="${cancelledStyle}">
            <b style="${cancelledStyle}">${printableMedicineName}</b>
            ${composition ? `<div class="med-composition" style="${cancelledStyle}">(${composition})</div>` : ''}
          </td>
          ${show('dosage') ? `<td class="c" style="${cancelledStyle}">${dosageDisplay}</td>` : ''}
          ${show('frequency') ? `<td class="c" style="${cancelledStyle}">
            ${freqDisplay.main ? `<div style="${cancelledStyle}">${freqDisplay.main}</div>` : ''}
            ${freqSubLines.length > 0 ? `<div class="med-sub" style="${cancelledStyle}">${freqSubLines.join(' · ')}</div>` : ''}
          </td>` : ''}
          ${show('route') ? `<td class="c" style="${cancelledStyle}">${routeText}</td>` : ''}
          ${show('duration') ? `<td style="${cancelledStyle}">
            ${durationText ? `<div style="${cancelledStyle}">${durationText}</div>` : ''}
            ${qtyText ? `<div class="med-sub" style="${cancelledStyle}">Qty ${qtyText}</div>` : ''}
          </td>` : ''}
          ${show('food') ? `<td style="${cancelledStyle}">${foodHtml}</td>` : ''}
          ${show('notes') ? `<td style="${cancelledStyle}">${instruction}</td>` : ''}
        </tr>
      `;
      }
    };
  });

  // [DOSE-UNIT-2] In normal print, hide columns that are empty across all medicines and dynamically
  // size columns from actual content length (scaled to 100%) so short columns free space for Notes;
  // in samePaperMode, keep all 8 columns fixed so physical paper alignment is preserved.
  const MED_COLUMNS = [
    { key: 'sno', label: 'S.No', width: 5, minW: 5, maxW: 6, center: true, always: true, headerMinChars: 4 },
    { key: 'medicine', label: 'Medicine Name / Composition', width: 25, minW: 16, maxW: 36, center: false, always: true, headerMinChars: 14 },
    { key: 'dosage', label: 'Dosage', width: 9, minW: 7, maxW: 14, center: true, headerMinChars: 6 },
    { key: 'frequency', label: 'Frequency', width: 14, minW: 9, maxW: 20, center: true, headerMinChars: 9 },
    { key: 'route', label: 'Route', width: 8, minW: 6, maxW: 12, center: true, headerMinChars: 5 },
    { key: 'duration', label: 'Duration', width: 10, minW: 8, maxW: 14, center: false, headerMinChars: 8 },
    { key: 'food', label: 'Food', width: 13, minW: 9, maxW: 15, center: false, headerMinChars: 6 },
    { key: 'notes', label: 'Notes', width: 16, minW: 10, maxW: 28, center: false, headerMinChars: 5 },
  ];
  const visibleCols = samePaperMode
    ? null
    : {
        dosage: medEntries.some(e => e.hasCol.dosage),
        frequency: medEntries.some(e => e.hasCol.frequency),
        route: medEntries.some(e => e.hasCol.route),
        duration: medEntries.some(e => e.hasCol.duration),
        food: medEntries.some(e => e.hasCol.food),
        notes: medEntries.some(e => e.hasCol.notes),
      };
  const activeColumns = MED_COLUMNS.filter(col => col.always || !visibleCols || visibleCols[col.key]);
  const computedColumns = activeColumns.map((col) => {
    if (samePaperMode || medEntries.length === 0) {
      return { ...col, computedWidth: col.width };
    }
    const maxContentChars = medEntries.reduce((max, entry) => Math.max(max, entry.colLen[col.key] || 0), 0);
    const effectiveChars = Math.max(col.headerMinChars || 4, maxContentChars);
    // Pad slightly for cell padding; clamp to sensible min/max so long text wraps instead of starving other columns
    const rawWeight = col.key === 'sno'
      ? Math.max(col.minW, Math.min(col.maxW, effectiveChars * 0.9 + 1.5))
      : Math.min(col.maxW, Math.max(col.minW, effectiveChars * 0.85 + 2.5));
    return { ...col, computedWidth: rawWeight };
  });
  const totalBaseWidth = computedColumns.reduce((sum, col) => sum + col.computedWidth, 0) || 100;

  const renderMedsTable = (entries, isProbe = false) => entries.length === 0
    ? ''
    : `
      <table class="meds-table ${chromeAlreadyPrinted ? 'chrome-ghost' : ''}">
        <colgroup>
          ${computedColumns.map(col => `<col style="width: ${((col.computedWidth / totalBaseWidth) * 100).toFixed(2)}%;">`).join('')}
        </colgroup>
        <thead class="${chromeClass}">
          <tr>
            ${computedColumns.map(col => `<th${col.center ? ' class="c"' : ''}>${col.label}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${entries.map(e => e.renderHtml(isProbe, visibleCols)).join('')}
        </tbody>
      </table>
    `;

  // Ordered categorized test items for pagination
  const testGroups = groupByCategory(sortedTests);
  const testItemSpecs = [];
  Object.entries(testGroups).forEach(([cat, tests]) => {
    tests.forEach((t) => {
      const idx = testItemSpecs.length;
      const isCancelled = t.status === 'CANCELLED';
      const prevStatus = prevTestMap.get(getTestKey(t));
      const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
      const isUnchangedSincePrint = samePaperMode && previousSnapshot && prevStatus !== undefined && !isReactivated && prevStatus === (t.status || 'ACTIVE');
      const isCancelledOnSamePaper = samePaperMode && isCancelled;

      const testItemClass = [
        isUnchangedSincePrint ? 'item-ghost' : '',
        isCancelledOnSamePaper ? 'test-cancelled' : ''
      ].filter(Boolean).join(' ');

      const instClass = [
        isUnchangedSincePrint ? 'inst-ghost' : '',
        isCancelledOnSamePaper ? 'inst-cancelled' : ''
      ].filter(Boolean).join(' ');

      const cancelledTestStyle = isCancelledOnSamePaper ? 'text-decoration: line-through !important; text-decoration-color: #e53e3e !important; -webkit-text-decoration-color: #e53e3e !important; text-decoration-thickness: 2.5px !important; color: #9b2c2c !important;' : '';

      testItemSpecs.push({
        cat,
        test: t,
        renderHtml: (isProbe = false) => `
          <div style="margin-bottom: 1px;" ${isProbe ? `data-probe-test="${idx}"` : ''}>
            <div class="test-item ${testItemClass}" style="${cancelledTestStyle}">
              <span class="test-checkbox"></span>
              <span style="font-weight:600; ${cancelledTestStyle}">${t.name}</span>
              ${(t.urgency && t.urgency.toLowerCase() !== 'routine') ? ` <span style="color:#e53e3e;font-size:11px;font-weight:700;margin-left:4px;text-transform:uppercase; ${cancelledTestStyle}">(${t.urgency})</span>` : ''}
            </div>
            ${t.instructions ? `<div class="test-instruction-row ${instClass}" style="${cancelledTestStyle}"><span style="color:#2b6cb0;font-weight:800;margin-right:2px;">&#x21B3;</span><span style="${cancelledTestStyle}">${t.instructions}</span></div>` : ''}
          </div>
        `
      });
    });
  });

  const renderTestsHTML = (specs, isProbe = false) => {
    if (specs.length === 0) return '';
    const grouped = {};
    specs.forEach((s) => {
      if (!grouped[s.cat]) grouped[s.cat] = [];
      grouped[s.cat].push(s);
    });
    return Object.entries(grouped).map(([cat, items]) => {
      const categoryAlreadyPrinted = chromeAlreadyPrinted && prevTestCategorySet.has(cat);
      return `
        <div style="margin-bottom: 2px;">
          <b class="${categoryAlreadyPrinted ? 'hide-ink' : ''}" ${isProbe ? `data-probe-cat="${cat}"` : ''} style="color:#2b6cb0; font-size: 10.5px; font-weight: 600; text-transform: uppercase;">${cat}:</b>
          <div style="margin-top: 1px;">
            ${items.map(item => item.renderHtml(isProbe)).join('')}
          </div>
        </div>
      `;
    }).join('');
  };

  // Doctor Advice block — rendered full width below medications and tests
  const doctorAdviceArray = (Array.isArray(consultation?.doctorAdvice) ? consultation.doctorAdvice : [])
    .filter(adv => samePaperMode || (typeof adv === 'object' && adv !== null ? adv.status !== 'CANCELLED' : true));

  // Create a map of previous advice status for same-paper mode diffing
  const prevAdviceMap = new Map((previousSnapshot?.doctorAdvice || []).map(adv => [adv.id, adv.status || 'ACTIVE']));
  const chromeAdviceAlreadyPrinted = samePaperMode && previousSnapshot && (previousSnapshot.doctorAdvice || []).length > 0;

  // Re-activated advice: sort to bottom in samePaperMode
  const sortedAdviceArray = samePaperMode && previousSnapshot
    ? [
        ...doctorAdviceArray.filter(adv => prevAdviceMap.get(adv.id) !== 'CANCELLED' || adv.status === 'CANCELLED'),
        ...doctorAdviceArray.filter(adv => prevAdviceMap.get(adv.id) === 'CANCELLED' && adv.status !== 'CANCELLED'),
      ]
    : doctorAdviceArray;

  const adviceEntries = sortedAdviceArray.map((adv, index) => {
    const isCancelled = adv.status === 'CANCELLED';
    const prevStatus = prevAdviceMap.get(adv.id);
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && prevStatus !== undefined && !isReactivated && prevStatus === (adv.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;

    const renderHtml = (isProbe = false) => {
      const probeAttr = isProbe ? `data-probe-advice="${index}"` : '';
      const lines = parsePrintLines(adv.text);
      const inlineText = lines.join(', ');
      if (!inlineText) return '';
      if (isUnchangedSincePrint) {
        return `<span style="color:transparent;font-size:13px;line-height:1.35;" ${probeAttr}>${inlineText}</span>`;
      }
      if (isCancelledOnSamePaper) {
        return `<span style="color:#9b2c2c;text-decoration:line-through;text-decoration-color:#e53e3e;text-decoration-thickness:3px;font-size:13px;line-height:1.35;" ${probeAttr}>${inlineText}</span>`;
      }
      return `<span style="font-size:13px;line-height:1.35;" ${probeAttr}>${inlineText}</span>`;
    };

    return { index, adv, renderHtml };
  });

  const renderAdviceSection = (pageAdviceEntries = [], isProbe = false) => {
    const visible = (showAdvice || samePaperMode) && pageAdviceEntries.length > 0;
    if (!visible) return '';
    const joined = pageAdviceEntries
      .map(entry => entry.renderHtml(isProbe))
      .filter(Boolean)
      .join('<span style="font-size:13px;line-height:1.35;">, </span>');
    if (!joined) return '';
    return `
      <div class="stacked-section" ${isProbe ? 'data-probe-section="advice"' : ''}>
        <div class="section-title ${chromeAdviceAlreadyPrinted ? 'hide-ink' : chromeClass}" ${isProbe ? 'data-probe-advice-title="1"' : ''}>Doctor Advice</div>
        <div class="patient-box advice-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}" style="padding: 2px 0 2px 9px;">
          <p style="font-size:13px;line-height:1.35;margin:0;">${joined}</p>
        </div>
      </div>
    `;
  };

  const clinicInfo = doctorProfile?.clinic_info || {};
  const primaryColor = options.primaryColor || clinicInfo.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || clinicInfo.secondary_color || '#2d3748';
  const prescriptionStyles = buildPrescriptionStyles(primaryColor, secondaryColor);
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

  // Clinic Headers / Footers
  const headerImgUrl = clinicInfo.header_image;
  const footerImgUrl = clinicInfo.footer_image;

  // In samePaperMode we MUST render the identical DOM structure as the original
  // first print (just with visibility:hidden) so the vertical spacing is pixel-
  // perfect. Using a fixed-height placeholder like "height:35mm" instead of the
  // real header DOM causes a ~2mm offset that makes reprints look double-printed.
  const useFullHeaderDOM = samePaperMode || (!isBlankLetterhead && showHeader);
  const useBlankPlaceholder = !samePaperMode && isBlankLetterhead;
  const useFullFooterDOM = samePaperMode || (!isBlankLetterhead && showFooter);
  const useBlankFooterPlaceholder = !samePaperMode && isBlankLetterhead;

  const digitalHeaderHeight = options.headerHeight ?? Math.max(40, Number(headerHeight) || 40);
  const digitalFooterHeight = options.footerHeight ?? Math.max(16, Number(footerHeight) || 16);
  const effectiveHeaderHeight = useBlankPlaceholder ? headerHeight : digitalHeaderHeight;
  const effectiveFooterHeight = useBlankFooterPlaceholder ? footerHeight : digitalFooterHeight;

  const headerContainerStyle = useFullHeaderDOM && headerImgUrl
    ? 'height: auto; min-height: 0; max-height: none;'
    : useBlankPlaceholder
      ? `height: ${effectiveHeaderHeight}mm; min-height: ${effectiveHeaderHeight}mm; max-height: ${effectiveHeaderHeight}mm;`
    : '';
  const footerContainerStyle = useFullFooterDOM && footerImgUrl
    ? 'height: auto; min-height: 0; max-height: none;'
    : `height: ${effectiveFooterHeight}mm; min-height: ${effectiveFooterHeight}mm; max-height: ${effectiveFooterHeight}mm;`;

  const hasVitalsBlock = showVitals && vitalsList.length > 0;
  const hasNotesData = hasClinicalText(chiefComplaint) || hasClinicalText(history) || hasClinicalText(developmentHistory);
  const hasNotesBlock = showNotesAndDiagnosis && hasNotesData;
  const hasDiagData = hasClinicalText(diagnosisProvisional) || hasClinicalText(diagnosisNotes) || hasClinicalText(examination);
  const hasDiagnosisBlock = showNotesAndDiagnosis && hasDiagData;

  const followupSectionHTML = (showFollowUp && !(isZeroFollowUpValue(followUpDays, followUpValue, followUpUnit) && !String(followUpInstructions || '').trim()) && (samePaperMode || followUpStatus !== 'CANCELLED')) ? (() => {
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

    return `
      <div class="stacked-section">
        <div class="section-title ${chromeClass}">Follow-up Instructions</div>
        <div class="patient-box followup-box ${followupClass}" style="padding: 2px 0 2px 9px;">
          ${formatFollowUpHTML(followUpDays, followUpInstructions, followUpValue, followUpUnit, followUpDate)}
        </div>
      </div>
    `;
  })() : '';

  const renderVitalsCard = (isProbe = false) => hasVitalsBlock ? `
    <div class="vitals-box ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-block="vitals"' : ''}>
      <div class="vitals-inline">
        ${vitalsList.map(v => `<span><b>${v.label}:</b>${v.value || '&nbsp;'}</span>`).join('')}
      </div>
    </div>
  ` : '';

  const renderNotesCard = (isProbe = false) => hasNotesBlock ? `
    <div class="stacked-block ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-block="notes"' : ''}>
      <div class="section-title">Clinical Notes / History</div>
      <div class="patient-box clinical-lines" style="padding: 2px 0 2px 9px;">
        ${hasClinicalText(chiefComplaint) ? formatInlineClinicalFieldHtml('Complaint', chiefComplaint) : ''}
        ${hasClinicalText(history) ? formatInlineClinicalFieldHtml('History', history) : ''}
        ${hasClinicalText(developmentHistory) ? formatInlineClinicalFieldHtml('Development History', developmentHistory) : ''}
      </div>
    </div>
  ` : '';

  const renderDiagnosisCard = (isProbe = false) => hasDiagnosisBlock ? `
    <div class="stacked-block ${hideVitalsDiag ? 'hide-ink' : ''}" ${isProbe ? 'data-probe-block="diagnosis"' : ''}>
      <div class="section-title">Diagnosis</div>
      <div class="patient-box clinical-lines" style="padding: 2px 0 2px 9px;">
        ${hasClinicalText(diagnosisProvisional) ? formatInlineClinicalFieldHtml('Diagnosis', diagnosisProvisional) : ''}
        ${hasClinicalText(diagnosisNotes) ? formatInlineClinicalFieldHtml('Notes', diagnosisNotes) : ''}
        ${hasClinicalText(examination) ? formatInlineClinicalFieldHtml('Examination', examination) : ''}
      </div>
    </div>
  ` : '';

  // Doctor credentials are part of the prescription flow. They follow the final
  // written item instead of being pinned at the bottom of an otherwise empty page.
  const renderDoctorCredentials = () => `
    <div class="footer-wrapper">
      <div class="footer-portal-info">
        ${(selfRegisterUrl || patientPortalUrl) ? `
          <div class="portal-qr-group">
            ${selfRegisterUrl ? `
              <div class="portal-qr-wrapper">
                <div class="portal-qr-code">${selfRegisterQrSvg}</div>
                <div class="portal-info-row"><span class="portal-info-label">Self-Registration</span></div>
              </div>
            ` : ''}
            ${patientPortalUrl ? `
              <div class="portal-qr-wrapper">
                <div class="portal-qr-code">${patientPortalQrSvg}</div>
                <div class="portal-info-row"><span class="portal-info-label">Patient History Portal</span></div>
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
      <div class="footer-sig">
        ${doctorProfile?.signature ? `<img src="${resolveProtectedFileUrl(doctorProfile.signature)}"/>` : '<div class="sig-spacer"></div>'}
        <div class="sig-name">${doctorProfile?.name ? (/^dr\.?\s/i.test(doctorProfile.name.trim()) ? doctorProfile.name.trim() : `Dr. ${doctorProfile.name.trim()}`) : "--"}</div>
        ${Array.isArray(doctorProfile?.degrees) && doctorProfile.degrees.filter(Boolean).length ? `<div class="sig-details">${doctorProfile.degrees.filter(Boolean).join(', ')}</div>` : ''}
        ${doctorProfile?.registration_number ? `<div class="sig-details">Reg. No.: ${doctorProfile.registration_number}</div>` : ''}
      </div>
    </div>
  `;

  const renderPage = ({
    pageIndex,
    totalPages,
    blocks = [],
    showEmptyMeds = false,
    pageMeds = [],
    showEmptyTests = false,
    pageTests = [],
    pageAdvice = [],
    isProbe = false,
    isFlowProbe = false,
    probeAttr = ''
  }) => {
    const blocksHtml = blocks.map((key) => {
      if (key === 'vitals') return renderVitalsCard(isProbe);
      if (key === 'notes') return renderNotesCard(isProbe);
      if (key === 'diagnosis') return renderDiagnosisCard(isProbe);
      return '';
    }).join('');

    const showFollowupOnThisPage = Boolean(followupSectionHTML) && (isProbe || (!isFlowProbe && pageIndex === totalPages - 1));
    const showDoctorCredentialsOnThisPage = !isProbe && !isFlowProbe && pageIndex === totalPages - 1;

    const medsSectionHtml = (showMedications && pageMeds.length > 0) ? `
      <div class="stacked-section ${samePaperMode ? 'reprint-shift-up' : ''}" ${isProbe ? (pageMeds.length > 0 ? 'data-probe-section="meds"' : 'data-probe-meds-empty="1"') : ''}>
        <div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-meds-title="1"' : ''}>Rx - Medications</div>
        ${renderMedsTable(pageMeds, isProbe)}
      </div>
    ` : '';

    const testsBodyHtml = pageTests.length > 0 ? renderTestsHTML(pageTests, isProbe) : '';

    const testsSectionHtml = (showTests && pageTests.length > 0) ? `
      <div class="stacked-section" ${isProbe ? (pageTests.length > 0 ? 'data-probe-section="tests"' : 'data-probe-tests-empty="1"') : ''}>
        <div class="section-title ${chromeClass}" ${isProbe ? 'data-probe-tests-title="1"' : ''}>Investigations / Tests</div>
        <div class="tests-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}">
          ${testsBodyHtml}
        </div>
      </div>
    ` : '';

    const adviceSectionHtml = renderAdviceSection(pageAdvice, isProbe);

    return `
      <div class="page${(!useFullHeaderDOM && !useBlankPlaceholder) ? ' no-header-pad' : ''}" ${probeAttr}>
        <div class="page-top">
          ${(useFullHeaderDOM || useBlankPlaceholder) ? `
            <div class="clinic-header-container ${hideTopHeader ? 'hide-ink' : ''}" style="${headerContainerStyle}">
              ${useFullHeaderDOM ? (
                headerImgUrl ? `<img src="${resolveProtectedFileUrl(headerImgUrl)}" class="clinic-header-img" style="width: 100%; height: auto; max-height: none; object-fit: contain;" />` : `
                  <div class="header">
                    <div class="header-info">
                      <h1>${doctorProfile?.clinic_info?.name || doctorProfile?.organization_name || "Medical Clinic"}</h1>
                      <p>${[doctorProfile?.clinic_info?.address, doctorProfile?.clinic_info?.city, doctorProfile?.clinic_info?.state, doctorProfile?.clinic_info?.pincode].filter(Boolean).join(', ')}</p>
                      <p>${[doctorProfile?.clinic_info?.phone ? `📞 ${doctorProfile.clinic_info.phone}` : null, doctorProfile?.clinic_info?.email ? `✉️ ${doctorProfile.clinic_info.email}` : null].filter(Boolean).join(' | ')}</p>
                    </div>
                    ${doctorProfile?.clinic_info?.logo ? `<img src="${resolveProtectedFileUrl(doctorProfile.clinic_info.logo)}" style="max-height: 70px;"/>` : ''}
                  </div>
                `
              ) : `<div style="height: ${headerHeight}mm;"></div>`}
            </div>
          ` : ''}

          <div class="patient-info-bar ${hideTopHeader ? 'hide-ink' : ''}">
            ${(patient?.id || patient?.name || patient?.age || patient?.gender || patient?.phone) ? `<div class="patient-box"><p>${patient?.id ? `<b>${patient.id}:</b> ` : ''}${patient?.name || ''}${patient?.name && (patient?.age || patient?.gender) ? ' (' : ''}${patient?.age ? `${patient.age} Yrs` : ''}${patient?.age && patient?.gender ? ' / ' : ''}${patient?.gender || ''}${patient?.name && (patient?.age || patient?.gender) ? ')' : ''}${patient?.phone ? ` - ${patient.phone}` : ''}</p></div>` : ''}
            <div class="patient-box" style="text-align: right;">
              <p><b>DATE & TIME:</b> ${printedAt}</p>
              ${consultation?.id ? `<p><b>Prescription ID:</b> RX-${consultation.id}</p>` : ''}
            </div>
          </div>
        </div>

        <div class="page-body">
          <div class="rx-content">
            <div class="rx-flow-content" ${(isProbe || isFlowProbe) ? 'data-probe-flow="1"' : ''}>
              ${blocksHtml}
              ${medsSectionHtml}
              ${testsSectionHtml}
              ${adviceSectionHtml}
              ${showFollowupOnThisPage ? `
                <div class="bottom-instructions" ${isProbe ? 'data-probe-followup="1"' : ''}>
                  ${followupSectionHTML}
                </div>
              ` : ''}
              ${showDoctorCredentialsOnThisPage ? renderDoctorCredentials() : ''}
            </div>
          </div>
        </div>

        <div class="page-bottom">
          ${(useFullFooterDOM && footerImgUrl) || useBlankFooterPlaceholder ? `
            <div class="clinic-footer-container ${samePaperMode ? 'hide-ink' : ''}" style="${footerContainerStyle}">
              ${(useFullFooterDOM && footerImgUrl) ? `<img src="${resolveProtectedFileUrl(footerImgUrl)}" class="clinic-footer-img" style="width: 100%; height: auto; max-height: none; object-fit: contain;" />` : `<div style="height: ${effectiveFooterHeight}mm;"></div>`}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  };

  const measured = measureSequentialLayoutPx({
    styles: prescriptionStyles,
    blockKeys: ['vitals', 'notes', 'diagnosis'],
    medRowCount: medEntries.length,
    testItemSpecs,
    adviceCount: (showAdvice || samePaperMode) ? adviceEntries.length : 0,
    buildProbePageHtml: () => {
      const probe1 = renderPage({
        pageIndex: 0,
        totalPages: 2,
        blocks: ['vitals', 'notes', 'diagnosis'],
        showEmptyMeds: false,
        pageMeds: medEntries,
        showEmptyTests: false,
        pageTests: testItemSpecs,
        pageAdvice: (showAdvice || samePaperMode) ? adviceEntries : [],
        isProbe: true,
        isFlowProbe: true,
        probeAttr: 'data-probe-page="1"'
      });
      const probeN = renderPage({
        pageIndex: 1,
        totalPages: 3,
        blocks: [],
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

  const fallback = estimateSequentialLayoutFallback({
    pageHeightMm: 297,
    headerHeightMm: (useFullHeaderDOM && headerImgUrl) || useBlankPlaceholder ? effectiveHeaderHeight : (useFullHeaderDOM ? 25 : 0),
    footerHeightMm: (useFullFooterDOM && footerImgUrl) || useBlankFooterPlaceholder ? effectiveFooterHeight : 0,
    pageTopMarginMm: 7,
    patientBarMm: 14,
    hasVitals: hasVitalsBlock,
    diagnosisProvisional,
    diagnosisNotes,
    chiefComplaint,
    history,
    examination,
    meds: sortedMedications,
    tests: testItemSpecs,
    adviceEntries: (showAdvice || samePaperMode) ? adviceEntries : [],
    hasFollowUp: false,
    hasRxGlyph: false
  });

  const layout = measured || {
    ...fallback,
    followupHeightPx: followupSectionHTML ? 52 : 0
  };
  // The credentials now flow after the final clinical item. Reserve their rendered
  // height while paginating so they never collide with the footer image.
  const doctorCredentialsReservePx = 108;
  const paginatedPages = paginateSequentialFlow({
    page1MaxPx: layout.page1MaxPx,
    pageNMaxPx: layout.pageNMaxPx,
    followupInFlow: true,
    followupHeightPx: (layout.followupHeightPx || 0) + doctorCredentialsReservePx,
    preBlocks: [
      { key: 'vitals', visible: hasVitalsBlock, heightPx: layout.blocks?.vitals || 0 },
      { key: 'notes', visible: hasNotesBlock, heightPx: layout.blocks?.notes || 0 },
      { key: 'diagnosis', visible: hasDiagnosisBlock, heightPx: layout.blocks?.diagnosis || 0 },
    ],
    meds: {
      items: showMedications ? medEntries : [],
      heights: layout.medHeights || [],
      headerPx: layout.medSectionHeaderPx || 44,
      showWhenEmpty: false,
      emptyBoxPx: layout.medEmptyBoxPx || 32
    },
    tests: {
      items: showTests ? (layout.testHeights || testItemSpecs.map(s => ({ ...s, heightPx: 18, catHeaderPx: 20 }))) : [],
      headerPx: layout.testsSectionHeaderPx || 24,
      showWhenEmpty: false,
      emptyBoxPx: layout.testsEmptyBoxPx || 28
    },
    advice: {
      items: (showAdvice || samePaperMode) ? adviceEntries : [],
      heights: layout.adviceHeights || [],
      headerPx: layout.adviceSectionHeaderPx || 28
    }
  });

  return paginatedPages.map((pg) =>
    renderPage({
      pageIndex: pg.pageIndex,
      totalPages: paginatedPages.length,
      blocks: pg.blocks,
      showEmptyMeds: pg.showEmptyMeds,
      pageMeds: pg.meds,
      showEmptyTests: pg.showEmptyTests,
      pageTests: pg.tests,
      pageAdvice: pg.advice,
      isProbe: false
    })
  ).join('');
};

/**
 * Launch Print Dialog with custom options
 */
export const printPrescription = (patient, consultationData, doctorProfile, options = {}) => {
  const content = buildPrescriptionContent(patient, consultationData, doctorProfile, options);
  const clinicInfo = doctorProfile?.clinic_info || {};
  const primaryColor = options.primaryColor || clinicInfo.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || clinicInfo.secondary_color || '#2d3748';
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>${buildPrescriptionStyles(primaryColor, secondaryColor)}</style></head><body>${content}</body></html>`;
  const win = window.open("", "_blank", "width=900,height=800");
  if (!win) { alert("Pop-ups blocked!"); return; }
  win.document.write(html);
  win.document.title = `${patient?.name || 'Prescription'}_Living_RX_${formatDateIST(new Date(), 'DD/MM/YYYY')}`;
  win.document.close();
  win.onafterprint = () => { win.close(); };
  setTimeout(() => { win.print(); }, 500);
};

export const generatePrescriptionBlob = async (patient, consultationData, doctorProfile, options = {}) => {
  const content = buildPrescriptionContent(patient, consultationData, doctorProfile, options);
  const clinicInfo = doctorProfile?.clinic_info || {};
  const primaryColor = options.primaryColor || clinicInfo.primary_color || '#2b6cb0';
  const secondaryColor = options.secondaryColor || clinicInfo.secondary_color || '#2d3748';

  // Clean scoped styles without any global html/body/asterisk selectors so the parent page never shrinks
  const cleanStyles = buildPrescriptionStyles(primaryColor, secondaryColor)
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
        min-height: 297mm;
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #2d3748;
        font-family: 'Segoe UI', Arial, sans-serif;
      }
      .pdf-prescription-wrapper * {
        box-sizing: border-box;
      }
      ${cleanStyles}
      .pdf-prescription-wrapper .page {
        width: 210mm;
        border: none;
        margin: 0;
        padding: 4mm 7mm 3mm 7mm;
        height: 296.2mm;
        max-height: 296.2mm;
        background: #ffffff;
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
      filename: `${patient?.name?.replace(/\s+/g, '_') || 'Living'}_Prescription.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        letterRendering: true,
        backgroundColor: '#ffffff',
        width: 794
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'] }
    };

    const blob = await window.html2pdf().set(opt).from(element).output('blob');
    return blob;
  } catch (err) {
    console.error('PDF Generation Error:', err);
    throw err;
  }
};

/**
 * PrintPrescriptionModal Component
 * Doctor Controls Modal for customizing letterhead, headers, footers & active sections
 */
export const PrintPrescriptionModal = ({ isOpen, onClose, patient, consultation, doctorProfile, previousSnapshot = null, onPrintSuccess }) => {
  const [options, setOptions] = useState({
    showHeader: true,
    showFooter: true,
    isBlankLetterhead: false,
    samePaperMode: false,
    showVitals: true,
    showNotesAndDiagnosis: true,
    showMedications: true,
    showTests: true,
    showAdvice: true,
    showFollowUp: true
  });

  if (!isOpen) return null;

  const handleToggle = (key) => {
    setOptions(prev => {
      const next = { ...prev, [key]: !prev[key] };
      // If blank letterhead enabled, turn off header & footer; restore when unchecked
      if (key === 'isBlankLetterhead') {
        next.showHeader = !next.isBlankLetterhead;
        next.showFooter = !next.isBlankLetterhead;
      }
      return next;
    });
  };

  const handlePrint = async () => {
    await printPrescription(patient, consultation, doctorProfile, { ...options, previousSnapshot });
    onPrintSuccess?.();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2 mb-1">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            Print Prescription Options
          </h2>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800 whitespace-nowrap">
            Default (Header &amp; Footer)
          </span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Configure living prescription letterhead & section visibility before printing.
        </p>

        <div className="space-y-3 mb-6">
          {/* Same Physical Paper Mode (Prevents Double Printing) */}
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl">
            <label className="flex items-start space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={options.samePaperMode}
                onChange={() => handleToggle('samePaperMode')}
                className="w-4 h-4 mt-0.5 text-amber-600 rounded focus:ring-amber-500"
              />
              <div>
                <span className="font-bold text-xs text-amber-900 dark:text-amber-200 block uppercase tracking-wide">
                  🔄 Progressive Re-Print on SAME Physical Paper
                </span>
                <span className="text-[11px] text-amber-800 dark:text-amber-300 block leading-tight mt-0.5">
                  Blanks out top Header, Vitals & Diagnosis ink so feeding the existing paper into printer won't double-print on top of old text!
                </span>
              </div>
            </label>
          </div>

          <div className="p-3 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-xl">
            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={options.isBlankLetterhead}
                onChange={() => handleToggle('isBlankLetterhead')}
                className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
              />
              <div>
                <span className="font-bold text-xs text-purple-900 dark:text-purple-200 block">
                  Print on Pre-Printed Hospital Letterhead
                </span>
                <span className="text-[11px] text-purple-700 dark:text-purple-300">
                  Leaves blank space for pre-printed headers & footers on physical OPD paper.
                </span>
              </div>
            </label>
          </div>

          {!options.isBlankLetterhead && (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center space-x-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.showHeader}
                  onChange={() => handleToggle('showHeader')}
                  className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <span>Print Header</span>
              </label>
              <label className="flex items-center space-x-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.showFooter}
                  onChange={() => handleToggle('showFooter')}
                  className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <span>Print Footer</span>
              </label>
            </div>
          )}

          <div className="border-t border-gray-200 dark:border-gray-800 pt-4">
            <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
              Sections To Include
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs text-gray-700 dark:text-gray-300">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={options.showVitals} onChange={() => handleToggle('showVitals')} className="w-3.5 h-3.5 rounded text-blue-600" />
                <span>Patient Vitals Box</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={options.showNotesAndDiagnosis} onChange={() => handleToggle('showNotesAndDiagnosis')} className="w-3.5 h-3.5 rounded text-blue-600" />
                <span>Clinical Notes & Diagnosis</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={options.showMedications} onChange={() => handleToggle('showMedications')} className="w-3.5 h-3.5 rounded text-blue-600" />
                <span>Medications Table</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={options.showTests} onChange={() => handleToggle('showTests')} className="w-3.5 h-3.5 rounded text-blue-600" />
                <span>Tests / Investigations</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={options.showAdvice} onChange={() => handleToggle('showAdvice')} className="w-3.5 h-3.5 rounded text-blue-600" />
                <span>Doctor Advice</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={options.showFollowUp} onChange={() => handleToggle('showFollowUp')} className="w-3.5 h-3.5 rounded text-blue-600" />
                <span>Follow-Up Instructions</span>
              </label>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 dark:text-gray-300 dark:bg-gray-800 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handlePrint}
            className="px-6 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors"
          >
            🖨️ Print Prescription
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrintPrescriptionModal;

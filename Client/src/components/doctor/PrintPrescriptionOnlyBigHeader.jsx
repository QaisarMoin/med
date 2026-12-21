/**
 * PrintPrescription.jsx
 * Professional Progressive & Living OPD A4 Prescription Template
 * MedBrainix AI Doctor System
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
  getPrescriptionMedicineDisplay,
  getMedicationRouteFrequencyText
} from './PrintPrescription';
import { resolveProtectedFileUrl } from '../../utils/fileUrl.util';
import { sanitizePrintData } from '../../utils/htmlSanitizer.util';
import {
  formatDoseQuantity,
  getDoseUnitDisplay,
  formatFoodRelationHtml,
  getFieldRules,
  getFrequencyDisplay,
  getSpecialInstructionLines,
  resolveTimingSlots,
} from '../../utils/medicationFormat.util';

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
html, body { width: 210mm; font-family: 'Segoe UI', Arial, sans-serif; color: #2d3748; background: #fff; }
.page { position: relative; width: 210mm; height: auto; min-height: 297mm; padding: 9mm 8mm 8mm 7mm; background: #fff; margin: auto; }

/* Letterhead Header & Footer Images */
.clinic-header-container { width: 100%; overflow: hidden; margin-bottom: 8px; display: flex; align-items: flex-start; justify-content: center; }
.clinic-header-img { width: 100%; height: 100%; max-height: 100%; object-fit: contain; object-position: top center; display: block; }
.clinic-footer-container { width: 100%; overflow: hidden; margin-top: auto; padding-bottom: 0; margin-bottom: 0; box-sizing: border-box; display: flex; align-items: flex-end; justify-content: center; }
.clinic-footer-img { width: 100%; height: 100%; max-height: 100%; object-fit: contain; object-position: bottom center; display: block; }

.header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #2b6cb0; padding-bottom: 6px; margin-bottom: 10px; height: 200px; min-height: 200px; max-height: 200px; overflow: hidden; }
.header-info h1 { font-size: 18px; color: #2b6cb0; margin: 0 0 3px 0; font-weight: 800; }
.header-info p { font-size: 10.5px; color: #4a5568; margin: 0; line-height: 1.35; }
.doctor-info { margin-bottom: 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
.dr-name { font-size: 14px; font-weight: 800; color: #2d3748; margin: 0; }
.dr-extra { font-size: 10.5px; color: #718096; margin: 1px 0 0 0; }

.patient-info-bar { display: grid; grid-template-columns: 1.2fr 1fr; gap: 8px; margin-bottom: 4px; }
.patient-box { border: none; padding: 2px 0; background: transparent; }
.patient-box p { font-size: 10.5px; margin: 1px 0; color: #4a5568; }
.patient-box b { color: #1a202c; }
${getBulletPrintCss({ clinicalFontSize: '10.5px', clinicalColor: '#4a5568' })}

/* Vitals Section */
.vitals-box { border: none; padding: 2px 0; background: transparent; margin-bottom: 4px; page-break-inside: avoid; }
.vitals-title { font-size: 9.5px; font-weight: 800; color: #2b6cb0; text-transform: uppercase; letter-spacing: 0.8px; border-left: 2px solid #2b6cb0; padding-left: 4px; margin-bottom: 3px; }
.vitals-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(65px, 1fr)); gap: 4px; }
.vitals-inline { display: flex; flex-wrap: wrap; gap: 0; padding: 1px 0 1px 6px; font-size: 11px; line-height: 1.25; color: #2d3748; }
.vitals-inline span { white-space: nowrap; }
.vitals-inline span + span::before { content: '|'; color: #718096; margin: 0 6px; }
.vitals-inline b { font-size: 11px; margin-right: 2px; color: #1a202c; }
.vital-item { text-align: left; border: none; padding: 1px 0; background: transparent; }
.vital-item small { font-size: 8.5px; text-transform: uppercase; color: #718096; letter-spacing: 0.5px; display: block; }
.vital-item p { font-weight: 800; font-size: 11px; color: #2d3748; margin-top: 1px; }

/* 2-Column Clinical Notes & Diagnosis */
.notes-diagnosis-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 4px; }
.section-title { font-size: 11px; font-weight: 800; color: #2b6cb0; text-transform: uppercase; letter-spacing: 0.8px; border-left: 2px solid #2b6cb0; padding-left: 4px; margin-bottom: 3px; }

/* Medications and Tests Split Layout */
.meds-tests-split { display: flex; gap: 14px; margin-bottom: 4px; height: auto; }
.reprint-shift-up { margin-top: 0mm !important; margin-left: 0mm !important; } /* Adjusted offset for same paper reprint */
.reprint-shift-up .tests-col { margin-left: 0mm !important; } /* Additional right shift for tests only */
.meds-col { flex: 7; min-width: 0; }
.tests-col { flex: 3; min-width: 0; display: flex; flex-direction: column; }

table.meds-table { width: 100%; border-collapse: collapse; margin-top: 2px; }
table.meds-table tr { page-break-inside: avoid; }
th { background: transparent; color: #2b6cb0; text-align: left; padding: 3px 4px; font-size: 10px; border: none; border-bottom: 1px solid #bee3f8; font-weight: 700; }
td { padding: 3px 4px; font-size: 10px; border: none; border-bottom: 1px solid #e2e8f0; color: #2d3748; }

/* In same-paper reprint mode: ghost all structural chrome (borders, headings, box outlines) */
.chrome-ghost th { color: transparent !important; background: transparent !important; border-color: transparent !important; }
.chrome-ghost tbody tr:not(.newly-cancelled):not(.med-cancelled) td { border-color: transparent !important; }
.chrome-ghost.meds-table tr.empty-row td { border-color: transparent !important; }
.tests-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.tests-box.box-ghost .test-item.item-ghost { color: transparent !important; }
.patient-box.box-ghost { border-color: transparent !important; background: transparent !important; }
.advice-box.box-ghost { border-color: transparent !important; background: transparent !important; }

/* Reserved blank space rows for progressive re-prints */
tr.empty-row td { height: 24px; border: 1px solid #f1f5f9; color: transparent; background: transparent; }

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
.test-item { display: inline-flex; align-items: center; position: relative; margin-bottom: 4px; font-size: 10px; color: #2d3748; max-width: 100%; }
.test-item span { font-size: 10px; }
.test-checkbox { width: 10px; height: 10px; border: 1px solid #4a5568; margin-right: 6px; border-radius: 2px; display: inline-block; flex-shrink: 0; }

.test-instruction-row { display: inline-flex; align-items: center; position: relative; font-size: 9px; color: #2d3748; opacity: 0.9; margin-left: 16px; margin-top: 1px; line-height: 1.25; max-width: calc(100% - 16px); }
.test-instruction-row span { font-size: 9px; }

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

/* Doctor Advice — lives directly under the Tests box inside the same (right) column,
   so it visually starts exactly where the Investigations/Tests box ends. */
.advice-inline { margin-top: 4px; }
.advice-box { height: auto; padding: 2px 0; font-size: 10px; line-height: 1.35; word-wrap: break-word; overflow-wrap: break-word; border: none; background: transparent; }
.advice-box p { font-size: 10px; word-wrap: break-word; overflow-wrap: break-word; }
.advice-box div { font-size: 10px; line-height: 1.45; word-wrap: break-word; overflow-wrap: break-word; }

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

/* Follow-up Instructions */
.followup-box { height: auto; padding: 2px 0; font-size: 10.5px; line-height: 1.35; border: none; background: transparent; }
.followup-box p { font-size: 10.5px; }

/* Bottom Instructions Container (Last page only) */
.bottom-instructions { margin-top: 6px; margin-bottom: 4px; page-break-inside: avoid; }

.footer-wrapper { display: flex; justify-content: space-between; align-items: flex-end; width: 100%; page-break-inside: avoid; margin-bottom: 8px; }
.footer-portal-info { text-align: left; max-width: 65%; padding-bottom: 2px; }
.portal-qr-group { display: flex; align-items: flex-end; gap: 14px; }
.portal-qr-wrapper { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 3px; }
.portal-qr-code { padding: 2px; background: #ffffff; border: 1px solid #cbd5e0; border-radius: 4px; display: inline-block; line-height: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
.portal-info-row { font-size: 8px; line-height: 1.3; }
.portal-info-label { font-weight: 700; color: #2b6cb0; margin-right: 3px; font-size: 8px; text-transform: uppercase; letter-spacing: 0.2px; }
.portal-info-url { color: #2d3748; font-weight: 600; font-size: 8px; word-break: break-all; }
.footer-sig { text-align: center; width: 150px; max-width: 150px; overflow: hidden; margin: 0 6mm 5mm auto; }
.footer-sig img { height: 60px; max-height: 50px; width: 100%; object-fit: contain; display: block; margin: 0 auto 2px auto; }
.sig-name { font-size: 11px; font-weight: 700; color: #2d3748; border-top: 1px solid #2d3748; padding-top: 3px; min-width: 120px; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sig-details { font-size: 9px; color: #4a5568; line-height: 1.25; margin-top: 1px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.layout-table { width: 100%; min-height: 287mm; border: none !important; margin: 0 !important; border-collapse: collapse; }
.layout-table > tbody { height: 100%; }
.layout-table > thead > tr, .layout-table > tbody > tr, .layout-table > tfoot > tr { page-break-inside: auto !important; }
.layout-table > thead > tr > td, .layout-table > tbody > tr > td, .layout-table > tfoot > tr > td { border: none !important; padding: 0 !important; background: transparent !important; vertical-align: top; }

/* Hide Ink mode for incremental paper reuse (prevents double printing) */
.hide-ink { visibility: hidden !important; }
.show-ink { visibility: visible !important; }

@media print {
  @page { margin: 5mm; }
  html, body { width: 100%; height: auto !important; margin: 0; padding: 0; background: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .page { width: 100%; height: auto !important; min-height: auto !important; padding: 1mm 0 0 0; margin: 0; border: none; box-shadow: none; }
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

export const buildPrescriptionContent = (rawPatient, rawConsultation, rawDoctorProfile, options = {}) => {
  const { patient, consultationData: consultation, doctorProfile } = sanitizePrintData(rawPatient, rawConsultation, rawDoctorProfile);
  const {
    showHeader = true,
    showSignature = true,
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

  // Always show at least some standard vitals (blank) so doctor can write them in if they were not entered digitally
  const vitalsList = filledVitals.length > 0 ? filledVitals : [
    { label: "BP", value: "" },
    { label: "TEMP", value: "" },
    { label: "WT", value: "" },
    { label: "SPO2", value: "" }
  ];

  // Medications Table HTML
  const medsHTML = sortedMedications.length === 0 ? '' : `
    <table class="meds-table">
      <thead class="${chromeClass}">
        <tr>
          <th style="width: 33%;">Medicine Name</th>
          <th style="width: 11%;">Dosage</th>
          <th style="width: 17%;">Frequency</th>
          <th style="width: 10%;">Route</th>
          <th style="width: 12%;">Duration</th>
          <th style="width: 17%;">Food</th>
        </tr>
      </thead>
      <tbody>
        ${sortedMedications.map((med) => {
    const isCancelled = med.status === 'CANCELLED';
    // Clean duplicate "DOCTOR ADVICE" if present in medicine instructions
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

    const { name: printableName, composition } = getPrescriptionMedicineDisplay(med);
    const r = getFieldRules(med.medicine_type);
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
    const freqHtml = `${freqDisplay.main ? `<div style="${cancelledStyle}">${freqDisplay.main}</div>` : ''}${freqSubLines.length ? `<div style="font-size:8.5px;line-height:1.2;opacity:0.85;margin-top:1px;${cancelledStyle}">${freqSubLines.join(' · ')}</div>` : ''}`;
    const qtyText = med.quantity !== undefined && med.quantity !== null && String(med.quantity).trim() !== '' ? `Qty ${String(med.quantity).trim()}` : '';
    const durationVal = isStat ? '' : (med.duration || '');
    const durationHtml = `${durationVal ? `<div style="${cancelledStyle}">${durationVal}</div>` : ''}${qtyText ? `<div style="font-size:8.5px;line-height:1.2;opacity:0.85;${cancelledStyle}">${qtyText}</div>` : ''}`;
    const d = r.dosage ? (med.dose_unit ? formatDoseQuantity(med.dosage) : String(med.dosage || '').trim()) : (!med.dose_unit && String(med.dosage || '').trim() ? String(med.dosage).trim() : '');
    const u = r.doseUnit ? getDoseUnitDisplay(med) : '';
    const dosageDisplay = u || d;
    return `
            <tr class="${rowClass}" style="${cancelledRowBg}">
              <td style="${cancelledStyle}">
                <b style="${cancelledStyle}">${printableName}</b>
                ${composition ? `<div style="font-size:9px;line-height:1.15;margin-top:1px;${cancelledStyle}">(${composition})</div>` : ''}
              </td>
              <td style="${cancelledStyle}">${dosageDisplay}</td>
              <td style="${cancelledStyle}">${freqHtml}</td>
              <td style="${cancelledStyle}">${r.route ? (med.route || '') : ''}</td>
              <td style="${cancelledStyle}">${durationHtml}</td>
              <td style="${cancelledStyle}">${isStat || !r.food ? '' : formatFoodRelationHtml(med.foodRelation)}</td>
            </tr>
            ${cleanInstructions ? `
              <tr class="${rowClass}" style="${cancelledRowBg}">
                <td colspan="6" class="med-note" style="${cancelledStyle}">↳ <span style="${cancelledStyle}">${cleanInstructions}</span></td>
              </tr>
            ` : ""}
          `;
  }).join("")}
      </tbody>
    </table>
  `;

  // Tests Preferred HTML (UNCHANGED)
  const testGroups = groupByCategory(sortedTests);
  const testsHTML = sortedTests.length === 0 ? "—" : Object.entries(testGroups).map(([cat, tests]) => {
    const categoryAlreadyPrinted = chromeAlreadyPrinted && prevTestCategorySet.has(cat);
    return `
    <div style="margin-bottom: 6px;">
      <b class="${categoryAlreadyPrinted ? 'hide-ink' : ''}" style="color:#2b6cb0; font-size: 9.5px; text-transform: uppercase;">${cat}:</b>
      <div style="margin-top: 2px;">
        ${tests.map((t) => {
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

          return `
            <div style="margin-bottom: 2px;">
              <div class="test-item ${testItemClass}" style="${cancelledTestStyle}">
                <span class="test-checkbox"></span>
                <span style="font-weight:600; ${cancelledTestStyle}">${t.name}</span>
                ${(t.urgency && t.urgency.toLowerCase() !== 'routine') ? ` <span style="color:#e53e3e;font-size:8.5px;font-weight:700;margin-left:3px;text-transform:uppercase; ${cancelledTestStyle}">(${t.urgency})</span>` : ''}
              </div>
              ${t.instructions ? `<div class="test-instruction-row ${instClass}" style="${cancelledTestStyle}"><span style="color:#2b6cb0;font-weight:800;margin-right:2px;">&#x21B3;</span><span style="${cancelledTestStyle}">${t.instructions}</span></div>` : ''}
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
  }).join("");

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

  const adviceItemsHTML = sortedAdviceArray.map((adv, index) => {
    const isCancelled = adv.status === 'CANCELLED';
    const prevStatus = prevAdviceMap.get(adv.id);
    const isReactivated = samePaperMode && previousSnapshot && prevStatus === 'CANCELLED' && !isCancelled;
    const isUnchangedSincePrint = samePaperMode && previousSnapshot && prevStatus !== undefined && !isReactivated && prevStatus === (adv.status || 'ACTIVE');
    const isCancelledOnSamePaper = samePaperMode && isCancelled;

    if (isUnchangedSincePrint) {
      return formatAdviceEntryHtml(adv.text, {
        style: 'color:transparent;font-size:10.5px;line-height:1.45;margin-bottom:2px;',
        emptyFallback: '&nbsp;'
      });
    }
    if (isCancelledOnSamePaper) {
      return formatAdviceEntryHtml(adv.text, {
        style: 'color:#9b2c2c;text-decoration:line-through;text-decoration-color:#e53e3e;text-decoration-thickness:3px;font-size:10.5px;line-height:1.45;margin-bottom:2px;'
      });
    }
    // Re-activated: print normally (physical paper already has strikethrough)
    return formatAdviceEntryHtml(adv.text, {
      style: 'font-size:10.5px;line-height:1.45;margin-bottom:2px;'
    });
  }).join('');


  const adviceBlockHTML = ((showAdvice && doctorAdviceArray.length > 0) || (samePaperMode && doctorAdviceArray.length > 0)) ? `
    <div class="advice-inline">
      <div class="section-title ${chromeAdviceAlreadyPrinted ? 'hide-ink' : chromeClass}">Advice</div>
      <div class="patient-box advice-box" style="padding: 6px 12px;">
        ${adviceItemsHTML}
      </div>
    </div>
  ` : '';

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

  // Clinic Headers
  const headerImgUrl = clinicInfo.header_image;

  // In samePaperMode we MUST render the identical DOM structure as the original
  // first print (just with visibility:hidden) so the vertical spacing is pixel-
  // perfect. Using a fixed-height placeholder like "height:35mm" instead of the
  // real header DOM causes a ~2mm offset that makes reprints look double-printed.
  const useFullHeaderDOM = samePaperMode || (!isBlankLetterhead && showHeader);
  const useBlankPlaceholder = !samePaperMode && isBlankLetterhead;
  const useFullSignatureDOM = samePaperMode || showSignature;
  const useBlankFooterPlaceholder = !samePaperMode && isBlankLetterhead;

  const headerContainerStyle = (headerImgUrl || useBlankPlaceholder)
    ? `height: ${headerHeight}mm; min-height: ${headerHeight}mm; max-height: ${headerHeight}mm;`
    : '';

  return `
    <div class="page">
      <table class="layout-table">
        <thead>
          <tr>
            <td>
              <div class="clinic-header-container ${hideTopHeader ? 'hide-ink' : ''}" style="${headerContainerStyle}">
                ${useFullHeaderDOM ? (
      headerImgUrl ? `<img src="${resolveProtectedFileUrl(headerImgUrl)}" class="clinic-header-img" style="height: 100%; object-fit: contain;" />` : `
                    <div class="header">
                      <div class="header-info">
                        <h1>${doctorProfile?.clinic_info?.name || doctorProfile?.organization_name || "Medical Clinic"}</h1>
                        <p>${[doctorProfile?.clinic_info?.address, doctorProfile?.clinic_info?.city, doctorProfile?.clinic_info?.state, doctorProfile?.clinic_info?.pincode].filter(Boolean).join(', ')}</p>
                        <p>${[doctorProfile?.clinic_info?.phone ? `📞 ${doctorProfile.clinic_info.phone}` : null, doctorProfile?.clinic_info?.email ? `✉️ ${doctorProfile.clinic_info.email}` : null].filter(Boolean).join(' | ')}</p>
                      </div>
                      ${doctorProfile?.clinic_info?.logo ? `<img src="${resolveProtectedFileUrl(doctorProfile.clinic_info.logo)}" style="max-height: 70px;"/>` : ''}
                    </div>
                  `
    ) : (useBlankPlaceholder ? `<div style="height: ${headerHeight}mm;"></div>` : '')}
              </div>
            </td>
          </tr>
        </thead>

        <tbody>
          <tr>
            <td>
              <!-- Patient Info Bar -->
              <div class="patient-info-bar ${hideTopHeader ? 'hide-ink' : ''}">
                <div class="patient-box">
                  ${patient?.name ? `<p><b>Patient Name:</b> ${patient.name}</p>` : ''}
                  ${(patient?.age || patient?.gender) ? `<p><b>Age / Gender:</b> ${patient?.age ? `${patient.age} Yrs` : ''}${patient?.age && patient?.gender ? ' / ' : ''}${patient?.gender || ''}</p>` : ''}
                  ${patient?.phone ? `<p><b>Phone:</b> ${patient.phone}</p>` : ''}
                </div>
                <div class="patient-box" style="text-align: right;">
                  <p><b>Date:</b> ${today}</p>
                  ${patient?.id ? `<p><b>Patient ID / UHID:</b> #${patient.id}</p>` : ''}
                  ${consultation?.id ? `<p><b>Prescription ID:</b> RX-${consultation.id}</p>` : ''}
                </div>
              </div>

              <!-- Vitals Box (auto-hide when empty) -->
              ${(showVitals && vitalsList.length > 0) || samePaperMode ? `
                <div class="vitals-box ${hideVitalsDiag ? 'hide-ink' : ''}">
                  <div class="vitals-title">Vitals</div>
                  <div class="vitals-inline">
                    ${vitalsList.map(v => `<span><b>${v.label}:</b> ${v.value || '&nbsp;'}</span>`).join('')}
                  </div>
                </div>
              ` : ''}

              <!-- 2-Column Clinical Notes & Diagnosis (always render for fixed spacing) -->
              ${(showNotesAndDiagnosis && [diagnosisProvisional, chiefComplaint, history, developmentHistory, diagnosisNotes, examination].some(value => String(value || '').trim())) || samePaperMode ? `
                <div class="notes-diagnosis-row ${hideVitalsDiag ? 'hide-ink' : ''}">
                  ${[chiefComplaint, history, developmentHistory].some(value => String(value || '').trim()) ? `<div class="patient-box">
                    <div class="section-title">Clinical Notes</div>
                    ${String(chiefComplaint || '').trim() ? `<p><b>Complaint:</b> ${chiefComplaint}</p>` : ''}
                    ${String(history || '').trim() ? formatClinicalFieldHtml('History', history) : ''}
                    ${String(developmentHistory || '').trim() ? formatClinicalFieldHtml('Development History', developmentHistory) : ''}
                  </div>` : ''}
                  ${[diagnosisProvisional, diagnosisNotes, examination].some(value => String(value || '').trim()) ? `<div class="patient-box">
                    <div class="section-title">Diagnosis</div>
                    ${formatClinicalFieldHtml('Diagnosis', diagnosisProvisional)}
                    ${String(diagnosisNotes || '').trim() ? formatClinicalFieldHtml('Notes', diagnosisNotes) : ''}
                    ${String(examination || '').trim() ? formatClinicalFieldHtml('Examination', examination) : ''}
                  </div>` : ''}
                </div>
              ` : ''}

              <!-- Split Medications (70%) & Tests (30%) Layout (auto-hide when empty) -->
              ${(showMedications && sortedMedications.length > 0) || (showTests && sortedTests.length > 0) ? `
                <div class="meds-tests-split ${samePaperMode ? 'reprint-shift-up' : ''}">
                  ${showMedications && sortedMedications.length > 0 ? `
                    <div class="meds-col">
                      <div class="section-title ${chromeClass}">Medications</div>
                      ${medsHTML.replace('class="meds-table"', `class="meds-table ${chromeAlreadyPrinted ? 'chrome-ghost' : ''}"`)}
                    </div>
                  ` : ''}

                  ${showTests && sortedTests.length > 0 ? `
                    <div class="tests-col">
                      <div class="section-title ${chromeClass}">Investigations</div>
                      <div class="tests-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}">
                        ${testsHTML}
                      </div>
                    </div>
                  ` : ''}
                </div>
              ` : ''}

              <!-- Full Width Doctor Advice (auto-hide when empty) -->
              ${adviceBlockHTML ? `
                <div style="margin-top: 6px;">
                  ${adviceBlockHTML.replace('class="patient-box advice-box"', `class="patient-box advice-box ${chromeAlreadyPrinted ? 'box-ghost' : ''}"`)}
                </div>
              ` : ''}

              <!-- Follow-Up (only on last page, at end of tbody) -->
              ${(showFollowUp && !(isZeroFollowUpValue(followUpDays, followUpValue, followUpUnit) && !String(followUpInstructions || '').trim()) && (samePaperMode || followUpStatus !== 'CANCELLED')) ? (() => {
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
                  <div class="bottom-instructions">
                    <div class="section-title ${chromeClass}">Follow-up</div>
                    <div class="patient-box followup-box ${followupClass}">
                      ${formatFollowUpHTML(followUpDays, followUpInstructions, followUpValue, followUpUnit, followUpDate)}
                    </div>
                  </div>
                `;
    })() : ''}

              <!-- Signature Block & Portal QR / Link (only on last page, at end of tbody) -->
              <div class="${samePaperMode ? 'hide-ink' : ''}">
                ${useFullSignatureDOM ? `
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
                      ${doctorProfile?.signature ? `<img src="${resolveProtectedFileUrl(doctorProfile.signature)}"/>` : `<div style="height:30px"></div>`}
                      <div class="sig-name">${doctorProfile?.name ? (/^dr\.?\s/i.test(doctorProfile.name.trim()) ? doctorProfile.name.trim() : `Dr. ${doctorProfile.name.trim()}`) : "--"}</div>
                      ${Array.isArray(doctorProfile?.degrees) && doctorProfile.degrees.filter(Boolean).length ? `<div class="sig-details">${doctorProfile.degrees.filter(Boolean).join(', ')}</div>` : ''}
                      ${doctorProfile?.registration_number ? `<div class="sig-details">Reg. No.: ${doctorProfile.registration_number}</div>` : ''}
                    </div>
                  </div>
                ` : ''}
              </div>
            </td>
          </tr>
        </tbody>

        <tfoot>
          <tr>
            <td>
              <!-- Clinic Footer Space if Blank Letterhead mode -->
              ${useBlankFooterPlaceholder ? `
                <div class="clinic-footer-container ${samePaperMode ? 'hide-ink' : ''}" style="height: ${footerHeight}mm; min-height: ${footerHeight}mm; max-height: ${footerHeight}mm;">
                  <div style="height: ${footerHeight}mm;"></div>
                </div>
              ` : ''}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
};

/**
 * Launch Print Dialog with custom options
 */
export const printPrescription = (patient, consultationData, doctorProfile, options = {}) => {
  const content = buildPrescriptionContent(patient, consultationData, doctorProfile, options);
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>${PRESCRIPTION_STYLES}</style></head><body>${content}</body></html>`;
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

  // Clean scoped styles without any global html/body/asterisk selectors so the parent page never shrinks
  const cleanStyles = PRESCRIPTION_STYLES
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
        width: 100%;
        border: none;
        margin: 0;
        padding: 9mm 8mm 8mm 7mm;
        height: auto;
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
 * Doctor Controls Modal for customizing letterhead, headers & active sections
 */
export const PrintPrescriptionOnlyBigHeaderModal = ({ isOpen, onClose, patient, consultation, doctorProfile, previousSnapshot = null, onPrintSuccess }) => {
  const [options, setOptions] = useState({
    showHeader: true,
    showSignature: true,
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
      // If blank letterhead enabled, turn off header
      if (key === 'isBlankLetterhead' && next.isBlankLetterhead) {
        next.showHeader = false;
      }
      
      // If header enabled, turn off blank letterhead
      if (key === 'showHeader' && !options.showHeader) {
        next.isBlankLetterhead = false;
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
            Only Big Header (Custom)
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
                  checked={options.showSignature}
                  onChange={() => handleToggle('showSignature')}
                  className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <span>Print Doctor Signature</span>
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
                <span>Medications Table (70%)</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={options.showTests} onChange={() => handleToggle('showTests')} className="w-3.5 h-3.5 rounded text-blue-600" />
                <span>Tests / Investigations (30%)</span>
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

export default PrintPrescriptionOnlyBigHeaderModal;

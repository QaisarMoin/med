/**
 * Shared pagination helper for multi-page prescription printing and PDF generation.
 * Measures actual item heights in a real browser DOM when available, and falls back
 * to deterministic line-based height estimation in non-layout environments (e.g., jsdom).
 */

const PX_PER_MM = 96 / 25.4; // ~3.7795 px per mm at standard CSS 96 DPI

/**
 * Estimate number of wrapped lines for a string given approximate characters per line.
 */
const estimateWrappedLines = (text, charsPerLine = 32) => {
  if (!text) return 0;
  const raw = String(text);
  return raw.split(/\r?\n/).reduce((sum, seg) => {
    return sum + Math.max(1, Math.ceil(seg.trim().length / charsPerLine));
  }, 0);
};

/**
 * Estimate height (px) of a block of plain text / HTML when DOM layout is unavailable.
 */
export const estimateMedicationItemPx = (med) => {
  const nameLines = estimateWrappedLines(med?.name || '', 20);
  const timingLines = estimateWrappedLines(
    Array.isArray(med?.timing) ? med.timing.join(' · ') : String(med?.timing || ''),
    12
  );
  const mainLines = Math.max(1, nameLines, timingLines);
  const mainRowPx = 8 + mainLines * 14;
  const cleanInst = med?.instructions ? String(med.instructions).replace(/^DOCTOR ADVICE\s*/i, '').trim() : '';
  const instRowPx = cleanInst ? 8 + estimateWrappedLines(cleanInst, 45) * 14 : 0;
  return mainRowPx + instRowPx;
};

/**
 * Estimate height (px) of a single test item (without its category header).
 */
export const estimateTestItemPx = (test) => {
  const nameLines = estimateWrappedLines(typeof test === 'string' ? test : (test?.name || ''), 24);
  const mainPx = 5 + Math.max(1, nameLines) * 13;
  const inst = typeof test === 'object' && test?.instructions ? String(test.instructions).trim() : '';
  const instPx = inst ? 3 + estimateWrappedLines(inst, 22) * 12 : 0;
  return mainPx + instPx;
};

/**
 * Estimate Page 1 and Page N available heights (px) for the Meds/Tests split
 * when running outside a real layout engine (e.g., jsdom tests).
 */
export const estimateAvailableSplitPx = ({
  pageHeightMm = 297,
  headerHeightMm = 56,
  footerHeightMm = 30,
  pageTopMarginMm = 9,
  patientBarMm = 7,
  hasVitals = true,
  diagnosisProvisional = '',
  diagnosisNotes = '',
  chiefComplaint = '',
  history = '',
  examination = '',
  doctorAdviceArray = [],
  hasFollowUp = true,
  hasRxGlyph = false,
  pageBottomExtraMm = 0,
}) => {
  const printableBodyMm = pageHeightMm - headerHeightMm - footerHeightMm - pageTopMarginMm - patientBarMm - pageBottomExtraMm;
  const vitalsMm = hasVitals ? 13 : 0;
  const leftNoteLines = estimateWrappedLines(chiefComplaint, 30) + estimateWrappedLines(history, 30);
  const rightDiagLines =
    estimateWrappedLines(diagnosisProvisional, 30) +
    estimateWrappedLines(diagnosisNotes, 30) +
    estimateWrappedLines(examination, 30);
  const diagLines = Math.max(leftNoteLines, rightDiagLines, 1);
  const diagMm = 8 + diagLines * 4.2;

  const adviceLines = (doctorAdviceArray || []).reduce((sum, a) => sum + estimateWrappedLines(a?.text || '', 62), 0);
  const adviceMm = adviceLines > 0 ? Math.max(16, 10 + adviceLines * 4.2) : 0;
  const followUpMm = hasFollowUp ? 17 : 0;
  const signatureMm = 22;
  const rxGlyphMm = hasRxGlyph ? 8 : 0;
  const sharedBottomMm = adviceMm + followUpMm + signatureMm + 6; // +6mm safety buffer

  const page1Mm = Math.max(35, printableBodyMm - rxGlyphMm - vitalsMm - diagMm - sharedBottomMm);
  const pageNMm = Math.max(55, printableBodyMm - rxGlyphMm - sharedBottomMm);

  return {
    page1MaxPx: page1Mm * PX_PER_MM,
    pageNMaxPx: pageNMm * PX_PER_MM,
    medHeaderPx: 38,
    testsTitlePx: 18,
    catHeaderPx: 20,
  };
};

/**
 * Measure exact rendered pixel heights for pagination using an offscreen container.
 * Returns null if the environment has no layout engine (e.g., jsdom where heights are 0).
 */
export const measurePrescriptionLayoutPx = ({
  styles,
  buildProbePageHtml,
  medRowCount,
  testItemSpecs,
}) => {
  if (typeof document === 'undefined' || !document.body) return null;

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;width:210mm;visibility:hidden;pointer-events:none;z-index:-1;background:#fff;';
  host.innerHTML = `<style>${styles}</style>${buildProbePageHtml()}`;
  document.body.appendChild(host);

  try {
    const page1El = host.querySelector('[data-probe-page="1"]');
    const pageNEl = host.querySelector('[data-probe-page="n"]');
    if (!page1El || !pageNEl) return null;

    const p1Body = page1El.querySelector('.page-body');
    const pNBody = pageNEl.querySelector('.page-body');
    const p1Split = page1El.querySelector('[data-probe-split]');
    const pNSplit = pageNEl.querySelector('[data-probe-split]');
    if (!p1Body || !pNBody || !p1Split || !pNSplit) return null;

    const p1BodyRect = p1Body.getBoundingClientRect();
    const pNBodyRect = pNBody.getBoundingClientRect();
    // In jsdom or unrendered contexts, dimensions are 0 -> fall back to estimator
    if (p1BodyRect.height <= 0 || pNBodyRect.height <= 0) return null;

    const computeAvailableSplitPx = (pageEl, bodyEl, splitEl) => {
      const bodyHeight = bodyEl.getBoundingClientRect().height;
      const rxContent = pageEl.querySelector('.rx-content');
      if (!rxContent) return Math.max(120, bodyHeight - 160);
      let fixedSiblingsPx = 0;
      for (const child of Array.from(rxContent.children)) {
        if (child === splitEl || child.contains(splitEl)) continue;
        const cs = window.getComputedStyle(child);
        const mt = parseFloat(cs.marginTop) || 0;
        const mb = parseFloat(cs.marginBottom) || 0;
        fixedSiblingsPx += child.getBoundingClientRect().height + mt + mb;
      }
      // Subtract split margin + small 8px safety margin to prevent subpixel clipping
      const splitCs = window.getComputedStyle(splitEl);
      const splitMargins = (parseFloat(splitCs.marginTop) || 0) + (parseFloat(splitCs.marginBottom) || 0);
      return Math.max(80, bodyHeight - fixedSiblingsPx - splitMargins - 8);
    };

    const page1MaxPx = computeAvailableSplitPx(page1El, p1Body, p1Split);
    const pageNMaxPx = computeAvailableSplitPx(pageNEl, pNBody, pNSplit);

    const medsTitle = page1El.querySelector('[data-probe-meds-title]');
    const medsThead = page1El.querySelector('table.meds-table thead');
    const medHeaderPx =
      (medsTitle ? medsTitle.getBoundingClientRect().height + 2 : 16) +
      (medsThead ? medsThead.getBoundingClientRect().height + 2 : 24);

    const medHeights = [];
    for (let i = 0; i < medRowCount; i++) {
      const rows = page1El.querySelectorAll(`[data-probe-med="${i}"]`);
      let h = 0;
      rows.forEach((r) => {
        h += r.getBoundingClientRect().height;
      });
      medHeights.push(Math.max(16, h));
    }

    const testsTitle = page1El.querySelector('[data-probe-tests-title]');
    const testsTitlePx = (testsTitle ? testsTitle.getBoundingClientRect().height + 4 : 18) + 10; // includes tests-box padding

    const catHeaderHeights = {};
    page1El.querySelectorAll('[data-probe-cat]').forEach((el) => {
      const cat = el.getAttribute('data-probe-cat');
      catHeaderHeights[cat] = Math.max(14, el.getBoundingClientRect().height + 4);
    });

    const testHeights = testItemSpecs.map((spec, idx) => {
      const el = page1El.querySelector(`[data-probe-test="${idx}"]`);
      const h = el ? el.getBoundingClientRect().height + 3 : estimateTestItemPx(spec.test);
      return {
        ...spec,
        heightPx: Math.max(12, h),
        catHeaderPx: catHeaderHeights[spec.cat] || 20,
      };
    });

    return {
      page1MaxPx,
      pageNMaxPx,
      medHeaderPx,
      medHeights,
      testsTitlePx,
      testHeights,
    };
  } finally {
    host.remove();
  }
};

/**
 * Greedily split ordered medications and categorized tests across pages
 * so neither column exceeds its page's available height.
 */
export const paginateMedicationsAndTests = ({
  medItems = [],
  medHeights = [],
  medHeaderPx = 38,
  testItems = [],
  testsTitlePx = 22,
  page1MaxPx = 320,
  pageNMaxPx = 460,
}) => {
  const pages = [];
  let medIdx = 0;
  let testIdx = 0;
  let pageNum = 0;

  while (medIdx < medItems.length || testIdx < testItems.length || pageNum === 0) {
    const budgetPx = pageNum === 0 ? page1MaxPx : pageNMaxPx;

    // 1. Pack medications for this page
    const pageMeds = [];
    if (medIdx < medItems.length) {
      let usedMedPx = medHeaderPx;
      while (medIdx < medItems.length) {
        const h = medHeights[medIdx] || 24;
        if (pageMeds.length > 0 && usedMedPx + h > budgetPx) break;
        pageMeds.push(medItems[medIdx]);
        usedMedPx += h;
        medIdx++;
      }
    }

    // 2. Pack tests for this page (repeating category headers when category continues on new page)
    const pageTests = [];
    if (testIdx < testItems.length) {
      let usedTestPx = testsTitlePx;
      let lastCatOnPage = null;
      while (testIdx < testItems.length) {
        const t = testItems[testIdx];
        const needsCatHeader = t.cat !== lastCatOnPage;
        const extraCatPx = needsCatHeader ? (t.catHeaderPx || 20) : 0;
        const h = t.heightPx || 18;
        if (pageTests.length > 0 && usedTestPx + extraCatPx + h > budgetPx) break;
        pageTests.push(t);
        usedTestPx += extraCatPx + h;
        lastCatOnPage = t.cat;
        testIdx++;
      }
    }

    pages.push({
      pageIndex: pageNum,
      meds: pageMeds,
      tests: pageTests,
    });
    pageNum++;

    // Safety cap against pathological inputs
    if (pageNum > 30) break;
  }

  return pages;
};

/**
 * Estimate sequential stacked layout heights (px) when running in jsdom / non-layout test environments.
 */
export const estimateSequentialLayoutFallback = ({
  pageHeightMm = 297,
  headerHeightMm = 56,
  footerHeightMm = 30,
  pageTopMarginMm = 9,
  patientBarMm = 7,
  pageBottomExtraMm = 0,
  hasFollowUp = true,
  hasRxGlyph = false,
  hasVitals = true,
  chiefComplaint = '',
  history = '',
  developmentHistory = '',
  diagnosisProvisional = '',
  diagnosisNotes = '',
  examination = '',
  noteEntries = null,
  diagEntries = null,
  meds = [],
  tests = [],
  adviceEntries = [],
}) => {
  const printableBodyMm = pageHeightMm - headerHeightMm - footerHeightMm - pageTopMarginMm - patientBarMm - pageBottomExtraMm;
  const followUpMm = hasFollowUp ? 17 : 0;
  const signatureMm = 22;
  const rxGlyphMm = hasRxGlyph ? 8 : 0;
  const pinnedMm = hasRxGlyph ? 0 : (followUpMm + signatureMm + 3);
  const bottomPdfMm = hasRxGlyph ? (followUpMm + signatureMm) : 0;

  const usableMm = Math.max(45, printableBodyMm - rxGlyphMm - pinnedMm - (hasRxGlyph ? 0 : 4));
  const pageMaxPx = (usableMm - (hasRxGlyph ? 0 : 0)) * PX_PER_MM;

  const notesLines =
    (chiefComplaint ? estimateWrappedLines(chiefComplaint, 58) : 0) +
    (history ? estimateWrappedLines(history, 58) : 0) +
    (developmentHistory ? estimateWrappedLines(developmentHistory, 58) : 0);
  const diagLines =
    estimateWrappedLines(diagnosisProvisional || '—', 58) +
    (diagnosisNotes ? estimateWrappedLines(diagnosisNotes, 58) : 0) +
    (examination ? estimateWrappedLines(examination, 58) : 0);

  const blocks = {
    vitals: hasVitals ? 50 : 0,
    notes: notesLines > 0 ? 29 + notesLines * 15 : 0,
    diagnosis: 29 + Math.max(1, diagLines) * 15,
  };

  const estimateEntryHeights = (entries) =>
    Array.isArray(entries)
      ? entries.map((entry) => Math.max(14, estimateWrappedLines(entry?.textForEstimate || '', 58) * 15))
      : [];

  const noteHeights = estimateEntryHeights(noteEntries);
  const diagHeights = estimateEntryHeights(diagEntries);

  const medHeights = (meds || []).map((m) => {
    const nameLines = estimateWrappedLines(m?.name || '', 28);
    const timingLines = estimateWrappedLines(
      Array.isArray(m?.timing) ? m.timing.join(' · ') : String(m?.timing || ''),
      16
    );
    const mainRowPx = 11 + Math.max(1, nameLines, timingLines) * 14;
    const cleanInst = m?.instructions ? String(m.instructions).replace(/^DOCTOR ADVICE\s*/i, '').trim() : '';
    const instRowPx = cleanInst ? 9 + estimateWrappedLines(cleanInst, 65) * 13 : 0;
    return mainRowPx + instRowPx;
  });

  const testHeights = (tests || []).map((t) => {
    const item = t?.test || t;
    const nameLines = estimateWrappedLines(typeof item === 'string' ? item : (item?.name || ''), 56);
    const inst = typeof item === 'object' && item?.instructions ? String(item.instructions).trim() : '';
    const h = 7 + Math.max(1, nameLines) * 14 + (inst ? 3 + estimateWrappedLines(inst, 52) * 13 : 0);
    return {
      ...t,
      heightPx: h,
      catHeaderPx: 20,
    };
  });

  const adviceHeights = (adviceEntries || []).map((a) => {
    const lines = estimateWrappedLines(a?.text || '', 64);
    return Math.max(18, 3 + Math.max(1, lines) * 15);
  });

  return {
    page1MaxPx: Math.max(120, pageMaxPx - bottomPdfMm * 0),
    pageNMaxPx: Math.max(120, pageMaxPx - bottomPdfMm * 0),
    blocks,
    notesSectionHeaderPx: 30,
    notesContHeaderPx: 14,
    noteHeights,
    notesEmptyBoxPx: 36,
    diagSectionHeaderPx: 30,
    diagContHeaderPx: 14,
    diagHeights,
    diagEmptyBoxPx: 36,
    medSectionHeaderPx: 54,
    medContHeaderPx: 32,
    medHeights,
    medEmptyBoxPx: 54,
    testsSectionHeaderPx: 40,
    testsContHeaderPx: 22,
    testHeights,
    testsEmptyBoxPx: 48,
    adviceSectionHeaderPx: 40,
    adviceContHeaderPx: 22,
    adviceHeights,
  };
};

/**
 * Measure exact rendered pixel heights for sequential stacked sections in a real browser DOM.
 * Returns null in non-layout environments (e.g. jsdom).
 */
export const measureSequentialLayoutPx = ({
  styles,
  buildProbePageHtml,
  blockKeys = ['vitals', 'notes', 'diagnosis'],
  noteItemCount = 0,
  diagItemCount = 0,
  medRowCount = 0,
  testItemSpecs = [],
  adviceCount = 0,
}) => {
  if (typeof document === 'undefined' || !document.body) return null;

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;width:210mm;visibility:hidden;pointer-events:none;z-index:-1;background:#fff;';
  host.innerHTML = `<style>${styles}</style>${buildProbePageHtml()}`;
  document.body.appendChild(host);

  try {
    const page1El = host.querySelector('[data-probe-page="1"]');
    const pageNEl = host.querySelector('[data-probe-page="n"]');
    if (!page1El || !pageNEl) return null;

    const p1Body = page1El.querySelector('.page-body');
    const pNBody = pageNEl.querySelector('.page-body');
    const p1Flow = page1El.querySelector('[data-probe-flow]');
    const pNFlow = pageNEl.querySelector('[data-probe-flow]');
    if (!p1Body || !pNBody || !p1Flow || !pNFlow) return null;

    const p1BodyRect = p1Body.getBoundingClientRect();
    const pNBodyRect = pNBody.getBoundingClientRect();
    if (p1BodyRect.height <= 0 || pNBodyRect.height <= 0) return null;

    const computeFlowBudgetPx = (pageEl, bodyEl, flowEl) => {
      const bodyHeight = bodyEl.getBoundingClientRect().height;
      const bodyCs = window.getComputedStyle(bodyEl);
      const bodyPadV = (parseFloat(bodyCs.paddingTop) || 0) + (parseFloat(bodyCs.paddingBottom) || 0);
      const rxContent = pageEl.querySelector('.rx-content');
      if (!rxContent) return Math.max(120, bodyHeight - bodyPadV - 160);
      let reservedPx = 0;
      for (const child of Array.from(rxContent.children)) {
        if (child === flowEl || child.contains(flowEl)) continue;
        const cs = window.getComputedStyle(child);
        reservedPx +=
          child.getBoundingClientRect().height +
          (parseFloat(cs.marginTop) || 0) +
          (parseFloat(cs.marginBottom) || 0);
      }
      // 4px buffer prevents subpixel print rounding clipping without wasting space
      return Math.max(80, bodyHeight - bodyPadV - reservedPx - 4);
    };

    const page1MaxPx = computeFlowBudgetPx(page1El, p1Body, p1Flow);
    const pageNMaxPx = computeFlowBudgetPx(pageNEl, pNBody, pNFlow);

    const measureOuterPx = (el) => {
      if (!el) return 0;
      const cs = window.getComputedStyle(el);
      return (
        el.getBoundingClientRect().height +
        (parseFloat(cs.marginTop) || 0) +
        (parseFloat(cs.marginBottom) || 0)
      );
    };

    const followupEl = page1El.querySelector('[data-probe-followup]');
    const followupHeightPx = followupEl ? Math.ceil(measureOuterPx(followupEl)) : 0;

    const blocks = {};
    blockKeys.forEach((key) => {
      const el = page1El.querySelector(`[data-probe-block="${key}"]`);
      blocks[key] = el ? Math.ceil(measureOuterPx(el)) : 0;
    });

    const measureSectionChrome = (sectionEl, titleEl, boxEl, defaultBoxOverhead = 14) => {
      const boxCs = boxEl ? window.getComputedStyle(boxEl) : null;
      const boxOverheadPx = boxCs
        ? (parseFloat(boxCs.paddingTop) || 0) +
          (parseFloat(boxCs.paddingBottom) || 0) +
          (parseFloat(boxCs.borderTopWidth) || 0) +
          (parseFloat(boxCs.borderBottomWidth) || 0) +
          (parseFloat(boxCs.marginTop) || 0) +
          (parseFloat(boxCs.marginBottom) || 0)
        : defaultBoxOverhead;
      const sectionMarginB = sectionEl ? (parseFloat(window.getComputedStyle(sectionEl).marginBottom) || 0) : 8;
      const contHeaderPx = Math.ceil(boxOverheadPx + sectionMarginB);
      const headerPx = Math.ceil((titleEl ? measureOuterPx(titleEl) : 18) + contHeaderPx);
      return { headerPx, contHeaderPx };
    };

    const measureIndexedHeights = (selectorPrefix, count, fallbackPx = 18) => {
      const heights = [];
      for (let i = 0; i < count; i++) {
        const el = page1El.querySelector(`[${selectorPrefix}="${i}"]`);
        heights.push(el ? Math.max(14, Math.ceil(measureOuterPx(el))) : fallbackPx);
      }
      return heights;
    };

    const notesSectionEl = page1El.querySelector('[data-probe-block="notes"]');
    const notesTitleEl = page1El.querySelector('[data-probe-notes-title]');
    const notesBoxEl = notesSectionEl ? notesSectionEl.querySelector('.patient-box') : null;
    const { headerPx: notesSectionHeaderPx, contHeaderPx: notesContHeaderPx } = measureSectionChrome(notesSectionEl, notesTitleEl, notesBoxEl, 8);
    const noteHeights = measureIndexedHeights('data-probe-note', noteItemCount, 18);

    const diagSectionEl = page1El.querySelector('[data-probe-block="diagnosis"]');
    const diagTitleEl = page1El.querySelector('[data-probe-diag-title]');
    const diagBoxEl = diagSectionEl ? diagSectionEl.querySelector('.patient-box') : null;
    const { headerPx: diagSectionHeaderPx, contHeaderPx: diagContHeaderPx } = measureSectionChrome(diagSectionEl, diagTitleEl, diagBoxEl, 8);
    const diagHeights = measureIndexedHeights('data-probe-diag', diagItemCount, 18);

    const medsSection = page1El.querySelector('[data-probe-section="meds"]');
    const medsTitle = page1El.querySelector('[data-probe-meds-title]');
    const medsThead = page1El.querySelector('table.meds-table thead');
    const medsTable = page1El.querySelector('table.meds-table');
    const medsSectionMarginB = medsSection ? (parseFloat(window.getComputedStyle(medsSection).marginBottom) || 0) : 8;
    const medsTableMarginT = medsTable ? (parseFloat(window.getComputedStyle(medsTable).marginTop) || 0) : 2;
    const medContHeaderPx = Math.ceil(
      medsTableMarginT +
      (medsThead ? medsThead.getBoundingClientRect().height : 26) +
      medsSectionMarginB
    );
    const medSectionHeaderPx = Math.ceil(
      (medsTitle ? measureOuterPx(medsTitle) : 18) + medContHeaderPx
    );

    const medHeights = [];
    for (let i = 0; i < medRowCount; i++) {
      const rows = page1El.querySelectorAll(`[data-probe-med="${i}"]`);
      let h = 0;
      rows.forEach((r) => {
        h += r.getBoundingClientRect().height;
      });
      medHeights.push(Math.max(18, Math.ceil(h)));
    }

    const medsEmptyEl = page1El.querySelector('[data-probe-meds-empty]');
    const medEmptyBoxPx = medsEmptyEl ? Math.ceil(measureOuterPx(medsEmptyEl)) : medSectionHeaderPx;

    const testsSection = page1El.querySelector('[data-probe-section="tests"]');
    const testsTitle = page1El.querySelector('[data-probe-tests-title]');
    const testsBox = page1El.querySelector('.tests-box');
    const { headerPx: testsSectionHeaderPx, contHeaderPx: testsContHeaderPx } = measureSectionChrome(testsSection, testsTitle, testsBox, 14);

    const catHeaderHeights = {};
    page1El.querySelectorAll('[data-probe-cat]').forEach((el) => {
      const cat = el.getAttribute('data-probe-cat');
      // Add +4px for outer category wrapper margin-bottom (4px)
      catHeaderHeights[cat] = Math.max(18, Math.ceil(measureOuterPx(el) + 4));
    });

    const testHeights = testItemSpecs.map((spec, idx) => {
      const el = page1El.querySelector(`[data-probe-test="${idx}"]`);
      const h = el ? Math.ceil(measureOuterPx(el)) : Math.max(18, estimateTestItemPx(spec.test));
      return {
        ...spec,
        heightPx: Math.max(18, h),
        catHeaderPx: catHeaderHeights[spec.cat] || 24,
      };
    });

    const testsEmptyEl = page1El.querySelector('[data-probe-tests-empty]');
    const testsEmptyBoxPx = testsEmptyEl ? Math.ceil(measureOuterPx(testsEmptyEl)) : 52;

    const adviceSection = page1El.querySelector('[data-probe-section="advice"]');
    const adviceTitle = page1El.querySelector('[data-probe-advice-title]');
    const adviceBox = page1El.querySelector('.advice-box');
    const { headerPx: adviceSectionHeaderPx, contHeaderPx: adviceContHeaderPx } = measureSectionChrome(adviceSection, adviceTitle, adviceBox, 14);
    const adviceHeights = measureIndexedHeights('data-probe-advice', adviceCount, 20);

    return {
      page1MaxPx,
      pageNMaxPx,
      followupHeightPx,
      blocks,
      notesSectionHeaderPx,
      notesContHeaderPx,
      noteHeights,
      notesEmptyBoxPx: blocks.notes || 36,
      diagSectionHeaderPx,
      diagContHeaderPx,
      diagHeights,
      diagEmptyBoxPx: blocks.diagnosis || 36,
      medSectionHeaderPx,
      medContHeaderPx,
      medHeights,
      medEmptyBoxPx,
      testsSectionHeaderPx,
      testsContHeaderPx,
      testHeights,
      testsEmptyBoxPx,
      adviceSectionHeaderPx,
      adviceContHeaderPx,
      adviceHeights,
    };
  } finally {
    host.remove();
  }
};

/**
 * Sequentially flow vertical clinical sections (cards, medications, tests, advice)
 * across one or more pages without side-by-side splits or overflowing page bounds.
 */
export const paginateSequentialFlow = ({
  page1MaxPx = 460,
  pageNMaxPx = 460,
  alternateOddEven = false,
  followupOnlyOnLastPage = false,
  followupInFlow = false,
  followupHeightPx = 0,
  preBlocks = [],
  notes = null,
  diagnosis = null,
  meds = { items: [], heights: [], headerPx: 54, showWhenEmpty: false, emptyBoxPx: 54 },
  tests = { items: [], headerPx: 40, showWhenEmpty: false, emptyBoxPx: 48 },
  advice = { items: [], heights: [], headerPx: 40 },
}) => {
  const createPage = (pageIndex) => ({
    pageIndex,
    blocks: [],
    showEmptyNotes: false,
    notes: [],
    showNotesTitle: true,
    showEmptyDiagnosis: false,
    diagnosis: [],
    showDiagTitle: true,
    showEmptyMeds: false,
    meds: [],
    showMedsTitle: true,
    showEmptyTests: false,
    tests: [],
    showTestsTitle: true,
    advice: [],
    showAdviceTitle: true,
    usedPx: 0,
  });

  const runPass = (p1Budget, pNBudget, reserveLastPx = 0) => {
    const pages = [];
    let pageNum = 0;
    let current = createPage(0);
    let usedPx = 0;
    const getBudget = () => (
      alternateOddEven
        ? (pageNum % 2 === 0 ? p1Budget : pNBudget)
        : (pageNum === 0 ? p1Budget : pNBudget)
    );

    const commitAndAdvance = () => {
      current.usedPx = usedPx;
      pages.push(current);
      pageNum++;
      current = createPage(pageNum);
      usedPx = 0;
    };

    const flowSection = ({
      cfg,
      itemsKey,
      showEmptyKey,
      showTitleKey,
      defaultHeaderPx = 36,
      defaultContHeaderPx = 14,
      defaultEmptyPx = 44,
      defaultItemPx = 22,
    }) => {
      if (!cfg) return { lastStartIdx: 0 };
      const items = cfg.items || [];
      let lastStartIdx = 0;

      if (items.length === 0) {
        if (cfg.showWhenEmpty) {
          const emptyH = cfg.emptyBoxPx || defaultEmptyPx;
          if (usedPx > 0 && usedPx + emptyH > getBudget()) {
            commitAndAdvance();
          }
          current[showEmptyKey] = true;
          usedPx += emptyH;
        }
        return { lastStartIdx };
      }

      let idx = 0;
      let started = false;
      while (idx < items.length && pageNum <= 30) {
        const budget = getBudget();
        const hdrPx = started ? (cfg.contHeaderPx ?? defaultContHeaderPx) : (cfg.headerPx ?? defaultHeaderPx);
        const firstH = (cfg.heights && cfg.heights[idx]) || defaultItemPx;
        const minNeed = hdrPx + firstH;
        if (usedPx > 0 && usedPx + minNeed > budget) {
          commitAndAdvance();
          continue;
        }
        current[showTitleKey] = !started;
        started = true;
        lastStartIdx = idx;
        usedPx += hdrPx;
        let countOnPage = 0;
        while (idx < items.length) {
          const h = (cfg.heights && cfg.heights[idx]) || defaultItemPx;
          if (countOnPage > 0 && usedPx + h > budget) break;
          current[itemsKey].push(items[idx]);
          usedPx += h;
          idx++;
          countOnPage++;
        }
        if (idx < items.length) {
          commitAndAdvance();
        }
      }
      return { lastStartIdx };
    };

    // 1. Flow monolithic preBlocks (e.g. Vitals, and legacy non-split callers)
    for (const block of preBlocks) {
      if (!block || !block.visible) continue;
      const h = Math.max(0, block.heightPx || 0);
      if (usedPx > 0 && usedPx + h > getBudget()) {
        commitAndAdvance();
      }
      current.blocks.push(block.key);
      usedPx += h;
    }

    // 2. Flow Clinical Notes / History line-by-line (if configured)
    flowSection({
      cfg: notes,
      itemsKey: 'notes',
      showEmptyKey: 'showEmptyNotes',
      showTitleKey: 'showNotesTitle',
      defaultHeaderPx: 30,
      defaultContHeaderPx: 14,
      defaultEmptyPx: 36,
      defaultItemPx: 18,
    });

    // 3. Flow Diagnosis line-by-line (if configured)
    flowSection({
      cfg: diagnosis,
      itemsKey: 'diagnosis',
      showEmptyKey: 'showEmptyDiagnosis',
      showTitleKey: 'showDiagTitle',
      defaultHeaderPx: 30,
      defaultContHeaderPx: 14,
      defaultEmptyPx: 36,
      defaultItemPx: 18,
    });

    // 4. Flow Medications sequentially, splitting rows across pages cleanly
    flowSection({
      cfg: meds,
      itemsKey: 'meds',
      showEmptyKey: 'showEmptyMeds',
      showTitleKey: 'showMedsTitle',
      defaultHeaderPx: 54,
      defaultContHeaderPx: 32,
      defaultEmptyPx: 54,
      defaultItemPx: 28,
    });

    // 5. Flow Investigations / Tests sequentially below Medications
    const testItems = tests.items || [];
    if (testItems.length === 0) {
      if (tests.showWhenEmpty) {
        const emptyH = tests.emptyBoxPx || 48;
        if (usedPx > 0 && usedPx + emptyH > getBudget()) {
          commitAndAdvance();
        }
        current.showEmptyTests = true;
        usedPx += emptyH;
      }
    } else {
      let testIdx = 0;
      let testsStarted = false;
      while (testIdx < testItems.length && pageNum <= 30) {
        const budget = getBudget();
        const hdrPx = testsStarted ? (tests.contHeaderPx ?? 22) : (tests.headerPx || 40);
        const first = testItems[testIdx];
        const firstNeed = hdrPx + (first.catHeaderPx || 22) + (first.heightPx || 20);
        if (usedPx > 0 && usedPx + firstNeed > budget) {
          commitAndAdvance();
          continue;
        }
        current.showTestsTitle = !testsStarted;
        testsStarted = true;
        usedPx += hdrPx;
        let lastCat = null;
        let countOnPage = 0;
        while (testIdx < testItems.length) {
          const t = testItems[testIdx];
          const catPx = t.cat !== lastCat ? (t.catHeaderPx || 22) : 0;
          const itemPx = t.heightPx || 20;
          if (countOnPage > 0 && usedPx + catPx + itemPx > budget) break;
          current.tests.push(t);
          usedPx += catPx + itemPx;
          lastCat = t.cat;
          testIdx++;
          countOnPage++;
        }
        if (testIdx < testItems.length) {
          commitAndAdvance();
        }
      }
    }

    // 6. Flow Doctor Advice sequentially below Tests (reserve space on last page if requested)
    const { lastStartIdx: lastAdviceStartIdx } = flowSection({
      cfg: advice,
      itemsKey: 'advice',
      showEmptyKey: '_unusedEmptyAdvice',
      showTitleKey: 'showAdviceTitle',
      defaultHeaderPx: 40,
      defaultContHeaderPx: 22,
      defaultEmptyPx: 0,
      defaultItemPx: 20,
    });

    // Ensure the final page ALWAYS leaves room for Follow-up (even if multi-pass collapsed to 1 page)
    const finalPageBudget = getBudget();
    if (
      reserveLastPx > 0 &&
      usedPx + reserveLastPx > finalPageBudget &&
      (current.advice.length > 0 || current.tests.length > 0 || current.meds.length > 1)
    ) {
      const trailingAdvice = current.advice.splice(0);
      if (trailingAdvice.length > 0) {
        const hadPrevAdvice = pages.some((pg) => pg.advice.length > 0);
        commitAndAdvance();
        current.advice = trailingAdvice;
        current.showAdviceTitle = !hadPrevAdvice;
        usedPx =
          (hadPrevAdvice ? (advice.contHeaderPx ?? 22) : (advice.headerPx || 40)) +
          trailingAdvice.reduce(
            (s, _, idx) => s + ((advice.heights && advice.heights[lastAdviceStartIdx + idx]) || 20),
            0
          );
      } else if (current.tests.length > 1) {
        const hadPrevTests = pages.some((pg) => pg.tests.length > 0);
        const moveCount = Math.max(1, Math.ceil(current.tests.length / 2));
        const movedTests = current.tests.splice(current.tests.length - moveCount);
        commitAndAdvance();
        current.tests = movedTests;
        current.showTestsTitle = !hadPrevTests;
      } else if (current.tests.length === 1 && (current.meds.length > 0 || current.blocks.length > 0 || current.diagnosis.length > 0 || current.notes.length > 0)) {
        const hadPrevTests = pages.some((pg) => pg.tests.length > 0);
        const movedTests = current.tests.splice(0);
        commitAndAdvance();
        current.tests = movedTests;
        current.showTestsTitle = !hadPrevTests;
      } else if (current.meds.length > 1) {
        const hadPrevMeds = pages.some((pg) => pg.meds.length > 0);
        const movedMeds = current.meds.splice(current.meds.length - 1);
        commitAndAdvance();
        current.meds = movedMeds;
        current.showMedsTitle = !hadPrevMeds;
      }
    }

    if (followupInFlow && reserveLastPx > 0 && usedPx > 0 && usedPx + reserveLastPx > getBudget()) {
      commitAndAdvance();
    }

    current.usedPx = usedPx;
    pages.push(current);
    return pages;
  };

  if (followupInFlow) {
    return runPass(page1MaxPx, pageNMaxPx, followupHeightPx);
  }

  if (!followupOnlyOnLastPage || followupHeightPx <= 0) {
    return runPass(page1MaxPx, pageNMaxPx, 0);
  }

  // First try fitting everything on 1 page WITH Follow-up reserved (page1MaxPx already includes Follow-up)
  const singlePass = runPass(page1MaxPx, pageNMaxPx, 0);
  if (singlePass.length === 1) {
    return singlePass;
  }

  // Multi-page: Page 1 has no Follow-up so it expands by +followupHeightPx; final page reserves followupHeightPx
  return runPass(page1MaxPx + followupHeightPx, pageNMaxPx, followupHeightPx);
};

export const BULLET_CHAR = '\u2022';
export const BULLET_PREFIX = `${BULLET_CHAR} `;

const LEADING_BULLET_RE = /^[\u2022\u2023\u25E6\u2043*-]\s*/;
const EMPTY_BULLET_LINE_RE = /^\s*[\u2022\u2023\u25E6\u2043*-]?\s*$/;
const STRICT_EMPTY_BULLET_LINE_RE = /^\s*[\u2022\u2023\u25E6\u2043*-]\s*$/;

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const stripLeadingBullet = (line) =>
  String(line ?? '').replace(LEADING_BULLET_RE, '');

/**
 * Ensures each non-empty line in a string begins with the standard "• " bullet.
 */
export const formatTextWithBullets = (value) => {
  const raw = String(value ?? '');
  if (!raw.trim()) return '';
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      const clean = stripLeadingBullet(trimmed).trim();
      return clean ? `${BULLET_PREFIX}${clean}` : BULLET_PREFIX;
    })
    .filter((line) => line !== '')
    .join('\n');
};

/**
 * Splits stored field text into non-empty lines with any leading bullet marker removed.
 */
export const parsePrintLines = (value) => {
  if (value === undefined || value === null) return [];
  return String(value)
    .split(/\r?\n/)
    .map((line) => stripLeadingBullet(line.trim()).trim())
    .filter(Boolean);
};

/**
 * Applies auto-bullet rules during controlled textarea onChange.
 * - First typed/pasted input into an empty box prepends "• " while adjusting cursor position.
 * - Deleting the space in a bare "• " removes the stray bullet cleanly instead of trapping the user.
 */
export const applyBulletChange = (prevValue, nextValue, selectionStart) => {
  const prev = String(prevValue ?? '');
  const next = String(nextValue ?? '');

  if (next === '') {
    return { value: '', cursor: null };
  }

  // User backspaced the trailing space of a lone "• " bullet -> clear to empty
  if (prev === BULLET_PREFIX && next === BULLET_CHAR) {
    return { value: '', cursor: 0 };
  }

  // First text typed or pasted into an empty textarea
  if (prev === '' && next.length > 0) {
    if (next.includes('\n')) {
      const lines = next.split(/\r?\n/).map((line) => {
        if (!line.trim()) return '';
        return LEADING_BULLET_RE.test(line.trimStart()) ? line : `${BULLET_PREFIX}${line.trimStart()}`;
      });
      const formatted = lines.join('\n');
      const delta = formatted.length - next.length;
      const basePos = typeof selectionStart === 'number' ? selectionStart : next.length;
      return { value: formatted, cursor: Math.max(0, basePos + delta) };
    }

    if (!LEADING_BULLET_RE.test(next.trimStart())) {
      const formatted = `${BULLET_PREFIX}${next}`;
      const basePos = typeof selectionStart === 'number' ? selectionStart : next.length;
      return { value: formatted, cursor: basePos + BULLET_PREFIX.length };
    }
  }

  return { value: next, cursor: null };
};

/**
 * Handles Enter and Backspace inside bulleted textareas:
 * - Enter on a non-empty line inserts "\n• " at the cursor.
 * - Enter on an empty bullet line ("• ") removes the bullet so the user exits bullet mode.
 * - Backspace right on an empty bullet line removes the bullet cleanly.
 */
export const handleBulletKeyDown = (e, currentValue, applyUpdate) => {
  if (!e || e.nativeEvent?.isComposing) return false;
  if (e.metaKey || e.ctrlKey || e.altKey) return false;

  const value = String(currentValue ?? '');
  const target = e.target;
  const selStart = typeof target?.selectionStart === 'number' ? target.selectionStart : value.length;
  const selEnd = typeof target?.selectionEnd === 'number' ? target.selectionEnd : selStart;

  const lineStart = value.lastIndexOf('\n', Math.max(0, selStart - 1)) + 1;
  const rawLineEnd = value.indexOf('\n', selEnd);
  const lineEnd = rawLineEnd === -1 ? value.length : rawLineEnd;
  const currentLine = value.slice(lineStart, lineEnd);

  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();

    // Pressing Enter on an empty bullet exits bullet mode by removing "• " from that line
    if (selStart === selEnd && STRICT_EMPTY_BULLET_LINE_RE.test(currentLine)) {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      applyUpdate(nextValue, lineStart);
      return true;
    }

    if (value === '') {
      applyUpdate(BULLET_PREFIX, BULLET_PREFIX.length);
      return true;
    }

    const insertion = `\n${BULLET_PREFIX}`;
    const nextValue = value.slice(0, selStart) + insertion + value.slice(selEnd);
    applyUpdate(nextValue, selStart + insertion.length);
    return true;
  }

  if (e.key === 'Backspace' && !e.shiftKey && selStart === selEnd) {
    const beforeCursorOnLine = value.slice(lineStart, selStart);
    const matchesPrefix = /^[\u2022\u2023\u25E6\u2043*-]\s$/.test(beforeCursorOnLine);
    if (matchesPrefix) {
      e.preventDefault();
      if (EMPTY_BULLET_LINE_RE.test(currentLine) && lineStart > 0) {
        // Empty bullet on line 2+: remove "\n• " and move cursor to end of previous line
        const nextValue = value.slice(0, lineStart - 1) + value.slice(lineEnd);
        applyUpdate(nextValue, lineStart - 1);
      } else {
        // Line 1 empty bullet or bullet with trailing text: strip the "• " prefix
        const nextValue = value.slice(0, lineStart) + value.slice(selStart);
        applyUpdate(nextValue, lineStart);
      }
      return true;
    }
  }

  return false;
};

/**
 * Formats Clinical Notes / Diagnosis fields (Provisional, Notes, Examination, History)
 * for PrintPrescription templates. Single point renders compactly inline with a bullet;
 * multiple points render as a clean vertical <ul> list under the bold label.
 */
export const formatClinicalFieldHtml = (label, value, { fallback = '' } = {}) => {
  const lines = parsePrintLines(value);
  if (lines.length === 0) {
    return fallback ? `<p class="clinical-field"><b>${escapeHtml(label)}:</b> ${fallback}</p>` : '';
  }
  if (lines.length === 1) {
    return `<p class="clinical-field"><b>${escapeHtml(label)}:</b> &#x2022; ${escapeHtml(lines[0])}</p>`;
  }
  return `<div class="clinical-field"><p class="clinical-field-label"><b>${escapeHtml(label)}:</b></p><ul class="rx-bullet-list">${lines
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('')}</ul></div>`;
};

/**
 * Formats a Doctor Advice string (possibly multi-line) into bulleted div rows for PrintPrescription HTML.
 */
export const formatAdviceEntryHtml = (
  text,
  { style = '', className = 'rx-bullet-row', extraAttr = '', emptyFallback = '' } = {}
) => {
  const lines = parsePrintLines(text);
  const styleAttr = style ? ` style="${style}"` : '';
  const classAttr = className ? ` class="${className}"` : '';
  const attrSuffix = extraAttr ? ` ${extraAttr}` : '';

  if (lines.length === 0) {
    return emptyFallback ? `<div${classAttr}${styleAttr}${attrSuffix}>${emptyFallback}</div>` : '';
  }

  return lines
    .map(
      (line) =>
        `<div${classAttr}${styleAttr}${attrSuffix}><span class="rx-bullet-dot">&#x2022;</span><span class="rx-bullet-text">${escapeHtml(line)}</span></div>`
    )
    .join('');
};

export const getBulletPrintCss = ({
  clinicalFontSize = '10.5px',
  clinicalColor = '#4a5568',
  important = false,
  stackedSelector = ''
} = {}) => {
  const imp = important ? ' !important' : '';
  const baseRules = `
.clinical-field { margin: 2px 0; font-size: ${clinicalFontSize}${imp}; line-height: 1.35; color: ${clinicalColor}; word-break: break-word; overflow-wrap: anywhere; }
.clinical-field-item { margin: 2px 0 0 0; font-size: ${clinicalFontSize}${imp}; line-height: 1.35; color: ${clinicalColor}; page-break-inside: avoid; break-inside: avoid; }
.clinical-field-label { margin: 0 0 1px 0 !important; page-break-after: avoid; break-after: avoid; }
.clinical-bullet-line { padding-left: 4px; font-size: ${clinicalFontSize}${imp}; line-height: 1.35; color: ${clinicalColor}; margin: 0.5px 0; page-break-inside: avoid; break-inside: avoid; }
.clinical-field-end { margin-bottom: 2px; }
.clinical-lines .clinical-field { border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; margin: 2px 0; }
.clinical-lines .clinical-field-end { border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; margin-bottom: 2px; }
.clinical-lines p.clinical-field-label { border-bottom: none !important; padding-bottom: 0 !important; margin: 0 0 1px 0 !important; }
.rx-bullet-list { margin: 1px 0 1px 0; padding-left: 16px; list-style-type: disc; }
.rx-bullet-list li { font-size: ${clinicalFontSize}${imp}; line-height: 1.35; margin: 0.5px 0; color: ${clinicalColor}; word-break: break-word; overflow-wrap: anywhere; page-break-inside: avoid; break-inside: avoid; }
.rx-bullet-row { display: flex; align-items: flex-start; gap: 5px; page-break-inside: avoid; break-inside: avoid; }
.rx-bullet-dot { flex-shrink: 0; font-weight: 700; line-height: inherit; }
.rx-bullet-text { flex: 1; min-width: 0; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; text-decoration: inherit; }`;

  if (!stackedSelector) return baseRules;
  return `${baseRules}
${stackedSelector} .clinical-field,
${stackedSelector} .clinical-field-item,
${stackedSelector} .clinical-bullet-line,
${stackedSelector} .rx-bullet-list li { font-size: 13.5px !important; line-height: 1.45; }`;
};

/**
 * Splits Clinical Notes / Diagnosis fields into individually measurable items for multi-page flow.
 * Keeps each bold sub-label paired with its first bullet so sub-headings never orphan at page bottom.
 */
export const buildClinicalEntries = (fields = [], { probeAttrName = 'data-probe-note' } = {}) => {
  const entries = [];
  fields.forEach((field) => {
    if (!field) return;
    const { label, value, fallback = '', isPlain = false } = field;

    if (isPlain) {
      const text = String(value ?? '').trim();
      if (!text) return;
      const idx = entries.length;
      entries.push({
        idx,
        textForEstimate: `${label}: ${text}`,
        makeHtml: (isProbe = false) =>
          `<p class="clinical-field clinical-field-end"${isProbe ? ` ${probeAttrName}="${idx}"` : ''}><b>${escapeHtml(label)}:</b> ${escapeHtml(text)}</p>`
      });
      return;
    }

    const lines = parsePrintLines(value);
    if (lines.length === 0) {
      if (!fallback) return;
      const idx = entries.length;
      entries.push({
        idx,
        textForEstimate: `${label}: ${fallback}`,
        makeHtml: (isProbe = false) =>
          `<p class="clinical-field clinical-field-end"${isProbe ? ` ${probeAttrName}="${idx}"` : ''}><b>${escapeHtml(label)}:</b> ${fallback}</p>`
      });
      return;
    }

    if (lines.length === 1) {
      const idx = entries.length;
      entries.push({
        idx,
        textForEstimate: `${label}: ${lines[0]}`,
        makeHtml: (isProbe = false) =>
          `<p class="clinical-field clinical-field-end"${isProbe ? ` ${probeAttrName}="${idx}"` : ''}><b>${escapeHtml(label)}:</b> &#x2022; ${escapeHtml(lines[0])}</p>`
      });
      return;
    }

    lines.forEach((line, lineIdx) => {
      const idx = entries.length;
      const isFirst = lineIdx === 0;
      const isLast = lineIdx === lines.length - 1;
      const endClass = isLast ? ' clinical-field-end' : '';
      entries.push({
        idx,
        textForEstimate: isFirst ? `${label}:\n${line}` : line,
        makeHtml: (isProbe = false) => {
          const probe = isProbe ? ` ${probeAttrName}="${idx}"` : '';
          if (isFirst) {
            return `<div class="clinical-field-item"${probe}><p class="clinical-field-label"><b>${escapeHtml(label)}:</b></p><div class="rx-bullet-row clinical-bullet-line"><span class="rx-bullet-dot">&#x2022;</span><span class="rx-bullet-text">${escapeHtml(line)}</span></div></div>`;
          }
          return `<div class="rx-bullet-row clinical-bullet-line${endClass}"${probe}><span class="rx-bullet-dot">&#x2022;</span><span class="rx-bullet-text">${escapeHtml(line)}</span></div>`;
        }
      });
    });
  });

  return entries;
};

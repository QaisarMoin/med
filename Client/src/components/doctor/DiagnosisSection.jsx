import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { Stethoscope, Sparkles } from 'lucide-react';
import { clinicSettingsAPI } from '../../services/api';
import { applyBulletChange, handleBulletKeyDown } from '../../utils/bulletText.util';
import CollapsibleSection from '../common/CollapsibleSection';

const MEMORY_ENABLED_FIELDS = new Set(['diagnosisProvisional', 'diagnosisNotes', 'examination', 'history', 'developmentHistory']);

const getCurrentLineInfo = (text, cursorPos) => {
  const str = String(text ?? '');
  const safeCursor = typeof cursorPos === 'number' && cursorPos >= 0 && cursorPos <= str.length
    ? cursorPos
    : str.length;
  const lineStart = str.lastIndexOf('\n', safeCursor - 1) + 1;
  const rawLineEnd = str.indexOf('\n', safeCursor);
  const lineEnd = rawLineEnd === -1 ? str.length : rawLineEnd;
  const lineText = str.slice(lineStart, lineEnd);
  const bulletMatch = lineText.match(/^(\s*[•*-]\s+)/);
  const bulletPrefix = bulletMatch ? bulletMatch[1] : '';
  const query = lineText.slice(bulletPrefix.length).trim();
  return { lineStart, lineEnd, bulletPrefix, query };
};

// Added by Qaisar Moin: Hindi Translations for Diagnosis
const TRANSLATIONS = {
  en: {
    title: 'Diagnosis & Clinical Notes',
    provisional: 'Diagnosis',
    provisionalPlaceholder: 'Enter diagnosis...',
    notes: 'Clinical Notes',
    notesPlaceholder: 'Enter detailed clinical observations, findings, and differential diagnosis...',
    examination: 'Clinical Examination & Findings',
    examinationPlaceholder: 'Enter general & physical examination, vitals review, systemic findings...',
    history: 'Clinical History / Past History',
    historyPlaceholder: 'Enter past medical history, previous illnesses, surgeries, chronic conditions, family history...',
    developmentHistory: 'Development History (Pediatric)',
    developmentPlaceholder: 'Enter developmental milestones, motor/speech progress...',
    frequentBadge: 'Frequent',
    previouslyUsedBadge: 'Previously Used',
    suggestionsHeader: 'Saved suggestions'
  },
  hindi: {
    title: 'बीमारी का निदान और क्लिनिकल नोट्स (Diagnosis & Clinical Notes)',
    provisional: 'निदान (Diagnosis)',
    provisionalPlaceholder: 'निदान दर्ज करें...',
    notes: 'क्लिनिकल नोट्स (Clinical Notes)',
    notesPlaceholder: 'विस्तृत क्लिनिकल निष्कर्ष, अवलोकन और संभावित निदान दर्ज करें...',
    examination: 'शारीरिक परीक्षण / जांच (Clinical Examination)',
    examinationPlaceholder: 'विस्तृत शारीरिक, क्लिनिकल व प्रणालीगत जांच निष्कर्ष दर्ज करें...',
    history: 'मरीज का इतिहास (Clinical / Past History)',
    historyPlaceholder: 'मरीज का पिछला मेडिकल इतिहास, पुरानी बीमारियां, सर्जरी, दवाइयों का इतिहास दर्ज करें...',
    developmentHistory: 'विकास का इतिहास (Development History)',
    developmentPlaceholder: 'विकासात्मक मील के पत्थर और इतिहास दर्ज करें...',
    frequentBadge: 'अक्सर',
    previouslyUsedBadge: 'पहले प्रयुक्त',
    suggestionsHeader: 'पिछले सुझाव'
  }
};

export default function DiagnosisSection({
  diagnosisProvisional,
  diagnosisNotes,
  history = '',
  examination = '',
  developmentHistory = '',
  onUpdate,
  language = 'en',
  isPediatricNeurology = false,
  targetDoctorId = null,
  memoryRefreshKey = 0,
}) {
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;
  const textareaRefs = useRef({});
  const pendingSelectionRef = useRef(null);
  const [clinicalMemory, setClinicalMemory] = useState({
    diagnosisProvisional: [],
    diagnosisNotes: [],
    examination: [],
    history: [],
    developmentHistory: [],
  });
  const [activeField, setActiveField] = useState(null);
  const [cursorByField, setCursorByField] = useState({});
  const [highlightedIdx, setHighlightedIdx] = useState(-1);

  useEffect(() => {
    let mounted = true;
    let getMemory;
    try { getMemory = clinicSettingsAPI?.getClinicalMemory; } catch { getMemory = null; }
    if (typeof getMemory !== 'function') return () => { mounted = false; };

    getMemory(targetDoctorId ? { doctorId: targetDoctorId } : {})
      .then((res) => {
        if (!mounted) return;
        const payload = res?.data?.diagnosisProvisional ? res.data : (res?.data?.data || res?.data || {});
        setClinicalMemory({
          diagnosisProvisional: Array.isArray(payload.diagnosisProvisional) ? payload.diagnosisProvisional : [],
          diagnosisNotes: Array.isArray(payload.diagnosisNotes) ? payload.diagnosisNotes : [],
          examination: Array.isArray(payload.examination) ? payload.examination : [],
          history: Array.isArray(payload.history) ? payload.history : [],
          developmentHistory: Array.isArray(payload.developmentHistory) ? payload.developmentHistory : [],
        });
      })
      .catch((err) => {
        console.warn('Failed to fetch clinical memory (non-blocking):', err?.message || err);
      });
    return () => { mounted = false; };
  }, [targetDoctorId, memoryRefreshKey]);

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    if (!pending) return;
    const el = textareaRefs.current[pending.field];
    if (el) {
      pendingSelectionRef.current = null;
      if (typeof el.focus === 'function' && pending.focus) {
        el.focus();
      }
      if (typeof pending.pos === 'number') {
        try {
          el.setSelectionRange(pending.pos, pending.pos);
        } catch {
          // Ignore selection errors in non-standard environments
        }
      }
    }
  });

  const fieldValueMap = useMemo(() => ({
    diagnosisProvisional: String(diagnosisProvisional || ''),
    diagnosisNotes: String(diagnosisNotes || ''),
    examination: String(examination || ''),
    history: String(history || ''),
    developmentHistory: String(developmentHistory || ''),
  }), [diagnosisProvisional, diagnosisNotes, examination, history, developmentHistory]);

  const getFilteredSuggestions = (fieldKey) => {
    if (!MEMORY_ENABLED_FIELDS.has(fieldKey)) return [];
    const pool = clinicalMemory[fieldKey] || [];
    if (pool.length === 0) return [];
    const value = fieldValueMap[fieldKey] || '';
    const { query } = getCurrentLineInfo(value, cursorByField[fieldKey]);
    const q = query.toLowerCase();
    if (!q) return pool.slice(0, 8);
    return pool
      .map((item) => {
        const lower = String(item.text || '').toLowerCase();
        if (lower.startsWith(q)) return { item, score: 0 };
        if (lower.includes(q)) return { item, score: 1 };
        return null;
      })
      .filter(Boolean)
      .sort((a, b) => a.score - b.score || (b.item.count - a.item.count))
      .slice(0, 8)
      .map((entry) => entry.item);
  };

  const applySuggestionToCurrentLine = (fieldKey, suggestionText) => {
    const currentValue = fieldValueMap[fieldKey] || '';
    const el = textareaRefs.current[fieldKey];
    const cursorPos = el && typeof el.selectionStart === 'number' ? el.selectionStart : cursorByField[fieldKey];
    const { lineStart, lineEnd, bulletPrefix } = getCurrentLineInfo(currentValue, cursorPos);
    const before = currentValue.slice(0, lineStart);
    const after = currentValue.slice(lineEnd);
    const insertedLine = `${bulletPrefix}${suggestionText}`;
    // Always advance to a fresh next line so the next note never mixes into this line
    const nextLineStart = `\n${bulletPrefix}`;
    const nextValue = `${before}${insertedLine}${nextLineStart}${after}`;
    const nextCursor = before.length + insertedLine.length + nextLineStart.length;

    pendingSelectionRef.current = { field: fieldKey, pos: nextCursor, focus: true };
    setCursorByField((prev) => ({ ...prev, [fieldKey]: nextCursor }));
    setHighlightedIdx(-1);
    onUpdate(fieldKey, nextValue);
  };

  const handleFieldChange = (field, prevValue, e) => {
    const { value, cursor } = applyBulletChange(prevValue, e.target.value, e.target.selectionStart);
    const nextCursor = typeof cursor === 'number' ? cursor : e.target.selectionStart;
    if (typeof cursor === 'number') {
      pendingSelectionRef.current = { field, pos: cursor };
    }
    setCursorByField((prev) => ({ ...prev, [field]: nextCursor }));
    setHighlightedIdx(-1);
    if (MEMORY_ENABLED_FIELDS.has(field)) {
      setActiveField(field);
    }
    onUpdate(field, value);
  };

  const handleFieldKeyDown = (field, currentValue, e) => {
    const isMenuOpen = activeField === field && MEMORY_ENABLED_FIELDS.has(field);
    const suggestions = isMenuOpen ? getFilteredSuggestions(field) : [];

    if (isMenuOpen && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setActiveField(null);
        setHighlightedIdx(-1);
        return;
      }
      if (e.key === 'Enter' && highlightedIdx >= 0 && suggestions[highlightedIdx]) {
        e.preventDefault();
        applySuggestionToCurrentLine(field, suggestions[highlightedIdx].text);
        return;
      }
    }

    handleBulletKeyDown(e, currentValue, (nextValue, nextCursor) => {
      pendingSelectionRef.current = { field, pos: nextCursor };
      setCursorByField((prev) => ({ ...prev, [field]: nextCursor }));
      setHighlightedIdx(-1);
      onUpdate(field, nextValue);
    });
  };

  const fields = [
    {
      key: 'diagnosisProvisional',
      value: diagnosisProvisional,
      label: t.provisional,
      placeholder: t.provisionalPlaceholder,
      labelClass: 'block text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 tracking-wide mb-1',
      inputClass: 'w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 rounded-xl focus:bg-white dark:bg-gray-800 focus:ring-2 focus:ring-indigo-100 focus:border-indigo-300 transition-all resize-none text-sm placeholder-gray-400 dark:placeholder-gray-500'
    },
    {
      key: 'diagnosisNotes',
      value: diagnosisNotes,
      label: t.notes,
      placeholder: t.notesPlaceholder,
      labelClass: 'block text-[11px] font-semibold text-gray-400 tracking-wide mb-1',
      inputClass: 'w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 rounded-xl focus:bg-white dark:bg-gray-800 focus:ring-2 focus:ring-indigo-100 focus:border-indigo-300 transition-all resize-none text-sm placeholder-gray-400 dark:placeholder-gray-500'
    },
    {
      key: 'examination',
      value: examination,
      label: t.examination,
      placeholder: t.examinationPlaceholder,
      labelClass: 'block text-[11px] font-semibold text-gray-400 tracking-wide mb-1',
      inputClass: 'w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 rounded-xl focus:bg-white dark:bg-gray-800 focus:ring-2 focus:ring-indigo-100 focus:border-indigo-300 transition-all resize-none text-sm placeholder-gray-400 dark:placeholder-gray-500'
    },
    {
      key: 'history',
      value: history,
      label: t.history,
      placeholder: t.historyPlaceholder,
      labelClass: 'block text-[11px] font-semibold text-gray-400 tracking-wide mb-1',
      inputClass: 'w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 rounded-xl focus:bg-white dark:bg-gray-800 focus:ring-2 focus:ring-indigo-100 focus:border-indigo-300 transition-all resize-none text-sm placeholder-gray-400 dark:placeholder-gray-500'
    },
    ...(isPediatricNeurology
      ? [{
          key: 'developmentHistory',
          value: developmentHistory,
          label: t.developmentHistory,
          placeholder: t.developmentPlaceholder,
          labelClass: 'block text-[11px] font-semibold text-purple-600 dark:text-purple-400 tracking-wide mb-1',
          inputClass: 'w-full px-4 py-3 bg-purple-50/30 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/40 rounded-xl focus:bg-white dark:bg-gray-800 focus:ring-2 focus:ring-purple-100 focus:border-purple-300 transition-all resize-none text-sm placeholder-gray-400 dark:placeholder-gray-500'
        }]
      : [])
  ];

  const hasContent = Boolean(
    String(diagnosisProvisional || '').trim() ||
    String(diagnosisNotes || '').trim() ||
    String(history || '').trim() ||
    String(examination || '').trim() ||
    String(developmentHistory || '').trim()
  );

  return (
    <CollapsibleSection icon={Stethoscope} title={t.title} defaultOpen={true} autoOpen={hasContent}>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {fields.map((field) => {
          const suggestions = activeField === field.key ? getFilteredSuggestions(field.key) : [];
          return (
            <div key={field.key} className="relative">
              <label className={field.labelClass}>
                {field.label}
              </label>
              <textarea
                ref={(el) => { textareaRefs.current[field.key] = el; }}
                aria-label={field.label}
                value={field.value}
                onFocus={(e) => {
                  if (MEMORY_ENABLED_FIELDS.has(field.key)) {
                    setActiveField(field.key);
                    setCursorByField((prev) => ({ ...prev, [field.key]: e.target.selectionStart }));
                    setHighlightedIdx(-1);
                  }
                }}
                onClick={(e) => {
                  if (MEMORY_ENABLED_FIELDS.has(field.key)) {
                    setCursorByField((prev) => ({ ...prev, [field.key]: e.target.selectionStart }));
                  }
                }}
                onBlur={() => {
                  setTimeout(() => {
                    setActiveField((curr) => (curr === field.key ? null : curr));
                    setHighlightedIdx(-1);
                  }, 150);
                }}
                onChange={(e) => handleFieldChange(field.key, field.value, e)}
                onKeyDown={(e) => handleFieldKeyDown(field.key, field.value, e)}
                className={`${field.inputClass} max-h-32 overflow-y-auto`}
                rows={Math.min(4, Math.max(2, String(field.value || '').split('\n').length))}
                placeholder={field.placeholder}
              />
              {activeField === field.key && suggestions.length > 0 && (
                <ul
                  role="listbox"
                  aria-label={`${field.label} suggestions`}
                  className="absolute left-0 right-0 top-full mt-1 z-40 max-h-52 overflow-y-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg divide-y divide-gray-100 dark:divide-gray-800"
                >
                  <li className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30 flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>{t.suggestionsHeader}</span>
                  </li>
                  {suggestions.map((item, idx) => {
                    const isActive = idx === highlightedIdx;
                    return (
                      <li key={`${field.key}-${item.text}`} role="option" aria-selected={isActive}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            applySuggestionToCurrentLine(field.key, item.text);
                          }}
                          className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-indigo-50 dark:bg-indigo-900/50'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-800'
                          }`}
                        >
                          <span className="text-gray-800 dark:text-gray-100 truncate">{item.text}</span>
                          <span
                            className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                              item.frequent
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            }`}
                          >
                            {item.frequent ? `${t.frequentBadge} · ${item.count}×` : t.previouslyUsedBadge}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </CollapsibleSection>
  );
}

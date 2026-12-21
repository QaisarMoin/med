import React, { useLayoutEffect, useRef } from 'react';
import { Calendar, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDateIST, toISTDateString } from '../../utils/date.util';
import {
  applyBulletChange,
  formatTextWithBullets,
  handleBulletKeyDown,
  stripLeadingBullet
} from '../../utils/bulletText.util';
import CollapsibleSection from '../common/CollapsibleSection';

// Added by Qaisar Moin: Hindi Translations for Doctor Advice
const TRANSLATIONS = {
  en: {
    title: 'Doctor Advice & Follow-up',
    advice: 'Doctor Advice',
    advicePlaceholder: 'Enter comprehensive advice for the patient including lifestyle modifications, precautions, and self-care measures...',
    followUpTitle: 'Follow-up Instructions',
    followUpDays: 'Follow-up After',
    followUpValuePlaceholder: 'e.g., 7',
    followUpUnitPlaceholder: 'Select unit',
    unitDays: 'Days',
    unitWeeks: 'Weeks',
    unitMonths: 'Months',
    legacyFollowUpPrefix: 'Legacy follow-up:',
    scheduledOnPrefix: 'Scheduled on:',
    followUpInstructions: 'Follow-up Instructions',
    followUpPlaceholder: 'e.g., Review test reports, Assess improvement',
    quickTemplates: 'Quick Advice Templates',
    delete: 'Delete',
    discontinue: 'Discontinue',
    restore: 'Restore',
    clear: 'Clear',
    alreadyAdded: 'This advice template is already added!',
    noteRemoved: 'Advice note removed',
    templates: [
      {
        title: 'General Care',
        template: 'Take adequate rest. Maintain proper hydration. Eat balanced meals. Avoid strenuous activities until recovery.'
      },
      {
        title: 'Fever Management',
        template: 'Monitor temperature every 4 hours. Take sponge bath for high temperature. Increase fluid intake. Watch for danger signs.'
      },
      {
        title: 'Post-Procedure Care',
        template: 'Keep the area clean and dry. Watch for signs of infection. Take prescribed medications regularly. Follow up as scheduled.'
      },
      {
        title: 'Lifestyle Changes',
        template: 'Exercise regularly for 30 minutes daily. Follow a healthy diet rich in fruits and vegetables. Get adequate sleep of 7-8 hours.'
      }
    ]
  },
  hindi: {
    title: 'डॉक्टर की सलाह और फॉलो-अप (Doctor Advice & Follow-up)',
    advice: 'डॉक्टर की सलाह (Doctor Advice)',
    advicePlaceholder: 'मरीज के लिए विस्तृत सलाह दर्ज करें जिसमें जीवनशैली में बदलाव, सावधानियां और स्वयं की देखभाल शामिल हो...',
    followUpTitle: 'फॉलो-अप के निर्देश (Follow-up Instructions)',
    followUpDays: 'फॉलो-अप कितने समय बाद?',
    followUpValuePlaceholder: 'जैसे: 7',
    followUpUnitPlaceholder: 'इकाई चुनें',
    unitDays: 'दिन (Days)',
    unitWeeks: 'सप्ताह (Weeks)',
    unitMonths: 'माह (Months)',
    legacyFollowUpPrefix: 'पुराना फॉलो-अप:',
    scheduledOnPrefix: 'निर्धारित तिथि:',
    followUpInstructions: 'फॉलो-अप में क्या करना है?',
    followUpPlaceholder: 'जैसे: टेस्ट रिपोर्ट दिखाएं, सुधार का आकलन करें',
    quickTemplates: 'तुरंत सलाह टेम्पलेट (Quick Advice Templates)',
    delete: 'हटाएं (Delete)',
    discontinue: 'बंद करें (Discontinue)',
    restore: 'पुनर्स्थापित करें (Restore)',
    clear: 'साफ़ करें (Clear)',
    alreadyAdded: 'यह सलाह पहले से जुड़ी हुई है!',
    noteRemoved: 'सलाह हटा दी गई',
    templates: [
      {
        title: 'सामान्य देखभाल (General Care)',
        template: 'पर्याप्त आराम करें। शरीर में पानी की कमी न होने दें। संतुलित आहार लें। ठीक होने तक भारी काम करने से बचें।'
      },
      {
        title: 'बुखार प्रबंधन (Fever Management)',
        template: 'हर 4 घंटे में तापमान जांचें। तेज बुखार में स्पंज बाथ लें। तरल पदार्थ ज्यादा लें। खतरे के संकेतों पर नजर रखें।'
      },
      {
        title: 'प्रक्रिया के बाद की देखभाल (Post Procedure)',
        template: 'जगह को साफ और सूखा रखें। संक्रमण (इन्फेक्शन) के संकेतों पर नजर रखें। नियमित रूप से बताई गई दवा लें।'
      },
      {
        title: 'जीवनशैली में बदलाव (Lifestyle Changes)',
        template: 'रोज 30 मिनट व्यायाम करें। फल और सब्जियों से भरपूर स्वस्थ आहार लें। 7-8 घंटे की पर्याप्त नींद लें।'
      }
    ]
  }
};

export default function DoctorAdviceSection({
  advice = [],
  followUpDays,
  followUpValue = null,
  followUpUnit = null,
  followUpDate = null,
  followUpInstructions,
  followUpStatus = 'ACTIVE',
  followUpIsSaved = false,
  initialSnapshot = null,
  onUpdate,
  language = 'en'
}) {
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;
  const textareaRefs = useRef({});
  const pendingSelectionRef = useRef(null);

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    if (!pending) return;
    const el = textareaRefs.current[pending.index];
    if (el) {
      pendingSelectionRef.current = null;
      if (pending.focus && document.activeElement !== el) {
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

  const safeAdvice = Array.isArray(advice)
    ? advice
    : (typeof advice === 'string' && advice.trim()
        ? [{ id: 'adv_init_0', text: advice, status: 'ACTIVE', isSaved: false }]
        : []);

  const isItemSaved = (adv) => {
    if (adv?.isSaved === true) return true;
    if (initialSnapshot?.doctorAdvice && Array.isArray(initialSnapshot.doctorAdvice)) {
      return initialSnapshot.doctorAdvice.some(
        snap => snap.id === adv.id || (snap.text && adv.text && snap.text.trim() === adv.text.trim())
      );
    }
    return false;
  };

  const handleAdviceChange = (index, field, value) => {
    const newAdvice = [...safeAdvice];
    newAdvice[index] = { ...newAdvice[index], [field]: value };
    onUpdate('doctorAdvice', newAdvice);
  };

  const handleAdviceTextChange = (index, e) => {
    const prevValue = safeAdvice[index]?.text || '';
    const { value, cursor } = applyBulletChange(prevValue, e.target.value, e.target.selectionStart);
    if (typeof cursor === 'number') {
      pendingSelectionRef.current = { index, pos: cursor, focus: false };
    }
    handleAdviceChange(index, 'text', value);
  };

  const handleAdviceKeyDown = (index, e) => {
    const currentValue = safeAdvice[index]?.text || '';
    handleBulletKeyDown(e, currentValue, (nextValue, nextCursor) => {
      pendingSelectionRef.current = { index, pos: nextCursor, focus: false };
      handleAdviceChange(index, 'text', nextValue);
    });
  };

  const handleEmptyAdviceChange = (e) => {
    const { value, cursor } = applyBulletChange('', e.target.value, e.target.selectionStart);
    pendingSelectionRef.current = {
      index: 0,
      pos: typeof cursor === 'number' ? cursor : e.target.selectionStart,
      focus: true
    };
    onUpdate('doctorAdvice', [{ id: `adv_${Date.now()}`, text: value, status: 'ACTIVE', isSaved: false }]);
  };

  const handleEmptyAdviceKeyDown = (e) => {
    handleBulletKeyDown(e, '', (nextValue, nextCursor) => {
      pendingSelectionRef.current = { index: 0, pos: nextCursor, focus: true };
      onUpdate('doctorAdvice', [{ id: `adv_${Date.now()}`, text: nextValue, status: 'ACTIVE', isSaved: false }]);
    });
  };

  const handleDeleteAdvice = (index) => {
    const newAdvice = safeAdvice.filter((_, i) => i !== index);
    onUpdate('doctorAdvice', newAdvice);
    toast.success(t.noteRemoved);
  };

  const handleToggleDiscontinue = (index) => {
    const newAdvice = [...safeAdvice];
    const isCancelled = newAdvice[index].status === 'CANCELLED';
    newAdvice[index] = {
      ...newAdvice[index],
      status: isCancelled ? 'ACTIVE' : 'CANCELLED'
    };
    onUpdate('doctorAdvice', newAdvice);
  };

  const handleTemplateClick = (templateText) => {
    const cleanTemplate = stripLeadingBullet(templateText).trim().toLowerCase();
    const isAlreadyPresent = safeAdvice.some(
      a => a.status !== 'CANCELLED' && a.text && stripLeadingBullet(a.text).trim().toLowerCase() === cleanTemplate
    );
    if (isAlreadyPresent) {
      toast.error(t.alreadyAdded);
      return;
    }

    const bulletTemplate = formatTextWithBullets(templateText);
    const newAdvice = [...safeAdvice];
    if (
      newAdvice.length > 0 &&
      newAdvice[newAdvice.length - 1].status === 'ACTIVE' &&
      !stripLeadingBullet(newAdvice[newAdvice.length - 1].text || '').trim()
    ) {
      newAdvice[newAdvice.length - 1] = {
        ...newAdvice[newAdvice.length - 1],
        text: bulletTemplate,
        isSaved: false
      };
    } else {
      newAdvice.push({ id: `adv_${Date.now()}`, text: bulletTemplate, status: 'ACTIVE', isSaved: false });
    }
    onUpdate('doctorAdvice', newAdvice);
  };

  const normalizedFollowUp = followUpDays !== undefined && followUpDays !== null ? String(followUpDays).trim() : '0';
  const hasStructuredFollowUp = Number(followUpValue) > 0 && Boolean(followUpUnit);
  const hasLegacyFollowUp = !hasStructuredFollowUp && normalizedFollowUp !== '' && normalizedFollowUp !== '0';
  const hasNonZeroFollowUp = hasStructuredFollowUp || hasLegacyFollowUp;
  const isFollowUpSaved = followUpIsSaved || Boolean(
    initialSnapshot?.followUpInstructions ||
    (Number(initialSnapshot?.followUpValue) > 0 && initialSnapshot?.followUpUnit) ||
    (initialSnapshot?.followUpDays !== undefined && initialSnapshot?.followUpDays !== null && String(initialSnapshot.followUpDays).trim() !== '' && String(initialSnapshot.followUpDays).trim() !== '0')
  );
  const formattedScheduledDate = (() => {
    if (!followUpDate) return null;
    try {
      const str = toISTDateString(followUpDate);
      return str ? formatDateIST(str, 'DD MMM YYYY', null) : null;
    } catch {
      return null;
    }
  })();

  const hasContent = Boolean(
    safeAdvice.length > 0 ||
    hasNonZeroFollowUp ||
    String(followUpInstructions || '').trim()
  );

  return (
    <CollapsibleSection icon={Calendar} title={t.title} defaultOpen={hasContent} autoOpen={hasContent}>
      <div className="space-y-6">
        {/* Doctor Advice - Seamless Text Area Look */}
        <div>
          <label className="block text-[11px] font-semibold text-gray-400 tracking-wide mb-1">
            {t.advice}
          </label>
          <div className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 rounded-xl focus-within:bg-white dark:focus-within:bg-gray-800 focus-within:ring-2 focus-within:ring-indigo-100 focus-within:border-indigo-300 transition-all min-h-[120px] max-h-40 overflow-y-auto cursor-text"
               onClick={(e) => {
                 if (e.target === e.currentTarget && safeAdvice.length > 0) {
                   // Focus the last textarea if clicked on empty space
                   const textareas = e.currentTarget.getElementsByTagName('textarea');
                   if (textareas.length) textareas[textareas.length - 1].focus();
                 }
               }}
          >
            {safeAdvice.map((adv, index) => {
              const isCancelled = adv.status === 'CANCELLED';
              const saved = isItemSaved(adv);
              return (
                <div key={adv.id || index} className="group relative mb-3 last:mb-0 pb-2 border-b border-gray-100 dark:border-gray-800 last:border-b-0">
                  {isCancelled ? (
                    <span className="text-sm text-gray-500 line-through decoration-red-500 whitespace-pre-wrap px-1 block py-1">
                      {adv.text || '(Empty)'}
                    </span>
                  ) : (
                    <textarea
                      ref={(el) => { textareaRefs.current[index] = el; }}
                      value={adv.text}
                      onChange={(e) => handleAdviceTextChange(index, e)}
                      onKeyDown={(e) => handleAdviceKeyDown(index, e)}
                      className="w-full bg-transparent border-none focus:ring-0 resize-none p-0 text-sm text-gray-900 dark:text-gray-100 m-0 max-h-32 overflow-y-auto"
                      rows={Math.min(4, Math.max(2, (adv.text || '').split('\n').length))}
                      placeholder={index === 0 ? t.advicePlaceholder : "Continue typing..."}
                    />
                  )}
                  <div className="flex justify-end mt-1 opacity-80 group-hover:opacity-100 transition-opacity">
                    {saved ? (
                      <button
                        type="button"
                        onClick={() => handleToggleDiscontinue(index)}
                        className={`text-[9px] font-bold px-2.5 py-1 rounded transition-colors ${
                          isCancelled 
                            ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300' 
                            : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-red-100 hover:text-red-600'
                        }`}
                      >
                        {isCancelled ? t.restore : t.discontinue}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteAdvice(index)}
                        className="flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
                        title="Delete unsaved advice"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{t.delete}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            
            {safeAdvice.length === 0 && (
               <textarea
                 value=""
                 onChange={handleEmptyAdviceChange}
                 onKeyDown={handleEmptyAdviceKeyDown}
                 className="w-full bg-transparent border-none focus:ring-0 resize-none p-0 text-sm text-gray-900 dark:text-gray-100 m-0"
                 rows={3}
                 placeholder={t.advicePlaceholder}
               />
            )}
          </div>
        </div>

        {/* Follow-up Section */}
        <div className={`border rounded-xl p-4 transition-all ${followUpStatus === 'CANCELLED' ? 'bg-red-50/20 border-red-100 opacity-70' : 'bg-orange-50/50 border-orange-100'}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <Calendar className={`w-4 h-4 ${followUpStatus === 'CANCELLED' ? 'text-red-500' : 'text-orange-600'}`} />
              <h4 className={`text-xs font-black uppercase tracking-widest ${followUpStatus === 'CANCELLED' ? 'text-red-700' : 'text-orange-800'}`}>
                {t.followUpTitle}
              </h4>
            </div>
            {isFollowUpSaved ? (
              (hasNonZeroFollowUp || followUpInstructions) && (
                <button
                  onClick={() => onUpdate('followUpStatus', followUpStatus === 'ACTIVE' ? 'CANCELLED' : 'ACTIVE')}
                  className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    followUpStatus === 'CANCELLED' 
                      ? 'bg-red-100 text-red-600 border border-red-200' 
                      : 'text-gray-400 hover:text-red-500 hover:bg-red-50'
                  } transition-colors uppercase tracking-wider`}
                >
                  {followUpStatus === 'CANCELLED' ? t.restore : t.discontinue}
                </button>
              )
            ) : (
              (followUpInstructions || hasNonZeroFollowUp) && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdate('followUpInstructions', '');
                    onUpdate('followUpValue', null);
                    onUpdate('followUpUnit', null);
                    onUpdate('followUpDays', '0');
                  }}
                  className="text-[10px] font-bold px-2 py-0.5 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors uppercase tracking-wider"
                >
                  {t.clear}
                </button>
              )
            )}
          </div>

          <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4 items-start">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-orange-600 tracking-wide mb-1">
                {t.followUpDays}
              </label>
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="number"
                  min="1"
                  max="3650"
                  aria-label="Follow-up Value"
                  value={followUpValue ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      onUpdate('followUpValue', null);
                      return;
                    }
                    const parsed = parseInt(raw, 10);
                    if (!Number.isNaN(parsed) && parsed > 0) {
                      onUpdate('followUpValue', parsed);
                      if (!followUpUnit) {
                        onUpdate('followUpUnit', 'days');
                      }
                    }
                  }}
                  placeholder={t.followUpValuePlaceholder}
                  disabled={followUpStatus === 'CANCELLED'}
                  className={`w-24 shrink-0 px-3 py-2 bg-white dark:bg-gray-800 border rounded-lg text-sm transition-all placeholder-orange-300
                    ${followUpStatus === 'CANCELLED'
                      ? 'border-red-200 text-gray-500 cursor-not-allowed opacity-70'
                      : 'border-orange-200 focus:ring-2 focus:ring-orange-200 focus:border-orange-400 text-orange-900 dark:text-orange-100'}
                  `}
                />
                <select
                  aria-label="Follow-up Unit"
                  value={followUpUnit || ''}
                  onChange={(e) => onUpdate('followUpUnit', e.target.value || null)}
                  disabled={followUpStatus === 'CANCELLED'}
                  className={`flex-1 min-w-0 w-full px-3 py-2 bg-white dark:bg-gray-800 border rounded-lg text-sm transition-all
                    ${followUpStatus === 'CANCELLED'
                      ? 'border-red-200 text-gray-500 cursor-not-allowed opacity-70'
                      : 'border-orange-200 focus:ring-2 focus:ring-orange-200 focus:border-orange-400 text-orange-900 dark:text-orange-100'}
                  `}
                >
                  <option value="">{t.followUpUnitPlaceholder}</option>
                  <option value="days">{t.unitDays}</option>
                  <option value="weeks">{t.unitWeeks}</option>
                  <option value="months">{t.unitMonths}</option>
                </select>
              </div>
              {hasLegacyFollowUp && (
                <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  {t.legacyFollowUpPrefix} <span className="font-semibold">{normalizedFollowUp}</span>
                </p>
              )}
              {hasStructuredFollowUp && formattedScheduledDate && (
                <p className="mt-1.5 text-[11px] font-medium text-orange-700 dark:text-orange-300">
                  {t.scheduledOnPrefix} <span className="font-semibold">{formattedScheduledDate}</span>
                </p>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-orange-600 tracking-wide mb-1">
                {t.followUpInstructions}
              </label>
              <input
                type="text"
                value={followUpInstructions}
                onChange={(e) => onUpdate('followUpInstructions', e.target.value)}
                placeholder={t.followUpPlaceholder}
                disabled={followUpStatus === 'CANCELLED'}
                className={`w-full px-3 py-2 bg-white dark:bg-gray-800 border rounded-lg text-sm transition-all placeholder-orange-300
                  ${followUpStatus === 'CANCELLED' 
                    ? 'border-red-200 text-gray-500 line-through cursor-not-allowed opacity-70' 
                    : 'border-orange-200 focus:ring-2 focus:ring-orange-200 focus:border-orange-400 text-orange-900'}
                `}
              />
            </div>
          </div>
        </div>

        {/* Common Advice Templates */}
        <div>
          <label className="block text-[11px] font-semibold text-gray-400 tracking-wide mb-1">
            {t.quickTemplates}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {t.templates.map((template) => (
              <button
                key={template.title}
                type="button"
                onClick={() => handleTemplateClick(template.template)}
                className="text-left px-4 py-3 bg-white dark:bg-gray-800 hover:bg-indigo-50 bg-indigo-50 dark:bg-indigo-900/20 border border-gray-100 dark:border-gray-700 hover:border-indigo-200 rounded-xl transition-all shadow-sm group"
              >
                <div className="text-xs font-bold text-gray-800 dark:text-gray-100 group-hover:text-indigo-700">{template.title}</div>
                <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">{template.template}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </CollapsibleSection>
  );
}

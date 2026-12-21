import React, { useState } from 'react';
import { Baby, ChevronDown, ChevronUp, Volume2, Scale, HeartHandshake, ShieldAlert, Activity, Sparkles } from 'lucide-react';

const TRANSLATIONS = {
  en: {
    sectionTitle: 'Birth History',
    optionalBadge: 'Optional',
    termStatus: 'Term / Preterm / Near term',
    selectTerm: 'Select Term',
    term: 'Term',
    preterm: 'Preterm',
    nearTerm: 'Near term',
    birthWeight: 'Birth Weight',
    birthWeightPlaceholder: 'e.g. 2.85',
    criedAfterBirth: 'Cried After Birth',
    nicuStay: 'NICU Stay — Days',
    nicuStayPlaceholder: '0 or leave empty if none',
    ventSupport: 'Vent Support',
    ventDays: 'Ventilator Days',
    ventDaysPlaceholder: 'e.g. 3',
    neonatalSeizures: 'Neonatal Seizures',
    hypoglycemia: 'Hypoglycemia',
    other: 'Other Birth Details',
    otherPlaceholder: 'Any other perinatal/birth complications, APGAR, mode of delivery...',
    yes: 'Yes',
    no: 'No',
    voiceBadge: 'Voice'
  },
  hi: {
    sectionTitle: 'जन्म का इतिहास (Birth History)',
    optionalBadge: 'वैकल्पिक',
    termStatus: 'डिलीवरी का समय (Term / Preterm)',
    selectTerm: 'चुनें',
    term: 'टर्म (Term)',
    preterm: 'प्री-टर्म (Preterm)',
    nearTerm: 'नियर टर्म (Near term)',
    birthWeight: 'जन्म के समय वजन (Birth Weight)',
    birthWeightPlaceholder: 'उदा. 2.85',
    criedAfterBirth: 'जन्म के तुरंत बाद रोया? (Cried)',
    nicuStay: 'एनआईसीयू (NICU) में रहे — दिन',
    nicuStayPlaceholder: '0 या खाली छोड़ें',
    ventSupport: 'वेंटिलेटर सपोर्ट (Vent Support)',
    ventDays: 'वेंटिलेटर पर कितने दिन?',
    ventDaysPlaceholder: 'उदा. 3',
    neonatalSeizures: 'जन्म के बाद दौरे / झटके (Seizures)',
    hypoglycemia: 'हाइपोग्लाइसीमिया (Hypoglycemia)',
    other: 'अन्य विवरण (Other Details)',
    otherPlaceholder: 'कोई अन्य जन्म संबंधी जानकारी, डिलीवरी का प्रकार आदि...',
    yes: 'हाँ (Yes)',
    no: 'नहीं (No)',
    voiceBadge: 'वॉइस से'
  }
};

export default function BirthHistorySection({
  birthHistory = {},
  onChange,
  voiceFilledFields = {},
  language = 'en'
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;

  const data = birthHistory || {};

  const handleFieldChange = (field, value) => {
    onChange('birth_history', {
      ...data,
      [field]: value
    });
  };

  const renderVoiceIndicator = (fieldName) => {
    if (!voiceFilledFields[`birth_${fieldName}`] && !voiceFilledFields[fieldName]) return null;
    return (
      <span className="ml-2 inline-flex items-center text-[10px] text-blue-600 dark:text-blue-400 font-medium">
        <Volume2 className="w-3 h-3 mr-0.5" />
        {t.voiceBadge}
      </span>
    );
  };

  return (
    <div className="mb-6 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 bg-gradient-to-b from-indigo-50/30 to-transparent dark:from-indigo-950/20 dark:to-transparent overflow-hidden transition-all">
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-indigo-50/50 dark:hover:bg-indigo-900/20 transition-colors"
      >
        <div className="flex items-center space-x-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 dark:bg-indigo-400/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Baby className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold text-gray-800 dark:text-gray-100 tracking-wider uppercase">
              {t.sectionTitle}
            </h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-medium">
              Pediatric Neurology
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-400 font-medium hidden sm:inline">
            {t.optionalBadge}
          </span>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-gray-500 dark:text-gray-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-500 dark:text-gray-400" />
          )}
        </div>
      </button>

      {/* Expanded Form Fields */}
      {isExpanded && (
        <div className="p-4 pt-2 space-y-4 border-t border-indigo-100/60 dark:border-indigo-900/30">
          
          {/* Row 1: Term Status & Birth Weight */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* 1. Term Status */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {t.termStatus}
                {renderVoiceIndicator('term_status')}
              </label>
              <div className="relative">
                <select
                  value={data.term_status || ''}
                  onChange={(e) => handleFieldChange('term_status', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800 appearance-none pr-8"
                >
                  <option value="">{t.selectTerm}</option>
                  <option value="Term">{t.term}</option>
                  <option value="Preterm">{t.preterm}</option>
                  <option value="Near term">{t.nearTerm}</option>
                </select>
                <div className="absolute right-3 top-[10px] pointer-events-none">
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                </div>
              </div>
            </div>

            {/* 2. Birth Weight */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {t.birthWeight}
                {renderVoiceIndicator('birth_weight')}
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0.3"
                  max="10"
                  value={data.birth_weight || ''}
                  onChange={(e) => handleFieldChange('birth_weight', e.target.value)}
                  placeholder={t.birthWeightPlaceholder}
                  className="w-full pl-3 pr-10 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800"
                />
                <div className="absolute right-3 top-[9px] pointer-events-none">
                  <span className="text-xs font-bold text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">
                    kg
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Cried after birth & NICU stay */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* 3. Cried after birth Toggle */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                {t.criedAfterBirth}
                {renderVoiceIndicator('cried_after_birth')}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFieldChange('cried_after_birth', true)}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    data.cried_after_birth === true
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  }`}
                >
                  {t.yes}
                </button>
                <button
                  type="button"
                  onClick={() => handleFieldChange('cried_after_birth', false)}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    data.cried_after_birth === false
                      ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  }`}
                >
                  {t.no}
                </button>
                {data.cried_after_birth !== null && data.cried_after_birth !== undefined && (
                  <button
                    type="button"
                    onClick={() => handleFieldChange('cried_after_birth', null)}
                    className="text-[11px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 px-1.5 py-1"
                    title="Clear"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* 4. NICU stay — days */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {t.nicuStay}
                {renderVoiceIndicator('nicu_stay')}
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="365"
                  value={data.nicu_stay ?? ''}
                  onChange={(e) => handleFieldChange('nicu_stay', e.target.value)}
                  placeholder={t.nicuStayPlaceholder}
                  className="w-full pl-3 pr-14 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800"
                />
                <div className="absolute right-3 top-[9px] pointer-events-none">
                  <span className="text-xs font-medium text-gray-400 dark:text-gray-500">
                    days
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Row 3: Vent support (Toggle + conditional days input) */}
          <div className="p-3 rounded-xl bg-white/70 dark:bg-gray-800/70 border border-gray-200/80 dark:border-gray-700/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                {t.ventSupport}
                {renderVoiceIndicator('vent_support')}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFieldChange('vent_support', true)}
                  className={`py-1.5 px-4 rounded-lg text-xs font-semibold border transition-all ${
                    data.vent_support === true
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {t.yes}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChange('birth_history', {
                      ...data,
                      vent_support: false,
                      vent_days: ''
                    });
                  }}
                  className={`py-1.5 px-4 rounded-lg text-xs font-semibold border transition-all ${
                    data.vent_support === false
                      ? 'bg-gray-600 border-gray-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {t.no}
                </button>
                {data.vent_support !== null && data.vent_support !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('birth_history', {
                        ...data,
                        vent_support: null,
                        vent_days: ''
                      });
                    }}
                    className="text-[11px] text-gray-400 hover:text-gray-600 px-1.5"
                    title="Clear"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Conditional Vent Days Input when Yes is selected */}
            {data.vent_support === true && (
              <div className="pt-2 border-t border-gray-100 dark:border-gray-700/60 flex items-center gap-3">
                <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                  ↳ {t.ventDays}:
                  {renderVoiceIndicator('vent_days')}
                </span>
                <div className="relative flex-1 max-w-[160px]">
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={data.vent_days ?? ''}
                    onChange={(e) => handleFieldChange('vent_days', e.target.value)}
                    placeholder={t.ventDaysPlaceholder}
                    className="w-full pl-3 pr-12 py-1.5 text-xs border border-indigo-200 dark:border-indigo-800 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800"
                  />
                  <span className="absolute right-2.5 top-[6px] text-[10px] text-gray-400 font-medium pointer-events-none">
                    days
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Row 4: Neonatal Seizures & Hypoglycemia */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* 6. Neonatal Seizures */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                {t.neonatalSeizures}
                {renderVoiceIndicator('neonatal_seizures')}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFieldChange('neonatal_seizures', true)}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    data.neonatal_seizures === true
                      ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {t.yes}
                </button>
                <button
                  type="button"
                  onClick={() => handleFieldChange('neonatal_seizures', false)}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    data.neonatal_seizures === false
                      ? 'bg-gray-600 border-gray-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {t.no}
                </button>
                {data.neonatal_seizures !== null && data.neonatal_seizures !== undefined && (
                  <button
                    type="button"
                    onClick={() => handleFieldChange('neonatal_seizures', null)}
                    className="text-[11px] text-gray-400 hover:text-gray-600 px-1.5"
                    title="Clear"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* 7. Hypoglycemia */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                {t.hypoglycemia}
                {renderVoiceIndicator('hypoglycemia')}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFieldChange('hypoglycemia', true)}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    data.hypoglycemia === true
                      ? 'bg-amber-600 border-amber-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {t.yes}
                </button>
                <button
                  type="button"
                  onClick={() => handleFieldChange('hypoglycemia', false)}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    data.hypoglycemia === false
                      ? 'bg-gray-600 border-gray-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {t.no}
                </button>
                {data.hypoglycemia !== null && data.hypoglycemia !== undefined && (
                  <button
                    type="button"
                    onClick={() => handleFieldChange('hypoglycemia', null)}
                    className="text-[11px] text-gray-400 hover:text-gray-600 px-1.5"
                    title="Clear"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Row 5: 8. Other Free Text */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
              {t.other}
              {renderVoiceIndicator('other')}
            </label>
            <input
              type="text"
              value={data.other || ''}
              onChange={(e) => handleFieldChange('other', e.target.value)}
              placeholder={t.otherPlaceholder}
              className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-800"
            />
          </div>

        </div>
      )}
    </div>
  );
}

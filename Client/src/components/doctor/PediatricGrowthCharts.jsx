import React, { useState } from 'react';
import { Brain, TrendingUp } from 'lucide-react';
import WHOHeadCircumferenceChart from './WHOHeadCircumferenceChart';
import CombinedHeightWeightChart from './CombinedHeightWeightChart';

/**
 * Tabbed container for pediatric growth charts on the Doctor Consultation page.
 * Defaults to the WHO Head Circumference (0-5y) chart while letting doctors
 * switch inline to the WHO 2006 + IAP 2015 Combined Height & Weight (0-18y) chart.
 */
const PediatricGrowthCharts = ({ patient, onPatientUpdate, defaultExpanded = true }) => {
  const [activeTab, setActiveTab] = useState('hc');

  return (
    <div className="space-y-2.5">
      <div
        role="tablist"
        aria-label="Pediatric Growth Charts"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800/90 border border-gray-200 dark:border-gray-700 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'hc'}
          onClick={() => setActiveTab('hc')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'hc'
              ? 'bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300 shadow-xs border border-indigo-100 dark:border-indigo-800'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <Brain className="w-3.5 h-3.5" />
          <span>Head Circumference (0–5y)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'hw'}
          onClick={() => setActiveTab('hw')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'hw'
              ? 'bg-white dark:bg-gray-900 text-teal-700 dark:text-teal-300 shadow-xs border border-teal-100 dark:border-teal-800'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Height &amp; Weight (0–18y)</span>
        </button>
      </div>

      {activeTab === 'hc' ? (
        <WHOHeadCircumferenceChart
          patient={patient}
          onPatientUpdate={onPatientUpdate}
          defaultExpanded={defaultExpanded}
        />
      ) : (
        <CombinedHeightWeightChart
          patient={patient}
          onPatientUpdate={onPatientUpdate}
          defaultExpanded={defaultExpanded}
        />
      )}
    </div>
  );
};

export default PediatricGrowthCharts;


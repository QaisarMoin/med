import React from 'react';

/**
 * Primary horizontal tab navigation for the unified Settings module.
 * Supports keyboard navigation (Left/Right arrows) and accessible ARIA tab semantics.
 */
export default function SettingsNavigation({ tabs = [], activeTab, onSelectTab }) {
  const handleKeyDown = (e, idx) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = tabs[(idx + 1) % tabs.length];
      if (next) onSelectTab(next.key);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
      if (prev) onSelectTab(prev.key);
    }
  };

  return (
    <div
      className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700 p-1 shadow-xs overflow-x-auto scrollbar-hide"
      role="tablist"
      aria-label="Settings sections"
    >
      <div className="flex items-center gap-1 min-w-max sm:min-w-0">
        {tabs.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`settings-tab-${tab.key}`}
              aria-selected={isActive}
              aria-controls={`settings-panel-${tab.key}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onSelectTab(tab.key)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${isActive
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700/60'
                }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-gray-400 dark:text-gray-400'}`} />
              <span>{tab.label}</span>
              {tab.dirty && (
                <span
                  className={`w-2 h-2 rounded-full ${isActive ? 'bg-amber-300' : 'bg-amber-500'}`}
                  title="Unsaved changes in this tab"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

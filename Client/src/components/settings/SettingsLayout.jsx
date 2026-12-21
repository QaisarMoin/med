import React from 'react';
import SettingsHeader from './SettingsHeader';
import SettingsNavigation from './SettingsNavigation';

export default function SettingsLayout({
  tabs,
  activeTab,
  onSelectTab,
  language,
  onLanguageChange,
  hasUnsavedChanges,
  children,
}) {
  return (
    <div className="max-w-7xl mx-auto w-full space-y-3 pb-6">
      <SettingsHeader
        language={language}
        onLanguageChange={onLanguageChange}
        hasUnsavedChanges={hasUnsavedChanges}
      />

      <SettingsNavigation
        tabs={tabs}
        activeTab={activeTab}
        onSelectTab={onSelectTab}
      />

      <div
        role="tabpanel"
        id={`settings-panel-${activeTab}`}
        aria-labelledby={`settings-tab-${activeTab}`}
        className="min-w-0"
      >
        {children}
      </div>
    </div>
  );
}

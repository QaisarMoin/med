import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Users, Package, Building2, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SettingsLayout from '../components/settings/SettingsLayout';
import ConfirmDialog from '../components/settings/ConfirmDialog';
import TeamAccessTab from '../components/settings/TeamAccess/TeamAccessTab';
import MedicalCatalogTab from '../components/settings/MedicalCatalog/MedicalCatalogTab';
import ClinicConfigurationTab from '../components/settings/ClinicConfiguration/ClinicConfigurationTab';
import ProfessionalProfileTab from '../components/settings/ProfessionalProfile/ProfessionalProfileTab';

const resolvePrimaryTab = (pathname = '') => {
  if (pathname.startsWith('/settings/team')) return 'team';
  if (pathname.startsWith('/settings/catalog')) return 'catalog';
  if (pathname.startsWith('/settings/clinic')) return 'clinic';
  if (pathname.startsWith('/settings/profile')) return 'profile';
  return null;
};

const Settings = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isAdmin = user?.role === 'admin';
  const [language, setLanguage] = useState('en');
  const lastTabStorageKey = useMemo(
    () => `medbrainix_last_settings_tab_${user?.id || 'guest'}`,
    [user?.id]
  );

  const [dirtyTabs, setDirtyTabs] = useState({
    team: false,
    catalog: false,
    clinic: false,
    profile: false,
  });

  const [pendingNavTab, setPendingNavTab] = useState(null);
  const activeDiscardRef = useRef(null);

  const allowedTabs = useMemo(
    () => (isAdmin ? ['team', 'catalog', 'clinic', 'profile'] : ['catalog', 'profile']),
    [isAdmin]
  );

  const primaryTabs = useMemo(() => {
    const allTabs = [
      { key: 'team', label: 'Team & Access', icon: Users, dirty: dirtyTabs.team },
      { key: 'catalog', label: 'Medical Catalog', icon: Package, dirty: dirtyTabs.catalog },
      { key: 'clinic', label: 'Clinic Configuration', icon: Building2, dirty: dirtyTabs.clinic },
      { key: 'profile', label: 'Professional Profile', icon: UserCheck, dirty: dirtyTabs.profile },
    ];
    return allTabs.filter((tab) => allowedTabs.includes(tab.key));
  }, [allowedTabs, dirtyTabs]);

  const detectedTab = resolvePrimaryTab(location.pathname);
  const defaultTab = isAdmin ? 'team' : 'catalog';

  // Persist last visited valid Settings tab per user
  useEffect(() => {
    if (!detectedTab || !allowedTabs.includes(detectedTab)) return;
    try {
      window.localStorage.setItem(lastTabStorageKey, detectedTab);
    } catch {
      // Ignore storage quota errors
    }
  }, [detectedTab, allowedTabs, lastTabStorageKey]);

  const onCatalogDirtyChange = useCallback((dirty) => {
    setDirtyTabs((prev) => (prev.catalog === dirty ? prev : { ...prev, catalog: dirty }));
  }, []);
  const onClinicDirtyChange = useCallback((dirty) => {
    setDirtyTabs((prev) => (prev.clinic === dirty ? prev : { ...prev, clinic: dirty }));
  }, []);
  const onProfileDirtyChange = useCallback((dirty) => {
    setDirtyTabs((prev) => (prev.profile === dirty ? prev : { ...prev, profile: dirty }));
  }, []);

  const registerDiscard = useCallback((fn) => {
    activeDiscardRef.current = typeof fn === 'function' ? fn : null;
  }, []);

  const hasAnyUnsavedChanges = useMemo(
    () => Object.values(dirtyTabs).some(Boolean),
    [dirtyTabs]
  );

  useEffect(() => {
    if (!hasAnyUnsavedChanges) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasAnyUnsavedChanges]);

  // Redirect bare /settings (to remembered tab or role default) or unauthorized tab access
  if (!detectedTab || !allowedTabs.includes(detectedTab)) {
    const requestedSub = String(location.state?.defaultTab || '').toLowerCase();
    if (requestedSub && allowedTabs.includes('team')) {
      const normalizedSub =
        requestedSub === 'receptionist' || requestedSub === 'receptionists'
          ? '/receptionists'
          : requestedSub === 'doctor' || requestedSub === 'doctors'
            ? '/doctors'
            : '';
      return <Navigate to={`/settings/team${normalizedSub}`} replace state={location.state} />;
    }

    let rememberedTab = null;
    try {
      rememberedTab = window.localStorage.getItem(lastTabStorageKey);
    } catch {
      rememberedTab = null;
    }

    const resolvedDefault =
      rememberedTab && allowedTabs.includes(rememberedTab) ? rememberedTab : defaultTab;
    return <Navigate to={`/settings/${resolvedDefault}`} replace state={location.state} />;
  }

  const handleSelectTab = (tabId) => {
    if (tabId === detectedTab) return;
    if (dirtyTabs[detectedTab]) {
      setPendingNavTab(tabId);
      return;
    }
    navigate(`/settings/${tabId}`);
  };

  const confirmLeaveDirtyTab = () => {
    const nextTab = pendingNavTab;
    setPendingNavTab(null);
    if (!nextTab) return;
    activeDiscardRef.current?.();
    activeDiscardRef.current = null;
    setDirtyTabs((prev) => ({ ...prev, [detectedTab]: false }));
    navigate(`/settings/${nextTab}`);
  };

  return (
    <>
      <SettingsLayout
        tabs={primaryTabs}
        activeTab={detectedTab}
        onSelectTab={handleSelectTab}
        language={language}
        onLanguageChange={setLanguage}
        hasUnsavedChanges={hasAnyUnsavedChanges}
      >
        {detectedTab === 'team' && <TeamAccessTab />}

        {detectedTab === 'catalog' && (
          <MedicalCatalogTab
            language={language}
            onDirtyChange={onCatalogDirtyChange}
          />
        )}

        {detectedTab === 'clinic' && (
          <ClinicConfigurationTab
            onDirtyChange={onClinicDirtyChange}
            onRegisterDiscard={registerDiscard}
          />
        )}

        {detectedTab === 'profile' && (
          <ProfessionalProfileTab
            onDirtyChange={onProfileDirtyChange}
            onRegisterDiscard={registerDiscard}
          />
        )}
      </SettingsLayout>

      <ConfirmDialog
        isOpen={Boolean(pendingNavTab)}
        title="Unsaved Changes"
        message="You have unsaved changes in this section. Leave without saving?"
        confirmLabel="Discard & Switch"
        cancelLabel="Stay Here"
        variant="warning"
        onConfirm={confirmLeaveDirtyTab}
        onCancel={() => setPendingNavTab(null)}
      />
    </>
  );
};

export default Settings;

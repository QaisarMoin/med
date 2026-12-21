import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Pill, TestTubes, Building2, IndianRupee, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { billingAPI, clinicSettingsAPI } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import ServicesCatalogPanel from '../../billing/ServicesCatalogPanel';
import MedicinesTab from './MedicinesTab';
import DiagnosticTestsTab from './DiagnosticTestsTab';
import ClinicTypesTab from './ClinicTypesTab';
import PackagesTab from './PackagesTab';

const VALID_SUBTABS = ['medicines', 'tests', 'clinic-types', 'services', 'packages'];

const MedicalCatalogTab = ({ language = 'en', onDirtyChange }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { subTab } = useParams();

  const activeSubTab = VALID_SUBTABS.includes(subTab) ? subTab : 'medicines';

  const isAdmin = user?.role === 'admin';
  const canManage = isAdmin || user?.role === 'doctor';
  const canManageClinicTypes = ['admin', 'doctor', 'receptionist'].includes(user?.role);

  const [medicines, setMedicines] = useState([]);
  const [tests, setTests] = useState([]);
  const [packages, setPackages] = useState([]);
  const [servicesCount, setServicesCount] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const [clinicTypes, setClinicTypes] = useState([]);
  const [selectedTypeIds, setSelectedTypeIds] = useState([]);
  const [isLoadingTypes, setIsLoadingTypes] = useState(true);
  const [typesError, setTypesError] = useState(null);

  // Preserve search filter per secondary tab
  const [searchByTab, setSearchByTab] = useState({
    medicines: '',
    tests: '',
    'clinic-types': '',
    services: '',
    packages: '',
  });

  const setTabSearch = (tabKey) => (value) => {
    setSearchByTab((prev) => ({ ...prev, [tabKey]: value }));
  };

  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  useEffect(() => {
    onDirtyChangeRef.current?.(false);
  }, []);

  const fetchCatalogData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [medRes, testRes, pkgRes] = await Promise.all([
        clinicSettingsAPI.getMedicines(),
        clinicSettingsAPI.getTests(),
        clinicSettingsAPI.getPackages().catch(() => ({ data: [] })),
      ]);
      setMedicines(Array.isArray(medRes.data) ? medRes.data : []);
      setTests(Array.isArray(testRes.data) ? testRes.data : []);
      setPackages(Array.isArray(pkgRes.data) ? pkgRes.data : []);
    } catch {
      toast.error(language === 'hi' ? 'सेटिंग्स लोड करने में विफल' : 'Failed to load medical catalog');
    } finally {
      setIsLoading(false);
    }
  }, [language]);

  const fetchClinicTypes = useCallback(async () => {
    setIsLoadingTypes(true);
    setTypesError(null);
    try {
      const [typesRes, selectedRes] = await Promise.all([
        clinicSettingsAPI.getTypes(),
        clinicSettingsAPI.getSelectedTypes(),
      ]);
      const allTypes = Array.isArray(typesRes.data) ? typesRes.data : [];
      const selected = Array.isArray(selectedRes.data) ? selectedRes.data : [];
      setClinicTypes(allTypes);
      setSelectedTypeIds(selected);
    } catch {
      setTypesError(language === 'hi' ? 'क्लीनिक प्रकार लोड करने में त्रुटि' : 'Failed to load clinic types');
    } finally {
      setIsLoadingTypes(false);
    }
  }, [language]);

  useEffect(() => {
    fetchCatalogData();
    fetchClinicTypes();
    billingAPI
      .listServices({ active: 1 })
      .then((res) => {
        if (Array.isArray(res?.data)) setServicesCount(res.data.length);
      })
      .catch(() => { });
  }, [fetchCatalogData, fetchClinicTypes]);

  const subTabs = [
    {
      id: 'medicines',
      label: language === 'hi' ? 'दवाइयां' : 'Medicines',
      count: medicines.length,
      icon: Pill,
    },
    {
      id: 'tests',
      label: language === 'hi' ? 'डायग्नोस्टिक टेस्ट' : 'Diagnostic Tests',
      count: tests.length,
      icon: TestTubes,
    },
    {
      id: 'clinic-types',
      label: language === 'hi' ? 'क्लीनिक प्रकार' : 'Clinic Type',
      count: selectedTypeIds.length,
      icon: Building2,
    },
    {
      id: 'services',
      label: language === 'hi' ? 'सेवाएं व शुल्क' : 'Services & Pricing',
      count: servicesCount,
      icon: IndianRupee,
    },
    {
      id: 'packages',
      label: language === 'hi' ? 'कोर्स पैकेज' : 'Medicine Packages',
      count: packages.length,
      icon: Package,
    },
  ];

  return (
    <div className="flex flex-col lg:flex-row gap-4 items-start">
      {/* Left Sidebar Navigation (matches Clinic Configuration) */}
      <nav
        role="tablist"
        aria-label="Medical catalog sections"
        className="w-full lg:w-64 shrink-0 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700 p-2 shadow-xs flex lg:flex-col gap-1 overflow-x-auto scrollbar-hide lg:sticky lg:top-4"
      >
        {subTabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => navigate(`/settings/catalog/${tab.id}`)}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 lg:w-full text-left ${active
                ? 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-700/60'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50 border border-transparent'
                }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <TabIcon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400'}`} />
                <span className="truncate">{tab.label}</span>
              </span>
              {tab.count !== null && tab.count !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${active
                    ? 'bg-indigo-100/90 dark:bg-indigo-800/60 text-indigo-700 dark:text-indigo-200'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                    }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Section Content */}
      <div className="flex-1 min-w-0 w-full">
        {activeSubTab === 'medicines' && (
          <MedicinesTab
            medicines={medicines}
            isLoading={isLoading}
            canManage={canManage}
            language={language}
            onRefresh={fetchCatalogData}
            searchQuery={searchByTab.medicines}
            setSearchQuery={setTabSearch('medicines')}
          />
        )}

        {activeSubTab === 'tests' && (
          <DiagnosticTestsTab
            tests={tests}
            isLoading={isLoading}
            canManage={canManage}
            language={language}
            onRefresh={fetchCatalogData}
            searchQuery={searchByTab.tests}
            setSearchQuery={setTabSearch('tests')}
          />
        )}

        {activeSubTab === 'clinic-types' && (
          <ClinicTypesTab
            clinicTypes={clinicTypes}
            selectedTypeIds={selectedTypeIds}
            isLoading={isLoadingTypes}
            error={typesError}
            canManage={canManageClinicTypes}
            language={language}
            onRetry={fetchClinicTypes}
            onTypesSynced={(ids) => setSelectedTypeIds(ids)}
            searchQuery={searchByTab['clinic-types']}
            setSearchQuery={setTabSearch('clinic-types')}
          />
        )}

        {activeSubTab === 'services' && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 sm:p-6 shadow-sm">
            <ServicesCatalogPanel
              isAdmin={isAdmin}
              canManage={canManage}
              onCountChange={setServicesCount}
            />
          </div>
        )}

        {activeSubTab === 'packages' && (
          <PackagesTab
            packages={packages}
            medicines={medicines}
            tests={tests}
            isLoading={isLoading}
            canManage={canManage}
            language={language}
            onRefresh={fetchCatalogData}
            searchQuery={searchByTab.packages}
            setSearchQuery={setTabSearch('packages')}
          />
        )}
      </div>
    </div>
  );
};

export default MedicalCatalogTab;

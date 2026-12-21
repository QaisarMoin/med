import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2, Check, Loader2, Search, AlertCircle, HeartHandshake,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { clinicSettingsAPI } from '../../../services/api';

const idsEqual = (a = [], b = []) => {
  if (a.length !== b.length) return false;
  const sA = [...a].sort((x, y) => x - y);
  const sB = [...b].sort((x, y) => x - y);
  return sA.every((val, idx) => val === sB[idx]);
};

const ClinicTypesTab = ({
  clinicTypes = [],
  selectedTypeIds = [],
  isLoading,
  error,
  canManage,
  language = 'en',
  onRetry,
  onTypesSynced,
  searchQuery,
  setSearchQuery,
}) => {
  const [localIds, setLocalIds] = useState(selectedTypeIds);
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'

  const lastSyncedRef = useRef(selectedTypeIds);
  const desiredIdsRef = useRef(selectedTypeIds);
  const inFlightRef = useRef(false);
  const queuedFlushRef = useRef(false);
  const debounceTimerRef = useRef(null);
  const savedResetTimerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(savedResetTimerRef.current);
    };
  }, []);

  // Sync from server fetch when no local save is pending
  useEffect(() => {
    if (!inFlightRef.current && !debounceTimerRef.current) {
      setLocalIds(selectedTypeIds);
      lastSyncedRef.current = selectedTypeIds;
      desiredIdsRef.current = selectedTypeIds;
    }
  }, [selectedTypeIds]);

  const generalType = useMemo(
    () =>
      clinicTypes.find(
        (t) => t.category_key === 'general_clinic' || t.subtype_key === 'general_clinic'
      ),
    [clinicTypes]
  );

  const flushSave = useCallback(async () => {
    if (inFlightRef.current) {
      queuedFlushRef.current = true;
      return;
    }

    const targetIds = desiredIdsRef.current;
    if (idsEqual(targetIds, lastSyncedRef.current)) {
      if (mountedRef.current) setSaveStatus('idle');
      return;
    }

    inFlightRef.current = true;
    if (mountedRef.current) {
      clearTimeout(savedResetTimerRef.current);
      setSaveStatus('saving');
    }

    try {
      await clinicSettingsAPI.saveSelectedTypes(targetIds);
      lastSyncedRef.current = targetIds;
      onTypesSynced?.(targetIds);

      if (queuedFlushRef.current || !idsEqual(desiredIdsRef.current, targetIds)) {
        queuedFlushRef.current = false;
        inFlightRef.current = false;
        flushSave();
        return;
      }

      if (mountedRef.current) {
        setSaveStatus('saved');
        savedResetTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setSaveStatus('idle');
        }, 2200);
      }
    } catch (err) {
      if (!queuedFlushRef.current && idsEqual(desiredIdsRef.current, targetIds)) {
        const revertIds = lastSyncedRef.current;
        desiredIdsRef.current = revertIds;
        if (mountedRef.current) {
          setLocalIds(revertIds);
          setSaveStatus('error');
        }
        toast.error(err?.response?.data?.message || 'Failed to update clinic types. Reverted.');
      } else {
        queuedFlushRef.current = false;
        inFlightRef.current = false;
        flushSave();
        return;
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [onTypesSynced]);

  // Flush pending selection immediately if component unmounts during the 250ms batch window
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
        if (!idsEqual(desiredIdsRef.current, lastSyncedRef.current)) {
          clinicSettingsAPI.saveSelectedTypes(desiredIdsRef.current).catch(() => {});
        }
      }
    };
  }, []);

  const applyTypeSelection = (computeNext) => {
    if (!canManage) return;
    let nextIds = computeNext(desiredIdsRef.current);
    if (nextIds.length === 0 && generalType) {
      nextIds = [generalType.id];
      toast.success(
        language === 'hi'
          ? 'कम से कम एक प्रकार आवश्यक है — जनरल क्लीनिक लागू किया गया।'
          : 'At least one specialty required — fell back to General Clinic.'
      );
    }
    desiredIdsRef.current = nextIds;
    setLocalIds(nextIds);
    clearTimeout(savedResetTimerRef.current);
    setSaveStatus('saving');

    clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      flushSave();
    }, 250);
  };

  const displayedCategories = useMemo(() => {
    const groupsMap = {};
    clinicTypes.forEach((t) => {
      if (!groupsMap[t.category_key]) {
        groupsMap[t.category_key] = {
          category_key: t.category_key,
          category_label: t.category_label,
          items: [],
        };
      }
      groupsMap[t.category_key].items.push(t);
    });
    const allGroups = Object.values(groupsMap);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allGroups;

    return allGroups
      .map((cat) => {
        const catMatches = (cat.category_label || '').toLowerCase().includes(q);
        const filteredItems = catMatches
          ? cat.items
          : cat.items.filter(
              (it) =>
                (it.subtype_label || '').toLowerCase().includes(q) ||
                (it.subtype_key || '').toLowerCase().includes(q)
            );
        return { ...cat, items: filteredItems };
      })
      .filter((cat) => cat.items.length > 0);
  }, [clinicTypes, searchQuery]);

  const toggleClinicType = (typeId) => {
    applyTypeSelection((prev) =>
      prev.includes(typeId) ? prev.filter((id) => id !== typeId) : [...prev, typeId]
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'क्लीनिक प्रकार या उप-प्रकार खोजें...'
                : 'Search clinic specialties or subtypes...'
            }
            aria-label="Search clinic types"
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          {saveStatus === 'saving' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Saving...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
          {saveStatus === 'error' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 dark:border-rose-800">
              Save failed
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 font-semibold">
            {localIds.length} Selected
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {language === 'hi' ? 'क्लीनिक प्रकार लोड हो रहे हैं...' : 'Loading clinic specialties...'}
          </p>
        </div>
      ) : error ? (
        <div className="bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-2xl p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold transition-colors"
          >
            {language === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}
          </button>
        </div>
      ) : displayedCategories.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 text-center space-y-2">
          <Building2 className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            {searchQuery ? `No specialties matching "${searchQuery}"` : 'No clinic types configured.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displayedCategories.map((cat) => {
              const selectedInCat = cat.items.filter((it) => localIds.includes(it.id)).length;
              return (
                <div
                  key={cat.category_key}
                  className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700/70">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                            {cat.category_label}
                          </h4>
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {selectedInCat} of {cat.items.length} selected
                          </span>
                        </div>
                      </div>
                      {selectedInCat > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                          Active
                        </span>
                      )}
                    </div>

                    <div className="pt-3 flex flex-wrap gap-2">
                      {cat.items.map((item) => {
                        const isChecked = localIds.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={!canManage}
                            onClick={() => toggleClinicType(item.id)}
                            aria-pressed={isChecked}
                            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium transition-colors text-left ${
                              isChecked
                                ? 'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-400 dark:border-indigo-500 text-indigo-700 dark:text-indigo-200 font-semibold'
                                : 'bg-gray-50/70 dark:bg-gray-900/40 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600'
                            } ${!canManage ? 'opacity-70 cursor-not-allowed' : ''}`}
                          >
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${
                                isChecked
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span>{item.subtype_label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {canManage && cat.items.length > 1 && (
                    <div className="pt-2 border-t border-gray-100 dark:border-gray-700/60 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const allCatIds = cat.items.map((i) => i.id);
                          const allSelected = allCatIds.every((id) => localIds.includes(id));
                          applyTypeSelection((prev) =>
                            allSelected
                              ? prev.filter((id) => !allCatIds.includes(id))
                              : Array.from(new Set([...prev, ...allCatIds]))
                          );
                        }}
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {cat.items.every((i) => localIds.includes(i.id)) ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-start gap-2.5 text-xs text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-3.5">
            <HeartHandshake className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
            <p>
              {language === 'hi'
                ? 'आपका क्लीनिक प्रकार AI सहायक को सही चिकित्सा संदर्भ चुनने में मदद करता है। बदलाव अपने आप सहेजे जाते हैं।'
                : 'Selected specialties guide AI transcription and consultation defaults and save automatically when toggled.'}
            </p>
          </div>
        </>
      )}
    </div>
  );
};

export default ClinicTypesTab;

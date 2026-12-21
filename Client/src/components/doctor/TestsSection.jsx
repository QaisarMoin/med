import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Activity, Plus, X, Search, ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { clinicSettingsAPI } from '../../services/api';

const categoryMeta = {
  blood: { name: 'Blood Tests', icon: '🩸' },
  imaging: { name: 'Imaging', icon: '📷' },
  laboratory: { name: 'Laboratory', icon: '🔬' },
  cardiac: { name: 'Cardiac', icon: '❤️' },
  other: { name: 'Other', icon: '📋' }
};

// Added by Qaisar Moin: Hindi Translations for Tests Section
const TRANSLATIONS = {
  en: {
    title: 'Recommended Tests',
    availableTests: 'Available Tests',
    selectedTests: 'Selected Tests',
    noTests: 'No tests selected',
    clickToAdd: 'Click on tests above to add them',
    urgency: 'Urgency',
    routine: 'Routine',
    urgent: 'Urgent',
    stat: 'STAT',
    instructions: 'Instructions',
    instructionsPlaceholder: 'e.g., Fasting required, Early morning sample',
    alreadySelected: 'is already selected!',
    reactivated: 'Reactivated test:',
    discontinue: 'Discontinue',
    reactivate: 'Reactivate',
    searchPlaceholder: 'Search tests or type custom test name...',
    addCustomTest: 'Add Custom Test',
    browseTests: 'Show Categories & Tests',
    hideBrowseTests: 'Hide Categories & Tests',
    frequentBadge: 'Frequent',
    previouslyUsedBadge: 'Previously Used',
    catalogBadge: 'Catalog',
    frequentSuggestionsTitle: 'Frequently Used Tests',
    noMatchFound: 'No matching test found'
  },
  hindi: {
    title: 'जांच / टेस्ट (Recommended Tests)',
    availableTests: 'उपलब्ध टेस्ट (Available Tests)',
    selectedTests: 'चुने गए टेस्ट (Selected Tests)',
    noTests: 'कोई टेस्ट नहीं चुना गया',
    clickToAdd: 'टेस्ट जोड़ने के लिए ऊपर दिए गए विकल्पों पर क्लिक करें',
    urgency: 'प्राथमिकता (Urgency)',
    routine: 'सामान्य (Routine)',
    urgent: 'जरूरी (Urgent)',
    stat: 'अति आवश्यक (STAT)',
    instructions: 'निर्देश (Instructions)',
    instructionsPlaceholder: 'जैसे: खाली पेट जांच, सुबह का सैंपल',
    alreadySelected: 'पहले से चुना हुआ है!',
    reactivated: 'टेस्ट पुनः सक्रिय किया गया:',
    discontinue: 'बंद करें (Discontinue)',
    reactivate: 'पुनः चालू करें (Reactivate)',
    searchPlaceholder: 'टेस्ट खोजें या नया टेस्ट नाम लिखें...',
    addCustomTest: 'नया टेस्ट जोड़ें',
    browseTests: 'टेस्ट श्रेणियां और सूची दिखाएं',
    hideBrowseTests: 'टेस्ट श्रेणियां और सूची छिपाएं',
    frequentBadge: 'अक्सर (Frequent)',
    previouslyUsedBadge: 'पहले प्रयुक्त',
    catalogBadge: 'कैटलॉग',
    frequentSuggestionsTitle: 'अक्सर उपयोग किए जाने वाले टेस्ट',
    noMatchFound: 'कोई मिलता टेस्ट नहीं मिला'
  }
};

export default function TestsSection({
  tests,
  onUpdate,
  language = 'en',
  initialSnapshot = null,
  targetDoctorId = null,
  memoryRefreshKey = 0,
}) {
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;

  const isItemSaved = (test) => {
    if (test?.isSaved === true) return true;
    if (initialSnapshot?.testsRecommended && Array.isArray(initialSnapshot.testsRecommended)) {
      return initialSnapshot.testsRecommended.some(
        snap => snap.id === test.id || (snap.name && test.name && snap.name.trim().toLowerCase() === test.name.trim().toLowerCase())
      );
    }
    return false;
  };

  const [selectedCategory, setSelectedCategory] = useState('blood');
  const [showCategoriesAndTests, setShowCategoriesAndTests] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showTestSuggestions, setShowTestSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [memoryItems, setMemoryItems] = useState([]);
  const [dynamicCategoryMeta, setDynamicCategoryMeta] = useState(() => ({ ...categoryMeta }));
  const searchInputRef = useRef(null);

  const [groupedTests, setGroupedTests] = useState({ 
    blood: [], imaging: [], laboratory: [], cardiac: [], other: [] 
  });

  const normalizeTestKey = (val) => String(val ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

  const memoryByName = useMemo(() => {
    const map = new Map();
    for (const item of memoryItems || []) {
      const k = normalizeTestKey(item?.name);
      if (k && !map.has(k)) map.set(k, item);
    }
    return map;
  }, [memoryItems]);

  const combinedTests = useMemo(() => {
    const seenNames = new Set();
    const merged = [];

    Object.entries(groupedTests).forEach(([catKey, list]) => {
      (list || []).forEach((item) => {
        if (!item?.name) return;
        const k = normalizeTestKey(item.name);
        if (!k || seenNames.has(k)) return;
        seenNames.add(k);
        const mem = memoryByName.get(k) || null;
        const usageCount = mem?.usage_count || 0;
        const badge = usageCount >= 2 ? 'frequent' : (usageCount >= 1 ? 'previously_used' : 'catalog');
        merged.push({
          ...item,
          resolvedCategory: catKey,
          _source: mem ? 'both' : 'catalog',
          _badge: badge,
          _usageCount: usageCount,
          _lastUsedTs: mem?.last_used_date ? new Date(mem.last_used_date).getTime() : 0,
          _lastUrgency: mem?.last_urgency || 'routine',
          _lastInstructions: mem?.last_instructions || '',
        });
      });
    });

    for (const mem of memoryItems || []) {
      const k = normalizeTestKey(mem?.name);
      if (!k || seenNames.has(k)) continue;
      seenNames.add(k);
      const rawCat = String(mem.category || '').trim();
      const catKey = rawCat ? rawCat.toLowerCase() : 'other';
      const usageCount = mem.usage_count || 0;
      merged.push({
        id: `mem_${k}`,
        name: mem.name,
        category: mem.category || 'other',
        resolvedCategory: catKey,
        _source: 'memory',
        _badge: usageCount >= 2 ? 'frequent' : 'previously_used',
        _usageCount: usageCount,
        _lastUsedTs: mem.last_used_date ? new Date(mem.last_used_date).getTime() : 0,
        _lastUrgency: mem.last_urgency || 'routine',
        _lastInstructions: mem.last_instructions || '',
      });
    }

    return merged;
  }, [groupedTests, memoryItems, memoryByName]);

  const frequentSuggestions = useMemo(
    () => combinedTests
      .filter((item) => item._usageCount > 0)
      .sort((a, b) =>
        b._usageCount - a._usageCount ||
        b._lastUsedTs - a._lastUsedTs ||
        a.name.localeCompare(b.name)
      )
      .slice(0, 8),
    [combinedTests]
  );

  const matchingTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return combinedTests
      .map((item) => {
        const nameLower = item.name.trim().toLowerCase();
        const catLabel = (dynamicCategoryMeta[item.resolvedCategory]?.name || item.resolvedCategory || '').toLowerCase();
        if (nameLower.startsWith(q)) return { item, score: 0 };
        const words = nameLower.split(/[\s\-/()]+/).filter(Boolean);
        if (words.some((w) => w.startsWith(q))) return { item, score: 1 };
        if (nameLower.includes(q)) return { item, score: 2 };
        if (catLabel.includes(q)) return { item, score: 3 };
        return null;
      })
      .filter(Boolean)
      .sort((a, b) =>
        a.score - b.score ||
        ((b.item._usageCount > 0 ? 1 : 0) - (a.item._usageCount > 0 ? 1 : 0)) ||
        (b.item._usageCount - a.item._usageCount) ||
        (b.item._lastUsedTs - a.item._lastUsedTs) ||
        a.item.name.localeCompare(b.item.name)
      )
      .slice(0, 10)
      .map((entry) => entry.item);
  }, [searchQuery, combinedTests, dynamicCategoryMeta]);

  const hasExactSearchMatch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return false;
    return matchingTests.some((tItem) => tItem.name.trim().toLowerCase() === q);
  }, [searchQuery, matchingTests]);

  const dropdownItems = searchQuery.trim() ? matchingTests : frequentSuggestions;

  const getCategoryValue = (catKey) => {
    if (categoryMeta[catKey]) return catKey;
    return dynamicCategoryMeta[catKey]?.name || catKey || 'other';
  };

  const focusSearchInput = () => {
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  };

  const handleAddCustomTest = ({ refocusSearch = false } = {}) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const mem = memoryByName.get(normalizeTestKey(trimmed)) || null;
    addTest(trimmed, getCategoryValue(selectedCategory || 'other'), mem ? {
      urgency: mem.last_urgency,
      instructions: mem.last_instructions,
    } : null);
    setSearchQuery('');
    setActiveSuggestionIdx(-1);
    if (refocusSearch) focusSearchInput();
  };

  const selectTestSuggestion = (item) => {
    if (!item?.name) return;
    addTest(item.name, getCategoryValue(item.resolvedCategory), {
      urgency: item._lastUrgency,
      instructions: item._lastInstructions,
    });
    setSearchQuery('');
    setActiveSuggestionIdx(-1);
    setShowTestSuggestions(true);
    focusSearchInput();
  };

  useEffect(() => {
    const fetchTests = async () => {
      try {
        const res = await clinicSettingsAPI.getTests();
        if (res?.data) {
          const grouped = { blood: [], imaging: [], laboratory: [], cardiac: [], other: [] };
          const nextMeta = { ...categoryMeta };
          res.data.forEach(test => {
            const rawCat = String(test.category || '').trim();
            const cat = rawCat ? rawCat.toLowerCase() : 'other';
            if (!grouped[cat]) {
              grouped[cat] = [];
            }
            grouped[cat].push(test);
            if (!nextMeta[cat] && rawCat) {
              nextMeta[cat] = { name: rawCat, icon: '🧪' };
            }
          });
          setGroupedTests(grouped);
          setDynamicCategoryMeta(nextMeta);
        }
      } catch (err) {
        console.error("Failed to fetch clinic tests:", err);
      }
    };
    fetchTests();
  }, []);

  useEffect(() => {
    let mounted = true;
    let getMemory;
    try { getMemory = clinicSettingsAPI?.getTestMemory; } catch { getMemory = null; }
    if (typeof getMemory !== 'function') return () => { mounted = false; };

    getMemory(targetDoctorId ? { doctorId: targetDoctorId } : {})
      .then((res) => {
        if (!mounted) return;
        const payload = res?.data?.items ? res.data : (res?.data?.data || res?.data || {});
        const items = Array.isArray(payload?.items) ? payload.items : [];
        setMemoryItems(items);
      })
      .catch((err) => {
        console.warn('Failed to fetch test memory (non-blocking):', err?.message || err);
        if (mounted) setMemoryItems([]);
      });
    return () => { mounted = false; };
  }, [targetDoctorId, memoryRefreshKey]);

  const addTest = (testName, category, memoryDefaults = null) => {
    if (!testName) return;
    const trimmed = testName.trim().toLowerCase();
    const existingTest = tests.find(
      tItem => tItem.name && tItem.name.trim().toLowerCase() === trimmed
    );

    if (existingTest) {
      if (existingTest.status === 'CANCELLED') {
        onUpdate(tests.map(tItem => tItem.id === existingTest.id ? { ...tItem, status: 'ACTIVE' } : tItem));
        toast.success(`${t.reactivated} ${testName}`);
        return;
      }
      toast.error(`"${testName}" ${t.alreadySelected}`);
      return;
    }

    const mem = memoryDefaults || memoryByName.get(normalizeTestKey(testName)) || null;
    const defaultUrgency = mem?.urgency || mem?.last_urgency || 'routine';
    const defaultInstructions = mem?.instructions ?? mem?.last_instructions ?? '';

    const newTest = {
      id: Date.now(),
      name: testName,
      category: category,
      urgency: defaultUrgency,
      instructions: defaultInstructions,
      status: 'ACTIVE',
      isSaved: false
    };
    onUpdate([...tests, newTest]);
  };

  const handleSearchKeyDown = (e) => {
    const hasQuery = searchQuery.trim().length > 0;
    const hasCustomRow = hasQuery && !hasExactSearchMatch;
    const totalOptions = dropdownItems.length + (hasCustomRow ? 1 : 0);
    const dropdownOpen = showTestSuggestions && (hasQuery || frequentSuggestions.length > 0);

    if (e.key === 'ArrowDown' && (hasQuery || frequentSuggestions.length > 0)) {
      e.preventDefault();
      if (!dropdownOpen) {
        setShowTestSuggestions(true);
        setActiveSuggestionIdx(0);
      } else if (totalOptions > 0) {
        setActiveSuggestionIdx((prev) => (prev + 1) % totalOptions);
      }
      return;
    }
    if (e.key === 'ArrowUp' && dropdownOpen && totalOptions > 0) {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev <= 0 ? totalOptions - 1 : prev - 1));
      return;
    }
    if (e.key === 'Escape' && dropdownOpen) {
      e.preventDefault();
      setShowTestSuggestions(false);
      setActiveSuggestionIdx(-1);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (dropdownOpen && activeSuggestionIdx >= 0 && activeSuggestionIdx < dropdownItems.length) {
        selectTestSuggestion(dropdownItems[activeSuggestionIdx]);
      } else if (dropdownOpen && hasCustomRow && activeSuggestionIdx === dropdownItems.length) {
        handleAddCustomTest({ refocusSearch: true });
      } else if (hasQuery && matchingTests.length === 1 && hasExactSearchMatch) {
        selectTestSuggestion(matchingTests[0]);
      } else if (hasQuery && !hasExactSearchMatch) {
        handleAddCustomTest({ refocusSearch: true });
      } else if (hasQuery && matchingTests.length > 0) {
        selectTestSuggestion(matchingTests[0]);
      }
    }
  };

  const toggleTestStatus = (testId) => {
    onUpdate(tests.map(test => {
      if (test.id !== testId) return test;
      const nextStatus = test.status === 'CANCELLED' ? 'ACTIVE' : 'CANCELLED';
      return { ...test, status: nextStatus };
    }));
  };

  const removeTest = (testId) => {
    onUpdate(tests.filter(test => test.id !== testId));
  };

  const updateTest = (testId, field, value) => {
    onUpdate(tests.map(test => 
      test.id === testId ? { ...test, [field]: value } : test
    ));
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3 sm:p-4 shadow-sm">
      <div className="flex items-center space-x-2 mb-2.5">
        <Activity className="w-4 h-4 text-indigo-500 flex-shrink-0" />
        <h3 className="text-xs font-black tracking-widest text-gray-900 dark:text-white uppercase truncate">
          {t.title}
        </h3>
        {tests.length > 0 && (
          <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-indigo-50 text-indigo-700 dark:bg-gray-700 dark:text-gray-300 flex-shrink-0">
            {tests.length}
          </span>
        )}
      </div>

      {/* Search & Categories Toggle on one compact row */}
      <div className={`${showCategoriesAndTests || tests.length > 0 ? 'mb-3' : ''} space-y-2`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 max-w-md min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Search tests"
              value={searchQuery}
              onFocus={() => {
                setShowTestSuggestions(true);
                setActiveSuggestionIdx(-1);
              }}
              onBlur={() => setTimeout(() => {
                setShowTestSuggestions(false);
                setActiveSuggestionIdx(-1);
              }, 150)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowTestSuggestions(true);
                setActiveSuggestionIdx(-1);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={t.searchPlaceholder}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-800 dark:text-gray-200 placeholder-gray-400 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearchQuery('');
                  focusSearchInput();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Floating auto-suggest & search results dropdown (mirrors Medicines memory UX) */}
            {showTestSuggestions && (searchQuery.trim().length > 0 || frequentSuggestions.length > 0) && (
              <ul
                role="listbox"
                aria-label="Matching Tests"
                className="absolute left-0 right-0 top-full mt-1 z-40 max-h-64 overflow-y-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg divide-y divide-gray-100 dark:divide-gray-800"
              >
                {!searchQuery.trim() && frequentSuggestions.length > 0 && (
                  <li className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    <span>{t.frequentSuggestionsTitle}</span>
                  </li>
                )}
                {searchQuery.trim().length > 0 && dropdownItems.length === 0 && (
                  <li className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400">
                    {t.noMatchFound}
                  </li>
                )}
                {dropdownItems.map((test, idx) => {
                  const isSelected = tests.some(
                    tItem => tItem.name && tItem.name.trim().toLowerCase() === test.name.trim().toLowerCase() && tItem.status !== 'CANCELLED'
                  );
                  const isActive = idx === activeSuggestionIdx;
                  const catName = dynamicCategoryMeta[test.resolvedCategory]?.name || test.resolvedCategory || '';
                  const urgencyHint = test._lastUrgency && test._lastUrgency !== 'routine' ? test._lastUrgency.toUpperCase() : '';
                  const memHint = [catName, urgencyHint, test._lastInstructions].filter(Boolean).join(' · ');
                  const badgeCls = test._badge === 'frequent'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    : test._badge === 'previously_used'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300';
                  const badgeLabel = test._badge === 'frequent'
                    ? `${t.frequentBadge}${test._usageCount > 1 ? ` · ${test._usageCount}×` : ''}`
                    : test._badge === 'previously_used'
                      ? t.previouslyUsedBadge
                      : t.catalogBadge;

                  return (
                    <li key={`${test.resolvedCategory}-${test.id}-${test.name}`} role="option" aria-selected={isActive}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectTestSuggestion(test);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                          isActive
                            ? 'bg-purple-50 dark:bg-purple-900/40'
                            : 'hover:bg-gray-50 dark:hover:bg-gray-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-gray-900 dark:text-white truncate">{test.name}</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${badgeCls}`}>
                              {badgeLabel}
                            </span>
                          </div>
                          {memHint && (
                            <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                              {memHint}
                            </div>
                          )}
                        </div>
                        {isSelected && (
                          <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 shrink-0">Added ✓</span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {searchQuery.trim() && !hasExactSearchMatch && (
                  <li role="option" aria-selected={activeSuggestionIdx === dropdownItems.length}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleAddCustomTest({ refocusSearch: true });
                      }}
                      className={`w-full px-3 py-2 text-left text-xs font-bold flex items-center gap-1.5 text-purple-700 dark:text-purple-300 transition-colors ${
                        activeSuggestionIdx === dropdownItems.length
                          ? 'bg-purple-100 dark:bg-purple-900/60'
                          : 'bg-purple-50/60 dark:bg-purple-950/30 hover:bg-purple-100 dark:hover:bg-purple-900/50'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add &ldquo;{searchQuery.trim()}&rdquo;</span>
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
          {searchQuery.trim() && !hasExactSearchMatch && (
            <button
              type="button"
              onClick={() => handleAddCustomTest({ refocusSearch: true })}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#8b5cf6] hover:bg-[#7c3aed] text-white shadow-sm shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add &ldquo;{searchQuery.trim()}&rdquo;</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCategoriesAndTests((prev) => !prev)}
            aria-expanded={showCategoriesAndTests}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-200 dark:border-purple-700 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-xs font-semibold text-purple-700 dark:text-purple-200 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>{showCategoriesAndTests ? t.hideBrowseTests : t.browseTests}</span>
            {showCategoriesAndTests ? (
              <ChevronDown className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
            )}
          </button>
        </div>
      </div>

      {showCategoriesAndTests && (
        <div className={tests.length > 0 ? 'mb-3' : ''}>
          {/* Category Tabs */}
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {Object.entries(dynamicCategoryMeta).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedCategory(selectedCategory === key ? null : key)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
                  selectedCategory === key
                    ? 'bg-[#8b5cf6] text-white border-transparent shadow-sm shadow-purple-500/20'
                    : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/40'
                }`}
              >
                <span>{meta.icon}</span>
                <span>{meta.name}</span>
              </button>
            ))}
          </div>

          {/* Available Tests as compact inline chips (frequent sorted first with badge) */}
          {selectedCategory && (() => {
            const categoryList = [...(groupedTests[selectedCategory] || [])].sort((a, b) => {
              const memA = memoryByName.get(normalizeTestKey(a?.name));
              const memB = memoryByName.get(normalizeTestKey(b?.name));
              return ((memB?.usage_count || 0) - (memA?.usage_count || 0));
            });
            return (
              <div>
                <h4 className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1.5">{t.availableTests}</h4>
                <div className="flex flex-wrap gap-1.5">
                  {categoryList.length > 0 ? (
                    categoryList.map(test => {
                      const isSelected = tests.some(
                        tItem => tItem.name && tItem.name.trim().toLowerCase() === test.name.trim().toLowerCase() && tItem.status !== 'CANCELLED'
                      );
                      const mem = memoryByName.get(normalizeTestKey(test.name));
                      const isFrequent = (mem?.usage_count || 0) >= 2;
                      return (
                        <button
                          key={test.id}
                          type="button"
                          onClick={() => addTest(test.name, getCategoryValue(selectedCategory))}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded-lg text-xs transition-all text-left group ${
                            isSelected
                              ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-400 dark:border-purple-600 text-purple-700 dark:text-purple-300 font-semibold ring-1 ring-purple-300 dark:ring-purple-700'
                              : isFrequent
                                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800 hover:border-[#8b5cf6] text-gray-800 dark:text-gray-100 font-medium'
                                : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-[#8b5cf6] hover:bg-purple-50 dark:hover:bg-purple-900/20 hover:text-[#8b5cf6] text-gray-700 dark:text-gray-200 font-medium'
                          }`}
                        >
                          {isSelected ? (
                            <span className="w-3.5 h-3.5 flex items-center justify-center rounded-full bg-purple-600 text-white text-[9px] font-bold shrink-0">✓</span>
                          ) : (
                            <Plus className="w-3 h-3 flex-shrink-0 text-gray-400 group-hover:text-[#8b5cf6] transition-colors" />
                          )}
                          <span>{test.name}</span>
                          {isFrequent && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 shrink-0">
                              {t.frequentBadge}
                            </span>
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-gray-400">No custom tests added in this category for this clinic yet.</p>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Selected Tests in a compact 2-column grid */}
      {tests.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1.5">
            SELECTED ({tests.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {tests.map(test => {
              const isCancelled = test.status === 'CANCELLED';
              return (
                <div
                  key={test.id}
                  className={`rounded-lg px-2 py-1.5 transition-all border ${
                    isCancelled
                      ? 'bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 opacity-80'
                      : 'bg-gray-50/80 dark:bg-gray-900/50 border-gray-200/80 dark:border-gray-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h5 className={`font-semibold text-xs truncate ${isCancelled ? 'line-through text-red-700 dark:text-red-400' : 'text-gray-900 dark:text-white'}`}>
                        {test.name}
                      </h5>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 shrink-0">
                        · {dynamicCategoryMeta[test.category?.toLowerCase()]?.name || test.category}
                      </span>
                      {isCancelled && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 rounded border border-red-200 dark:border-red-800 shrink-0">
                          Discontinued
                        </span>
                      )}
                    </div>
                    <div className="flex items-center shrink-0">
                      {isItemSaved(test) ? (
                        <button
                          type="button"
                          onClick={() => toggleTestStatus(test.id)}
                          className={`text-[10px] px-2 py-0.5 rounded font-semibold transition-colors ${
                            isCancelled
                              ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/40 dark:text-green-300'
                              : 'bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-300'
                          }`}
                        >
                          {isCancelled ? t.reactivate : t.discontinue}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => removeTest(test.id)}
                          className="p-0.5 rounded text-rose-500 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/50 transition-colors"
                          title="Remove unsaved test"
                          aria-label={`Remove ${test.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 mt-1">
                    <select
                      aria-label={`${test.name} ${t.urgency}`}
                      value={test.urgency}
                      onChange={(e) => updateTest(test.id, 'urgency', e.target.value)}
                      className={`w-[80px] shrink-0 px-1 py-0.5 text-[11px] font-semibold border rounded-md focus:ring-1 focus:ring-purple-400 outline-none cursor-pointer ${
                        test.urgency === 'stat'
                          ? 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                          : test.urgency === 'urgent'
                            ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                            : 'bg-purple-50 border-purple-200 text-purple-700 dark:bg-purple-950/40 dark:border-purple-800 dark:text-purple-300'
                      }`}
                    >
                      <option value="routine">{t.routine}</option>
                      <option value="urgent">{t.urgent}</option>
                      <option value="stat">{t.stat}</option>
                    </select>

                    <input
                      type="text"
                      aria-label={`${test.name} ${t.instructions}`}
                      value={test.instructions || ''}
                      onChange={(e) => updateTest(test.id, 'instructions', e.target.value)}
                      placeholder={t.instructionsPlaceholder}
                      className="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-md text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

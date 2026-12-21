import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Plus, Check } from 'lucide-react';

/**
 * Searchable service selector combobox:
 * - Typing filters matching catalog services (non-matching services are hidden).
 * - Selecting a catalog service auto-fills price/GST/doctor via onPickService(id).
 * - Typing or picking "+ Custom / Manual Service" allows entering any custom service name.
 */
export default function ServiceSearchSelect({
  services = [],
  value = '',
  selectedServiceId = '',
  isManual = false,
  onPickService,
  onChangeName,
  formatPrice = (p) => `₹ ${Number(p || 0).toFixed(2)}`,
  ariaLabel = 'Service',
  placeholder = 'Search or type service name...',
  required = true,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const query = String(value || '').trim().toLowerCase();

  const filteredServices = useMemo(() => {
    if (!query) return services;
    // If a catalog service is already selected and input exactly matches its name, show all on open so user can switch easily
    const selected = selectedServiceId
      ? services.find((s) => String(s.id) === String(selectedServiceId))
      : null;
    if (selected && String(selected.name || '').trim().toLowerCase() === query) {
      return services;
    }
    return services.filter((s) => {
      const nameMatch = String(s.name || '').toLowerCase().includes(query);
      const docMatch = String(s.doctor_name || '').toLowerCase().includes(query);
      return nameMatch || docMatch;
    });
  }, [services, query, selectedServiceId]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, isOpen]);

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    const totalOptions = filteredServices.length + 1; // +1 for custom option
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev + 1) % totalOptions);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev - 1 + totalOptions) % totalOptions);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightIdx < filteredServices.length) {
        const picked = filteredServices[highlightIdx];
        onPickService?.(String(picked.id));
      } else {
        onPickService?.('__manual__');
      }
      setIsOpen(false);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 pointer-events-none" />
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          maxLength={255}
          value={value}
          required={required}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(e) => {
            onChangeName?.(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full pl-8 pr-7 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle service list"
          onClick={() => setIsOpen((prev) => !prev)}
          className="absolute right-1.5 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <div
          role="listbox"
          className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg py-1"
        >
          {filteredServices.length === 0 ? (
            <div className="px-3 py-2 text-[11px] text-gray-400 dark:text-gray-500">
              No matching service found
            </div>
          ) : (
            filteredServices.map((s, i) => {
              const isSelected = !isManual && String(selectedServiceId) === String(s.id);
              const isHighlighted = highlightIdx === i;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onPickService?.(String(s.id));
                    setIsOpen(false);
                  }}
                  onMouseEnter={() => setHighlightIdx(i)}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                    isHighlighted
                      ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-900 dark:text-indigo-100'
                      : 'text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate">{s.name}</div>
                    <div className="text-[10px] text-gray-400 dark:text-gray-400 truncate">
                      {s.doctor_name ? s.doctor_name : 'Common'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
                    <span>{formatPrice(s.default_price)}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                  </div>
                </button>
              );
            })
          )}

          <button
            type="button"
            role="option"
            aria-selected={Boolean(isManual)}
            onMouseDown={(e) => {
              e.preventDefault();
              onPickService?.('__manual__');
              setIsOpen(false);
            }}
            onMouseEnter={() => setHighlightIdx(filteredServices.length)}
            className={`w-full px-3 py-2 text-left text-xs flex items-center gap-1.5 border-t border-gray-100 dark:border-gray-700 font-semibold transition-colors ${
              highlightIdx === filteredServices.length
                ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300'
                : 'text-indigo-600 dark:text-indigo-400 hover:bg-gray-50 dark:hover:bg-gray-700/50'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {value && value.trim() ? `Use "${value.trim()}" as custom service` : 'Custom / Manual Service'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

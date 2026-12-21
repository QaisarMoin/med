import React from 'react';
import { Calendar, X } from 'lucide-react';

/**
 * Compact From / To date range filter with optional Clear button.
 * Selecting the same date in From and To filters records for that single day.
 */
export default function DateRangeFilter({
  from = '',
  to = '',
  onFromChange,
  onToChange,
  onClear,
}) {
  const hasFilter = Boolean(from || to);

  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl shadow-sm flex-shrink-0">
      <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
      <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400">From</label>
      <input
        type="date"
        aria-label="From date"
        value={from}
        max={to || undefined}
        onChange={(e) => onFromChange?.(e.target.value)}
        className="bg-transparent text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none cursor-pointer"
      />
      <span className="text-gray-300 dark:text-gray-600 text-xs">–</span>
      <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400">To</label>
      <input
        type="date"
        aria-label="To date"
        value={to}
        min={from || undefined}
        onChange={(e) => onToChange?.(e.target.value)}
        className="bg-transparent text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none cursor-pointer"
      />
      {hasFilter && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear date filter"
          title="Clear date filter"
          className="p-0.5 rounded-full text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}


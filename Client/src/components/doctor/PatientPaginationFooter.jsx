import React, { useEffect, useState } from 'react';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 75, 100];
export const DEFAULT_PAGE_SIZE = 50;
export const PAGE_SIZE_STORAGE_KEY = 'doctor_consultation_page_size';

export const readStoredPageSize = (storageKey = PAGE_SIZE_STORAGE_KEY, fallbackSize = DEFAULT_PAGE_SIZE) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallbackSize;
    }
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallbackSize;
    const parsed = Number.parseInt(raw, 10);
    return PAGE_SIZE_OPTIONS.includes(parsed) ? parsed : fallbackSize;
  } catch {
    return fallbackSize;
  }
};

export const writeStoredPageSize = (size, storageKey = PAGE_SIZE_STORAGE_KEY) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!PAGE_SIZE_OPTIONS.includes(size)) return;
    window.localStorage.setItem(storageKey, String(size));
  } catch {
    // Ignore storage quota or privacy errors
  }
};

const NEXT_BUTTON_STYLES = {
  blue: 'border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40',
  indigo: 'border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20 hover:bg-indigo-100 dark:hover:bg-indigo-900/40',
  emerald: 'border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/40',
};

const PatientPaginationFooter = ({
  page,
  totalPages,
  total,
  totalLabel = 'total patients',
  pageSize,
  onPageChange,
  onPageSizeChange,
  accent = 'blue',
}) => {
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
  const [jumpInput, setJumpInput] = useState(String(safePage));
  const [jumpError, setJumpError] = useState('');

  useEffect(() => {
    setJumpInput(String(safePage));
    setJumpError('');
  }, [safePage, safeTotalPages]);

  const handleJumpSubmit = (e) => {
    e.preventDefault();
    const trimmed = jumpInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setJumpError(`Enter a whole number (1–${safeTotalPages})`);
      return;
    }
    const targetPage = Number.parseInt(trimmed, 10);
    if (!Number.isInteger(targetPage) || targetPage < 1 || targetPage > safeTotalPages) {
      setJumpError(`Enter 1 to ${safeTotalPages}`);
      return;
    }
    setJumpError('');
    if (targetPage !== safePage) {
      onPageChange(targetPage);
    }
  };

  const handlePageSizeSelect = (e) => {
    const nextSize = Number.parseInt(e.target.value, 10);
    if (PAGE_SIZE_OPTIONS.includes(nextSize)) {
      setJumpError('');
      onPageSizeChange(nextSize);
    }
  };

  const nextClass = NEXT_BUTTON_STYLES[accent] || NEXT_BUTTON_STYLES.blue;

  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-4 py-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm mt-4">
      <p className="text-xs font-bold text-gray-400 dark:text-gray-400 uppercase tracking-widest text-center lg:text-left whitespace-nowrap">
        Page {safePage} of {safeTotalPages} &nbsp;·&nbsp; {total} {totalLabel}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">
          <span>Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={handlePageSizeSelect}
            className="px-2.5 py-1.5 text-sm font-semibold rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <form onSubmit={handleJumpSubmit} noValidate className="flex flex-col items-center sm:items-start">
          <div className="flex items-center gap-1.5">
            <label htmlFor={`jump-page-${accent}`} className="text-xs font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">
              Page
            </label>
            <input
              id={`jump-page-${accent}`}
              type="text"
              inputMode="numeric"
              aria-label="Jump to page"
              value={jumpInput}
              onChange={(e) => {
                setJumpInput(e.target.value);
                if (jumpError) setJumpError('');
              }}
              className="w-16 px-2.5 py-1.5 text-sm font-semibold text-center rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-sm font-semibold rounded-lg border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              Go
            </button>
          </div>
          {jumpError && (
            <p role="alert" className="text-[11px] font-medium text-red-600 dark:text-red-400 mt-1 whitespace-nowrap">
              {jumpError}
            </p>
          )}
        </form>
      </div>

      <div className="flex items-center gap-2 w-full sm:w-auto justify-center lg:justify-end">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage === 1}
          className="px-4 py-2 text-sm font-semibold rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          ← Previous
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
          disabled={safePage === safeTotalPages}
          className={`px-4 py-2 text-sm font-semibold rounded-xl border disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${nextClass}`}
        >
          Next →
        </button>
      </div>
    </div>
  );
};

export default PatientPaginationFooter;


export const DEFAULT_TODAY_STATUS_FILTER = 'in';

const STATUS_TABS = [
  { id: 'in', label: 'Waiting', countKey: 'waiting' },
  { id: 'completed', label: 'Completed', countKey: 'completed' },
  { id: 'scheduled', label: 'Scheduled', countKey: 'scheduled' },
  { id: 'all', label: 'All', countKey: 'total_today' },
];

const PatientStatusTabs = ({
  statusFilter = DEFAULT_TODAY_STATUS_FILTER,
  counts,
  showCounts = false,
  onChange,
}) => (
  <div role="group" aria-label="Patient status filters" className="flex w-full max-w-full overflow-x-auto p-1 bg-white dark:bg-gray-800/40 border border-gray-100 dark:border-gray-700 rounded-2xl shadow-sm sm:w-fit">
    {STATUS_TABS.map((tab) => (
      <button
        key={tab.id}
        type="button"
        aria-pressed={statusFilter === tab.id}
        onClick={() => onChange(tab.id)}
        className={`inline-flex shrink-0 items-center whitespace-nowrap px-3 sm:px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${statusFilter === tab.id
          ? 'bg-[#6366f1] text-white shadow-lg shadow-indigo-500/20'
          : 'text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-900/40'
          }`}
      >
        <span>{tab.label}</span>
        {showCounts && (
          <span className="tabular-nums"> ({Number(counts?.[tab.countKey] || 0)})</span>
        )}
      </button>
    ))}
  </div>
);

export default PatientStatusTabs;
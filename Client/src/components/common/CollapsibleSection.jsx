import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export default function CollapsibleSection({
  icon: Icon,
  title,
  badge = null,
  defaultOpen = false,
  autoOpen = false,
  children,
}) {
  // null = doctor hasn't manually toggled yet (respects defaultOpen / async autoOpen)
  const [userOpenChoice, setUserOpenChoice] = useState(null);
  const isOpen = userOpenChoice !== null ? userOpenChoice : Boolean(defaultOpen || autoOpen);
  const [allowOverflow, setAllowOverflow] = useState(() => isOpen);

  // Allow child dropdowns/popovers to overflow cleanly once expand transition finishes
  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = setTimeout(() => setAllowOverflow(true), 220);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setAllowOverflow(false);
    setUserOpenChoice(nextOpen);
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between px-4 py-3 text-left rounded-2xl hover:bg-gray-50/70 dark:hover:bg-gray-700/30 transition-colors cursor-pointer"
      >
        <div className="flex items-center space-x-2 min-w-0">
          {Icon && <Icon className="w-5 h-5 text-indigo-500 flex-shrink-0" />}
          <h3 className="text-sm font-black tracking-widest text-gray-900 dark:text-white uppercase truncate">
            {title}
          </h3>
          {badge !== null && badge !== undefined && badge !== false && (
            <span className="inline-flex items-center justify-center px-2 py-0.5 text-[11px] font-bold rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 flex-shrink-0">
              {badge}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-200 shrink-0 transition-colors">
          <span>{isOpen ? 'Hide' : 'Show'}</span>
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
          )}
        </span>
      </button>

      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-in-out ${
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className={allowOverflow && isOpen ? 'overflow-visible' : 'overflow-hidden'}>
          <div className="px-4 pb-4">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

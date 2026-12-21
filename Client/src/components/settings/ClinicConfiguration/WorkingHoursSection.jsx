import React from 'react';
import { Clock, CalendarDays } from 'lucide-react';
import SectionCard from './SectionCard';
import { DAYS_OF_WEEK, inputCls, labelCls } from './clinicConfigUtils';

const DURATION_PRESETS = [10, 15, 20, 30];

const formatTime12h = (hhmm = '') => {
  const [hStr, mStr] = String(hhmm).split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm || '—';
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
};

const WorkingHoursSection = ({
  formData,
  setFormData,
  isDirty,
  isSaving,
  canEdit,
  onSave,
  onDiscard,
}) => {
  const selectedDays = (formData.working_days || '')
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean);

  const toggleDay = (day) => {
    if (!canEdit) return;
    const exists = selectedDays.includes(day);
    const updated = exists
      ? selectedDays.filter((d) => d !== day)
      : DAYS_OF_WEEK.filter((d) => selectedDays.includes(d) || d === day);
    setFormData((prev) => ({ ...prev, working_days: updated.join(',') }));
  };

  const applyDaysPreset = (days) => {
    if (!canEdit) return;
    setFormData((prev) => ({ ...prev, working_days: days.join(',') }));
  };

  const durationNum = Number(formData.appointment_duration) || 15;

  return (
    <SectionCard
      id="clinic-hours"
      icon={Clock}
      title="Working Hours"
      description="Configure daily OPD timings, active days of week, and default appointment slot length."
      isDirty={isDirty}
      isSaving={isSaving}
      canEdit={canEdit}
      onSave={onSave}
      onDiscard={onDiscard}
    >
      <div className="space-y-5">
        {/* Live Schedule Summary */}
        <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/60 text-xs text-indigo-800 dark:text-indigo-200">
          <Clock className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
          <span className="font-semibold">
            {formatTime12h(formData.opening_time)} – {formatTime12h(formData.closing_time)}
          </span>
          <span className="opacity-50">·</span>
          <span>
            {selectedDays.length} {selectedDays.length === 1 ? 'day' : 'days'}/week
          </span>
          <span className="opacity-50">·</span>
          <span>{durationNum} min/patient slot</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <div>
            <label className={labelCls}>Opening Time</label>
            <input
              type="time"
              value={formData.opening_time}
              disabled={!canEdit}
              onChange={(e) => setFormData((prev) => ({ ...prev, opening_time: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Closing Time</label>
            <input
              type="time"
              value={formData.closing_time}
              disabled={!canEdit}
              onChange={(e) => setFormData((prev) => ({ ...prev, closing_time: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Patient Slot Length (Min)</label>
            <input
              type="number"
              min={5}
              max={180}
              step={5}
              value={formData.appointment_duration}
              disabled={!canEdit}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  appointment_duration: e.target.value,
                }))
              }
              className={inputCls}
            />
            {canEdit && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {DURATION_PRESETS.map((mins) => {
                  const isMatch = Number(formData.appointment_duration) === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, appointment_duration: mins }))
                      }
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        isMatch
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                      }`}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className={`${labelCls} mb-0 flex items-center gap-1.5`}>
              <CalendarDays className="w-3.5 h-3.5" />
              Working Days
            </label>
            {canEdit && (
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => applyDaysPreset(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Mon–Sat
                </button>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <button
                  type="button"
                  onClick={() => applyDaysPreset(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Mon–Fri
                </button>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <button
                  type="button"
                  onClick={() => applyDaysPreset(DAYS_OF_WEEK)}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  All 7 Days
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {DAYS_OF_WEEK.map((day) => {
              const active = selectedDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => toggleDay(day)}
                  aria-pressed={active}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-gray-50 dark:bg-gray-900/40 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                  } disabled:opacity-60`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </SectionCard>
  );
};

export default WorkingHoursSection;

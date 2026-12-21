import React, { useState } from 'react';
import { Clock, Printer, Pencil, ChevronDown, ArrowDown, FileText, AlertCircle } from 'lucide-react';
import { formatDateIST } from '../../utils/date.util';
import { formatFollowUpDisplay } from '../../utils/followUp.util';
import { formatDoseQuantity, timingToPattern } from '../../utils/medicationFormat.util';
import { formatFoodRelationLabel } from '../../utils/medicineCatalog.util';
import PatientReportsViewer from './PatientReportsViewer';

const TYPE_SHORT = {
  Tablet: 'TAB.', Syrup: 'SYP.', Injection: 'INJ.', Capsule: 'CAP.', Cream: 'CRM.',
  Ointment: 'OINT.', Drops: 'DROP.', Powder: 'POW.', Inhaler: 'INH.', Other: 'OTHER',
};

const safeParseJson = (raw, fallback) => {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string') return JSON.parse(parsed);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

const normalizeAdviceLines = (rawAdvice) => {
  if (!rawAdvice) return [];
  if (typeof rawAdvice === 'string') {
    const parsed = safeParseJson(rawAdvice, null);
    if (Array.isArray(parsed)) return normalizeAdviceLines(parsed);
    return rawAdvice.split('\n').map((s) => s.trim()).filter(Boolean);
  }
  if (!Array.isArray(rawAdvice)) return [];
  return rawAdvice
    .filter((item) => !item || typeof item !== 'object' || String(item.status || 'ACTIVE').toUpperCase() !== 'CANCELLED')
    .map((item) => (typeof item === 'object' && item !== null ? String(item.text || '').trim() : String(item || '').trim()))
    .filter(Boolean);
};

/**
 * Compact top card in DoctorConsultation with a visit dropdown that scrolls directly
 * to the corresponding card in the bottom HealthPlix-style Past Visits timeline.
 */
export function PastVisitsJumpCard({ historyItems = [], loading = false, error = null, onJumpToVisit }) {
  const [selectedVisitId, setSelectedVisitId] = useState('');

  const formatVisitOptionLabel = (visit) => {
    const datePart = visit.created_at ? formatDateIST(visit.created_at, 'DD MMM YYYY') : '—';
    const docPart = visit.doctor_name ? `Dr. ${visit.doctor_name}` : '';
    const diagPart = String(visit.diagnosis_provisional || visit.chief_complaint || '').trim();
    const shortDiag = diagPart ? (diagPart.length > 36 ? `${diagPart.slice(0, 36)}…` : diagPart) : '';
    return [datePart, docPart, shortDiag].filter(Boolean).join(' · ');
  };

  const handleSelectChange = (e) => {
    const val = e.target.value;
    setSelectedVisitId(val);
    if (val) onJumpToVisit?.(val);
  };

  return (
    <section className="bg-white dark:bg-gray-800/40 p-3 rounded-xl border border-gray-200 dark:border-gray-700">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          <span>Past Visits</span>
        </h3>
        {historyItems.length > 0 && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800">
            {historyItems.length}
          </span>
        )}
      </div>

      {loading ? (
        <p className="text-xs text-gray-400 py-1.5">Loading past visits...</p>
      ) : error ? (
        <p className="text-xs text-rose-500 py-1.5">{error}</p>
      ) : historyItems.length === 0 ? (
        <p className="text-xs text-gray-400 italic py-1.5">No past visits recorded</p>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Select past visit to jump"
              value={selectedVisitId}
              onChange={handleSelectChange}
              className="w-full min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
            >
              <option value="">Jump to past visit ({historyItems.length})...</option>
              {historyItems.map((visit) => (
                <option key={visit.id} value={String(visit.id)}>
                  {formatVisitOptionLabel(visit)}
                </option>
              ))}
            </select>
            {selectedVisitId && (
              <button
                type="button"
                onClick={() => onJumpToVisit?.(selectedVisitId)}
                title="Scroll to selected visit"
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-[11px] font-semibold border border-indigo-200 dark:border-indigo-700"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
            )}
          </div>

          {historyItems[0] && (
            <button
              type="button"
              onClick={() => {
                setSelectedVisitId(String(historyItems[0].id));
                onJumpToVisit?.(String(historyItems[0].id));
              }}
              className="w-full flex items-center justify-between px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-gray-900/50 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 border border-gray-100 dark:border-gray-700 text-[11px] text-gray-700 dark:text-gray-200 transition-colors text-left"
            >
              <span className="truncate">
                <span className="font-semibold">Latest:</span> {formatVisitOptionLabel(historyItems[0])}
              </span>
              <ArrowDown className="w-3 h-3 text-indigo-500 shrink-0 ml-1" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

const buildVitalsItems = (visit) => {
  const v = safeParseJson(visit?.vitals, {}) || {};
  const list = [];
  if (v.bp) list.push(`BP: ${v.bp}${String(v.bp).toLowerCase().includes('mmhg') ? '' : ' mmHg'}`);
  if (v.pulse_rate) list.push(`Pulse: ${v.pulse_rate} bpm`);
  if (v.height) list.push(`Height: ${v.height} cm`);
  if (v.weight) list.push(`Weight: ${v.weight} kg`);
  const htM = Number(v.height) > 0 ? Number(v.height) / 100 : 0;
  const wtKg = Number(v.weight) > 0 ? Number(v.weight) : 0;
  if (htM > 0 && wtKg > 0) {
    list.push(`BMI: ${(wtKg / (htM * htM)).toFixed(2)} kg/m²`);
  }
  if (v.temperature) list.push(`Temp: ${v.temperature} °F`);
  if (v.spo2) list.push(`SpO₂: ${v.spo2}%`);
  if (v.sugar) list.push(`Sugar: ${v.sugar} mg/dL`);
  return list;
};

/**
 * HealthPlix-style bottom Past Visits timeline rendered inside DoctorConsultation.
 * Shows uploaded Reports at the top of the timeline, followed by full prescription cards.
 */
export default function PastVisitsTimelineSection({
  historyItems = [],
  loading = false,
  loadingMore = false,
  error = null,
  hasMore = false,
  onLoadMore,
  reports = [],
  highlightedVisitId = null,
  onPrintVisit,
  printingVisitId = null,
  onEditVisit,
  language = 'en',
}) {
  const reportList = Array.isArray(reports) ? reports : [];

  return (
    <section
      aria-label="Past Visits Timeline"
      className="mt-6 rounded-2xl border border-slate-200 dark:border-gray-700 bg-slate-100/75 dark:bg-gray-900/50 p-3 sm:p-4"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-xs font-black uppercase tracking-widest text-gray-800 dark:text-gray-100">
            Past Visits
          </h3>
          {historyItems.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-gray-800 text-indigo-700 dark:text-indigo-300 border border-slate-200 dark:border-gray-700">
              {historyItems.length}
            </span>
          )}
        </div>
      </div>

      <div className="border-l-2 border-dashed border-slate-300 dark:border-gray-700 pl-4 ml-1.5 space-y-4">
        {/* Top timeline node: Uploaded Reports (matches HealthPlix reports strip above visits) */}
        {reportList.length > 0 && (
          <div className="relative rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 shadow-sm">
            <span className="absolute -left-[23px] top-4 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-slate-100 dark:ring-gray-900" />
            <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-100 dark:border-gray-700">
              <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 dark:text-gray-200">
                <FileText className="w-3.5 h-3.5 text-blue-500" />
                <span>Uploaded Reports ({reportList.length})</span>
              </div>
            </div>
            <PatientReportsViewer reports={reportList} language={language} variant="timeline" />
          </div>
        )}

        {loading ? (
          <div className="rounded-xl bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 p-4 text-xs text-gray-500 flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <span>Loading past visits...</span>
          </div>
        ) : error ? (
          <div className="rounded-xl bg-white dark:bg-gray-800 border border-rose-200 dark:border-rose-900/40 p-4 text-xs text-rose-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : historyItems.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 p-4 text-xs text-gray-400 italic">
            No past consultations recorded for this patient yet.
          </div>
        ) : (
          historyItems.map((visit) => {
            const visitIdStr = String(visit.id);
            const isHighlighted = String(highlightedVisitId || '') === visitIdStr;
            const dateLabel = visit.created_at ? formatDateIST(visit.created_at, 'DD-MMM-YYYY') : '—';
            const doctorLabel = visit.doctor_name ? `Dr. ${visit.doctor_name}` : '';
            const vitalsList = buildVitalsItems(visit);
            const rawMeds = safeParseJson(visit.medications, []);
            const meds = Array.isArray(rawMeds) ? rawMeds : [];
            const rawTests = safeParseJson(visit.tests_recommended, []);
            const tests = Array.isArray(rawTests)
              ? rawTests.filter((t) => !t || typeof t !== 'object' || String(t.status || 'ACTIVE').toUpperCase() !== 'CANCELLED')
              : [];
            const adviceLines = normalizeAdviceLines(visit.doctor_advice);
            const followUpStr = formatFollowUpDisplay(visit, { includeDate: true });
            const hasPrint = !visit.isPatientVisit && typeof onPrintVisit === 'function';
            const hasEdit = !visit.isPatientVisit && typeof onEditVisit === 'function';

            return (
              <article
                key={visit.id}
                id={`past-visit-card-${visitIdStr}`}
                className={`relative scroll-mt-28 rounded-xl border bg-white dark:bg-gray-800 p-3.5 shadow-sm transition-all ${
                  isHighlighted
                    ? 'border-indigo-500 ring-2 ring-indigo-300 dark:ring-indigo-700'
                    : 'border-slate-200 dark:border-gray-700'
                }`}
              >
                <span className="absolute -left-[23px] top-4 w-2.5 h-2.5 rounded-full bg-indigo-500 ring-4 ring-slate-100 dark:ring-gray-900" />

                {/* Visit Card Header: Date, Doctor, Edit & Print */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-100 dark:border-gray-700">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-bold text-gray-900 dark:text-white">{dateLabel}</span>
                    {doctorLabel && (
                      <span className="text-gray-600 dark:text-gray-300 font-medium">By : {doctorLabel}</span>
                    )}
                    {visit.isPatientVisit && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                        Registered visit
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {hasEdit && (
                      <button
                        type="button"
                        onClick={() => onEditVisit(visit)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                    {hasPrint && (
                      <button
                        type="button"
                        onClick={() => onPrintVisit(visit)}
                        disabled={printingVisitId === visit.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-700 dark:text-gray-200 bg-slate-100 dark:bg-gray-700 hover:bg-slate-200 dark:hover:bg-gray-600 disabled:opacity-60 transition-colors"
                      >
                        <Printer className="w-3 h-3" />
                        <span>{printingVisitId === visit.id ? 'Loading…' : 'Print'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 text-xs text-gray-700 dark:text-gray-200">
                  {/* Vitals */}
                  {vitalsList.length > 0 && (
                    <div>
                      <div className="font-bold text-gray-800 dark:text-gray-100 mb-0.5">Vitals:</div>
                      <p className="text-[11.5px] text-gray-600 dark:text-gray-300">
                        {vitalsList.join(' | ')}
                      </p>
                    </div>
                  )}

                  {/* Chief Complaint / History / Examination / Development History */}
                  {(visit.chief_complaint || visit.history || visit.examination || visit.development_history) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                      {visit.chief_complaint && (
                        <div>
                          <span className="font-bold text-gray-800 dark:text-gray-100">Complaints: </span>
                          <span className="text-[11.5px] text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{visit.chief_complaint}</span>
                        </div>
                      )}
                      {visit.history && (
                        <div>
                          <span className="font-bold text-gray-800 dark:text-gray-100">History: </span>
                          <span className="text-[11.5px] text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{visit.history}</span>
                        </div>
                      )}
                      {visit.examination && (
                        <div>
                          <span className="font-bold text-gray-800 dark:text-gray-100">Examination: </span>
                          <span className="text-[11.5px] text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{visit.examination}</span>
                        </div>
                      )}
                      {visit.development_history && (
                        <div>
                          <span className="font-bold text-purple-700 dark:text-purple-300">Development History: </span>
                          <span className="text-[11.5px] text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{visit.development_history}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Diagnosis */}
                  {(visit.diagnosis_provisional || visit.diagnosis_notes) && (
                    <div>
                      <div className="font-bold text-gray-800 dark:text-gray-100 mb-0.5">Diagnosis:</div>
                      {visit.diagnosis_provisional && (
                        <p className="text-[11.5px] font-medium text-gray-800 dark:text-gray-100 whitespace-pre-wrap">
                          {visit.diagnosis_provisional}
                        </p>
                      )}
                      {visit.diagnosis_notes && (
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 whitespace-pre-wrap mt-0.5">
                          {visit.diagnosis_notes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Rx: HealthPlix Read-Only Medications Table */}
                  {meds.length > 0 && (
                    <div>
                      <div className="font-bold text-gray-800 dark:text-gray-100 mb-1">Rx:</div>
                      <div className="overflow-x-auto border border-[#dce4f2] dark:border-gray-700 rounded-md">
                        <table className="w-full border-collapse text-left text-[11px] min-w-[720px]">
                          <thead>
                            <tr className="bg-[#eef2fa] dark:bg-gray-900/80 text-[#334878] dark:text-indigo-200 font-semibold">
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700 w-[30px] text-center">#</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700 w-[56px]">Type</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700 min-w-[170px]">Medicine</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700">Dosage</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700">Unit</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700">Timing</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700">When</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700">Frequency</th>
                              <th className="px-2 py-1 border-b border-r border-[#dce4f2] dark:border-gray-700">Duration</th>
                              <th className="px-2 py-1 border-b border-[#dce4f2] dark:border-gray-700">Notes</th>
                            </tr>
                          </thead>
                          <tbody>
                            {meds.map((rawMed, idx) => {
                              const med = typeof rawMed === 'object' && rawMed !== null ? rawMed : { name: String(rawMed || '') };
                              const isCancelled = String(med.status || 'ACTIVE').toUpperCase() === 'CANCELLED';
                              const medName = med.name || med.medicine_name || med.text || '—';
                              const typeLabel = TYPE_SHORT[med.medicine_type || med.medicineType] || med.medicine_type || '—';
                              const dosageStr = formatDoseQuantity(med.dosage) || med.dosage || '—';
                              const unitStr = med.dose_unit || '—';
                              const patternStr = med.pattern || timingToPattern(med.timing) || (Array.isArray(med.timing) ? med.timing.join(', ') : '') || '—';
                              const foodStr = med.foodRelation ? formatFoodRelationLabel(med.foodRelation) : '—';
                              const freqStr = med.frequency || 'Daily';
                              const durStr = med.duration || '—';
                              const notesStr = [med.instructions, med.sos_reason].filter(Boolean).join(' · ') || '—';

                              return (
                                <tr
                                  key={med.id || idx}
                                  className={`border-b border-[#e6ecf6] dark:border-gray-700 last:border-b-0 ${isCancelled ? 'opacity-60 bg-red-50/40 dark:bg-red-950/20' : ''}`}
                                >
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700 text-center text-gray-500">{idx + 1}</td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700 text-gray-500">{typeLabel}</td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700">
                                    <div className={`font-semibold text-gray-900 dark:text-white ${isCancelled ? 'line-through text-red-600' : ''}`}>
                                      {medName}{med.strength ? ` ${med.strength}` : ''}
                                    </div>
                                    {med.generic_name && (
                                      <div className="text-[10px] text-gray-400">{med.generic_name}</div>
                                    )}
                                  </td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700">{dosageStr}</td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700">{unitStr}</td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700 font-semibold">{patternStr}</td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700">{foodStr}</td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700">{freqStr}</td>
                                  <td className="px-2 py-1 border-r border-[#e6ecf6] dark:border-gray-700">{durStr}</td>
                                  <td className="px-2 py-1 text-gray-600 dark:text-gray-300">{notesStr}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Tests Recommended */}
                  {tests.length > 0 && (
                    <div>
                      <div className="font-bold text-gray-800 dark:text-gray-100 mb-1">Tests Recommended:</div>
                      <div className="flex flex-wrap gap-1.5">
                        {tests.map((test, idx) => {
                          const testName = typeof test === 'object' && test !== null ? (test.name || '—') : String(test);
                          const urg = typeof test === 'object' && test?.urgency && test.urgency !== 'routine' ? ` (${String(test.urgency).toUpperCase()})` : '';
                          const inst = typeof test === 'object' && test?.instructions ? ` — ${test.instructions}` : '';
                          return (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 text-[11px] text-purple-900 dark:text-purple-200"
                            >
                              {testName}{urg}{inst}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Advice & Follow-up */}
                  {(adviceLines.length > 0 || followUpStr || visit.follow_up_instructions) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-0.5">
                      {adviceLines.length > 0 && (
                        <div>
                          <div className="font-bold text-gray-800 dark:text-gray-100 mb-0.5">Advice:</div>
                          <ul className="list-disc pl-4 space-y-0.5 text-[11.5px] text-gray-600 dark:text-gray-300">
                            {adviceLines.map((line, i) => <li key={i}>{line}</li>)}
                          </ul>
                        </div>
                      )}
                      {(followUpStr || visit.follow_up_instructions) && (
                        <div>
                          <div className="font-bold text-gray-800 dark:text-gray-100 mb-0.5">Follow-up:</div>
                          <p className="text-[11.5px] text-gray-600 dark:text-gray-300">
                            {[followUpStr ? `After ${followUpStr}` : '', visit.follow_up_instructions].filter(Boolean).join(' — ')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}

        {hasMore && (
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="w-full py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-white dark:bg-gray-800 hover:bg-indigo-50 dark:hover:bg-gray-700 border border-slate-200 dark:border-gray-700 rounded-xl transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {loadingMore ? 'Loading older visits...' : <>Load older visits <ChevronDown className="w-3.5 h-3.5" /></>}
          </button>
        )}
      </div>
    </section>
  );
}

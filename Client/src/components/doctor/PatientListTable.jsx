import moment from 'moment-timezone';
import { AlertTriangle, ArrowUp, FileText } from 'lucide-react';
import { CLINIC_TIMEZONE, formatDateIST, formatDateTimeIST, formatTimeIST, toMomentIST } from '../../utils/date.util';

const STATUS_PRESENTATION = {
  in: {
    label: 'Waiting',
    badge: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200',
    row: 'bg-blue-50/70 dark:bg-blue-950/20',
  },
  hold: {
    label: 'On hold',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
    row: 'bg-amber-50/60 dark:bg-amber-950/15',
  },
  'in progress': {
    label: 'Ongoing',
    badge: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200',
    row: 'bg-violet-50/70 dark:bg-violet-950/20',
  },
  completed: {
    label: 'Completed',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
    row: 'bg-slate-50/80 text-slate-600 dark:bg-slate-900/50 dark:text-slate-300',
  },
  historical: {
    label: 'Historical',
    badge: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
    row: 'bg-slate-50/50 dark:bg-slate-900/30',
  },
  scheduled: {
    label: 'Scheduled',
    badge: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200',
    row: 'bg-cyan-50/60 dark:bg-cyan-950/15',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
    row: 'bg-rose-50/50 dark:bg-rose-950/15',
  },
};

export const getAgeLabel = (patient) => {
  const birthDate = toMomentIST(patient.date_of_birth);
  if (birthDate) {
    const now = moment().tz(CLINIC_TIMEZONE);
    const ageYears = now.diff(birthDate, 'years');
    if (ageYears < 1) {
      return `${Math.max(0, now.diff(birthDate, 'months'))}M`;
    }
    return `${ageYears}Y`;
  }

  if (patient.age === null || patient.age === undefined || patient.age === '') return '—';
  const storedAge = Number.parseInt(patient.age, 10);
  return Number.isFinite(storedAge) ? `${Math.max(0, storedAge)}Y` : '—';
};

export const getGenderLabel = (gender) => ({
  male: 'M',
  female: 'F',
  other: 'O',
}[String(gender || '').toLowerCase()] || '—');

const getRecentVisitLabel = (patient) => {
  const visitCount = Number(patient.visit_count);
  if (visitCount === 1) return 'New';
  if (!Number.isFinite(visitCount) || visitCount < 1) return '—';

  const visitDate = toMomentIST(patient.recent_visit_date);
  if (!visitDate) return '—';

  const today = moment().tz(CLINIC_TIMEZONE).startOf('day');
  const daysAgo = today.diff(visitDate.clone().startOf('day'), 'days');
  if (daysAgo === 0) return 'Today';
  if (daysAgo < 0) {
    const daysAhead = Math.abs(daysAgo);
    return `In ${daysAhead} day${daysAhead === 1 ? '' : 's'}`;
  }
  return `${daysAgo} day${daysAgo === 1 ? '' : 's'} ago`;
};

const getTimeLabel = (patient, showDate) => {
  if (patient.status === 'scheduled') {
    return patient.appointment_date
      ? formatDateIST(patient.appointment_date, 'DD MMM YYYY')
      : '—';
  }
  const value = patient.queue_entered_at || patient.created_at;
  return showDate
    ? formatDateTimeIST(value, 'DD MMM, h:mm A', '—')
    : formatTimeIST(value, 'h:mm A', '—');
};

const formatOrdinal = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num) || num < 1) return '1st';
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  switch (num % 10) {
    case 1: return `${num}st`;
    case 2: return `${num}nd`;
    case 3: return `${num}rd`;
    default: return `${num}th`;
  }
};

const formatDoctorName = (name) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  return /^dr\.?\s/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
};

const getPurposeLabel = (patient) => {
  if (patient.visit_purpose === 'service') {
    return patient.service_items || 'Service / Test Only';
  }
  const ordinal = formatOrdinal(patient.consultation_visit_number ?? patient.visit_count ?? 1);
  const docLabel = formatDoctorName(patient.doctor_name);
  return docLabel ? `${ordinal} Consultation • ${docLabel}` : `${ordinal} Consultation`;
};

const getVitalsBadgePresentation = (patient) => {
  const vitalStatus = String(patient?.vital_status || '').toLowerCase();
  const vitalsEvalStatus = String(patient?.vitals_status || '').toLowerCase();
  const reasons = Array.isArray(patient?.critical_reasons) ? patient.critical_reasons : [];

  if (vitalStatus === 'critical' || patient?.is_critical || vitalsEvalStatus === 'critical') {
    return {
      key: 'critical',
      label: 'Critical',
      title: reasons.length > 0 ? reasons.join(' · ') : 'Critical vitals / Emergency priority',
      badge: 'bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
      dot: 'bg-rose-500 animate-pulse',
      row: 'bg-rose-50/80 dark:bg-rose-950/25',
    };
  }

  if (vitalStatus === 'urgent') {
    return {
      key: 'urgent',
      label: 'Urgent',
      title: 'Urgent / Priority queue patient',
      badge: 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
      dot: 'bg-amber-500',
      row: 'bg-amber-50/70 dark:bg-amber-950/20',
    };
  }

  if (vitalsEvalStatus === 'stable') {
    return {
      key: 'normal',
      label: 'Normal',
      title: 'Vitals within normal range',
      badge: 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      dot: 'bg-emerald-500',
      row: null,
    };
  }

  return {
    key: 'pending',
    label: 'Pending',
    title: 'Vitals not recorded yet',
    badge: 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dot: 'bg-slate-400',
    row: null,
  };
};

const VitalsStatusBadge = ({ vitals }) => (
  <span
    title={vitals.title}
    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${vitals.badge}`}
  >
    {vitals.key === 'critical' ? (
      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
    ) : vitals.key === 'urgent' ? (
      <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
    ) : (
      <span className={`h-1.5 w-1.5 rounded-full ${vitals.dot}`} />
    )}
    {vitals.label}
  </span>
);

const PatientListTable = ({ patients, onVisit, showDate = false }) => (
  <div className="w-full min-w-0">
    <div className="space-y-3 lg:hidden" role="list" aria-label="Patient visits mobile">
      {patients.map((patient) => {
        const status = STATUS_PRESENTATION[patient.status];
        const vitals = getVitalsBadgePresentation(patient);
        const purpose = getPurposeLabel(patient);
        const visitCount = patient.visit_count ?? (patient.patient_code ? '—' : 1);
        const rowTone = (patient.status === 'in' && vitals.row) ? vitals.row : (status?.row || 'bg-white dark:bg-gray-800/50');

        return (
          <article
            key={patient.id}
            role="listitem"
            className={`min-w-0 rounded-lg border border-gray-200 p-3 text-gray-700 dark:border-gray-700 dark:text-gray-200 ${rowTone}`}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">ID</p>
                <p className="truncate font-mono text-xs font-semibold">{patient.patient_code || patient.id || '—'}</p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                <VitalsStatusBadge vitals={vitals} />
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${status?.badge || 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}>
                  {status?.label || patient.status || '—'}
                </span>
              </div>
            </div>

            <h3 className="mt-3 break-words text-base font-bold text-gray-900 dark:text-white">
              {patient.name || '—'} ({getAgeLabel(patient)}, {getGenderLabel(patient.gender)})
            </h3>

            <div className="mt-3 min-w-0">
              <p className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">Purpose</p>
              <p className="break-words text-sm">{purpose || '—'}</p>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-gray-200/80 pt-3 text-sm dark:border-gray-700">
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">Recent Visit</dt>
                <dd className="truncate">{getRecentVisitLabel(patient)}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">#Visits</dt>
                <dd className="tabular-nums">{visitCount}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">Time</dt>
                <dd className="truncate">{getTimeLabel(patient, showDate)}</dd>
              </div>
              <div className="flex items-end justify-end">
                <button
                  type="button"
                  onClick={() => onVisit(patient)}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-indigo-800 dark:bg-gray-900 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Visit Pad
                </button>
              </div>
            </dl>
          </article>
        );
      })}
    </div>

    <div className="hidden overflow-x-auto scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700 pb-4 lg:block">
    <table className="w-full min-w-[1200px] table-fixed border-separate border-spacing-0 text-left" aria-label="Patient visits">
      <colgroup>
        <col className="w-[9%]" />
        <col className="w-[20%]" />
        <col className="w-[10%]" />
        <col className="w-[10%]" />
        <col className="w-[6%]" />
        <col className="w-[10%]" />
        <col className="w-[10%]" />
        <col className="w-[11%]" />
        <col className="w-[14%]" />
      </colgroup>
      <thead>
        <tr className="bg-white text-[11px] font-bold uppercase text-gray-500 dark:bg-gray-800 dark:text-gray-300">
          <th scope="col" className="rounded-tl-lg px-4 py-3">ID</th>
          <th scope="col" className="px-4 py-3">Name</th>
          <th scope="col" className="px-4 py-3">Visit</th>
          <th scope="col" className="px-4 py-3">Recent Visit</th>
          <th scope="col" className="px-4 py-3">#Visits</th>
          <th scope="col" className="px-4 py-3">Time</th>
          <th scope="col" className="px-4 py-3">Status</th>
          <th scope="col" className="px-4 py-3">Vitals Status</th>
          <th scope="col" className="rounded-tr-lg px-4 py-3">Purpose</th>
        </tr>
      </thead>
      <tbody>
        {patients.map((patient) => {
          const status = STATUS_PRESENTATION[patient.status];
          const vitals = getVitalsBadgePresentation(patient);
          const purpose = getPurposeLabel(patient);
          const visitCount = patient.visit_count ?? (patient.patient_code ? '—' : 1);
          const rowTone = (patient.status === 'in' && vitals.row) ? vitals.row : (status?.row || 'bg-white dark:bg-gray-800/50');

          return (
            <tr
              key={patient.id}
              className={`border-b border-gray-200 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200 ${rowTone} hover:brightness-[0.98] dark:hover:brightness-110`}
            >
              <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 font-mono text-xs font-semibold dark:border-gray-700">
                {patient.patient_code || patient.id || '—'}
              </td>
              <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 font-semibold dark:border-gray-700">
                {patient.name || '—'} ({getAgeLabel(patient)}, {getGenderLabel(patient.gender)})
              </td>
              <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => onVisit(patient)}
                  className="inline-flex items-center gap-2 rounded-md border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-indigo-800 dark:bg-gray-900 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Visit Pad
                </button>
              </td>
              <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                {getRecentVisitLabel(patient)}
              </td>
              <td className="border-b border-gray-200 px-4 py-3 tabular-nums dark:border-gray-700">{visitCount}</td>
              <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">{getTimeLabel(patient, showDate)}</td>
              <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${status?.badge || 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}>
                  {status?.label || patient.status || '—'}
                </span>
              </td>
              <td className="whitespace-nowrap border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                <VitalsStatusBadge vitals={vitals} />
              </td>
              <td className="border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                <span className="block truncate" title={purpose || undefined}>{purpose || '—'}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  </div>
);

export default PatientListTable;
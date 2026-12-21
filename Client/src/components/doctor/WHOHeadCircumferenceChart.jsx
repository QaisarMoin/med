import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceDot,
  ReferenceLine
} from 'recharts';
import {
  Brain,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Info,
  Calendar,
  Edit3,
  X,
  Check,
  TrendingUp,
  Activity,
  RotateCcw
} from 'lucide-react';
import { getCurrentUser } from '../../utils/auth.util';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../../utils/formDraft.util';
import { useFormDraftSync } from '../../hooks/useFormDraft';
import {
  generateWHOChartData,
  calculateHCZScore,
  getExactAgeInMonths,
  getAgeFormatted,
  getClinicalInterpretation,
  getPercentile,
  getHCSDBandLabel
} from '../../utils/growthChartData';
import { patientAPI } from '../../services/api';
import toast from 'react-hot-toast';

/**
 * Custom Tooltip for WHO Reference Curves
 */
const CustomWHOChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;

  const month = label;
  const yr = Math.floor(month / 12);
  const mo = month % 12;
  const ageLabel = yr > 0 ? `${yr}y ${mo > 0 ? `${mo}m` : ''}` : `${mo} months`;

  // Map values
  const values = {};
  payload.forEach(p => {
    values[p.dataKey] = p.value;
  });

  return (
    <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-md p-3.5 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 text-xs min-w-[200px] z-50">
      <div className="font-bold text-gray-900 dark:text-gray-100 pb-1.5 mb-2 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
        <span>Age: {ageLabel} ({month}m)</span>
        <span className="text-[10px] text-gray-400 font-normal">WHO 2006</span>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between items-center text-red-500 font-medium">
          <span>+3 SD (99.9%):</span>
          <span>{values.zp3?.toFixed(1)} cm</span>
        </div>
        <div className="flex justify-between items-center text-orange-500 font-medium">
          <span>+2 SD (Macrocephaly):</span>
          <span>{values.zp2?.toFixed(1)} cm</span>
        </div>
        <div className="flex justify-between items-center text-gray-500 dark:text-gray-400">
          <span>+1 SD (84.1%):</span>
          <span>{values.zp1?.toFixed(1)} cm</span>
        </div>
        <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-1 py-0.5 rounded">
          <span>Median (50th):</span>
          <span>{values.z0?.toFixed(1)} cm</span>
        </div>
        <div className="flex justify-between items-center text-gray-500 dark:text-gray-400">
          <span>-1 SD (15.9%):</span>
          <span>{values.zm1?.toFixed(1)} cm</span>
        </div>
        <div className="flex justify-between items-center text-orange-500 font-medium">
          <span>-2 SD (Microcephaly):</span>
          <span>{values.zm2?.toFixed(1)} cm</span>
        </div>
        <div className="flex justify-between items-center text-red-500 font-medium">
          <span>-3 SD (0.1%):</span>
          <span>{values.zm3?.toFixed(1)} cm</span>
        </div>
      </div>
    </div>
  );
};

export default function WHOHeadCircumferenceChart({
  patient,
  onPatientUpdate,
  defaultExpanded = true
}) {
  const user = getCurrentUser();
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editHC, setEditHC] = useState('');
  const [isSavingHC, setIsSavingHC] = useState(false);

  const hcDraftKey = patient?.id ? buildDraftKey('growth_hc_form', { user, entityId: patient.id }) : null;
  const { clearDraft: clearHcDraft } = useFormDraftSync({
    draftKey: hcDraftKey,
    value: { editHC },
    enabled: Boolean(user?.id && patient?.id && isEditModalOpen),
  });

  // Determine active gender strictly from registered patient gender
  const patientGender = (patient?.gender || 'male').toLowerCase();
  const isGirl = patientGender.startsWith('f') || patientGender.startsWith('g');
  const effectiveGender = isGirl ? 'female' : 'male';
  const isBoy = !isGirl;

  // Compute metrics
  const dob = patient?.date_of_birth;
  const currentHC = patient?.head_circumference_cm !== null && patient?.head_circumference_cm !== undefined && patient?.head_circumference_cm !== ''
    ? parseFloat(patient.head_circumference_cm)
    : null;

  const ageMonthsExact = useMemo(() => getExactAgeInMonths(dob), [dob]);
  const ageFormatted = useMemo(() => getAgeFormatted(dob), [dob]);
  const isOlderThan5 = ageMonthsExact !== null && ageMonthsExact > 60;

  // Calculated Z-score & metrics
  const zScoreCalc = useMemo(() => {
    if (!dob || currentHC === null) return { zScore: null, median: null, isOutOfRange: false };
    return calculateHCZScore(effectiveGender, dob, currentHC);
  }, [effectiveGender, dob, currentHC]);

  const isOutOfRange = isOlderThan5 || zScoreCalc.isOutOfRange;

  const effectiveZScore = patient?.hc_z_score !== null && patient?.hc_z_score !== undefined
    ? parseFloat(patient.hc_z_score)
    : zScoreCalc.zScore;

  const percentile = useMemo(() => {
    if (isOutOfRange && currentHC !== null) return 'N/A (> 5y)';
    return getPercentile(effectiveZScore);
  }, [effectiveZScore, isOutOfRange, currentHC]);

  const clinicalInfo = useMemo(() => {
    return getClinicalInterpretation(effectiveZScore, isOutOfRange && currentHC !== null);
  }, [effectiveZScore, isOutOfRange, currentHC]);

  const sdBandLabel = useMemo(() => {
    if (isOutOfRange) return null;
    return getHCSDBandLabel(effectiveZScore);
  }, [effectiveZScore, isOutOfRange]);

  // Chart dataset (61 points, 0 to 60 months)
  const chartData = useMemo(() => generateWHOChartData(effectiveGender), [effectiveGender]);

  // Quick measurement edit handler
  const handleOpenEdit = () => {
    const saved = readFormDraft(hcDraftKey);
    setEditHC(saved?.editHC !== undefined ? String(saved.editHC) : (currentHC !== null ? String(currentHC) : ''));
    setIsEditModalOpen(true);
  };

  const handleSaveHC = async (e) => {
    e.preventDefault();
    const val = parseFloat(editHC);
    if (isNaN(val) || val < 10 || val > 80) {
      toast.error('Please enter a valid head circumference between 10 and 80 cm');
      return;
    }

    try {
      setIsSavingHC(true);
      const res = await patientAPI.updatePatient(patient.id, {
        head_circumference_cm: val
      });

      if (res?.success) {
        clearHcDraft(true);
        toast.success(`Head circumference saved: ${val} cm`);
        setIsEditModalOpen(false);
        if (onPatientUpdate) {
          onPatientUpdate({
            ...patient,
            head_circumference_cm: val,
            hc_z_score: res.data?.hc_z_score ?? null
          });
        }
      } else {
        toast.error(res?.message || 'Failed to save measurement');
      }
    } catch (err) {
      console.error('Error saving HC:', err);
      toast.error('Could not save measurement');
    } finally {
      setIsSavingHC(false);
    }
  };

  // Check if patient point is within chart bounds (0 to 60 months, 30 to 56 cm)
  const hasValidPoint = ageMonthsExact !== null && ageMonthsExact >= 0 && ageMonthsExact <= 60 && currentHC !== null;

  // Chart content JSX
  const renderChart = (chartHeight = 360) => (
    <div className="w-full relative" style={{ height: chartHeight }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 20, right: 30, left: 10, bottom: 25 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" className="dark:opacity-20" />

          <XAxis
            dataKey="month"
            type="number"
            domain={[0, 60]}
            ticks={[0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60]}
            tickFormatter={(m) => {
              if (m === 0) return '0 (Birth)';
              if (m % 12 === 0) return `${m / 12}y (${m}m)`;
              return `${m}m`;
            }}
            label={{
              value: 'Age in Months / Completed Years',
              position: 'insideBottom',
              offset: -12,
              style: { fontSize: '11px', fill: '#64748b', fontWeight: 600 }
            }}
            tick={{ fontSize: 10, fill: '#64748b' }}
            stroke="#cbd5e1"
          />

          <YAxis
            type="number"
            domain={[30, 56]}
            ticks={[30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56]}
            tickFormatter={(v) => `${v}`}
            label={{
              value: 'Head Circumference (cm)',
              angle: -90,
              position: 'insideLeft',
              offset: 5,
              style: { fontSize: '11px', fill: '#64748b', fontWeight: 600 }
            }}
            tick={{ fontSize: 10, fill: '#64748b' }}
            stroke="#cbd5e1"
          />

          <Tooltip content={<CustomWHOChartTooltip />} />

          {/* Crosshair guide lines if patient point exists */}
          {hasValidPoint && (
            <>
              <ReferenceLine
                x={ageMonthsExact}
                stroke="#6366f1"
                strokeDasharray="3 3"
                strokeWidth={1.5}
              />
              <ReferenceLine
                y={currentHC}
                stroke="#6366f1"
                strokeDasharray="3 3"
                strokeWidth={1.5}
              />
            </>
          )}

          {/* 7 Standard Deviation Reference Curves */}
          {/* +3 SD */}
          <Line
            type="monotone"
            dataKey="zp3"
            stroke="#ef4444"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            dot={false}
            name="+3 SD (Severe Macrocephaly)"
            isAnimationActive={false}
          />
          {/* +2 SD */}
          <Line
            type="monotone"
            dataKey="zp2"
            stroke="#f97316"
            strokeWidth={2}
            dot={false}
            name="+2 SD (Macrocephaly Threshold)"
            isAnimationActive={false}
          />
          {/* +1 SD */}
          <Line
            type="monotone"
            dataKey="zp1"
            stroke="#94a3b8"
            strokeDasharray="2 2"
            strokeWidth={1.2}
            dot={false}
            name="+1 SD"
            isAnimationActive={false}
          />
          {/* Median / 0 SD */}
          <Line
            type="monotone"
            dataKey="z0"
            stroke="#10b981"
            strokeWidth={2.8}
            dot={false}
            name="Median (50th %ile)"
            isAnimationActive={false}
          />
          {/* -1 SD */}
          <Line
            type="monotone"
            dataKey="zm1"
            stroke="#94a3b8"
            strokeDasharray="2 2"
            strokeWidth={1.2}
            dot={false}
            name="-1 SD"
            isAnimationActive={false}
          />
          {/* -2 SD */}
          <Line
            type="monotone"
            dataKey="zm2"
            stroke="#f97316"
            strokeWidth={2}
            dot={false}
            name="-2 SD (Microcephaly Threshold)"
            isAnimationActive={false}
          />
          {/* -3 SD */}
          <Line
            type="monotone"
            dataKey="zm3"
            stroke="#ef4444"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            dot={false}
            name="-3 SD (Severe Microcephaly)"
            isAnimationActive={false}
          />

          {/* Patient Measurement Dot */}
          {hasValidPoint && (
            <ReferenceDot
              x={ageMonthsExact}
              y={currentHC}
              r={7}
              fill={clinicalInfo.dotColor}
              stroke="#ffffff"
              strokeWidth={3}
              label={{
                value: `Patient: ${currentHC} cm (${ageMonthsExact.toFixed(1)}m)`,
                position: ageMonthsExact > 45 ? 'left' : 'top',
                offset: 12,
                fill: clinicalInfo.dotColor,
                fontSize: 11,
                fontWeight: 700
              }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-indigo-100 dark:border-indigo-950/60 overflow-hidden transition-all duration-300">
      {/* ─── Header Strip ─── */}
      <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-gray-700/60 bg-gradient-to-r from-indigo-50/40 via-purple-50/20 to-transparent dark:from-indigo-950/30 dark:via-purple-950/10 dark:to-transparent flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                WHO Head Circumference-for-Age Growth Chart
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                0 – 5 Years (WHO MGRS)
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Pediatric Neurology Standard Reference Curves (-3 SD to +3 SD)
            </p>
          </div>
        </div>

        {/* Right actions */}
        <div className="flex items-center space-x-2">
          {/* Read-only Gender Curve Badge (derived from patient registration) */}
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border shadow-xs select-none ${
              isBoy
                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                : 'bg-pink-50 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800'
            }`}
            title={`WHO Reference Standard: ${isBoy ? 'Boy (0-5 Years)' : 'Girl (0-5 Years)'} (from patient registration)`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isBoy ? 'bg-blue-500 ring-2 ring-blue-200 dark:ring-blue-900/60' : 'bg-pink-500 ring-2 ring-pink-200 dark:ring-pink-900/60'
              }`}
            />
            <span>{isBoy ? '👦 Boy (0-5y)' : '👧 Girl (0-5y)'}</span>
          </div>

          {/* Quick measurement update button */}
          <button
            type="button"
            onClick={handleOpenEdit}
            className="px-2.5 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-lg transition-colors flex items-center gap-1.5"
            title="Update Head Circumference"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Update HC</span>
          </button>

          {/* Fullscreen modal toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="p-1.5 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors"
            title="Expand Fullscreen Chart"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          {/* Collapse/Expand toggle */}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors"
            title={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* ─── Metrics Summary Strip ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3 p-3.5 sm:p-4 bg-gray-50/70 dark:bg-gray-900/40 border-b border-gray-100 dark:border-gray-700/50 text-xs">
        {/* Metric 1: Head Circumference */}
        <div className="bg-white dark:bg-gray-800/80 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-xs">
          <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">Measured HC</span>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
            <span className="text-base font-extrabold text-gray-900 dark:text-white">
              {currentHC !== null ? `${currentHC} cm` : '—'}
            </span>
            {currentHC !== null && sdBandLabel && (
              <span className="text-xs font-bold" style={{ color: clinicalInfo.dotColor }}>
                ({sdBandLabel})
              </span>
            )}
          </div>
          <span className="text-[10px] text-gray-400">
            {zScoreCalc.median ? `Median: ${zScoreCalc.median} cm` : 'WHO 50th'}
          </span>
        </div>

        {/* Metric 2: Exact Age */}
        <div className="bg-white dark:bg-gray-800/80 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-xs">
          <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">Age at Measurement</span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-base font-extrabold text-indigo-600 dark:text-indigo-400">
              {ageFormatted}
            </span>
          </div>
          <span className="text-[10px] text-gray-400">
            {ageMonthsExact !== null ? `${ageMonthsExact.toFixed(1)} months` : 'DOB pending'}
          </span>
        </div>

        {/* Metric 3: WHO Z-score */}
        <div className="bg-white dark:bg-gray-800/80 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-xs">
          <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">WHO Z-Score</span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-base font-extrabold" style={{ color: clinicalInfo.dotColor }}>
              {effectiveZScore !== null 
                ? `${effectiveZScore > 0 ? '+' : ''}${effectiveZScore.toFixed(2)} SD` 
                : (isOutOfRange && currentHC !== null ? 'Out of Range' : '—')}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400">
            {isOutOfRange && currentHC !== null ? 'Age > 60 months' : clinicalInfo.shortLabel}
          </span>
        </div>

        {/* Metric 4: Percentile */}
        <div className="bg-white dark:bg-gray-800/80 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-xs">
          <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">Percentile</span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-base font-extrabold text-gray-900 dark:text-white">
              {percentile}
            </span>
          </div>
          <span className="text-[10px] text-gray-400">
            {isOutOfRange && currentHC !== null ? 'WHO Limit: 0–5 Yrs' : 'Normal: 2.3rd – 97.7th'}
          </span>
        </div>

        {/* Metric 5: Clinical Status pill (spans 2 cols on mobile) */}
        <div className="col-span-2 sm:col-span-4 lg:col-span-1 bg-white dark:bg-gray-800/80 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-xs flex flex-col justify-center">
          <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">Classification</span>
          <div className="mt-1">
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${clinicalInfo.badgeColor}`}>
              {clinicalInfo.severity === 'critical' || clinicalInfo.severity === 'warning' ? (
                <AlertTriangle className="w-3 h-3 flex-shrink-0" />
              ) : (
                <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
              )}
              <span className="truncate">{clinicalInfo.shortLabel}</span>
            </span>
          </div>
        </div>
      </div>

      {/* ─── Expandable Chart Body ─── */}
      {isExpanded && (
        <div className="p-4 sm:p-6 space-y-4">
          {/* Missing data warning */}
          {!dob && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <Info className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-semibold">Patient Date of Birth is missing</p>
                <p className="mt-0.5 text-amber-700/80 dark:text-amber-400/80">
                  Exact age in months is required to plot the patient measurement dot on the WHO Growth Chart. Please register DOB in patient details.
                </p>
              </div>
            </div>
          )}

          {dob && currentHC === null && (
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 flex items-center justify-between gap-3 text-xs text-blue-800 dark:text-blue-300">
              <div className="flex items-start gap-2.5">
                <Activity className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold">No Head Circumference recorded for this visit</p>
                  <p className="mt-0.5 text-blue-700/80 dark:text-blue-400/80">
                    Click "Update HC" to measure and plot the patient's point right now.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleOpenEdit}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors flex-shrink-0 shadow-xs"
              >
                Record Measurement
              </button>
            </div>
          )}

          {isOlderThan5 && (
            <div className="p-3 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-start gap-2.5 text-xs text-gray-700 dark:text-gray-300">
              <Info className="w-4 h-4 text-gray-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-semibold">Patient is older than 5 years ({ageFormatted})</p>
                <p className="mt-0.5 text-gray-500 dark:text-gray-400">
                  The WHO Child Growth Standards specifically cover ages 0 to 60 months (0 to 5 years). For children older than 5 years, reference charts such as CDC or Indian Academy of Pediatrics (IAP) charts are typically used.
                </p>
              </div>
            </div>
          )}

          {/* The Recharts Graphic */}
          {renderChart(380)}

          {/* Interactive Legend Strip */}
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800 text-[11px] flex flex-wrap items-center justify-between gap-y-2 gap-x-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-medium">
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-red-500 inline-block border-t border-dashed border-red-500"></span>
                <span className="text-gray-600 dark:text-gray-400">±3 SD (Severe Limits)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-orange-500 inline-block"></span>
                <span className="text-gray-600 dark:text-gray-400">±2 SD (Micro/Macro Thresholds)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-emerald-500 inline-block"></span>
                <span className="text-gray-800 dark:text-gray-200 font-bold">Median (50th %ile)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-slate-400 inline-block border-t border-dotted border-slate-400"></span>
                <span className="text-gray-500">±1 SD</span>
              </div>
              {hasValidPoint && (
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full inline-block border border-white" style={{ backgroundColor: clinicalInfo.dotColor }}></span>
                  <span className="font-bold text-gray-900 dark:text-white">Patient Point ({currentHC} cm)</span>
                </div>
              )}
            </div>

            <div className="text-[10px] text-gray-400">
              WHO Multi-Centre Growth Reference Study (MGRS)
            </div>
          </div>

          {/* Clinical Guidance Box */}
          {hasValidPoint && (
            <div className={`p-3.5 rounded-xl border flex items-start gap-3 text-xs ${
              clinicalInfo.severity === 'critical'
                ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
                : clinicalInfo.severity === 'warning'
                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
            }`}>
              <div className="mt-0.5">
                {clinicalInfo.severity === 'critical' || clinicalInfo.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                )}
              </div>
              <div className="space-y-1">
                <div className="font-bold">
                  Clinical Assessment: {clinicalInfo.classification}
                </div>
                <p className="leading-relaxed opacity-90">
                  {clinicalInfo.advice}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Fullscreen Modal ─── */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-fadeIn"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-5xl max-h-[92vh] overflow-y-auto p-5 sm:p-7 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                  <Brain className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900 dark:text-white">
                    WHO Head Circumference Growth Chart (0 – 5 Years)
                  </h2>
                  <p className="text-xs text-gray-500">
                    Patient: <span className="font-semibold text-gray-800 dark:text-gray-200">{patient?.name}</span> • Gender: <span className="font-semibold text-gray-800 dark:text-gray-200 capitalize">{patient?.gender || (isBoy ? 'Boy' : 'Girl')} ({isBoy ? 'Boy Curve' : 'Girl Curve'})</span> • Age: {ageFormatted} ({ageMonthsExact ? `${ageMonthsExact.toFixed(1)}m` : '—'}) • Measured: {currentHC ? `${currentHC} cm` : '—'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <Minimize2 className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Chart */}
            <div className="pt-2">
              {renderChart(500)}
            </div>

            {/* Modal Guidance Footer */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex justify-between items-center text-xs text-gray-500">
              <span>Standard Deviation lines: -3 SD (Red), -2 SD (Orange), 0 SD Median (Green), +2 SD (Orange), +3 SD (Red)</span>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors"
              >
                Close Fullscreen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Inline Edit Measurement Modal ─── */}
      {isEditModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setIsEditModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-sm p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-500" />
                Update Head Circumference
              </h4>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHC} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                  Head Circumference (cm)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="10"
                    max="80"
                    value={editHC}
                    onChange={(e) => setEditHC(e.target.value)}
                    placeholder="e.g. 42.5"
                    autoFocus
                    required
                    className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-gray-400 font-medium pointer-events-none">
                    cm
                  </span>
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  WHO standard range: 30 to 56 cm (0 to 60 months).
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearForm('Are you sure you want to clear this head circumference form?')) return;
                    clearHcDraft(true);
                    setEditHC('');
                    toast.success('Form cleared');
                  }}
                  className="px-3 py-2 text-xs font-semibold text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-xl transition-colors inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear Form</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingHC}
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingHC ? (
                    'Saving...'
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Save & Plot
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

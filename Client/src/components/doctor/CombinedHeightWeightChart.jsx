import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceDot,
  ReferenceLine,
} from 'recharts';
import {
  Ruler,
  Scale,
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
  RotateCcw,
} from 'lucide-react';
import { getCurrentUser } from '../../utils/auth.util';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../../utils/formDraft.util';
import { useFormDraftSync } from '../../hooks/useFormDraft';
import {
  generateCombinedChartData,
  evaluateMeasurementPercentile,
  getExactAgeInMonths,
  getAgeFormatted,
  isMaleGender,
} from '../../utils/combinedGrowthData';
import { patientAPI } from '../../services/api';
import toast from 'react-hot-toast';

const parseSafeVitals = (raw) => {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
};

const PatientDotLabel = ({ viewBox, text, color, alignRight = true, dy = 0 }) => {
  if (!viewBox || viewBox.x === undefined || viewBox.y === undefined) return null;
  const paddingX = 6;
  const boxHeight = 18;
  const approxWidth = text.length * 6.3 + paddingX * 2;
  const xStart = alignRight ? viewBox.x + 11 : viewBox.x - 11 - approxWidth;
  const yStart = viewBox.y - boxHeight / 2 + dy;

  return (
    <g style={{ pointerEvents: 'none' }}>
      <rect
        x={xStart}
        y={yStart}
        width={approxWidth}
        height={boxHeight}
        rx={5}
        fill="#ffffff"
        fillOpacity={0.96}
        stroke={color}
        strokeWidth={1.3}
      />
      <text
        x={xStart + approxWidth / 2}
        y={yStart + 12.5}
        textAnchor="middle"
        fill={color}
        fontSize={10.5}
        fontWeight={700}
      >
        {text}
      </text>
    </g>
  );
};

const AGE_YEAR_TICKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

const SEVERITY_BADGE_STYLES = {
  danger: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  warning: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  info: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
  normal: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  neutral: 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
};

const renderSeverityIcon = (severity) => {
  if (severity === 'danger' || severity === 'warning') {
    return <AlertTriangle className="w-3.5 h-3.5 shrink-0" />;
  }
  if (severity === 'normal') {
    return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />;
  }
  return <Info className="w-3.5 h-3.5 shrink-0" />;
};

const CustomCombinedTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const ageYr = Number(label);
  const wholeYears = Math.floor(ageYr);
  const halfMonths = Math.round((ageYr - wholeYears) * 12);
  const ageText =
    ageYr === 0
      ? '0 yrs (Birth)'
      : halfMonths > 0
        ? `${wholeYears}y ${halfMonths}m`
        : `${wholeYears} yr${wholeYears !== 1 ? 's' : ''}`;

  return (
    <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-md p-3 rounded-xl border border-gray-200 dark:border-gray-700 shadow-xl text-xs z-50 min-w-[230px]">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 pb-1.5 mb-2">
        <span className="font-bold text-gray-800 dark:text-gray-100">Age: {ageText}</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
          {row.source}
        </span>
      </div>

      <div className="mb-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1">
          Height (cm)
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
          <span className="text-gray-500">97th: <b className="text-gray-800 dark:text-gray-200">{row.h_p97}</b></span>
          <span className="text-gray-500">75th: <b className="text-gray-800 dark:text-gray-200">{row.h_p75}</b></span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">50th: {row.h_p50}</span>
          <span className="text-gray-500">25th: <b className="text-gray-800 dark:text-gray-200">{row.h_p25}</b></span>
          <span className="text-red-600 dark:text-red-400 font-semibold col-span-2">3rd (Short): {row.h_p3} cm</span>
        </div>
      </div>

      <div className="pt-1.5 border-t border-gray-100 dark:border-gray-800">
        <div className="text-[10px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-1">
          Weight (kg)
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
          <span className="text-gray-500">97th: <b className="text-gray-800 dark:text-gray-200">{row.w_p97}</b></span>
          <span className="text-gray-500">75th: <b className="text-gray-800 dark:text-gray-200">{row.w_p75}</b></span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">50th: {row.w_p50}</span>
          <span className="text-gray-500">25th: <b className="text-gray-800 dark:text-gray-200">{row.w_p25}</b></span>
          <span className="text-red-600 dark:text-red-400 font-semibold col-span-2">3rd (Low): {row.w_p3} kg</span>
        </div>
      </div>
    </div>
  );
};

const CombinedHeightWeightChart = ({ patient, onPatientUpdate, defaultExpanded = true }) => {
  const user = getCurrentUser();
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editHeight, setEditHeight] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const hwDraftKey = patient?.id ? buildDraftKey('growth_hw_form', { user, entityId: patient.id }) : null;
  const { clearDraft: clearHwDraft } = useFormDraftSync({
    draftKey: hwDraftKey,
    value: { editHeight, editWeight },
    enabled: Boolean(user?.id && patient?.id && isEditModalOpen),
  });

  const isBoy = useMemo(() => isMaleGender(patient?.gender), [patient?.gender]);

  // Resolve current Height (cm) & Weight (kg) from patient + nested vitals safely
  const { currentHeight, currentWeight } = useMemo(() => {
    const pV = parseSafeVitals(patient?.vitals);
    const bh = parseSafeVitals(patient?.birth_history);
    const bhV = parseSafeVitals(bh?.vitals);

    const rawH = patient?.height ?? patient?.height_cm ?? pV?.height ?? bhV?.height;
    const rawW = patient?.weight ?? pV?.weight ?? bhV?.weight;

    const parsedH = rawH !== null && rawH !== undefined && rawH !== '' ? parseFloat(rawH) : null;
    const parsedW = rawW !== null && rawW !== undefined && rawW !== '' ? parseFloat(rawW) : null;

    return {
      currentHeight: parsedH !== null && !Number.isNaN(parsedH) ? parsedH : null,
      currentWeight: parsedW !== null && !Number.isNaN(parsedW) ? parsedW : null,
    };
  }, [patient]);

  const dob = patient?.date_of_birth;
  const ageFormatted = useMemo(() => getAgeFormatted(dob), [dob]);
  const ageMonthsExact = useMemo(() => getExactAgeInMonths(dob), [dob]);
  const ageYearsExact = useMemo(
    () => (ageMonthsExact !== null ? Number((ageMonthsExact / 12).toFixed(2)) : null),
    [ageMonthsExact]
  );

  const heightEval = useMemo(
    () => evaluateMeasurementPercentile('height', patient?.gender, dob, currentHeight),
    [patient?.gender, dob, currentHeight]
  );

  const weightEval = useMemo(
    () => evaluateMeasurementPercentile('weight', patient?.gender, dob, currentWeight),
    [patient?.gender, dob, currentWeight]
  );

  const chartData = useMemo(() => generateCombinedChartData(patient?.gender), [patient?.gender]);
  const lastIndex = chartData.length - 1;

  const isAgeInRange = ageYearsExact !== null && ageYearsExact >= 0 && ageYearsExact <= 18;
  const hasHeightPoint = isAgeInRange && currentHeight !== null && currentHeight >= 1 && currentHeight <= 250;
  const hasWeightPoint = isAgeInRange && currentWeight !== null && currentWeight >= 1 && currentWeight <= 635;

  const { heightLabelDy, weightLabelDy } = useMemo(() => {
    if (!hasHeightPoint || !hasWeightPoint) return { heightLabelDy: 0, weightLabelDy: 0 };
    const diff = currentHeight - currentWeight;
    if (Math.abs(diff) >= 16) return { heightLabelDy: 0, weightLabelDy: 0 };
    return diff >= 0
      ? { heightLabelDy: -11, weightLabelDy: 11 }
      : { heightLabelDy: 11, weightLabelDy: -11 };
  }, [hasHeightPoint, hasWeightPoint, currentHeight, currentWeight]);

  const { yMax, yTicks } = useMemo(() => {
    const baseMax = isBoy ? 195 : 175;
    const peakPoint = Math.max(
      baseMax,
      hasHeightPoint ? currentHeight + 5 : 0,
      hasWeightPoint ? currentWeight + 5 : 0
    );
    const roundedMax = Math.ceil(peakPoint / 10) * 10;
    const finalMax = Math.max(baseMax, roundedMax);
    const ticks = [];
    for (let v = 0; v <= finalMax; v += 10) {
      ticks.push(v);
    }
    return { yMax: finalMax, yTicks: ticks };
  }, [isBoy, hasHeightPoint, hasWeightPoint, currentHeight, currentWeight]);

  const activeStandardLabel = useMemo(() => {
    if (ageYearsExact === null) return 'WHO 2006 (0–5y) + IAP 2015 (5–18y)';
    if (ageYearsExact > 18) return 'Outside 0–18y Reference';
    return ageYearsExact < 5 ? 'WHO 2006 MGRS (< 5y)' : 'IAP 2015 Indian Ref (5–18y)';
  }, [ageYearsExact]);

  const handleOpenEdit = () => {
    const saved = readFormDraft(hwDraftKey);
    if (saved) {
      setEditHeight(saved.editHeight ?? '');
      setEditWeight(saved.editWeight ?? '');
    } else {
      setEditHeight(currentHeight !== null ? String(currentHeight) : '');
      setEditWeight(currentWeight !== null ? String(currentWeight) : '');
    }
    setIsEditModalOpen(true);
  };

  const handleSaveMeasurements = async (e) => {
    e.preventDefault();

    const trimmedH = String(editHeight || '').trim();
    const trimmedW = String(editWeight || '').trim();

    let nextHeight = null;
    if (trimmedH !== '') {
      const valH = parseFloat(trimmedH);
      if (Number.isNaN(valH) || valH < 1 || valH > 250) {
        toast.error('Please enter a valid height between 1 and 250 cm');
        return;
      }
      nextHeight = valH;
    }

    let nextWeight = null;
    if (trimmedW !== '') {
      const valW = parseFloat(trimmedW);
      if (Number.isNaN(valW) || valW < 1 || valW > 635) {
        toast.error('Please enter a valid weight between 1 and 635 kg');
        return;
      }
      nextWeight = valW;
    }

    if (nextHeight === null && nextWeight === null) {
      toast.error('Please enter Height (cm) or Weight (kg)');
      return;
    }

    try {
      setIsSaving(true);
      const payload = { preserve_status: true };
      if (trimmedH !== '' || currentHeight !== null) {
        payload.height = nextHeight !== null ? String(nextHeight) : '';
        payload.height_cm = nextHeight;
      }
      if (trimmedW !== '' || currentWeight !== null) {
        payload.weight = nextWeight !== null ? String(nextWeight) : '';
      }

      const res = await patientAPI.updatePatient(patient.id, payload);
      if (res?.success) {
        clearHwDraft(true);
        toast.success('Height & Weight updated');
        setIsEditModalOpen(false);
        if (onPatientUpdate) {
          const existingVitals = parseSafeVitals(patient?.vitals);
          const mergedVitals = {
            ...existingVitals,
            ...(payload.height !== undefined ? { height: nextHeight } : {}),
            ...(payload.weight !== undefined ? { weight: nextWeight } : {}),
          };
          onPatientUpdate({
            ...patient,
            ...(res.data?.patient || res.data || {}),
            ...(payload.height_cm !== undefined ? { height_cm: nextHeight, height: nextHeight !== null ? String(nextHeight) : null } : {}),
            ...(payload.weight !== undefined ? { weight: nextWeight !== null ? String(nextWeight) : null } : {}),
            vitals: mergedVitals,
          });
        }
      } else {
        toast.error(res?.message || 'Failed to update Height & Weight');
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Error updating Height & Weight');
    } finally {
      setIsSaving(false);
    }
  };

  // Renders subtle end-of-curve label at 18.0y (right margin) matching standard pediatric charts
  const makeEndLabelRenderer = (labelText, color, bold = false) => (props) => {
    if (props.index !== lastIndex) return null;
    return (
      <text
        key={`${props.dataKey}-end-label`}
        x={props.cx + 6}
        y={props.cy + 3}
        fill={color}
        fontSize={bold ? 10 : 9.5}
        fontWeight={bold ? 700 : 600}
      >
        {labelText}
      </text>
    );
  };

  const renderChart = (chartHeight = 440) => (
    <div className="w-full relative" style={{ height: chartHeight }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 26, right: 138, left: 10, bottom: 26 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" className="dark:opacity-20" />

          <XAxis
            dataKey="ageYears"
            type="number"
            domain={[0, 18]}
            ticks={AGE_YEAR_TICKS}
            tickFormatter={(yr) => `${yr}`}
            label={{
              value: 'Age in Years (0–18)',
              position: 'insideBottom',
              offset: -14,
              style: { fontSize: '11px', fill: '#64748b', fontWeight: 600 },
            }}
            tick={{ fontSize: 10, fill: '#64748b' }}
            stroke="#cbd5e1"
          />

          <YAxis
            type="number"
            domain={[0, yMax]}
            ticks={yTicks}
            tickFormatter={(v) => `${v}`}
            label={{
              value: 'Height (cm) & Weight (kg)',
              angle: -90,
              position: 'insideLeft',
              offset: 4,
              style: { fontSize: '11px', fill: '#64748b', fontWeight: 600 },
            }}
            tick={{ fontSize: 10, fill: '#64748b' }}
            stroke="#cbd5e1"
          />

          <Tooltip content={<CustomCombinedTooltip />} />

          {/* Vertical 5-year transition subtle marker */}
          <ReferenceLine
            x={5}
            stroke="#94a3b8"
            strokeDasharray="2 4"
            strokeWidth={1}
            label={{
              value: 'WHO | IAP (5y)',
              position: 'top',
              fill: '#64748b',
              fontSize: 9,
              fontWeight: 600,
            }}
          />

          {/* Patient Age Vertical Crosshair */}
          {(hasHeightPoint || hasWeightPoint) && (
            <ReferenceLine
              x={ageYearsExact}
              stroke="#6366f1"
              strokeDasharray="3 3"
              strokeWidth={1.5}
            />
          )}

          {/* ─── Upper 7 Percentile Curves: Height (cm) ─── */}
          <Line type="monotone" dataKey="h_p97" stroke="#64748b" strokeWidth={1.2} dot={makeEndLabelRenderer('97', '#475569')} isAnimationActive={false} />
          <Line type="monotone" dataKey="h_p90" stroke="#64748b" strokeWidth={1.1} dot={makeEndLabelRenderer('90', '#64748b')} isAnimationActive={false} />
          <Line type="monotone" dataKey="h_p75" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth={1.1} dot={makeEndLabelRenderer('75', '#64748b')} isAnimationActive={false} />
          <Line type="monotone" dataKey="h_p50" stroke="#10b981" strokeWidth={2.2} dot={makeEndLabelRenderer('50', '#059669', true)} isAnimationActive={false} />
          <Line type="monotone" dataKey="h_p25" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth={1.1} dot={makeEndLabelRenderer('25', '#64748b')} isAnimationActive={false} />
          <Line type="monotone" dataKey="h_p10" stroke="#64748b" strokeWidth={1.1} dot={makeEndLabelRenderer('10', '#64748b')} isAnimationActive={false} />
          <Line
            type="monotone"
            dataKey="h_p3"
            stroke="#dc2626"
            strokeWidth={2.3}
            dot={makeEndLabelRenderer('3 (Short below this line)', '#dc2626', true)}
            isAnimationActive={false}
          />

          {/* ─── Lower 7 Percentile Curves: Weight (kg) ─── */}
          <Line type="monotone" dataKey="w_p97" stroke="#475569" strokeWidth={1.3} dot={makeEndLabelRenderer('97', '#475569')} isAnimationActive={false} />
          <Line type="monotone" dataKey="w_p90" stroke="#64748b" strokeWidth={1.1} dot={makeEndLabelRenderer('90', '#64748b')} isAnimationActive={false} />
          <Line type="monotone" dataKey="w_p75" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth={1.1} dot={makeEndLabelRenderer('75', '#64748b')} isAnimationActive={false} />
          <Line type="monotone" dataKey="w_p50" stroke="#0d9488" strokeWidth={2.1} dot={makeEndLabelRenderer('50', '#0d9488', true)} isAnimationActive={false} />
          <Line type="monotone" dataKey="w_p25" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth={1.1} dot={makeEndLabelRenderer('25', '#64748b')} isAnimationActive={false} />
          <Line type="monotone" dataKey="w_p10" stroke="#64748b" strokeWidth={1.1} dot={makeEndLabelRenderer('10', '#64748b')} isAnimationActive={false} />
          <Line
            type="monotone"
            dataKey="w_p3"
            stroke="#dc2626"
            strokeWidth={2.0}
            dot={makeEndLabelRenderer('3', '#dc2626', true)}
            isAnimationActive={false}
          />

          {/* Patient Height Measurement Dot */}
          {hasHeightPoint && (
            <ReferenceDot
              x={ageYearsExact}
              y={currentHeight}
              r={6}
              fill={heightEval.dotColor}
              stroke="#ffffff"
              strokeWidth={2.5}
              label={(
                <PatientDotLabel
                  text={`Ht: ${currentHeight} cm`}
                  color={heightEval.dotColor}
                  alignRight={ageYearsExact <= 13}
                  dy={heightLabelDy}
                />
              )}
            />
          )}

          {/* Patient Weight Measurement Dot */}
          {hasWeightPoint && (
            <ReferenceDot
              x={ageYearsExact}
              y={currentWeight}
              r={6}
              fill={weightEval.dotColor}
              stroke="#ffffff"
              strokeWidth={2.5}
              label={(
                <PatientDotLabel
                  text={`Wt: ${currentWeight} kg`}
                  color={weightEval.dotColor}
                  alignRight={ageYearsExact <= 13}
                  dy={weightLabelDy}
                />
              )}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-indigo-100 dark:border-indigo-950/60 overflow-hidden transition-all duration-300">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-gray-700/60 bg-gradient-to-r from-indigo-50/40 via-sky-50/20 to-transparent dark:from-indigo-950/30 dark:via-sky-950/10 dark:to-transparent flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-500/20">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                WHO 2006 &amp; IAP 2015 Combined Height &amp; Weight Chart
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                0 – 18 Years (3rd–97th %ile)
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Stitched WHO MGRS (0–5y) + IAP 2015 Khadilkar (5–18y) Reference Curves
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-2">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border shadow-xs select-none ${
              isBoy
                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                : 'bg-pink-50 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isBoy ? 'bg-blue-500 ring-2 ring-blue-200 dark:ring-blue-900/60' : 'bg-pink-500 ring-2 ring-pink-200 dark:ring-pink-900/60'
              }`}
            />
            <span>{isBoy ? 'Boys (0–18y)' : 'Girls (0–18y)'}</span>
          </div>

          <button
            type="button"
            onClick={handleOpenEdit}
            className="px-2.5 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors flex items-center gap-1.5"
            title="Update Height / Weight"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Update Height / Weight</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="p-1.5 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors"
            title="Expand Fullscreen Chart"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors"
            title={isExpanded ? 'Collapse Chart' : 'Expand Chart'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="px-4 sm:px-5 py-3 bg-gray-50/70 dark:bg-gray-900/30 border-b border-gray-100 dark:border-gray-700/50 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Height Summary */}
        <div className="p-2.5 rounded-xl bg-white dark:bg-gray-800/80 border border-gray-100 dark:border-gray-700/60 flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Ruler className="w-3 h-3 text-indigo-500" /> Measured Height
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-base font-extrabold text-gray-900 dark:text-white">
                {currentHeight !== null ? `${currentHeight} cm` : '—'}
              </span>
              {heightEval.percentileLabel !== '—' && (
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                  {heightEval.percentileLabel} %ile
                </span>
              )}
            </div>
            {heightEval.median && (
              <div className="text-[10px] text-gray-400">Median: {heightEval.median} cm</div>
            )}
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${SEVERITY_BADGE_STYLES[heightEval.severity]}`}
          >
            {renderSeverityIcon(heightEval.severity)}
            <span>{heightEval.bandLabel}</span>
          </span>
        </div>

        {/* Weight Summary */}
        <div className="p-2.5 rounded-xl bg-white dark:bg-gray-800/80 border border-gray-100 dark:border-gray-700/60 flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1">
              <Scale className="w-3 h-3 text-teal-500" /> Measured Weight
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-base font-extrabold text-gray-900 dark:text-white">
                {currentWeight !== null ? `${currentWeight} kg` : '—'}
              </span>
              {weightEval.percentileLabel !== '—' && (
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                  {weightEval.percentileLabel} %ile
                </span>
              )}
            </div>
            {weightEval.median && (
              <div className="text-[10px] text-gray-400">Median: {weightEval.median} kg</div>
            )}
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${SEVERITY_BADGE_STYLES[weightEval.severity]}`}
          >
            {renderSeverityIcon(weightEval.severity)}
            <span>{weightEval.bandLabel}</span>
          </span>
        </div>

        {/* Age & Reference Summary */}
        <div className="p-2.5 rounded-xl bg-white dark:bg-gray-800/80 border border-gray-100 dark:border-gray-700/60 flex flex-col justify-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1">
            <Calendar className="w-3 h-3" /> Age &amp; Reference Basis
          </div>
          <div className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">
            {dob ? `${ageFormatted} (${ageYearsExact ?? 0} yrs)` : 'DOB Missing'}
          </div>
          <div className="text-[10px] text-gray-400 truncate">{activeStandardLabel}</div>
        </div>
      </div>

      {/* Collapsible Graph Body */}
      {isExpanded && (
        <div className="p-4 sm:p-5">
          {!dob && (
            <div className="mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Date of Birth is missing. Add patient DOB to plot current Height &amp; Weight on the 0–18 year curves.</span>
            </div>
          )}

          {ageYearsExact !== null && ageYearsExact > 18 && (
            <div className="mb-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <Info className="w-4 h-4 text-slate-500 shrink-0" />
              <span>Patient age ({ageFormatted}) exceeds the 0–18 year WHO/IAP reference chart range.</span>
            </div>
          )}

          {dob && isAgeInRange && !hasHeightPoint && !hasWeightPoint && (
            <div className="mb-3 p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900 flex items-center justify-between gap-2 text-xs text-teal-800 dark:text-teal-200">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-teal-600 shrink-0" />
                <span>No Height or Weight recorded yet for this patient.</span>
              </div>
              <button
                type="button"
                onClick={handleOpenEdit}
                className="font-bold underline hover:text-teal-900 dark:hover:text-white shrink-0"
              >
                + Record Now
              </button>
            </div>
          )}

          {renderChart(440)}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-500 dark:text-gray-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-0.5 bg-red-600 inline-block" /> 3rd %ile (Short / Underweight threshold)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-0.5 bg-emerald-600 inline-block" /> 50th %ile (Median)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" /> Upper curves: Height (cm) • Lower curves: Weight (kg)
              </span>
            </div>
            <span>WHO 2006 (0–5y) • IAP 2015 (5–18y)</span>
          </div>
        </div>
      )}

      {/* Fullscreen Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl w-full max-w-6xl max-h-[95vh] overflow-y-auto shadow-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100 dark:border-gray-800">
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  WHO 2006 &amp; IAP 2015 Combined {isBoy ? 'Boys' : 'Girls'} Chart (0–18 Years)
                </h2>
                <p className="text-xs text-gray-500">
                  Patient: <strong className="text-gray-700 dark:text-gray-300">{patient?.name}</strong> • Age: {ageFormatted}
                  {currentHeight !== null ? ` • Height: ${currentHeight} cm (${heightEval.percentileLabel})` : ''}
                  {currentWeight !== null ? ` • Weight: ${currentWeight} kg (${weightEval.percentileLabel})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors"
                title="Exit Fullscreen"
              >
                <Minimize2 className="w-5 h-5" />
              </button>
            </div>
            {renderChart(580)}
          </div>
        </div>
      )}

      {/* Quick Update Height / Weight Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-sm shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between bg-teal-50/50 dark:bg-teal-950/30">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Update Height &amp; Weight</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMeasurements} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                  Height (cm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="250"
                  value={editHeight}
                  onChange={(e) => setEditHeight(e.target.value)}
                  placeholder="e.g. 115.5 (1 – 250 cm)"
                  className="w-full px-3.5 py-2.5 text-sm font-semibold border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="635"
                  value={editWeight}
                  onChange={(e) => setEditWeight(e.target.value)}
                  placeholder="e.g. 21.5 (1 – 635 kg)"
                  className="w-full px-3.5 py-2.5 text-sm font-semibold border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearForm('Are you sure you want to clear this measurement form?')) return;
                    clearHwDraft(true);
                    setEditHeight('');
                    setEditWeight('');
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
                  className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Vitals'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CombinedHeightWeightChart;


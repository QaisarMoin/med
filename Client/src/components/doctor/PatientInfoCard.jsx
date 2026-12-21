import React from 'react';
import { HeartPulse, Activity, Phone, Mail, MapPin, Calendar, Weight, Ruler, Thermometer, Droplets, Baby, Brain, CalendarDays, TrendingUp, Edit3 } from 'lucide-react';
import PatientReportsViewer from './PatientReportsViewer';
import { clinicSettingsAPI } from '../../services/api';
import { getPatientHCDisplay } from '../../utils/growthChartData';
import { formatDateIST, toMomentIST } from '../../utils/date.util';
import { derivePatientVitals } from '../../utils/patientVitals.util';

// Added by Qaisar Moin: Hindi Translations for Patient Info
const TRANSLATIONS = {
  en: {
    contact: 'Contact',
    vitals: 'Vitals',
    weight: 'Weight',
    height: 'Height',
    bp: 'Blood Pressure',
    temp: 'Temperature',
    hr: 'Heart Rate',
    spo2: 'SpO2',
    chiefComplaint: 'Chief Complaint',
    reports: 'Patient Reports',
    birthHistory: 'Birth History',
    history: 'History',
    years: 'years',
    kg: 'kg',
    bpm: 'bpm',
    sugar: 'Blood Sugar'
  },
  hindi: {
    contact: 'संपर्क (Contact)',
    vitals: 'मुख्य संकेत (Vitals)',
    weight: 'वजन (Weight)',
    height: 'ऊंचाई (Height)',
    bp: 'रक्तचाप (Blood Pressure)',
    temp: 'तापमान (Temperature)',
    hr: 'हृदय गति (Heart Rate)',
    spo2: 'ऑक्सीजन (SpO2)',
    chiefComplaint: 'मुख्य समस्या (Chief Complaint)',
    reports: 'रिपोर्ट्स (Reports)',
    birthHistory: 'जन्म का इतिहास (Birth History)',
    history: 'इतिहास (History)',
    years: 'साल',
    kg: 'किलो',
    bpm: 'bpm',
    sugar: 'ब्लड शुगर (Blood Sugar)'
  }
};

export default function PatientInfoCard({ patient, language = 'en', onViewGrowthChart, chiefComplaint, onChiefComplaintChange, showPatientHeader = true, showVitals = true, showChiefComplaint = true, showReports = true }) {
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;

  const [windowWidth, setWindowWidth] = React.useState(window.innerWidth);
  const [isPediatricNeurology, setIsPediatricNeurology] = React.useState(false);

  React.useEffect(() => {
    let isMounted = true;
    const checkClinicType = async () => {
      try {
        const [typesRes, selectedRes] = await Promise.all([
          clinicSettingsAPI.getTypes(),
          clinicSettingsAPI.getSelectedTypes()
        ]);
        if (isMounted && typesRes?.success && selectedRes?.success) {
          const allTypes = Array.isArray(typesRes.data)
            ? typesRes.data
            : (typesRes.data?.types || []);
          const selectedIds = Array.isArray(selectedRes.data)
            ? selectedRes.data
            : (selectedRes.data?.selectedTypeIds || []);
          const pedNeuroType = allTypes.find(t => t.subtype_key === 'pediatric_neurology');
          setIsPediatricNeurology(Boolean(pedNeuroType && selectedIds.map(Number).includes(Number(pedNeuroType.id))));
        }
      } catch (err) {
        console.debug('Failed to check clinic type in PatientInfoCard:', err);
      }
    };
    checkClinicType();
    return () => { isMounted = false; };
  }, []);

  React.useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const birthHistory = React.useMemo(() => {
    if (!patient?.birth_history) return null;
    if (typeof patient.birth_history === 'string') {
      try { return JSON.parse(patient.birth_history); } catch (e) { return null; }
    }
    return typeof patient.birth_history === 'object' ? patient.birth_history : null;
  }, [patient?.birth_history]);

  const hasBirthHistoryData = birthHistory && Object.values(birthHistory).some(v => v !== null && v !== undefined && v !== '');

  const vitals = React.useMemo(() => derivePatientVitals(patient, birthHistory), [patient, birthHistory]);

  const getComplaintLimit = () => {
    if (windowWidth < 640) return 10;
    if (windowWidth < 1024) return 15;
    return 30;
  };

  return (
    <div className="space-y-6">
      {/* Patient Header */}
      {showPatientHeader && <div className="text-center">
        <div className="w-16 h-16 bg-blue-50 bg-blue-50 dark:bg-blue-900/20 rounded-full flex items-center justify-center mx-auto mb-3">
          <HeartPulse className="w-8 h-8 text-blue-500 text-blue-500 dark:text-blue-400" />
        </div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{patient.name}</h2>
        <p className="text-xs text-gray-400 font-medium mt-1">{patient.age} {t.years} • {patient.gender}</p>
      </div>}

      {/* Contact Information */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">{t.contact}</h3>
        <div className="space-y-2">
          <div className="flex items-center space-x-3 text-sm">
            <Phone className="w-4 h-4 text-indigo-400" />
            <span className="text-gray-600 dark:text-gray-300 font-medium">{patient.phone || '—'}</span>
          </div>
          {patient.email && (
            <div className="flex items-center space-x-3 text-sm">
              <Mail className="w-4 h-4 text-indigo-400" />
              <span className="text-gray-600 dark:text-gray-300 font-medium">{patient.email}</span>
            </div>
          )}
          {patient.address && (
            <div className="flex items-center space-x-3 text-sm">
              <MapPin className="w-4 h-4 text-indigo-400" />
              <span className="text-gray-600 dark:text-gray-300 font-medium">{patient.address}</span>
            </div>
          )}
        </div>
      </div>

      {/* Vitals */}
      {showVitals && <div className="space-y-3">
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">{t.vitals}</h3>
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-1 gap-2">
          <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
            <div className="flex items-center space-x-3">
              <Weight className="w-4 h-4 text-emerald-500" />
              <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">{t.weight}</span>
            </div>
            <span className="text-xs font-bold text-gray-400">{vitals.weight ? `${vitals.weight} ${t.kg}` : '—'}</span>
          </div>
          <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
            <div className="flex items-center space-x-3">
              <Ruler className="w-4 h-4 text-teal-500" />
              <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">{t.height}</span>
            </div>
            <span className="text-xs font-bold text-gray-400">{vitals.height ? `${vitals.height} cm` : '—'}</span>
          </div>
          {vitals.bmi && (
            <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
              <div className="flex items-center space-x-3">
                <Activity className="w-4 h-4 text-indigo-400" />
                <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">BMI</span>
              </div>
              <span className="text-xs font-bold text-gray-400">{vitals.bmi} kg/m²</span>
            </div>
          )}
          <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
            <div className="flex items-center space-x-3">
              <Activity className="w-4 h-4 text-rose-500" />
              <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">{t.bp}</span>
            </div>
            <span className="text-xs font-bold text-gray-400">{vitals.bp || '—'}</span>
          </div>
          <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
            <div className="flex items-center space-x-3">
              <Thermometer className="w-4 h-4 text-amber-500" />
              <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">{t.temp}</span>
            </div>
            <span className="text-xs font-bold text-gray-400">{vitals.temperature ? `${vitals.temperature} °F` : '—'}</span>
          </div>
          <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
            <div className="flex items-center space-x-3">
              <Activity className="w-4 h-4 text-purple-500" />
              <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">{t.hr}</span>
            </div>
            <span className="text-xs font-bold text-gray-400">{vitals.pulse_rate ? `${vitals.pulse_rate} ${t.bpm}` : '—'}</span>
          </div>
          <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
            <div className="flex items-center space-x-3">
              <Droplets className="w-4 h-4 text-blue-500 dark:text-blue-400" />
              <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">{t.spo2}</span>
            </div>
            <span className="text-xs font-bold text-gray-400">{vitals.spo2 ? `${vitals.spo2}%` : '—'}</span>
          </div>
          {vitals.sugar && (
            <div className="flex justify-between items-center px-3 py-2 border border-gray-100 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
              <div className="flex items-center space-x-3">
                <Droplets className="w-4 h-4 text-purple-500" />
                <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">{t.sugar}</span>
              </div>
              <span className="text-xs font-bold text-gray-400">{vitals.sugar} mg/dL</span>
            </div>
          )}
        </div>
      </div>}

      {/* Birth History Section (only when Pediatric Neurology is active & patient has data) */}
      {isPediatricNeurology && hasBirthHistoryData && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <Baby className="w-3.5 h-3.5 text-indigo-500" />
              {t.birthHistory}
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/30">
              Pediatric
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/20 dark:bg-indigo-950/20 space-y-2 text-xs">
            {birthHistory.term_status && (
              <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/50 dark:border-indigo-900/20">
                <span className="text-gray-500 dark:text-gray-400">Term:</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">{birthHistory.term_status}</span>
              </div>
            )}
            {birthHistory.birth_weight && (
              <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/50 dark:border-indigo-900/20">
                <span className="text-gray-500 dark:text-gray-400">Birth Weight:</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">{birthHistory.birth_weight} kg</span>
              </div>
            )}
            {birthHistory.cried_after_birth !== null && birthHistory.cried_after_birth !== undefined && (
              <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/50 dark:border-indigo-900/20">
                <span className="text-gray-500 dark:text-gray-400">Cried after birth:</span>
                <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                  birthHistory.cried_after_birth ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}>
                  {birthHistory.cried_after_birth ? 'Yes' : 'No'}
                </span>
              </div>
            )}
            {birthHistory.nicu_stay !== '' && birthHistory.nicu_stay !== null && birthHistory.nicu_stay !== undefined && (
              <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/50 dark:border-indigo-900/20">
                <span className="text-gray-500 dark:text-gray-400">NICU stay:</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">
                  {Number(birthHistory.nicu_stay) > 0 ? `${birthHistory.nicu_stay} days` : 'None (0 days)'}
                </span>
              </div>
            )}
            {birthHistory.vent_support !== null && birthHistory.vent_support !== undefined && (
              <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/50 dark:border-indigo-900/20">
                <span className="text-gray-500 dark:text-gray-400">Vent support:</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">
                  {birthHistory.vent_support ? `Yes ${birthHistory.vent_days ? `(${birthHistory.vent_days} days)` : ''}` : 'No'}
                </span>
              </div>
            )}
            {birthHistory.neonatal_seizures !== null && birthHistory.neonatal_seizures !== undefined && (
              <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/50 dark:border-indigo-900/20">
                <span className="text-gray-500 dark:text-gray-400">Seizures:</span>
                <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                  birthHistory.neonatal_seizures ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                }`}>
                  {birthHistory.neonatal_seizures ? 'Yes' : 'No'}
                </span>
              </div>
            )}
            {birthHistory.hypoglycemia !== null && birthHistory.hypoglycemia !== undefined && (
              <div className="flex justify-between items-center py-0.5 border-b border-indigo-100/50 dark:border-indigo-900/20">
                <span className="text-gray-500 dark:text-gray-400">Hypoglycemia:</span>
                <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                  birthHistory.hypoglycemia ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                }`}>
                  {birthHistory.hypoglycemia ? 'Yes' : 'No'}
                </span>
              </div>
            )}
            {birthHistory.other && (
              <div className="pt-1 text-[11px] text-gray-600 dark:text-gray-300 italic">
                <span className="font-medium text-gray-500 dark:text-gray-400 not-italic block">Other:</span>
                {birthHistory.other}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Neuro Metrics Section (Pediatric Neurology - DOB & Head Circumference) */}
      {isPediatricNeurology && (patient?.date_of_birth || patient?.head_circumference_cm) && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <Brain className="w-3.5 h-3.5 text-purple-500" />
              Neuro Metrics
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-100 dark:border-purple-900/30">
              Pediatric
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-purple-100 dark:border-purple-900/40 bg-purple-50/20 dark:bg-purple-950/20 space-y-2 text-xs">
            {patient.date_of_birth && (() => {
              const dobM = toMomentIST(patient.date_of_birth);
              const nowM = toMomentIST(new Date());
              const totalMonths = dobM ? nowM.diff(dobM, 'months') : 0;
              const yrs = Math.floor(totalMonths / 12);
              const mo = totalMonths % 12;
              const dobStr = formatDateIST(patient.date_of_birth, 'DD MMM YYYY');
              return (
                <div className="flex justify-between items-center py-0.5 border-b border-purple-100/50 dark:border-purple-900/20">
                  <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1">
                    <CalendarDays className="w-3 h-3 text-purple-400" /> DOB:
                  </span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {dobStr} <span className="text-gray-400 font-normal">({yrs > 0 ? `${yrs}y ` : ''}{mo > 0 ? `${mo}m` : yrs === 0 ? '< 1m' : ''})</span>
                  </span>
                </div>
              );
            })()}

            {patient.head_circumference_cm && (() => {
              const hcDisp = getPatientHCDisplay(patient);
              return (
                <div className="flex justify-between items-center py-0.5 border-b border-purple-100/50 dark:border-purple-900/20">
                  <span className="text-gray-500 dark:text-gray-400">Head Circ (HC):</span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {patient.head_circumference_cm} cm
                    {hcDisp.bandLabel && (
                      <span className="ml-1 font-bold" style={{ color: hcDisp.color || undefined }}>
                        ({hcDisp.bandLabel})
                      </span>
                    )}
                  </span>
                </div>
              );
            })()}

            {patient.hc_z_score !== null && patient.hc_z_score !== undefined && (
              <div className="flex justify-between items-center py-0.5 border-b border-purple-100/50 dark:border-purple-900/20">
                <span className="text-gray-500 dark:text-gray-400">WHO Z-score:</span>
                <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                  Math.abs(patient.hc_z_score) <= 2
                    ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}>
                  {patient.hc_z_score > 0 ? '+' : ''}{Number(patient.hc_z_score).toFixed(2)} SD
                  {Math.abs(patient.hc_z_score) > 2 && <span className="ml-1">⚠️</span>}
                </span>
              </div>
            )}

            {/* Quick jump to Growth Chart */}
            {onViewGrowthChart && (
              <div className="pt-1.5">
                <button
                  type="button"
                  onClick={onViewGrowthChart}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-purple-100/70 hover:bg-purple-200/70 dark:bg-purple-950/50 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-semibold text-[11px] transition-colors flex items-center justify-center gap-1.5"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>View Growth Chart</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Chief Complaint */}
      {showChiefComplaint && <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">{t.chiefComplaint}</h3>
          {typeof onChiefComplaintChange === 'function' && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-600 dark:text-orange-400">
              <Edit3 className="w-3 h-3" /> Editable
            </span>
          )}
        </div>
        <div className="bg-orange-50/50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 rounded-xl p-3">
          {typeof onChiefComplaintChange === 'function' ? (
            <textarea
              value={chiefComplaint !== undefined ? chiefComplaint : (patient.chief_complaint || patient.chiefComplaint || '')}
              onChange={(e) => onChiefComplaintChange(e.target.value)}
              rows={2}
              placeholder={language === 'hi' ? 'मुख्य समस्या दर्ज करें...' : 'Enter chief complaint...'}
              className="w-full bg-transparent border-none p-0 text-xs font-medium text-orange-900 dark:text-orange-200 placeholder-orange-300 dark:placeholder-orange-700 focus:ring-0 focus:outline-none resize-y"
            />
          ) : (
            <p className="text-xs font-medium text-orange-800 italic">
              {(() => {
                const comp = patient.chief_complaint || patient.chiefComplaint || 'No complaint recorded.';
                const limit = getComplaintLimit();
                return comp.length > limit ? comp.substring(0, limit) + '...' : comp;
              })()}
            </p>
          )}
        </div>
      </div>}

      {/* Patient Reports Section */}
      {showReports && <PatientReportsViewer reports={patient?.reports} patientName={patient?.name} language={language} />}
    </div>
  );
}

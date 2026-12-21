import React from 'react';
import { Search, User, Calendar, Phone, Eye, EyeOff, Receipt, AlertTriangle, ArrowUp } from 'lucide-react';
import { formatDateIST } from '../../utils/date.util';

const maskPhone = (phone) => {
  if (!phone) return '—';
  if (phone.length < 5) return 'XXXXX';
  return phone.slice(0, 5) + 'XXXXX';
};

const STATUS_BADGES = {
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
  historical: { label: 'Historical', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' },
  'in progress': { label: 'In Progress', cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800' },
  in: { label: 'Waiting', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800' },
  scheduled: { label: 'Scheduled', cls: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800' },
  hold: { label: 'Hold', cls: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800' },
  cancelled: { label: 'Cancelled', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
};

export default function RecentPatients({ 
  patients, 
  searchQuery, 
  onSearchChange, 
  onPatientSelect, 
  language,
  loading,
  showStatus = false,
  selectedPatientId = null,
  canCreateOpdBill = false,
  onCreateOpdBill = null,
  onViewOpdBill = null,
  onCreateServiceBill = null,
  onViewServiceBill = null,
  onChangeVitalStatus = null,
}) {
  const [revealedIds, setRevealedIds] = React.useState(new Set());
  const [updatingPriorityId, setUpdatingPriorityId] = React.useState(null);

  const toggleReveal = (e, id) => {
    e.stopPropagation();
    const newSet = new Set(revealedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setRevealedIds(newSet);
  };

  const displayPatients = patients || [];

  // Function to get initials from name
  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  // Pre-defined colors for avatar backgrounds based on index or string hash
  const getAvatarColor = (name) => {
    const colors = [
      '#f59e0b', // Amber
      '#ec4899', // Pink
      '#8b5cf6', // Purple
      '#6366f1', // Indigo
      '#06b6d4', // Cyan
      '#10b981', // Emerald
      '#f43f5e'  // Rose
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <div className="h-full flex flex-col pt-2 bg-white dark:bg-gray-800">
      {/* Header */}
      <div className="px-6 pb-4">
        <h3 className="text-[11px] font-bold tracking-widest text-[#64748b] uppercase mb-4">
          {language === 'hi' ? 'हालिया मरीज़' : 'Recent Patients'}
        </h3>
        
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#f8fafc] border border-[#e2e8f0] rounded-xl focus:ring-2 focus:ring-[#7C3AED]/20 focus:border-[#7C3AED] transition-all text-sm font-medium text-[#334155] placeholder-gray-400 dark:placeholder-gray-500"
            placeholder={language === 'hi' ? 'मरीज खोजें...' : 'Search...'}
          />
        </div>
      </div>

      <div className="h-px bg-gray-100 dark:bg-gray-800 mx-6 mb-4"></div>

      {/* Patients List */}
      <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-3 scrollbar-hide">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-40">
            <div className="w-8 h-8 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
            <p className="text-center text-xs font-medium text-gray-400 mt-4">
              {language === 'hi' ? 'खोज रहे हैं...' : 'Searching...'}
            </p>
          </div>
        ) : displayPatients.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-gray-400">
            <User className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-center text-xs font-medium">
              {searchQuery 
                ? (language === 'hi' ? 'कोई मरीज नहीं मिला' : 'No patients found')
                : (language === 'hi' ? 'कोई हालिया मरीज नहीं' : 'No recent patients')
              }
            </p>
          </div>
        ) : (
          displayPatients.map((patient) => {
            const isSelected = selectedPatientId !== null && Number(selectedPatientId) === Number(patient.id);
            const badge = showStatus ? (STATUS_BADGES[patient.status] || { label: patient.status || 'Unknown', cls: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600' }) : null;
            return (
            <div
              key={patient.id}
              className={`p-3.5 rounded-2xl border bg-white dark:bg-gray-800 hover:border-indigo-200 hover:shadow-sm transition-all ${
                isSelected
                  ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400'
                  : 'border-gray-100 dark:border-gray-700'
              }`}
            >
              <div className="flex items-center space-x-3 mb-3">
                <div 
                  className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shadow-sm text-white"
                  style={{ backgroundColor: getAvatarColor(patient.name || '?') }}
                >
                  {getInitials(patient.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="font-bold text-gray-900 dark:text-white text-sm truncate">{patient.name || 'Unknown'}</h4>
                    {patient.patient_code && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800">
                        {patient.patient_code}
                      </span>
                    )}
                    {patient.isInactiveDeleted ? (
                      <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800">
                        {language === 'hi' ? 'निष्क्रिय / Deleted' : 'Inactive / Deleted'}
                      </span>
                    ) : badge && (
                      <span className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    )}
                    {patient.visit_purpose === 'service' && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold border bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800">
                        {language === 'hi' ? 'केवल सेवा' : 'Service'}
                      </span>
                    )}
                    {(patient.vital_status === 'critical' || patient.is_critical) && (
                      <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        {language === 'hi' ? 'गंभीर' : 'Critical'}
                      </span>
                    )}
                    {patient.vital_status === 'urgent' && !patient.is_critical && (
                      <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                        <ArrowUp className="w-2.5 h-2.5" />
                        {language === 'hi' ? 'अत्यावश्यक' : 'Urgent'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                    {patient.date_of_birth ? (
                      <>DOB: {formatDateIST(patient.date_of_birth, 'D MMM YYYY')}</>
                    ) : (
                      <>{patient.age} {language === 'hi' ? 'वर्ष' : 'yrs'}</>
                    )}
                    {patient.gender && ` • ${patient.gender === 'male' ? (language === 'hi' ? 'पुरुष' : 'Male') : patient.gender === 'female' ? (language === 'hi' ? 'महिला' : 'Female') : (language === 'hi' ? 'अन्य' : 'Other')}`}
                  </p>
                  {patient.last_visit && (
                    <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">
                      📅 Last Visit: {formatDateIST(patient.last_visit, 'D MMM YYYY')}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-xs font-bold text-gray-400 truncate">
                      {revealedIds.has(patient.id) ? (patient.phone || '—') : maskPhone(patient.phone)}
                    </p>
                    <button
                      onClick={(e) => toggleReveal(e, patient.id)}
                      className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
                    >
                      {revealedIds.has(patient.id) ? <EyeOff className="w-3 h-3 text-gray-400" /> : <Eye className="w-3 h-3 text-blue-500" />}
                    </button>
                  </div>
                </div>
              </div>
              
              {patient.visit_purpose === 'service' ? (
                patient.service_bill_id ? (
                  <div className="mb-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                    <span className="flex items-center gap-1 truncate">
                      <Receipt className="w-3.5 h-3.5 shrink-0" />
                      Service bill: {patient.service_bill_number || `#${patient.service_bill_id}`}
                    </span>
                    {onViewServiceBill && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewServiceBill(patient.service_bill_id);
                        }}
                        className="px-2 py-0.5 rounded bg-white dark:bg-gray-800 border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/40 shrink-0"
                      >
                        View
                      </button>
                    )}
                  </div>
                ) : (
                  canCreateOpdBill &&
                  !patient.isInactiveDeleted &&
                  ['in', 'in progress', 'completed'].includes(patient.status) &&
                  onCreateServiceBill && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateServiceBill(patient);
                      }}
                      className="mb-2 w-full py-1.5 px-2.5 rounded-xl border border-teal-200 dark:border-teal-700/70 bg-white dark:bg-gray-800 hover:bg-teal-50 dark:hover:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Create Service Bill
                    </button>
                  )
                )
              ) : patient.opd_bill_id ? (
                <div className="mb-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="flex items-center gap-1 truncate">
                    <Receipt className="w-3.5 h-3.5 shrink-0" />
                    OPD bill: {patient.opd_bill_number || `#${patient.opd_bill_id}`}
                  </span>
                  {onViewOpdBill && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewOpdBill(patient.opd_bill_id);
                      }}
                      className="px-2 py-0.5 rounded bg-white dark:bg-gray-800 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 shrink-0"
                    >
                      View
                    </button>
                  )}
                </div>
              ) : (
                canCreateOpdBill &&
                !patient.isInactiveDeleted &&
                ['in', 'in progress', 'completed'].includes(patient.status) &&
                onCreateOpdBill && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateOpdBill(patient);
                    }}
                    className="mb-2 w-full py-1.5 px-2.5 rounded-xl border border-indigo-200 dark:border-indigo-700/70 bg-white dark:bg-gray-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Create OPD Bill
                  </button>
                )
              )}

              {onChangeVitalStatus && !patient.isInactiveDeleted && ['in', 'scheduled'].includes(patient.status) && (
                <div className="mb-2 flex items-center justify-between gap-1 px-2 py-1 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200/80 dark:border-gray-700">
                  <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400">
                    {language === 'hi' ? 'कतार क्रम:' : 'Queue:'}
                  </span>
                  <div className="flex items-center gap-1">
                    {[
                      { value: 'normal', label: 'Normal', cls: 'bg-emerald-600 text-white border-emerald-600' },
                      { value: 'urgent', label: 'Urgent ↑', cls: 'bg-amber-500 text-white border-amber-500' },
                      { value: 'critical', label: 'Critical', cls: 'bg-rose-600 text-white border-rose-600' },
                    ].map((opt) => {
                      const currentVital = patient.vital_status || (patient.is_critical ? 'critical' : 'normal');
                      const isActive = currentVital === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={updatingPriorityId === patient.id || isActive}
                          onClick={async (e) => {
                            e.stopPropagation();
                            setUpdatingPriorityId(patient.id);
                            try {
                              await onChangeVitalStatus(patient, opt.value);
                            } finally {
                              setUpdatingPriorityId(null);
                            }
                          }}
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                            isActive
                              ? opt.cls
                              : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                          } disabled:cursor-default`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button 
                onClick={() => onPatientSelect(patient)}
                className="w-full py-2 bg-indigo-50 dark:bg-indigo-900/20 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-bold transition-colors flex items-center justify-center"
              >
                {isSelected
                  ? (language === 'hi' ? 'चयनित ✓' : 'Loaded in Editor ✓')
                  : patient.isInactiveDeleted
                    ? (language === 'hi' ? 'पुनः सक्रिय करें (नया विज़िट) →' : 'Re-activate (New Visit) →')
                    : (language === 'hi' ? 'मरीज़ चुनें →' : 'Load Patient →')}
              </button>
            </div>
            );
          })
        )}
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .scrollbar-hide::-webkit-scrollbar {
            display: none;
        }
        .scrollbar-hide {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
      `}} />
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { queueAPI, clinicProfileAPI } from '../services/api';
import { Loader2, MonitorPlay } from 'lucide-react';
import { formatTimeIST } from '../utils/date.util';
import { resolveProtectedFileUrl } from '../utils/fileUrl.util';
import { useVisibilityPolling } from '../hooks/useVisibilityPolling';

const ClinicScreen = () => {
  const { clinicId } = useParams();
  const publicToken = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pt') : null;
  const [clinic, setClinic] = useState(null);
  const [queueData, setQueueData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchClinicAndQueue = async () => {
    try {
      if (!clinic) {
        // Fetch clinic details only once
        const clinicRes = await clinicProfileAPI.getPublicClinic(clinicId, publicToken);
        if (clinicRes?.data) setClinic(clinicRes.data);
      }
      // Fetch queue repeatedly
      const queueRes = await queueAPI.getClinicScreenQueue(clinicId);
      if (queueRes?.data) {
        // queueRes is already the body { success, data, message } thanks to Axios interceptor
        setQueueData(queueRes.data || []);
      }
    } catch (err) {
      console.error("Error fetching TV screen data:", err);
      setError("Unable to load clinic screen.");
    } finally {
      setLoading(false);
    }
  };

  useVisibilityPolling(fetchClinicAndQueue, 10000, Boolean(clinicId), true);

  if (loading && !clinic) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <Loader2 className="w-16 h-16 animate-spin text-blue-500 text-blue-500 dark:text-blue-400" />
      </div>
    );
  }

  if (error || !clinic) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-center p-8">
        <MonitorPlay className="w-24 h-24 text-red-500/50 mb-6" />
        <h1 className="text-4xl font-bold text-white mb-4">Screen Unavailable</h1>
        <p className="text-xl text-slate-400">Please contact the clinic administrator.</p>
      </div>
    );
  }

  // Format the time (IST)
  const currentTime = formatTimeIST(new Date(), 'h:mm A');

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col overflow-hidden font-sans selection:bg-blue-500/30">
      {/* Header Line */}
      <header className="bg-slate-800/80 backdrop-blur-md border-b border-slate-700/50 px-6 py-3 flex items-center justify-between shrink-0 shadow-lg relative z-10">
        <div className="flex items-center gap-4">
          {clinic.logo && (
            <img 
              src={resolveProtectedFileUrl(clinic.logo, clinic.file_tokens?.[clinic.logo])} 
              alt="Logo" 
              className="h-12 w-12 object-contain rounded-xl bg-white dark:bg-gray-800 p-1" 
            />
          )}
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white mb-0.5">{clinic.name}</h1>
            <p className="text-blue-400 text-sm font-medium tracking-wide flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse"></span>
              Live Patient Queue
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-slate-100 font-mono tracking-tight">{currentTime}</div>
        </div>
      </header>

      {/* Main Content Area - Horizontal Scroll */}
      <main className="flex-1 overflow-x-auto overflow-y-hidden p-4 flex gap-4 pb-6 snap-x hide-scrollbar relative">
        {/* Background ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none"></div>

        {queueData.length === 0 ? (
           <div className="w-full h-full flex items-center justify-center">
             <p className="text-4xl font-semibold text-slate-600">No active doctors or patients currently.</p>
           </div>
        ) : (
          // eslint-disable-next-line no-unused-vars
          queueData.map((doc, idx) => {
            const runningPatient = doc.patients.find(p => p.status === 'in progress');
            const waitingPatients = doc.patients.filter(p => p.status !== 'in progress');

            return (
              <div 
                key={doc.doctor_id} 
                className="snap-start shrink-0 w-[340px] flex flex-col h-full bg-slate-800/40 rounded-[1.5rem] border border-slate-700/50 overflow-hidden shadow-2xl backdrop-blur-sm"
              >
                {/* Doctor Head */}
                <div className="p-4 bg-slate-800/80 border-b border-slate-700/50 flex flex-col items-center text-center relative shrink-0">
                  <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-500 to-cyan-400"></div>
                  
                  {doc.profile_picture ? (
                    <img 
                      src={resolveProtectedFileUrl(doc.profile_picture)} 
                      alt={doc.doctor_name} 
                      className="w-20 h-20 rounded-full object-cover border-[3px] border-slate-700 shadow-md mb-3" 
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-slate-700 flex items-center justify-center border-[3px] border-slate-600 shadow-md mb-3 text-3xl font-bold text-slate-300">
                      {doc.doctor_name ? (doc.doctor_name.replace(/^Dr\.\s*/i, '').trim().charAt(0) || 'D') : 'D'}
                    </div>
                  )}
                  <h2 className="text-2xl font-bold text-slate-50 mb-1 leading-tight">
                    {doc.doctor_name?.startsWith('Dr.') ? doc.doctor_name : `Dr. ${doc.doctor_name}`}
                  </h2>
                  <p className="text-sm text-slate-400 font-medium px-3 py-1 bg-slate-900/50 rounded-full inline-block">
                    {doc.designation || 'Consultant'}
                  </p>
                </div>

                {/* Queue List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  
                  {/* Running/In Progress */}
                  <div className="mb-4">
                    <h3 className="text-xs font-bold tracking-widest text-emerald-400 uppercase mb-2 px-1 flex items-center gap-1.5">
                       <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> Running
                    </h3>
                    {runningPatient ? (
                      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 shadow-sm shadow-emerald-500/5 relative overflow-hidden">
                        <div className="absolute top-0 left-0 bottom-0 w-1 bg-emerald-500"></div>
                        <p className="text-2xl font-bold text-emerald-50 truncate">{runningPatient.name}</p>
                      </div>
                    ) : (
                      <div className="bg-slate-900/50 border border-slate-700/50 rounded-xl p-4 border-dashed">
                        <p className="text-lg font-medium text-slate-500 text-center">None</p>
                      </div>
                    )}
                  </div>

                  {/* Waiting */}
                  <div>
                    <h3 className="text-xs font-bold tracking-widest text-slate-400 uppercase mb-2 px-1">Next up</h3>
                    <div className="space-y-2">
                      {waitingPatients.length > 0 ? (
                        waitingPatients.map((p, i) => (
                          <div 
                            key={p.id}
                            className={`p-3 rounded-xl flex items-center justify-between gap-3 transition-colors border ${
                              p.vital_status === 'critical'
                                ? 'bg-rose-950/40 border-rose-500/40'
                                : p.vital_status === 'urgent'
                                  ? 'bg-amber-950/30 border-amber-500/40'
                                  : 'bg-slate-800/60 border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                                p.vital_status === 'critical'
                                  ? 'bg-rose-600 text-white'
                                  : p.vital_status === 'urgent'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-slate-700 text-slate-300'
                              }`}>
                                {i + 1}
                              </div>
                              <p className="text-xl font-semibold text-slate-200 truncate">{p.name}</p>
                            </div>
                            {(p.vital_status === 'critical' || p.vital_status === 'urgent') && (
                              <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                                p.vital_status === 'critical'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              }`}>
                                {p.vital_status === 'critical' ? 'Critical' : 'Priority'}
                              </span>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="p-4 text-center">
                          <p className="text-base text-slate-500 font-medium">Queue is empty</p>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              </div>
            );
          })
        )}
      </main>
      
      {/* Footer Branding */}
      <footer className="py-2.5 text-center shrink-0 border-t border-slate-800/50 relative z-10 bg-slate-900">
        <p className="text-xs font-medium text-slate-500">
          Powered by <span className="text-blue-500 text-blue-500 dark:text-blue-400 font-bold">MedBrainix</span>
        </p>
      </footer>
      
      {/* Custom CSS to hide scrollbar but keep functionality */}
      <style dangerouslySetInnerHTML={{__html: `
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}} />
    </div>
  );
};

export default ClinicScreen;

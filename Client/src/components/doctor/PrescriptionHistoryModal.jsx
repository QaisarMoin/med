/**
 * PrescriptionHistoryModal.jsx
 * Shows all saved consultations for a patient and allows printing any one of them.
 * Automatically uses the clinic's configured prescription template.
 */

import React, { useState, useEffect } from 'react';
import { X, Printer, AlertCircle } from 'lucide-react';
import { consultationAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import { formatFollowUpDisplay } from '../../utils/followUp.util';
import { formatDateIST } from '../../utils/date.util';
import { apiConsultationToFormData } from '../../hooks/usePatientPastVisits';

// Import all print modals
import PrintPrescriptionModal from './PrintPrescription';
import PrintPrescriptionNoFooterModal from './PrintPrescriptionNoFooter';
import PrintPrescriptionNoHeaderModal from './PrintPrescriptionNoHeader';
import PrintPrescriptionNoHeaderNoFooterModal from './PrintPrescriptionNoHeaderNoFooter';
import PrintPrescriptionOnlyBigHeaderModal from './PrintPrescriptionOnlyBigHeader';
import PrintPrescriptionSidebarLayoutModal from './PrintPrescriptionSidebarLayout';
import PrintPrescriptionPreprintedSidebarModal from './PrintPrescriptionPreprintedSidebar';

const fmtDate = (dateStr) => {
  if (!dateStr) return '—';
  return formatDateIST(dateStr, 'D MMM YYYY');
};

/**
 * PrescriptionHistoryModal
 * @param {{ patient: object, onClose: () => void }} props
 */
export default function PrescriptionHistoryModal({ patient, onClose }) {
  const { user } = useAuth();

  // Consultation list state
  const [consultations, setConsultations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Which consultation row's print button is loading
  const [loadingPrint, setLoadingPrint] = useState(null);

  // Consultation selected for print
  const [consultationToPrint, setConsultationToPrint] = useState(null);
  const [printingDoctor, setPrintingDoctor] = useState(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  useEffect(() => {
    if (patient?.id) {
      fetchConsultations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient?.id]);

  const fetchConsultations = async () => {
    setLoading(true);
    try {
      const res = await consultationAPI.getConsultationsByPatientId(patient.id, { limit: 100 });
      // API returns consultations — ensure latest first (sort by created_at DESC)
      const list = (res?.data?.consultations || []).slice().sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );
      setConsultations(list);
    } catch (err) {
      toast.error('Failed to load consultation history');
      console.error('PrescriptionHistoryModal: fetch error', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePrintClick = async (consultationId) => {
    setLoadingPrint(consultationId);
    try {
      const res = await consultationAPI.getConsultationById(consultationId);
      const rawConsultation = res?.data;
      if (!rawConsultation) {
        toast.error('Consultation data not found');
        return;
      }
      const transformed = apiConsultationToFormData(rawConsultation);
      setPrintingDoctor({
        id: rawConsultation.doctor_id || patient?.doctor_id || null,
        name: rawConsultation.doctor_name || patient?.doctor_name || '',
        designation: rawConsultation.doctor_designation || '',
        degrees: Array.isArray(rawConsultation.doctor_degrees) ? rawConsultation.doctor_degrees : [],
        registration_number: rawConsultation.doctor_registration_number || '',
        signature: rawConsultation.doctor_signature || null
      });
      setConsultationToPrint(transformed);
      setIsPrintModalOpen(true);
    } catch (err) {
      toast.error('Failed to load consultation for printing');
      console.error('PrescriptionHistoryModal: print load error', err);
    } finally {
      setLoadingPrint(null);
    }
  };

  // Build doctorProfile from the consulting doctor (never from logged-in receptionist/admin user)
  const resolvedDoctorName = printingDoctor?.name || patient?.doctor_name || '';
  const effectiveDoctorProfile = {
    id: printingDoctor?.id || patient?.doctor_id || null,
    name: resolvedDoctorName,
    designation: printingDoctor?.designation || '',
    degrees: Array.isArray(printingDoctor?.degrees) ? printingDoctor.degrees : [],
    registration_number: printingDoctor?.registration_number || '',
    signature: printingDoctor?.signature || null,
    organization_name: user?.organization_name || '',
    clinic_id: user?.clinic_id || patient?.clinic_id || null,
    clinic_info: { ...(user?.clinic_info || {}) }
  };
  const template = effectiveDoctorProfile?.clinic_info?.prescription_template || 'PrintPrescription';

  const modalProps = {
    isOpen: isPrintModalOpen,
    onClose: () => setIsPrintModalOpen(false),
    patient,
    consultation: consultationToPrint,
    doctorProfile: effectiveDoctorProfile,
    previousSnapshot: null,
    onPrintSuccess: () => {}
  };

  const renderPrintModal = () => {
    if (!isPrintModalOpen || !consultationToPrint) return null;
    switch (template) {
      case 'PrintPrescriptionNoFooter':          return <PrintPrescriptionNoFooterModal {...modalProps} />;
      case 'PrintPrescriptionNoHeader':          return <PrintPrescriptionNoHeaderModal {...modalProps} />;
      case 'PrintPrescriptionNoHeaderNoFooter':  return <PrintPrescriptionNoHeaderNoFooterModal {...modalProps} />;
      case 'PrintPrescriptionOnlyBigHeader':     return <PrintPrescriptionOnlyBigHeaderModal {...modalProps} />;
      case 'PrintPrescriptionSidebarLayout':     return <PrintPrescriptionSidebarLayoutModal {...modalProps} />;
      case 'PrintPrescriptionPreprintedSidebar': return <PrintPrescriptionPreprintedSidebarModal {...modalProps} />;
      case 'PrintPrescription':
      default:                                   return <PrintPrescriptionModal {...modalProps} />;
    }
  };

  return (
    <>
      {/* Actual print modal — rendered above the list modal */}
      {renderPrintModal()}

      {/* Consultation List Modal */}
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div
          className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800 w-full max-w-lg flex flex-col overflow-hidden"
          style={{ maxHeight: '82vh' }}
        >
          {/* ─── Header ─────────────────────────────────── */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800"
            style={{
              background: 'linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%)'
            }}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-sm">
                <Printer className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gray-900">Print Prescription</h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {patient?.name} · Latest consultations first
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-white/80 transition-colors text-gray-400 hover:text-gray-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* ─── Body: Consultation List ────────────────── */}
          <div className="overflow-y-auto flex-1 px-4 py-3 space-y-2">
            {loading ? (
              <div className="flex items-center justify-center py-14 gap-2 text-gray-400">
                <div className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">Loading consultation history...</span>
              </div>
            ) : consultations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center text-gray-400">
                <AlertCircle className="w-9 h-9 mb-3 text-gray-300" />
                <p className="text-sm font-semibold text-gray-500">No saved consultations found</p>
                <p className="text-xs mt-1 text-gray-400 max-w-[260px]">
                  Save at least one consultation from the Doctor Assistant to enable prescription printing.
                </p>
              </div>
            ) : (
              consultations.map((c, idx) => {
                const isLoadingThis = loadingPrint === c.id;
                const diagPreview = c.diagnosis_provisional || '—';

                return (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40 hover:border-indigo-200 dark:hover:border-indigo-800 hover:bg-indigo-50/30 transition-all"
                  >
                    {/* Consultation number (1 = latest) */}
                    <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center flex-shrink-0">
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        {consultations.length - idx}
                      </span>
                    </div>

                    {/* Consultation info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                          {fmtDate(c.created_at)}
                        </p>
                        {idx === 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400">
                            Latest
                          </span>
                        )}
                        {c.status === 'completed' && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600">
                            Completed
                          </span>
                        )}
                      </div>
                      <p
                        className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate"
                        style={{ maxWidth: 220 }}
                        title={diagPreview}
                      >
                        {diagPreview}
                      </p>
                      {formatFollowUpDisplay(c, { includeDate: true }) && (
                        <p className="text-[11px] text-orange-600 dark:text-orange-400 font-medium mt-0.5 truncate">
                          Follow-up: {formatFollowUpDisplay(c, { includeDate: true })}
                        </p>
                      )}
                    </div>

                    {/* Print button */}
                    <button
                      onClick={() => handlePrintClick(c.id)}
                      disabled={!!loadingPrint}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 shadow-sm"
                    >
                      {isLoadingThis ? (
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Printer className="w-3.5 h-3.5" />
                      )}
                      {isLoadingThis ? 'Loading...' : 'Print'}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* ─── Footer ─────────────────────────────────── */}
          {!loading && consultations.length > 0 && (
            <div className="px-6 py-3 border-t border-gray-100 dark:border-gray-800 text-center">
              <p className="text-[11px] text-gray-400">
                {consultations.length} consultation{consultations.length !== 1 ? 's' : ''} found · Using clinic template:{' '}
                <span className="font-semibold text-indigo-500">{template}</span>
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

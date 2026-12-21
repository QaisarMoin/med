import React, { useState, useEffect } from 'react';
import { X, ArrowRightLeft, User, Stethoscope, AlertCircle, Clock, CheckCircle2, ShieldAlert } from 'lucide-react';
import { staffAPI, patientAPI } from '../../services/api';
import toast from 'react-hot-toast';

const PRESET_REASONS = [
  'Doctor Busy',
  'Emergency Case',
  'Specialist Referral',
  'Second Opinion',
  'Recalling Patient Back',
  'Shift Ended / Leaving'
];

export default function AssignDoctorModal({
  isOpen,
  onClose,
  patient,
  currentDoctorId,
  onSuccess
}) {
  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [reason, setReason] = useState('Doctor Busy');
  const [customReason, setCustomReason] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState('normal'); // 'normal' | 'urgent'
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const fetchDoctors = async () => {
      setLoadingDoctors(true);
      try {
        const res = await staffAPI.getDoctors();
        const docs = res?.data?.doctors || res?.doctors || [];
        if (isMounted) {
          // Allow current doctor to select themselves ONLY IF the patient is currently assigned to someone else (Recall / Take back)
          const activeDocs = docs.filter(d => {
            if (String(d.status).toLowerCase() === 'inactive') return false;
            // Never allow assigning to whoever currently has the patient
            if (patient?.doctor_id && Number(d.id) === Number(patient.doctor_id)) return false;
            // If patient is with current doctor, exclude current doctor from targets
            if (Number(patient?.doctor_id) === Number(currentDoctorId) && Number(d.id) === Number(currentDoctorId)) return false;
            return true;
          });
          setDoctors(activeDocs);
          if (activeDocs.length > 0) {
            // If current doctor is available (recall), prefer selecting them first
            const selfDoc = activeDocs.find(d => Number(d.id) === Number(currentDoctorId));
            setSelectedDoctorId(String(selfDoc ? selfDoc.id : activeDocs[0].id));
          } else {
            setSelectedDoctorId('');
          }
        }
      } catch (err) {
        console.error('Failed to load clinic doctors:', err);
        toast.error('Could not load clinic doctors');
      } finally {
        if (isMounted) setLoadingDoctors(false);
      }
    };

    fetchDoctors();
    const isCurrentlyAssignedOut = Boolean(
      patient?.doctor_id &&
      currentDoctorId &&
      Number(patient.doctor_id) !== Number(currentDoctorId)
    );
    setReason(isCurrentlyAssignedOut ? 'Recalling Patient Back' : 'Doctor Busy');
    setCustomReason('');
    setNotes('');
    setPriority('normal');

    return () => { isMounted = false; };
  }, [isOpen, currentDoctorId, patient?.doctor_id]);

  if (!isOpen || !patient) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedDoctorId) {
      toast.error('Please select a doctor to assign this patient to');
      return;
    }

    const finalReason = customReason.trim() ? customReason.trim() : reason;
    setIsSubmitting(true);
    const toastId = toast.loading('Assigning patient to doctor...');

    try {
      const res = await patientAPI.assignDoctor(patient.id, {
        to_doctor_id: Number(selectedDoctorId),
        reason: finalReason,
        notes: notes.trim(),
        priority
      });

      const isRecall = Number(selectedDoctorId) === Number(currentDoctorId);
      toast.success(
        isRecall
          ? 'Patient successfully recalled back to your queue!'
          : `Patient successfully transferred to Dr. ${res?.data?.newDoctorName || 'selected doctor'}!`,
        { id: toastId, duration: 4500 }
      );

      if (onSuccess) {
        onSuccess(res?.data || { patientId: patient.id, newDoctorId: Number(selectedDoctorId) });
      }
      onClose();
    } catch (err) {
      console.error('Failed to assign doctor:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to assign patient';
      toast.error(errMsg, { id: toastId, duration: 5000 });
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedDoctorObj = doctors.find(d => String(d.id) === String(selectedDoctorId));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-700 w-full max-w-lg overflow-hidden transform transition-all scale-100"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="p-6 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-indigo-500/5 dark:from-indigo-950/40 dark:via-purple-950/30 dark:to-indigo-950/20 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-gray-900 dark:text-white leading-tight">
                Assign Patient to Doctor
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                Reassign patient queue to another available doctor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Patient Card Preview */}
          <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-2xl border border-gray-200 dark:border-gray-700/60 flex items-center justify-between">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300 flex items-center justify-center font-black flex-shrink-0">
                {(patient.name?.[0] || 'P').toUpperCase()}
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-gray-900 dark:text-white truncate">
                  {patient.name}
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {patient.age}Y • {patient.gender} • Status: <span className="font-semibold uppercase text-indigo-600 dark:text-indigo-400">{patient.status}</span>
                </p>
              </div>
            </div>
            {(patient.assigned_from_doctor_name || (patient.assigned_from_doctor_id && patient.doctor_name)) && (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex-shrink-0 ${
                Number(patient.assigned_from_doctor_id) === Number(currentDoctorId)
                  ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                  : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
              }`}>
                {Number(patient.assigned_from_doctor_id) === Number(currentDoctorId)
                  ? `Assigned to Dr. ${patient.doctor_name || 'Colleague'}`
                  : `From Dr. ${patient.assigned_from_doctor_name}`}
              </span>
            )}
          </div>

          {/* Doctor Selection */}
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center justify-between">
              <span>Select Receiving Doctor</span>
              <span className="text-[11px] font-medium text-gray-400">
                {doctors.length} available
              </span>
            </label>

            {loadingDoctors ? (
              <div className="p-6 text-center text-xs text-gray-400">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600 mx-auto mb-2" />
                Loading clinic doctors...
              </div>
            ) : doctors.length === 0 ? (
              <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>No other active doctors found in this clinic. Add doctors in Staff Management first.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
                {doctors.map((doc) => {
                  const isSelected = String(doc.id) === String(selectedDoctorId);
                  const isMyself = Number(doc.id) === Number(currentDoctorId);
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelectedDoctorId(String(doc.id))}
                      className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${isSelected
                        ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 shadow-sm'
                        : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300'
                        }`}
                    >
                      <div className="flex items-center space-x-3">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs ${isSelected ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                          }`}>
                          <Stethoscope className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className={`text-sm font-bold ${isSelected ? 'text-indigo-900 dark:text-indigo-200' : 'text-gray-800 dark:text-gray-200'}`}>
                              Dr. {doc.name}
                            </p>
                            {isMyself && (
                              <span className="text-[10px] font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-900/60 px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                                Myself (Take Back)
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-gray-400 capitalize">
                            {doc.role === 'admin' ? 'Clinic Head / Admin' : 'Doctor'}
                          </p>
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Transfer Reason */}
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Reason for Assignment
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => {
                    setReason(r);
                    setCustomReason('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${reason === r && !customReason
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <input
              type="text"
              placeholder="Or type custom reason (e.g. In Emergency OT)..."
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
            />
          </div>

          {/* Queue Priority */}
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Queue Placement (Clash Prevention)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPriority('normal')}
                className={`p-3 rounded-2xl border text-left transition-all ${priority === 'normal'
                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-bold'
                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                  }`}
              >
                <div className="flex items-center space-x-1.5 mb-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span className="text-xs font-extrabold">Normal Queue</span>
                </div>
                <p className="text-[10px] text-gray-400 font-normal leading-tight">
                  Enters at the end of Dr. {selectedDoctorObj?.name || 'target'}'s waiting list.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPriority('urgent')}
                className={`p-3 rounded-2xl border text-left transition-all ${priority === 'urgent'
                  ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 font-bold'
                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                  }`}
              >
                <div className="flex items-center space-x-1.5 mb-1 text-red-600 dark:text-red-400">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span className="text-xs font-extrabold">Urgent Priority</span>
                </div>
                <p className="text-[10px] text-gray-400 font-normal leading-tight">
                  Placed at the top of the waiting queue for immediate consultation.
                </p>
              </button>
            </div>
          </div>

          {/* Optional Notes for Receiving Doctor */}
          <div className="space-y-1.5">
            <label className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Notes for Dr. {selectedDoctorObj?.name || 'Receiving Doctor'} (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Patient has high fever, vitals recorded by triage nurse..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all resize-none"
            />
          </div>

          {/* Modal Footer Buttons */}
          <div className="pt-2 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-bold text-xs hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || doctors.length === 0}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-extrabold text-xs shadow-md shadow-indigo-500/20 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none flex items-center space-x-2"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Transferring...</span>
                </>
              ) : (
                <>
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Confirm Assignment</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


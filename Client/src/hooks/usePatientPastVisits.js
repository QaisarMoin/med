import { useState, useEffect, useCallback, useMemo } from 'react';
import { consultationAPI, patientAPI } from '../services/api';

/**
 * Transform API snake_case consultation object to camelCase format
 * expected by all PrintPrescription modal components.
 */
export const apiConsultationToFormData = (c) => {
  if (!c) return null;

  let doctorAdvice = c.doctor_advice;
  if (typeof doctorAdvice === 'string') {
    try {
      doctorAdvice = JSON.parse(doctorAdvice);
    } catch {
      doctorAdvice = doctorAdvice
        ? [{ id: 'adv_0', text: doctorAdvice, status: 'ACTIVE', display_order: 1 }]
        : [];
    }
  }
  if (!Array.isArray(doctorAdvice)) doctorAdvice = [];

  return {
    id: c.id,
    patientId: c.patient_id,
    chiefComplaint: c.chief_complaint || '',
    diagnosisProvisional: c.diagnosis_provisional || '',
    diagnosisNotes: c.diagnosis_notes || '',
    developmentHistory: c.development_history || '',
    examination: c.examination || '',
    testsRecommended: Array.isArray(c.tests_recommended) ? c.tests_recommended : [],
    medications: Array.isArray(c.medications) ? c.medications : [],
    doctorAdvice,
    followUpDays: c.follow_up_days ?? '0',
    followUpValue: c.follow_up_value ?? null,
    followUpUnit: c.follow_up_unit ?? null,
    followUpDate: c.follow_up_date || null,
    followUpInstructions: c.follow_up_instructions || '',
    followUpStatus: c.follow_up_status || 'ACTIVE',
    vitals: c.vitals || {},
    history: c.history || '',
    status: c.status,
    created_at: c.created_at,
  };
};

/**
 * Shared hook loading a patient's consultations and un-consulted registered visits
 * so the top dropdown jump card and bottom timeline stay synchronized.
 */
export function usePatientPastVisits(patientId, refreshKey = 0) {
  const [consultations, setConsultations] = useState([]);
  const [patientVisits, setPatientVisits] = useState([]);
  const [loading, setLoading] = useState(Boolean(patientId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const LIMIT = 10;

  const fetchVisitsPage = useCallback(async (pageNum = 1, append = false) => {
    if (!patientId) return;
    if (pageNum === 1) {
      setLoading(true);
      setError(null);
    } else {
      setLoadingMore(true);
    }

    try {
      const consultReq = consultationAPI.getConsultationsByPatientId(patientId, { page: pageNum, limit: LIMIT });
      const regVisitsReq = pageNum === 1 ? patientAPI.getPatientVisits(patientId) : Promise.resolve(null);
      const [consultRes, visitsRes] = await Promise.allSettled([consultReq, regVisitsReq]);

      if (consultRes.status === 'rejected') throw consultRes.reason;
      const list = consultRes.value?.data?.consultations || [];
      const pagination = consultRes.value?.data?.pagination || {};
      setConsultations((prev) => (append ? [...prev, ...list] : list));
      setHasMore(Boolean(pagination.currentPage < pagination.totalPages));
      setPage(pageNum);

      if (pageNum === 1) {
        if (visitsRes.status === 'fulfilled') {
          const visits = visitsRes.value?.data?.visits || [];
          setPatientVisits(visits.filter((v) => Number(v.consultation_count) === 0));
        } else {
          setPatientVisits([]);
        }
      }
    } catch (err) {
      console.error('Error loading past visits:', err);
      setError('Failed to load past visits.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [patientId]);

  useEffect(() => {
    if (!patientId) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchVisitsPage(1, false);
    });
    return () => {
      cancelled = true;
    };
  }, [patientId, refreshKey, fetchVisitsPage]);

  const historyItems = useMemo(() => {
    const mappedVisits = (patientVisits || []).map((visit) => ({
      ...visit,
      id: `patient-visit-${visit.id}`,
      patient_id: visit.id,
      created_at: visit.visit_date || visit.created_at,
      diagnosis_provisional: visit.latest_diagnosis,
      isPatientVisit: true,
    }));
    return [...(consultations || []), ...mappedVisits].sort(
      (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
    );
  }, [consultations, patientVisits]);

  const loadMore = () => {
    if (!loadingMore && hasMore) fetchVisitsPage(page + 1, true);
  };

  return {
    historyItems,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
  };
}

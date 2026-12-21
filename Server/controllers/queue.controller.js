const jwt = require('jsonwebtoken');
const queueService = require('../services/queue.service');
const notificationService = require('../services/notification.service');
const { executeQuery } = require('../config/db');
const { createResponse } = require('../utils/response.util');
const { getJwtSecret } = require('../utils/jwt.util');

// POST /api/queue/verify — public, patient enters phone number scoped to a specific clinic
const verifyPatient = async (req, res) => {
  try {
    const { phone, clinic_id, clinicId } = req.body;
    const rawClinicId = clinic_id ?? clinicId;
    const targetClinicId = parseInt(rawClinicId, 10);
    if (!targetClinicId || Number.isNaN(targetClinicId) || targetClinicId <= 0) {
      return res.status(400).json(createResponse(false, null, 'Valid clinic_id is required', 400));
    }
    if (!phone) return res.status(400).json(createResponse(false, null, 'Phone number is required', 400));

    const patient = await queueService.verifyPatient(phone.trim(), targetClinicId);
    if (!patient) {
      return res.status(404).json(createResponse(false, null, 'Phone number not found in today\'s patient list. Access denied.', 404));
    }

    const queueToken = jwt.sign(
      {
        purpose: 'queue_wait',
        clinic_id: patient.clinic_id,
        patient_id: patient.id,
        doctor_id: patient.doctor_id,
      },
      getJwtSecret(),
      { expiresIn: '6h', algorithm: 'HS256' }
    );

    res.json(createResponse(true, {
      patient_id: patient.id,
      patient_name: patient.name,
      clinic_id: patient.clinic_id,
      doctor_id: patient.doctor_id,        // ← needed for doctor-level queue filter
      queue_position: patient.queue_position,
      status: patient.status,
      doctor_name: patient.doctor_name,
      queueToken,
    }, 'Patient verified'));
  } catch (err) {
    res.status(500).json(createResponse(false, null, err.message));
  }
};

// GET /api/queue/:clinicId — public, live queue for a clinic
const getTodayQueue = async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { doctor_id } = req.query;  // optional — filter by doctor
    if (!clinicId) return res.status(400).json(createResponse(false, null, 'Clinic ID is required', 400));

    const queue = await queueService.getTodayQueue(clinicId, doctor_id || null);
    res.json(createResponse(true, { queue, total: queue.length }, 'Queue fetched'));
  } catch (err) {
    res.status(500).json(createResponse(false, null, err.message));
  }
};

// GET /api/queue/clinic-screen/:clinicId — public, aggregated TV screen view
const getClinicScreenQueue = async (req, res) => {
  try {
    const { clinicId } = req.params;
    if (!clinicId) return res.status(400).json(createResponse(false, null, 'Clinic ID is required', 400));

    const queueData = await queueService.getClinicScreenQueueData(clinicId);
    res.json(createResponse(true, queueData, 'Clinic Screen Queue fetched'));
  } catch (err) {
    res.status(500).json(createResponse(false, null, err.message));
  }
};

// PATCH /api/queue/:patientId/status — protected, receptionist/doctor updates status
const updateStatus = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));

    const { patientId } = req.params;
    const { status } = req.body;
    if (!status) return res.status(400).json(createResponse(false, null, 'Status is required', 400));

    const result = await queueService.updatePatientStatus(patientId, clinicId, status);
    
    // Fire off background notifications ONLY if status actually changed
    if (result.changed && status !== 'in progress') {
      notificationService.sendStatusUpdateNotification(patientId, clinicId, status).catch(console.error);
    }

    res.json(createResponse(true, result, 'Status updated'));
  } catch (err) {
    const code = err.message.includes('not found') ? 404 : err.message.includes('Invalid') ? 400 : 500;
    res.status(code).json(createResponse(false, null, err.message, code));
  }
};

module.exports = { verifyPatient, getTodayQueue, getClinicScreenQueue, updateStatus };

const staffService = require('../services/staff.service');
const authService = require('../services/auth.service');
const { executeQuery } = require('../config/db');
const { createResponse } = require('../utils/response.util');
const auditService = require('../services/audit.service');

// --- RECEPTIONISTS ---

const registerReceptionist = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const userData = { ...req.body, role: 'receptionist', clinic_id: clinicId };
    const user = await authService.registerUser(userData);
    auditService.logSecurityEvent({
      eventType: 'STAFF_CREATED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'receptionist',
      targetId: String(user?.id || ''),
      outcome: 'SUCCESS'
    });
    res.status(201).json(createResponse(true, { user }, 'Receptionist registered successfully', 201));
  } catch (err) {
    if (err.message === 'Email already registered') return res.status(409).json(createResponse(false, null, err.message, 409));
    res.status(500).json(createResponse(false, null, 'Registration failed', 500));
  }
};

const listReceptionists = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { search } = req.query;
    const receptionists = await staffService.listReceptionists(clinicId, search);
    res.json(createResponse(true, { receptionists }, 'Receptionists fetched'));
  } catch (err) {
    res.status(500).json(createResponse(false, null, 'Failed to fetch receptionists'));
  }
};

const updateReceptionist = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { id } = req.params;
    const updated = await staffService.updateReceptionist(id, clinicId, req.body);
    res.json(createResponse(true, { receptionist: updated }, 'Receptionist updated'));
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 400).json(createResponse(false, null, err.message));
  }
};

const toggleStatus = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { id } = req.params;
    const { status } = req.body;
    const updated = await staffService.toggleStatus(id, clinicId, status);
    auditService.logSecurityEvent({
      eventType: 'STAFF_STATUS_CHANGED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'receptionist',
      targetId: String(id),
      outcome: 'SUCCESS',
      details: { status }
    });
    res.json(createResponse(true, { receptionist: updated }, `Status set to ${status}`));
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 400).json(createResponse(false, null, err.message));
  }
};

const deleteReceptionist = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { id } = req.params;
    await staffService.deleteReceptionist(id, clinicId);
    auditService.logSecurityEvent({
      eventType: 'STAFF_DELETED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'receptionist',
      targetId: String(id),
      outcome: 'SUCCESS'
    });
    res.json(createResponse(true, null, 'Receptionist deleted'));
  } catch (err) {
    const isNotFound = err.message.includes('not found');
    res.status(isNotFound ? 404 : 500).json(createResponse(false, null, isNotFound ? err.message : 'Failed to delete receptionist'));
  }
};

// --- DOCTORS ---

const registerDoctor = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    // --- Slot Limit Enforcement ---
    const clinicRes = await executeQuery('SELECT plan_type, extra_doctors FROM clinics WHERE id = ?', [clinicId]);
    if (clinicRes.length === 0) return res.status(404).json(createResponse(false, null, 'Clinic not found'));
    
    const { plan_type, extra_doctors } = clinicRes[0];
    // Identify base slots from plan name
    const baseSlots = (plan_type && plan_type.toUpperCase().includes('MULTI')) ? 4 : 1;
    const maxDoctors = baseSlots + (extra_doctors || 0);

    // Count ONLY users with role 'doctor' (Admin is FREE)
    const docCountRes = await executeQuery('SELECT COUNT(*) as count FROM users WHERE clinic_id = ? AND role = "doctor"', [clinicId]);
    const currentDoctorCount = docCountRes[0].count;

    if (currentDoctorCount >= maxDoctors) {
      return res.status(403).json(createResponse(false, null, `Doctor slot limit reached (${currentDoctorCount}/${maxDoctors}). Please purchase more slots.`));
    }
    // ------------------------------

    const userData = { ...req.body, role: 'doctor', clinic_id: clinicId };
    const user = await authService.registerUser(userData);
    auditService.logSecurityEvent({
      eventType: 'STAFF_CREATED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'doctor',
      targetId: String(user?.id || ''),
      outcome: 'SUCCESS'
    });
    res.status(201).json(createResponse(true, { user }, 'Doctor registered successfully', 201));
  } catch (err) {
    if (err.message === 'Email already registered') return res.status(409).json(createResponse(false, null, err.message, 409));
    res.status(500).json(createResponse(false, null, 'Registration failed', 500));
  }
};

const listDoctors = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { search } = req.query;
    const doctors = await staffService.listDoctors(clinicId, search);
    res.json(createResponse(true, { doctors }, 'Doctors fetched'));
  } catch (err) {
    res.status(500).json(createResponse(false, null, 'Failed to fetch doctors'));
  }
};

const updateDoctor = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { id } = req.params;
    const updated = await staffService.updateDoctor(id, clinicId, req.body);
    res.json(createResponse(true, { doctor: updated }, 'Doctor updated'));
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 400).json(createResponse(false, null, err.message));
  }
};

const toggleDoctorStatus = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { id } = req.params;
    const { status } = req.body;
    const updated = await staffService.toggleDoctorStatus(id, clinicId, status);
    auditService.logSecurityEvent({
      eventType: 'STAFF_STATUS_CHANGED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'doctor',
      targetId: String(id),
      outcome: 'SUCCESS',
      details: { status }
    });
    res.json(createResponse(true, { doctor: updated }, `Status set to ${status}`));
  } catch (err) {
    res.status(err.message.includes('not found') ? 404 : 400).json(createResponse(false, null, err.message));
  }
};

const reactivateDoctor = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    // --- Slot Limit Enforcement ---
    const clinicRes = await executeQuery('SELECT plan_type, extra_doctors FROM clinics WHERE id = ?', [clinicId]);
    if (clinicRes.length === 0) return res.status(404).json(createResponse(false, null, 'Clinic not found'));
    
    const { plan_type, extra_doctors } = clinicRes[0];
    const maxDoctors = (plan_type === 'multiple' ? 4 : 1) + (extra_doctors || 0);

    const docCountRes = await executeQuery('SELECT COUNT(*) as count FROM users WHERE clinic_id = ? AND role = "doctor" AND billing_status = "active"', [clinicId]);
    // Note: admin takes 1 slot, so we must count admins and active doctors
    const adminCountRes = await executeQuery('SELECT COUNT(*) as count FROM users WHERE clinic_id = ? AND role = "admin"', [clinicId]);
    const currentActiveCount = docCountRes[0].count + adminCountRes[0].count;

    if (currentActiveCount >= maxDoctors) {
      return res.status(403).json(createResponse(false, null, `Doctor slot limit reached (${currentActiveCount}/${maxDoctors}). Please purchase more slots to reactivate this doctor.`));
    }

    const { id } = req.params;
    await executeQuery('UPDATE users SET billing_status = "active" WHERE id = ? AND clinic_id = ?', [id, clinicId]);
    auditService.logSecurityEvent({
      eventType: 'STAFF_REACTIVATED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'doctor',
      targetId: String(id),
      outcome: 'SUCCESS'
    });
    res.json(createResponse(true, null, `Doctor reactivated successfully!`));
  } catch (err) {
    res.status(500).json(createResponse(false, null, 'Failed to reactivate doctor'));
  }
};

const deleteDoctor = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { id } = req.params;
    await staffService.deleteDoctor(id, clinicId);
    auditService.logSecurityEvent({
      eventType: 'STAFF_DELETED',
      actorUserId: req.user?.id,
      clinicId,
      ipAddress: req.ip,
      targetType: 'doctor',
      targetId: String(id),
      outcome: 'SUCCESS'
    });
    res.json(createResponse(true, null, 'Doctor deleted'));
  } catch (err) {
    const isNotFound = err.message.includes('not found');
    res.status(isNotFound ? 404 : 500).json(createResponse(false, null, isNotFound ? err.message : 'Failed to delete doctor'));
  }
};

module.exports = { 
  registerReceptionist, listReceptionists, updateReceptionist, toggleStatus, deleteReceptionist,
  registerDoctor, listDoctors, updateDoctor, toggleDoctorStatus, deleteDoctor, reactivateDoctor
};

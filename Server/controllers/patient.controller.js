const fs = require('fs');
const path = require('path');
const compressionService = require('../services/compression.service');
const patientService = require('../services/patient.service');
const patientPortalService = require('../services/patientPortal.service');
const notificationService = require('../services/notification.service');
const auditService = require('../services/audit.service');
const billingService = require('../services/billing.service');
const { executeQuery } = require('../config/db');
const { createResponse } = require('../utils/response.util');
const { generatePatientCode, normalizeDob } = require('../utils/patient.util');
const { getClinicTodayDate } = require('../utils/clinicDate.util');
const { CRITICAL_VITAL_THRESHOLDS } = require('../utils/vitals.util');

// Create new patient
const createPatient = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { opd_billing: opdBilling, service_billing: serviceBilling, ...rawBody } = req.body;
    const rawConsultationFee =
      rawBody.consultation_fees !== undefined && rawBody.consultation_fees !== null && rawBody.consultation_fees !== ''
        ? rawBody.consultation_fees
        : (opdBilling && opdBilling.fee !== undefined && opdBilling.fee !== null && opdBilling.fee !== ''
          ? opdBilling.fee
          : undefined);

    const creatorRole = String(req.user?.role || '').toLowerCase();
    const isEligibleBillingRole = ['admin', 'receptionist'].includes(creatorRole);

    const patientData = {
      ...rawBody,
      clinic_id: clinicId,
      // - Doctor role: always assign themselves
      // - Receptionist/Admin: use the doctor_id from the request body (chosen via dropdown/voice)
      doctor_id: req.user.role === 'doctor'
        ? req.user.id
        : (rawBody.doctor_id || null),
      consultation_fees: rawConsultationFee,
      registered_by: req.user.id,
      registration_idempotency_key: rawBody.registration_idempotency_key || null,
    };

    console.log('--- PATIENT CONTROLLER: createPatient START ---');
    let patient;
    if (
      rawBody.visit_purpose === 'service' &&
      serviceBilling &&
      Array.isArray(serviceBilling.items) &&
      serviceBilling.items.length > 0 &&
      isEligibleBillingRole
    ) {
      try {
        patient = await patientService.createPatientWithServiceBill(patientData, serviceBilling, req.user.id);
      } catch (svcBillErr) {
        const statusCode = svcBillErr.statusCode || 500;
        return res.status(statusCode).json(
          createResponse(false, null, svcBillErr.message || 'Failed to create patient and service bill', statusCode)
        );
      }
    } else {
      patient = await patientService.createPatient(patientData);
    }

    // HIPAA Audit: Log patient creation
    auditService.logPatientAction(patient.id, req.user.id, 'CREATED', { name: patient.name });

    // Phase 4: Auto OPD billing for today's live walk-in registrations by admin/receptionist only.
    // Excludes historical records, future scheduled visits, QR self-registration, cron activations, and doctor role.
    const todayIst = getClinicTodayDate();
    const isEligibleWalkIn =
      patient &&
      patient.status === 'in' &&
      patient.visit_purpose !== 'service' &&
      String(patient.appointment_date || '').slice(0, 10) === todayIst &&
      !patient.opd_bill_id;

    if (isEligibleBillingRole && isEligibleWalkIn) {
      try {
        const resolvedOpdFee = await billingService.getOpdFee(clinicId, patient.doctor_id || null);
        const hasOpdPayload = Boolean(opdBilling && typeof opdBilling === 'object');
        const hasPayloadFee =
          hasOpdPayload &&
          opdBilling.fee !== undefined &&
          opdBilling.fee !== null &&
          opdBilling.fee !== '';
        const hasBodyFee =
          rawBody.consultation_fees !== undefined &&
          rawBody.consultation_fees !== null &&
          rawBody.consultation_fees !== '';

        let feeToBill;
        if (hasPayloadFee) {
          feeToBill = Number(opdBilling.fee);
        } else if (hasBodyFee) {
          feeToBill = Number(rawBody.consultation_fees);
        } else {
          feeToBill = Number(resolvedOpdFee?.price || 0);
        }

        if (Number.isFinite(feeToBill) && feeToBill > 0) {
          let serviceId = resolvedOpdFee?.service_id || null;
          let serviceName = resolvedOpdFee?.name || 'OPD Consultation';

          if (hasOpdPayload && opdBilling.service_id !== undefined) {
            serviceId = opdBilling.service_id ? Number(opdBilling.service_id) : null;
            if (serviceId && serviceId !== resolvedOpdFee?.service_id) {
              const svcRows = await executeQuery(
                'SELECT name FROM clinic_services WHERE id = ? AND clinic_id = ? LIMIT 1',
                [serviceId, clinicId]
              );
              if (svcRows && svcRows.length > 0 && svcRows[0].name) {
                serviceName = svcRows[0].name;
              }
            } else if (!serviceId) {
              serviceName = 'OPD Consultation';
            }
          }

          const billPayments =
            hasOpdPayload && opdBilling.collect
              ? (Array.isArray(opdBilling.payments) ? opdBilling.payments : [])
              : [];

          const createdBill = await billingService.createBill(clinicId, req.user.id, {
            patient_id: patient.id,
            doctor_id: patient.doctor_id || null,
            bill_type: 'OPD',
            merge_today_bill: true,
            idempotency_key: `opd-${clinicId}-${patient.id}`,
            items: [
              {
                service_id: serviceId,
                doctor_id: patient.doctor_id || null,
                service_name: serviceName || 'OPD Consultation',
                qty: 1,
                price: feeToBill,
                discount: 0,
              },
            ],
            payments: billPayments,
          });

          patient.opd_bill = createdBill;
          patient.opd_bill_id = createdBill.id;
          patient.opd_bill_number = createdBill.bill_number;
        }
      } catch (billErr) {
        console.error('--- AUTO OPD BILLING WARNING ---', billErr.message);
        patient.opd_bill = null;
        patient.opd_bill_error = billErr.message || 'OPD bill could not be generated';
      }
    }

    console.log('--- PATIENT CONTROLLER: Sending 201 Response ---');
    // 1. Send response IMMEDIATELY to prevent frontend timeout
    res.status(201).json(
      createResponse(true, patient, 'Patient created successfully', 201)
    );

    // 2. Perform slow background tasks AFTER sending response
    // On cPanel, we must ensure these don't block subsequent requests or crash.
    setImmediate(() => {
      notificationService.sendRegistrationNotifications(patient).catch(err => {
        console.error('--- REGISTRATION NOTIFICATION ERROR ---', err);
      });
    });
  } catch (error) {
    console.error('--- PATIENT CREATION ERROR ---', error);
    if (!res.headersSent) {
      const isConflict =
        error?.statusCode === 409 ||
        /already active in today|Duplicate active entry|Duplicate appointment|Duplicate historical|already exists|already has an active appointment/i.test(
          error?.message || ''
        );
      const statusCode = isConflict ? 409 : (error?.statusCode || 500);
      res.status(statusCode).json(
        createResponse(false, null, error.message || 'Internal Server Error', statusCode)
      );
    }
  }
};

// Create new patient (Public, Self-Registration)
const createPublicPatient = async (req, res) => {
  try {
    const { clinic_id, doctor_id, name, age, date_of_birth, age_unit, gender, phone, email, address, consultation_fees, consent_given, appointment_date } = req.body;

    if (!clinic_id || !doctor_id) {
      return res.status(400).json(createResponse(false, null, 'Clinic and Doctor ID are required for self-registration', 400));
    }

    const hasDob = Boolean(date_of_birth && String(date_of_birth).trim() !== '');
    const hasAge = age !== undefined && age !== null && age !== '' && Number.isFinite(Number(age));

    if (!name || !phone || (!hasDob && !hasAge)) {
      return res.status(400).json(createResponse(false, null, 'Name, Phone number, and either Date of Birth or Age are required', 400));
    }

    let resolvedDob = hasDob ? normalizeDob(date_of_birth) : null;
    let resolvedAge = hasAge ? Math.max(0, Math.floor(Number(age))) : null;

    if (!resolvedDob && resolvedAge !== null) {
      const approx = new Date();
      const unit = String(age_unit || 'years').toLowerCase();
      if (unit === 'days') approx.setDate(approx.getDate() - resolvedAge);
      else if (unit === 'months') approx.setMonth(approx.getMonth() - resolvedAge);
      else approx.setFullYear(approx.getFullYear() - resolvedAge);
      resolvedDob = normalizeDob(approx);
      if (unit !== 'years') {
        resolvedAge = 0;
      }
    } else if (resolvedDob && resolvedAge === null) {
      const today = new Date();
      const birthDate = new Date(resolvedDob);
      let years = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) years -= 1;
      resolvedAge = Math.max(0, years);
    }

    // Security Verification: Ensure doctor exists, is active, and belongs to this clinic
    const validDoctors = await executeQuery(
      `SELECT id, name FROM users WHERE id = ? AND clinic_id = ? AND role IN ('doctor', 'admin') AND status = 'active'`,
      [doctor_id, clinic_id]
    );

    if (!validDoctors || validDoctors.length === 0) {
      return res.status(400).json(
        createResponse(false, null, 'The selected doctor is invalid or not active in this clinic', 400)
      );
    }

    // Date normalization & past date validation (clinic IST timezone)
    const todayStr = getClinicTodayDate();
    const targetApptDate = appointment_date ? normalizeDob(appointment_date) : todayStr;

    if (!targetApptDate || targetApptDate < todayStr) {
      return res.status(400).json(
        createResponse(false, null, 'Appointment date cannot be in the past', 400)
      );
    }

    // Check existing candidates via phone hash
    const matchResult = await patientService.findMatchingPatients(clinic_id, phone, {
      name,
      date_of_birth: resolvedDob,
      age: resolvedAge,
      age_mode: Boolean(req.body.age_mode),
      age_unit: age_unit || 'years',
    });

    // Duplicate check: Same clinic + same appointment_date + exact match (phone + name + DOB)
    if (matchResult.hasExactMatch) {
      const activeDuplicate = matchResult.candidates.find(c =>
        c.isExactMatch &&
        (c.appointment_date === targetApptDate || (targetApptDate === todayStr && c.isTodayActive)) &&
        ['scheduled', 'in', 'in progress'].includes(c.status)
      );

      if (activeDuplicate) {
        const isLiveWaiting = ['in', 'in progress'].includes(activeDuplicate.status) && (activeDuplicate.appointment_date === targetApptDate || targetApptDate === todayStr || activeDuplicate.isTodayActive);
        const errorMsg = isLiveWaiting
          ? 'You are already registered and waiting in today\'s queue at this clinic. Please speak with the receptionist.'
          : 'You already have an active appointment scheduled for this date at this clinic.';
        return res.status(409).json(
          createResponse(false, null, errorMsg, 409)
        );
      }
    }

    // Only reuse an existing verified patient_code; leave null for first-time patients so
    // patientService.createPatient resolves/generates patient_code atomically inside its lock.
    const existingPatientCode =
      matchResult.hasExactMatch && matchResult.exactMatch?.patient_code
        ? matchResult.exactMatch.patient_code
        : null;
    const visitType = existingPatientCode ? 'revisit' : 'new';

    const patientData = {
      name,
      age: resolvedAge,
      age_mode: Boolean(req.body.age_mode),
      age_unit: age_unit || 'years',
      date_of_birth: resolvedDob,
      gender,
      phone,
      email,
      address,
      clinic_id,
      doctor_id,
      consultation_fees,
      consent_given,
      appointment_date: targetApptDate,
      patient_code: existingPatientCode,
      visit_type: visitType,
      isLiveVisit: targetApptDate === todayStr,
      registration_idempotency_key: req.body.registration_idempotency_key || null,
    };

    const patient = await patientService.createPatient(patientData);

    // HIPAA Audit: Log public self-registration
    auditService.logPatientAction(patient.id, 0, 'CREATED', { type: 'PUBLIC_SELF_REG', patient_code: patient.patient_code });

    // Asynchronously send registration emails
    notificationService.sendRegistrationNotifications(patient).catch(console.error);

    res.status(201).json(createResponse(true, patient, 'Patient registered successfully', 201));
  } catch (error) {
    console.error('Public patient creation error:', error);
    if (error?.statusCode === 409 || (error.message && /already active in today|Duplicate active entry|Duplicate appointment|already has an active appointment/i.test(error.message))) {
      const isFutureConflict = /scheduled|appointment/i.test(error.message || '');
      return res.status(409).json(
        createResponse(
          false,
          null,
          isFutureConflict
            ? 'You already have an active appointment scheduled for this date at this clinic.'
            : 'You are already registered and waiting in today\'s queue at this clinic. Please speak with the receptionist.',
          409
        )
      );
    }
    res.status(500).json(createResponse(false, null, error.message || 'Failed to register patient', 500));
  }
};

// Get all patients
const getAllPatients = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { page = 1, limit = 10, search, todayOnly, status, registered_by, deduplicate, from, to } = req.query;
    const userRole = req.user?.role;

    // Doctors only see their own patients; admins and receptionists see entire clinic's patients
    const doctorFilter = userRole === 'doctor' ? req.user.id : null;

    const result = await patientService.getAllPatients({
      page: parseInt(page),
      limit: parseInt(limit),
      search,
      todayOnly,
      status,
      registered_by,
      deduplicate,
      from,
      to,
      clinic_id: clinicId,
      doctor_id: doctorFilter
    });

    // HIPAA Audit: Identify source page (explicit from frontend or fallback)
    const sourcePage = req.query.source || (todayOnly === 'true' || todayOnly === true ? 'Doctor Consultation page' : 'Receptionist Voice Assistant page');

    // HIPAA Audit: Simplified Logging (Page Name only in details)
    if (result.patients && result.patients.length === 1) {
      auditService.logPatientAction(result.patients[0].id, req.user.id, 'LIST_VIEWED', sourcePage);
    } else if (result.patients && result.patients.length > 1) {
      const patientIds = result.patients.map(p => p.id);
      auditService.logPatientAction(JSON.stringify(patientIds), req.user.id, 'LIST_VIEWED', sourcePage);
    } else {
      auditService.logPatientAction(null, req.user.id, 'LIST_VIEWED', sourcePage);
    }

    res.status(200).json(
      createResponse(true, result, 'Patients retrieved successfully')
    );
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json(createResponse(false, null, error.message, 409));
    }
    throw error;
  }
};

// Get all patients (Admin - ALL clinic patients, no doctor filter)
const getAllPatientsAdmin = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));
    // Only admins can call this endpoint
    if (req.user?.role !== 'admin') return res.status(403).json(createResponse(false, null, 'Access denied'));

    const { page = 1, limit = 10, search, todayOnly, status, registered_by, deduplicate, from, to } = req.query;

    // doctor_id = null → no filter → returns ALL patients in the clinic
    const result = await patientService.getAllPatients({
      page: parseInt(page),
      limit: parseInt(limit),
      search,
      todayOnly,
      status,
      registered_by,
      deduplicate,
      from,
      to,
      clinic_id: clinicId,
      doctor_id: null   // explicitly no filter
    });

    // HIPAA Audit: Simplified Logging for Admin list
    const sourcePage = req.query.source || 'Patient Record Page';

    if (result.patients && result.patients.length === 1) {
      auditService.logPatientAction(result.patients[0].id, req.user.id, 'LIST_VIEWED', sourcePage);
    } else if (result.patients && result.patients.length > 1) {
      const patientIds = result.patients.map(p => p.id);
      auditService.logPatientAction(JSON.stringify(patientIds), req.user.id, 'LIST_VIEWED', sourcePage);
    } else {
      auditService.logPatientAction(null, req.user.id, 'LIST_VIEWED', sourcePage);
    }

    res.status(200).json(
      createResponse(true, result, 'All clinic patients retrieved successfully')
    );
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json(createResponse(false, null, error.message, 409));
    }
    throw error;
  }
};

// Get patient by ID
const getPatientById = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;

    const patient = await patientService.getPatientById(patientId, clinicId);

    // HIPAA Audit: Individual view details
    if (patient) {
      auditService.logPatientAction(patientId, req.user.id, 'VIEWED', "Patient consultation opened");
    }

    if (!patient) {
      return res.status(404).json(
        createResponse(false, null, 'Patient not found', 404)
      );
    }

    res.status(200).json(
      createResponse(true, patient, 'Patient retrieved successfully')
    );
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json(createResponse(false, null, error.message, 409));
    }
    throw error;
  }
};

// Update patient
const updatePatient = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const patientData = req.body;

    const patient = await patientService.updatePatient(patientId, clinicId, patientData);

    // HIPAA Audit: Log patient update
    if (patient) {
      auditService.logPatientAction(patientId, req.user.id, 'UPDATED');
    }

    if (!patient) {
      return res.status(404).json(
        createResponse(false, null, 'Patient not found or unauthorized', 404)
      );
    }

    // Check if the update included a status change AND it actually changed from previous
    if (patient.statusChanged && patient.status !== 'in progress') {
      notificationService.sendStatusUpdateNotification(patientId, clinicId, patient.status).catch(console.error);
    }

    res.status(200).json(
      createResponse(true, patient, 'Patient updated successfully')
    );
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json(createResponse(false, null, error.message, 409));
    }
    throw error;
  }
};

// Get all visits for a patient (by patient_code) for granular deletion/review
const getPatientVisits = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const data = await patientService.getPatientVisits(patientId, clinicId);

    if (!data) {
      return res.status(404).json(createResponse(false, null, 'Patient not found', 404));
    }

    res.status(200).json(createResponse(true, data, 'Patient visits retrieved successfully'));
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json(createResponse(false, null, error.message, 409));
    }
    throw error;
  }
};

// Delete patient (supports single visit, specific date, specific visitIds, or entire patient_code)
const deletePatient = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));
    if (!['admin', 'doctor'].includes(req.user?.role)) {
      return res.status(403).json(createResponse(false, null, 'Only Admin or Doctor can delete patient records', 403));
    }

    const { patientId } = req.params;
    const mode = req.body?.mode || req.query?.mode || 'visit';
    const visitDate = req.body?.visitDate || req.query?.visitDate || null;
    const visitIds = req.body?.visitIds || null;

    const result = await patientService.deletePatient(patientId, clinicId, {
      mode,
      visitDate,
      visitIds,
      deletedBy: req.user.id
    });

    if (!result) {
      return res.status(404).json(
        createResponse(false, null, 'Patient or matching visit record not found', 404)
      );
    }

    // HIPAA Audit: Log patient soft-deletion with per-ID target_patient_id rows
    const auditDetails = `mode=${mode}${visitDate ? `,date=${visitDate}` : ''}`;
    if (Array.isArray(result.deletedIds) && result.deletedIds.length > 1) {
      auditService.logBulkPatientAction(result.deletedIds, req.user.id, 'DELETED', auditDetails);
    } else {
      auditService.logPatientAction(result.deletedIds?.[0] || patientId, req.user.id, 'DELETED', auditDetails);
    }

    res.status(200).json(
      createResponse(true, result, `${result.deletedCount} visit record(s) deleted successfully`)
    );
  } catch (error) {
    if (error.message && (error.message.includes('required') || error.message.includes('Invalid') || error.message.includes('No valid'))) {
      return res.status(400).json(createResponse(false, null, error.message, 400));
    }
    throw error;
  }
};

// Admin-only restore of soft-deleted patient record(s) by patient_code or patient id
const restorePatient = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));
    if (req.user?.role !== 'admin') {
      return res.status(403).json(createResponse(false, null, 'Only Admin can restore deleted patient records', 403));
    }

    const patientCodeOrId = req.params.patientCode || req.params.patientId;
    const mode = req.body?.mode || req.query?.mode || 'all';
    const visitDate = req.body?.visitDate || req.query?.visitDate || null;
    const visitIds = req.body?.visitIds || null;

    const result = await patientService.restorePatient(patientCodeOrId, clinicId, {
      mode,
      visitDate,
      visitIds,
      restoredBy: req.user.id
    });

    if (!result) {
      return res.status(404).json(
        createResponse(false, null, 'No soft-deleted patient or matching visit record found', 404)
      );
    }

    const auditDetails = `mode=${mode}${visitDate ? `,date=${visitDate}` : ''}${result.patient_code ? `,code=${result.patient_code}` : ''}`;
    if (Array.isArray(result.restoredIds) && result.restoredIds.length > 1) {
      auditService.logBulkPatientAction(result.restoredIds, req.user.id, 'RESTORED', auditDetails);
    } else {
      auditService.logPatientAction(result.restoredIds?.[0] || patientCodeOrId, req.user.id, 'RESTORED', auditDetails);
    }

    res.status(200).json(
      createResponse(true, result, `${result.restoredCount} visit record(s) restored successfully`)
    );
  } catch (error) {
    if (error.message && (error.message.includes('required') || error.message.includes('Invalid') || error.message.includes('No valid'))) {
      return res.status(400).json(createResponse(false, null, error.message, 400));
    }
    throw error;
  }
};

// Update patient vitals
const updateVitals = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const vitalsData = req.body;

    const patient = await patientService.updateVitals(patientId, clinicId, vitalsData);

    if (!patient) {
      return res.status(404).json(
        createResponse(false, null, 'Patient not found or could not update vitals', 404)
      );
    }

    res.status(200).json(
      createResponse(true, patient, 'Patient vitals updated successfully')
    );
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json(createResponse(false, null, error.message, 409));
    }
    throw error;
  }
};

// PATCH /patient/status/:patientId — update only the status field (lifecycle changes)
const updatePatientStatus = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const { status } = req.body;
    if (!status) return res.status(400).json(createResponse(false, null, 'status is required', 400));

    const updateResult = await patientService.updatePatientStatus(patientId, clinicId, status);
    if (!updateResult.success) return res.status(404).json(createResponse(false, null, 'Patient not found', 404));

    // Fire off WA + email ONLY if status actually changed
    if (updateResult.changed && status !== 'in progress') {
      notificationService.sendStatusUpdateNotification(patientId, clinicId, status).catch(console.error);
    }

    res.status(200).json(createResponse(true, { status }, 'Patient status updated successfully'));
  } catch (error) {
    console.error('Error in updatePatientStatus controller:', error);
    const statusCode = error.message === 'Invalid status' ? 400 : 500;
    return res.status(statusCode).json(createResponse(false, null, error.message || 'Failed to update patient status', statusCode));
  }
};

// GET /patient/dummy — returns dummy data loaded from JSON
const getDummyPatients = async (req, res) => {
  try {
    const DUMMY_PATIENTS = require('../json/dummy_patients.json');
    res.status(200).json(createResponse(true, DUMMY_PATIENTS, 'Dummy patients retrieved'));
  } catch (error) {
    res.status(500).json(createResponse(false, null, 'Failed to load dummy patients'));
  }
};

// GET /patient/migrate-stale — batch flip yesterday's 'in' patients to 'hold'
const migrateStalePatientsToHold = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned', 403));

    const count = await patientService.migrateStalePatientsToHold(clinicId);
    res.status(200).json(createResponse(true, { migrated: count }, `Migrated ${count} stale patients to hold`));
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json(createResponse(false, null, error.message, 409));
    }
    throw error;
  }
};

// Upload patient reports (PDFs up to 10MB, Images up to 5MB)
const uploadReports = async (req, res) => {
  try {
    const files = req.files;
    if (!files || files.length === 0) {
      return res.status(400).json(createResponse(false, null, 'No files were uploaded', 400));
    }

    const uploadedReports = [];
    const oversizedFiles = [];

    for (const file of files) {
      const isImage = file.mimetype.startsWith('image/');
      const isPdf = file.mimetype === 'application/pdf';

      // Verify limits: PDF <= 10MB, Images <= 5MB
      if (isImage && file.size > 5 * 1024 * 1024) {
        oversizedFiles.push(`${file.originalname} exceeds 5MB image limit`);
        try { fs.unlinkSync(file.path); } catch (e) { }
        continue;
      }

      if (isPdf && file.size > 10 * 1024 * 1024) {
        oversizedFiles.push(`${file.originalname} exceeds 10MB PDF limit`);
        try { fs.unlinkSync(file.path); } catch (e) { }
        continue;
      }

      // Efficient Server-Side Compression:
      // Compresses PDF (font deduplication, object stream packing, JPEG raster optimization)
      // or Image (1800px max, MozJPEG/WebP) while guaranteeing high medical readability
      let finalSize = file.size;
      let percentSaved = 0;
      let pageCount = 1;
      try {
        const compRes = await compressionService.compressFileInPlace(file.path, file.mimetype);
        finalSize = compRes.compressedSize;
        percentSaved = compRes.percentSaved;
        pageCount = compRes.pageCount || 1;
      } catch (compErr) {
        console.warn('Report compression non-fatal error:', compErr.message);
      }

      const relativePath = `/uploads/patient_reports/${file.filename}`;
      uploadedReports.push({
        id: `rep-${Date.now()}-${Math.round(Math.random() * 1e6)}`,
        name: file.originalname,
        path: relativePath,
        type: isPdf ? 'pdf' : 'image',
        mimeType: file.mimetype,
        size: finalSize,
        original_size: file.size,
        percent_saved: percentSaved,
        page_count: pageCount,
        uploaded_at: new Date().toISOString()
      });
    }

    if (oversizedFiles.length > 0 && uploadedReports.length === 0) {
      return res.status(400).json(createResponse(false, null, oversizedFiles.join(', '), 400));
    }

    return res.status(200).json(
      createResponse(true, { reports: uploadedReports, warnings: oversizedFiles }, 'Reports uploaded successfully', 200)
    );
  } catch (error) {
    console.error('Error uploading reports:', error);
    return res.status(500).json(createResponse(false, null, error.message || 'Failed to upload reports', 500));
  }
};

// Extract and stream a single page on-demand from a multi-page PDF report
const getReportPage = async (req, res) => {
  try {
    const { reportPath, page } = req.query;
    if (!reportPath) {
      return res.status(400).json(createResponse(false, null, 'reportPath query parameter is required', 400));
    }

    // Security check: Must reside within uploads/patient_reports, prevent path traversal
    const cleanFilename = path.basename(reportPath);
    const fullPath = path.join(__dirname, '..', 'uploads', 'patient_reports', cleanFilename);

    const pageNum = parseInt(page, 10) || 1;
    const { buffer, totalPages, isPdf } = await compressionService.extractSinglePage(fullPath, pageNum);

    res.removeHeader("X-Frame-Options");
    res.removeHeader("Content-Security-Policy");
    res.removeHeader("Cross-Origin-Opener-Policy");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Expose-Headers", "X-Total-Pages, X-Current-Page");
    res.setHeader("X-Total-Pages", String(totalPages));
    res.setHeader("X-Current-Page", String(pageNum));
    res.setHeader("Cache-Control", "public, max-age=86400"); // Cache extracted single page in browser

    if (isPdf) {
      res.setHeader("Content-Type", "application/pdf");
    } else {
      res.setHeader("Content-Type", "image/jpeg");
    }

    return res.end(buffer);
  } catch (error) {
    console.error('Error extracting report page:', error.message);
    return res.status(404).json(createResponse(false, null, error.message || 'Report page not found', 404));
  }
};

// Delete a patient report
const deleteReport = async (req, res) => {
  try {
    const { patientId } = req.params;
    const { reportPath } = req.body;
    const clinicId = req.user?.clinic_id;

    if (!clinicId) {
      return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));
    }

    if (!reportPath) {
      return res.status(400).json(createResponse(false, null, 'Report path is required', 400));
    }

    const result = await patientService.deletePatientReport(patientId, clinicId, reportPath);
    return res.status(200).json(createResponse(true, result, 'Report deleted successfully', 200));
  } catch (error) {
    console.error('Error deleting report:', error);
    return res.status(500).json(createResponse(false, null, error.message || 'Failed to delete report', 500));
  }
};

// Match patients by phone and optional name/DOB (Phase 4)
const matchPatients = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));

    const { phone, name, date_of_birth, age, age_mode, age_unit } = req.query;
    if (!phone) {
      return res.status(400).json(createResponse(false, null, 'Phone number is required for matching', 400));
    }

    const result = await patientService.findMatchingPatients(clinicId, phone, {
      name,
      date_of_birth,
      age,
      age_mode,
      age_unit
    });

    return res.status(200).json(createResponse(true, result, 'Matching patients fetched', 200));
  } catch (error) {
    console.error('Error matching patients:', error);
    return res.status(500).json(createResponse(false, null, error.message || 'Failed to match patients', 500));
  }
};

// POST /patient/:patientId/assign-doctor
const assignPatientToDoctor = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));

    const { patientId } = req.params;
    const { to_doctor_id, reason, notes, priority } = req.body;

    if (!to_doctor_id) {
      return res.status(400).json(createResponse(false, null, 'Target doctor (to_doctor_id) is required', 400));
    }

    const result = await patientService.assignPatientToDoctor({
      patientId,
      clinicId,
      fromDoctorId: req.user?.id,
      toDoctorId: to_doctor_id,
      reason,
      notes,
      priority
    });

    res.status(200).json(createResponse(true, result, 'Patient assigned to doctor successfully'));
  } catch (error) {
    console.error('Error in assignPatientToDoctor controller:', error);
    const code = error.message.includes('not found') ? 404 : 400;
    res.status(code).json(createResponse(false, null, error.message, code));
  }
};

// GET /patient/:patientId/transfers
const getPatientTransferHistory = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));

    const { patientId } = req.params;
    const history = await patientService.getPatientTransferHistory(patientId, clinicId);
    res.status(200).json(createResponse(true, history, 'Patient transfer history retrieved'));
  } catch (error) {
    res.status(500).json(createResponse(false, null, error.message, 500));
  }
};

// Get patient's portal credentials status (Receptionist / Doctor / Admin)
const getPortalCredentials = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const creds = await patientPortalService.getStaffPortalCredentials(patientId, clinicId);
    if (!creds) {
      return res.status(404).json(createResponse(false, null, 'Patient not found', 404));
    }

    res.status(200).json(createResponse(true, creds, 'Portal credentials fetched'));
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json(createResponse(false, null, error.message, error.statusCode));
    }
    throw error;
  }
};

// Update patient's email and/or portal password (Receptionist / Doctor / Admin)
const updatePortalCredentials = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const { email, password } = req.body;
    const updated = await patientPortalService.updateStaffPortalCredentials(patientId, clinicId, req.user.id, {
      email,
      password
    });

    if (!updated) {
      return res.status(404).json(createResponse(false, null, 'Patient not found', 404));
    }

    auditService.logPatientAction(
      patientId,
      req.user.id,
      'UPDATED',
      `portal_credentials(email=${Boolean(updated.emailUpdated)},password=${Boolean(updated.passwordUpdated)})`
    );

    res.status(200).json(createResponse(true, updated, 'Patient portal credentials updated successfully'));
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json(createResponse(false, null, error.message, error.statusCode));
    }
    throw error;
  }
};

// Issue short-lived portal preview token so Receptionist / Doctor / Admin can open Patient History Portal directly
const getPortalPreviewToken = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const preview = await patientPortalService.createStaffPortalPreviewToken(patientId, clinicId);
    if (!preview) {
      return res.status(404).json(createResponse(false, null, 'Patient not found', 404));
    }

    res.status(200).json(createResponse(true, preview, 'Patient portal preview session created'));
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json(createResponse(false, null, error.message, error.statusCode));
    }
    throw error;
  }
};

// Get clinical critical-vitals thresholds defined on backend
const getVitalsThresholds = async (req, res) => {
  res.status(200).json(
    createResponse(true, CRITICAL_VITAL_THRESHOLDS, 'Critical vitals thresholds retrieved')
  );
};

// Get critical-vitals patients for the authenticated user's clinic/scope
const getCriticalPatients = async (req, res) => {
  const clinicId = req.user?.clinic_id;
  if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

  const { page = 1, limit = 50, todayOnly, deduplicate = 'true', from, to, search } = req.query;
  const doctorFilter = req.user?.role === 'doctor' ? req.user.id : null;

  const result = await patientService.getCriticalPatients({
    page: parseInt(page, 10) || 1,
    limit: parseInt(limit, 10) || 50,
    clinic_id: clinicId,
    doctor_id: doctorFilter,
    todayOnly,
    deduplicate,
    from,
    to,
    search,
  });

  res.status(200).json(
    createResponse(true, result, 'Critical vitals patients retrieved successfully')
  );
};

// Get backend-evaluated vitals status for a single patient
const getPatientVitalsStatus = async (req, res) => {
  const clinicId = req.user?.clinic_id;
  if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

  const { patientId } = req.params;
  const result = await patientService.getPatientVitalsStatus(patientId, clinicId);
  if (!result) {
    return res.status(404).json(createResponse(false, null, 'Patient not found', 404));
  }

  res.status(200).json(
    createResponse(true, result, 'Patient vitals status evaluated successfully')
  );
};

// Update patient triage / queue priority status ('normal', 'urgent', 'critical')
const updateVitalStatus = async (req, res) => {
  const clinicId = req.user?.clinic_id;
  if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));

  const { patientId } = req.params;
  const { vital_status: vitalStatus } = req.body;
  const updated = await patientService.updatePatientVitalStatus(patientId, clinicId, vitalStatus);
  if (!updated) {
    return res.status(404).json(createResponse(false, null, 'Patient not found', 404));
  }

  auditService.logPatientAction(patientId, req.user.id, 'UPDATED', `vital_status=${updated.vital_status}`);
  res.status(200).json(
    createResponse(true, { patient: updated }, 'Patient queue priority updated successfully')
  );
};

module.exports = {
  createPatient,
  getAllPatients,
  getPatientById,
  getPatientVisits,
  updatePatient,
  deletePatient,
  restorePatient,
  updateVitals,
  updateVitalStatus,
  getVitalsThresholds,
  getCriticalPatients,
  getPatientVitalsStatus,
  updatePatientStatus,
  migrateStalePatientsToHold,
  getDummyPatients,
  createPublicPatient,
  getAllPatientsAdmin,
  uploadReports,
  getReportPage,
  deleteReport,
  matchPatients,
  assignPatientToDoctor,
  getPatientTransferHistory,
  getPortalCredentials,
  updatePortalCredentials,
  getPortalPreviewToken
};

const consultationService = require('../services/consultation.service');
const patientService = require('../services/patient.service');
const { createResponse } = require('../utils/response.util');
const { signFileToken } = require('../utils/fileAccess.util');

/**
 * Save / upsert consultation
 */
const saveConsultation = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const consultationData = req.body;
    const role = String(req.user?.role || '').toLowerCase();
    if (role === 'doctor' && consultationData.doctorId !== undefined && consultationData.doctorId !== null && Number(consultationData.doctorId) !== Number(req.user.id)) {
      return res.status(403).json(
        createResponse(false, null, 'Doctors cannot save consultations on behalf of another doctor', 403)
      );
    }

    const doctorId = role === 'doctor'
      ? req.user.id
      : (consultationData.doctorId || req.user.id);

    const consultation = await consultationService.saveConsultation(consultationData, doctorId, clinicId);
    const { _action, ...data } = consultation;

    // Editing an existing visit must not change its queue or lifecycle status.
    if (!consultationData.consultationId) {
      try {
        await patientService.updatePatientStatus(consultationData.patientId, clinicId, 'completed');
      } catch (statusErr) {
        console.warn('Could not update patient status to completed:', statusErr.message);
      }
    }

    if (_action === 'no_changes') {
      return res.status(200).json(
        createResponse(true, { ...data, no_changes: true }, 'No changes detected — already up to date', 200)
      );
    }

    if (_action === 'updated') {
      return res.status(200).json(
        createResponse(true, { ...data, updated: true }, 'Consultation updated successfully', 200)
      );
    }

    // inserted
    return res.status(201).json(
      createResponse(true, data, 'Consultation saved successfully', 201)
    );
  } catch (error) {
    throw error;
  }
};

/**
 * Get consultations by patient ID
 */
const getConsultationsByPatientId = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    const { page = 1, limit = 10, startDate, endDate } = req.query;
    
    const result = await consultationService.getConsultationsByPatientId(
      patientId,
      clinicId,
      { page: parseInt(page), limit: parseInt(limit), startDate, endDate }
    );
    
    res.status(200).json(
      createResponse(true, result, 'Consultations retrieved successfully')
    );
  } catch (error) {
    throw error;
  }
};

/**
 * Get latest consultation for patient
 */
const getLatestConsultation = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { patientId } = req.params;
    
    const consultation = await consultationService.getLatestConsultation(patientId, clinicId);
    
    if (!consultation) {
      return res.status(404).json(
        createResponse(false, null, 'No consultations found for this patient', 404)
      );
    }
    
    res.status(200).json(
      createResponse(true, consultation, 'Latest consultation retrieved successfully')
    );
  } catch (error) {
    throw error;
  }
};

/**
 * Get specific consultation by ID
 */
const getConsultationById = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    const { consultationId } = req.params;
    
    const consultation = await consultationService.getConsultationById(consultationId, clinicId);
    
    if (!consultation) {
      return res.status(404).json(
        createResponse(false, null, 'Consultation not found or unauthorized', 404)
      );
    }
    
    res.status(200).json(
      createResponse(true, consultation, 'Consultation retrieved successfully')
    );
  } catch (error) {
    throw error;
  }
};

/**
 * Handle Prescription PDF upload and trigger delivery via WhatsApp/Email
 */
const uploadPrescription = async (req, res) => {
  try {
    const clinicId = req.user?.clinic_id;
    if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned to your account'));

    if (!req.file) {
      return res.status(400).json(createResponse(false, null, 'Prescription PDF file is required'));
    }

    const { patientId } = req.body;
    if (!patientId) {
      return res.status(400).json(createResponse(false, null, 'patientId is required in request body'));
    }

    // Try WhatsApp & Email delivery — failure should NOT fail the upload
    let delivery = { whatsappSent: false, emailSent: false };
    try {
      delivery = await consultationService.deliverPrescription(
        patientId, 
        clinicId, 
        req.file, 
        req.user?.name
      );
    } catch (deliveryErr) {
      console.error('Prescription background delivery fail:', deliveryErr.message);
      delivery = {
        whatsappSent: false,
        whatsappError: deliveryErr.message,
        emailSent: false,
        emailError: deliveryErr.message,
      };
    }

    const baseUrl = process.env.BASE_URL || (req.get('host').includes('localhost') ? `http://${req.get('host')}` : `https://${req.get('host')}`);
    const rxRelative = `/uploads/prescriptions/${req.file.filename}`;
    const ft = signFileToken(rxRelative, clinicId);
    const rxUrl = `${baseUrl}/api/files/prescriptions/${req.file.filename}${ft ? `?ft=${encodeURIComponent(ft)}` : ''}`;

    let deliveryMsg = 'Prescription uploaded successfully';
    if (delivery.whatsappSent && delivery.emailSent) {
      deliveryMsg = 'Prescription uploaded and sent to patient via WhatsApp and Email';
    } else if (delivery.whatsappSent && delivery.emailError) {
      deliveryMsg = `Prescription sent via WhatsApp, but Email delivery failed: ${delivery.emailError}`;
    } else if (delivery.whatsappSent) {
      deliveryMsg = 'Prescription uploaded and sent to patient via WhatsApp';
    } else if (delivery.emailSent && delivery.whatsappError) {
      deliveryMsg = `Prescription sent via Email, but WhatsApp delivery failed: ${delivery.whatsappError}`;
    } else if (delivery.emailSent) {
      deliveryMsg = 'Prescription uploaded and sent to patient via Email';
    } else if (delivery.whatsappError) {
      deliveryMsg = `Prescription saved, but WhatsApp delivery failed: ${delivery.whatsappError}`;
    } else if (delivery.emailError) {
      deliveryMsg = `Prescription saved, but Email delivery failed: ${delivery.emailError}`;
    } else if (delivery.whatsappDisabled && delivery.emailDisabled) {
      deliveryMsg = 'Prescription saved successfully';
    }

    return res.status(200).json(
      createResponse(true, { 
        filename: req.file.filename,
        url: rxUrl,
        delivery
      }, deliveryMsg, 200)
    );
  } catch (error) {
    console.error('Error in uploadPrescription:', error);
    return res.status(500).json(createResponse(false, null, error.message || 'Internal server error during upload'));
  }
};

module.exports = {
  saveConsultation,
  getConsultationsByPatientId,
  getLatestConsultation,
  getConsultationById,
  uploadPrescription
};

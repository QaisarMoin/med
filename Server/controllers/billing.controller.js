const billingService = require('../services/billing.service');
const { createResponse, createPaginatedResponse } = require('../utils/response.util');

/**
 * Ensures authenticated user is linked to a clinic.
 */
const getAuthorizedClinicId = (req, res) => {
  const clinicId = req.user?.clinic_id;
  if (!clinicId) {
    res.status(403).json(createResponse(false, null, 'No clinic assigned to your account', 403));
    return null;
  }
  return clinicId;
};

// ─── Services Catalog ─────────────────────────────────────────────────────────

const getServices = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const services = await billingService.listServices(clinicId, req.query);
  return res.status(200).json(createResponse(true, services, 'Services retrieved successfully'));
};

const getOpdFee = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const opdFee = await billingService.getOpdFee(clinicId, req.query.doctor_id || null);
  return res.status(200).json(createResponse(true, opdFee, 'OPD fee resolved successfully'));
};

const createService = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const service = await billingService.createService(clinicId, req.user.id, req.body);
  return res.status(201).json(createResponse(true, service, 'Service created successfully', 201));
};

const updateService = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const service = await billingService.updateService(req.params.id, clinicId, req.user.id, req.body);
  if (!service) {
    return res.status(404).json(createResponse(false, null, 'Service not found in your clinic', 404));
  }
  return res.status(200).json(createResponse(true, service, 'Service updated successfully'));
};

const deleteService = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const deleted = await billingService.softDeleteService(req.params.id, clinicId, req.user.id);
  if (!deleted) {
    return res.status(404).json(createResponse(false, null, 'Service not found in your clinic', 404));
  }
  return res.status(200).json(createResponse(true, null, 'Service deactivated successfully'));
};

// ─── Patient Bills & Receipts ─────────────────────────────────────────────────

const createBill = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const bill = await billingService.createBill(clinicId, req.user.id, req.body);
  return res.status(201).json(createResponse(true, bill, 'Bill created successfully', 201));
};

const listBills = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const result = await billingService.listBills(clinicId, req.query);
  return res.status(200).json(
    createPaginatedResponse(
      result.bills,
      result.page,
      result.limit,
      result.total,
      'Bills retrieved successfully'
    )
  );
};

const getBillById = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const bill = await billingService.getBillById(req.params.id, clinicId);
  if (!bill) {
    return res.status(404).json(createResponse(false, null, 'Bill not found in your clinic', 404));
  }
  return res.status(200).json(createResponse(true, bill, 'Bill retrieved successfully'));
};

const addPayment = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const bill = await billingService.addPayment(req.params.id, clinicId, req.user.id, req.body);
  return res.status(200).json(createResponse(true, bill, 'Payment added successfully'));
};

const cancelBill = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const bill = await billingService.cancelBill(req.params.id, clinicId, req.user.id, req.body.reason);
  return res.status(200).json(createResponse(true, bill, 'Bill cancelled successfully'));
};

const addItemsToBill = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const bill = await billingService.addItemsToBill(req.params.id, clinicId, req.user.id, req.body);
  return res.status(200).json(createResponse(true, bill, 'Items added to bill successfully'));
};

const updateBillItem = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const bill = await billingService.updateBillItem(
    req.params.id,
    req.params.itemId,
    clinicId,
    req.user.id,
    req.body
  );
  return res.status(200).json(createResponse(true, bill, 'Bill item updated successfully'));
};

const removeBillItem = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const bill = await billingService.removeBillItem(
    req.params.id,
    req.params.itemId,
    clinicId,
    req.user.id,
    req.body.reason
  );
  return res.status(200).json(createResponse(true, bill, 'Bill item removed successfully'));
};

// ─── Reports ──────────────────────────────────────────────────────────────────

const getDailyCollectionReport = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const report = await billingService.getDailyCollectionReport(clinicId, req.query.date);
  return res.status(200).json(createResponse(true, report, 'Daily collection report retrieved successfully'));
};

const getPatientBillingSummary = async (req, res) => {
  const clinicId = getAuthorizedClinicId(req, res);
  if (!clinicId) return;

  const summary = await billingService.getPatientBillingSummary(
    clinicId,
    req.params.patientCode,
    req.query.patient_id
  );
  return res.status(200).json(createResponse(true, summary, 'Patient billing summary retrieved successfully'));
};

module.exports = {
  getServices,
  getOpdFee,
  createService,
  updateService,
  deleteService,
  createBill,
  listBills,
  getBillById,
  addPayment,
  cancelBill,
  addItemsToBill,
  updateBillItem,
  removeBillItem,
  getDailyCollectionReport,
  getPatientBillingSummary,
};


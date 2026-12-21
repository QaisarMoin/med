const express = require('express');
const router = express.Router();
const billingController = require('../controllers/billing.controller');
const { authenticateUser, requireRole } = require('../middlewares/auth.middleware');
const { validate, schemas } = require('../middlewares/validate.middleware');
const { asyncHandler } = require('../middlewares/error.middleware');

const allStaffRoles = [authenticateUser, requireRole(['admin', 'doctor', 'receptionist'])];
const billingStaffRoles = [authenticateUser, requireRole(['admin', 'receptionist'])];
const adminOnly = [authenticateUser, requireRole(['admin'])];

// ─── Clinic Services Catalog ──────────────────────────────────────────────────

router.get(
  '/services',
  ...allStaffRoles,
  validate(schemas.billingServiceQuery, 'query'),
  asyncHandler(billingController.getServices)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'List clinic billing services'
    #swagger.parameters['active'] = { in: 'query', type: 'string', description: 'Filter by active status (1 or 0)' }
    #swagger.parameters['doctor_id'] = { in: 'query', type: 'integer', description: 'Filter by doctor ID (also includes common clinic services)' }
  */
);

router.get(
  '/opd-fee',
  ...allStaffRoles,
  validate(schemas.billingOpdFeeQuery, 'query'),
  asyncHandler(billingController.getOpdFee)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Resolve OPD consultation fee & GST (doctor service > common consultation service > clinic default)'
    #swagger.parameters['doctor_id'] = { in: 'query', type: 'integer', description: 'Selected doctor ID' }
  */
);

router.post(
  '/services',
  ...allStaffRoles,
  validate(schemas.billingServiceCreate),
  asyncHandler(billingController.createService)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Create a clinic billing service (All clinic staff)'
    #swagger.parameters['body'] = {
      in: 'body',
      required: true,
      schema: { name: 'OPD Consultation', category: 'consultation', doctor_id: 5, priority: '1-High', default_price: 500, gst_percent: 0 }
    }
  */
);

router.put(
  '/services/:id',
  ...allStaffRoles,
  validate(schemas.billingServiceUpdate),
  asyncHandler(billingController.updateService)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Update a clinic billing service (All clinic staff)'
  */
);

router.delete(
  '/services/:id',
  ...allStaffRoles,
  asyncHandler(billingController.deleteService)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Soft-delete (deactivate) a clinic billing service (All clinic staff)'
  */
);

// ─── Patient Consultation Bills & Receipts ────────────────────────────────────

router.post(
  '/bills',
  ...billingStaffRoles,
  validate(schemas.billingBillCreate),
  asyncHandler(billingController.createBill)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Create patient consultation bill cum receipt (Admin / Receptionist)'
    #swagger.parameters['body'] = {
      in: 'body',
      required: true,
      schema: {
        patient_id: 1,
        consultation_id: 10,
        doctor_id: 5,
        referred_by: 'Dr. Verma',
        items: [{ service_id: 1, doctor_id: 5, service_name: 'OPD Consultation', qty: 1, price: 500, discount: 0 }],
        payments: [{ mode: 'UPI', amount: 500, reference_no: 'TXN123' }]
      }
    }
  */
);

router.get(
  '/bills',
  ...allStaffRoles,
  validate(schemas.billingBillQuery, 'query'),
  asyncHandler(billingController.listBills)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'List clinic bills with date, status, doctor, and patient_code filters'
    #swagger.parameters['from'] = { in: 'query', type: 'string', description: 'YYYY-MM-DD (defaults to today IST when no date params sent)' }
    #swagger.parameters['to'] = { in: 'query', type: 'string', description: 'YYYY-MM-DD (defaults to today IST when no date params sent)' }
    #swagger.parameters['all_dates'] = { in: 'query', type: 'string', description: 'Set to 1/true to return bills across all dates (paginated)' }
    #swagger.parameters['status'] = { in: 'query', type: 'string', enum: ['PAID', 'PARTIAL', 'PENDING', 'CANCELLED'] }
    #swagger.parameters['doctor_id'] = { in: 'query', type: 'integer' }
    #swagger.parameters['patient_code'] = { in: 'query', type: 'string' }
    #swagger.parameters['page'] = { in: 'query', type: 'integer', default: 1 }
    #swagger.parameters['limit'] = { in: 'query', type: 'integer', default: 20 }
  */
);

router.get(
  '/bills/:id',
  ...allStaffRoles,
  asyncHandler(billingController.getBillById)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Get full bill cum receipt detail including patient, clinic, items, payments, and amount in words'
  */
);

router.post(
  '/bills/:id/payments',
  ...billingStaffRoles,
  validate(schemas.billingPaymentAdd),
  asyncHandler(billingController.addPayment)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Add payment toward pending bill balance (Admin / Receptionist)'
    #swagger.parameters['body'] = {
      in: 'body',
      required: true,
      schema: { mode: 'CASH', amount: 200, reference_no: '' }
    }
  */
);

router.patch(
  '/bills/:id/cancel',
  ...adminOnly,
  validate(schemas.billingCancel),
  asyncHandler(billingController.cancelBill)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Cancel a bill with mandatory reason (Admin only)'
    #swagger.parameters['body'] = {
      in: 'body',
      required: true,
      schema: { reason: 'Duplicate entry' }
    }
  */
);

router.post(
  '/bills/:id/items',
  ...billingStaffRoles,
  validate(schemas.billingItemsAdd),
  asyncHandler(billingController.addItemsToBill)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Add line items to an existing non-cancelled bill (Admin / Receptionist)'
    #swagger.parameters['body'] = {
      in: 'body',
      required: true,
      schema: {
        items: [{ service_id: 2, doctor_id: 5, service_name: 'Endoscopy', qty: 1, price: 3200, discount: 0 }]
      }
    }
  */
);

router.patch(
  '/bills/:id/items/:itemId',
  ...adminOnly,
  validate(schemas.billingItemUpdate),
  asyncHandler(billingController.updateBillItem)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Edit an existing bill item with mandatory reason (Admin only)'
    #swagger.parameters['body'] = {
      in: 'body',
      required: true,
      schema: { qty: 1, price: 2800, discount: 0, reason: 'Price correction' }
    }
  */
);

router.delete(
  '/bills/:id/items/:itemId',
  ...adminOnly,
  validate(schemas.billingItemDelete),
  asyncHandler(billingController.removeBillItem)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Remove an item from an existing bill with mandatory reason (Admin only)'
    #swagger.parameters['body'] = {
      in: 'body',
      required: true,
      schema: { reason: 'Wrong item added' }
    }
  */
);

// ─── Reports ──────────────────────────────────────────────────────────────────

router.get(
  '/reports/daily-collection',
  ...allStaffRoles,
  validate(schemas.billingDailyReportQuery, 'query'),
  asyncHandler(billingController.getDailyCollectionReport)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Daily collection report with payment-mode totals, pending balance, and doctor-wise breakup'
    #swagger.parameters['date'] = { in: 'query', type: 'string', description: 'YYYY-MM-DD (defaults to today IST)' }
  */
);

// ─── Patient Summary ──────────────────────────────────────────────────────────

router.get(
  '/patients/:patientCode/summary',
  ...allStaffRoles,
  validate(schemas.billingPatientSummaryQuery, 'query'),
  asyncHandler(billingController.getPatientBillingSummary)
  /*
    #swagger.tags = ['Billing']
    #swagger.summary = 'Patient-wise billing summary across all visits (excludes cancelled bills)'
    #swagger.parameters['patientCode'] = { in: 'path', type: 'string', required: true, description: 'Patient code or unassigned' }
    #swagger.parameters['patient_id'] = { in: 'query', type: 'integer', description: 'Optional patient visit ID fallback when patient_code is missing' }
  */
);

module.exports = router;


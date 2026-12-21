const { pool, executeQuery } = require('../config/db');
const { decrypt } = require('../utils/encryption.util');
const { numberToWords } = require('../utils/numberToWords.util');
const {
  round2,
  getClinicTodayDate,
  getClinicNowDateTime,
  toClinicIsoString,
} = require('../utils/clinicDate.util');
const auditService = require('./audit.service');

/**
 * Creates an Error with an HTTP statusCode understood by error.middleware.js.
 * @param {string} message
 * @param {number} statusCode
 * @returns {Error}
 */
const createHttpError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Masks a phone number for list views (e.g. 9876543210 -> 98XXXXXX10).
 * @param {string|null} phone
 * @returns {string|null}
 */
const maskPhone = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length >= 6) {
    return `${digits.slice(0, 2)}${'X'.repeat(digits.length - 4)}${digits.slice(-2)}`;
  }
  if (digits.length >= 4) {
    return `${digits.slice(0, 1)}XXX${digits.slice(-1)}`;
  }
  return 'XXXX';
};

/**
 * Verifies that a user/doctor ID belongs to the given clinic.
 * @param {object} runner - mysql2 connection or pool wrapper
 * @param {number} userId
 * @param {number} clinicId
 * @param {string} label
 */
const assertUserInClinic = async (runner, userId, clinicId, label = 'Doctor') => {
  const sql = 'SELECT id, name, role FROM users WHERE id = ? AND clinic_id = ?';
  const rows = typeof runner.execute === 'function'
    ? (await runner.execute(sql, [userId, clinicId]))[0]
    : await executeQuery(sql, [userId, clinicId]);

  if (!rows || rows.length === 0) {
    throw createHttpError(`${label} does not belong to your clinic`, 400);
  }
  return rows[0];
};

// ─────────────────────────────────────────────────────────────────────────────
// CLINIC SERVICES CATALOG (clinic_services)
// ─────────────────────────────────────────────────────────────────────────────

const SERVICE_PRIORITIES = ['none', '1-High', '2-Medium', '3-Low'];

const normalizeServicePriority = (priority) => {
  const value = priority === undefined ? 'none' : priority;
  if (!SERVICE_PRIORITIES.includes(value)) {
    throw createHttpError('Invalid service priority', 400);
  }
  return value;
};

const listServices = async (clinicId, { active, doctor_id } = {}) => {
  const conditions = ['cs.clinic_id = ?'];
  const params = [clinicId];

  if (active === '1' || active === 1 || active === 'true' || active === true) {
    conditions.push('cs.is_active = 1');
  } else if (active === '0' || active === 0 || active === 'false' || active === false) {
    conditions.push('cs.is_active = 0');
  }

  if (doctor_id !== undefined && doctor_id !== null && doctor_id !== '') {
    const docId = Number(doctor_id);
    if (!Number.isInteger(docId) || docId <= 0) {
      throw createHttpError('Invalid doctor_id filter', 400);
    }
    // Include doctor-specific services and clinic-wide common services (doctor_id IS NULL)
    conditions.push('(cs.doctor_id = ? OR cs.doctor_id IS NULL)');
    params.push(docId);
  }

  const sql = `
    SELECT
      cs.id,
      cs.clinic_id,
      cs.doctor_id,
      u.name AS doctor_name,
      cs.name,
      cs.category,
      COALESCE(cs.priority, 'none') AS priority,
      cs.default_price,
      cs.gst_percent,
      cs.is_active
    FROM clinic_services cs
    LEFT JOIN users u ON cs.doctor_id = u.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY FIELD(COALESCE(cs.priority, 'none'), '1-High', '2-Medium', '3-Low', 'none') ASC,
      (cs.doctor_id IS NULL) ASC, cs.name ASC, cs.id ASC
  `;

  return executeQuery(sql, params);
};

/**
 * Resolves the authoritative OPD consultation fee for a clinic (and optional doctor).
 * Priority: clinic_services (category='consultation', is_active=1) -> selected doctor > common (doctor_id IS NULL),
 * lowest id first when multiple exist; falls back to clinics.consultation_fees (GST 0).
 */
const getOpdFee = async (clinicId, doctorId = null, runner = null) => {
  const numericDoctorId = doctorId ? Number(doctorId) : null;
  const runQuery = async (sql, params) => {
    if (runner && typeof runner.execute === 'function') {
      const [rows] = await runner.execute(sql, params);
      return rows;
    }
    return executeQuery(sql, params);
  };

  let serviceRows;
  if (numericDoctorId) {
    serviceRows = await runQuery(
      `SELECT id, name, default_price, gst_percent, doctor_id
       FROM clinic_services
       WHERE clinic_id = ?
         AND LOWER(COALESCE(category, '')) = 'consultation'
         AND is_active = 1
         AND (doctor_id = ? OR doctor_id IS NULL)
       ORDER BY (doctor_id IS NULL) ASC, id ASC
       LIMIT 1`,
      [clinicId, numericDoctorId]
    );
  } else {
    serviceRows = await runQuery(
      `SELECT id, name, default_price, gst_percent, doctor_id
       FROM clinic_services
       WHERE clinic_id = ?
         AND LOWER(COALESCE(category, '')) = 'consultation'
         AND is_active = 1
         AND doctor_id IS NULL
       ORDER BY id ASC
       LIMIT 1`,
      [clinicId]
    );
  }

  if (serviceRows && serviceRows.length > 0) {
    const svc = serviceRows[0];
    return {
      service_id: svc.id,
      name: svc.name || 'OPD Consultation',
      price: round2(svc.default_price || 0),
      gst_percent: round2(svc.gst_percent || 0),
      source: svc.doctor_id ? 'doctor_service' : 'common_service',
    };
  }

  const clinicRows = await runQuery(
    'SELECT consultation_fees FROM clinics WHERE id = ? LIMIT 1',
    [clinicId]
  );
  const clinicFee =
    clinicRows && clinicRows.length > 0 ? round2(clinicRows[0].consultation_fees || 0) : 0;

  return {
    service_id: null,
    name: 'OPD Consultation',
    price: clinicFee,
    gst_percent: 0,
    source: 'clinic_default',
  };
};

const createService = async (clinicId, userId, payload) => {
  const doctorId = payload.doctor_id || null;
  const priority = normalizeServicePriority(payload.priority);
  if (doctorId) {
    await assertUserInClinic({ executeQuery }, doctorId, clinicId, 'Doctor');
  }

  const defaultPrice = round2(payload.default_price);
  const gstPercent = round2(payload.gst_percent ?? 0);

  const result = await executeQuery(
    `INSERT INTO clinic_services (clinic_id, doctor_id, name, category, priority, default_price, gst_percent, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      clinicId,
      doctorId,
      payload.name.trim(),
      payload.category ? payload.category.trim() : null,
      priority,
      defaultPrice,
      gstPercent,
    ]
  );

  const [created] = await executeQuery(
    `SELECT cs.*, u.name AS doctor_name
     FROM clinic_services cs
     LEFT JOIN users u ON cs.doctor_id = u.id
     WHERE cs.id = ? AND cs.clinic_id = ?`,
    [result.insertId, clinicId]
  );

  await auditService.logBillingAction({
    clinicId,
    entityType: 'SERVICE',
    entityId: result.insertId,
    actionType: 'SERVICE_CREATED',
    userId,
    details: { name: created.name, default_price: created.default_price, gst_percent: created.gst_percent, priority, doctor_id: created.doctor_id },
  });

  return { ...created, priority: normalizeServicePriority(created.priority) };
};

const updateService = async (serviceId, clinicId, userId, payload) => {
  const existingRows = await executeQuery(
    'SELECT * FROM clinic_services WHERE id = ? AND clinic_id = ?',
    [serviceId, clinicId]
  );
  if (!existingRows || existingRows.length === 0) {
    return null;
  }
  const existing = existingRows[0];
  const priority = normalizeServicePriority(
    payload.priority !== undefined ? payload.priority : (existing.priority ?? 'none')
  );

  if (payload.doctor_id !== undefined && payload.doctor_id !== null) {
    await assertUserInClinic({ executeQuery }, payload.doctor_id, clinicId, 'Doctor');
  }

  const updates = [];
  const params = [];

  if (payload.name !== undefined) {
    updates.push('name = ?');
    params.push(payload.name.trim());
  }
  if (payload.category !== undefined) {
    updates.push('category = ?');
    params.push(payload.category ? payload.category.trim() : null);
  }
  if (payload.doctor_id !== undefined) {
    updates.push('doctor_id = ?');
    params.push(payload.doctor_id || null);
  }
  if (payload.default_price !== undefined) {
    updates.push('default_price = ?');
    params.push(round2(payload.default_price));
  }
  if (payload.gst_percent !== undefined) {
    updates.push('gst_percent = ?');
    params.push(round2(payload.gst_percent));
  }
  if (payload.priority !== undefined) {
    updates.push('priority = ?');
    params.push(priority);
  }
  if (payload.is_active !== undefined) {
    updates.push('is_active = ?');
    params.push(Number(payload.is_active) ? 1 : 0);
  }

  if (updates.length === 0) {
    return { ...existing, priority };
  }

  params.push(serviceId, clinicId);
  await executeQuery(
    `UPDATE clinic_services SET ${updates.join(', ')} WHERE id = ? AND clinic_id = ?`,
    params
  );

  const [updated] = await executeQuery(
    `SELECT cs.*, u.name AS doctor_name
     FROM clinic_services cs
     LEFT JOIN users u ON cs.doctor_id = u.id
     WHERE cs.id = ? AND cs.clinic_id = ?`,
    [serviceId, clinicId]
  );

  await auditService.logBillingAction({
    clinicId,
    entityType: 'SERVICE',
    entityId: Number(serviceId),
    actionType: 'SERVICE_UPDATED',
    userId,
    details: payload,
  });

  return { ...updated, priority: normalizeServicePriority(updated.priority) };
};

const softDeleteService = async (serviceId, clinicId, userId) => {
  const result = await executeQuery(
    'UPDATE clinic_services SET is_active = 0 WHERE id = ? AND clinic_id = ?',
    [serviceId, clinicId]
  );

  if (!result || result.affectedRows === 0) {
    return false;
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'SERVICE',
    entityId: Number(serviceId),
    actionType: 'SERVICE_DELETED',
    userId,
    details: { is_active: 0 },
  });

  return true;
};

// ─────────────────────────────────────────────────────────────────────────────
// BILLS & RECEIPTS (bills, bill_items, bill_payments, bill_sequences)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Computes normalized line amounts (gross, discount, net, gst_amount) from qty, price, discount, gstPercent.
 * Throws 400 if discount exceeds gross amount.
 */
const computeItemLineAmounts = ({ qty, price, discount = 0, gstPercent = 0, serviceName = 'Item' }) => {
  const cleanQty = Number(qty);
  const cleanPrice = round2(price);
  const cleanDiscount = round2(discount || 0);
  const gross = round2(cleanQty * cleanPrice);

  if (cleanDiscount > gross) {
    throw createHttpError(
      `Discount (${cleanDiscount}) cannot exceed gross amount (${gross}) for "${serviceName}"`,
      400
    );
  }

  const net = round2(gross - cleanDiscount);
  const cleanGstPercent = Number(gstPercent || 0);
  const itemGst = round2((net * cleanGstPercent) / 100);

  return {
    qty: cleanQty,
    price: cleanPrice,
    discount: cleanDiscount,
    gross,
    net_price: net,
    gst_percent: cleanGstPercent,
    gst_amount: itemGst,
  };
};

/**
 * Validates incoming line items against clinic_services & clinic doctors inside a transaction,
 * returning normalized snapshot items (including immutable gst_percent and gst_amount).
 */
const computeLineItems = async (connection, clinicId, rawItems = [], defaultDoctorId = null) => {
  const verifiedDoctors = new Set();
  if (defaultDoctorId) {
    verifiedDoctors.add(Number(defaultDoctorId));
  }

  const computedItems = [];
  for (const rawItem of rawItems) {
    let serviceRecord = null;
    let gstPercent = 0;

    if (rawItem.service_id) {
      const [svcRows] = await connection.execute(
        'SELECT id, name, doctor_id, default_price, gst_percent, is_active FROM clinic_services WHERE id = ? AND clinic_id = ?',
        [rawItem.service_id, clinicId]
      );
      if (!svcRows || svcRows.length === 0) {
        throw createHttpError(`Service ID ${rawItem.service_id} not found in your clinic`, 400);
      }
      serviceRecord = svcRows[0];
      if (!serviceRecord.is_active) {
        throw createHttpError(`Service "${serviceRecord.name}" is inactive`, 400);
      }
      gstPercent = Number(serviceRecord.gst_percent || 0);
    }

    const itemDoctorId = rawItem.doctor_id !== undefined && rawItem.doctor_id !== null
      ? Number(rawItem.doctor_id)
      : (serviceRecord?.doctor_id ? Number(serviceRecord.doctor_id) : (defaultDoctorId ? Number(defaultDoctorId) : null));

    if (itemDoctorId && !verifiedDoctors.has(itemDoctorId)) {
      await assertUserInClinic(connection, itemDoctorId, clinicId, 'Item doctor');
      verifiedDoctors.add(itemDoctorId);
    }

    const serviceName = String(rawItem.service_name || serviceRecord?.name || '').trim();
    const amounts = computeItemLineAmounts({
      qty: rawItem.qty,
      price: rawItem.price,
      discount: rawItem.discount,
      gstPercent,
      serviceName,
    });

    computedItems.push({
      service_id: rawItem.service_id || null,
      doctor_id: itemDoctorId,
      service_name: serviceName,
      qty: amounts.qty,
      price: amounts.price,
      discount: amounts.discount,
      net_price: amounts.net_price,
      gst_percent: amounts.gst_percent,
      gst_amount: amounts.gst_amount,
    });
  }

  return computedItems;
};

/**
 * Computes authoritative bill header totals & status from normalized line items and received amount.
 */
const recalculateBillTotals = (items = [], receivedAmount = 0) => {
  let billedAmount = 0;
  let discountAmount = 0;
  let gstAmount = 0;

  for (const item of items) {
    const qty = Number(item.qty);
    const price = round2(item.price);
    const discount = round2(item.discount || 0);
    const gross = round2(qty * price);
    const net = item.net_price !== undefined && item.net_price !== null
      ? round2(item.net_price)
      : round2(gross - discount);
    const itemGst = item.gst_amount !== undefined && item.gst_amount !== null
      ? round2(item.gst_amount)
      : round2((net * Number(item.gst_percent || 0)) / 100);

    billedAmount = round2(billedAmount + gross);
    discountAmount = round2(discountAmount + discount);
    gstAmount = round2(gstAmount + itemGst);
  }

  const finalAmount = round2(billedAmount - discountAmount + gstAmount);
  const cleanReceived = round2(receivedAmount || 0);
  const balanceAmount = round2(finalAmount - cleanReceived);
  const status = balanceAmount === 0
    ? 'PAID'
    : (cleanReceived > 0 ? 'PARTIAL' : 'PENDING');

  return {
    billed_amount: billedAmount,
    discount_amount: discountAmount,
    gst_amount: gstAmount,
    final_amount: finalAmount,
    received_amount: cleanReceived,
    balance_amount: balanceAmount,
    status,
  };
};

const findTodayActiveBillForPatientOnConnection = async (connection, clinicId, patientCode, patientId) => {
  const todayStr = getClinicTodayDate();
  if (patientCode) {
    const [rows] = await connection.execute(
      `SELECT id, bill_number, bill_type, status
       FROM bills
       WHERE clinic_id = ?
         AND patient_code = ?
         AND status != 'CANCELLED'
         AND DATE(created_at) = ?
       ORDER BY id DESC
       LIMIT 1 FOR UPDATE`,
      [clinicId, patientCode, todayStr]
    );
    if (rows && rows.length > 0) return rows[0];
  }
  const [fallbackRows] = await connection.execute(
    `SELECT id, bill_number, bill_type, status
     FROM bills
     WHERE clinic_id = ?
       AND patient_id = ?
       AND status != 'CANCELLED'
       AND DATE(created_at) = ?
     ORDER BY id DESC
     LIMIT 1 FOR UPDATE`,
    [clinicId, patientId, todayStr]
  );
  return fallbackRows && fallbackRows.length > 0 ? fallbackRows[0] : null;
};

const addItemsOnConnection = async (connection, billId, clinicId, userId, payload) => {
  const numericBillId = Number(billId);

  const [billRows] = await connection.execute(
    'SELECT * FROM bills WHERE id = ? AND clinic_id = ? FOR UPDATE',
    [numericBillId, clinicId]
  );
  if (!billRows || billRows.length === 0) {
    throw createHttpError('Bill not found in your clinic', 404);
  }

  const bill = billRows[0];
  if (bill.status === 'CANCELLED') {
    throw createHttpError('Cannot add items to a cancelled bill', 400);
  }

  // Validate & compute new items (with fresh GST snapshot from clinic_services)
  const computedNewItems = await computeLineItems(
    connection,
    clinicId,
    payload.items,
    bill.doctor_id || null
  );

  const addedItemsSummary = [];
  for (const item of computedNewItems) {
    const [itemInsert] = await connection.execute(
      `INSERT INTO bill_items (bill_id, service_id, doctor_id, service_name, qty, price, discount, net_price, gst_percent, gst_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        numericBillId,
        item.service_id,
        item.doctor_id,
        item.service_name,
        item.qty,
        item.price,
        item.discount,
        item.net_price,
        item.gst_percent,
        item.gst_amount,
      ]
    );
    addedItemsSummary.push({
      id: itemInsert.insertId,
      service_id: item.service_id,
      doctor_id: item.doctor_id,
      service_name: item.service_name,
      qty: item.qty,
      price: item.price,
      discount: item.discount,
      net_price: item.net_price,
      gst_percent: item.gst_percent,
      gst_amount: item.gst_amount,
    });
  }

  // Recalculate totals across all current items while keeping existing items' GST snapshots untouched
  const [allItems] = await connection.execute(
    `SELECT id, service_id, doctor_id, service_name, qty, price, discount, net_price, gst_percent, gst_amount
     FROM bill_items
     WHERE bill_id = ?
     ORDER BY id ASC FOR UPDATE`,
    [numericBillId]
  );

  const baseReceived = round2(bill.received_amount || 0);
  const prePaymentTotals = recalculateBillTotals(allItems, baseReceived);

  // Validate & insert optional new payments (e.g. when merging same-day revisit items with payment)
  const incomingPayments = Array.isArray(payload.payments) ? payload.payments : [];
  let addedReceived = 0;
  const normalizedNewPayments = incomingPayments.map((p) => {
    const amt = round2(p.amount);
    addedReceived = round2(addedReceived + amt);
    return {
      mode: p.mode,
      amount: amt,
      reference_no: p.reference_no ? String(p.reference_no).trim() : null,
    };
  });

  const nextReceived = round2(baseReceived + addedReceived);
  if (nextReceived > prePaymentTotals.final_amount) {
    throw createHttpError(
      `Received amount (${nextReceived}) cannot exceed final amount (${prePaymentTotals.final_amount})`,
      400
    );
  }

  const revisedAt = getClinicNowDateTime();
  for (const p of normalizedNewPayments) {
    await connection.execute(
      `INSERT INTO bill_payments (bill_id, mode, amount, reference_no, received_by, paid_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [numericBillId, p.mode, p.amount, p.reference_no, userId, revisedAt]
    );
  }

  const totals = recalculateBillTotals(allItems, nextReceived);
  const nextRevisionCount = Number(bill.revision_count || 0) + 1;

  await connection.execute(
    `UPDATE bills
     SET billed_amount = ?, gst_amount = ?, discount_amount = ?, final_amount = ?,
         received_amount = ?, balance_amount = ?, status = ?, revision_count = revision_count + 1,
         revised_at = ?, revised_by = ?
     WHERE id = ? AND clinic_id = ?`,
    [
      totals.billed_amount,
      totals.gst_amount,
      totals.discount_amount,
      totals.final_amount,
      totals.received_amount,
      totals.balance_amount,
      totals.status,
      revisedAt,
      userId,
      numericBillId,
      clinicId,
    ]
  );

  const auditDetails = {
    added_items: addedItemsSummary,
    added_payments_count: normalizedNewPayments.length,
    old_final_amount: Number(bill.final_amount),
    new_final_amount: totals.final_amount,
    old_status: bill.status,
    new_status: totals.status,
    revision_count: nextRevisionCount,
  };

  return {
    billId: numericBillId,
    billNumber: bill.bill_number,
    finalAmount: totals.final_amount,
    receivedAmount: totals.received_amount,
    balanceAmount: totals.balance_amount,
    status: totals.status,
    auditDetails,
  };
};

const createBillOnConnection = async (connection, clinicId, userId, payload) => {
  const rawIdempotencyKey = payload.idempotency_key ? String(payload.idempotency_key).trim() : null;
  const idempotencyKey = rawIdempotencyKey || null;
  const billType = payload.bill_type === 'OPD' ? 'OPD' : 'SERVICE';
  const opdPatientId = billType === 'OPD' ? Number(payload.patient_id) : null;

  // 0. Return existing bill if idempotency_key already processed for this clinic
  if (idempotencyKey) {
    const [existingIdemRows] = await connection.execute(
      'SELECT id FROM bills WHERE clinic_id = ? AND idempotency_key = ? LIMIT 1',
      [clinicId, idempotencyKey]
    );
    if (existingIdemRows && existingIdemRows.length > 0) {
      return { existingBillId: existingIdemRows[0].id };
    }
  }

  // 1. Verify patient belongs to this clinic
  const [patientRows] = await connection.execute(
    'SELECT id, clinic_id, patient_code, doctor_id, opd_bill_id FROM patients WHERE id = ? AND clinic_id = ?',
    [payload.patient_id, clinicId]
  );
  if (!patientRows || patientRows.length === 0) {
    throw createHttpError('Patient not found in your clinic', 404);
  }
  const patient = patientRows[0];

  // 1a. If system-triggered merge_today_bill is enabled, append to today's existing non-cancelled bill for this patient
  if (payload.merge_today_bill === true) {
    const existingTodayBill = await findTodayActiveBillForPatientOnConnection(
      connection,
      clinicId,
      patient.patient_code || null,
      patient.id
    );
    if (existingTodayBill) {
      const merged = await addItemsOnConnection(connection, existingTodayBill.id, clinicId, userId, {
        items: payload.items,
        payments: payload.payments || [],
      });
      return {
        existingBillId: null,
        mergedIntoExistingBill: true,
        isMergeAudit: true,
        billId: merged.billId,
        billNumber: merged.billNumber,
        finalAmount: merged.finalAmount,
        receivedAmount: merged.receivedAmount,
        balanceAmount: merged.balanceAmount,
        status: merged.status,
        auditPayload: merged.auditDetails,
      };
    }
  }

  // 1b. Enforce single active OPD bill per patient visit row
  if (billType === 'OPD') {
    const [existingOpdRows] = await connection.execute(
      'SELECT id FROM bills WHERE opd_patient_id = ? LIMIT 1 FOR UPDATE',
      [opdPatientId]
    );
    if (existingOpdRows && existingOpdRows.length > 0) {
      throw createHttpError('OPD bill already exists for this patient visit', 409);
    }
  }

  // 2. Verify optional bill-level doctor_id and consultation_id belong to this clinic
  const billDoctorId = payload.doctor_id || null;
  if (billDoctorId) {
    await assertUserInClinic(connection, billDoctorId, clinicId, 'Doctor');
  }

  if (payload.consultation_id) {
    const [consultRows] = await connection.execute(
      `SELECT c.id
       FROM consultations c
       JOIN patients p ON c.patient_id = p.id
       WHERE c.id = ? AND p.clinic_id = ?`,
      [payload.consultation_id, clinicId]
    );
    if (!consultRows || consultRows.length === 0) {
      throw createHttpError('Consultation not found in your clinic', 400);
    }
  }

  // 3. Validate line items and compute authoritative server-side totals via shared helper
  const computedItems = await computeLineItems(connection, clinicId, payload.items, billDoctorId);
  const initialTotals = recalculateBillTotals(computedItems, 0);
  const billedAmount = initialTotals.billed_amount;
  const discountAmount = initialTotals.discount_amount;
  const gstAmount = initialTotals.gst_amount;
  const finalAmount = initialTotals.final_amount;

  // 4. Validate payments and compute received / balance / status
  const payments = Array.isArray(payload.payments) ? payload.payments : [];
  let receivedAmount = 0;
  const normalizedPayments = payments.map((p) => {
    const amt = round2(p.amount);
    receivedAmount = round2(receivedAmount + amt);
    return {
      mode: p.mode,
      amount: amt,
      reference_no: p.reference_no ? String(p.reference_no).trim() : null,
    };
  });

  if (receivedAmount > finalAmount) {
    throw createHttpError(
      `Received amount (${receivedAmount}) cannot exceed final amount (${finalAmount})`,
      400
    );
  }

  const { balance_amount: balanceAmount, status } = recalculateBillTotals(computedItems, receivedAmount);

  // 5. Generate duplicate-safe clinic-wise sequential bill number inside transaction
  await connection.execute(
    `INSERT INTO bill_sequences (clinic_id, last_number)
     VALUES (?, 1)
     ON DUPLICATE KEY UPDATE last_number = last_number + 1`,
    [clinicId]
  );
  const [seqRows] = await connection.execute(
    'SELECT last_number FROM bill_sequences WHERE clinic_id = ? FOR UPDATE',
    [clinicId]
  );
  let nextBillNumber = Number(seqRows[0]?.last_number || 1);

  // Self-healing guard: if bill_sequences row was deleted/reset or lags behind existing bills,
  // resync with GREATEST(last_number, max_existing + 1) while holding the FOR UPDATE row lock.
  const [maxRows] = await connection.execute(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(bill_number, 2) AS UNSIGNED)), 0) AS max_num
     FROM bills
     WHERE clinic_id = ? AND bill_number REGEXP '^C[0-9]+$'`,
    [clinicId]
  );
  const maxExistingNumber = Number(maxRows?.[0]?.max_num || 0);
  if (maxExistingNumber >= nextBillNumber) {
    nextBillNumber = maxExistingNumber + 1;
    await connection.execute(
      'UPDATE bill_sequences SET last_number = GREATEST(last_number, ?) WHERE clinic_id = ?',
      [nextBillNumber, clinicId]
    );
  }
  const billNumber = `C${nextBillNumber}`;

  // 6. Insert bill header with explicit IST timestamp
  const createdAt = getClinicNowDateTime();
  const [billInsert] = await connection.execute(
    `INSERT INTO bills (
      clinic_id, bill_number, patient_id, patient_code, consultation_id, doctor_id,
      referred_by, billed_amount, gst_amount, discount_amount, final_amount,
      received_amount, balance_amount, status, bill_type, opd_patient_id, idempotency_key,
      created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clinicId,
      billNumber,
      patient.id,
      patient.patient_code || null,
      payload.consultation_id || null,
      billDoctorId,
      payload.referred_by ? payload.referred_by.trim() : null,
      billedAmount,
      gstAmount,
      discountAmount,
      finalAmount,
      receivedAmount,
      balanceAmount,
      status,
      billType,
      opdPatientId,
      idempotencyKey,
      userId,
      createdAt,
    ]
  );
  const createdBillId = billInsert.insertId;

  if (billType === 'OPD') {
    await connection.execute(
      'UPDATE patients SET opd_bill_id = ? WHERE id = ? AND clinic_id = ?',
      [createdBillId, patient.id, clinicId]
    );
  }

  // 7. Insert bill item snapshots (including immutable GST snapshot)
  for (const item of computedItems) {
    await connection.execute(
      `INSERT INTO bill_items (bill_id, service_id, doctor_id, service_name, qty, price, discount, net_price, gst_percent, gst_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        createdBillId,
        item.service_id,
        item.doctor_id,
        item.service_name,
        item.qty,
        item.price,
        item.discount,
        item.net_price,
        item.gst_percent,
        item.gst_amount,
      ]
    );
  }

  // 8. Insert initial payments with explicit IST timestamp
  for (const p of normalizedPayments) {
    await connection.execute(
      `INSERT INTO bill_payments (bill_id, mode, amount, reference_no, received_by, paid_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [createdBillId, p.mode, p.amount, p.reference_no, userId, createdAt]
    );
  }

  const auditPayload = {
    bill_number: billNumber,
    patient_id: patient.id,
    patient_code: patient.patient_code || null,
    bill_type: billType,
    opd_patient_id: opdPatientId,
    final_amount: finalAmount,
    received_amount: receivedAmount,
    balance_amount: balanceAmount,
    status,
    items_count: computedItems.length,
    payments_count: normalizedPayments.length,
  };

  return {
    existingBillId: null,
    billId: createdBillId,
    billNumber,
    finalAmount,
    receivedAmount,
    balanceAmount,
    status,
    computedItems,
    normalizedPayments,
    auditPayload,
  };
};

const createBill = async (clinicId, userId, payload) => {
  const connection = await pool.getConnection();
  let createdBillId = null;
  let existingBillId = null;
  let auditPayload = null;
  let isMergeAudit = false;

  const rawIdempotencyKey = payload.idempotency_key ? String(payload.idempotency_key).trim() : null;
  const idempotencyKey = rawIdempotencyKey || null;
  const billType = payload.bill_type === 'OPD' ? 'OPD' : 'SERVICE';

  try {
    await connection.beginTransaction();
    const res = await createBillOnConnection(connection, clinicId, userId, payload);
    if (res.existingBillId) {
      existingBillId = res.existingBillId;
    } else {
      createdBillId = res.billId;
      auditPayload = res.auditPayload;
      isMergeAudit = Boolean(res.isMergeAudit);
    }
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    let recovered = false;
    if (err && err.code === 'ER_DUP_ENTRY') {
      const msg = String(err.sqlMessage || err.message || '');
      if (idempotencyKey && (msg.includes('uq_clinic_idempotency') || !msg.includes('uq_bills_opd_patient'))) {
        const dupRows = await executeQuery(
          'SELECT id FROM bills WHERE clinic_id = ? AND idempotency_key = ? LIMIT 1',
          [clinicId, idempotencyKey]
        );
        if (dupRows && dupRows.length > 0) {
          existingBillId = dupRows[0].id;
          recovered = true;
        }
      }
      if (!recovered && billType === 'OPD' && (msg.includes('uq_bills_opd_patient') || msg.includes('opd_patient_id'))) {
        throw createHttpError('OPD bill already exists for this patient visit', 409);
      }
    }
    if (!recovered) {
      throw err;
    }
  } finally {
    connection.release();
  }

  if (existingBillId) {
    return getBillById(existingBillId, clinicId);
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'BILL',
    entityId: createdBillId,
    actionType: isMergeAudit ? 'ITEMS_ADDED' : 'BILL_CREATED',
    userId,
    details: auditPayload,
  });

  return getBillById(createdBillId, clinicId);
};

const listBills = async (clinicId, filters = {}) => {
  const {
    from,
    to,
    all_dates,
    status,
    bill_type,
    payment_mode,
    service_id,
    search,
    doctor_id,
    patient_code,
    patient_id,
    page = 1,
    limit = 20,
  } = filters;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (pageNum - 1) * limitNum;

  const trimmedPatientCode = patient_code ? String(patient_code).trim() : '';
  const numericPatientId = patient_id ? Number(patient_id) : null;
  const hasPatientFilter = Boolean(trimmedPatientCode || numericPatientId);

  const hasFromKey = Object.prototype.hasOwnProperty.call(filters, 'from');
  const hasToKey = Object.prototype.hasOwnProperty.call(filters, 'to');
  const cleanFrom = from ? String(from).trim() : '';
  const cleanTo = to ? String(to).trim() : '';
  const isExplicitAllDates =
    all_dates === '1' ||
    all_dates === 1 ||
    all_dates === 'true' ||
    all_dates === true ||
    (hasFromKey && hasToKey && !cleanFrom && !cleanTo);
  const noDateParamsSent = !cleanFrom && !cleanTo && !isExplicitAllDates && !hasPatientFilter;

  const today = getClinicTodayDate();
  const fromDate = cleanFrom || (noDateParamsSent ? today : null);
  const toDate = cleanTo || (noDateParamsSent ? today : null);

  const conditions = ['b.clinic_id = ?'];
  const params = [clinicId];

  if (fromDate) {
    conditions.push('b.created_at >= ?');
    params.push(`${fromDate} 00:00:00`);
  }
  if (toDate) {
    conditions.push('b.created_at < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(toDate);
  }
  if (status) {
    conditions.push('b.status = ?');
    params.push(status);
  }
  if (bill_type) {
    conditions.push('b.bill_type = ?');
    params.push(bill_type);
  }
  if (payment_mode) {
    conditions.push('EXISTS (SELECT 1 FROM bill_payments bp WHERE bp.bill_id = b.id AND bp.mode = ?)');
    params.push(payment_mode);
  }
  if (service_id) {
    conditions.push('EXISTS (SELECT 1 FROM bill_items bi_svc WHERE bi_svc.bill_id = b.id AND bi_svc.service_id = ?)');
    params.push(Number(service_id));
  }
  const trimmedSearch = search ? String(search).trim().toLowerCase() : '';
  if (doctor_id) {
    const docNum = Number(doctor_id);
    conditions.push(
      '(b.doctor_id = ? OR EXISTS (SELECT 1 FROM bill_items bi_doc WHERE bi_doc.bill_id = b.id AND bi_doc.doctor_id = ?))'
    );
    params.push(docNum, docNum);
  }
  if (trimmedPatientCode) {
    conditions.push(
      '(b.patient_code = ? OR b.patient_id IN (SELECT id FROM patients WHERE clinic_id = ? AND patient_code = ?))'
    );
    params.push(trimmedPatientCode, clinicId, trimmedPatientCode);
  }
  if (numericPatientId) {
    conditions.push('b.patient_id = ?');
    params.push(numericPatientId);
  }

  const whereSql = conditions.join(' AND ');

  const rows = await executeQuery(
    `SELECT
       b.*,
       DATE_FORMAT(b.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str,
       DATE_FORMAT(b.revised_at, '%Y-%m-%d %H:%i:%s') AS revised_at_str,
       p.name AS patient_name_enc,
       p.phone AS patient_phone_enc,
       p.gender AS patient_gender,
       p.age AS patient_age,
       doc.name AS doctor_name,
       creator.name AS created_by_name,
       (SELECT COUNT(*) FROM bill_items bi WHERE bi.bill_id = b.id) AS items_count,
       (SELECT bi.service_name FROM bill_items bi WHERE bi.bill_id = b.id ORDER BY bi.id ASC LIMIT 1) AS single_item_name
     FROM bills b
     JOIN patients p ON b.patient_id = p.id
     LEFT JOIN users doc ON b.doctor_id = doc.id
     LEFT JOIN users creator ON b.created_by = creator.id
     WHERE ${whereSql}
     ORDER BY b.created_at DESC, b.id DESC${trimmedSearch ? '' : `\n     LIMIT ${limitNum} OFFSET ${offset}`}`,
    params
  );

  const mappedBills = (rows || []).map((row) => {
    const { patient_name_enc, patient_phone_enc, created_at_str, revised_at_str, ...rest } = row;
    const decryptedPhone = decrypt(patient_phone_enc);
    return {
      ...rest,
      created_at: toClinicIsoString(created_at_str || rest.created_at),
      revised_at: revised_at_str || rest.revised_at ? toClinicIsoString(revised_at_str || rest.revised_at) : null,
      revision_count: Number(rest.revision_count || 0),
      items_count: Number(rest.items_count || 0),
      single_item_name: rest.single_item_name || null,
      bill_type: rest.bill_type || 'SERVICE',
      billed_amount: Number(rest.billed_amount),
      gst_amount: Number(rest.gst_amount),
      discount_amount: Number(rest.discount_amount),
      final_amount: Number(rest.final_amount),
      received_amount: Number(rest.received_amount),
      balance_amount: Number(rest.balance_amount),
      patient_name: decrypt(patient_name_enc) || null,
      patient_phone: maskPhone(decryptedPhone),
    };
  });

  if (trimmedSearch) {
    const filtered = mappedBills.filter((b) => {
      const name = String(b.patient_name || '').toLowerCase();
      const code = String(b.patient_code || '').toLowerCase();
      const num = String(b.bill_number || '').toLowerCase();
      return name.includes(trimmedSearch) || code.includes(trimmedSearch) || num.includes(trimmedSearch);
    });
    return {
      bills: filtered.slice(offset, offset + limitNum),
      page: pageNum,
      limit: limitNum,
      total: filtered.length,
    };
  }

  const [countRow] = await executeQuery(
    `SELECT COUNT(*) AS total FROM bills b WHERE ${whereSql}`,
    params
  );

  return {
    bills: mappedBills,
    page: pageNum,
    limit: limitNum,
    total: Number(countRow?.total || 0),
  };
};

const getBillById = async (billId, clinicId) => {
  const rows = await executeQuery(
    `SELECT
       b.*,
       DATE_FORMAT(b.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str,
       DATE_FORMAT(b.revised_at, '%Y-%m-%d %H:%i:%s') AS revised_at_str,
       p.name AS patient_name_enc,
       p.phone AS patient_phone_enc,
       p.email AS patient_email_enc,
       p.address AS patient_address_enc,
       p.age AS patient_age,
       p.gender AS patient_gender,
       DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS patient_dob,
       doc.name AS doctor_name,
       creator.name AS created_by_name,
       c.name AS clinic_name,
       c.logo AS clinic_logo,
       c.bill_header_image AS clinic_bill_header_image,
       c.bill_header_mode AS clinic_bill_header_mode,
       c.bill_header_height AS clinic_bill_header_height,
       c.address AS clinic_address,
       c.city AS clinic_city,
       c.state AS clinic_state,
       c.pincode AS clinic_pincode,
       c.country AS clinic_country,
       c.phone AS clinic_phone,
       c.email AS clinic_email,
       c.website AS clinic_website
     FROM bills b
     JOIN patients p ON b.patient_id = p.id
     JOIN clinics c ON b.clinic_id = c.id
     LEFT JOIN users doc ON b.doctor_id = doc.id
     LEFT JOIN users creator ON b.created_by = creator.id
     WHERE b.id = ? AND b.clinic_id = ?`,
    [billId, clinicId]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const r = rows[0];

  const items = await executeQuery(
    `SELECT
       bi.*,
       u.name AS doctor_name,
       cs.category AS service_category
     FROM bill_items bi
     LEFT JOIN users u ON bi.doctor_id = u.id
     LEFT JOIN clinic_services cs ON bi.service_id = cs.id
     WHERE bi.bill_id = ?
     ORDER BY bi.id ASC`,
    [billId]
  );

  const payments = await executeQuery(
    `SELECT
       bp.*,
       DATE_FORMAT(bp.paid_at, '%Y-%m-%d %H:%i:%s') AS paid_at_str,
       u.name AS received_by_name
     FROM bill_payments bp
     LEFT JOIN users u ON bp.received_by = u.id
     WHERE bp.bill_id = ?
     ORDER BY bp.paid_at ASC, bp.id ASC`,
    [billId]
  );

  const finalAmount = Number(r.final_amount);

  return {
    id: r.id,
    clinic_id: r.clinic_id,
    bill_number: r.bill_number,
    patient_id: r.patient_id,
    patient_code: r.patient_code,
    consultation_id: r.consultation_id,
    doctor_id: r.doctor_id,
    doctor_name: r.doctor_name || null,
    referred_by: r.referred_by || null,
    bill_type: r.bill_type || 'SERVICE',
    opd_patient_id: r.opd_patient_id || null,
    revision_count: Number(r.revision_count || 0),
    revised_at: r.revised_at_str || r.revised_at ? toClinicIsoString(r.revised_at_str || r.revised_at) : null,
    revised_by: r.revised_by || null,
    billed_amount: Number(r.billed_amount),
    gst_amount: Number(r.gst_amount),
    discount_amount: Number(r.discount_amount),
    final_amount: finalAmount,
    received_amount: Number(r.received_amount),
    balance_amount: Number(r.balance_amount),
    status: r.status,
    created_by: r.created_by,
    created_by_name: r.created_by_name || null,
    created_at: toClinicIsoString(r.created_at_str || r.created_at),
    amount_in_words: numberToWords(finalAmount),
    items: (items || []).map((it) => ({
      ...it,
      price: Number(it.price),
      discount: Number(it.discount),
      net_price: Number(it.net_price),
      gst_percent: it.gst_percent !== null && it.gst_percent !== undefined ? Number(it.gst_percent) : 0,
      gst_amount: it.gst_amount !== null && it.gst_amount !== undefined ? Number(it.gst_amount) : 0,
    })),
    payments: (payments || []).map((pm) => {
      const { paid_at_str, ...pmRest } = pm;
      return {
        ...pmRest,
        paid_at: toClinicIsoString(paid_at_str || pmRest.paid_at),
        amount: Number(pmRest.amount),
      };
    }),
    patient: {
      id: r.patient_id,
      patient_code: r.patient_code,
      name: decrypt(r.patient_name_enc) || null,
      phone: decrypt(r.patient_phone_enc) || null,
      email: decrypt(r.patient_email_enc) || null,
      address: decrypt(r.patient_address_enc) || null,
      age: r.patient_age,
      gender: r.patient_gender,
      date_of_birth: r.patient_dob || null,
    },
    clinic: {
      id: r.clinic_id,
      name: r.clinic_name,
      logo: r.clinic_logo || null,
      bill_header_image: r.clinic_bill_header_image || null,
      bill_header_mode: r.clinic_bill_header_mode === 'without_header' ? 'without_header' : 'with_header',
      bill_header_height:
        r.clinic_bill_header_height !== null && r.clinic_bill_header_height !== undefined
          ? Number(r.clinic_bill_header_height)
          : null,
      address: r.clinic_address || null,
      city: r.clinic_city || null,
      state: r.clinic_state || null,
      pincode: r.clinic_pincode || null,
      country: r.clinic_country || null,
      phone: r.clinic_phone || null,
      email: r.clinic_email || null,
      website: r.clinic_website || null,
    },
  };
};

const addPayment = async (billId, clinicId, userId, payload) => {
  const numericBillId = Number(billId);
  const connection = await pool.getConnection();
  let auditDetails = null;

  try {
    await connection.beginTransaction();

    const [billRows] = await connection.execute(
      'SELECT * FROM bills WHERE id = ? AND clinic_id = ? FOR UPDATE',
      [numericBillId, clinicId]
    );
    if (!billRows || billRows.length === 0) {
      throw createHttpError('Bill not found in your clinic', 404);
    }

    const bill = billRows[0];
    if (bill.status === 'CANCELLED') {
      throw createHttpError('Cannot add payment to a cancelled bill', 400);
    }

    const currentBalance = round2(bill.balance_amount);
    if (bill.status === 'PAID' || currentBalance <= 0) {
      throw createHttpError('Bill is already fully paid', 400);
    }

    const paymentAmount = round2(payload.amount);
    if (paymentAmount <= 0) {
      throw createHttpError('Payment amount must be greater than zero', 400);
    }
    if (paymentAmount > currentBalance) {
      throw createHttpError(
        `Payment amount (${paymentAmount}) exceeds pending balance (${currentBalance})`,
        400
      );
    }

    const referenceNo = payload.reference_no ? String(payload.reference_no).trim() : null;
    const paidAt = getClinicNowDateTime();
    const [payInsert] = await connection.execute(
      `INSERT INTO bill_payments (bill_id, mode, amount, reference_no, received_by, paid_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [numericBillId, payload.mode, paymentAmount, referenceNo, userId, paidAt]
    );

    const newReceived = round2(Number(bill.received_amount) + paymentAmount);
    const newBalance = round2(Number(bill.final_amount) - newReceived);
    const newStatus = newBalance === 0 ? 'PAID' : 'PARTIAL';

    await connection.execute(
      `UPDATE bills
       SET received_amount = ?, balance_amount = ?, status = ?
       WHERE id = ? AND clinic_id = ?`,
      [newReceived, newBalance, newStatus, numericBillId, clinicId]
    );

    await connection.commit();

    auditDetails = {
      payment_id: payInsert.insertId,
      mode: payload.mode,
      amount: paymentAmount,
      reference_no: referenceNo,
      new_received_amount: newReceived,
      new_balance_amount: newBalance,
      new_status: newStatus,
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'BILL',
    entityId: numericBillId,
    actionType: 'PAYMENT_ADDED',
    userId,
    details: auditDetails,
  });

  return getBillById(numericBillId, clinicId);
};

const cancelBill = async (billId, clinicId, userId, reason) => {
  const numericBillId = Number(billId);
  const connection = await pool.getConnection();
  let auditDetails = null;

  try {
    await connection.beginTransaction();

    const [billRows] = await connection.execute(
      'SELECT * FROM bills WHERE id = ? AND clinic_id = ? FOR UPDATE',
      [numericBillId, clinicId]
    );
    if (!billRows || billRows.length === 0) {
      throw createHttpError('Bill not found in your clinic', 404);
    }

    const bill = billRows[0];
    if (bill.status === 'CANCELLED') {
      throw createHttpError('Bill is already cancelled', 400);
    }

    await connection.execute(
      `UPDATE bills SET status = 'CANCELLED', opd_patient_id = NULL WHERE id = ? AND clinic_id = ?`,
      [numericBillId, clinicId]
    );

    if (bill.opd_patient_id || bill.bill_type === 'OPD') {
      await connection.execute(
        'UPDATE patients SET opd_bill_id = NULL WHERE id = ? AND clinic_id = ? AND opd_bill_id = ?',
        [bill.patient_id, clinicId, numericBillId]
      );
    }

    await connection.commit();

    auditDetails = {
      reason: String(reason).trim(),
      previous_status: bill.status,
      bill_number: bill.bill_number,
      final_amount: Number(bill.final_amount),
      received_amount: Number(bill.received_amount),
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'BILL',
    entityId: numericBillId,
    actionType: 'BILL_CANCELLED',
    userId,
    details: auditDetails,
  });

  return getBillById(numericBillId, clinicId);
};

/**
 * Adds new line items to an existing non-cancelled bill (OPD or SERVICE),
 * snapshots GST on new items only, recalculates bill totals/balance/status
 * without touching existing payments, and increments revision tracking.
 * Note: Because dashboard doctor-wise revenue allocates each bill's payments
 * proportionally using current `bill_items.doctor_id` / `net_price` weights,
 * adding items with a doctor_id updates the proportional split of existing
 * payments on that bill when dashboard stats are computed.
 */
const findTodayNonCancelledBillForPatient = async (connectionOrExecutor, clinicId, patientCode, todayStr = getClinicTodayDate()) => {
  if (!clinicId || !patientCode) return null;
  const queryFn = typeof connectionOrExecutor.execute === 'function'
    ? (q, p) => connectionOrExecutor.execute(q, p).then(([rows]) => rows)
    : (q, p) => connectionOrExecutor(q, p);

  const rows = await queryFn(
    `SELECT b.id, b.bill_number, b.bill_type, b.status, b.final_amount, b.received_amount, b.balance_amount, b.patient_id
     FROM bills b
     INNER JOIN patients p ON b.patient_id = p.id AND p.clinic_id = b.clinic_id
     WHERE b.clinic_id = ?
       AND b.status != 'CANCELLED'
       AND p.patient_code = ?
       AND p.is_deleted = 0
       AND (p.appointment_date = ? OR DATE(p.created_at) = ?)
     ORDER BY b.id DESC
     LIMIT 1`,
    [clinicId, patientCode, todayStr, todayStr]
  );
  return rows && rows.length > 0 ? rows[0] : null;
};

/**
 * Adds new line items (and optional payments) to an existing non-cancelled bill on an open DB connection.
 */
const addItemsToBillOnConnection = async (connection, billId, clinicId, userId, payload) => {
  const numericBillId = Number(billId);

  const [billRows] = await connection.execute(
    'SELECT * FROM bills WHERE id = ? AND clinic_id = ? FOR UPDATE',
    [numericBillId, clinicId]
  );
  if (!billRows || billRows.length === 0) {
    throw createHttpError('Bill not found in your clinic', 404);
  }

  const bill = billRows[0];
  if (bill.status === 'CANCELLED') {
    throw createHttpError('Cannot add items to a cancelled bill', 400);
  }

  // Validate & compute new items (with fresh GST snapshot from clinic_services)
  const computedNewItems = await computeLineItems(
    connection,
    clinicId,
    payload.items,
    bill.doctor_id || null
  );

  const addedItemsSummary = [];
  for (const item of computedNewItems) {
    const [itemInsert] = await connection.execute(
      `INSERT INTO bill_items (bill_id, service_id, doctor_id, service_name, qty, price, discount, net_price, gst_percent, gst_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        numericBillId,
        item.service_id,
        item.doctor_id,
        item.service_name,
        item.qty,
        item.price,
        item.discount,
        item.net_price,
        item.gst_percent,
        item.gst_amount,
      ]
    );
    addedItemsSummary.push({
      id: itemInsert.insertId,
      service_id: item.service_id,
      doctor_id: item.doctor_id,
      service_name: item.service_name,
      qty: item.qty,
      price: item.price,
      discount: item.discount,
      net_price: item.net_price,
      gst_percent: item.gst_percent,
      gst_amount: item.gst_amount,
    });
  }

  // Recalculate totals across all current items while keeping existing items' GST snapshots untouched
  const [allItems] = await connection.execute(
    `SELECT id, service_id, doctor_id, service_name, qty, price, discount, net_price, gst_percent, gst_amount
     FROM bill_items
     WHERE bill_id = ?
     ORDER BY id ASC FOR UPDATE`,
    [numericBillId]
  );

  const normalizedPayments = Array.isArray(payload.payments)
    ? payload.payments
        .map((p) => ({
          mode: String(p.mode || 'CASH').toUpperCase(),
          amount: round2(p.amount),
          reference_no: p.reference_no ? String(p.reference_no).trim() : null,
        }))
        .filter((p) => p.amount > 0)
    : [];

  const existingReceived = round2(bill.received_amount || 0);
  const totalsBeforeNewPayments = recalculateBillTotals(allItems, existingReceived);
  const addedPaymentTotal = round2(normalizedPayments.reduce((sum, p) => sum + p.amount, 0));

  if (addedPaymentTotal > totalsBeforeNewPayments.balance_amount) {
    throw createHttpError(
      `Payment amount (${addedPaymentTotal}) exceeds pending balance (${totalsBeforeNewPayments.balance_amount})`,
      400
    );
  }

  const paidAt = getClinicNowDateTime();
  for (const p of normalizedPayments) {
    await connection.execute(
      `INSERT INTO bill_payments (bill_id, mode, amount, reference_no, received_by, paid_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [numericBillId, p.mode, p.amount, p.reference_no, userId, paidAt]
    );
  }

  const nextReceivedAmount = round2(existingReceived + addedPaymentTotal);
  const totals = recalculateBillTotals(allItems, nextReceivedAmount);
  const revisedAt = getClinicNowDateTime();
  const nextRevisionCount = Number(bill.revision_count || 0) + 1;

  await connection.execute(
    `UPDATE bills
     SET billed_amount = ?, gst_amount = ?, discount_amount = ?, final_amount = ?,
         received_amount = ?, balance_amount = ?, status = ?, revision_count = revision_count + 1,
         revised_at = ?, revised_by = ?
     WHERE id = ? AND clinic_id = ?`,
    [
      totals.billed_amount,
      totals.gst_amount,
      totals.discount_amount,
      totals.final_amount,
      totals.received_amount,
      totals.balance_amount,
      totals.status,
      revisedAt,
      userId,
      numericBillId,
      clinicId,
    ]
  );

  return {
    billId: numericBillId,
    billNumber: bill.bill_number,
    billType: bill.bill_type,
    finalAmount: totals.final_amount,
    receivedAmount: totals.received_amount,
    balanceAmount: totals.balance_amount,
    status: totals.status,
    auditDetails: {
      added_items: addedItemsSummary,
      added_payments: normalizedPayments,
      old_final_amount: Number(bill.final_amount),
      new_final_amount: totals.final_amount,
      old_status: bill.status,
      new_status: totals.status,
      revision_count: nextRevisionCount,
    },
  };
};

const addItemsToBill = async (billId, clinicId, userId, payload) => {
  const numericBillId = Number(billId);
  const connection = await pool.getConnection();
  let auditDetails = null;

  try {
    await connection.beginTransaction();
    const result = await addItemsToBillOnConnection(connection, numericBillId, clinicId, userId, payload);
    auditDetails = result.auditDetails;
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'BILL',
    entityId: numericBillId,
    actionType: 'ITEMS_ADDED',
    userId,
    details: auditDetails,
  });

  return getBillById(numericBillId, clinicId);
};

/**
 * Updates qty/price/discount of a single line item (Admin only, mandatory reason).
 * Preserves the item's stored gst_percent snapshot and blocks reductions below already received_amount.
 */
const updateBillItem = async (billId, itemId, clinicId, userId, payload) => {
  const numericBillId = Number(billId);
  const numericItemId = Number(itemId);
  const connection = await pool.getConnection();
  let auditDetails = null;

  try {
    await connection.beginTransaction();

    const [billRows] = await connection.execute(
      'SELECT * FROM bills WHERE id = ? AND clinic_id = ? FOR UPDATE',
      [numericBillId, clinicId]
    );
    if (!billRows || billRows.length === 0) {
      throw createHttpError('Bill not found in your clinic', 404);
    }

    const bill = billRows[0];
    if (bill.status === 'CANCELLED') {
      throw createHttpError('Cannot modify items of a cancelled bill', 400);
    }

    const [allItems] = await connection.execute(
      `SELECT id, service_id, doctor_id, service_name, qty, price, discount, net_price, gst_percent, gst_amount
       FROM bill_items
       WHERE bill_id = ?
       ORDER BY id ASC FOR UPDATE`,
      [numericBillId]
    );

    const oldItem = (allItems || []).find((it) => Number(it.id) === numericItemId);
    if (!oldItem) {
      throw createHttpError('Bill item not found', 404);
    }

    const recomputed = computeItemLineAmounts({
      qty: payload.qty !== undefined ? payload.qty : oldItem.qty,
      price: payload.price !== undefined ? payload.price : oldItem.price,
      discount: payload.discount !== undefined ? payload.discount : oldItem.discount,
      gstPercent: oldItem.gst_percent || 0,
      serviceName: oldItem.service_name,
    });

    const updatedItems = allItems.map((it) =>
      Number(it.id) === numericItemId
        ? {
            ...it,
            qty: recomputed.qty,
            price: recomputed.price,
            discount: recomputed.discount,
            net_price: recomputed.net_price,
            gst_percent: recomputed.gst_percent,
            gst_amount: recomputed.gst_amount,
          }
        : it
    );

    const receivedAmount = round2(bill.received_amount);
    const totals = recalculateBillTotals(updatedItems, receivedAmount);

    if (totals.final_amount < receivedAmount) {
      throw createHttpError(
        `New final amount (${totals.final_amount}) cannot be less than already received amount (${receivedAmount}). Pehle payment ya refund handle karein.`,
        400
      );
    }

    await connection.execute(
      `UPDATE bill_items
       SET qty = ?, price = ?, discount = ?, net_price = ?, gst_amount = ?
       WHERE id = ? AND bill_id = ?`,
      [
        recomputed.qty,
        recomputed.price,
        recomputed.discount,
        recomputed.net_price,
        recomputed.gst_amount,
        numericItemId,
        numericBillId,
      ]
    );

    const revisedAt = getClinicNowDateTime();
    const nextRevisionCount = Number(bill.revision_count || 0) + 1;

    await connection.execute(
      `UPDATE bills
       SET billed_amount = ?, gst_amount = ?, discount_amount = ?, final_amount = ?,
           balance_amount = ?, status = ?, revision_count = revision_count + 1,
           revised_at = ?, revised_by = ?
       WHERE id = ? AND clinic_id = ?`,
      [
        totals.billed_amount,
        totals.gst_amount,
        totals.discount_amount,
        totals.final_amount,
        totals.balance_amount,
        totals.status,
        revisedAt,
        userId,
        numericBillId,
        clinicId,
      ]
    );

    await connection.commit();

    auditDetails = {
      operation: 'ITEM_UPDATED',
      item_id: numericItemId,
      reason: String(payload.reason).trim(),
      old_item: {
        service_name: oldItem.service_name,
        qty: Number(oldItem.qty),
        price: round2(oldItem.price),
        discount: round2(oldItem.discount),
        net_price: round2(oldItem.net_price),
        gst_percent: Number(oldItem.gst_percent || 0),
        gst_amount: round2(oldItem.gst_amount),
      },
      new_item: {
        service_name: oldItem.service_name,
        qty: recomputed.qty,
        price: recomputed.price,
        discount: recomputed.discount,
        net_price: recomputed.net_price,
        gst_percent: recomputed.gst_percent,
        gst_amount: recomputed.gst_amount,
      },
      old_final_amount: Number(bill.final_amount),
      new_final_amount: totals.final_amount,
      old_status: bill.status,
      new_status: totals.status,
      revision_count: nextRevisionCount,
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'BILL',
    entityId: numericBillId,
    actionType: 'BILL_REVISED',
    userId,
    details: auditDetails,
  });

  return getBillById(numericBillId, clinicId);
};

/**
 * Removes a line item from a bill (Admin only, mandatory reason).
 * Blocks deleting the last remaining item on a bill and blocks reductions below already received_amount.
 */
const removeBillItem = async (billId, itemId, clinicId, userId, reason) => {
  const numericBillId = Number(billId);
  const numericItemId = Number(itemId);
  const connection = await pool.getConnection();
  let auditDetails = null;

  try {
    await connection.beginTransaction();

    const [billRows] = await connection.execute(
      'SELECT * FROM bills WHERE id = ? AND clinic_id = ? FOR UPDATE',
      [numericBillId, clinicId]
    );
    if (!billRows || billRows.length === 0) {
      throw createHttpError('Bill not found in your clinic', 404);
    }

    const bill = billRows[0];
    if (bill.status === 'CANCELLED') {
      throw createHttpError('Cannot remove items from a cancelled bill', 400);
    }

    const [allItems] = await connection.execute(
      `SELECT id, service_id, doctor_id, service_name, qty, price, discount, net_price, gst_percent, gst_amount
       FROM bill_items
       WHERE bill_id = ?
       ORDER BY id ASC FOR UPDATE`,
      [numericBillId]
    );

    const oldItem = (allItems || []).find((it) => Number(it.id) === numericItemId);
    if (!oldItem) {
      throw createHttpError('Bill item not found', 404);
    }

    if (allItems.length <= 1) {
      throw createHttpError(
        'Cannot remove the last remaining item from a bill. Cancel the bill instead.',
        400
      );
    }

    const remainingItems = allItems.filter((it) => Number(it.id) !== numericItemId);
    const receivedAmount = round2(bill.received_amount);
    const totals = recalculateBillTotals(remainingItems, receivedAmount);

    if (totals.final_amount < receivedAmount) {
      throw createHttpError(
        `New final amount (${totals.final_amount}) cannot be less than already received amount (${receivedAmount}). Pehle payment ya refund handle karein.`,
        400
      );
    }

    await connection.execute(
      'DELETE FROM bill_items WHERE id = ? AND bill_id = ?',
      [numericItemId, numericBillId]
    );

    const revisedAt = getClinicNowDateTime();
    const nextRevisionCount = Number(bill.revision_count || 0) + 1;

    await connection.execute(
      `UPDATE bills
       SET billed_amount = ?, gst_amount = ?, discount_amount = ?, final_amount = ?,
           balance_amount = ?, status = ?, revision_count = revision_count + 1,
           revised_at = ?, revised_by = ?
       WHERE id = ? AND clinic_id = ?`,
      [
        totals.billed_amount,
        totals.gst_amount,
        totals.discount_amount,
        totals.final_amount,
        totals.balance_amount,
        totals.status,
        revisedAt,
        userId,
        numericBillId,
        clinicId,
      ]
    );

    await connection.commit();

    auditDetails = {
      operation: 'ITEM_REMOVED',
      item_id: numericItemId,
      reason: String(reason).trim(),
      removed_item: {
        service_name: oldItem.service_name,
        qty: Number(oldItem.qty),
        price: round2(oldItem.price),
        discount: round2(oldItem.discount),
        net_price: round2(oldItem.net_price),
        gst_percent: Number(oldItem.gst_percent || 0),
        gst_amount: round2(oldItem.gst_amount),
      },
      old_final_amount: Number(bill.final_amount),
      new_final_amount: totals.final_amount,
      old_status: bill.status,
      new_status: totals.status,
      revision_count: nextRevisionCount,
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await auditService.logBillingAction({
    clinicId,
    entityType: 'BILL',
    entityId: numericBillId,
    actionType: 'BILL_REVISED',
    userId,
    details: auditDetails,
  });

  return getBillById(numericBillId, clinicId);
};

const getDailyCollectionReport = async (clinicId, dateStr) => {
  const targetDate = dateStr || getClinicTodayDate();

  // 1. Payment mode totals (excluding cancelled bills)
  const paymentRows = await executeQuery(
    `SELECT bp.mode, COALESCE(SUM(bp.amount), 0) AS total
     FROM bill_payments bp
     JOIN bills b ON bp.bill_id = b.id
     WHERE b.clinic_id = ?
       AND b.status != 'CANCELLED'
       AND bp.paid_at >= ?
       AND bp.paid_at < DATE_ADD(?, INTERVAL 1 DAY)
     GROUP BY bp.mode`,
    [clinicId, `${targetDate} 00:00:00`, targetDate]
  );

  const modes = { CASH: 0, UPI: 0, CARD: 0, OTHER: 0 };
  for (const row of paymentRows || []) {
    if (Object.prototype.hasOwnProperty.call(modes, row.mode)) {
      modes[row.mode] = round2(row.total);
    }
  }
  const totalCollected = round2(modes.CASH + modes.UPI + modes.CARD + modes.OTHER);

  // 2. Bill summary for the day (excluding cancelled bills)
  const [billSummary] = await executeQuery(
    `SELECT
       COUNT(*) AS bills_count,
       COALESCE(SUM(final_amount), 0) AS total_billed,
       COALESCE(SUM(balance_amount), 0) AS pending_balance
     FROM bills
     WHERE clinic_id = ?
       AND status != 'CANCELLED'
       AND created_at >= ?
       AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [clinicId, `${targetDate} 00:00:00`, targetDate]
  );

  // 3. Doctor-wise breakup from bill_items.doctor_id (excluding cancelled bills)
  const doctorRows = await executeQuery(
    `SELECT
       bi.doctor_id,
       COALESCE(u.name, 'Unassigned / Common') AS doctor_name,
       COUNT(DISTINCT b.id) AS bills_count,
       COALESCE(SUM(bi.net_price), 0) AS net_amount,
       COALESCE(SUM(ROUND(bi.net_price * COALESCE(cs.gst_percent, 0) / 100, 2)), 0) AS gst_amount
     FROM bill_items bi
     JOIN bills b ON bi.bill_id = b.id
     LEFT JOIN clinic_services cs ON bi.service_id = cs.id
     LEFT JOIN users u ON bi.doctor_id = u.id
     WHERE b.clinic_id = ?
       AND b.status != 'CANCELLED'
       AND b.created_at >= ?
       AND b.created_at < DATE_ADD(?, INTERVAL 1 DAY)
     GROUP BY bi.doctor_id, u.name
     ORDER BY net_amount DESC`,
    [clinicId, `${targetDate} 00:00:00`, targetDate]
  );

  const doctorBreakup = (doctorRows || []).map((d) => {
    const netAmount = round2(d.net_amount);
    const gstAmount = round2(d.gst_amount);
    return {
      doctor_id: d.doctor_id,
      doctor_name: d.doctor_name,
      bills_count: Number(d.bills_count || 0),
      net_amount: netAmount,
      gst_amount: gstAmount,
      total_amount: round2(netAmount + gstAmount),
    };
  });

  return {
    date: targetDate,
    cash: modes.CASH,
    upi: modes.UPI,
    card: modes.CARD,
    other: modes.OTHER,
    total_collected: totalCollected,
    bills_count: Number(billSummary?.bills_count || 0),
    total_billed: round2(billSummary?.total_billed || 0),
    pending_balance: round2(billSummary?.pending_balance || 0),
    doctor_breakup: doctorBreakup,
  };
};

const getPatientBillingSummary = async (clinicId, patientCode, patientId) => {
  const rawCode = patientCode ? String(patientCode).trim() : '';
  const normalizedCode =
    rawCode && !['unassigned', 'null', 'undefined', '-'].includes(rawCode.toLowerCase())
      ? rawCode
      : '';
  const numericPatientId = patientId ? Number(patientId) : null;

  if (!normalizedCode && !numericPatientId) {
    throw createHttpError('Patient code or patient_id is required', 400);
  }

  let patientCondition = '';
  const params = [clinicId];

  if (normalizedCode && numericPatientId) {
    patientCondition =
      '(b.patient_code = ? OR b.patient_id IN (SELECT id FROM patients WHERE clinic_id = ? AND patient_code = ?) OR b.patient_id = ?)';
    params.push(normalizedCode, clinicId, normalizedCode, numericPatientId);
  } else if (normalizedCode) {
    patientCondition =
      '(b.patient_code = ? OR b.patient_id IN (SELECT id FROM patients WHERE clinic_id = ? AND patient_code = ?))';
    params.push(normalizedCode, clinicId, normalizedCode);
  } else {
    patientCondition = 'b.patient_id = ?';
    params.push(numericPatientId);
  }

  const [summaryRow] = await executeQuery(
    `SELECT
       COUNT(*) AS bills_count,
       COALESCE(SUM(b.final_amount), 0) AS total_billed,
       COALESCE(SUM(b.received_amount), 0) AS total_received,
       COALESCE(SUM(b.balance_amount), 0) AS total_pending,
       DATE_FORMAT(MAX(b.created_at), '%Y-%m-%d %H:%i:%s') AS last_bill_date_str
     FROM bills b
     WHERE b.clinic_id = ?
       AND b.status != 'CANCELLED'
       AND ${patientCondition}`,
    params
  );

  return {
    patient_code: normalizedCode || null,
    bills_count: Number(summaryRow?.bills_count || 0),
    total_billed: round2(summaryRow?.total_billed || 0),
    total_received: round2(summaryRow?.total_received || 0),
    total_pending: round2(summaryRow?.total_pending || 0),
    last_bill_date: summaryRow?.last_bill_date_str
      ? toClinicIsoString(summaryRow.last_bill_date_str)
      : null,
  };
};

module.exports = {
  listServices,
  getOpdFee,
  createService,
  updateService,
  softDeleteService,
  createBill,
  createBillOnConnection,
  findTodayNonCancelledBillForPatient,
  listBills,
  getBillById,
  addPayment,
  cancelBill,
  getDailyCollectionReport,
  getPatientBillingSummary,
  addItemsToBill,
  addItemsToBillOnConnection,
  addItemsOnConnection,
  updateBillItem,
  removeBillItem,
  getClinicTodayDate,
  maskPhone,
  round2,
};

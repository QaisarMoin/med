const fs = require('fs');
const path = require('path');
const moment = require('moment-timezone');

// Ensure Server/.env is loaded before requiring encryption.util or patient.util
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { encrypt } = require('../utils/encryption.util');
const { normalizePhone, hashPhone, normalizePatientName } = require('../utils/patient.util');
const {
  parseCsvLine,
  readSpreadsheetRows,
  extractGenericBrandEntries,
} = require('./importGenericToBrand');

const CLINIC_TIMEZONE = 'Asia/Kolkata';

function sqlEscape(value) {
  if (value === null || value === undefined) return 'NULL';
  const str = String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\0/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\x1a/g, '\\Z')
    .replace(/'/g, "\\'");
  return `'${str}'`;
}

function round2(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

function inferServiceCategory(name) {
  const n = String(name || '').toLowerCase();
  if (/\b(consultation|follow[\s-]*up|opd)\b/i.test(n)) return 'consultation';
  if (
    /\b(endoscop\w*|colonoscop\w*|sigmoidoscop\w*|ercp|eus|manometr\w*|polypectom\w*|banding|evl\d*|apc|dilat\w*|dilation|bougie|stent\w*|peg|fibrosc[ae]n|usg|ultrasound|echo\w*|ecg|x[\s-]*ray|ct|mri|paracentesis|tapping|ascitic\s*tap|infusion|injection|dressing|catheter|rise\s*tube|ryles|n\s*g\s*placement|ng\s*tube|admission|ward|icu|bed|room|day\s*care|procedure|procesure|biop\w*|sclerotherap\w*|hemoclip\w*|glue|capsule|ncv|eeg|vep|blink\s*reflex|endo\s*dilation|endu\+rut|indu\+rut|signo|colono\+poly|est|csf\s*(?:pressure|10)|fluoro\s*check|side\s*viewing\s*scopy|gi\s*bleed\s*management|oxygen|hepatitis\s*b\s*vaccin\w*)\b/i.test(
      n
    )
  ) {
    return 'procedure';
  }
  if (
    /\b(blood|stool|urine|serum|plasma|fluid|culture|pcr|elisa|panel|profile|test|assay|cbc|lft|kft|rft|hba1c|tsh|ft3|ft4|vit|vitamin|ferritin|iron|tibc|amylase|lipase|bilirubin|sgpt|sgot|ggt|esr|crp|afp|cea|ca[\s-]*19|ana|ama|asma|igg|igm|hbsag|hcv|hiv|calprotectin|pylori|lactate|ammonia|glucose|sugar|electrolyte\w*|sodium|potassium|calcium|albumin|globulin|pt[\s/]*inr|aptt|d[\s-]*dimer|procalcitonin|histopath\w*|csf\s*diagnostic)\b/i.test(
      n
    )
  ) {
    return 'lab';
  }
  return 'other';
}

const VALID_PRIORITIES = new Set(['none', '1-High', '2-Medium', '3-Low']);

function parseServicesCsv(csvPath, { clinicId = 31, doctorAlokId = 49, doctorAnjaliId = 51 } = {}) {
  const raw = fs.readFileSync(csvPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return { services: [], skippedRows: 0 };

  const header = parseCsvLine(lines[0]).map((h) => String(h || '').trim().toLowerCase());
  const nameIdx = header.indexOf('service name');
  const priceIdx = header.indexOf('price');
  const gstIdx = header.indexOf('gst (%)');
  const priorityIdx = header.indexOf('priority');
  const ownerIdx = header.indexOf('service owner');

  if (nameIdx === -1 || priceIdx === -1) {
    throw new Error('Invalid services CSV header: missing "Service Name" or "Price".');
  }

  const rawServices = [];
  let skippedRows = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const name = String(cells[nameIdx] ?? '').trim().slice(0, 255);
    if (!name) {
      skippedRows += 1;
      continue;
    }

    const priceNum = round2(Math.max(0, Number(cells[priceIdx]) || 0));
    const gstNum = gstIdx !== -1 ? round2(Math.min(100, Math.max(0, Number(cells[gstIdx]) || 0))) : 0;
    const rawPriority = priorityIdx !== -1 ? String(cells[priorityIdx] ?? '').trim() : 'none';
    const priority = VALID_PRIORITIES.has(rawPriority) ? rawPriority : 'none';
    const owner = ownerIdx !== -1 ? String(cells[ownerIdx] ?? '').trim().toLowerCase() : '';

    let doctorId = null;
    if (owner.includes('alok')) doctorId = doctorAlokId;
    else if (owner.includes('anjali')) doctorId = doctorAnjaliId;

    const category = inferServiceCategory(name);
    const isFirstConsult = /^1st\s*consultation/i.test(name);

    rawServices.push({
      clinic_id: clinicId,
      doctor_id: doctorId,
      name,
      category,
      priority,
      default_price: priceNum,
      gst_percent: gstNum,
      is_active: 1,
      _sortGroup: isFirstConsult ? 0 : category === 'consultation' ? 1 : 2,
      _origIdx: i,
    });
  }

  // Put "1st consultation" rows first so billing.service.js::getOpdFee selects them by lowest id
  rawServices.sort((a, b) => a._sortGroup - b._sortGroup || a._origIdx - b._origIdx);

  return {
    services: rawServices.map(({ _sortGroup, _origIdx, ...svc }) => svc),
    skippedRows,
  };
}

function parseMedicinesSheet(
  xlsxPath,
  { clinicId = 31, userId = 49, sheetName = 'Generic to brand' } = {}
) {
  const rows = readSpreadsheetRows(xlsxPath, sheetName);
  const { entries, totalRows, skippedEmptyGeneric } = extractGenericBrandEntries(rows, {
    includeGenericOnly: true,
  });

  const uniqueByBrand = [];
  const seenBrands = new Set();
  let duplicateBrandsMerged = 0;

  for (const item of entries) {
    const brandKey = item.name.trim().toLowerCase();
    if (seenBrands.has(brandKey)) {
      duplicateBrandsMerged += 1;
      continue;
    }
    seenBrands.add(brandKey);
    uniqueByBrand.push({
      clinic_id: clinicId,
      user_id: userId,
      name: item.name,
      generic_name: item.generic_name,
      medicine_type: 'Tablet',
      category: 'Prescription Required',
      is_active: 1,
    });
  }

  return {
    medicines: uniqueByBrand,
    totalRows,
    skippedEmptyGeneric,
    extractedPairs: entries.length,
    duplicateBrandsMerged,
  };
}

function parseVisitDate(rawDate) {
  if (rawDate === null || rawDate === undefined) return null;
  const trimmed = String(rawDate).trim();
  if (!trimmed) return null;

  // Excel serial number (days since 1899-12-30)
  if (/^\d{4,6}(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    const utcMs = Math.round((serial - 25569) * 86400 * 1000);
    const d = moment.utc(utcMs);
    return d.isValid() ? d.format('YYYY-MM-DD') : null;
  }

  const parsed = moment.tz(trimmed, ['DD-MMM-YY', 'DD-MMM-YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY', 'DD-MM-YYYY'], true, CLINIC_TIMEZONE);
  if (parsed.isValid()) return parsed.format('YYYY-MM-DD');

  const loose = moment.tz(trimmed, CLINIC_TIMEZONE);
  return loose.isValid() ? loose.format('YYYY-MM-DD') : null;
}

function computeAgeAndDob(ageValue, ageUnit, lastVisitStr) {
  const numericVal = Math.max(0, Number(ageValue) || 0);
  const unit = String(ageUnit || 'Y').toUpperCase();
  const baseDate = lastVisitStr
    ? moment.tz(lastVisitStr, 'YYYY-MM-DD', CLINIC_TIMEZONE)
    : moment.tz('2026-01-01', 'YYYY-MM-DD', CLINIC_TIMEZONE);

  if (unit === 'D') {
    return {
      age: 0,
      date_of_birth: baseDate.clone().subtract(numericVal, 'days').format('YYYY-MM-DD'),
    };
  }
  if (unit === 'M') {
    return {
      age: Math.min(150, Math.floor(numericVal / 12)),
      date_of_birth: baseDate.clone().subtract(numericVal, 'months').format('YYYY-MM-DD'),
    };
  }
  const safeYears = Math.min(150, numericVal);
  return {
    age: safeYears,
    date_of_birth: baseDate.clone().subtract(safeYears, 'years').format('YYYY-MM-DD'),
  };
}

function parsePatientRow(row, sequenceNumber, { clinicId = 31, registeredBy = 49, encryptFn = encrypt, hashPhoneFn = hashPhone } = {}) {
  if (!Array.isArray(row)) return null;

  const col0 = String(row[0] ?? '').trim();
  // Detect shifted rows (e.g., Row 177 omitted Col A numeric ID so Name(Age, Gender) sits in Col A)
  const isShifted = !/^\d+$/.test(col0) && /\([^)]+\)\s*$/.test(col0);
  const rawNameCell = String((isShifted ? row[0] : row[1]) ?? '').trim();
  const rawPhoneCell = String((isShifted ? row[1] : row[2]) ?? '').trim();
  const rawDateCell = (isShifted ? row[2] : row[3]) ?? '';

  if (!rawNameCell) return null;

  let cleanName = rawNameCell;
  let age = 0;
  let gender = 'other';
  let dateOfBirth = null;
  const previousVisitDate = parseVisitDate(rawDateCell);

  const nameMatch = /^(.*?)\((\d+)\s*([YMD])\s*,\s*([MFO])\)\s*$/i.exec(rawNameCell);
  if (nameMatch) {
    cleanName = normalizePatientName(nameMatch[1]).slice(0, 255);
    const genderCode = nameMatch[4].toUpperCase();
    gender = genderCode === 'M' ? 'male' : genderCode === 'F' ? 'female' : 'other';
    const computed = computeAgeAndDob(nameMatch[2], nameMatch[3], previousVisitDate);
    age = computed.age;
    dateOfBirth = computed.date_of_birth;
  } else {
    cleanName = normalizePatientName(rawNameCell).slice(0, 255);
  }

  const normalizedPhone = normalizePhone(rawPhoneCell);
  const phoneHash = hashPhoneFn(normalizedPhone);
  const encryptedName = encryptFn(cleanName);
  const encryptedPhone = normalizedPhone ? encryptFn(normalizedPhone) : null;

  return {
    clinic_id: clinicId,
    registered_by: registeredBy,
    doctor_id: null,
    patient_code: `P${clinicId}-H${String(sequenceNumber).padStart(4, '0')}`,
    name: encryptedName,
    plain_name: cleanName,
    age,
    gender,
    phone: encryptedPhone,
    plain_phone: normalizedPhone,
    phone_hash: phoneHash,
    date_of_birth: dateOfBirth,
    previous_visit_date: previousVisitDate,
    appointment_date: null,
    status: 'historical',
    visit_type: 'new',
    created_at: previousVisitDate ? `${previousVisitDate} 10:00:00` : null,
    is_shifted: isShifted,
  };
}

function parsePatientsSheet(xlsxPath, options = {}) {
  const rows = readSpreadsheetRows(xlsxPath);
  const patients = [];
  let shiftedCount = 0;
  let missingDateCount = 0;
  let unparsedCount = 0;

  let seq = 0;
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;
    seq += 1;
    const parsed = parsePatientRow(row, seq, options);
    if (!parsed) {
      unparsedCount += 1;
      continue;
    }
    if (parsed.is_shifted) shiftedCount += 1;
    if (!parsed.previous_visit_date) missingDateCount += 1;
    patients.push(parsed);
  }

  return {
    patients,
    totalDataRows: rows.length - 1,
    shiftedCount,
    missingDateCount,
    unparsedCount,
  };
}

function buildServicesSql(services, { clinicId = 31 } = {}) {
  const lines = [
    '-- ============================================================================',
    `-- Live Import: clinic_services (${services.length} rows) for clinic_id = ${clinicId}`,
    '-- Safe additive import: updates matching service names, inserts missing ones.',
    '-- "1st consultation" rows appear first so OPD fee auto-lookup picks them first.',
    '-- ============================================================================',
    'SET NAMES utf8mb4;',
    'START TRANSACTION;',
    '',
  ];

  for (const s of services) {
    lines.push(
      `UPDATE clinic_services SET doctor_id = ${s.doctor_id ?? 'NULL'}, category = ${sqlEscape(s.category)}, priority = ${sqlEscape(s.priority)}, default_price = ${s.default_price.toFixed(2)}, gst_percent = ${s.gst_percent.toFixed(2)}, is_active = 1 WHERE clinic_id = ${s.clinic_id} AND LOWER(TRIM(name)) = LOWER(${sqlEscape(s.name)});`
    );
    lines.push(
      `INSERT INTO clinic_services (clinic_id, doctor_id, name, category, priority, default_price, gst_percent, is_active) SELECT ${s.clinic_id}, ${s.doctor_id ?? 'NULL'}, ${sqlEscape(s.name)}, ${sqlEscape(s.category)}, ${sqlEscape(s.priority)}, ${s.default_price.toFixed(2)}, ${s.gst_percent.toFixed(2)}, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM clinic_services WHERE clinic_id = ${s.clinic_id} AND LOWER(TRIM(name)) = LOWER(${sqlEscape(s.name)}));`
    );
  }

  lines.push('', 'COMMIT;', '');
  return lines.join('\n');
}

function buildMedicinesSql(medicines, { clinicId = 31 } = {}) {
  const lines = [
    '-- ============================================================================',
    `-- Live Import: clinic_medicines (${medicines.length} rows) for clinic_id = ${clinicId}`,
    '-- Source: "Generic to brand" sheet (headers, A-Z dividers & placeholders excluded)',
    '-- Safe additive import: updates matching medicine names, inserts missing ones.',
    '-- ============================================================================',
    'SET NAMES utf8mb4;',
    'START TRANSACTION;',
    '',
  ];

  for (const m of medicines) {
    lines.push(
      `UPDATE clinic_medicines SET generic_name = ${sqlEscape(m.generic_name)}, is_active = 1 WHERE clinic_id = ${m.clinic_id} AND LOWER(TRIM(name)) = LOWER(${sqlEscape(m.name)});`
    );
    lines.push(
      `INSERT INTO clinic_medicines (clinic_id, user_id, name, generic_name, medicine_type, category, is_active) SELECT ${m.clinic_id}, ${m.user_id}, ${sqlEscape(m.name)}, ${sqlEscape(m.generic_name)}, ${sqlEscape(m.medicine_type)}, ${sqlEscape(m.category)}, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM clinic_medicines WHERE clinic_id = ${m.clinic_id} AND LOWER(TRIM(name)) = LOWER(${sqlEscape(m.name)}));`
    );
  }

  lines.push('', 'COMMIT;', '');
  return lines.join('\n');
}

function buildPatientsSql(patients, { clinicId = 31 } = {}) {
  const lines = [
    '-- ============================================================================',
    `-- Live Import: patients (${patients.length} historical rows) for clinic_id = ${clinicId}`,
    '-- Safe additive import: uses deterministic patient_code (P31-Hxxxx) with NOT EXISTS.',
    '-- Status is "historical" so Live Queue stays clean while Patient Records & Revisit work.',
    '-- ============================================================================',
    'SET NAMES utf8mb4;',
    'START TRANSACTION;',
    '',
  ];

  for (const p of patients) {
    const createdAtSql = p.created_at ? sqlEscape(p.created_at) : 'NOW()';
    lines.push(
      `INSERT INTO patients (name, age, gender, phone, clinic_id, doctor_id, status, visit_type, registered_by, date_of_birth, appointment_date, phone_hash, patient_code, previous_visit_date, created_at) SELECT ${sqlEscape(p.name)}, ${p.age}, ${sqlEscape(p.gender)}, ${sqlEscape(p.phone)}, ${p.clinic_id}, NULL, 'historical', 'new', ${p.registered_by ?? 'NULL'}, ${sqlEscape(p.date_of_birth)}, NULL, ${sqlEscape(p.phone_hash)}, ${sqlEscape(p.patient_code)}, ${sqlEscape(p.previous_visit_date)}, ${createdAtSql} FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM patients WHERE clinic_id = ${p.clinic_id} AND patient_code = ${sqlEscape(p.patient_code)});`
    );
  }

  lines.push('', 'COMMIT;', '');
  return lines.join('\n');
}

function parseCliArgs(argv) {
  const args = {
    clinicId: 31,
    adminId: 49,
    doctorAlokId: 49,
    doctorAnjaliId: 51,
    servicesPath: 'C:/Users/HITS/Downloads/appointment-services.csv',
    medicinesPath: 'C:/Users/HITS/Downloads/DAILY DATA sheet.xlsx',
    patientsPath: 'C:/Users/HITS/Downloads/patients.xlsx',
    outDir: path.resolve(__dirname, '../migrations/live_import'),
    dryRun: false,
  };

  for (const arg of argv) {
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg.startsWith('--clinic-id=')) args.clinicId = Number(arg.split('=')[1]);
    else if (arg.startsWith('--admin-id=')) args.adminId = Number(arg.split('=')[1]);
    else if (arg.startsWith('--doctor-alok=')) args.doctorAlokId = Number(arg.split('=')[1]);
    else if (arg.startsWith('--doctor-anjali=')) args.doctorAnjaliId = Number(arg.split('=')[1]);
    else if (arg.startsWith('--services=')) args.servicesPath = arg.slice('--services='.length);
    else if (arg.startsWith('--medicines=')) args.medicinesPath = arg.slice('--medicines='.length);
    else if (arg.startsWith('--patients=')) args.patientsPath = arg.slice('--patients='.length);
    else if (arg.startsWith('--out-dir=')) args.outDir = path.resolve(process.cwd(), arg.slice('--out-dir='.length));
  }
  return args;
}

function runGenerator(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);

  const servicesResult = parseServicesCsv(opts.servicesPath, {
    clinicId: opts.clinicId,
    doctorAlokId: opts.doctorAlokId,
    doctorAnjaliId: opts.doctorAnjaliId,
  });

  const medicinesResult = parseMedicinesSheet(opts.medicinesPath, {
    clinicId: opts.clinicId,
    userId: opts.adminId,
    sheetName: 'Generic to brand',
  });

  const patientsResult = parsePatientsSheet(opts.patientsPath, {
    clinicId: opts.clinicId,
    registeredBy: opts.adminId,
  });

  const summary = {
    clinicId: opts.clinicId,
    servicesCount: servicesResult.services.length,
    servicesSkipped: servicesResult.skippedRows,
    medicinesCount: medicinesResult.medicines.length,
    medicinesDuplicateBrandsMerged: medicinesResult.duplicateBrandsMerged,
    patientsCount: patientsResult.patients.length,
    patientsShiftedRowsFixed: patientsResult.shiftedCount,
    patientsMissingVisitDate: patientsResult.missingDateCount,
    dryRun: opts.dryRun,
  };

  if (opts.dryRun) {
    console.log('Dry-run summary:', summary);
    return summary;
  }

  fs.mkdirSync(opts.outDir, { recursive: true });
  const files = [
    {
      path: path.join(opts.outDir, '01_clinic_services.sql'),
      content: buildServicesSql(servicesResult.services, { clinicId: opts.clinicId }),
    },
    {
      path: path.join(opts.outDir, '02_clinic_medicines.sql'),
      content: buildMedicinesSql(medicinesResult.medicines, { clinicId: opts.clinicId }),
    },
    {
      path: path.join(opts.outDir, '03_patients.sql'),
      content: buildPatientsSql(patientsResult.patients, { clinicId: opts.clinicId }),
    },
  ];

  for (const f of files) {
    fs.writeFileSync(f.path, f.content, 'utf8');
  }

  console.log('Generated SQL files:', summary);
  return { ...summary, files: files.map((f) => f.path) };
}

if (require.main === module) {
  runGenerator();
}

module.exports = {
  sqlEscape,
  inferServiceCategory,
  parseServicesCsv,
  parseMedicinesSheet,
  parseVisitDate,
  computeAgeAndDob,
  parsePatientRow,
  parsePatientsSheet,
  buildServicesSql,
  buildMedicinesSql,
  buildPatientsSql,
  runGenerator,
};

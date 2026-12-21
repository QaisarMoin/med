'use strict';

const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { decrypt, encrypt } = require('../utils/encryption.util');
const { normalizePhone, hashPhone, normalizePatientName, stripNameSalutation } = require('../utils/patient.util');
const { parseCsvLine, readSpreadsheetRows } = require('./importGenericToBrand');
const { parsePatientRow, sqlEscape } = require('./generateLiveImportSql');

function levenshtein(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function loadExistingSqlPatients(sqlPath, clinicId = 31) {
  const text = fs.readFileSync(sqlPath, 'utf8');
  const lines = text.split(/\r?\n/).filter((l) => l.startsWith('INSERT INTO patients'));

  const personByKey = new Map(); // phoneHash|cleanKey -> record
  const personsByPhone = new Map(); // phoneHash -> record[]
  let maxCodeNum = 0;

  for (const line of lines) {
    const startIdx = line.indexOf('SELECT ');
    const endIdx = line.indexOf(' FROM DUAL');
    if (startIdx === -1 || endIdx === -1) continue;

    const vals = line
      .slice(startIdx + 7, endIdx)
      .split(',')
      .map((s) => s.trim().replace(/^'|'$/g, ''));

    const encName = vals[0];
    const age = Number(vals[1] || 0);
    const gender = vals[2] || 'other';
    const encPhone = vals[3] === 'NULL' ? null : vals[3];
    const dob = vals[9] === 'NULL' ? null : vals[9];
    const phoneHash = vals[11] === 'NULL' ? null : vals[11];
    const patientCode = vals[12];
    const prevDate = vals[13] === 'NULL' ? null : vals[13];

    const plainName = decrypt(encName);
    const cleanKey = stripNameSalutation(normalizePatientName(plainName));
    const codeMatch = new RegExp(`^P${clinicId}-H(\\d+)$`).exec(patientCode || '');
    if (codeMatch) {
      maxCodeNum = Math.max(maxCodeNum, Number(codeMatch[1]));
    }

    const key = `${phoneHash}|${cleanKey}`;
    let entry = personByKey.get(key);
    if (!entry) {
      entry = {
        patient_code: patientCode,
        cleanKey,
        plain_name: plainName,
        age,
        gender,
        date_of_birth: dob,
        phone_hash: phoneHash,
        dates: new Set(),
      };
      personByKey.set(key, entry);
      if (phoneHash) {
        if (!personsByPhone.has(phoneHash)) personsByPhone.set(phoneHash, []);
        personsByPhone.get(phoneHash).push(entry);
      }
    }
    if (prevDate) entry.dates.add(prevDate);
  }

  return { personByKey, personsByPhone, maxCodeNum, totalLines: lines.length };
}

function readCsvPatientRows(csvPath, { clinicId = 31, registeredBy = 49 } = {}) {
  const ext = path.extname(csvPath).toLowerCase();
  let rows;
  if (ext === '.csv') {
    const raw = fs.readFileSync(csvPath, 'utf8');
    rows = raw
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((l) => parseCsvLine(l));
  } else {
    rows = readSpreadsheetRows(csvPath);
  }

  const parsed = [];
  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    if (!Array.isArray(r) || r.every((c) => String(c ?? '').trim() === '')) continue;
    const item = parsePatientRow(r, i, { clinicId, registeredBy, encryptFn: encrypt, hashPhoneFn: hashPhone });
    if (item) {
      parsed.push({
        ...item,
        cleanKey: stripNameSalutation(normalizePatientName(item.plain_name)),
      });
    }
  }
  return parsed;
}

function generateIncrementalPatientsSql({
  baseSqlPath = path.resolve(__dirname, '../migrations/live_import/03_patients.sql'),
  csvPath = 'c:/Users/HITS/Downloads/patients 1.csv',
  outPath = path.resolve(__dirname, '../migrations/live_import/05_patients_incremental_2026_12_11.sql'),
  clinicId = 31,
  registeredBy = 49,
} = {}) {
  const { personByKey, personsByPhone, maxCodeNum } = loadExistingSqlPatients(baseSqlPath, clinicId);
  const incomingRows = readCsvPatientRows(csvPath, { clinicId, registeredBy });

  const sqlStatements = [];
  const stats = {
    incomingTotal: incomingRows.length,
    skippedExactSameVisit: 0,
    spellingFixUpdates: 0,
    revisitInserts: 0,
    newPatientInserts: 0,
  };

  let nextSeq = maxCodeNum;
  const newPersonByKey = new Map();

  for (const row of incomingRows) {
    const exactKey = `${row.phone_hash}|${row.cleanKey}`;
    let existing = personByKey.get(exactKey) || newPersonByKey.get(exactKey);

    // Check minor spelling correction (e.g. same phone + age + gender + edit distance <= 2)
    let spellingCorrected = false;
    if (!existing && row.phone_hash && personsByPhone.has(row.phone_hash)) {
      const samePhoneList = personsByPhone.get(row.phone_hash);
      const fuzzy = samePhoneList.find(
        (cand) =>
          cand.gender === row.gender &&
          Math.abs(Number(cand.age) - Number(row.age)) <= 1 &&
          levenshtein(cand.cleanKey, row.cleanKey) <= 2
      );
      if (fuzzy) {
        existing = fuzzy;
        spellingCorrected = true;
      }
    }

    if (existing) {
      if (spellingCorrected && normalizePatientName(existing.plain_name) !== row.plain_name) {
        sqlStatements.push(
          `UPDATE patients SET name = ${sqlEscape(row.name)} WHERE clinic_id = ${clinicId} AND patient_code = ${sqlEscape(existing.patient_code)} AND is_deleted = 0;`
        );
        existing.plain_name = row.plain_name;
        stats.spellingFixUpdates += 1;
      }

      if (row.previous_visit_date && existing.dates.has(row.previous_visit_date)) {
        stats.skippedExactSameVisit += 1;
        continue;
      }

      // Same patient with a NEW visit date -> reuse existing patient_code & mark visit_type='revisit'
      existing.dates.add(row.previous_visit_date);
      const dobToUse = existing.date_of_birth || row.date_of_birth;
      const createdAtSql = row.created_at ? sqlEscape(row.created_at) : 'NOW()';

      sqlStatements.push(
        `INSERT INTO patients (name, age, gender, phone, clinic_id, doctor_id, status, visit_type, registered_by, date_of_birth, appointment_date, phone_hash, patient_code, previous_visit_date, created_at) SELECT ${sqlEscape(row.name)}, ${row.age}, ${sqlEscape(row.gender)}, ${sqlEscape(row.phone)}, ${clinicId}, NULL, 'historical', 'revisit', ${registeredBy}, ${sqlEscape(dobToUse)}, NULL, ${sqlEscape(row.phone_hash)}, ${sqlEscape(existing.patient_code)}, ${sqlEscape(row.previous_visit_date)}, ${createdAtSql} FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM patients WHERE clinic_id = ${clinicId} AND patient_code = ${sqlEscape(existing.patient_code)} AND previous_visit_date = ${sqlEscape(row.previous_visit_date)} AND is_deleted = 0);`
      );
      stats.revisitInserts += 1;
    } else {
      // Brand-new patient (or distinct family member sharing an existing phone) -> assign new unique patient_code
      nextSeq += 1;
      const newCode = `P${clinicId}-H${String(nextSeq).padStart(4, '0')}`;
      const createdAtSql = row.created_at ? sqlEscape(row.created_at) : 'NOW()';

      const newEntry = {
        patient_code: newCode,
        cleanKey: row.cleanKey,
        plain_name: row.plain_name,
        age: row.age,
        gender: row.gender,
        date_of_birth: row.date_of_birth,
        phone_hash: row.phone_hash,
        dates: new Set(row.previous_visit_date ? [row.previous_visit_date] : []),
      };
      newPersonByKey.set(exactKey, newEntry);
      if (row.phone_hash) {
        if (!personsByPhone.has(row.phone_hash)) personsByPhone.set(row.phone_hash, []);
        personsByPhone.get(row.phone_hash).push(newEntry);
      }

      sqlStatements.push(
        `INSERT INTO patients (name, age, gender, phone, clinic_id, doctor_id, status, visit_type, registered_by, date_of_birth, appointment_date, phone_hash, patient_code, previous_visit_date, created_at) SELECT ${sqlEscape(row.name)}, ${row.age}, ${sqlEscape(row.gender)}, ${sqlEscape(row.phone)}, ${clinicId}, NULL, 'historical', 'new', ${registeredBy}, ${sqlEscape(row.date_of_birth)}, NULL, ${sqlEscape(row.phone_hash)}, ${sqlEscape(newCode)}, ${sqlEscape(row.previous_visit_date)}, ${createdAtSql} FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM patients WHERE clinic_id = ${clinicId} AND patient_code = ${sqlEscape(newCode)} AND is_deleted = 0);`
      );
      stats.newPatientInserts += 1;
    }
  }

  const header = [
    '-- ============================================================================',
    `-- Incremental Live Import: patients for clinic_id = ${clinicId} (Dr. Alok, registered_by = ${registeredBy})`,
    `-- Incoming CSV rows: ${stats.incomingTotal}`,
    `-- Skipped exact duplicates (already imported): ${stats.skippedExactSameVisit}`,
    `-- Spelling updates on existing patient_code: ${stats.spellingFixUpdates}`,
    `-- Revisit inserts (existing patient_code + new visit date): ${stats.revisitInserts}`,
    `-- Brand-new patients (new unique P31-Hxxxx code, incl. family sharing phone): ${stats.newPatientInserts}`,
    '-- Safe additive SQL with NOT EXISTS guards inside a transaction.',
    '-- ============================================================================',
    'SET NAMES utf8mb4;',
    'START TRANSACTION;',
    '',
  ];

  const finalSql = [...header, ...sqlStatements, '', 'COMMIT;', ''].join('\n');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, finalSql, 'utf8');

  return { outPath, stats, lastCode: `P${clinicId}-H${String(nextSeq).padStart(4, '0')}` };
}

if (require.main === module) {
  const result = generateIncrementalPatientsSql();
  console.log('Incremental SQL generated:', result);
}

module.exports = {
  generateIncrementalPatientsSql,
};

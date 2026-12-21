const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

/**
 * Parses a single CSV line handling double-quoted cells and escaped quotes.
 */
function parseCsvLine(line, delimiter = ',') {
  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

/**
 * Minimal ZIP entry reader (pure Node + zlib) for reading xl/sharedStrings.xml & sheet XML
 * without requiring third-party spreadsheet dependencies.
 * Reads via Central Directory (EOCD) so XLSX files with data-descriptor flags (0x08) parse reliably.
 */
function readZipEntries(buffer) {
  const entries = new Map();
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset !== -1) {
    const cdSize = buffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
    let pos = cdOffset;
    while (pos < cdOffset + cdSize && pos + 46 <= buffer.length) {
      if (buffer.readUInt32LE(pos) !== 0x02014b50) break;
      const compression = buffer.readUInt16LE(pos + 10);
      const compressedSize = buffer.readUInt32LE(pos + 20);
      const nameLen = buffer.readUInt16LE(pos + 28);
      const extraLen = buffer.readUInt16LE(pos + 30);
      const commentLen = buffer.readUInt16LE(pos + 32);
      const localHeaderOffset = buffer.readUInt32LE(pos + 42);
      const fileName = buffer.slice(pos + 46, pos + 46 + nameLen).toString('utf8');

      if (localHeaderOffset + 30 <= buffer.length) {
        const lNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
        const lExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
        const compressedData = buffer.slice(dataStart, dataStart + compressedSize);
        const content = compression === 8 ? zlib.inflateRawSync(compressedData) : compressedData;
        entries.set(fileName, content);
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  let offset = 0;
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) break;
    const flags = buffer.readUInt16LE(offset + 6);
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const fileName = buffer.slice(nameStart, nameStart + nameLen).toString('utf8');

    if ((flags & 0x0008) !== 0 && compressedSize === 0) break;

    const compressedData = buffer.slice(dataStart, dataStart + compressedSize);
    const content = compression === 8 ? zlib.inflateRawSync(compressedData) : compressedData;
    entries.set(fileName, content);
    offset = dataStart + compressedSize;
  }
  return entries;
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function colRefToIndex(ref) {
  const match = /^([A-Z]+)\d+$/i.exec(ref || '');
  if (!match) return -1;
  const letters = match[1].toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function resolveSheetXmlKey(entries, sheetName = null) {
  if (sheetName && entries.has('xl/workbook.xml') && entries.has('xl/_rels/workbook.xml.rels')) {
    const wbXml = entries.get('xl/workbook.xml').toString('utf8');
    const relsXml = entries.get('xl/_rels/workbook.xml.rels').toString('utf8');
    const ridToTarget = new Map();
    const relRe = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
    let relMatch;
    while ((relMatch = relRe.exec(relsXml)) !== null) {
      ridToTarget.set(relMatch[1], relMatch[2]);
    }
    const targetLower = String(sheetName).trim().toLowerCase();
    const sheetRe = /<sheet\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g;
    let sheetMatch;
    while ((sheetMatch = sheetRe.exec(wbXml)) !== null) {
      if (decodeXmlEntities(sheetMatch[1]).trim().toLowerCase() === targetLower) {
        const rawTarget = ridToTarget.get(sheetMatch[2]);
        if (rawTarget) {
          const normalized = rawTarget.startsWith('/')
            ? rawTarget.slice(1)
            : (rawTarget.startsWith('xl/') ? rawTarget : `xl/${rawTarget}`);
          if (entries.has(normalized)) return normalized;
        }
      }
    }
    throw new Error(`Worksheet "${sheetName}" not found inside XLSX file.`);
  }

  return entries.has('xl/worksheets/sheet1.xml')
    ? 'xl/worksheets/sheet1.xml'
    : Array.from(entries.keys()).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
}

function parseXlsxFallback(filePath, sheetName = null) {
  const buf = fs.readFileSync(filePath);
  const entries = readZipEntries(buf);
  const sharedStrings = [];
  const ssBuf = entries.get('xl/sharedStrings.xml');
  if (ssBuf) {
    const ssXml = ssBuf.toString('utf8');
    const siMatches = ssXml.match(/<si[\s>][\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const textParts = [];
      const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      let m;
      while ((m = tRegex.exec(si)) !== null) {
        textParts.push(decodeXmlEntities(m[1]));
      }
      sharedStrings.push(textParts.join(''));
    }
  }

  const sheetKey = resolveSheetXmlKey(entries, sheetName);

  if (!sheetKey) {
    throw new Error('Could not locate worksheet XML inside XLSX file.');
  }

  const sheetXml = entries.get(sheetKey).toString('utf8');
  const rows = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowCells = [];
    // Handle both self-closing (<c r="D1" s="54"/>) and content (<c ...>...</c>) XML cells
    const cellRegex = /<c\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
      const attrs = cellMatch[1] || '';
      const body = cellMatch[2] || '';
      if (!body) continue;
      const refMatch = /\br="([^"]+)"/.exec(attrs);
      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : rowCells.length;
      if (colIdx < 0) continue;

      let value = '';
      if (typeMatch && typeMatch[1] === 'inlineStr') {
        const tMatch = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(body);
        value = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(body);
        if (vMatch) {
          if (typeMatch && typeMatch[1] === 's') {
            value = sharedStrings[Number(vMatch[1])] ?? '';
          } else {
            value = decodeXmlEntities(vMatch[1]);
          }
        }
      }
      rowCells[colIdx] = value;
    }
    rows.push(rowCells);
  }
  return rows;
}

/**
 * Reads spreadsheet rows from CSV/TSV or Excel (.xlsx/.xls) files.
 */
function readSpreadsheetRows(filePath, sheetName = null) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.csv' || ext === '.tsv') {
    const raw = fs.readFileSync(filePath, 'utf8');
    const delimiter = ext === '.tsv' ? '\t' : ',';
    return raw
      .split(/\r?\n/)
      .filter((line) => line.length > 0)
      .map((line) => parseCsvLine(line, delimiter));
  }

  try {
    // Use `xlsx` if installed in environment
    // eslint-disable-next-line global-require, import/no-unresolved
    const XLSX = require('xlsx');
    const wb = XLSX.readFile(filePath);
    const resolvedName = sheetName
      ? wb.SheetNames.find((n) => n.trim().toLowerCase() === String(sheetName).trim().toLowerCase())
      : wb.SheetNames[0];
    if (!resolvedName) {
      throw new Error(`Worksheet "${sheetName}" not found inside XLSX file.`);
    }
    const sheet = wb.Sheets[resolvedName];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  } catch (err) {
    if (ext === '.xlsx') {
      return parseXlsxFallback(filePath, sheetName);
    }
    throw new Error(
      `Cannot read "${ext}" file without the "xlsx" package installed. Install it ("npm install xlsx") or convert to .xlsx / .csv. (${err.message})`
    );
  }
}

function isPlaceholderMedicineCell(val) {
  return /^(column\s*\d+(?:\s+\d+)?|brands?\s*name)$/i.test(String(val || '').trim());
}

/**
 * Transforms raw rows ("Generic to brand" layout):
 * - Column B (index 1): generic_name (rows with empty Col B, alphabet section headers, or header rows are skipped)
 * - Columns C onward (index >= 2): brand names (one clinic_medicines entry per brand)
 * - When options.includeGenericOnly is true and Col C+ has no brands, uses name = generic_name.
 */
function extractGenericBrandEntries(rows = [], options = {}) {
  const { includeGenericOnly = false } = options || {};
  const entries = [];
  const seenPairs = new Set();
  let skippedEmptyGeneric = 0;

  rows.forEach((row, idx) => {
    if (!Array.isArray(row)) return;
    const genericName = String(row[1] ?? '').trim().slice(0, 255);
    if (!genericName) {
      skippedEmptyGeneric += 1;
      return;
    }

    // Skip spreadsheet header rows, single-letter alphabet section headers (B..Z, F), and Excel table Column placeholders
    if (
      /^[A-Za-z]$/.test(genericName) ||
      isPlaceholderMedicineCell(genericName) ||
      (idx === 0 && /^(generic|generic[\s_]*name|salt|composition)/i.test(genericName))
    ) {
      return;
    }

    let addedBrand = false;
    for (let c = 2; c < row.length; c += 1) {
      const brandName = String(row[c] ?? '').trim().slice(0, 255);
      if (!brandName || isPlaceholderMedicineCell(brandName)) continue;
      addedBrand = true;
      const dedupeKey = `${genericName.toLowerCase()}::${brandName.toLowerCase()}`;
      if (seenPairs.has(dedupeKey)) continue;
      seenPairs.add(dedupeKey);
      entries.push({ generic_name: genericName, name: brandName });
    }

    if (includeGenericOnly && !addedBrand) {
      const dedupeKey = `${genericName.toLowerCase()}::${genericName.toLowerCase()}`;
      if (!seenPairs.has(dedupeKey)) {
        seenPairs.add(dedupeKey);
        entries.push({ generic_name: genericName, name: genericName });
      }
    }
  });

  return {
    entries,
    totalRows: rows.length,
    skippedEmptyGeneric,
  };
}

/**
 * Upserts parsed entries into `clinic_medicines`.
 * Leaves medicine_type, strength, category, and manufacturer at DB defaults.
 */
async function importEntriesToClinic(queryFn, { clinicId, userId, entries, dryRun = false }) {
  let inserted = 0;
  let updated = 0;

  for (const item of entries) {
    const existing = await queryFn(
      'SELECT id, generic_name FROM clinic_medicines WHERE clinic_id = ? AND name = ? LIMIT 1',
      [clinicId, item.name]
    );
    if (existing.length > 0) {
      updated += 1;
      if (!dryRun) {
        await queryFn(
          'UPDATE clinic_medicines SET generic_name = ?, is_active = 1 WHERE id = ?',
          [item.generic_name, existing[0].id]
        );
      }
    } else {
      inserted += 1;
      if (!dryRun) {
        await queryFn(
          'INSERT INTO clinic_medicines (clinic_id, user_id, name, generic_name, is_active) VALUES (?, ?, ?, ?, 1)',
          [clinicId, userId, item.name, item.generic_name]
        );
      }
    }
  }

  return { inserted, updated, totalProcessed: entries.length };
}

function parseCliArgs(argv) {
  const args = { filePath: null, clinicId: 1, userId: null, dryRun: false };
  for (const arg of argv) {
    if (arg === '--dry-run') {
      args.dryRun = true;
    } else if (arg.startsWith('--clinic-id=')) {
      args.clinicId = Number(arg.split('=')[1]);
    } else if (arg.startsWith('--user-id=')) {
      args.userId = Number(arg.split('=')[1]);
    } else if (!arg.startsWith('--') && !args.filePath) {
      args.filePath = arg;
    }
  }
  return args;
}

async function runImport(argv = process.argv.slice(2)) {
  const { filePath, clinicId, userId: argUserId, dryRun } = parseCliArgs(argv);
  if (!filePath) {
    throw new Error('Usage: node scripts/importGenericToBrand.js <path-to-xlsx-or-csv> [--clinic-id=1] [--user-id=1] [--dry-run]');
  }
  const absPath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Import file not found: ${absPath}`);
  }

  const rows = readSpreadsheetRows(absPath);
  const { entries, totalRows, skippedEmptyGeneric } = extractGenericBrandEntries(rows);
  console.log(`Parsed ${totalRows} rows -> ${entries.length} brand mappings (skipped ${skippedEmptyGeneric} empty generic rows).`);

  if (dryRun) {
    console.log('Dry-run enabled; no database writes executed.');
    return { totalRows, skippedEmptyGeneric, inserted: 0, updated: 0, totalProcessed: entries.length, dryRun: true };
  }

  const mysql = require('mysql2/promise');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'dilkeris_medbrainix',
  });

  try {
    const queryFn = async (sql, params) => {
      const [result] = await connection.query(sql, params);
      return result;
    };

    let resolvedUserId = argUserId;
    if (!resolvedUserId) {
      const admins = await queryFn(
        "SELECT id FROM users WHERE clinic_id = ? ORDER BY FIELD(role, 'admin', 'doctor', 'receptionist'), id ASC LIMIT 1",
        [clinicId]
      );
      if (admins.length === 0) {
        throw new Error(`No user found for clinic_id=${clinicId}. Pass --user-id=<id> explicitly.`);
      }
      resolvedUserId = admins[0].id;
    }

    const summary = await importEntriesToClinic(queryFn, {
      clinicId,
      userId: resolvedUserId,
      entries,
      dryRun: false,
    });
    console.log(`Import finished: ${summary.inserted} inserted, ${summary.updated} updated.`);
    return { totalRows, skippedEmptyGeneric, ...summary, dryRun: false };
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  runImport().catch((err) => {
    console.error('Import failed:', err.message);
    process.exit(1);
  });
}

module.exports = {
  parseCsvLine,
  readSpreadsheetRows,
  extractGenericBrandEntries,
  importEntriesToClinic,
  runImport,
};

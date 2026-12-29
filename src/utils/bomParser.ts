import * as XLSX from 'xlsx';
import type { BomLineItem } from '../types/quote';

export interface ParsedWorkbook {
  sheetNames: string[];
  sheets: Record<string, unknown[][]>;
}

export interface ColumnMapping {
  level: number | null;
  refDes: number | null;
  mpn: number | null;
  manufacturer: number | null;
  description: number | null;
  packageFootprint: number | null;
  qty: number | null;
  dnp: number | null;
}

const HEADER_KEYWORDS: Record<keyof ColumnMapping, RegExp[]> = {
  level: [/^lvl$/i, /^level$/i, /bom\s*level/i, /^item\s*level/i, /^depth$/i],
  refDes: [/ref\s*des/i, /^designator/i, /^ref$/i, /reference/i, /^location/i, /^crd$/i],
  mpn: [/^mpn$/i, /mfr\s*p\/?n/i, /mfg\s*p\/?n/i, /manufacturer\s*part/i, /part\s*(number|no|#)/i, /^p\/?n$/i],
  manufacturer: [/^mfr$/i, /^mfg$/i, /manufacturer/i, /^brand$/i, /^vendor$/i, /^supplier$/i],
  description: [/^desc/i, /description/i, /part\s*desc/i, /title/i, /comment/i, /^value$/i],
  packageFootprint: [/package/i, /footprint/i, /^case$/i, /mounting/i, /pkg/i, /size/i, /type/i],
  qty: [/^qty$/i, /quantity/i, /^count$/i, /qty\s*per/i, /ext\s*qty/i, /^ea$/i],
  dnp: [/\bdnp\b/i, /\bdni\b/i, /do\s*not\s*(pop|install|place)/i, /^status$/i, /\bnotes?\b/i, /remarks?/i, /comments?/i, /\bfit\b/i],
};

export function parseWorkbookBuffer(buffer: ArrayBuffer): ParsedWorkbook {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheets: Record<string, unknown[][]> = {};
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', blankrows: false });
    sheets[name] = rows;
  }
  return {
    sheetNames: wb.SheetNames,
    sheets,
  };
}

export function detectHeaderRow(rows: unknown[][]): number {
  const maxScan = Math.min(rows.length, 25);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map((c) => String(c ?? '').trim()).filter(Boolean);
    if (cells.length < 2) continue;

    let score = 0;
    const matchedFields = new Set<keyof ColumnMapping>();
    for (const raw of row) {
      const txt = String(raw ?? '').trim();
      if (!txt) continue;
      for (const [field, regexes] of Object.entries(HEADER_KEYWORDS) as Array<
        [keyof ColumnMapping, RegExp[]]
      >) {
        if (matchedFields.has(field)) continue;
        if (regexes.some((rx) => rx.test(txt))) {
          score += field === 'mpn' || field === 'description' || field === 'qty' || field === 'refDes' ? 3 : 2;
          matchedFields.add(field);
        }
      }
    }
    // Slight bonus for wider rows resembling table headers
    if (cells.length >= 4) score += 1;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function autoMapColumns(headerRow: unknown[]): ColumnMapping {
  const mapping: ColumnMapping = {
    level: null,
    refDes: null,
    mpn: null,
    manufacturer: null,
    description: null,
    packageFootprint: null,
    qty: null,
    dnp: null,
  };
  const usedCols = new Set<number>();

  // Priority pass for stronger semantic matches
  const priorityOrder: Array<keyof ColumnMapping> = [
    'level',
    'refDes',
    'mpn',
    'manufacturer',
    'description',
    'qty',
    'packageFootprint',
    'dnp',
  ];

  for (const field of priorityOrder) {
    const patterns = HEADER_KEYWORDS[field];
    for (const rx of patterns) {
      const idx = headerRow.findIndex(
        (c, colIdx) => !usedCols.has(colIdx) && rx.test(String(c ?? '').trim())
      );
      if (idx !== -1) {
        mapping[field] = idx;
        usedCols.add(idx);
        break;
      }
    }
  }
  return mapping;
}

export function countRefDesignators(refDes: string): number {
  const cleaned = refDes.trim();
  if (!cleaned) return 0;
  const tokens = cleaned.split(/[,;\s]+/).filter(Boolean);
  let total = 0;

  for (const tok of tokens) {
    // Match ranges like R1-R18 or C1..C4
    const rangeMatch = tok.match(/^([A-Za-z]+)(\d+)\s*(?:-|\.\.)\s*(?:([A-Za-z]+))?(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[2], 10);
      const end = parseInt(rangeMatch[4], 10);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start < 2000) {
        total += end - start + 1;
        continue;
      }
    }
    if (/^[A-Za-z]+\d+[A-Za-z0-9]*$/.test(tok)) {
      total += 1;
    }
  }
  return total;
}

export function parseBomQty(rawVal: unknown, refDes: string): { qty: number; isAsRequired: boolean; rawQty: string } {
  const rawQty = String(rawVal ?? '').trim();
  const upper = rawQty.toUpperCase();

  if (
    upper === 'AR' ||
    upper === 'A/R' ||
    upper === 'AS REQ' ||
    upper === 'AS REQUIRED' ||
    upper === 'A.R.' ||
    upper.includes('AS REQ')
  ) {
    return { qty: 0, isAsRequired: true, rawQty: rawQty || 'AR' };
  }

  // Strip commas / trailing units like "ea", "pcs"
  const numMatch = rawQty.replace(/,/g, '').match(/^-?\d+(?:\.\d+)?/);
  if (numMatch) {
    const num = parseFloat(numMatch[0]);
    if (Number.isFinite(num) && num >= 0) {
      return { qty: num, isAsRequired: false, rawQty };
    }
  }

  const refCount = countRefDesignators(refDes);
  if (refCount > 0) {
    return { qty: refCount, isAsRequired: false, rawQty: rawQty || String(refCount) };
  }
  return { qty: 0, isAsRequired: false, rawQty };
}

export function inferAssemblyGroup(levelStr: string, refDes: string, description: string, rawCellIndent: number): string {
  const lvl = levelStr.trim();
  const descUpper = description.toUpperCase();
  const refUpper = refDes.toUpperCase();

  if (lvl === '0') return 'Box / Enclosure';
  if (lvl === '1' || lvl === '1.0') {
    if (/\b(R|C|U|Q|D|CR|FB|L|Y|X|TP|J|P|SW|K)\d/i.test(refUpper) && !/\b(BOX|ENCL|CAB|HARN|SCR|STANDOFF|LOCTITE|THERMAL|GREASE|LABEL|PCB)\b/i.test(descUpper)) {
      return 'PCBA';
    }
    if (/\b(CABLE|HARNESS|WIRE)\b/i.test(descUpper)) return 'Cable / Harness';
    if (/\b(PCB|PCBA|PWA|CCA|BARE BOARD)\b/i.test(descUpper)) return 'PCBA';
    return 'A-Level';
  }
  if (/^2(\.|$)/.test(lvl) || lvl.startsWith('1.1') || rawCellIndent >= 2) {
    return 'PCBA';
  }
  if (lvl.startsWith('1.')) {
    return 'B-Level';
  }
  if (/\b(ENCLOSURE|CHASSIS|BRACKET|STANDOFF|SCREW|NUT|WASHER|RIVET|DIN RAIL|PANEL|HEATSINK)\b/i.test(descUpper)) {
    return 'Box / Enclosure';
  }
  if (/\b(CABLE|HARNESS|RIBBON)\b/i.test(descUpper)) {
    return 'Cable / Harness';
  }
  return 'PCBA';
}

function getLeadingSpaces(val: unknown): number {
  const s = String(val ?? '');
  const m = s.match(/^(\s+)/);
  return m ? Math.floor(m[1].length / 2) : 0;
}

export function extractRawBomItems(
  rows: unknown[][],
  headerRowIdx: number,
  mapping: ColumnMapping
): Omit<
  BomLineItem,
  | 'category'
  | 'thRouting'
  | 'pinCount'
  | 'xrayFlag'
  | 'finePitchFlag'
  | 'handSolderSmtFlag'
  | 'milSpecPrepFlag'
  | 'suggestedMechOpId'
  | 'confidence'
  | 'source'
  | 'rememberMpn'
>[] {
  const items: Omit<
    BomLineItem,
    | 'category'
    | 'thRouting'
    | 'pinCount'
    | 'xrayFlag'
    | 'finePitchFlag'
    | 'handSolderSmtFlag'
    | 'milSpecPrepFlag'
    | 'suggestedMechOpId'
    | 'confidence'
    | 'source'
    | 'rememberMpn'
  >[] = [];

  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const getCell = (col: number | null) => (col !== null && col < row.length ? row[col] : '');
    const rawLevel = getCell(mapping.level);
    const rawRef = String(getCell(mapping.refDes) ?? '').trim();
    const rawMpn = String(getCell(mapping.mpn) ?? '').trim();
    const rawMfr = String(getCell(mapping.manufacturer) ?? '').trim();
    const rawDesc = String(getCell(mapping.description) ?? '').trim();
    const rawPkg = String(getCell(mapping.packageFootprint) ?? '').trim();
    const rawQtyCell = getCell(mapping.qty);
    const rawDnp = String(getCell(mapping.dnp) ?? '').trim();

    // Skip blank / separator lines
    if (!rawMpn && !rawDesc && !rawRef) continue;

    const levelStr = String(rawLevel ?? '').trim();
    const indent = Math.max(
      getLeadingSpaces(rawLevel),
      getLeadingSpaces(getCell(mapping.mpn)),
      getLeadingSpaces(getCell(mapping.description))
    );
    const { qty, isAsRequired, rawQty } = parseBomQty(rawQtyCell, rawRef);
    const assemblyGroup = inferAssemblyGroup(levelStr, rawRef, rawDesc, indent);

    items.push({
      id: `bom_${i}_${Math.random().toString(36).slice(2, 6)}`,
      rowNumber: i + 1,
      level: levelStr,
      assemblyGroup,
      refDes: rawRef,
      mpn: rawMpn,
      manufacturer: rawMfr,
      description: rawDesc,
      packageFootprint: rawPkg,
      rawQty,
      qtyPerAssembly: qty,
      isAsRequired,
      dnpRaw: rawDnp,
    });
  }

  return items;
}

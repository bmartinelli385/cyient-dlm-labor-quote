import * as XLSX from 'xlsx';
import type {
  BomAlternate,
  BomColumnField,
  BomColumnMapping,
  BomLineItem,
  CustomerBomTemplate,
} from '../types/quote';

export interface ParsedWorkbook {
  sheetNames: string[];
  sheets: Record<string, unknown[][]>;
}

export type ColumnMapping = BomColumnMapping;

export type RawBomItem = Omit<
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
> & {
  isParentAssembly?: boolean;
};

const HEADER_KEYWORDS: Record<keyof ColumnMapping, RegExp[]> = {
  mpn: [
    /^mpn$/i,
    /manufacturers\.mfr\.?\s*part\s*number/i,
    /^manufacturer\s*pn$/i,
    /mfr\.?\s*p\/?n/i,
    /mfg\.?\s*p\/?n/i,
    /manufacturer\.?\s*p(art)?\.?\s*\/?\s*(n|num|no|#)/i,
  ],
  manufacturer: [
    /^mfr$/i,
    /^mfg$/i,
    /manufacturers\.mfr\.?\s*name/i,
    /^manufacturer(\s*name)?$/i,
    /^brand$/i,
    /^vendor$/i,
    /^supplier$/i,
  ],
  findNumber: [
    /bom\.?find/i,
    /^find\s*(#|no|num|number)?$/i,
    /^fn$/i,
    /bom\s*item\s*(number|no|#)/i,
    /^item\s*(number|no|#)$/i,
    /^find\s*no/i,
    /^code\s*(#|no|number)?$/i,
    /^line\s*(#|no|number)?$/i,
  ],
  customerPartNumber: [
    /customer\s*p(art)?\.?\s*\/?\s*(n|no|num|#)/i,
    /^cpn$/i,
    /^cust\.?\s*p\/?n/i,
    /^component$/i,
    /^number$/i,
    /^part\s*(number|no|#)$/i,
    /^p\/?n$/i,
    /^material$/i,
    /^item$/i,
  ],
  refDes: [
    /bom\.?ref\s*des/i,
    /sub\s*item\s*location/i,
    /ref\s*des/i,
    /^designator/i,
    /^ref$/i,
    /^reference(\s*des)?/i,
    /^location$/i,
    /^crd$/i,
  ],
  subQty: [/sub\s*item\s*qty/i, /sub\s*item\s*quantity/i, /^sub\s*qty$/i],
  qty: [
    /bom\.?qty/i,
    /component\s*quantity/i,
    /^qty$/i,
    /quantity/i,
    /^count$/i,
    /qty\s*per/i,
    /ext\s*qty/i,
  ],
  uom: [/bom\.?um$/i, /^uom$/i, /^um$/i, /unit\s*of\s*measure/i, /^units?$/i],
  partType: [
    /^part\s*type$/i,
    /bom\.?item\s*type/i,
    /^item\s*type$/i,
    /^commodity$/i,
    /^category$/i,
  ],
  description: [
    /component\s*description/i,
    /^description$/i,
    /bom\.?description/i,
    /part\s*desc/i,
    /^desc/i,
    /^value$/i,
  ],
  packageFootprint: [/package/i, /footprint/i, /^case$/i, /mounting/i, /pkg/i, /^size$/i],
  dnp: [
    /bom\.?notes/i,
    /\bdnp\b/i,
    /\bdni\b/i,
    /do\s*not\s*(pop|install|place)/i,
    /^status$/i,
    /\bnotes?\b/i,
    /remarks?/i,
    /comments?/i,
  ],
  level: [/bom\s*level/i, /^level$/i, /^lvl$/i, /^depth$/i],
};

const PRIORITY_ORDER: Array<keyof ColumnMapping> = [
  'mpn',
  'manufacturer',
  'findNumber',
  'customerPartNumber',
  'refDes',
  'subQty',
  'qty',
  'uom',
  'partType',
  'description',
  'packageFootprint',
  'dnp',
  'level',
];

const PLACEHOLDER_CPN_RX = /^(NOT\s*INSTALLED|NOT\s*POPULATED|DNP|DNI|DNL|OMIT|NONE|N\/A)$/i;
const ALT_FOR_RX = /ALTERNATE\s+FOR\b.*?\bPART\s*NUMBER\s+([A-Z0-9._/-]+)/i;
const INACTIVE_STATUS_RX = /\b(DISCONTINUED|TRANSFERRED|OBSOLETE|EOL|NRND|INACTIVE)\b/i;

function normalizeKeyPart(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function parseWorkbookBuffer(buffer: ArrayBuffer): ParsedWorkbook {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheets: Record<string, unknown[][]> = {};
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });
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
      for (const field of PRIORITY_ORDER) {
        if (matchedFields.has(field)) continue;
        if (HEADER_KEYWORDS[field].some((rx) => rx.test(txt))) {
          const weight =
            field === 'mpn' ||
            field === 'customerPartNumber' ||
            field === 'description' ||
            field === 'qty' ||
            field === 'refDes' ||
            field === 'findNumber'
              ? 3
              : 2;
          score += weight;
          matchedFields.add(field);
        }
      }
    }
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
    findNumber: null,
    customerPartNumber: null,
    partType: null,
    refDes: null,
    mpn: null,
    manufacturer: null,
    description: null,
    packageFootprint: null,
    qty: null,
    subQty: null,
    uom: null,
    dnp: null,
  };
  const usedCols = new Set<number>();

  for (const field of PRIORITY_ORDER) {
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

export function parseRefDesTokens(rawRef: string): string[] {
  const cleaned = rawRef.trim();
  if (!cleaned) return [];
  // Normalize range dashes flanked by spaces like "R511 - R566" -> keep as individual or token
  return cleaned
    .split(/[,;\r\n\t]+|\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function countRefDesignators(refDes: string): number {
  const tokens = parseRefDesTokens(refDes);
  let total = 0;

  for (const tok of tokens) {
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

export function parseBomQty(
  rawVal: unknown,
  refDes: string
): { qty: number; isAsRequired: boolean; rawQty: string } {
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

function statusSortRank(status?: string): number {
  if (!status) return 1;
  if (INACTIVE_STATUS_RX.test(status)) return 4;
  if (/PREFERRED/i.test(status)) return 0;
  if (/ALTERNATE/i.test(status)) return 2;
  return 1;
}

export function dedupeAndSortAlternates(entries: BomAlternate[]): BomAlternate[] {
  const seen = new Map<string, BomAlternate>();
  for (const e of entries) {
    const mfr = e.manufacturer.trim();
    const mpn = e.mpn.trim();
    if (!mfr && !mpn) continue;
    const key = `${normalizeKeyPart(mfr)}::${normalizeKeyPart(mpn)}::${normalizeKeyPart(e.customerPartNumber ?? '')}`;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, {
        manufacturer: mfr,
        mpn,
        ...(e.customerPartNumber ? { customerPartNumber: e.customerPartNumber } : {}),
        ...(e.status ? { status: e.status } : {}),
        ...(e.notes ? { notes: e.notes } : {}),
      });
    } else if (!existing.status && e.status) {
      existing.status = e.status;
    } else if (!existing.notes && e.notes) {
      existing.notes = e.notes;
    }
  }
  return [...seen.values()].sort((a, b) => statusSortRank(a.status) - statusSortRank(b.status));
}

export function parseManufacturerAndMpns(
  rawMfr: string,
  rawMpn: string,
  preferredStatus?: string
): BomAlternate[] {
  const mfrClean = rawMfr.trim();
  const statusClean = preferredStatus?.trim() || undefined;
  const mpnLines = rawMpn
    .split(/\r?\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (mpnLines.length === 0) {
    if (mfrClean) {
      return [{ manufacturer: mfrClean, mpn: '', status: statusClean }];
    }
    return [];
  }

  const parsed: BomAlternate[] = [];
  for (const rawLine of mpnLines) {
    let line = rawLine;
    let status = statusClean;

    // Extract trailing parenthetical annotation e.g. "(DISCONTINUED)", "(TRANSFERRED)", "(SPEC)"
    const parenMatch = line.match(/\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      const note = parenMatch[1].trim();
      line = line.slice(0, parenMatch.index).trim();
      if (!status) {
        status = note;
      } else if (!status.toUpperCase().includes(note.toUpperCase())) {
        status = `${status}; ${note}`;
      }
    }

    let manufacturer = mfrClean;
    let mpn = line;
    if (!manufacturer) {
      const splitMatch = line.match(/^([A-Za-z0-9 &.,/]+?)\s+-\s+(.+)$/);
      if (splitMatch) {
        manufacturer = splitMatch[1].trim();
        mpn = splitMatch[2].trim();
      }
    }
    if (manufacturer || mpn) {
      parsed.push({ manufacturer, mpn, status });
    }
  }

  return dedupeAndSortAlternates(parsed);
}

export function inferAssemblyGroup(
  levelStr: string,
  refDes: string,
  description: string,
  rawCellIndent: number
): string {
  const lvl = levelStr.trim();
  const descUpper = description.toUpperCase();
  const refUpper = refDes.toUpperCase();

  if (lvl === '0') return 'Box / Enclosure';
  if (lvl === '1' || lvl === '1.0') {
    if (
      /\b(R|C|U|Q|D|CR|FB|L|Y|X|TP|J|P|SW|K)\d/i.test(refUpper) &&
      !/\b(BOX|ENCL|CAB|HARN|SCR|STANDOFF|LOCTITE|THERMAL|GREASE|LABEL|PCB|PWB)\b/i.test(descUpper)
    ) {
      return 'PCBA';
    }
    if (/\b(CABLE|HARNESS|WIRE)\b/i.test(descUpper)) return 'Cable / Harness';
    if (/\b(PCB|PCBA|PWA|CCA|PWB|BARE\s*BOARD|PRINTED\s*WIRING)\b/i.test(descUpper)) return 'PCBA';
    return 'A-Level';
  }
  if (/^2(\.|$)/.test(lvl) || lvl.startsWith('1.1') || rawCellIndent >= 2) {
    return 'PCBA';
  }
  if (lvl.startsWith('1.')) {
    return 'B-Level';
  }
  if (
    /\b(ENCLOSURE|CHASSIS|BRACKET|STANDOFF|SCREW|NUT|WASHER|RIVET|DIN\s*RAIL|PANEL|HEATSINK|SPACER)\b/i.test(
      descUpper
    )
  ) {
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

interface InternalParsedRow {
  rowNumber: number;
  level: string;
  findNumber: string;
  customerPartNumber: string;
  partType: string;
  uom: string;
  refDesRaw: string;
  refDesList: string[];
  description: string;
  packageFootprint: string;
  qty: number;
  subQty: number | null;
  rawQty: string;
  isAsRequired: boolean;
  dnpRaw: string;
  assemblyGroup: string;
  amlEntries: BomAlternate[];
  mergedRowCount: number;
  isParentAssembly: boolean;
}

function finalizeRow(
  base: {
    id: string;
    rowNumber: number;
    level: string;
    assemblyGroup: string;
    findNumber: string;
    customerPartNumber: string;
    partType: string;
    uom: string;
    refDesList: string[];
    description: string;
    packageFootprint: string;
    rawQty: string;
    qtyPerAssembly: number;
    isAsRequired: boolean;
    dnpRaw: string;
    amlEntries: BomAlternate[];
    mergedRowCount: number;
    isParentAssembly: boolean;
  }
): RawBomItem {
  const sorted = dedupeAndSortAlternates(base.amlEntries);
  const primary = sorted[0];
  const alternates = sorted.slice(1);
  const refDes = base.refDesList.join(', ');

  return {
    id: base.id,
    rowNumber: base.rowNumber,
    level: base.level,
    assemblyGroup: base.assemblyGroup,
    findNumber: base.findNumber,
    customerPartNumber: base.customerPartNumber,
    partType: base.partType,
    uom: base.uom,
    refDes,
    refDesList: base.refDesList,
    mpn: primary?.mpn ?? '',
    manufacturer: primary?.manufacturer ?? '',
    alternates,
    mergedRowCount: base.mergedRowCount,
    description: base.description,
    packageFootprint: base.packageFootprint,
    rawQty: base.rawQty,
    qtyPerAssembly: base.qtyPerAssembly,
    isAsRequired: base.isAsRequired,
    dnpRaw: base.dnpRaw,
    isParentAssembly: base.isParentAssembly,
  };
}

export function extractRawBomItems(
  rows: unknown[][],
  headerRowIdx: number,
  mapping: ColumnMapping,
  options?: { consolidate?: boolean }
): RawBomItem[] {
  const consolidate = options?.consolidate !== false;
  const headerRow = rows[headerRowIdx] ?? [];
  const preferredStatusCol = headerRow.findIndex((h) =>
    /preferred\s*status/i.test(String(h ?? ''))
  );

  // Pass 1: Read rows & fold Agile PLM AML blank-key continuation rows into preceding item
  const pass1: InternalParsedRow[] = [];
  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const getCell = (col: number | null) => (col !== null && col < row.length ? row[col] : '');
    const rawLevel = getCell(mapping.level);
    const findNumber = String(getCell(mapping.findNumber) ?? '').trim();
    const customerPartNumber = String(getCell(mapping.customerPartNumber) ?? '').trim();
    const partType = String(getCell(mapping.partType) ?? '').trim();
    const uom = String(getCell(mapping.uom) ?? '').trim();
    const rawRef = String(getCell(mapping.refDes) ?? '').trim();
    const rawMpn = String(getCell(mapping.mpn) ?? '').trim();
    const rawMfr = String(getCell(mapping.manufacturer) ?? '').trim();
    const rawDesc = String(getCell(mapping.description) ?? '').trim();
    const rawPkg = String(getCell(mapping.packageFootprint) ?? '').trim();
    const rawQtyCell = getCell(mapping.qty);
    const rawSubQtyCell = mapping.subQty !== null ? String(getCell(mapping.subQty) ?? '').trim() : '';
    const rawDnp = String(getCell(mapping.dnp) ?? '').trim();
    const rawPrefStatus =
      preferredStatusCol !== -1 && preferredStatusCol < row.length
        ? String(row[preferredStatusCol] ?? '').trim()
        : '';

    const amlEntries = parseManufacturerAndMpns(rawMfr, rawMpn, rawPrefStatus);

    // Check if Agile PLM blank AML continuation row
    const hasCoreFields = Boolean(
      customerPartNumber || rawDesc || rawRef || findNumber || String(rawQtyCell ?? '').trim()
    );
    if (!hasCoreFields) {
      if (amlEntries.length > 0 && pass1.length > 0) {
        const prev = pass1[pass1.length - 1];
        prev.amlEntries.push(...amlEntries);
        prev.mergedRowCount += 1;
      }
      continue;
    }

    const levelStr = String(rawLevel ?? '').trim();
    const indent = Math.max(
      getLeadingSpaces(rawLevel),
      getLeadingSpaces(getCell(mapping.mpn)),
      getLeadingSpaces(getCell(mapping.description))
    );
    const { qty, isAsRequired, rawQty } = parseBomQty(rawQtyCell, rawRef);
    let subQty: number | null = null;
    if (mapping.subQty !== null && rawSubQtyCell !== '') {
      const m = rawSubQtyCell.replace(/,/g, '').match(/^-?\d+(?:\.\d+)?/);
      if (m) {
        const val = parseFloat(m[0]);
        if (Number.isFinite(val) && val >= 0) subQty = val;
      }
    }
    const refDesList = parseRefDesTokens(rawRef);
    const assemblyGroup = inferAssemblyGroup(levelStr, rawRef, rawDesc, indent);

    pass1.push({
      rowNumber: i + 1,
      level: levelStr,
      findNumber,
      customerPartNumber,
      partType,
      uom,
      refDesRaw: rawRef,
      refDesList,
      description: rawDesc,
      packageFootprint: rawPkg,
      qty,
      subQty,
      rawQty,
      isAsRequired,
      dnpRaw: rawDnp,
      assemblyGroup,
      amlEntries,
      mergedRowCount: 1,
      isParentAssembly: false,
    });
  }

  // Flag parent assembly rows (level L followed by L+1 with assembly/doc part type)
  for (let i = 0; i < pass1.length - 1; i++) {
    const cur = pass1[i];
    const next = pass1[i + 1];
    const curLvl = parseInt(cur.level, 10);
    const nextLvl = parseInt(next.level, 10);
    if (
      Number.isFinite(curLvl) &&
      Number.isFinite(nextLvl) &&
      nextLvl > curLvl &&
      /\b(PC\s*Board\s*Assy|Reference\s*List|Assembly|Software\s*Disk|Tool)\b/i.test(cur.partType)
    ) {
      cur.isParentAssembly = true;
    }
  }

  // Pass 2: Consolidate duplicate part numbers
  let items: RawBomItem[];
  if (!consolidate) {
    items = pass1.map((r, idx) =>
      finalizeRow({
        id: `bom_${r.rowNumber}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        rowNumber: r.rowNumber,
        level: r.level,
        assemblyGroup: r.assemblyGroup,
        findNumber: r.findNumber,
        customerPartNumber: r.customerPartNumber,
        partType: r.partType,
        uom: r.uom,
        refDesList: r.refDesList,
        description: r.description,
        packageFootprint: r.packageFootprint,
        rawQty: r.rawQty,
        qtyPerAssembly: r.qty,
        isAsRequired: r.isAsRequired,
        dnpRaw: r.dnpRaw,
        amlEntries: r.amlEntries,
        mergedRowCount: r.mergedRowCount,
        isParentAssembly: r.isParentAssembly,
      })
    );
  } else {
    const groups = new Map<string, InternalParsedRow[]>();
    for (const r of pass1) {
      let key: string;
      const cpnUpper = r.customerPartNumber.toUpperCase();
      if (cpnUpper) {
        if (PLACEHOLDER_CPN_RX.test(cpnUpper)) {
          key = `L:${r.level}|FN:${r.findNumber}|CPN:${cpnUpper}`;
        } else {
          key = `L:${r.level}|CPN:${cpnUpper}`;
        }
      } else {
        const primaryMpn = r.amlEntries[0]?.mpn ?? '';
        key = `L:${r.level}|FN:${r.findNumber}|MPN:${normalizeKeyPart(primaryMpn)}|DESC:${r.description.toUpperCase()}`;
      }
      const list = groups.get(key);
      if (list) list.push(r);
      else groups.set(key, [r]);
    }

    items = [];
    for (const grp of groups.values()) {
      const first = grp[0];
      const fns: string[] = [];
      const refSet = new Set<string>();
      const refDesList: string[] = [];
      const amlEntries: BomAlternate[] = [];
      const dnpNotes: string[] = [];
      let mergedRowCount = 0;
      let anyAr = false;
      let isParentAssembly = false;

      for (const r of grp) {
        mergedRowCount += r.mergedRowCount;
        if (r.isAsRequired) anyAr = true;
        if (r.isParentAssembly) isParentAssembly = true;
        if (r.findNumber && !fns.includes(r.findNumber)) fns.push(r.findNumber);
        for (const tok of r.refDesList) {
          if (!refSet.has(tok)) {
            refSet.add(tok);
            refDesList.push(tok);
          }
        }
        amlEntries.push(...r.amlEntries);
        if (r.dnpRaw && !dnpNotes.includes(r.dnpRaw)) dnpNotes.push(r.dnpRaw);
      }

      // Smart quantity resolution to prevent double-counting repeated group totals
      let qtyPerAssembly = 0;
      let rawQty = first.rawQty;
      if (anyAr) {
        qtyPerAssembly = 0;
        rawQty = 'AR';
      } else {
        const subQtys = grp.map((r) => r.subQty).filter((v): v is number => v !== null && v > 0);
        const allSameQty = grp.length > 1 && grp.every((r) => r.qty === first.qty && r.qty > 0);
        if (mapping.subQty !== null && subQtys.length > 0) {
          qtyPerAssembly = subQtys.reduce((a, b) => a + b, 0);
          rawQty = String(qtyPerAssembly);
        } else if (allSameQty && refDesList.length === first.qty) {
          qtyPerAssembly = first.qty;
          rawQty = String(first.qty);
        } else if (allSameQty && first.qty > 1 && grp.length === first.qty) {
          qtyPerAssembly = first.qty;
          rawQty = String(first.qty);
        } else {
          qtyPerAssembly = grp.reduce((sum, r) => sum + r.qty, 0);
          rawQty = String(qtyPerAssembly);
        }
      }

      items.push(
        finalizeRow({
          id: `bom_${first.rowNumber}_${Math.random().toString(36).slice(2, 6)}`,
          rowNumber: first.rowNumber,
          level: first.level,
          assemblyGroup: first.assemblyGroup,
          findNumber: fns.join(', '),
          customerPartNumber: first.customerPartNumber,
          partType: first.partType || grp.find((r) => r.partType)?.partType || '',
          uom: first.uom || grp.find((r) => r.uom)?.uom || '',
          refDesList,
          description: first.description || grp.find((r) => r.description)?.description || '',
          packageFootprint:
            first.packageFootprint || grp.find((r) => r.packageFootprint)?.packageFootprint || '',
          rawQty,
          qtyPerAssembly,
          isAsRequired: anyAr,
          dnpRaw: dnpNotes.join('; '),
          amlEntries,
          mergedRowCount,
          isParentAssembly,
        })
      );
    }

    // Pass 3: Fold Qty=0 "ALTERNATE FOR ... PART NUMBER <CPN>" rows into parent CPN alternates
    const byNormCpn = new Map<string, RawBomItem>();
    for (const it of items) {
      if (it.customerPartNumber && (it.qtyPerAssembly > 0 || it.isAsRequired)) {
        const key = normalizeKeyPart(it.customerPartNumber);
        if (!byNormCpn.has(key)) byNormCpn.set(key, it);
      }
    }

    const kept: RawBomItem[] = [];
    for (const it of items) {
      if (it.qtyPerAssembly === 0 && !it.isAsRequired && it.dnpRaw) {
        const m = it.dnpRaw.match(ALT_FOR_RX);
        if (m) {
          const targetParent = byNormCpn.get(normalizeKeyPart(m[1]));
          if (targetParent) {
            const addedAlts: BomAlternate[] = [];
            if (it.manufacturer || it.mpn) {
              addedAlts.push({
                manufacturer: it.manufacturer,
                mpn: it.mpn,
                customerPartNumber: it.customerPartNumber || undefined,
                status: 'Alternate',
                notes: it.dnpRaw,
              });
            }
            for (const alt of it.alternates) {
              addedAlts.push({
                ...alt,
                customerPartNumber: alt.customerPartNumber || it.customerPartNumber || undefined,
                status: alt.status ? `${alt.status}; Alternate` : 'Alternate',
                notes: alt.notes || it.dnpRaw,
              });
            }
            targetParent.alternates = dedupeAndSortAlternates([
              ...targetParent.alternates,
              ...addedAlts,
            ]);
            targetParent.mergedRowCount += it.mergedRowCount;
            continue;
          }
        }
      }
      kept.push(it);
    }
    items = kept;
  }

  return items;
}

const ALL_BOM_FIELDS: BomColumnField[] = [
  'level',
  'findNumber',
  'customerPartNumber',
  'partType',
  'refDes',
  'mpn',
  'manufacturer',
  'description',
  'packageFootprint',
  'qty',
  'subQty',
  'uom',
  'dnp',
];

export function normalizeHeaderCell(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function assessMappingQuality(mapping: ColumnMapping): {
  complete: boolean;
  missingRecommended: string[];
} {
  const missingRecommended: string[] = [];
  if (mapping.customerPartNumber === null && mapping.mpn === null) {
    missingRecommended.push('Customer P/N or MPN');
  }
  if (mapping.description === null) {
    missingRecommended.push('Description');
  }
  if (mapping.qty === null && mapping.subQty === null) {
    missingRecommended.push('Qty');
  }
  if (mapping.refDes === null) {
    missingRecommended.push('Ref Des');
  }
  return {
    complete: missingRecommended.length === 0,
    missingRecommended,
  };
}

export function buildCustomerBomTemplate(params: {
  id?: string;
  customer: string;
  templateName: string;
  sheetName?: string;
  headerRowIdx: number;
  headerRow: unknown[];
  mapping: ColumnMapping;
  consolidate: boolean;
}): CustomerBomTemplate {
  const columnHeaders: Partial<Record<BomColumnField, string>> = {};
  for (const field of ALL_BOM_FIELDS) {
    const colIdx = params.mapping[field];
    if (colIdx !== null && colIdx >= 0 && colIdx < params.headerRow.length) {
      const label = String(params.headerRow[colIdx] ?? '').trim();
      if (label) {
        columnHeaders[field] = label;
      }
    }
  }

  const fingerprintSet = new Set<string>();
  for (const cell of params.headerRow) {
    const norm = normalizeHeaderCell(cell);
    if (norm) fingerprintSet.add(norm);
  }

  return {
    id:
      params.id ??
      `bomtpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    customer: params.customer.trim(),
    templateName: params.templateName.trim() || 'Standard BOM',
    ...(params.sheetName ? { sheetNameHint: params.sheetName } : {}),
    headerRowOffset: Math.max(0, params.headerRowIdx),
    consolidate: params.consolidate,
    columnHeaders,
    columnIndices: { ...params.mapping },
    headerFingerprint: [...fingerprintSet],
    updatedAt: new Date().toISOString(),
  };
}

export function applyCustomerBomTemplate(
  rows: unknown[][],
  template: CustomerBomTemplate,
  headerRowIdxOverride?: number
): { headerRowIdx: number; mapping: ColumnMapping } {
  const maxIdx = Math.max(0, rows.length - 1);
  const headerRowIdx =
    headerRowIdxOverride !== undefined
      ? Math.max(0, Math.min(headerRowIdxOverride, maxIdx))
      : Math.max(0, Math.min(template.headerRowOffset, maxIdx));

  const headerRow = rows[headerRowIdx] ?? [];
  const normCells = headerRow.map((c) => normalizeHeaderCell(c));
  const usedCols = new Set<number>();

  const mapping: ColumnMapping = {
    level: null,
    findNumber: null,
    customerPartNumber: null,
    partType: null,
    refDes: null,
    mpn: null,
    manufacturer: null,
    description: null,
    packageFootprint: null,
    qty: null,
    subQty: null,
    uom: null,
    dnp: null,
  };

  // Pass 1: Match by saved header text (survives reordered / inserted columns)
  for (const field of ALL_BOM_FIELDS) {
    const savedHeader = template.columnHeaders[field];
    if (!savedHeader) continue;
    const normSaved = normalizeHeaderCell(savedHeader);
    if (!normSaved) continue;
    const idx = normCells.findIndex((c, colIdx) => !usedCols.has(colIdx) && c === normSaved);
    if (idx !== -1) {
      mapping[field] = idx;
      usedCols.add(idx);
    }
  }

  // Pass 2: Fall back to saved column indices (handles headerless or renamed spreadsheets)
  for (const field of ALL_BOM_FIELDS) {
    if (mapping[field] !== null) continue;
    const savedIdx = template.columnIndices[field];
    if (
      savedIdx !== null &&
      savedIdx >= 0 &&
      savedIdx < headerRow.length &&
      !usedCols.has(savedIdx)
    ) {
      mapping[field] = savedIdx;
      usedCols.add(savedIdx);
    }
  }

  return { headerRowIdx, mapping };
}

export function matchCustomerBomTemplate(
  rows: unknown[][],
  customer: string,
  templates: CustomerBomTemplate[]
): {
  template: CustomerBomTemplate;
  headerRowIdx: number;
  mapping: ColumnMapping;
  matchReason: 'customer+headers' | 'headers' | 'customer';
  score: number;
} | null {
  if (templates.length === 0 || rows.length === 0) return null;
  const customerNorm = customer.trim().toLowerCase();
  const maxScan = Math.min(25, rows.length);

  let best: {
    template: CustomerBomTemplate;
    headerRowIdx: number;
    mapping: ColumnMapping;
    matchReason: 'customer+headers' | 'headers' | 'customer';
    score: number;
  } | null = null;

  for (const template of templates) {
    const fpSet = new Set(template.headerFingerprint.map((h) => normalizeHeaderCell(h)).filter(Boolean));
    let bestRow = Math.max(0, Math.min(template.headerRowOffset, rows.length - 1));
    let bestOverlap = 0;

    if (fpSet.size > 0) {
      for (let r = 0; r < maxScan; r++) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;
        const rowNormSet = new Set(row.map((c) => normalizeHeaderCell(c)).filter(Boolean));
        if (rowNormSet.size === 0) continue;
        let matchedCount = 0;
        for (const h of fpSet) {
          if (rowNormSet.has(h)) matchedCount++;
        }
        const overlap = matchedCount / Math.max(1, fpSet.size);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestRow = r;
        }
      }
    }

    const customerMatch =
      customerNorm !== '' && template.customer.trim().toLowerCase() === customerNorm;

    let matchReason: 'customer+headers' | 'headers' | 'customer' | null = null;
    let score = 0;

    if (customerMatch && bestOverlap >= 0.4) {
      matchReason = 'customer+headers';
      score = 200 + bestOverlap * 100;
    } else if (fpSet.size >= 3 && bestOverlap >= 0.65) {
      matchReason = 'headers';
      score = 100 + bestOverlap * 100;
    } else if (customerMatch) {
      matchReason = 'customer';
      score = 50;
      bestRow = Math.max(0, Math.min(template.headerRowOffset, rows.length - 1));
    }

    if (!matchReason) continue;

    if (
      !best ||
      score > best.score ||
      (score === best.score && template.updatedAt.localeCompare(best.template.updatedAt) > 0)
    ) {
      const applied = applyCustomerBomTemplate(rows, template, bestRow);
      best = {
        template,
        headerRowIdx: applied.headerRowIdx,
        mapping: applied.mapping,
        matchReason,
        score,
      };
    }
  }

  return best;
}

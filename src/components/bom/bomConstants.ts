import type { BomAlternate, BomCategory, BomColumnField } from '../../types/quote';
import type { ColumnMapping } from '../../utils/bomParser';

export const BOM_CATEGORIES: Array<{ id: BomCategory; label: string; color: string }> = [
  { id: 'SMD', label: 'SMD', color: 'bg-teal-50 text-teal-800 border-teal-200' },
  { id: 'TH', label: 'Thru-Hole', color: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'Mechanical', label: 'Mechanical', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'Chemical', label: 'Chemical', color: 'bg-purple-50 text-purple-800 border-purple-200' },
  { id: 'Cable', label: 'Cable/Wire', color: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { id: 'PCB', label: 'PCB Bare', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { id: 'LabelPack', label: 'Label/Pack', color: 'bg-orange-50 text-orange-800 border-orange-200' },
  { id: 'DNP', label: 'DNP/Ref', color: 'bg-slate-100 text-slate-600 border-slate-300' },
];

export const MAPPER_FIELDS: Array<{ key: BomColumnField; label: string }> = [
  { key: 'findNumber', label: 'Find # (FN)' },
  { key: 'customerPartNumber', label: 'Customer P/N' },
  { key: 'partType', label: 'Part Type' },
  { key: 'description', label: 'Description' },
  { key: 'qty', label: 'Qty' },
  { key: 'subQty', label: 'Sub-Item Qty' },
  { key: 'uom', label: 'UOM' },
  { key: 'refDes', label: 'Ref Des' },
  { key: 'manufacturer', label: 'Manufacturer' },
  { key: 'mpn', label: 'MPN' },
  { key: 'packageFootprint', label: 'Package / Footprint' },
  { key: 'level', label: 'Level' },
  { key: 'dnp', label: 'DNP / Notes' },
];

export const KEY_COVERAGE_FIELDS: Array<{ key: BomColumnField; label: string }> = [
  { key: 'findNumber', label: 'FN' },
  { key: 'customerPartNumber', label: 'Customer P/N' },
  { key: 'description', label: 'Description' },
  { key: 'qty', label: 'Qty' },
  { key: 'manufacturer', label: 'Manufacturer' },
  { key: 'mpn', label: 'MPN' },
  { key: 'refDes', label: 'Ref Des' },
];

export function findFieldForColumn(mapping: ColumnMapping, colIdx: number): BomColumnField | '' {
  for (const { key } of MAPPER_FIELDS) {
    if (mapping[key] === colIdx) return key;
  }
  return '';
}

export function getAltStatusBadge(alt: BomAlternate): string {
  const st = alt.status ?? '';
  if (/DISCONTINUED|OBSOLETE|EOL|TRANSFERRED/i.test(st)) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (/PREFERRED/i.test(st)) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export function matchReasonLabel(reason: string): string {
  switch (reason) {
    case 'customer+headers':
      return 'Customer + headers matched';
    case 'headers':
      return 'Header fingerprint matched';
    case 'customer':
      return 'Customer column positions applied';
    case 'saved':
      return 'Saved format for customer';
    default:
      return 'Selected manually';
  }
}

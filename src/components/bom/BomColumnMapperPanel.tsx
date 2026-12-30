import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Layers,
  RotateCcw,
} from 'lucide-react';
import type {
  BomColumnField,
  CustomerBomTemplate,
  ProcessStandards,
  QuoteRecord,
} from '../../types/quote';
import {
  applyCustomerBomTemplate,
  assessMappingQuality,
  autoMapColumns,
  detectHeaderRow,
  type ColumnMapping,
  type ParsedWorkbook,
} from '../../utils/bomParser';
import {
  findFieldForColumn,
  KEY_COVERAGE_FIELDS,
  MAPPER_FIELDS,
  matchReasonLabel,
} from './bomConstants';

interface BomColumnMapperPanelProps {
  quote: QuoteRecord;
  standards: ProcessStandards;
  workbook: ParsedWorkbook;
  activeSheet: string;
  sheetRows: unknown[][];
  headerCells: unknown[];
  previewRows: unknown[][];
  allColCount: number;
  visiblePreviewColIndices: number[];
  headerRowIdx: number;
  setHeaderRowIdx: (idx: number) => void;
  mapping: ColumnMapping;
  setMapping: (map: ColumnMapping) => void;
  consolidate: boolean;
  setConsolidate: (val: boolean) => void;
  totalRawRowsDisplay: number;
  showMapper: boolean;
  setShowMapper: (updater: boolean | ((v: boolean) => boolean)) => void;
  matchedTemplate: {
    template: CustomerBomTemplate;
    matchReason: 'customer+headers' | 'headers' | 'customer' | 'manual' | 'saved';
  } | null;
  setMatchedTemplate: (
    val: {
      template: CustomerBomTemplate;
      matchReason: 'customer+headers' | 'headers' | 'customer' | 'manual' | 'saved';
    } | null
  ) => void;
  mappingQuality: {
    complete: boolean;
    missingRecommended: string[];
  } | null;
  setMappingQuality: (val: { complete: boolean; missingRecommended: string[] } | null) => void;
  templateCustomer: string;
  setTemplateCustomer: (val: string) => void;
  templateName: string;
  setTemplateName: (val: string) => void;
  autoLearnOnReparse: boolean;
  setAutoLearnOnReparse: (val: boolean) => void;
  showAllPreviewCols: boolean;
  setShowAllPreviewCols: (updater: boolean | ((v: boolean) => boolean)) => void;
  applySheetDetection: (rows: unknown[][], sheetName: string) => void;
  loadRowsIntoClassifier: (
    rows: unknown[][],
    hdrIdx: number,
    colMap: ColumnMapping,
    shouldConsolidate?: boolean,
    customToast?: string
  ) => void;
  handleAssignColumnRole: (colIdx: number, field: BomColumnField | '') => void;
  handleApplyMappingAndReparse: () => void;
  saveCustomerTemplate: (
    hdrIdx: number,
    colMap: ColumnMapping,
    cust: string,
    name: string,
    doConsolidate: boolean
  ) => CustomerBomTemplate | null;
  onChangeQuote: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onNotify: (msg: string, tone?: 'success' | 'warn' | 'error') => void;
}

export function BomColumnMapperPanel({
  quote,
  standards,
  workbook,
  activeSheet,
  sheetRows,
  headerCells,
  previewRows,
  allColCount,
  visiblePreviewColIndices,
  headerRowIdx,
  setHeaderRowIdx,
  mapping,
  setMapping,
  consolidate,
  setConsolidate,
  totalRawRowsDisplay,
  showMapper,
  setShowMapper,
  matchedTemplate,
  setMatchedTemplate,
  mappingQuality,
  setMappingQuality,
  templateCustomer,
  setTemplateCustomer,
  templateName,
  setTemplateName,
  autoLearnOnReparse,
  setAutoLearnOnReparse,
  showAllPreviewCols,
  setShowAllPreviewCols,
  applySheetDetection,
  loadRowsIntoClassifier,
  handleAssignColumnRole,
  handleApplyMappingAndReparse,
  saveCustomerTemplate,
  onChangeQuote,
  onNotify,
}: BomColumnMapperPanelProps) {
  return (
        <div className="cyient-card p-4 space-y-3">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-[#373A3D]">Sheet:</span>
              <select
                className="cyient-input w-48 text-xs py-1"
                value={activeSheet}
                onChange={(e) => {
                  const s = e.target.value;
                  applySheetDetection(workbook.sheets[s], s);
                }}
              >
                {workbook.sheetNames.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <span className="font-bold text-[#373A3D]">Header Row:</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, sheetRows.length)}
                className="cyient-input w-16 text-xs font-mono py-1"
                value={headerRowIdx + 1}
                onChange={(e) => {
                  const idx = Math.max(
                    0,
                    Math.min(sheetRows.length - 1, (parseInt(e.target.value, 10) || 1) - 1)
                  );
                  setHeaderRowIdx(idx);
                  const nextMap = matchedTemplate
                    ? applyCustomerBomTemplate(sheetRows, matchedTemplate.template, idx).mapping
                    : autoMapColumns(sheetRows[idx] ?? []);
                  setMapping(nextMap);
                  setMappingQuality(assessMappingQuality(nextMap));
                }}
              />

              <span className="font-bold text-[#373A3D]">Customer Format:</span>
              <select
                className="cyient-input w-56 text-xs py-1"
                value={matchedTemplate?.template.id ?? ''}
                onChange={(e) => {
                  const tplId = e.target.value;
                  if (!tplId) {
                    const hdr = detectHeaderRow(sheetRows);
                    const autoMap = autoMapColumns(sheetRows[hdr] ?? []);
                    setMatchedTemplate(null);
                    setHeaderRowIdx(hdr);
                    setMapping(autoMap);
                    setTemplateCustomer(quote.customer);
                    setTemplateName('Standard BOM');
                    loadRowsIntoClassifier(sheetRows, hdr, autoMap, consolidate);
                    return;
                  }
                  const tpl = (standards.bomTemplates ?? []).find((t) => t.id === tplId);
                  if (!tpl) return;
                  const applied = applyCustomerBomTemplate(sheetRows, tpl);
                  setMatchedTemplate({ template: tpl, matchReason: 'manual' });
                  setHeaderRowIdx(applied.headerRowIdx);
                  setMapping(applied.mapping);
                  setConsolidate(tpl.consolidate);
                  setTemplateCustomer(tpl.customer);
                  setTemplateName(tpl.templateName);
                  loadRowsIntoClassifier(
                    sheetRows,
                    applied.headerRowIdx,
                    applied.mapping,
                    tpl.consolidate,
                    `Applied format: ${tpl.customer} — ${tpl.templateName}`
                  );
                }}
              >
                <option value="">Auto-Detect</option>
                {(standards.bomTemplates ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.customer} — {t.templateName}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-1.5 font-semibold text-[#373A3D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consolidate}
                  onChange={(e) => {
                    const nextVal = e.target.checked;
                    setConsolidate(nextVal);
                    loadRowsIntoClassifier(sheetRows, headerRowIdx, mapping, nextVal);
                  }}
                  className="accent-[#009CA6]"
                />
                Consolidate duplicates &amp; alts
              </label>

              {quote.bomItems.length > 0 && totalRawRowsDisplay > quote.bomItems.length && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F5F6] text-[#007377] font-mono text-[11px] font-semibold">
                  <Layers className="w-3 h-3" />
                  {totalRawRowsDisplay} raw rows → {quote.bomItems.length} unique
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowMapper((v) => !v)}
                className="cyient-btn-secondary text-xs py-1"
              >
                {showMapper ? 'Hide Column Mapper' : 'Map Columns / Learn Format'}
              </button>
              <button
                onClick={handleApplyMappingAndReparse}
                className="cyient-btn-primary text-xs py-1"
              >
                Re-parse BOM
              </button>
            </div>
          </div>

          {/* Learned Format Matched Banner */}
          {matchedTemplate && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <BookmarkCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Using learned format:{' '}
                  <strong>
                    {matchedTemplate.template.customer} — {matchedTemplate.template.templateName}
                  </strong>{' '}
                  <span className="text-emerald-700">
                    ({matchReasonLabel(matchedTemplate.matchReason)})
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {quote.customer.trim().toLowerCase() !==
                  matchedTemplate.template.customer.trim().toLowerCase() && (
                  <button
                    onClick={() => {
                      const c = matchedTemplate.template.customer;
                      onChangeQuote((q) => ({ ...q, customer: c }));
                      onNotify(`Set quote customer to ${c}.`);
                    }}
                    className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                  >
                    Set Quote Customer to {matchedTemplate.template.customer}
                  </button>
                )}
                <button
                  onClick={() => {
                    const hdr = detectHeaderRow(sheetRows);
                    const autoMap = autoMapColumns(sheetRows[hdr] ?? []);
                    setMatchedTemplate(null);
                    setHeaderRowIdx(hdr);
                    setMapping(autoMap);
                    loadRowsIntoClassifier(sheetRows, hdr, autoMap, consolidate);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-300 text-emerald-800 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset to Auto-Detect
                </button>
              </div>
            </div>
          )}

          {/* Incomplete / Unreadable Headers Warning Banner */}
          {mappingQuality && !mappingQuality.complete && (
            <div className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 flex items-center gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Some columns couldn&apos;t be auto-detected (missing:{' '}
                <strong>{mappingQuality.missingRecommended.join(', ')}</strong>). Pick the role above each column in the preview below, then click <strong>Apply &amp; Learn</strong>.
              </span>
            </div>
          )}

          {/* Interactive Visual Column Mapper */}
          {showMapper && (
            <div className="pt-3 border-t border-[#ECEEEF] space-y-3">
              {/* Field Coverage Pills + Toggle All Columns */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase text-[#53565A] mr-1">
                    Key Fields:
                  </span>
                  {KEY_COVERAGE_FIELDS.map(({ key, label }) => {
                    const colIdx = mapping[key];
                    const mapped = colIdx !== null;
                    return (
                      <span
                        key={key}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          mapped
                            ? 'bg-[#E6F5F6] text-[#007377] border-[#99E0E5]'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}
                      >
                        {mapped ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {label}
                        {mapped ? ` (C${colIdx + 1})` : ''}
                      </span>
                    );
                  })}
                </div>
                {allColCount > 14 && (
                  <button
                    onClick={() => setShowAllPreviewCols((v) => !v)}
                    className="cyient-btn-secondary text-[11px] py-0.5 px-2.5"
                  >
                    {showAllPreviewCols
                      ? 'Showing All — Show Active Only'
                      : `Show All ${allColCount} Columns`}
                  </button>
                )}
              </div>

              {/* Live 5-row Interactive Preview Table */}
              <div className="border border-[#E2E5E9] rounded-lg overflow-x-auto matrix-scroll">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFB] border-b border-[#E2E5E9]">
                      {visiblePreviewColIndices.map((colIdx) => {
                        const assignedRole = findFieldForColumn(mapping, colIdx);
                        const rawHdr = String(headerCells[colIdx] ?? '').trim();
                        return (
                          <th
                            key={colIdx}
                            className={`p-2 text-left align-top min-w-[165px] border-r border-[#ECEEEF] last:border-r-0 ${
                              assignedRole ? 'bg-[#E6F5F6]' : 'bg-[#F8FAFB]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 mb-1">
                              <span className="px-1.5 py-0.2 rounded bg-white border border-[#D1D5DB] text-[9px] font-mono text-[#53565A]">
                                Col {colIdx + 1}
                              </span>
                              <span
                                className="text-[11px] font-bold text-[#373A3D] truncate max-w-[115px]"
                                title={rawHdr || '(blank header)'}
                              >
                                {rawHdr || <em className="font-normal text-slate-400">(blank)</em>}
                              </span>
                            </div>
                            <select
                              aria-label={`Column ${colIdx + 1} role`}
                              className={`cyient-input text-[11px] py-1 px-1.5 font-semibold ${
                                assignedRole
                                  ? 'border-[#009CA6] text-[#007377] bg-white'
                                  : 'text-[#53565A]'
                              }`}
                              value={assignedRole}
                              onChange={(e) =>
                                handleAssignColumnRole(
                                  colIdx,
                                  e.target.value as BomColumnField | ''
                                )
                              }
                            >
                              <option value="">— Ignore —</option>
                              {MAPPER_FIELDS.map((f) => (
                                <option key={f.key} value={f.key}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEEF]">
                    {previewRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={Math.max(1, visiblePreviewColIndices.length)}
                          className="py-4 px-3 text-center text-[#53565A]"
                        >
                          No sample rows below header row {headerRowIdx + 1}.
                        </td>
                      </tr>
                    ) : (
                      previewRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {visiblePreviewColIndices.map((colIdx) => {
                            const assignedRole = findFieldForColumn(mapping, colIdx);
                            const cellVal =
                              Array.isArray(row) && colIdx < row.length
                                ? String(row[colIdx] ?? '').replace(/\s+/g, ' ').trim()
                                : '';
                            return (
                              <td
                                key={colIdx}
                                className={`px-2 py-1.5 font-mono text-[10px] border-r border-[#ECEEEF] last:border-r-0 max-w-[190px] truncate ${
                                  assignedRole
                                    ? 'bg-[#F4FBFB] text-[#373A3D]'
                                    : 'text-[#53565A]'
                                }`}
                                title={cellVal}
                              >
                                {cellVal || <span className="text-slate-300">—</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Save / Learn Customer Format Footer */}
              <div className="bg-[#F8FAFB] border border-[#E2E5E9] rounded-lg p-3 flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="cyient-label">Customer Name</label>
                    <input
                      className="cyient-input text-xs py-1 w-48"
                      placeholder="e.g., Horiba, Acme..."
                      value={templateCustomer}
                      onChange={(e) => setTemplateCustomer(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="cyient-label">Format Name</label>
                    <input
                      className="cyient-input text-xs py-1 w-44"
                      placeholder="e.g., Standard BOM"
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#373A3D] pb-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoLearnOnReparse}
                      onChange={(e) => setAutoLearnOnReparse(e.target.checked)}
                      className="accent-[#009CA6]"
                    />
                    Auto-save format for this customer on Apply
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const saved = saveCustomerTemplate(
                        headerRowIdx,
                        mapping,
                        templateCustomer,
                        templateName,
                        consolidate
                      );
                      if (saved) {
                        onNotify(
                          `Saved BOM format "${saved.customer} — ${saved.templateName}".`
                        );
                      }
                    }}
                    className="cyient-btn-secondary text-xs py-1.5"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 text-[#009CA6]" />
                    Save Customer Format
                  </button>
                  <button
                    onClick={handleApplyMappingAndReparse}
                    className="cyient-btn-primary text-xs py-1.5"
                  >
                    Apply Mapping &amp; Re-parse
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
  );
}

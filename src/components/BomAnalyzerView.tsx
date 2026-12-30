import { useMemo, useRef, useState } from 'react';
import { Sparkles, Upload } from 'lucide-react';
import { makeId } from '../data/defaultStandards';
import { suggestStepTypesFromBom } from '../data/processCatalog';
import { SAMPLE_BOM_ROWS } from '../data/sampleQuotes';
import { dataService } from '../services/dataService';
import type {
  ApiConfig,
  BomCategory,
  BomColumnField,
  BomLineItem,
  CustomerBomTemplate,
  PartCacheEntry,
  ProcessStandards,
  ProcessStepTypeId,
  QuoteRecord,
  ThRouting,
} from '../types/quote';
import {
  classifyBomItem,
  mergeApiLookupResult,
  normalizeMpn,
  summarizeBomForQuote,
} from '../utils/bomClassifier';
import {
  assessMappingQuality,
  autoMapColumns,
  buildCustomerBomTemplate,
  detectHeaderRow,
  extractRawBomItems,
  matchCustomerBomTemplate,
  parseWorkbookBuffer,
  type ColumnMapping,
  type ParsedWorkbook,
} from '../utils/bomParser';
import { BomApplyModal } from './bom/BomApplyModal';
import { BomClassificationTable } from './bom/BomClassificationTable';
import { BomColumnMapperPanel } from './bom/BomColumnMapperPanel';
import { MAPPER_FIELDS } from './bom/bomConstants';

interface BomAnalyzerViewProps {
  quote: QuoteRecord;
  standards: ProcessStandards;
  partCache: Record<string, PartCacheEntry>;
  apiConfig: ApiConfig;
  desktopAvailable: boolean;
  onChangeQuote: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onUpdatePartCache: (next: Record<string, PartCacheEntry>) => void;
  onSaveStandards: (next: ProcessStandards) => void;
  onApplyBomProcessSteps?: (stepTypes: ProcessStepTypeId[]) => void;
  onContinueToFlow?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'warn' | 'error') => void;
}

export function BomAnalyzerView({
  quote,
  standards,
  partCache,
  apiConfig,
  desktopAvailable,
  onChangeQuote,
  onUpdatePartCache,
  onSaveStandards,
  onApplyBomProcessSteps,
  onContinueToFlow,
  onNotify,
}: BomAnalyzerViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [headerRowIdx, setHeaderRowIdx] = useState<number>(0);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [consolidate, setConsolidate] = useState(true);
  const [lastRawRowCount, setLastRawRowCount] = useState<number | null>(null);
  const [showMapper, setShowMapper] = useState(false);

  // Customer format learning state
  const [matchedTemplate, setMatchedTemplate] = useState<{
    template: CustomerBomTemplate;
    matchReason: 'customer+headers' | 'headers' | 'customer' | 'manual' | 'saved';
  } | null>(null);
  const [mappingQuality, setMappingQuality] = useState<{
    complete: boolean;
    missingRecommended: string[];
  } | null>(null);
  const [templateCustomer, setTemplateCustomer] = useState<string>(quote.customer);
  const [templateName, setTemplateName] = useState<string>('Standard BOM');
  const [autoLearnOnReparse, setAutoLearnOnReparse] = useState<boolean>(true);
  const [showAllPreviewCols, setShowAllPreviewCols] = useState<boolean>(false);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | BomCategory>('ALL');
  const [confFilter, setConfFilter] = useState<'ALL' | 'low' | 'medium' | 'high'>('ALL');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [expandedAltIds, setExpandedAltIds] = useState<Record<string, boolean>>({});
  const [expandedRefIds, setExpandedRefIds] = useState<Record<string, boolean>>({});
  const [bulkCategory, setBulkCategory] = useState<BomCategory>('SMD');
  const [bulkRouting, setBulkRouting] = useState<ThRouting>('BW');

  const [lookupRunning, setLookupRunning] = useState(false);
  const [lookupProgress, setLookupProgress] = useState({ done: 0, total: 0 });
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [includeSuggestedMech, setIncludeSuggestedMech] = useState(true);
  const [includeSuggestedSteps, setIncludeSuggestedSteps] = useState(true);

  const summary = useMemo(
    () => summarizeBomForQuote(quote.bomItems, standards),
    [quote.bomItems, standards]
  );

  const totalRawRowsDisplay = useMemo(() => {
    if (lastRawRowCount !== null) return lastRawRowCount;
    return quote.bomItems.reduce((sum, it) => sum + (it.mergedRowCount || 1), 0);
  }, [lastRawRowCount, quote.bomItems]);

  const activeProviders = useMemo(() => {
    const list: string[] = [];
    if (apiConfig.digikeyClientId && apiConfig.digikeyClientSecret) list.push('DigiKey v4');
    if (apiConfig.mouserApiKey) list.push('Mouser');
    if (apiConfig.enableFindChipsFallback) list.push('FindChips');
    return list;
  }, [apiConfig]);

  const loadRowsIntoClassifier = (
    rows: unknown[][],
    hdrIdx: number,
    colMap: ColumnMapping,
    shouldConsolidate = consolidate,
    customToast?: string
  ) => {
    const dataRowsCount = Math.max(0, rows.length - hdrIdx - 1);
    const raw = extractRawBomItems(rows, hdrIdx, colMap, { consolidate: shouldConsolidate });
    const classified = raw.map((r) => classifyBomItem(r, partCache));
    setLastRawRowCount(dataRowsCount);
    setMappingQuality(assessMappingQuality(colMap));
    onChangeQuote((q) => ({ ...q, bomItems: classified }));
    setSelectedIds({});
    setExpandedAltIds({});
    setExpandedRefIds({});
    if (customToast) {
      onNotify(customToast);
    } else {
      onNotify(
        shouldConsolidate && dataRowsCount > classified.length
          ? `Consolidated ${dataRowsCount} raw rows into ${classified.length} unique BOM items.`
          : `Parsed & classified ${classified.length} BOM line items.`
      );
    }
  };

  const applySheetDetection = (rows: unknown[][], sheetName: string) => {
    const match = matchCustomerBomTemplate(rows, quote.customer, standards.bomTemplates ?? []);
    if (match) {
      const quality = assessMappingQuality(match.mapping);
      setActiveSheet(sheetName);
      setHeaderRowIdx(match.headerRowIdx);
      setMapping(match.mapping);
      setConsolidate(match.template.consolidate);
      setMatchedTemplate({ template: match.template, matchReason: match.matchReason });
      setTemplateCustomer(match.template.customer);
      setTemplateName(match.template.templateName);
      setShowMapper(!quality.complete);
      loadRowsIntoClassifier(
        rows,
        match.headerRowIdx,
        match.mapping,
        match.template.consolidate,
        `Matched learned format: ${match.template.customer} — ${match.template.templateName}`
      );
      return;
    }

    const detectedHdr = detectHeaderRow(rows);
    const detectedMap = autoMapColumns(rows[detectedHdr] ?? []);
    const quality = assessMappingQuality(detectedMap);
    setActiveSheet(sheetName);
    setHeaderRowIdx(detectedHdr);
    setMapping(detectedMap);
    setMatchedTemplate(null);
    setTemplateCustomer(quote.customer);
    setTemplateName('Standard BOM');
    setShowMapper(!quality.complete);
    loadRowsIntoClassifier(
      rows,
      detectedHdr,
      detectedMap,
      consolidate,
      !quality.complete
        ? `Missing columns (${quality.missingRecommended.join(', ')}) — pick them in the preview below.`
        : undefined
    );
  };

  const handleFile = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseWorkbookBuffer(buf);
      if (parsed.sheetNames.length === 0) {
        onNotify('No sheets found in uploaded file.', 'error');
        return;
      }
      const firstSheet = parsed.sheetNames[0];
      setWorkbook(parsed);
      setShowAllPreviewCols(false);
      applySheetDetection(parsed.sheets[firstSheet], firstSheet);
    } catch (err) {
      onNotify(`Failed to parse BOM: ${(err as Error).message}`, 'error');
    }
  };

  const loadSampleBom = () => {
    const parsed: ParsedWorkbook = {
      sheetNames: ['Sample Multi-Level BOM'],
      sheets: { 'Sample Multi-Level BOM': SAMPLE_BOM_ROWS },
    };
    setWorkbook(parsed);
    setShowAllPreviewCols(false);
    applySheetDetection(SAMPLE_BOM_ROWS, 'Sample Multi-Level BOM');
  };

  const saveCustomerTemplate = (
    hdrIdx: number,
    colMap: ColumnMapping,
    cust: string,
    name: string,
    doConsolidate: boolean
  ): CustomerBomTemplate | null => {
    const cleanCust = cust.trim();
    if (!cleanCust) {
      onNotify('Enter a customer name to save this BOM format.', 'warn');
      return null;
    }
    const cleanName = name.trim() || 'Standard BOM';
    const existingList = standards.bomTemplates ?? [];
    const existing = existingList.find(
      (t) =>
        t.customer.trim().toLowerCase() === cleanCust.toLowerCase() &&
        t.templateName.trim().toLowerCase() === cleanName.toLowerCase()
    );
    const hdrRow = workbook?.sheets[activeSheet]?.[hdrIdx] ?? [];
    const saved = buildCustomerBomTemplate({
      id: existing?.id,
      customer: cleanCust,
      templateName: cleanName,
      sheetName: activeSheet || undefined,
      headerRowIdx: hdrIdx,
      headerRow: hdrRow,
      mapping: colMap,
      consolidate: doConsolidate,
    });
    const nextTemplates = existing
      ? existingList.map((t) => (t.id === existing.id ? saved : t))
      : [saved, ...existingList];
    onSaveStandards({ ...standards, bomTemplates: nextTemplates });
    setMatchedTemplate({ template: saved, matchReason: 'saved' });
    return saved;
  };

  const handleAssignColumnRole = (colIdx: number, field: BomColumnField | '') => {
    if (!mapping) return;
    const next: ColumnMapping = { ...mapping };
    // Clear any previous field assigned to this column
    for (const { key } of MAPPER_FIELDS) {
      if (next[key] === colIdx) {
        next[key] = null;
      }
    }
    // Assign the selected role to this column (automatically replaces any other col with same role)
    if (field !== '') {
      next[field] = colIdx;
    }
    setMapping(next);
    setMappingQuality(assessMappingQuality(next));
  };

  const handleApplyMappingAndReparse = () => {
    if (!workbook || !mapping) return;
    const rows = workbook.sheets[activeSheet] ?? [];
    let savedMsg: string | undefined;
    if (autoLearnOnReparse && templateCustomer.trim()) {
      const saved = saveCustomerTemplate(
        headerRowIdx,
        mapping,
        templateCustomer,
        templateName,
        consolidate
      );
      if (saved) {
        savedMsg = `Applied mapping & saved format "${saved.customer} — ${saved.templateName}".`;
      }
    }
    loadRowsIntoClassifier(rows, headerRowIdx, mapping, consolidate, savedMsg);
  };

  const saveEntryToCache = (item: BomLineItem) => {
    const norm = normalizeMpn(item.mpn);
    if (!norm) return;
    const entry: PartCacheEntry = {
      normalizedMpn: norm,
      mpn: item.mpn,
      manufacturer: item.manufacturer,
      description: item.description,
      packageCase: item.packageFootprint,
      mountingType:
        item.category === 'SMD'
          ? 'Surface Mount'
          : item.category === 'TH'
            ? 'Through Hole'
            : item.category,
      category: item.category,
      thRouting: item.thRouting,
      pinCount: item.pinCount,
      xrayFlag: item.xrayFlag,
      finePitchFlag: item.finePitchFlag,
      suggestedMechOpId: item.suggestedMechOpId,
      source: 'manual',
      datasheetUrl: item.datasheetUrl,
      productUrl: item.productUrl,
      updatedAt: new Date().toISOString(),
    };
    onUpdatePartCache({ ...partCache, [norm]: entry });
  };

  const updateBomItem = (id: string, patch: Partial<BomLineItem>, rememberNow = false) => {
    onChangeQuote((q) => {
      let updated: BomLineItem | undefined;
      const bomItems = q.bomItems.map((it) => {
        if (it.id !== id) return it;
        updated = {
          ...it,
          ...patch,
          source: patch.category || patch.thRouting ? 'manual' : it.source,
          confidence: patch.category ? 'high' : it.confidence,
        };
        return updated;
      });
      if (rememberNow && updated && updated.mpn) {
        saveEntryToCache(updated);
      }
      return { ...q, bomItems };
    });
  };

  const promoteAlternate = (itemId: string, altIndex: number) => {
    onChangeQuote((q) => ({
      ...q,
      bomItems: q.bomItems.map((it) => {
        if (it.id !== itemId) return it;
        const alts = [...(it.alternates ?? [])];
        const chosen = alts[altIndex];
        if (!chosen) return it;
        alts.splice(altIndex, 1);
        if (it.manufacturer || it.mpn) {
          alts.push({
            manufacturer: it.manufacturer,
            mpn: it.mpn,
          });
        }
        return {
          ...it,
          manufacturer: chosen.manufacturer,
          mpn: chosen.mpn,
          alternates: alts,
          apiNotes: chosen.status ? `Promoted (${chosen.status})` : 'Promoted alternate',
        };
      }),
    }));
    onNotify('Alternate promoted to primary MPN.');
  };

  const runOnlineLookup = async (targetItems: BomLineItem[]) => {
    const queryMpns: string[] = [];
    const seenNorm = new Set<string>();
    for (const t of targetItems) {
      const candidate =
        t.mpn.trim() ||
        (t.alternates ?? []).find((a) => a.mpn.trim())?.mpn.trim() ||
        '';
      if (!candidate) continue;
      const norm = normalizeMpn(candidate);
      if (norm && !seenNorm.has(norm)) {
        seenNorm.add(norm);
        queryMpns.push(candidate);
      }
    }
    if (queryMpns.length === 0) {
      onNotify('No valid MPNs selected for lookup.', 'warn');
      return;
    }
    if (!desktopAvailable) {
      onNotify('Live API lookups require running the desktop .exe backend.', 'warn');
      return;
    }
    setLookupRunning(true);
    setLookupProgress({ done: 0, total: queryMpns.length });
    let matched = 0;
    const hitMap = new Map<string, Parameters<typeof mergeApiLookupResult>[1]>();
    try {
      for (let i = 0; i < queryMpns.length; i += 3) {
        const chunk = queryMpns.slice(i, i + 3);
        const results = await dataService.lookupPartsOnline(chunk, false);
        for (const r of results) {
          hitMap.set(normalizeMpn(r.mpn), r);
          if (r.found) matched++;
        }
        setLookupProgress({
          done: Math.min(i + chunk.length, queryMpns.length),
          total: queryMpns.length,
        });
      }
      onChangeQuote((q) => ({
        ...q,
        bomItems: q.bomItems.map((it) => {
          const hit =
            hitMap.get(normalizeMpn(it.mpn)) ??
            (it.alternates ?? [])
              .map((a) => hitMap.get(normalizeMpn(a.mpn)))
              .find((h) => h?.found);
          if (!hit) return it;
          return mergeApiLookupResult(it, hit);
        }),
      }));
      const freshCache = await dataService.loadPartCache();
      onUpdatePartCache(freshCache);
      onNotify(`Online lookup complete: ${matched} of ${queryMpns.length} MPNs matched.`);
    } catch (err) {
      onNotify(`Lookup failed: ${(err as Error).message}`, 'error');
    } finally {
      setLookupRunning(false);
    }
  };

  const copyRefDes = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copied Ref Designators to clipboard.');
    } catch {
      onNotify('Clipboard unavailable in this context.', 'warn');
    }
  };

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quote.bomItems
      .filter((it) => catFilter === 'ALL' || it.category === catFilter)
      .filter((it) => confFilter === 'ALL' || it.confidence === confFilter)
      .filter((it) => {
        if (!term) return true;
        const altMatch = (it.alternates ?? []).some(
          (a) =>
            a.mpn.toLowerCase().includes(term) ||
            a.manufacturer.toLowerCase().includes(term) ||
            (a.customerPartNumber ?? '').toLowerCase().includes(term)
        );
        return (
          (it.findNumber ?? '').toLowerCase().includes(term) ||
          (it.customerPartNumber ?? '').toLowerCase().includes(term) ||
          it.mpn.toLowerCase().includes(term) ||
          it.manufacturer.toLowerCase().includes(term) ||
          it.description.toLowerCase().includes(term) ||
          it.refDes.toLowerCase().includes(term) ||
          it.packageFootprint.toLowerCase().includes(term) ||
          it.assemblyGroup.toLowerCase().includes(term) ||
          altMatch
        );
      });
  }, [quote.bomItems, search, catFilter, confFilter]);

  const selectedList = quote.bomItems.filter((it) => selectedIds[it.id]);

  const applyBomToQuote = () => {
    onChangeQuote((q) => {
      const next: QuoteRecord = {
        ...q,
        totalCodes: summary.activeCodes,
        smt: {
          ...q.smt,
          machineBuild: summary.smdParts > 0,
          codes: summary.smdCodes,
          parts: summary.smdParts,
          xrayParts: summary.xrayParts,
          complexity: summary.suggestedComplexity,
          handSolder: summary.handSolderSmtParts > 0 ? true : q.smt.handSolder,
          handSolderParts: summary.handSolderSmtParts,
        },
        thruHole: {
          ...q.thruHole,
          bwAssembly: summary.bwParts > 0,
          bwCodes: summary.bwCodes,
          bwComponents: summary.bwParts,
          preppedMilSpecPartsPer: summary.milSpecPrepParts,
          preppedPartsKitting:
            summary.milSpecPrepParts > 0 ? true : q.thruHole.preppedPartsKitting,
        },
        waveSs: {
          ...q.waveSs,
          wave: summary.bwParts > 0 ? true : q.waveSs.wave,
          selectiveSolder: summary.ssParts > 0 ? true : q.waveSs.selectiveSolder,
          ssParts: summary.ssParts,
          ssPinsToSolder: summary.ssPins,
        },
        aw: {
          ...q.aw,
          enabled: summary.awParts > 0 ? true : q.aw.enabled,
          installParts: summary.awParts,
        },
        finalAssembly: {
          ...q.finalAssembly,
          labels: summary.labelPackParts > 0 ? summary.labelPackParts : q.finalAssembly.labels,
        },
      };

      if (includeSuggestedMech && summary.suggestedMechanicalItems.length > 0) {
        const nextLevels = structuredClone(q.mechanical.levels);
        for (const s of summary.suggestedMechanicalItems) {
          const exists = nextLevels.some((l) =>
            l.items.some((it) => it.sourceBomItemId === s.bomItemId)
          );
          if (exists) continue;
          const targetLvl =
            nextLevels.find((l) => l.name.toLowerCase() === s.assemblyGroup.toLowerCase()) ??
            nextLevels.find((l) =>
              s.suggestedCategory === 'Wires, Cables & Harnesses'
                ? l.name.toLowerCase().includes('cable')
                : l.name.toLowerCase().includes('box')
            ) ??
            nextLevels[0];
          if (targetLvl) {
            targetLvl.items.push({
              id: makeId('mi'),
              station: targetLvl.name.slice(0, 6).toUpperCase(),
              description: `${s.mpn ? s.mpn + ' — ' : ''}${s.description}${s.isAsRequired ? ' (AR)' : ''}`,
              category: s.suggestedCategory,
              operationId: s.suggestedOperationId,
              operationName: s.suggestedOperationName,
              setupMinutesOverride: null,
              runMinutesOverride: null,
              quantity: s.qty,
              complexity: 2,
              sourceBomItemId: s.bomItemId,
            });
          }
        }
        next.mechanical = { enabled: true, levels: nextLevels };
      }

      return next;
    });
    if (includeSuggestedSteps && onApplyBomProcessSteps) {
      onApplyBomProcessSteps(suggestStepTypesFromBom(summary));
    }
    setShowApplyModal(false);
    onNotify(
      'BOM counts applied to quote' +
        (includeSuggestedSteps && onApplyBomProcessSteps ? ', process flow' : '') +
        (includeSuggestedMech ? ' & Mechanical Builder.' : '.')
    );
  };

  const sheetRows = workbook?.sheets[activeSheet] ?? [];
  const headerCells = sheetRows[headerRowIdx] ?? [];
  const previewRows = sheetRows.slice(headerRowIdx + 1, headerRowIdx + 6);
  const allColCount = useMemo(() => {
    let maxCols = headerCells.length;
    for (const r of previewRows) {
      if (Array.isArray(r) && r.length > maxCols) maxCols = r.length;
    }
    return maxCols;
  }, [headerCells, previewRows]);

  const visiblePreviewColIndices = useMemo(() => {
    if (!mapping || allColCount === 0) return [];
    if (allColCount <= 14 || showAllPreviewCols) {
      return Array.from({ length: allColCount }, (_, i) => i);
    }
    const set = new Set<number>();
    for (const { key } of MAPPER_FIELDS) {
      const idx = mapping[key];
      if (idx !== null && idx >= 0 && idx < allColCount) set.add(idx);
    }
    let added = 0;
    for (let i = 0; i < allColCount && added < 12; i++) {
      const hasContent =
        String(headerCells[i] ?? '').trim() !== '' ||
        previewRows.some((r) => Array.isArray(r) && String(r[i] ?? '').trim() !== '');
      if (hasContent && !set.has(i)) {
        set.add(i);
        added++;
      }
    }
    return [...set].sort((a, b) => a - b);
  }, [mapping, allColCount, showAllPreviewCols, headerCells, previewRows]);

  return (
    <div className="space-y-5">
      {/* Upload Dropzone & Sample Action */}
      <div
        className="cyient-card p-6 border-2 border-dashed border-[#009CA6]/40 bg-[#F4FBFB] flex flex-wrap items-center justify-between gap-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#009CA6]/15 text-[#007377] flex items-center justify-center">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-[#373A3D]">
              Upload Customer BOM (.xlsx, .xls, .csv, .tsv)
            </h3>
            <p className="text-xs text-[#53565A]">
              Auto-maps known formats, lets you pick columns directly on a live preview when headers are unclear, and remembers each customer&apos;s format.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv,.tsv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = '';
            }}
          />
          <button onClick={() => fileRef.current?.click()} className="cyient-btn-primary text-xs">
            <Upload className="w-4 h-4" /> Choose BOM File
          </button>
          <button onClick={loadSampleBom} className="cyient-btn-secondary text-xs">
            <Sparkles className="w-4 h-4 text-[#009CA6]" /> Load Sample Multi-Level BOM
          </button>
        </div>
      </div>

      {/* Sheet, Template Picker & Interactive Visual Column Mapper */}
      {workbook && mapping && (
        <BomColumnMapperPanel
          quote={quote}
          standards={standards}
          workbook={workbook}
          activeSheet={activeSheet}
          sheetRows={sheetRows}
          headerCells={headerCells}
          previewRows={previewRows}
          allColCount={allColCount}
          visiblePreviewColIndices={visiblePreviewColIndices}
          headerRowIdx={headerRowIdx}
          setHeaderRowIdx={setHeaderRowIdx}
          mapping={mapping}
          setMapping={setMapping}
          consolidate={consolidate}
          setConsolidate={setConsolidate}
          totalRawRowsDisplay={totalRawRowsDisplay}
          showMapper={showMapper}
          setShowMapper={setShowMapper}
          matchedTemplate={matchedTemplate}
          setMatchedTemplate={setMatchedTemplate}
          mappingQuality={mappingQuality}
          setMappingQuality={setMappingQuality}
          templateCustomer={templateCustomer}
          setTemplateCustomer={setTemplateCustomer}
          templateName={templateName}
          setTemplateName={setTemplateName}
          autoLearnOnReparse={autoLearnOnReparse}
          setAutoLearnOnReparse={setAutoLearnOnReparse}
          showAllPreviewCols={showAllPreviewCols}
          setShowAllPreviewCols={setShowAllPreviewCols}
          applySheetDetection={applySheetDetection}
          loadRowsIntoClassifier={loadRowsIntoClassifier}
          handleAssignColumnRole={handleAssignColumnRole}
          handleApplyMappingAndReparse={handleApplyMappingAndReparse}
          saveCustomerTemplate={saveCustomerTemplate}
          onChangeQuote={onChangeQuote}
          onNotify={onNotify}
        />
      )}

      {/* 8 Category KPI Cards, Enrichment Bar, Search & Classification Table */}
      {quote.bomItems.length > 0 && (
        <BomClassificationTable
          quote={quote}
          summary={summary}
          partCache={partCache}
          activeProviders={activeProviders}
          lookupRunning={lookupRunning}
          lookupProgress={lookupProgress}
          selectedList={selectedList}
          filteredItems={filteredItems}
          search={search}
          setSearch={setSearch}
          catFilter={catFilter}
          setCatFilter={setCatFilter}
          confFilter={confFilter}
          setConfFilter={setConfFilter}
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
          expandedAltIds={expandedAltIds}
          setExpandedAltIds={setExpandedAltIds}
          expandedRefIds={expandedRefIds}
          setExpandedRefIds={setExpandedRefIds}
          bulkCategory={bulkCategory}
          setBulkCategory={setBulkCategory}
          bulkRouting={bulkRouting}
          setBulkRouting={setBulkRouting}
          runOnlineLookup={runOnlineLookup}
          updateBomItem={updateBomItem}
          promoteAlternate={promoteAlternate}
          copyRefDes={copyRefDes}
          onChangeQuote={onChangeQuote}
          onOpenApplyModal={() => setShowApplyModal(true)}
          onContinueToFlow={onContinueToFlow}
          onNotify={onNotify}
        />
      )}

      {/* Apply BOM to Quote Preview Diff Modal */}
      {showApplyModal && (
        <BomApplyModal
          quote={quote}
          summary={summary}
          includeSuggestedMech={includeSuggestedMech}
          setIncludeSuggestedMech={setIncludeSuggestedMech}
          includeSuggestedSteps={includeSuggestedSteps}
          setIncludeSuggestedSteps={setIncludeSuggestedSteps}
          showProcessStepOption={Boolean(onApplyBomProcessSteps)}
          onApply={applyBomToQuote}
          onClose={() => setShowApplyModal(false)}
        />
      )}
    </div>
  );
}

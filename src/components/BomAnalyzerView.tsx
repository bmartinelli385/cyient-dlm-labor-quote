import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Globe,
  Loader2,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { makeId } from '../data/defaultStandards';
import { SAMPLE_BOM_ROWS } from '../data/sampleQuotes';
import { dataService } from '../services/dataService';
import type {
  ApiConfig,
  BomCategory,
  BomLineItem,
  PartCacheEntry,
  ProcessStandards,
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
  autoMapColumns,
  detectHeaderRow,
  extractRawBomItems,
  parseWorkbookBuffer,
  type ColumnMapping,
  type ParsedWorkbook,
} from '../utils/bomParser';

interface BomAnalyzerViewProps {
  quote: QuoteRecord;
  standards: ProcessStandards;
  partCache: Record<string, PartCacheEntry>;
  apiConfig: ApiConfig;
  desktopAvailable: boolean;
  onChangeQuote: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onUpdatePartCache: (next: Record<string, PartCacheEntry>) => void;
  onNotify: (msg: string, tone?: 'success' | 'warn' | 'error') => void;
}

const BOM_CATEGORIES: Array<{ id: BomCategory; label: string; color: string }> = [
  { id: 'SMD', label: 'SMD', color: 'bg-teal-50 text-teal-800 border-teal-200' },
  { id: 'TH', label: 'Thru-Hole', color: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'Mechanical', label: 'Mechanical', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'Chemical', label: 'Chemical', color: 'bg-purple-50 text-purple-800 border-purple-200' },
  { id: 'Cable', label: 'Cable/Wire', color: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { id: 'PCB', label: 'PCB Bare', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { id: 'LabelPack', label: 'Label/Pack', color: 'bg-orange-50 text-orange-800 border-orange-200' },
  { id: 'DNP', label: 'DNP/Ref', color: 'bg-slate-100 text-slate-600 border-slate-300' },
];

export function BomAnalyzerView({
  quote,
  standards,
  partCache,
  apiConfig,
  desktopAvailable,
  onChangeQuote,
  onUpdatePartCache,
  onNotify,
}: BomAnalyzerViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [headerRowIdx, setHeaderRowIdx] = useState<number>(0);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [showMapper, setShowMapper] = useState(false);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | BomCategory>('ALL');
  const [confFilter, setConfFilter] = useState<'ALL' | 'low' | 'medium' | 'high'>('ALL');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [bulkCategory, setBulkCategory] = useState<BomCategory>('SMD');
  const [bulkRouting, setBulkRouting] = useState<ThRouting>('BW');

  const [lookupRunning, setLookupRunning] = useState(false);
  const [lookupProgress, setLookupProgress] = useState({ done: 0, total: 0 });
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [includeSuggestedMech, setIncludeSuggestedMech] = useState(true);

  const summary = useMemo(
    () => summarizeBomForQuote(quote.bomItems, standards),
    [quote.bomItems, standards]
  );

  const activeProviders = useMemo(() => {
    const list: string[] = [];
    if (apiConfig.digikeyClientId && apiConfig.digikeyClientSecret) list.push('DigiKey v4');
    if (apiConfig.mouserApiKey) list.push('Mouser');
    if (apiConfig.enableFindChipsFallback) list.push('FindChips');
    return list;
  }, [apiConfig]);

  const loadRowsIntoClassifier = (rows: unknown[][], hdrIdx: number, colMap: ColumnMapping) => {
    const raw = extractRawBomItems(rows, hdrIdx, colMap);
    const classified = raw.map((r) => classifyBomItem(r, partCache));
    onChangeQuote((q) => ({ ...q, bomItems: classified }));
    setSelectedIds({});
    onNotify(`Parsed & classified ${classified.length} BOM line items.`);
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
      const rows = parsed.sheets[firstSheet];
      const detectedHdr = detectHeaderRow(rows);
      const detectedMap = autoMapColumns(rows[detectedHdr] ?? []);
      setWorkbook(parsed);
      setActiveSheet(firstSheet);
      setHeaderRowIdx(detectedHdr);
      setMapping(detectedMap);
      setShowMapper(true);
      loadRowsIntoClassifier(rows, detectedHdr, detectedMap);
    } catch (err) {
      onNotify(`Failed to parse BOM: ${(err as Error).message}`, 'error');
    }
  };

  const loadSampleBom = () => {
    const parsed: ParsedWorkbook = {
      sheetNames: ['Sample Multi-Level BOM'],
      sheets: { 'Sample Multi-Level BOM': SAMPLE_BOM_ROWS },
    };
    const hdr = detectHeaderRow(SAMPLE_BOM_ROWS);
    const colMap = autoMapColumns(SAMPLE_BOM_ROWS[hdr]);
    setWorkbook(parsed);
    setActiveSheet('Sample Multi-Level BOM');
    setHeaderRowIdx(hdr);
    setMapping(colMap);
    setShowMapper(false);
    loadRowsIntoClassifier(SAMPLE_BOM_ROWS, hdr, colMap);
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
      mountingType: item.category === 'SMD' ? 'Surface Mount' : item.category === 'TH' ? 'Through Hole' : item.category,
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

  const runOnlineLookup = async (targetItems: BomLineItem[]) => {
    const uniqueMpns = [...new Set(targetItems.map((t) => t.mpn.trim()).filter(Boolean))];
    if (uniqueMpns.length === 0) {
      onNotify('No valid MPNs selected for lookup.', 'warn');
      return;
    }
    if (!desktopAvailable) {
      onNotify('Live API lookups require running the desktop .exe backend.', 'warn');
      return;
    }
    setLookupRunning(true);
    setLookupProgress({ done: 0, total: uniqueMpns.length });
    let matched = 0;
    const hitMap = new Map<string, ReturnType<typeof Object>>();
    try {
      // Chunk into small batches of 3 for responsive progress updates
      for (let i = 0; i < uniqueMpns.length; i += 3) {
        const chunk = uniqueMpns.slice(i, i + 3);
        const results = await dataService.lookupPartsOnline(chunk, false);
        for (const r of results) {
          hitMap.set(normalizeMpn(r.mpn), r);
          if (r.found) matched++;
        }
        setLookupProgress({ done: Math.min(i + chunk.length, uniqueMpns.length), total: uniqueMpns.length });
      }
      onChangeQuote((q) => ({
        ...q,
        bomItems: q.bomItems.map((it) => {
          const hit = hitMap.get(normalizeMpn(it.mpn));
          if (!hit) return it;
          return mergeApiLookupResult(it, hit as Parameters<typeof mergeApiLookupResult>[1]);
        }),
      }));
      // Refresh local part cache from backend
      const freshCache = await dataService.loadPartCache();
      onUpdatePartCache(freshCache);
      onNotify(`Online lookup complete: ${matched} of ${uniqueMpns.length} MPNs matched.`);
    } catch (err) {
      onNotify(`Lookup failed: ${(err as Error).message}`, 'error');
    } finally {
      setLookupRunning(false);
    }
  };

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quote.bomItems
      .filter((it) => catFilter === 'ALL' || it.category === catFilter)
      .filter((it) => confFilter === 'ALL' || it.confidence === confFilter)
      .filter((it) => {
        if (!term) return true;
        return (
          it.mpn.toLowerCase().includes(term) ||
          it.description.toLowerCase().includes(term) ||
          it.refDes.toLowerCase().includes(term) ||
          it.packageFootprint.toLowerCase().includes(term) ||
          it.assemblyGroup.toLowerCase().includes(term)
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
          preppedPartsKitting: summary.milSpecPrepParts > 0 ? true : q.thruHole.preppedPartsKitting,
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
    setShowApplyModal(false);
    onNotify('BOM counts applied to Quote Builder' + (includeSuggestedMech ? ' & Mechanical Builder.' : '.'));
  };

  const sheetRows = workbook?.sheets[activeSheet] ?? [];
  const headerCells = sheetRows[headerRowIdx] ?? [];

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
            <h3 className="font-bold text-sm text-[#373A3D]">Upload Customer BOM (.xlsx, .xls, .csv, .tsv)</h3>
            <p className="text-xs text-[#53565A]">
              Auto-skips title blocks, parses multi-level assemblies &amp; &ldquo;AR&rdquo; chemicals, flags BGA/QFN X-Ray &amp; fine-pitch parts, and routes TH (BW/SS/AW).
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

      {/* Collapsible Sheet & Column Mapper */}
      {workbook && mapping && (
        <div className="cyient-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-bold text-[#373A3D]">Sheet:</span>
              <select
                className="cyient-input w-56 text-xs py-1"
                value={activeSheet}
                onChange={(e) => {
                  const s = e.target.value;
                  const rows = workbook.sheets[s];
                  const hdr = detectHeaderRow(rows);
                  const colMap = autoMapColumns(rows[hdr] ?? []);
                  setActiveSheet(s);
                  setHeaderRowIdx(hdr);
                  setMapping(colMap);
                  loadRowsIntoClassifier(rows, hdr, colMap);
                }}
              >
                {workbook.sheetNames.map((s) => (
                  <option key={s} value={s}>{s}</option>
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
                  const idx = Math.max(0, Math.min(sheetRows.length - 1, (parseInt(e.target.value, 10) || 1) - 1));
                  setHeaderRowIdx(idx);
                  setMapping(autoMapColumns(sheetRows[idx] ?? []));
                }}
              />
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setShowMapper((v) => !v)} className="cyient-btn-secondary text-xs py-1">
                {showMapper ? 'Hide Column Map' : 'Edit Column Map'}
              </button>
              <button
                onClick={() => loadRowsIntoClassifier(sheetRows, headerRowIdx, mapping)}
                className="cyient-btn-primary text-xs py-1"
              >
                Re-parse BOM
              </button>
            </div>
          </div>

          {showMapper && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-[#ECEEEF]">
              {(Object.keys(mapping) as Array<keyof ColumnMapping>).map((field) => (
                <div key={field}>
                  <label className="cyient-label capitalize">{field.replace(/([A-Z])/g, ' $1')}</label>
                  <select
                    className="cyient-input text-xs py-1"
                    value={mapping[field] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? null : Number(e.target.value);
                      setMapping((prev) => (prev ? { ...prev, [field]: val } : prev));
                    }}
                  >
                    <option value="">(Unmapped)</option>
                    {headerCells.map((h, colIdx) => (
                      <option key={colIdx} value={colIdx}>
                        Col {colIdx + 1}: {String(h || '(blank)').slice(0, 28)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8 Category KPI Cards */}
      {quote.bomItems.length > 0 && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            <div className="cyient-card p-3 border-t-2 border-t-teal-500">
              <div className="text-[10px] font-bold uppercase text-teal-800">SMD</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.smdParts}</div>
              <div className="text-[10px] text-[#53565A]">{summary.smdCodes} codes • {summary.xrayParts} X-Ray</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-sky-500">
              <div className="text-[10px] font-bold uppercase text-sky-800">Thru-Hole</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.thParts}</div>
              <div className="text-[10px] text-[#53565A]">BW {summary.bwParts} • SS {summary.ssParts} • AW {summary.awParts}</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-amber-500">
              <div className="text-[10px] font-bold uppercase text-amber-800">Mechanical</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.mechParts}</div>
              <div className="text-[10px] text-[#53565A]">{summary.mechCodes} codes</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-purple-500">
              <div className="text-[10px] font-bold uppercase text-purple-800">Chemicals</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.chemicalCodes}</div>
              <div className="text-[10px] text-[#53565A]">{summary.chemicalArLines} &ldquo;AR&rdquo; lines</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-indigo-500">
              <div className="text-[10px] font-bold uppercase text-indigo-800">Cable/Wire</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.cableParts}</div>
              <div className="text-[10px] text-[#53565A]">{summary.cableCodes} codes</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-emerald-500">
              <div className="text-[10px] font-bold uppercase text-emerald-800">PCB Bare</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.pcbCodes}</div>
              <div className="text-[10px] text-[#53565A]">Bare board</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-orange-500">
              <div className="text-[10px] font-bold uppercase text-orange-800">Labels/Pack</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.labelPackParts}</div>
              <div className="text-[10px] text-[#53565A]">{summary.labelPackCodes} codes</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-slate-400">
              <div className="text-[10px] font-bold uppercase text-slate-600">DNP / Ref</div>
              <div className="font-mono text-lg font-bold text-slate-500">{summary.dnpCodes}</div>
              <div className="text-[10px] text-[#53565A]">Excluded</div>
            </div>
          </div>

          {/* Enrichment & Apply Bar */}
          <div className="cyient-card p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                <Database className="w-3.5 h-3.5 text-[#009CA6]" />
                Cache: {Object.keys(partCache).length} MPNs
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#E6F5F6] text-[#007377] font-semibold">
                <Globe className="w-3.5 h-3.5" />
                {activeProviders.length > 0 ? activeProviders.join(' → ') : 'Offline heuristics only'}
              </span>
              <button
                disabled={lookupRunning || summary.lowConfidenceCount === 0}
                onClick={() =>
                  void runOnlineLookup(
                    quote.bomItems.filter((it) => it.confidence === 'low' && it.category !== 'DNP')
                  )
                }
                className="cyient-btn-secondary text-xs py-1 disabled:opacity-40"
              >
                {lookupRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                Lookup Low-Confidence ({summary.lowConfidenceCount})
              </button>
              <button
                disabled={lookupRunning || selectedList.length === 0}
                onClick={() => void runOnlineLookup(selectedList)}
                className="cyient-btn-secondary text-xs py-1 disabled:opacity-40"
              >
                Lookup Selected ({selectedList.length})
              </button>
              {lookupRunning && (
                <span className="font-mono text-[11px] text-[#007377]">
                  Checking {lookupProgress.done}/{lookupProgress.total}...
                </span>
              )}
            </div>

            <button onClick={() => setShowApplyModal(true)} className="cyient-btn-primary text-xs">
              <CheckCircle2 className="w-4 h-4" />
              Apply BOM to Quote
            </button>
          </div>

          {/* Search, Filters & Bulk Actions */}
          <div className="cyient-card p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-[#53565A] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  className="cyient-input pl-8 text-xs py-1.5"
                  placeholder="Filter MPN, RefDes, desc, package..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="cyient-input w-36 text-xs py-1.5"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as 'ALL' | BomCategory)}
              >
                <option value="ALL">All Categories</option>
                {BOM_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
              <select
                className="cyient-input w-36 text-xs py-1.5"
                value={confFilter}
                onChange={(e) => setConfFilter(e.target.value as 'ALL' | 'low' | 'medium' | 'high')}
              >
                <option value="ALL">All Confidence</option>
                <option value="low">Low Confidence</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            {selectedList.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs bg-[#E6F5F6] px-3 py-1 rounded-lg border border-[#99E0E5]">
                <span className="font-bold text-[#007377]">{selectedList.length} selected:</span>
                <select
                  className="cyient-input w-28 text-xs py-0.5"
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value as BomCategory)}
                >
                  {BOM_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    onChangeQuote((q) => ({
                      ...q,
                      bomItems: q.bomItems.map((it) =>
                        selectedIds[it.id]
                          ? {
                              ...it,
                              category: bulkCategory,
                              thRouting: bulkCategory === 'TH' ? (it.thRouting ?? 'BW') : null,
                              source: 'manual',
                              confidence: 'high',
                            }
                          : it
                      ),
                    }));
                    setSelectedIds({});
                  }}
                  className="cyient-btn-primary text-[11px] py-0.5 px-2"
                >
                  Set Category
                </button>
                <select
                  className="cyient-input w-20 text-xs py-0.5"
                  value={bulkRouting}
                  onChange={(e) => setBulkRouting(e.target.value as ThRouting)}
                >
                  <option value="BW">BW</option>
                  <option value="SS">SS</option>
                  <option value="AW">AW</option>
                </select>
                <button
                  onClick={() => {
                    onChangeQuote((q) => ({
                      ...q,
                      bomItems: q.bomItems.map((it) =>
                        selectedIds[it.id] && it.category === 'TH'
                          ? { ...it, thRouting: bulkRouting, source: 'manual' }
                          : it
                      ),
                    }));
                  }}
                  className="cyient-btn-secondary text-[11px] py-0.5 px-2"
                >
                  Set TH Route
                </button>
              </div>
            )}
          </div>

          {/* Classification Table */}
          <div className="cyient-card overflow-hidden">
            <div className="overflow-x-auto matrix-scroll max-h-[55vh]">
              <table className="w-full text-[11px] border-collapse min-w-[1160px]">
                <thead className="sticky top-0 z-10 bg-[#F8FAFB] border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                  <tr>
                    <th className="py-2.5 px-2 w-8">
                      <input
                        type="checkbox"
                        checked={filteredItems.length > 0 && filteredItems.every((it) => selectedIds[it.id])}
                        onChange={(e) => {
                          const next: Record<string, boolean> = {};
                          if (e.target.checked) {
                            for (const it of filteredItems) next[it.id] = true;
                          }
                          setSelectedIds(next);
                        }}
                        className="accent-[#009CA6]"
                      />
                    </th>
                    <th className="py-2.5 px-2 w-24">Level / Group</th>
                    <th className="py-2.5 px-2 w-20">RefDes</th>
                    <th className="py-2.5 px-2 w-36">MPN</th>
                    <th className="py-2.5 px-2">Description / Pkg</th>
                    <th className="py-2.5 px-2 w-14 text-right">Qty</th>
                    <th className="py-2.5 px-2 w-28">Category</th>
                    <th className="py-2.5 px-2 w-20">TH Route</th>
                    <th className="py-2.5 px-2 w-14 text-right">Pins</th>
                    <th className="py-2.5 px-2 w-28">Flags</th>
                    <th className="py-2.5 px-2 w-24">Source / Conf</th>
                    <th className="py-2.5 px-2 w-16 text-center">Cache</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {filteredItems.map((it) => {
                    const catMeta = BOM_CATEGORIES.find((c) => c.id === it.category)!;
                    return (
                      <tr key={it.id} className={`hover:bg-[#F7FBFB] ${it.category === 'DNP' ? 'opacity-60' : ''}`}>
                        <td className="py-1.5 px-2">
                          <input
                            type="checkbox"
                            checked={!!selectedIds[it.id]}
                            onChange={(e) =>
                              setSelectedIds((prev) => ({ ...prev, [it.id]: e.target.checked }))
                            }
                            className="accent-[#009CA6]"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <span className="font-mono text-[10px] text-[#53565A]">{it.level || '—'}</span>
                          <div className="text-[10px] font-semibold text-[#373A3D] truncate max-w-[96px]">
                            {it.assemblyGroup}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[10px] text-[#373A3D] truncate max-w-[85px]" title={it.refDes}>
                          {it.refDes || '—'}
                        </td>
                        <td className="py-1.5 px-2 font-mono font-semibold text-[#007377] truncate max-w-[150px]" title={it.mpn}>
                          {it.mpn || '—'}
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="text-[#373A3D] truncate max-w-[260px]" title={it.description}>{it.description}</div>
                          <div className="text-[10px] text-[#53565A] font-mono">
                            {it.packageFootprint || 'No pkg'} {it.apiNotes ? `• ${it.apiNotes}` : ''}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold">
                          {it.isAsRequired ? (
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px]">AR</span>
                          ) : (
                            it.qtyPerAssembly
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border w-full cursor-pointer ${catMeta.color}`}
                            value={it.category}
                            onChange={(e) => {
                              const nextCat = e.target.value as BomCategory;
                              updateBomItem(
                                it.id,
                                {
                                  category: nextCat,
                                  thRouting: nextCat === 'TH' ? (it.thRouting ?? 'BW') : null,
                                },
                                it.rememberMpn
                              );
                            }}
                          >
                            {BOM_CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          {it.category === 'TH' ? (
                            <select
                              className="cyient-input text-[11px] py-0.5 px-1"
                              value={it.thRouting ?? 'BW'}
                              onChange={(e) =>
                                updateBomItem(it.id, { thRouting: e.target.value as ThRouting }, it.rememberMpn)
                              }
                            >
                              <option value="BW">BW</option>
                              <option value="SS">SS</option>
                              <option value="AW">AW</option>
                            </select>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          {it.category === 'TH' ? (
                            <input
                              type="number"
                              min={0}
                              className="cyient-input text-[11px] py-0.5 px-1 text-right font-mono w-12"
                              value={it.pinCount}
                              onChange={(e) =>
                                updateBomItem(it.id, { pinCount: Math.max(0, parseInt(e.target.value, 10) || 0) })
                              }
                            />
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="flex flex-wrap gap-1">
                            {it.category === 'SMD' && (
                              <>
                                <button
                                  onClick={() => updateBomItem(it.id, { xrayFlag: !it.xrayFlag }, it.rememberMpn)}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                                    it.xrayFlag ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white text-slate-400 border-slate-200'
                                  }`}
                                >
                                  XRAY
                                </button>
                                <button
                                  onClick={() =>
                                    updateBomItem(it.id, { handSolderSmtFlag: !it.handSolderSmtFlag })
                                  }
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                                    it.handSolderSmtFlag ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-white text-slate-400 border-slate-200'
                                  }`}
                                >
                                  HAND
                                </button>
                              </>
                            )}
                            {it.finePitchFlag && (
                              <span className="px-1 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800">FP</span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize ${
                              it.confidence === 'high'
                                ? 'bg-emerald-50 text-emerald-700'
                                : it.confidence === 'medium'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {it.source} • {it.confidence}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            disabled={!it.mpn}
                            onClick={() => {
                              const nextRemember = !it.rememberMpn;
                              updateBomItem(it.id, { rememberMpn: nextRemember }, nextRemember);
                              if (nextRemember) {
                                onNotify(`Saved ${it.mpn} to local part cache.`);
                              }
                            }}
                            title="Save MPN classification to learned part cache"
                            className={`p-1 rounded cursor-pointer disabled:opacity-30 ${
                              it.rememberMpn ? 'text-[#007377] bg-[#E6F5F6]' : 'text-slate-400 hover:bg-slate-100'
                            }`}
                          >
                            <Database className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Apply BOM to Quote Preview Diff Modal */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-[#E2E5E9]">
            <div className="px-5 py-4 bg-[#373A3D] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">Apply Classified BOM to Quote</h3>
                <p className="text-xs text-slate-300">Review changes before updating PCBA &amp; Mechanical counts.</p>
              </div>
              <button onClick={() => setShowApplyModal(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                    <th className="py-2">Quote Field</th>
                    <th className="py-2 text-right">Current</th>
                    <th className="py-2 text-right">New from BOM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF] font-mono">
                  <tr><td className="py-1.5 font-sans">Total Unique Codes</td><td className="text-right">{quote.totalCodes}</td><td className="text-right font-bold text-[#007377]">{summary.activeCodes}</td></tr>
                  <tr><td className="py-1.5 font-sans">SMT Codes</td><td className="text-right">{quote.smt.codes}</td><td className="text-right font-bold text-[#007377]">{summary.smdCodes}</td></tr>
                  <tr><td className="py-1.5 font-sans">SMT Parts / Placements</td><td className="text-right">{quote.smt.parts}</td><td className="text-right font-bold text-[#007377]">{summary.smdParts}</td></tr>
                  <tr><td className="py-1.5 font-sans">X-Ray Parts (BGA/QFN/LGA)</td><td className="text-right">{quote.smt.xrayParts}</td><td className="text-right font-bold text-[#007377]">{summary.xrayParts}</td></tr>
                  <tr><td className="py-1.5 font-sans">Suggested SMT Complexity</td><td className="text-right">Level {quote.smt.complexity}</td><td className="text-right font-bold text-[#007377]">Level {summary.suggestedComplexity}</td></tr>
                  <tr><td className="py-1.5 font-sans">TH Before-Wave Codes / Parts</td><td className="text-right">{quote.thruHole.bwCodes} / {quote.thruHole.bwComponents}</td><td className="text-right font-bold text-[#007377]">{summary.bwCodes} / {summary.bwParts}</td></tr>
                  <tr><td className="py-1.5 font-sans">Selective Solder Parts / Pins</td><td className="text-right">{quote.waveSs.ssParts} / {quote.waveSs.ssPinsToSolder}</td><td className="text-right font-bold text-[#007377]">{summary.ssParts} / {summary.ssPins}</td></tr>
                  <tr><td className="py-1.5 font-sans">After-Wave Install Parts</td><td className="text-right">{quote.aw.installParts}</td><td className="text-right font-bold text-[#007377]">{summary.awParts}</td></tr>
                  <tr><td className="py-1.5 font-sans">Labels</td><td className="text-right">{quote.finalAssembly.labels}</td><td className="text-right font-bold text-[#007377]">{summary.labelPackParts > 0 ? summary.labelPackParts : quote.finalAssembly.labels}</td></tr>
                </tbody>
              </table>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#373A3D] bg-[#E6F5F6] p-3 rounded-lg border border-[#99E0E5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSuggestedMech}
                  onChange={(e) => setIncludeSuggestedMech(e.target.checked)}
                  className="accent-[#009CA6]"
                />
                Also append {summary.suggestedMechanicalItems.length} suggested Mechanical / Chemical / Cable / Label operations to Mechanical Builder (skips duplicates)
              </label>
            </div>
            <div className="px-5 py-3 bg-[#F8FAFB] border-t border-[#E2E5E9] flex justify-end gap-2">
              <button onClick={() => setShowApplyModal(false)} className="cyient-btn-secondary text-xs">Cancel</button>
              <button onClick={applyBomToQuote} className="cyient-btn-primary text-xs">Apply to Quote</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

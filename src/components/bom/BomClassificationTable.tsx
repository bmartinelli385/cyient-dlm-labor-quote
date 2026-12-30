import { Fragment, type Dispatch, type SetStateAction } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Globe,
  Loader2,
  Search,
} from 'lucide-react';
import type {
  BomCategory,
  BomLineItem,
  BomSummary,
  PartCacheEntry,
  QuoteRecord,
  ThRouting,
} from '../../types/quote';
import { BOM_CATEGORIES, getAltStatusBadge } from './bomConstants';

interface BomClassificationTableProps {
  quote: QuoteRecord;
  summary: BomSummary;
  partCache: Record<string, PartCacheEntry>;
  activeProviders: string[];
  lookupRunning: boolean;
  lookupProgress: { done: number; total: number };
  selectedList: BomLineItem[];
  filteredItems: BomLineItem[];
  search: string;
  setSearch: (val: string) => void;
  catFilter: 'ALL' | BomCategory;
  setCatFilter: (val: 'ALL' | BomCategory) => void;
  confFilter: 'ALL' | 'low' | 'medium' | 'high';
  setConfFilter: (val: 'ALL' | 'low' | 'medium' | 'high') => void;
  selectedIds: Record<string, boolean>;
  setSelectedIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  expandedAltIds: Record<string, boolean>;
  setExpandedAltIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  expandedRefIds: Record<string, boolean>;
  setExpandedRefIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  bulkCategory: BomCategory;
  setBulkCategory: (val: BomCategory) => void;
  bulkRouting: ThRouting;
  setBulkRouting: (val: ThRouting) => void;
  runOnlineLookup: (targetItems: BomLineItem[]) => Promise<void>;
  updateBomItem: (id: string, patch: Partial<BomLineItem>, rememberNow?: boolean) => void;
  promoteAlternate: (itemId: string, altIndex: number) => void;
  copyRefDes: (text: string) => Promise<void>;
  onChangeQuote: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onOpenApplyModal: () => void;
  onContinueToFlow?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'warn' | 'error') => void;
}

export function BomClassificationTable({
  quote,
  summary,
  partCache,
  activeProviders,
  lookupRunning,
  lookupProgress,
  selectedList,
  filteredItems,
  search,
  setSearch,
  catFilter,
  setCatFilter,
  confFilter,
  setConfFilter,
  selectedIds,
  setSelectedIds,
  expandedAltIds,
  setExpandedAltIds,
  expandedRefIds,
  setExpandedRefIds,
  bulkCategory,
  setBulkCategory,
  bulkRouting,
  setBulkRouting,
  runOnlineLookup,
  updateBomItem,
  promoteAlternate,
  copyRefDes,
  onChangeQuote,
  onOpenApplyModal,
  onContinueToFlow,
  onNotify,
}: BomClassificationTableProps) {
  const setShowApplyModal = (val: boolean) => {
    if (val) onOpenApplyModal();
  };

  return (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            <div className="cyient-card p-3 border-t-2 border-t-teal-500">
              <div className="text-[10px] font-bold uppercase text-teal-800">SMD</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.smdParts}</div>
              <div className="text-[10px] text-[#53565A]">
                {summary.smdCodes} codes • {summary.xrayParts} X-Ray
              </div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-sky-500">
              <div className="text-[10px] font-bold uppercase text-sky-800">Thru-Hole</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.thParts}</div>
              <div className="text-[10px] text-[#53565A]">
                BW {summary.bwParts} • SS {summary.ssParts} • AW {summary.awParts}
              </div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-amber-500">
              <div className="text-[10px] font-bold uppercase text-amber-800">Mechanical</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">{summary.mechParts}</div>
              <div className="text-[10px] text-[#53565A]">{summary.mechCodes} codes</div>
            </div>
            <div className="cyient-card p-3 border-t-2 border-t-purple-500">
              <div className="text-[10px] font-bold uppercase text-purple-800">Chemicals</div>
              <div className="font-mono text-lg font-bold text-[#373A3D]">
                {summary.chemicalCodes}
              </div>
              <div className="text-[10px] text-[#53565A]">
                {summary.chemicalArLines} &ldquo;AR&rdquo; lines
              </div>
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
              <div className="font-mono text-lg font-bold text-[#373A3D]">
                {summary.labelPackParts}
              </div>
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
                {activeProviders.length > 0
                  ? activeProviders.join(' → ')
                  : 'Offline heuristics only'}
              </span>
              <button
                disabled={lookupRunning || summary.lowConfidenceCount === 0}
                onClick={() =>
                  void runOnlineLookup(
                    quote.bomItems.filter(
                      (it) => it.confidence === 'low' && it.category !== 'DNP'
                    )
                  )
                }
                className="cyient-btn-secondary text-xs py-1 disabled:opacity-40"
              >
                {lookupRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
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

            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => setShowApplyModal(true)} className="cyient-btn-primary text-xs">
                <CheckCircle2 className="w-4 h-4" />
                Apply BOM to Quote
              </button>
              {onContinueToFlow && (
                <button onClick={onContinueToFlow} className="cyient-btn-secondary text-xs">
                  Continue to Flow &amp; Labor &rarr;
                </button>
              )}
            </div>
          </div>

          {/* Search, Filters & Bulk Actions */}
          <div className="cyient-card p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative w-72">
                <Search className="w-3.5 h-3.5 text-[#53565A] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  className="cyient-input pl-8 text-xs py-1.5"
                  placeholder="Search FN, CPN, Mfr, MPN, alts, RefDes..."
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
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                className="cyient-input w-36 text-xs py-1.5"
                value={confFilter}
                onChange={(e) =>
                  setConfFilter(e.target.value as 'ALL' | 'low' | 'medium' | 'high')
                }
              >
                <option value="ALL">All Confidence</option>
                <option value="low">Low Confidence</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <span className="text-[11px] text-[#53565A] font-mono">
                Showing {filteredItems.length} of {quote.bomItems.length}
              </span>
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
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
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
            <div className="overflow-x-auto matrix-scroll max-h-[60vh]">
              <table className="w-full text-[11px] border-collapse min-w-[1440px]">
                <thead className="sticky top-0 z-10 bg-[#F8FAFB] border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                  <tr>
                    <th className="py-2.5 px-2 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredItems.length > 0 &&
                          filteredItems.every((it) => selectedIds[it.id])
                        }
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
                    <th className="py-2.5 px-2 w-16">FN</th>
                    <th className="py-2.5 px-2 w-32">Customer P/N</th>
                    <th className="py-2.5 px-2 w-60">Description</th>
                    <th className="py-2.5 px-2 w-16 text-right">Qty</th>
                    <th className="py-2.5 px-2 w-52">Manufacturer &amp; MPN</th>
                    <th className="py-2.5 px-2 w-52">Ref Designators</th>
                    <th className="py-2.5 px-2 w-28">Category</th>
                    <th className="py-2.5 px-2 w-18">TH Route</th>
                    <th className="py-2.5 px-2 w-14 text-right">Pins</th>
                    <th className="py-2.5 px-2 w-24">Flags</th>
                    <th className="py-2.5 px-2 w-24">Source / Conf</th>
                    <th className="py-2.5 px-2 w-12 text-center">Cache</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {filteredItems.map((it) => {
                    const catMeta = BOM_CATEGORIES.find((c) => c.id === it.category) ?? BOM_CATEGORIES[0];
                    const alts = it.alternates ?? [];
                    const refList = it.refDesList ?? (it.refDes ? [it.refDes] : []);
                    const mergedCount = it.mergedRowCount ?? 1;
                    const altExpanded = !!expandedAltIds[it.id];
                    const refExpanded = !!expandedRefIds[it.id];
                    const refPreview =
                      refList.length > 4
                        ? `${refList.slice(0, 4).join(', ')}`
                        : refList.join(', ') || '—';

                    return (
                      <Fragment key={it.id}>
                        <tr
                          className={`hover:bg-[#F7FBFB] align-top ${it.category === 'DNP' ? 'opacity-60' : ''}`}
                        >
                          <td className="py-2 px-2">
                            <input
                              type="checkbox"
                              checked={!!selectedIds[it.id]}
                              onChange={(e) =>
                                setSelectedIds((prev) => ({ ...prev, [it.id]: e.target.checked }))
                              }
                              className="accent-[#009CA6]"
                            />
                          </td>

                          <td className="py-2 px-2">
                            <div className="font-mono font-bold text-[#373A3D]">
                              {it.findNumber || '—'}
                            </div>
                            {it.level && (
                              <span className="inline-block mt-0.5 px-1 rounded bg-slate-100 text-slate-600 text-[9px] font-mono">
                                L{it.level}
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-2">
                            <div
                              className="font-mono font-bold text-[#007377] break-all"
                              title={it.customerPartNumber}
                            >
                              {it.customerPartNumber || '—'}
                            </div>
                            {it.partType && (
                              <div className="text-[9px] text-[#53565A] truncate max-w-[120px]">
                                {it.partType}
                              </div>
                            )}
                          </td>

                          <td className="py-2 px-2">
                            <div
                              className="text-[#373A3D] leading-snug line-clamp-2"
                              title={it.description}
                            >
                              {it.description || '—'}
                            </div>
                            <div className="text-[10px] text-[#53565A] font-mono mt-0.5">
                              {it.packageFootprint || ''}
                              {it.uom ? `${it.packageFootprint ? ' • ' : ''}${it.uom}` : ''}
                              {it.apiNotes ? ` • ${it.apiNotes}` : ''}
                            </div>
                          </td>

                          <td className="py-2 px-2 text-right font-mono">
                            {it.isAsRequired ? (
                              <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                                AR
                              </span>
                            ) : (
                              <div className="font-bold text-[#373A3D]">{it.qtyPerAssembly}</div>
                            )}
                            {mergedCount > 1 && (
                              <div
                                className="inline-block mt-0.5 px-1 rounded bg-[#E6F5F6] text-[#007377] text-[9px] font-semibold"
                                title={`Consolidated from ${mergedCount} raw BOM rows`}
                              >
                                ×{mergedCount} rows
                              </div>
                            )}
                          </td>

                          <td className="py-2 px-2">
                            <div
                              className="font-semibold text-[#373A3D] truncate max-w-[200px]"
                              title={it.manufacturer}
                            >
                              {it.manufacturer || (
                                <span className="text-slate-300 font-normal">—</span>
                              )}
                            </div>
                            <div
                              className="font-mono text-[#007377] truncate max-w-[200px]"
                              title={it.mpn}
                            >
                              {it.mpn || <span className="text-slate-300">—</span>}
                            </div>
                            {alts.length > 0 && (
                              <button
                                onClick={() =>
                                  setExpandedAltIds((prev) => ({
                                    ...prev,
                                    [it.id]: !prev[it.id],
                                  }))
                                }
                                className="mt-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold hover:bg-indigo-100 cursor-pointer"
                              >
                                {altExpanded ? (
                                  <ChevronDown className="w-2.5 h-2.5" />
                                ) : (
                                  <ChevronRight className="w-2.5 h-2.5" />
                                )}
                                +{alts.length} alt{alts.length === 1 ? '' : 's'}
                              </button>
                            )}
                          </td>

                          <td className="py-2 px-2">
                            <div className="flex items-start justify-between gap-1">
                              <div className="font-mono text-[10px] text-[#373A3D] leading-snug break-words">
                                {refExpanded ? refList.join(', ') : refPreview}
                                {refList.length > 4 && !refExpanded && (
                                  <button
                                    onClick={() =>
                                      setExpandedRefIds((prev) => ({ ...prev, [it.id]: true }))
                                    }
                                    className="ml-1 text-[#007377] font-sans font-bold hover:underline cursor-pointer"
                                  >
                                    +{refList.length - 4} more
                                  </button>
                                )}
                                {refList.length > 4 && refExpanded && (
                                  <button
                                    onClick={() =>
                                      setExpandedRefIds((prev) => ({ ...prev, [it.id]: false }))
                                    }
                                    className="ml-1 text-[#007377] font-sans font-bold hover:underline cursor-pointer"
                                  >
                                    collapse
                                  </button>
                                )}
                              </div>
                              {refList.length > 0 && (
                                <button
                                  onClick={() => void copyRefDes(refList.join(', '))}
                                  title="Copy all Ref Designators"
                                  className="p-0.5 text-slate-400 hover:text-[#007377] hover:bg-[#E6F5F6] rounded shrink-0 cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>

                          <td className="py-2 px-2">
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
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-2 px-2">
                            {it.category === 'TH' ? (
                              <select
                                className="cyient-input text-[11px] py-0.5 px-1"
                                value={it.thRouting ?? 'BW'}
                                onChange={(e) =>
                                  updateBomItem(
                                    it.id,
                                    { thRouting: e.target.value as ThRouting },
                                    it.rememberMpn
                                  )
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

                          <td className="py-2 px-2 text-right">
                            {it.category === 'TH' ? (
                              <input
                                type="number"
                                min={0}
                                className="cyient-input text-[11px] py-0.5 px-1 text-right font-mono w-12"
                                value={it.pinCount}
                                onChange={(e) =>
                                  updateBomItem(it.id, {
                                    pinCount: Math.max(0, parseInt(e.target.value, 10) || 0),
                                  })
                                }
                              />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>

                          <td className="py-2 px-2">
                            <div className="flex flex-wrap gap-1">
                              {it.category === 'SMD' && (
                                <>
                                  <button
                                    onClick={() =>
                                      updateBomItem(
                                        it.id,
                                        { xrayFlag: !it.xrayFlag },
                                        it.rememberMpn
                                      )
                                    }
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                                      it.xrayFlag
                                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                                        : 'bg-white text-slate-400 border-slate-200'
                                    }`}
                                  >
                                    XRAY
                                  </button>
                                  <button
                                    onClick={() =>
                                      updateBomItem(it.id, {
                                        handSolderSmtFlag: !it.handSolderSmtFlag,
                                      })
                                    }
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                                      it.handSolderSmtFlag
                                        ? 'bg-rose-100 text-rose-800 border-rose-300'
                                        : 'bg-white text-slate-400 border-slate-200'
                                    }`}
                                  >
                                    HAND
                                  </button>
                                </>
                              )}
                              {it.finePitchFlag && (
                                <span className="px-1 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800">
                                  FP
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-2 px-2">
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

                          <td className="py-2 px-2 text-center">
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
                                it.rememberMpn
                                  ? 'text-[#007377] bg-[#E6F5F6]'
                                  : 'text-slate-400 hover:bg-slate-100'
                              }`}
                            >
                              <Database className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>

                        {altExpanded && alts.length > 0 && (
                          <tr className="bg-indigo-50/40">
                            <td colSpan={13} className="px-6 py-2.5">
                              <div className="text-[10px] font-bold uppercase text-indigo-800 mb-1.5">
                                Approved Alternates for {it.customerPartNumber || it.mpn} ({alts.length})
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                {alts.map((alt, idx) => (
                                  <div
                                    key={`${alt.manufacturer}-${alt.mpn}-${idx}`}
                                    className="bg-white border border-indigo-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-semibold text-[#373A3D] truncate">
                                          {alt.manufacturer || 'Unknown Mfr'}
                                        </span>
                                        {alt.status && (
                                          <span
                                            className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${getAltStatusBadge(alt)}`}
                                          >
                                            {alt.status}
                                          </span>
                                        )}
                                      </div>
                                      <div className="font-mono text-[11px] text-[#007377] truncate">
                                        {alt.mpn || '—'}
                                      </div>
                                      {alt.customerPartNumber && (
                                        <div className="text-[9px] text-[#53565A] font-mono">
                                          Alt CPN: {alt.customerPartNumber}
                                        </div>
                                      )}
                                      {alt.notes && (
                                        <div
                                          className="text-[9px] text-[#53565A] truncate"
                                          title={alt.notes}
                                        >
                                          {alt.notes}
                                        </div>
                                      )}
                                    </div>
                                    <button
                                      onClick={() => promoteAlternate(it.id, idx)}
                                      className="cyient-btn-secondary text-[10px] py-1 px-2 shrink-0"
                                    >
                                      Use as Primary
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
  );
}

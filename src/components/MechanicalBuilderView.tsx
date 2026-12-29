import { useMemo, useState } from 'react';
import {
  Copy,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { makeId, MECHANICAL_CATEGORIES } from '../data/defaultStandards';
import type {
  ComplexityLevel,
  MechanicalCategory,
  MechanicalLineItem,
  ProcessStandards,
  QuoteCalculationResult,
  QuoteRecord,
} from '../types/quote';
import { summarizeBomForQuote } from '../utils/bomClassifier';
import { fmtNumber } from '../utils/format';

interface MechanicalBuilderViewProps {
  quote: QuoteRecord;
  calc: QuoteCalculationResult;
  standards: ProcessStandards;
  onChange: (updater: (q: QuoteRecord) => QuoteRecord) => void;
}

export function MechanicalBuilderView({
  quote,
  calc,
  standards,
  onChange,
}: MechanicalBuilderViewProps) {
  const [activeLevelId, setActiveLevelId] = useState<string>(
    quote.mechanical.levels[0]?.id ?? ''
  );
  const [showBomModal, setShowBomModal] = useState(false);
  const [selectedSuggestions, setSelectedSuggestions] = useState<Record<string, boolean>>({});
  const [targetLevelMap, setTargetLevelMap] = useState<Record<string, string>>({});

  const activeLevel =
    quote.mechanical.levels.find((l) => l.id === activeLevelId) ??
    quote.mechanical.levels[0];

  const bomSummary = useMemo(
    () => summarizeBomForQuote(quote.bomItems, standards),
    [quote.bomItems, standards]
  );

  const opMap = useMemo(
    () => new Map(standards.mechanicalCatalog.map((op) => [op.id, op])),
    [standards.mechanicalCatalog]
  );

  const primaryTier = calc.tiers.find((t) => t.quoteQty > 0) ?? calc.controlTier;
  const setupAmortSec =
    primaryTier.kitQty > 0
      ? (calc.mechanicalTotalSetupMinPerTopLot * 60) / primaryTier.kitQty
      : 0;

  const openBomSuggest = () => {
    const initialChecked: Record<string, boolean> = {};
    const initialTarget: Record<string, string> = {};
    for (const s of bomSummary.suggestedMechanicalItems) {
      const alreadyAdded = quote.mechanical.levels.some((lvl) =>
        lvl.items.some((it) => it.sourceBomItemId === s.bomItemId)
      );
      initialChecked[s.bomItemId] = !alreadyAdded;
      const matchLvl =
        quote.mechanical.levels.find(
          (l) => l.name.toLowerCase() === s.assemblyGroup.toLowerCase()
        ) ??
        quote.mechanical.levels.find(
          (l) =>
            (s.suggestedCategory === 'Wires, Cables & Harnesses' &&
              l.name.toLowerCase().includes('cable')) ||
            l.name.toLowerCase().includes('box')
        ) ??
        quote.mechanical.levels[0];
      if (matchLvl) initialTarget[s.bomItemId] = matchLvl.id;
    }
    setSelectedSuggestions(initialChecked);
    setTargetLevelMap(initialTarget);
    setShowBomModal(true);
  };

  const applyBomSuggestions = () => {
    onChange((q) => {
      const nextLevels = structuredClone(q.mechanical.levels);
      for (const s of bomSummary.suggestedMechanicalItems) {
        if (!selectedSuggestions[s.bomItemId]) continue;
        const targetId = targetLevelMap[s.bomItemId] ?? nextLevels[0]?.id;
        const lvl = nextLevels.find((l) => l.id === targetId);
        if (!lvl) continue;
        lvl.items.push({
          id: makeId('mi'),
          station: lvl.name.slice(0, 6).toUpperCase(),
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
      return {
        ...q,
        mechanical: { ...q.mechanical, enabled: true, levels: nextLevels },
      };
    });
    setShowBomModal(false);
  };

  const addOperationRow = (category?: MechanicalCategory) => {
    if (!activeLevel) return;
    const cat = category ?? 'Hardware & Fasteners';
    const firstOp = standards.mechanicalCatalog.find((op) => op.category === cat);
    const newItem: MechanicalLineItem = {
      id: makeId('mi'),
      station: activeLevel.name.slice(0, 6).toUpperCase(),
      description: '',
      category: cat,
      operationId: firstOp?.id ?? null,
      operationName: firstOp?.name ?? 'Custom Operation',
      setupMinutesOverride: null,
      runMinutesOverride: null,
      quantity: 1,
      complexity: 1,
    };
    onChange((q) => ({
      ...q,
      mechanical: {
        ...q.mechanical,
        levels: q.mechanical.levels.map((l) =>
          l.id === activeLevel.id ? { ...l, items: [...l.items, newItem] } : l
        ),
      },
    }));
  };

  const updateItem = (itemId: string, updater: (item: MechanicalLineItem) => MechanicalLineItem) => {
    if (!activeLevel) return;
    onChange((q) => ({
      ...q,
      mechanical: {
        ...q.mechanical,
        levels: q.mechanical.levels.map((l) =>
          l.id === activeLevel.id
            ? { ...l, items: l.items.map((it) => (it.id === itemId ? updater(it) : it)) }
            : l
        ),
      },
    }));
  };

  const addSubAssembly = () => {
    const newLvl = {
      id: makeId('lvl'),
      name: `Sub-Assy ${quote.mechanical.levels.length + 1}`,
      description: 'Custom mechanical sub-assembly',
      qtyPerTopAssembly: 1,
      items: [],
    };
    onChange((q) => ({
      ...q,
      mechanical: { ...q.mechanical, levels: [...q.mechanical.levels, newLvl] },
    }));
    setActiveLevelId(newLvl.id);
  };

  return (
    <div className="space-y-5">
      {/* KPI Rollup Header */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="cyient-card p-4">
          <div className="text-[11px] font-bold uppercase text-[#53565A]">Enabled in Quote</div>
          <label className="mt-1.5 flex items-center gap-2 text-sm font-bold text-[#373A3D] cursor-pointer">
            <input
              type="checkbox"
              checked={quote.mechanical.enabled}
              onChange={(e) =>
                onChange((q) => ({
                  ...q,
                  mechanical: { ...q.mechanical, enabled: e.target.checked },
                }))
              }
              className="accent-[#009CA6] w-4 h-4"
            />
            {quote.mechanical.enabled ? 'Active' : 'Excluded'}
          </label>
        </div>
        <div className="cyient-card p-4">
          <div className="text-[11px] font-bold uppercase text-[#53565A]">Total Run Min / Top Unit</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#373A3D]">
            {fmtNumber(calc.mechanicalTotalRunMinPerTopUnit, 2)} min
          </div>
          <div className="text-[11px] text-[#53565A]">Before IPC &amp; Learning Curve</div>
        </div>
        <div className="cyient-card p-4">
          <div className="text-[11px] font-bold uppercase text-[#53565A]">Total Setup Min / Lot</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#373A3D]">
            {fmtNumber(calc.mechanicalTotalSetupMinPerTopLot, 1)} min
          </div>
          <div className="text-[11px] font-mono text-[#53565A]">
            {fmtNumber(setupAmortSec, 1)} sec/u @ kit {primaryTier.kitQty}
          </div>
        </div>
        <div className="cyient-card p-4 bg-[#E6F5F6] border-[#99E0E5]">
          <div className="text-[11px] font-bold uppercase text-[#007377]">Mech Hrs / Unit (Primary)</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#007377]">
            {fmtNumber(calc.mechanicalTotalHrsPerTopUnitAtPrimaryTier, 4)} hrs
          </div>
          <div className="text-[11px] text-[#007377]">Auto-synced to Quote &amp; Depts</div>
        </div>
        <div className="cyient-card p-4 flex flex-col justify-center">
          <button
            onClick={openBomSuggest}
            className="cyient-btn-primary w-full text-xs"
            disabled={bomSummary.suggestedMechanicalItems.length === 0}
          >
            <Sparkles className="w-4 h-4" />
            Suggest from BOM ({bomSummary.suggestedMechanicalItems.length})
          </button>
          {bomSummary.suggestedMechanicalItems.length === 0 && (
            <span className="text-[10px] text-[#53565A] text-center mt-1">
              Upload a BOM first to auto-suggest
            </span>
          )}
        </div>
      </div>

      {/* Multi-level Sub-Assembly Tabs */}
      <div className="cyient-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEEEF] pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {quote.mechanical.levels.map((lvl) => {
              const lvlCalc = calc.mechanicalLevels.find((c) => c.levelId === lvl.id);
              const active = lvl.id === activeLevel?.id;
              return (
                <button
                  key={lvl.id}
                  onClick={() => setActiveLevelId(lvl.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'bg-[#009CA6] text-white border-[#009CA6]'
                      : 'bg-[#F8FAFB] text-[#373A3D] border-[#E2E5E9] hover:bg-[#E6F5F6]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{lvl.name}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[#007377] border border-[#E2E5E9]'
                    }`}
                  >
                    {fmtNumber(lvlCalc?.runMinPerTopUnit ?? 0, 1)}m • {lvl.items.length}
                  </span>
                </button>
              );
            })}
          </div>
          <button onClick={addSubAssembly} className="cyient-btn-secondary text-xs">
            <Plus className="w-3.5 h-3.5" /> Add Sub-Assembly
          </button>
        </div>

        {/* Active Level Header Editor */}
        {activeLevel && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-[#F8FAFB] p-3 rounded-lg border border-[#E2E5E9]">
              <div className="md:col-span-3">
                <label className="cyient-label">Level Name</label>
                <input
                  className="cyient-input text-xs font-semibold"
                  value={activeLevel.name}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      mechanical: {
                        ...q.mechanical,
                        levels: q.mechanical.levels.map((l) =>
                          l.id === activeLevel.id ? { ...l, name: e.target.value } : l
                        ),
                      },
                    }))
                  }
                />
              </div>
              <div className="md:col-span-5">
                <label className="cyient-label">Description</label>
                <input
                  className="cyient-input text-xs"
                  value={activeLevel.description}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      mechanical: {
                        ...q.mechanical,
                        levels: q.mechanical.levels.map((l) =>
                          l.id === activeLevel.id ? { ...l, description: e.target.value } : l
                        ),
                      },
                    }))
                  }
                />
              </div>
              <div className="md:col-span-2">
                <label className="cyient-label">Qty / Top Unit</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  className="cyient-input text-xs font-mono text-right"
                  value={activeLevel.qtyPerTopAssembly}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      mechanical: {
                        ...q.mechanical,
                        levels: q.mechanical.levels.map((l) =>
                          l.id === activeLevel.id
                            ? { ...l, qtyPerTopAssembly: Math.max(0, parseFloat(e.target.value) || 0) }
                            : l
                        ),
                      },
                    }))
                  }
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  disabled={quote.mechanical.levels.length <= 1}
                  onClick={() => {
                    if (window.confirm(`Delete sub-assembly "${activeLevel.name}" and its operations?`)) {
                      const remaining = quote.mechanical.levels.filter((l) => l.id !== activeLevel.id);
                      onChange((q) => ({
                        ...q,
                        mechanical: { ...q.mechanical, levels: remaining },
                      }));
                      setActiveLevelId(remaining[0]?.id ?? '');
                    }
                  }}
                  className="cyient-btn-secondary text-xs text-rose-600 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove Level
                </button>
              </div>
            </div>

            {/* Quick-Add Category Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase text-[#53565A] mr-1">Quick Add:</span>
              {MECHANICAL_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => addOperationRow(cat)}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white border border-[#D1D5DB] text-[#373A3D] hover:bg-[#E6F5F6] hover:border-[#009CA6] hover:text-[#007377] transition cursor-pointer"
                >
                  + {cat.split('&')[0].trim()}
                </button>
              ))}
            </div>

            {/* Operations Table */}
            <div className="overflow-x-auto matrix-scroll">
              <table className="w-full text-xs border-collapse min-w-[1040px]">
                <thead>
                  <tr className="bg-[#F8FAFB] border-y border-[#E2E5E9] text-[10px] font-bold uppercase tracking-wider text-[#53565A] text-left">
                    <th className="py-2.5 px-2 w-20">Station</th>
                    <th className="py-2.5 px-2 w-44">Description</th>
                    <th className="py-2.5 px-2 w-44">Category</th>
                    <th className="py-2.5 px-2 w-56">Operation / Sub-Task</th>
                    <th className="py-2.5 px-2 w-20 text-right">Setup (m)</th>
                    <th className="py-2.5 px-2 w-20 text-right">Run (m)</th>
                    <th className="py-2.5 px-2 w-16 text-right">Qty</th>
                    <th className="py-2.5 px-2 w-28">Complexity</th>
                    <th className="py-2.5 px-2 w-24 text-right">Total Run (m)</th>
                    <th className="py-2.5 px-2 w-16 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {activeLevel.items.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-[#53565A]">
                        No operations in <strong>{activeLevel.name}</strong>. Use the Quick Add chips above or click <strong>Suggest from BOM</strong>.
                      </td>
                    </tr>
                  ) : (
                    activeLevel.items.map((item) => {
                      const op = item.operationId ? opMap.get(item.operationId) : undefined;
                      const baseSetup = op?.setupMinutes ?? 0;
                      const baseRun = op?.runMinutesPerUnit ?? 0;
                      const setupVal = item.setupMinutesOverride ?? baseSetup;
                      const runVal = item.runMinutesOverride ?? baseRun;
                      const compFac = standards.complexityTables.mechanical[item.complexity] ?? 1;
                      const rowRunTotal = runVal * item.quantity * compFac;
                      const catOps = standards.mechanicalCatalog.filter(
                        (o) => o.category === item.category
                      );

                      return (
                        <tr key={item.id} className="hover:bg-[#F9FCFC]">
                          <td className="py-2 px-1.5">
                            <input
                              className="cyient-input text-xs font-mono px-2 py-1"
                              value={item.station}
                              onChange={(e) =>
                                updateItem(item.id, (it) => ({ ...it, station: e.target.value }))
                              }
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              className="cyient-input text-xs px-2 py-1"
                              placeholder="Part / note..."
                              value={item.description}
                              onChange={(e) =>
                                updateItem(item.id, (it) => ({ ...it, description: e.target.value }))
                              }
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <select
                              className="cyient-input text-xs px-1.5 py-1"
                              value={item.category}
                              onChange={(e) => {
                                const newCat = e.target.value as MechanicalCategory;
                                const firstOp = standards.mechanicalCatalog.find(
                                  (o) => o.category === newCat
                                );
                                updateItem(item.id, (it) => ({
                                  ...it,
                                  category: newCat,
                                  operationId: firstOp?.id ?? null,
                                  operationName: firstOp?.name ?? 'Custom',
                                  setupMinutesOverride: null,
                                  runMinutesOverride: null,
                                }));
                              }}
                            >
                              {MECHANICAL_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-1.5">
                            <select
                              className="cyient-input text-xs px-1.5 py-1"
                              value={item.operationId ?? 'custom'}
                              onChange={(e) => {
                                const selected = opMap.get(e.target.value);
                                updateItem(item.id, (it) => ({
                                  ...it,
                                  operationId: selected ? selected.id : null,
                                  operationName: selected ? selected.name : 'Custom Operation',
                                  setupMinutesOverride: null,
                                  runMinutesOverride: null,
                                }));
                              }}
                            >
                              {catOps.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name} ({o.runMinutesPerUnit}m/{o.unitLabel})
                                </option>
                              ))}
                              <option value="custom">Custom Operation</option>
                            </select>
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="number"
                              min={0}
                              step={0.5}
                              title={`Standard setup: ${baseSetup} min`}
                              className={`cyient-input text-xs font-mono text-right px-1.5 py-1 ${
                                item.setupMinutesOverride !== null ? 'override-ring' : ''
                              }`}
                              value={setupVal}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value);
                                updateItem(item.id, (it) => ({
                                  ...it,
                                  setupMinutesOverride:
                                    Number.isFinite(v) && v !== baseSetup ? v : null,
                                }));
                              }}
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="number"
                              min={0}
                              step={0.05}
                              title={`Standard run: ${baseRun} min`}
                              className={`cyient-input text-xs font-mono text-right px-1.5 py-1 ${
                                item.runMinutesOverride !== null ? 'override-ring' : ''
                              }`}
                              value={runVal}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value);
                                updateItem(item.id, (it) => ({
                                  ...it,
                                  runMinutesOverride:
                                    Number.isFinite(v) && v !== baseRun ? v : null,
                                }));
                              }}
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              className="cyient-input text-xs font-mono text-right px-1.5 py-1"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItem(item.id, (it) => ({
                                  ...it,
                                  quantity: Math.max(0, parseFloat(e.target.value) || 0),
                                }))
                              }
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <select
                              className="cyient-input text-xs px-1.5 py-1"
                              value={item.complexity}
                              onChange={(e) =>
                                updateItem(item.id, (it) => ({
                                  ...it,
                                  complexity: Number(e.target.value) as ComplexityLevel,
                                }))
                              }
                            >
                              {([1, 2, 3, 4, 5] as ComplexityLevel[]).map((c) => (
                                <option key={c} value={c}>
                                  {c} ({standards.complexityTables.mechanical[c]}x)
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold text-[#007377]">
                            {fmtNumber(rowRunTotal, 2)}
                          </td>
                          <td className="py-2 px-1.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                title="Duplicate row"
                                onClick={() => {
                                  const clone = { ...item, id: makeId('mi'), sourceBomItemId: undefined };
                                  onChange((q) => ({
                                    ...q,
                                    mechanical: {
                                      ...q.mechanical,
                                      levels: q.mechanical.levels.map((l) =>
                                        l.id === activeLevel.id
                                          ? { ...l, items: [...l.items, clone] }
                                          : l
                                      ),
                                    },
                                  }));
                                }}
                                className="p-1 text-[#53565A] hover:bg-slate-100 rounded cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                title="Delete row"
                                onClick={() =>
                                  onChange((q) => ({
                                    ...q,
                                    mechanical: {
                                      ...q.mechanical,
                                      levels: q.mechanical.levels.map((l) =>
                                        l.id === activeLevel.id
                                          ? { ...l, items: l.items.filter((it) => it.id !== item.id) }
                                          : l
                                      ),
                                    },
                                  }))
                                }
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between text-xs text-[#53565A] pt-1">
              <span>Amber fields indicate per-quote time overrides vs. Process Standards catalog.</span>
              <span className="font-mono font-bold text-[#373A3D]">
                Level Rollup ({activeLevel.qtyPerTopAssembly}×/top):{' '}
                {fmtNumber(
                  calc.mechanicalLevels.find((c) => c.levelId === activeLevel.id)?.runMinPerTopUnit ?? 0,
                  2
                )}{' '}
                run min/top unit •{' '}
                {fmtNumber(
                  calc.mechanicalLevels.find((c) => c.levelId === activeLevel.id)?.setupMinPerTopLot ?? 0,
                  1
                )}{' '}
                setup min/lot
              </span>
            </div>
          </div>
        )}
      </div>

      {/* BOM Auto-Suggest Review Modal */}
      {showBomModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full overflow-hidden border border-[#E2E5E9]">
            <div className="px-5 py-4 bg-[#373A3D] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">Suggest Mechanical &amp; Chemical Operations from BOM</h3>
                <p className="text-xs text-slate-300">
                  Review matched items, choose target sub-assembly level, and click Add Selected.
                </p>
              </div>
              <button onClick={() => setShowBomModal(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                    <th className="py-2 w-8"></th>
                    <th className="py-2">BOM Item</th>
                    <th className="py-2 w-14 text-right">Qty</th>
                    <th className="py-2">Suggested Operation</th>
                    <th className="py-2 w-44">Target Sub-Assembly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {bomSummary.suggestedMechanicalItems.map((s) => (
                    <tr key={s.bomItemId}>
                      <td className="py-2">
                        <input
                          type="checkbox"
                          checked={!!selectedSuggestions[s.bomItemId]}
                          onChange={(e) =>
                            setSelectedSuggestions((prev) => ({
                              ...prev,
                              [s.bomItemId]: e.target.checked,
                            }))
                          }
                          className="accent-[#009CA6]"
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <div className="font-mono font-semibold text-[#373A3D]">{s.mpn || 'No MPN'}</div>
                        <div className="text-[#53565A]">{s.description}</div>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {s.isAsRequired ? 'AR (1)' : s.qty}
                      </td>
                      <td className="py-2 pr-3">
                        <div className="font-semibold text-[#007377]">{s.suggestedOperationName}</div>
                        <div className="text-[10px] text-[#53565A]">{s.suggestedCategory}</div>
                      </td>
                      <td className="py-2">
                        <select
                          className="cyient-input text-xs py-1"
                          value={targetLevelMap[s.bomItemId] ?? quote.mechanical.levels[0]?.id}
                          onChange={(e) =>
                            setTargetLevelMap((prev) => ({
                              ...prev,
                              [s.bomItemId]: e.target.value,
                            }))
                          }
                        >
                          {quote.mechanical.levels.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3 bg-[#F8FAFB] border-t border-[#E2E5E9] flex items-center justify-end gap-2">
              <button onClick={() => setShowBomModal(false)} className="cyient-btn-secondary text-xs">
                Cancel
              </button>
              <button onClick={applyBomSuggestions} className="cyient-btn-primary text-xs">
                Add Selected to Mechanical Builder
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

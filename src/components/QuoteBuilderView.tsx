import {
  AlertTriangle,
  ArrowRight,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  COMPLEXITY_LABELS,
  makeId,
  TRACEABILITY_LABELS,
} from '../data/defaultStandards';
import type {
  CoatingMaterial,
  ComplexityLevel,
  DimensionUnit,
  IpcClass,
  ProcessStandards,
  QuoteCalculationResult,
  QuoteRecord,
  TraceabilityLevel,
} from '../types/quote';
import { fmtCurrency, fmtNumber } from '../utils/format';

interface QuoteBuilderViewProps {
  quote: QuoteRecord;
  calc: QuoteCalculationResult;
  standards: ProcessStandards;
  onChange: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onNewQuote: () => void;
  onJumpToMechanical: () => void;
  onResetOverrides: () => void;
}

function ComplexitySelect({
  value,
  onChange,
}: {
  value: ComplexityLevel;
  onChange: (v: ComplexityLevel) => void;
}) {
  return (
    <select
      className="cyient-input"
      value={value}
      onChange={(e) => onChange(Number(e.target.value) as ComplexityLevel)}
    >
      {([1, 2, 3, 4, 5] as ComplexityLevel[]).map((lvl) => (
        <option key={lvl} value={lvl}>
          {COMPLEXITY_LABELS[lvl]}
        </option>
      ))}
    </select>
  );
}

export function QuoteBuilderView({
  quote,
  calc,
  standards,
  onChange,
  onNewQuote,
  onJumpToMechanical,
  onResetOverrides,
}: QuoteBuilderViewProps) {
  const numVal = (v: string) => {
    const n = parseFloat(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  const applyPreset = (presetId: string) => {
    const preset = standards.difficultyPresets.find((p) => p.id === presetId);
    if (!preset) return;
    onChange((q) => ({
      ...q,
      ipcClass: preset.defaultIpcClass ?? q.ipcClass,
      overrides: {
        ...q.overrides,
        presetId: preset.id,
        globalLearningCurve: preset.learningCurve,
        globalDifficultyFactor: preset.globalDifficultyFactor,
      },
    }));
  };

  const lcModelLabel =
    standards.learningCurve.model === 'wright-dejong'
      ? `Wright-DeJong · ${Math.round(standards.learningCurve.incompressibilityFactor * 100)}% floor`
      : standards.learningCurve.model === 'crawford'
        ? `Crawford · ${Math.round(standards.learningCurve.incompressibilityFactor * 100)}% floor`
        : 'Classic Wright';

  const panelWarningCount = calc.tiers.filter((t) => t.panelDivisibleWarning).length;

  return (
    <div className="space-y-5">
      {/* Sticky Quote Summary & Difficulty Preset Bar */}
      <div className="cyient-card p-4 sticky top-[68px] z-20 border-l-4 border-l-[#009CA6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#373A3D]">
              <SlidersHorizontal className="w-4 h-4 text-[#009CA6]" />
              Difficulty Preset:
            </div>
            <select
              className="cyient-input w-64 text-xs font-semibold"
              value={quote.overrides.presetId ?? 'custom'}
              onChange={(e) => {
                if (e.target.value !== 'custom') applyPreset(e.target.value);
              }}
            >
              {standards.difficultyPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              {quote.overrides.presetId === null && <option value="custom">Custom Overrides</option>}
            </select>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#53565A]">LC %:</span>
              <input
                type="number"
                min={50}
                max={120}
                step={1}
                placeholder="Dept"
                title="Leave blank to use per-department industry slopes (85–92%)"
                className={`cyient-input w-18 text-xs font-mono text-right ${
                  quote.overrides.globalLearningCurve !== null ? 'override-ring' : ''
                }`}
                value={
                  quote.overrides.globalLearningCurve === null
                    ? ''
                    : Number((quote.overrides.globalLearningCurve * 100).toFixed(1))
                }
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    onChange((q) => ({
                      ...q,
                      overrides: {
                        ...q.overrides,
                        presetId: null,
                        globalLearningCurve: null,
                      },
                    }));
                    return;
                  }
                  const pct = parseFloat(raw);
                  onChange((q) => ({
                    ...q,
                    overrides: {
                      ...q.overrides,
                      presetId: null,
                      globalLearningCurve: Number.isFinite(pct) ? pct / 100 : null,
                    },
                  }));
                }}
              />
              {quote.overrides.globalLearningCurve === null ? (
                <span className="text-[10px] font-semibold text-[#007377] bg-[#E6F5F6] border border-[#99E0E5] px-1.5 py-0.5 rounded-full whitespace-nowrap">
                  Dept 85–92%
                </span>
              ) : (
                <button
                  onClick={() =>
                    onChange((q) => ({
                      ...q,
                      overrides: {
                        ...q.overrides,
                        presetId: null,
                        globalLearningCurve: null,
                      },
                    }))
                  }
                  className="text-[10px] font-bold text-[#007377] hover:underline whitespace-nowrap cursor-pointer"
                  title="Clear global override and use per-department industry slopes"
                >
                  Use Dept
                </button>
              )}
              <span
                className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-[#53565A] border border-[#E2E5E9] whitespace-nowrap"
                title="Active learning curve formula (change in Standards & Settings → Departments & Matrices)"
              >
                {lcModelLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#53565A]">Diff Factor:</span>
              <input
                type="number"
                min={0.5}
                max={3}
                step={0.05}
                className={`cyient-input w-18 text-xs font-mono text-right ${
                  quote.overrides.globalDifficultyFactor !== 1 ? 'override-ring' : ''
                }`}
                value={quote.overrides.globalDifficultyFactor}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onChange((q) => ({
                    ...q,
                    overrides: {
                      ...q.overrides,
                      presetId: null,
                      globalDifficultyFactor: Number.isFinite(val) && val > 0 ? val : 1,
                    },
                  }));
                }}
              />
              <span className="text-xs text-[#53565A]">x</span>
            </div>

            {calc.overrideCount > 0 && (
              <span className="override-badge">
                {calc.overrideCount} override{calc.overrideCount === 1 ? '' : 's'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {panelWarningCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <AlertTriangle className="w-3.5 h-3.5" />
                {panelWarningCount} qty tier{panelWarningCount === 1 ? '' : 's'} not divisible by panel ({quote.panelQty}-up)
              </span>
            )}
            {calc.overrideCount > 0 && (
              <button onClick={onResetOverrides} className="cyient-btn-secondary text-xs py-1 px-2.5">
                <RotateCcw className="w-3.5 h-3.5" /> Reset Overrides
              </button>
            )}
            <button onClick={onNewQuote} className="cyient-btn-primary text-xs py-1.5 px-3">
              <Plus className="w-3.5 h-3.5" /> New Quote
            </button>
          </div>
        </div>

        {/* Qty Tier KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2 border-t border-[#ECEEEF]">
          {calc.tiers.map((t) => (
            <div
              key={t.id}
              className={`rounded-lg px-3 py-2 border ${
                t.panelDivisibleWarning
                  ? 'bg-rose-50 border-rose-300'
                  : 'bg-[#F8FAFB] border-[#E2E5E9]'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#53565A] gap-1">
                <span>Order {t.quoteQty.toLocaleString()}</span>
                <span className="font-mono whitespace-nowrap">
                  Kit {t.effectiveKitQty.toLocaleString()}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-[#007377]">
                {fmtCurrency(t.totalBurdenedLaborPerUnit)}
                <span className="text-[10px] font-normal text-[#53565A]">/u</span>
              </div>
              <div className="text-[10px] font-mono text-[#53565A]">
                {fmtNumber(t.stdLaborHrsPerUnit + t.testProgHrsPerUnit, 3)} hrs • {fmtCurrency(t.burdenedOrderTotal, 0)}
                {t.kitCount > 0 && (
                  <span className="ml-1 text-[#007377]">
                    ({Number.isInteger(t.kitCount) ? t.kitCount : t.kitCount.toFixed(1)} {t.kitCount === 1 ? 'kit' : 'kits'})
                  </span>
                )}
              </div>
            </div>
          ))}
          <div className="rounded-lg px-3 py-2 border bg-[#E6F5F6] border-[#99E0E5]">
            <div className="text-[10px] font-bold uppercase text-[#007377]">One-Time NRE</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#007377]">
              {fmtCurrency(calc.nre.nrePrice)}
            </div>
            <div className="text-[10px] font-mono text-[#007377]">
              {fmtNumber(calc.nre.totalSupportHours, 1)}h support + tooling
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: Assembly Info | Board Geometry | Quantity Tiers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Assembly Information */}
        <div className="cyient-card p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#373A3D] border-b border-[#ECEEEF] pb-2">
            Assembly Information &amp; Standards
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="cyient-label">Customer</label>
              <input
                className="cyient-input"
                placeholder="Customer name"
                value={quote.customer}
                onChange={(e) => onChange((q) => ({ ...q, customer: e.target.value }))}
              />
            </div>
            <div className="col-span-2">
              <label className="cyient-label">Part Number</label>
              <input
                className="cyient-input font-mono"
                placeholder="Assembly part number"
                value={quote.partNumber}
                onChange={(e) => onChange((q) => ({ ...q, partNumber: e.target.value }))}
              />
            </div>
            <div>
              <label className="cyient-label">Assy Rev</label>
              <input
                className="cyient-input font-mono"
                value={quote.assemblyRev}
                onChange={(e) => onChange((q) => ({ ...q, assemblyRev: e.target.value }))}
              />
            </div>
            <div>
              <label className="cyient-label">BOM Rev</label>
              <input
                className="cyient-input font-mono"
                value={quote.bomRev}
                onChange={(e) => onChange((q) => ({ ...q, bomRev: e.target.value }))}
              />
            </div>
            <div>
              <label className="cyient-label">Total Unique Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.totalCodes}
                onChange={(e) => onChange((q) => ({ ...q, totalCodes: numVal(e.target.value) }))}
              />
            </div>
            <div>
              <label className="cyient-label">Quote Needed By</label>
              <input
                type="date"
                className="cyient-input"
                value={quote.quoteNeededBy}
                onChange={(e) => onChange((q) => ({ ...q, quoteNeededBy: e.target.value }))}
              />
            </div>
            <div>
              <label className="cyient-label">IPC Class</label>
              <select
                className="cyient-input"
                value={quote.ipcClass}
                onChange={(e) =>
                  onChange((q) => ({ ...q, ipcClass: Number(e.target.value) as IpcClass }))
                }
              >
                <option value={1}>Class 1 (General)</option>
                <option value={2}>Class 2 (Dedicated)</option>
                <option value={3}>Class 3 (High-Rel)</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">Traceability Level</label>
              <select
                className="cyient-input"
                value={quote.traceabilityLevel}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    traceabilityLevel: Number(e.target.value) as TraceabilityLevel,
                  }))
                }
              >
                {([0, 1, 2, 3, 4] as TraceabilityLevel[]).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {TRACEABILITY_LABELS[lvl]}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#373A3D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.as9102FaiRequired}
                  onChange={(e) =>
                    onChange((q) => ({ ...q, as9102FaiRequired: e.target.checked }))
                  }
                  className="accent-[#009CA6]"
                />
                AS9102 First Article Inspection (FAI) Required
              </label>
            </div>
          </div>
        </div>

        {/* Board / Panel Geometry */}
        <div className="cyient-card p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#373A3D] border-b border-[#ECEEEF] pb-2">
            Board &amp; Panel Geometry
          </h3>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="cyient-label">Board Unit</label>
              <select
                className="cyient-input"
                value={quote.boardUnit}
                onChange={(e) =>
                  onChange((q) => ({ ...q, boardUnit: e.target.value as DimensionUnit }))
                }
              >
                <option value="in">in</option>
                <option value="mm">mm</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">Board L</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono"
                value={quote.boardLength}
                onChange={(e) => onChange((q) => ({ ...q, boardLength: numVal(e.target.value) }))}
              />
            </div>
            <div>
              <label className="cyient-label">Board W</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono"
                value={quote.boardWidth}
                onChange={(e) => onChange((q) => ({ ...q, boardWidth: numVal(e.target.value) }))}
              />
            </div>

            <div>
              <label className="cyient-label">Panel Unit</label>
              <select
                className="cyient-input"
                value={quote.panelUnit}
                onChange={(e) =>
                  onChange((q) => ({ ...q, panelUnit: e.target.value as DimensionUnit }))
                }
              >
                <option value="in">in</option>
                <option value="mm">mm</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">Panel L</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono"
                value={quote.panelLength}
                onChange={(e) => onChange((q) => ({ ...q, panelLength: numVal(e.target.value) }))}
              />
            </div>
            <div>
              <label className="cyient-label">Panel W</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono"
                value={quote.panelWidth}
                onChange={(e) => onChange((q) => ({ ...q, panelWidth: numVal(e.target.value) }))}
              />
            </div>

            <div>
              <label className="cyient-label">Boards / Panel</label>
              <input
                type="number"
                min={1}
                className="cyient-input font-mono"
                value={quote.panelQty}
                onChange={(e) =>
                  onChange((q) => ({ ...q, panelQty: Math.max(1, Math.round(numVal(e.target.value))) }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Total Rails</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.totalRails}
                onChange={(e) => onChange((q) => ({ ...q, totalRails: numVal(e.target.value) }))}
              />
            </div>
            <div>
              <label className="cyient-label">Route Tabs</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.totalRouteTabs}
                onChange={(e) => onChange((q) => ({ ...q, totalRouteTabs: numVal(e.target.value) }))}
              />
            </div>
          </div>

          <div className="bg-[#F8FAFB] border border-[#E2E5E9] rounded-lg p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#53565A]">Board Area</span>
              <span className="font-mono font-semibold">{fmtNumber(calc.boardAreaMm2, 0)} mm²</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#53565A]">Panel Area</span>
              <span className="font-mono font-semibold">{fmtNumber(calc.panelAreaMm2, 0)} mm²</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#53565A]">Max Boards / Wash Basket</span>
              <span className="font-mono font-semibold text-[#007377]">{calc.maxBoardsPerWashBasket}</span>
            </div>
          </div>
        </div>

        {/* Order & Kit Quantities */}
        <div className="cyient-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#ECEEEF] pb-2">
            <h3 className="font-bold text-sm text-[#373A3D]">Order &amp; Kit Quantities (max 8)</h3>
            <button
              disabled={quote.qtyTiers.length >= 8}
              onClick={() =>
                onChange((q) => {
                  const last = q.qtyTiers[q.qtyTiers.length - 1];
                  const nextOrder = last && last.quoteQty > 0 ? last.quoteQty * 2 : 1000;
                  const nextKit =
                    last && last.kitQty > 0 ? Math.min(last.kitQty, nextOrder) : nextOrder;
                  return {
                    ...q,
                    qtyTiers: [
                      ...q.qtyTiers,
                      { id: makeId('tier'), quoteQty: nextOrder, kitQty: nextKit },
                    ],
                  };
                })
              }
              className="cyient-btn-secondary text-[11px] py-1 px-2 disabled:opacity-40"
            >
              <Plus className="w-3 h-3" /> Add Tier
            </button>
          </div>

          <div className="grid grid-cols-12 gap-1.5 px-1.5 text-[10px] font-bold uppercase text-[#53565A]">
            <span className="col-span-1">Tier</span>
            <span className="col-span-4 text-right">Order Qty</span>
            <span className="col-span-3 text-right">Kit Qty</span>
            <span className="col-span-2 text-center">Kits</span>
            <span className="col-span-2 text-right">Actions</span>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto matrix-scroll pr-1">
            {quote.qtyTiers.map((tier, idx) => {
              const tierCalc = calc.tiers[idx];
              const panelWarn = tierCalc?.panelDivisibleWarning;
              const kitExceedsOrder = tier.kitQty > tier.quoteQty && tier.quoteQty > 0;
              const kitsLabel =
                tierCalc && tierCalc.kitCount > 0
                  ? Number.isInteger(tierCalc.kitCount)
                    ? `${tierCalc.kitCount}`
                    : tierCalc.kitCount.toFixed(1)
                  : '—';
              return (
                <div
                  key={tier.id}
                  className={`grid grid-cols-12 gap-1.5 items-center p-1.5 rounded-lg border ${
                    panelWarn
                      ? 'bg-rose-50 border-rose-300'
                      : kitExceedsOrder
                        ? 'bg-amber-50 border-amber-300'
                        : 'border-transparent hover:bg-[#F8FAFB]'
                  }`}
                >
                  <span className="col-span-1 text-[11px] font-bold text-[#53565A]">T{idx + 1}</span>
                  <div className="col-span-4">
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      aria-label={`Tier ${idx + 1} Order Qty`}
                      className={`cyient-input text-xs font-mono text-right py-1 px-2 ${panelWarn ? 'border-rose-400' : ''}`}
                      value={tier.quoteQty === 0 ? '' : tier.quoteQty}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const v = e.target.value.trim() === '' ? 0 : numVal(e.target.value);
                        onChange((q) => ({
                          ...q,
                          qtyTiers: q.qtyTiers.map((t) =>
                            t.id === tier.id ? { ...t, quoteQty: v } : t
                          ),
                        }));
                      }}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      min={0}
                      placeholder={tier.quoteQty > 0 ? String(tier.quoteQty) : '0'}
                      aria-label={`Tier ${idx + 1} Kit Qty`}
                      title="Build lot size per release (leave blank to treat full order as 1 kit)"
                      className={`cyient-input text-xs font-mono text-right py-1 px-2 ${
                        kitExceedsOrder ? 'border-amber-400' : ''
                      }`}
                      value={tier.kitQty === 0 ? '' : tier.kitQty}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const v = e.target.value.trim() === '' ? 0 : numVal(e.target.value);
                        onChange((q) => ({
                          ...q,
                          qtyTiers: q.qtyTiers.map((t) =>
                            t.id === tier.id ? { ...t, kitQty: v } : t
                          ),
                        }));
                      }}
                    />
                  </div>
                  <div className="col-span-2 text-center">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#E6F5F6] text-[#007377] font-mono text-[10px] font-bold">
                      {kitsLabel}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-end gap-0.5">
                    {panelWarn && (
                      <span title={`Order or Kit Qty not divisible by panel (${quote.panelQty}-up)`}>
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      </span>
                    )}
                    {!panelWarn && kitExceedsOrder && (
                      <span title="Kit Qty exceeds Order Qty">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      </span>
                    )}
                    <button
                      type="button"
                      title="Set Kit Qty equal to Order Qty (1 full-order kit)"
                      onClick={() =>
                        onChange((q) => ({
                          ...q,
                          qtyTiers: q.qtyTiers.map((t) =>
                            t.id === tier.id ? { ...t, kitQty: t.quoteQty } : t
                          ),
                        }))
                      }
                      className="px-1 py-0.5 text-[9px] font-bold text-[#007377] hover:bg-[#E6F5F6] rounded cursor-pointer"
                    >
                      =O
                    </button>
                    <button
                      disabled={quote.qtyTiers.length <= 1}
                      title="Remove tier"
                      onClick={() =>
                        onChange((q) => ({
                          ...q,
                          qtyTiers: q.qtyTiers.filter((t) => t.id !== tier.id),
                        }))
                      }
                      className="p-0.5 text-rose-600 hover:bg-rose-50 rounded disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[#53565A] leading-snug">
            <strong>Order Qty</strong> = total PO volume. <strong>Kit Qty</strong> = build lot size per release (blank = 1 full-order kit; amortizes setup &amp; drives learning curve). Click <strong>=O</strong> to set Kit = Order.
          </p>
        </div>
      </div>

      {/* Row 2: SMT | Thru-Hole & Prep | Wave / SS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* SMT Data */}
        <div className="cyient-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#ECEEEF] pb-2">
            <h3 className="font-bold text-sm text-[#373A3D]">SMT Assembly</h3>
            <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={quote.smt.machineBuild}
                onChange={(e) =>
                  onChange((q) => ({ ...q, smt: { ...q.smt, machineBuild: e.target.checked } }))
                }
                className="accent-[#009CA6]"
              />
              Machine Build
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="cyient-label">SMT Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.smt.codes}
                onChange={(e) =>
                  onChange((q) => ({ ...q, smt: { ...q.smt, codes: numVal(e.target.value) } }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">SMT Placements</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.smt.parts}
                onChange={(e) =>
                  onChange((q) => ({ ...q, smt: { ...q.smt, parts: numVal(e.target.value) } }))
                }
              />
            </div>
            <div>
              <label className="cyient-label"># of Sides</label>
              <select
                className="cyient-input"
                value={quote.smt.sides}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    smt: { ...q.smt, sides: Number(e.target.value) as 1 | 2 },
                  }))
                }
              >
                <option value={1}>1 - Single Sided</option>
                <option value={2}>2 - Double Sided</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">Complexity</label>
              <ComplexitySelect
                value={quote.smt.complexity}
                onChange={(v) => onChange((q) => ({ ...q, smt: { ...q.smt, complexity: v } }))}
              />
            </div>
            <div className="col-span-2">
              <label className="cyient-label">X-Ray Parts (BGA / QFN / LGA)</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.smt.xrayParts}
                onChange={(e) =>
                  onChange((q) => ({ ...q, smt: { ...q.smt, xrayParts: numVal(e.target.value) } }))
                }
              />
            </div>
            <div className="col-span-2 pt-2 border-t border-[#ECEEEF]">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.smt.handSolder}
                  onChange={(e) =>
                    onChange((q) => ({ ...q, smt: { ...q.smt, handSolder: e.target.checked } }))
                  }
                  className="accent-[#009CA6]"
                />
                SMT Hand Solder Required
              </label>
            </div>
            {quote.smt.handSolder && (
              <>
                <div>
                  <label className="cyient-label">Hand Solder Parts</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.smt.handSolderParts}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        smt: { ...q.smt, handSolderParts: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="cyient-label">Hand Complexity</label>
                  <ComplexitySelect
                    value={quote.smt.handSolderComplexity}
                    onChange={(v) =>
                      onChange((q) => ({ ...q, smt: { ...q.smt, handSolderComplexity: v } }))
                    }
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Thru-Hole & Prep */}
        <div className="cyient-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#ECEEEF] pb-2">
            <h3 className="font-bold text-sm text-[#373A3D]">Thru-Hole (B/W) &amp; Prep</h3>
            <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={quote.thruHole.bwAssembly}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    thruHole: { ...q.thruHole, bwAssembly: e.target.checked },
                  }))
                }
                className="accent-[#009CA6]"
              />
              B/W Assembly
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="cyient-label">TH B/W Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.thruHole.bwCodes}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    thruHole: { ...q.thruHole, bwCodes: numVal(e.target.value) },
                  }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">TH B/W Components</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.thruHole.bwComponents}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    thruHole: { ...q.thruHole, bwComponents: numVal(e.target.value) },
                  }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">B/W Sides</label>
              <select
                className="cyient-input"
                value={quote.thruHole.bwSides}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    thruHole: { ...q.thruHole, bwSides: Number(e.target.value) as 1 | 2 },
                  }))
                }
              >
                <option value={1}>1 Side</option>
                <option value={2}>2 Sides</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">B/W Complexity</label>
              <ComplexitySelect
                value={quote.thruHole.bwComplexity}
                onChange={(v) =>
                  onChange((q) => ({ ...q, thruHole: { ...q.thruHole, bwComplexity: v } }))
                }
              />
            </div>
            <div className="col-span-2 pt-2 border-t border-[#ECEEEF]">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.thruHole.preppedPartsKitting}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      thruHole: { ...q.thruHole, preppedPartsKitting: e.target.checked },
                    }))
                  }
                  className="accent-[#009CA6]"
                />
                Prepped Parts / Kitting Required
              </label>
            </div>
            {quote.thruHole.preppedPartsKitting && (
              <>
                <div>
                  <label className="cyient-label">Prepped Codes</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.thruHole.preppedCodes}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        thruHole: { ...q.thruHole, preppedCodes: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="cyient-label">Prepped Parts / Unit</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.thruHole.preppedPartsPer}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        thruHole: { ...q.thruHole, preppedPartsPer: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div className="col-span-2">
                  <label className="cyient-label">Mil-Spec Prepped Parts / Unit</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.thruHole.preppedMilSpecPartsPer}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        thruHole: {
                          ...q.thruHole,
                          preppedMilSpecPartsPer: numVal(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Wave / Selective Solder */}
        <div className="cyient-card p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#373A3D] border-b border-[#ECEEEF] pb-2">
            Wave &amp; Selective Solder
          </h3>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={quote.waveSs.wave}
                onChange={(e) =>
                  onChange((q) => ({ ...q, waveSs: { ...q.waveSs, wave: e.target.checked } }))
                }
                className="accent-[#009CA6]"
              />
              Wave Solder
            </label>
            {quote.waveSs.wave && (
              <div className="grid grid-cols-2 gap-3 pl-5">
                <div>
                  <label className="cyient-label">Wave Sides</label>
                  <select
                    className="cyient-input"
                    value={quote.waveSs.waveSides}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        waveSs: { ...q.waveSs, waveSides: Number(e.target.value) as 1 | 2 },
                      }))
                    }
                  >
                    <option value={1}>1 Side</option>
                    <option value={2}>2 Sides</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold mt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quote.waveSs.waveFixtures}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        waveSs: { ...q.waveSs, waveFixtures: e.target.checked },
                      }))
                    }
                    className="accent-[#009CA6]"
                  />
                  Fixtures Required
                </label>
              </div>
            )}

            <div className="pt-2 border-t border-[#ECEEEF]">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.waveSs.selectiveSolder}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      waveSs: { ...q.waveSs, selectiveSolder: e.target.checked },
                    }))
                  }
                  className="accent-[#009CA6]"
                />
                Selective Solder (SS)
              </label>
            </div>
            {quote.waveSs.selectiveSolder && (
              <div className="grid grid-cols-2 gap-3 pl-5">
                <div>
                  <label className="cyient-label">SS Sides</label>
                  <select
                    className="cyient-input"
                    value={quote.waveSs.ssSides}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        waveSs: { ...q.waveSs, ssSides: Number(e.target.value) as 1 | 2 },
                      }))
                    }
                  >
                    <option value={1}>1 Side</option>
                    <option value={2}>2 Sides</option>
                  </select>
                </div>
                <div>
                  <label className="cyient-label">SS Complexity</label>
                  <ComplexitySelect
                    value={quote.waveSs.ssComplexity}
                    onChange={(v) =>
                      onChange((q) => ({ ...q, waveSs: { ...q.waveSs, ssComplexity: v } }))
                    }
                  />
                </div>
                <div>
                  <label className="cyient-label">SS Parts</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.waveSs.ssParts}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        waveSs: { ...q.waveSs, ssParts: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="cyient-label">SS Pins to Solder</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.waveSs.ssPinsToSolder}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        waveSs: { ...q.waveSs, ssPinsToSolder: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: After-Wave & Wash | Final Assembly & Mechanical Rollup | Test & Flying Probe */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* AW & Wash */}
        <div className="cyient-card p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#ECEEEF] pb-2">
              <h3 className="font-bold text-sm text-[#373A3D]">After-Wave (A/W)</h3>
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.aw.enabled}
                  onChange={(e) =>
                    onChange((q) => ({ ...q, aw: { ...q.aw, enabled: e.target.checked } }))
                  }
                  className="accent-[#009CA6]"
                />
                Enabled
              </label>
            </div>
            {quote.aw.enabled && (
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="cyient-label">A/W Complexity</label>
                  <ComplexitySelect
                    value={quote.aw.complexity}
                    onChange={(v) => onChange((q) => ({ ...q, aw: { ...q.aw, complexity: v } }))}
                  />
                </div>
                <div>
                  <label className="cyient-label">Trim / Touch-up Parts</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.aw.trimTouchUpParts}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        aw: { ...q.aw, trimTouchUpParts: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="cyient-label">Hand Solder Parts</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.aw.handSolderParts}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        aw: { ...q.aw, handSolderParts: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="cyient-label">Install Parts</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.aw.installParts}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        aw: { ...q.aw, installParts: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="cyient-label">Add. Time / Unit (sec)</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono"
                    value={quote.aw.additionalSecPerUnit}
                    onChange={(e) =>
                      onChange((q) => ({
                        ...q,
                        aw: { ...q.aw, additionalSecPerUnit: numVal(e.target.value) },
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#ECEEEF] space-y-3">
            <h3 className="font-bold text-sm text-[#373A3D]">Wash</h3>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.wash.machineWash}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      wash: { ...q.wash, machineWash: e.target.checked },
                    }))
                  }
                  className="accent-[#009CA6]"
                />
                Machine Wash
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.wash.manualWash}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      wash: { ...q.wash, manualWash: e.target.checked },
                    }))
                  }
                  className="accent-[#009CA6]"
                />
                Manual Wash
              </label>
            </div>
            {(quote.wash.machineWash || quote.wash.manualWash) && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="cyient-label">Wash Complexity</label>
                  <ComplexitySelect
                    value={quote.wash.complexity}
                    onChange={(v) =>
                      onChange((q) => ({ ...q, wash: { ...q.wash, complexity: v } }))
                    }
                  />
                </div>
                {quote.wash.manualWash && (
                  <div>
                    <label className="cyient-label">Add. Manual Wash (sec)</label>
                    <input
                      type="number"
                      min={0}
                      className="cyient-input font-mono"
                      value={quote.wash.additionalManualSec}
                      onChange={(e) =>
                        onChange((q) => ({
                          ...q,
                          wash: { ...q.wash, additionalManualSec: numVal(e.target.value) },
                        }))
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Final Assembly & Mechanical Link */}
        <div className="cyient-card p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#373A3D] border-b border-[#ECEEEF] pb-2">
            Final Assembly &amp; Mechanical
          </h3>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={quote.finalAssembly.conformalCoating}
              onChange={(e) =>
                onChange((q) => ({
                  ...q,
                  finalAssembly: { ...q.finalAssembly, conformalCoating: e.target.checked },
                }))
              }
              className="accent-[#009CA6]"
            />
            Conformal Coating
          </label>
          {quote.finalAssembly.conformalCoating && (
            <div className="grid grid-cols-3 gap-2 pl-5">
              <div>
                <label className="cyient-label">Type</label>
                <select
                  className="cyient-input text-xs"
                  value={quote.finalAssembly.coatingMaterial}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      finalAssembly: {
                        ...q.finalAssembly,
                        coatingMaterial: e.target.value as CoatingMaterial,
                      },
                    }))
                  }
                >
                  {(['AR', 'ER', 'SR', 'UR'] as CoatingMaterial[]).map((m) => (
                    <option key={m} value={m}>
                      {m} ({standards.coatingFactors[m]}x)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cyient-label">Sides</label>
                <select
                  className="cyient-input text-xs"
                  value={quote.finalAssembly.coatingSides}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      finalAssembly: {
                        ...q.finalAssembly,
                        coatingSides: Number(e.target.value) as 1 | 2,
                      },
                    }))
                  }
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </div>
              <div>
                <label className="cyient-label">Masked</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input text-xs font-mono"
                  value={quote.finalAssembly.maskedAreas}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      finalAssembly: { ...q.finalAssembly, maskedAreas: numVal(e.target.value) },
                    }))
                  }
                />
              </div>
            </div>
          )}

          {/* Auto-linked Mechanical Card */}
          <div className="rounded-lg bg-[#E6F5F6] border border-[#99E0E5] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#007377]">
                <Wrench className="w-4 h-4" />
                Mechanical / Box Build (Auto-Linked)
              </div>
              <label className="flex items-center gap-1 text-[11px] font-semibold text-[#007377] cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.mechanical.enabled}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      mechanical: { ...q.mechanical, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#009CA6]"
                />
                Include
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[#53565A]">Run Min / Unit:</span>{' '}
                <span className="font-mono font-bold text-[#007377]">
                  {fmtNumber(calc.mechanicalTotalRunMinPerTopUnit, 2)} min
                </span>
              </div>
              <div>
                <span className="text-[#53565A]">Lot Setup:</span>{' '}
                <span className="font-mono font-bold text-[#007377]">
                  {fmtNumber(calc.mechanicalTotalSetupMinPerTopLot, 1)} min
                </span>
              </div>
            </div>
            <button
              onClick={onJumpToMechanical}
              className="cyient-btn-primary w-full text-xs py-1.5"
            >
              Open Mechanical / Box Build Editor
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="cyient-label"># of Labels</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.finalAssembly.labels}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    finalAssembly: { ...q.finalAssembly, labels: numVal(e.target.value) },
                  }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Add. Pack-out (sec)</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono"
                value={quote.finalAssembly.additionalPackOutSec}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    finalAssembly: {
                      ...q.finalAssembly,
                      additionalPackOutSec: numVal(e.target.value),
                    },
                  }))
                }
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={quote.finalAssembly.packOut}
              onChange={(e) =>
                onChange((q) => ({
                  ...q,
                  finalAssembly: { ...q.finalAssembly, packOut: e.target.checked },
                }))
              }
              className="accent-[#009CA6]"
            />
            Standard Pack-Out Included
          </label>
        </div>

        {/* Test / Flying Probe / Programming */}
        <div className="cyient-card p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#373A3D] border-b border-[#ECEEEF] pb-2">
            Test, Flying Probe &amp; Programming
          </h3>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={quote.test.enabled}
              onChange={(e) =>
                onChange((q) => ({ ...q, test: { ...q.test, enabled: e.target.checked } }))
              }
              className="accent-[#009CA6]"
            />
            ICT / Functional Test
          </label>
          {quote.test.enabled && (
            <div className="grid grid-cols-2 gap-3 pl-5">
              <div>
                <label className="cyient-label">Test Time (min/unit)</label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  className="cyient-input font-mono"
                  value={quote.test.totalTestTimeMin}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      test: { ...q.test, totalTestTimeMin: numVal(e.target.value) },
                    }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label">Test Complexity</label>
                <ComplexitySelect
                  value={quote.test.complexity}
                  onChange={(v) => onChange((q) => ({ ...q, test: { ...q.test, complexity: v } }))}
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#ECEEEF]">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={quote.test.flyingProbe}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    test: { ...q.test, flyingProbe: e.target.checked },
                  }))
                }
                className="accent-[#009CA6]"
              />
              Flying Probe Test
            </label>
          </div>
          {quote.test.flyingProbe && (
            <div className="grid grid-cols-2 gap-3 pl-5">
              <div>
                <label className="cyient-label"># of Nets</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono"
                  value={quote.test.fpNets}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      test: { ...q.test, fpNets: numVal(e.target.value) },
                    }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label">FP Complexity</label>
                <ComplexitySelect
                  value={quote.test.fpComplexity}
                  onChange={(v) =>
                    onChange((q) => ({ ...q, test: { ...q.test, fpComplexity: v } }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label">Add. FP Time (sec)</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono"
                  value={quote.test.fpTestTimeAddSec}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      test: { ...q.test, fpTestTimeAddSec: numVal(e.target.value) },
                    }))
                  }
                />
              </div>
              <label className="flex items-center gap-1.5 text-xs font-semibold mt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.test.cadProvidedForFp}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      test: { ...q.test, cadProvidedForFp: e.target.checked },
                    }))
                  }
                  className="accent-[#009CA6]"
                />
                CAD Provided
              </label>
            </div>
          )}

          <div className="pt-2 border-t border-[#ECEEEF]">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={quote.test.programming}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    test: { ...q.test, programming: e.target.checked },
                  }))
                }
                className="accent-[#009CA6]"
              />
              Device Programming
            </label>
          </div>
          {quote.test.programming && (
            <div className="pl-5">
              <label className="cyient-label">Program Time (min/unit)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono"
                value={quote.test.programTimeMin}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    test: { ...q.test, programTimeMin: numVal(e.target.value) },
                  }))
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Notes */}
      <div className="cyient-card p-4">
        <label className="cyient-label">Quote Notes &amp; Assumptions</label>
        <textarea
          rows={2}
          className="cyient-input resize-y"
          placeholder="Add customer assumptions, tooling notes, exceptions, or quote caveats..."
          value={quote.notes}
          onChange={(e) => onChange((q) => ({ ...q, notes: e.target.value }))}
        />
      </div>
    </div>
  );
}

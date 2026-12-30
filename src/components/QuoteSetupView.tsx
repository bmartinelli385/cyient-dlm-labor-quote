import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { makeId, TRACEABILITY_LABELS } from '../data/defaultStandards';
import type {
  DimensionUnit,
  IpcClass,
  ProcessFlowCalculationResult,
  ProcessStandards,
  QuoteRecord,
  QuoteStatus,
  TraceabilityLevel,
} from '../types/quote';
import { fmtNumber } from '../utils/format';

interface QuoteSetupViewProps {
  quote: QuoteRecord;
  flowCalc: ProcessFlowCalculationResult;
  standards: ProcessStandards;
  onChange: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onResetOverrides: () => void;
  onContinueToProcess: () => void;
  onSkipToBom: () => void;
}

export function QuoteSetupView({
  quote,
  flowCalc,
  standards,
  onChange,
  onResetOverrides,
  onContinueToProcess,
  onSkipToBom,
}: QuoteSetupViewProps) {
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

  const panelWarningCount = flowCalc.tiers.filter((t) => t.panelDivisibleWarning).length;

  return (
    <div className="space-y-5">
      {/* Intro Banner */}
      <div className="cyient-card p-5 border-l-4 border-l-[#009CA6] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#007377]">
            Step 1 of 5 · Basic Information &amp; Quantities
          </div>
          <h2 className="text-lg font-bold text-[#373A3D] mt-0.5">
            Start Quote: Assembly Identity, Standards &amp; Order Volumes
          </h2>
          <p className="text-xs text-[#53565A] mt-0.5">
            Enter customer, product name, part number, and revisions, then define your process routing in Step 2 (and optionally upload a BOM in Step 3 before assigning labor).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={onSkipToBom} className="cyient-btn-secondary text-xs">
            <ClipboardList className="w-4 h-4" /> Skip to BOM Upload
          </button>
          <button onClick={onContinueToProcess} className="cyient-btn-primary text-xs">
            Continue to Process Definition <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main 3-column Setup Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card 1: Basic Information */}
        <div className="cyient-card p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#373A3D] border-b border-[#ECEEEF] pb-2">
            Basic Information
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="cyient-label">Customer Name</label>
              <input
                className="cyient-input"
                placeholder="e.g., Horiba Medical"
                value={quote.customer}
                onChange={(e) => onChange((q) => ({ ...q, customer: e.target.value }))}
              />
            </div>
            <div className="col-span-2">
              <label className="cyient-label">Product Name</label>
              <input
                className="cyient-input"
                placeholder="e.g., Optical Gas Analyzer Control Module"
                value={quote.productName}
                onChange={(e) => onChange((q) => ({ ...q, productName: e.target.value }))}
              />
            </div>
            <div className="col-span-2">
              <label className="cyient-label">Part Number</label>
              <input
                className="cyient-input font-mono"
                placeholder="e.g., 5500401826~RoHS"
                value={quote.partNumber}
                onChange={(e) => onChange((q) => ({ ...q, partNumber: e.target.value }))}
              />
            </div>
            <div>
              <label className="cyient-label">Assembly Rev</label>
              <input
                className="cyient-input font-mono"
                placeholder="A"
                value={quote.assemblyRev}
                onChange={(e) => onChange((q) => ({ ...q, assemblyRev: e.target.value }))}
              />
            </div>
            <div>
              <label className="cyient-label">BOM Rev</label>
              <input
                className="cyient-input font-mono"
                placeholder="1"
                value={quote.bomRev}
                onChange={(e) => onChange((q) => ({ ...q, bomRev: e.target.value }))}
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
              <label className="cyient-label">Status</label>
              <select
                className="cyient-input"
                value={quote.status}
                onChange={(e) => onChange((q) => ({ ...q, status: e.target.value as QuoteStatus }))}
              >
                <option value="Draft">Draft</option>
                <option value="Submitted">Submitted</option>
                <option value="Won">Won</option>
                <option value="Lost">Lost</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="cyient-label">Quote Notes / Scope Assumptions</label>
              <textarea
                rows={3}
                className="cyient-input resize-y"
                placeholder="Key customer specs, build requirements, exclusions..."
                value={quote.notes}
                onChange={(e) => onChange((q) => ({ ...q, notes: e.target.value }))}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Standards & Board Geometry */}
        <div className="cyient-card p-5 space-y-4">
          <h3 className="font-bold text-sm text-[#373A3D] border-b border-[#ECEEEF] pb-2">
            Standards &amp; Board / Panel Geometry
          </h3>
          <div className="grid grid-cols-2 gap-3">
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
            <div className="flex items-end pb-1.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#373A3D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.as9102FaiRequired}
                  onChange={(e) =>
                    onChange((q) => ({ ...q, as9102FaiRequired: e.target.checked }))
                  }
                  className="accent-[#009CA6]"
                />
                AS9102 FAI Req.
              </label>
            </div>
          </div>

          <div className="pt-2 border-t border-[#ECEEEF] grid grid-cols-3 gap-2.5">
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
                  onChange((q) => ({
                    ...q,
                    panelQty: Math.max(1, Math.round(numVal(e.target.value))),
                  }))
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
                onChange={(e) =>
                  onChange((q) => ({ ...q, totalRouteTabs: numVal(e.target.value) }))
                }
              />
            </div>
          </div>

          <div className="bg-[#F8FAFB] border border-[#E2E5E9] rounded-lg p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#53565A]">Board Area</span>
              <span className="font-mono font-semibold">
                {fmtNumber(flowCalc.boardAreaMm2, 0)} mm²
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#53565A]">Panel Area</span>
              <span className="font-mono font-semibold">
                {fmtNumber(flowCalc.panelAreaMm2, 0)} mm²
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#53565A]">Max Boards / Wash Basket</span>
              <span className="font-mono font-semibold text-[#007377]">
                {flowCalc.maxBoardsPerWashBasket}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Order & Kit Quantities + Difficulty / LC */}
        <div className="cyient-card p-5 space-y-4">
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

          <div className="space-y-2 max-h-56 overflow-y-auto matrix-scroll pr-1">
            {quote.qtyTiers.map((tier, idx) => {
              const tierCalc = flowCalc.tiers[idx];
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
                      className={`cyient-input text-xs font-mono text-right py-1 px-2 ${
                        panelWarn ? 'border-rose-400' : ''
                      }`}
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
                      title="Set Kit Qty equal to Order Qty"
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

          {panelWarningCount > 0 && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-800 flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {panelWarningCount} qty tier{panelWarningCount === 1 ? '' : 's'} not divisible by panel ({quote.panelQty}-up)
            </div>
          )}

          {/* Learning Curve & Difficulty Preset */}
          <div className="pt-3 border-t border-[#ECEEEF] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#373A3D]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#009CA6]" />
                Difficulty &amp; Learning Curve
              </div>
              {flowCalc.overrideCount > 0 && (
                <button
                  onClick={onResetOverrides}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
            <select
              className="cyient-input text-xs font-semibold"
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
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="cyient-label">LC % Override</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={50}
                    max={120}
                    step={1}
                    placeholder="Dept"
                    className={`cyient-input text-xs font-mono text-right ${
                      quote.overrides.globalLearningCurve !== null ? 'override-ring' : ''
                    }`}
                    value={
                      quote.overrides.globalLearningCurve === null
                        ? ''
                        : Number((quote.overrides.globalLearningCurve * 100).toFixed(1))
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const pct = parseFloat(raw);
                      onChange((q) => ({
                        ...q,
                        overrides: {
                          ...q.overrides,
                          presetId: null,
                          globalLearningCurve:
                            raw === '' ? null : Number.isFinite(pct) ? pct / 100 : null,
                        },
                      }));
                    }}
                  />
                </div>
              </div>
              <div>
                <label className="cyient-label">Difficulty Factor (x)</label>
                <input
                  type="number"
                  min={0.5}
                  max={3}
                  step={0.05}
                  className={`cyient-input text-xs font-mono text-right ${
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
              </div>
            </div>
            <div className="text-[10px] text-[#53565A] flex items-center justify-between">
              <span>{lcModelLabel}</span>
              <span>Blank LC % = Dept slopes (85–92%)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Step Navigation */}
      <div className="cyient-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#53565A]">
          Active routing currently has{' '}
          <strong className="text-[#373A3D]">{flowCalc.activeStepCount}</strong> process steps.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={onSkipToBom} className="cyient-btn-secondary text-xs">
            <ClipboardList className="w-4 h-4" /> Upload BOM First
          </button>
          <button onClick={onContinueToProcess} className="cyient-btn-primary text-xs">
            Continue to Process Definition <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

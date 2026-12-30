import { Copy } from 'lucide-react';
import { getProcessCatalogDef, getStageDef } from '../../data/processCatalog';
import type {
  ProcessFlowCalculationResult,
  ProcessStandards,
  ProcessStepInstance,
  ProcessStepTierResult,
  ProcessValueClass,
  QuoteRecord,
} from '../../types/quote';
import { fmtCurrency, fmtNumber } from '../../utils/format';
import { ComplexitySelect } from './ComplexitySelect';
import { EngineStepFields } from './EngineStepFields';

export function StepInspectorPanel({
  step,
  stepResult,
  quote,
  flowCalc,
  standards,
  onChangeQuote,
  onUpdateStep,
  onDuplicateStep,
  onJumpToMechanical,
  numVal,
}: {
  step: ProcessStepInstance;
  stepResult: ProcessStepTierResult | null;
  quote: QuoteRecord;
  flowCalc: ProcessFlowCalculationResult;
  standards: ProcessStandards;
  onChangeQuote: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onUpdateStep: (patch: Partial<ProcessStepInstance>) => void;
  onDuplicateStep: () => void;
  onJumpToMechanical: () => void;
  numVal: (v: string) => number;
}) {
  const def = getProcessCatalogDef(step.typeId);
  const stage = getStageDef(step.stage);
  const allTiers = [flowCalc.controlTier, ...flowCalc.tiers];

  return (
    <div className={`cyient-card p-5 border-t-4 ${stage.borderTop} space-y-4`}>
      {/* Inspector Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEEEF] pb-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#373A3D] text-white">
            OP-{step.opNumber}
          </span>
          <input
            aria-label="Step name"
            className="cyient-input text-sm font-bold max-w-xs"
            value={step.label}
            onChange={(e) => onUpdateStep({ label: e.target.value })}
          />
          <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${stage.badgeBg} ${stage.badgeText}`}>
            {stage.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            onClick={onDuplicateStep}
            className="cyient-btn-secondary text-xs py-1.5 px-2.5"
            title="Clone this step right after it with independent parameters"
          >
            <Copy className="w-3.5 h-3.5 text-[#009CA6]" />
            Duplicate Step
          </button>

          <label className="flex items-center gap-2 font-bold text-[#373A3D] cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#F4F5F6] border border-[#E2E5E9]">
            <input
              type="checkbox"
              checked={step.applyLabor}
              onChange={(e) => onUpdateStep({ applyLabor: e.target.checked })}
              className="accent-[#009CA6]"
            />
            Apply Labor to Step
          </label>

          <div className="inline-flex rounded-lg overflow-hidden border border-[#D1D5DB]">
            {(['VA', 'NVA'] as ProcessValueClass[]).map((vc) => (
              <button
                key={vc}
                type="button"
                onClick={() => onUpdateStep({ valueClass: vc })}
                className={`px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                  step.valueClass === vc
                    ? vc === 'VA'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500 text-white'
                    : 'bg-white text-[#53565A] hover:bg-slate-50'
                }`}
              >
                {vc === 'VA' ? 'Value-Added (VA)' : 'Non-Value-Added (NVA)'}
              </button>
            ))}
          </div>

          {def.supportsEngine && (
            <div className="inline-flex rounded-lg overflow-hidden border border-[#D1D5DB]">
              <button
                type="button"
                onClick={() => onUpdateStep({ calcMode: 'engine' })}
                className={`px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  step.calcMode === 'engine'
                    ? 'bg-[#009CA6] text-white'
                    : 'bg-white text-[#53565A]'
                }`}
              >
                Engine Calc
              </button>
              <button
                type="button"
                onClick={() => onUpdateStep({ calcMode: 'manual' })}
                className={`px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  step.calcMode === 'manual'
                    ? 'bg-[#009CA6] text-white'
                    : 'bg-white text-[#53565A]'
                }`}
              >
                Manual
              </button>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-[#53565A]">{def.description}</p>

      {/* Main Inspector Body */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left 2 Columns: Tailored Engine Parameters OR Manual Inputs */}
        <div className="lg:col-span-2 p-4 rounded-lg bg-[#F8FAFB] border border-[#E2E5E9] space-y-3">
          {step.calcMode === 'engine' ? (
            <EngineStepFields
              step={step}
              stepResult={stepResult}
              quote={quote}
              flowCalc={flowCalc}
              standards={standards}
              onChangeQuote={onChangeQuote}
              onUpdateStep={onUpdateStep}
              onJumpToMechanical={onJumpToMechanical}
              numVal={numVal}
            />
          ) : (
            <div className="space-y-3">
              <div className="font-bold text-xs uppercase tracking-wider text-[#373A3D]">
                Manual Labor Entry
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="cyient-label">Setup (min / kit)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    className="cyient-input font-mono text-xs"
                    value={step.setupMinPerLot}
                    onChange={(e) => onUpdateStep({ setupMinPerLot: numVal(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="cyient-label">Run (sec / unit)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="cyient-input font-mono text-xs"
                    value={step.runSecPerUnit}
                    onChange={(e) => onUpdateStep({ runSecPerUnit: numVal(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="cyient-label">Per-Code (sec / code)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="cyient-input font-mono text-xs"
                    value={step.perCodeSec}
                    onChange={(e) => onUpdateStep({ perCodeSec: numVal(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="cyient-label">Code Count</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    className="cyient-input font-mono text-xs"
                    value={step.codeCountOverride ?? ''}
                    onChange={(e) =>
                      onUpdateStep({
                        codeCountOverride:
                          e.target.value.trim() === '' ? null : numVal(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="col-span-2">
                  <label className="cyient-label">Complexity Multiplier</label>
                  <ComplexitySelect
                    value={step.complexity}
                    onChange={(v) => onUpdateStep({ complexity: v })}
                  />
                </div>
                <div className="col-span-2 flex flex-wrap items-end gap-3 pb-1 text-xs font-semibold">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={step.applyLearningCurve}
                      onChange={(e) => onUpdateStep({ applyLearningCurve: e.target.checked })}
                      className="accent-[#009CA6]"
                    />
                    Apply LC
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={step.applyIpc}
                      onChange={(e) => onUpdateStep({ applyIpc: e.target.checked })}
                      className="accent-[#009CA6]"
                    />
                    Apply IPC
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={step.applyTraceability}
                      onChange={(e) => onUpdateStep({ applyTraceability: e.target.checked })}
                      className="accent-[#009CA6]"
                    />
                    Apply Trace
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Step Overrides & Notes */}
        <div className="p-4 rounded-lg bg-[#F8FAFB] border border-[#E2E5E9] space-y-3">
          <div className="font-bold text-xs uppercase tracking-wider text-[#373A3D]">
            Step Rate Overrides &amp; Notes
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="cyient-label">Rate ($/h)</label>
              <input
                type="number"
                min={0}
                placeholder={String(stepResult?.hourlyRate ?? def.defaultRate)}
                className={`cyient-input font-mono text-xs text-right ${
                  step.hourlyRateOverride !== null ? 'override-ring' : ''
                }`}
                value={step.hourlyRateOverride ?? ''}
                onChange={(e) =>
                  onUpdateStep({
                    hourlyRateOverride:
                      e.target.value.trim() === '' ? null : numVal(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="cyient-label">LC %</label>
              <input
                type="number"
                min={50}
                max={120}
                placeholder="Std"
                className={`cyient-input font-mono text-xs text-right ${
                  step.learningCurveOverride !== null ? 'override-ring' : ''
                }`}
                value={
                  step.learningCurveOverride === null
                    ? ''
                    : Number((step.learningCurveOverride * 100).toFixed(1))
                }
                onChange={(e) =>
                  onUpdateStep({
                    learningCurveOverride:
                      e.target.value.trim() === '' ? null : numVal(e.target.value) / 100,
                  })
                }
              />
            </div>
            <div>
              <label className="cyient-label">Time Mult</label>
              <input
                type="number"
                min={0.1}
                max={5}
                step={0.05}
                className={`cyient-input font-mono text-xs text-right ${
                  step.timeMultiplier !== 1 ? 'override-ring' : ''
                }`}
                value={step.timeMultiplier}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  onUpdateStep({ timeMultiplier: Number.isFinite(v) && v > 0 ? v : 1 });
                }}
              />
            </div>
          </div>
          <div>
            <label className="cyient-label">Operation Notes / Routing Instructions</label>
            <textarea
              rows={2}
              className="cyient-input text-xs resize-y"
              placeholder="Fixture callout, work instruction, special inspection note..."
              value={step.notes}
              onChange={(e) => onUpdateStep({ notes: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* All-Tiers Output Strip */}
      <div className="overflow-x-auto border border-[#E2E5E9] rounded-lg">
        <table className="w-full text-[11px] border-collapse min-w-[600px]">
          <thead>
            <tr className="bg-[#F4F5F6] border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A]">
              <th className="py-1.5 px-3 text-left">Metric ({step.label})</th>
              {allTiers.map((t) => (
                <th key={t.id} className="py-1.5 px-3 text-right font-mono">
                  {t.isControl ? 'Control 1/1' : `Ord ${t.quoteQty.toLocaleString()} (K${t.effectiveKitQty.toLocaleString()})`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEEEF] font-mono">
            <tr>
              <td className="py-1.5 px-3 font-sans font-semibold text-[#53565A]">Sec / Unit</td>
              {allTiers.map((t) => {
                const r = t.steps.find((x) => x.stepId === step.id);
                return (
                  <td key={t.id} className="py-1.5 px-3 text-right">
                    {fmtNumber(r?.secPerUnit ?? 0, 2)}s
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="py-1.5 px-3 font-sans font-semibold text-[#53565A]">Direct Labor $ / Unit</td>
              {allTiers.map((t) => {
                const r = t.steps.find((x) => x.stepId === step.id);
                return (
                  <td key={t.id} className="py-1.5 px-3 text-right">
                    {fmtCurrency(r?.directCostPerUnit ?? 0)}
                  </td>
                );
              })}
            </tr>
            <tr className="bg-[#E6F5F6]/60 font-bold text-[#007377]">
              <td className="py-1.5 px-3 font-sans">Burdened $ / Unit</td>
              {allTiers.map((t) => {
                const r = t.steps.find((x) => x.stepId === step.id);
                return (
                  <td key={t.id} className="py-1.5 px-3 text-right">
                    {fmtCurrency(r?.burdenedCostPerUnit ?? 0)}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

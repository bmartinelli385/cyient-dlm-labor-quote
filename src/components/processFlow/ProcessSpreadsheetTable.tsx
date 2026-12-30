import type { DragEvent } from 'react';
import { ChevronDown, ChevronUp, Copy, GripVertical, Trash2 } from 'lucide-react';
import { getProcessCatalogDef, getStageDef } from '../../data/processCatalog';
import type {
  ProcessCalcMode,
  ProcessFlowCalculationResult,
  ProcessStandards,
  ProcessStepInstance,
  ProcessStepTierResult,
  ProcessTierCalculationResult,
  QuoteRecord,
} from '../../types/quote';
import { fmtCurrency, fmtNumber } from '../../utils/format';
import { StepInspectorPanel } from './StepInspectorPanel';

export type SheetFilter = 'ALL' | 'LABOR' | 'VA' | 'NVA';
export type DropTarget =
  | { index: number; position: 'before' | 'after' }
  | { end: true }
  | null;

interface ProcessSpreadsheetTableProps {
  quote: QuoteRecord;
  flow: ProcessStepInstance[];
  filteredSheetSteps: ProcessStepInstance[];
  flowCalc: ProcessFlowCalculationResult;
  standards: ProcessStandards;
  displayTier: ProcessTierCalculationResult;
  allTiers: ProcessTierCalculationResult[];
  selectedStep: ProcessStepInstance | null;
  selectedStepResult: ProcessStepTierResult | null;
  sheetFilter: SheetFilter;
  setSheetFilter: (filter: SheetFilter) => void;
  dragStepIndex: number | null;
  dropTarget: DropTarget;
  onSelectStep: (stepId: string) => void;
  onUpdateStep: (stepId: string, patch: Partial<ProcessStepInstance>) => void;
  onMoveStep: (index: number, delta: -1 | 1) => void;
  onDuplicateStep: (stepId: string) => void;
  onRemoveStep: (stepId: string) => void;
  onStepDragStart: (e: DragEvent<HTMLElement>, index: number) => void;
  onRowDragOver: (e: DragEvent<HTMLElement>, realIdx: number) => void;
  onRowDrop: (e: DragEvent<HTMLElement>, targetIdx: number) => void;
  onDragEnd: () => void;
  onChangeQuote: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onJumpToMechanical: () => void;
  numVal: (v: string) => number;
}

export function ProcessSpreadsheetTable({
  quote,
  flow,
  filteredSheetSteps,
  flowCalc,
  standards,
  displayTier,
  allTiers,
  selectedStep,
  selectedStepResult,
  sheetFilter,
  setSheetFilter,
  dragStepIndex,
  dropTarget,
  onSelectStep,
  onUpdateStep,
  onMoveStep,
  onDuplicateStep,
  onRemoveStep,
  onStepDragStart,
  onRowDragOver,
  onRowDrop,
  onDragEnd,
  onChangeQuote,
  onJumpToMechanical,
  numVal,
}: ProcessSpreadsheetTableProps) {
  const updateStep = onUpdateStep;
  const moveStep = onMoveStep;
  const duplicateStep = onDuplicateStep;
  const removeStep = onRemoveStep;
  const setSelectedStepId = onSelectStep;
  const handleStepDragStart = onStepDragStart;
  const handleRowDragOver = onRowDragOver;
  const handleRowDrop = onRowDrop;
  const clearDrag = onDragEnd;
  const onChange = onChangeQuote;

  return (
        <div className="space-y-4">
          <div className="cyient-card p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'ALL', label: `All Steps (${flow.length})` },
                  { id: 'LABOR', label: `Labor ON (${flowCalc.laborStepCount})` },
                  { id: 'VA', label: `Value-Added (${flow.filter((s) => s.valueClass === 'VA').length})` },
                  { id: 'NVA', label: `Non-Value-Added (${flow.filter((s) => s.valueClass === 'NVA').length})` },
                ] as Array<{ id: SheetFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSheetFilter(f.id)}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition ${
                    sheetFilter === f.id
                      ? 'bg-[#373A3D] text-white'
                      : 'bg-[#F4F5F6] text-[#53565A] hover:bg-[#E2E5E9]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[#53565A]">
              <strong>Drag rows</strong> by handle to reorder, click Duplicate for another pass, or click any step name to inspect.
            </span>
          </div>

          <div className="cyient-card overflow-hidden">
            <div className="overflow-x-auto matrix-scroll">
              <table className="w-full text-[11px] border-collapse min-w-[1180px]">
                <thead>
                  <tr className="bg-[#373A3D] text-white text-[10px] font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-2 text-left sticky left-0 bg-[#373A3D] z-10 w-24">Op #</th>
                    <th className="py-2.5 px-2 text-left sticky left-[92px] bg-[#373A3D] z-10 min-w-[210px]">
                      Process Step
                    </th>
                    <th className="py-2.5 px-2 text-center">Labor?</th>
                    <th className="py-2.5 px-2 text-center">VA/NVA</th>
                    <th className="py-2.5 px-2 text-center">Mode</th>
                    <th className="py-2.5 px-2 text-right">Setup (m)</th>
                    <th className="py-2.5 px-2 text-right">Run (s/u)</th>
                    <th className="py-2.5 px-2 text-right">Rate</th>
                    <th className="py-2.5 px-2 text-right">LC%</th>
                    {allTiers.map((t) => (
                      <th key={t.id} className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        {t.isControl ? 'Control 1/1' : `Ord ${t.quoteQty.toLocaleString()}`}
                        <div className="text-[9px] font-normal text-slate-300">
                          {t.isControl ? 'sec / $' : `Kit ${t.effectiveKitQty.toLocaleString()}`}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {filteredSheetSteps.map((step) => {
                    const realIdx = flow.findIndex((s) => s.id === step.id);
                    const def = getProcessCatalogDef(step.typeId);
                    const isSelected = selectedStep?.id === step.id;
                    const primaryStepRes = displayTier.steps.find((r) => r.stepId === step.id);
                    const effectiveRate =
                      step.hourlyRateOverride ?? primaryStepRes?.hourlyRate ?? def.defaultRate;
                    const effectiveLc =
                      step.learningCurveOverride ??
                      primaryStepRes?.learningCurve ??
                      def.defaultLearningCurve;
                    const isDraggingThis = dragStepIndex === realIdx;
                    const dropBefore =
                      dropTarget &&
                      'index' in dropTarget &&
                      dropTarget.index === realIdx &&
                      dropTarget.position === 'before';
                    const dropAfter =
                      dropTarget &&
                      'index' in dropTarget &&
                      dropTarget.index === realIdx &&
                      dropTarget.position === 'after';

                    return (
                      <tr
                        key={step.id}
                        draggable
                        onDragStart={(e) => handleStepDragStart(e, realIdx)}
                        onDragOver={(e) => handleRowDragOver(e, realIdx)}
                        onDrop={(e) => handleRowDrop(e, realIdx)}
                        onDragEnd={clearDrag}
                        className={`${
                          isDraggingThis
                            ? 'opacity-40 bg-[#E6F5F6]'
                            : isSelected
                              ? 'bg-[#E6F5F6]/60'
                              : !step.applyLabor
                                ? 'bg-slate-50/70 opacity-65'
                                : 'hover:bg-[#F8FAFB]'
                        } ${dropBefore ? 'border-t-2 border-t-[#009CA6]' : ''} ${
                          dropAfter ? 'border-b-2 border-b-[#009CA6]' : ''
                        }`}
                      >
                        <td className="py-1.5 px-2 sticky left-0 bg-inherit z-10 border-r border-[#ECEEEF]">
                          <div className="flex items-center gap-1">
                            <GripVertical
                              className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab active:cursor-grabbing"
                              aria-label={`Drag row OP-${step.opNumber}`}
                            />
                            <span className="font-mono font-bold text-[#373A3D]">
                              {step.opNumber}
                            </span>
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={realIdx === 0}
                                onClick={() => moveStep(realIdx, -1)}
                                className="text-slate-400 hover:text-[#373A3D] disabled:opacity-20 cursor-pointer"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={realIdx === flow.length - 1}
                                onClick={() => moveStep(realIdx, 1)}
                                className="text-slate-400 hover:text-[#373A3D] disabled:opacity-20 cursor-pointer"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 sticky left-[92px] bg-inherit z-10 border-r border-[#ECEEEF]">
                          <div className="flex items-start justify-between gap-1">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => setSelectedStepId(step.id)}
                                className="text-left font-bold text-[#007377] hover:underline cursor-pointer"
                              >
                                {step.label}
                              </button>
                              <div className="text-[9px] text-[#53565A] flex items-center gap-1">
                                <span>{getStageDef(step.stage).shortLabel}</span>
                                {step.engineParams && (
                                  <span className="px-1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[8px]">
                                    Indep.
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => duplicateStep(step.id)}
                                title="Duplicate step (add independent pass)"
                                className="p-1 rounded text-slate-400 hover:text-[#007377] hover:bg-[#E6F5F6] cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeStep(step.id)}
                                title="Remove step"
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={step.applyLabor}
                            onChange={(e) =>
                              updateStep(step.id, { applyLabor: e.target.checked })
                            }
                            className="accent-[#009CA6] cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              updateStep(step.id, {
                                valueClass: step.valueClass === 'VA' ? 'NVA' : 'VA',
                              })
                            }
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                              step.valueClass === 'VA'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            {step.valueClass}
                          </button>
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          {def.supportsEngine ? (
                            <select
                              className="cyient-input text-[10px] py-0.5 px-1 w-18"
                              value={step.calcMode}
                              onChange={(e) =>
                                updateStep(step.id, {
                                  calcMode: e.target.value as ProcessCalcMode,
                                })
                              }
                            >
                              <option value="engine">Engine</option>
                              <option value="manual">Manual</option>
                            </select>
                          ) : (
                            <span className="text-[10px] text-[#53565A]">Manual</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          {step.calcMode === 'manual' ||
                          step.typeId === 'recv_cots' ||
                          step.typeId === 'recv_drawing' ||
                          step.typeId === 'secondary_ops' ? (
                            <input
                              type="number"
                              min={0}
                              step={1}
                              className="cyient-input text-[11px] font-mono text-right py-0.5 px-1 w-14 ml-auto"
                              value={step.setupMinPerLot}
                              onChange={(e) =>
                                updateStep(step.id, { setupMinPerLot: numVal(e.target.value) })
                              }
                            />
                          ) : (
                            <span className="text-slate-300 font-mono">auto</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          {step.calcMode === 'manual' || step.typeId === 'secondary_ops' ? (
                            <input
                              type="number"
                              min={0}
                              step={1}
                              className="cyient-input text-[11px] font-mono text-right py-0.5 px-1 w-14 ml-auto"
                              value={step.runSecPerUnit}
                              onChange={(e) =>
                                updateStep(step.id, { runSecPerUnit: numVal(e.target.value) })
                              }
                            />
                          ) : (
                            <span className="text-slate-300 font-mono">auto</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            className={`cyient-input text-[11px] font-mono text-right py-0.5 px-1 w-14 ml-auto ${
                              step.hourlyRateOverride !== null ? 'override-ring' : ''
                            }`}
                            value={effectiveRate}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              updateStep(step.id, {
                                hourlyRateOverride: raw === '' ? null : numVal(raw),
                              });
                            }}
                          />
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono">
                          {step.applyLearningCurve ? `${(effectiveLc * 100).toFixed(0)}%` : 'Fixed'}
                        </td>
                        {allTiers.map((t) => {
                          const cell = t.steps.find((r) => r.stepId === step.id);
                          const sec = cell?.secPerUnit ?? 0;
                          const cost = cell?.directCostPerUnit ?? 0;
                          return (
                            <td key={t.id} className="py-1.5 px-2.5 text-right font-mono">
                              <div className={sec > 0 ? 'text-[#373A3D]' : 'text-slate-300'}>
                                {fmtNumber(sec, 1)}s
                              </div>
                              <div
                                className={`text-[10px] ${
                                  cost > 0 ? 'text-[#007377] font-semibold' : 'text-slate-300'
                                }`}
                              >
                                {fmtCurrency(cost)}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}

                  {/* VA / NVA & Financial Summary Rows */}
                  <tr className="bg-emerald-50 font-bold text-emerald-800 border-t-2 border-emerald-300">
                    <td className="py-2 px-3 sticky left-0 bg-emerald-50" colSpan={9}>
                      VALUE-ADDED (VA) DIRECT LABOR (hrs / $ / VA %)
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-2.5 text-right font-mono">
                        <div>{fmtNumber(t.vaHrsPerUnit, 3)}h</div>
                        <div>
                          {fmtCurrency(t.vaDirectCostPerUnit)}{' '}
                          <span className="text-[9px] font-normal">({t.vaPct.toFixed(0)}%)</span>
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-amber-50 font-bold text-amber-900">
                    <td className="py-2 px-3 sticky left-0 bg-amber-50" colSpan={9}>
                      NON-VALUE-ADDED (NVA) DIRECT LABOR (hrs / $ / NVA %)
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-2.5 text-right font-mono">
                        <div>{fmtNumber(t.nvaHrsPerUnit, 3)}h</div>
                        <div>
                          {fmtCurrency(t.nvaDirectCostPerUnit)}{' '}
                          <span className="text-[9px] font-normal">
                            ({(t.vaHrsPerUnit + t.nvaHrsPerUnit > 0 ? 100 - t.vaPct : 0).toFixed(0)}%)
                          </span>
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#F4F5F6] font-bold">
                    <td className="py-2 px-3 sticky left-0 bg-[#F4F5F6]" colSpan={9}>
                      Standard Direct Labor (hrs / $)
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-2.5 text-right font-mono">
                        <div>{fmtNumber(t.stdLaborHrsPerUnit, 3)}h</div>
                        <div className="text-[#007377]">{fmtCurrency(t.stdLaborCostPerUnit)}</div>
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#F4F5F6] font-bold">
                    <td className="py-2 px-3 sticky left-0 bg-[#F4F5F6]" colSpan={9}>
                      Test / Programming / Commissioning (hrs / $)
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-2.5 text-right font-mono">
                        <div>{fmtNumber(t.testProgHrsPerUnit, 3)}h</div>
                        <div className="text-[#007377]">{fmtCurrency(t.testProgCostPerUnit)}</div>
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#F8FAFB]">
                    <td className="py-2 px-3 sticky left-0 bg-[#F8FAFB] font-semibold" colSpan={9}>
                      Mfg. Overhead ({flowCalc.controlTier.mfgOhRate}x)
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-2.5 text-right font-mono text-[#53565A]">
                        {fmtCurrency(t.mfgOhCostPerUnit)}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#E6F5F6] font-bold text-[#007377] border-t-2 border-[#009CA6]">
                    <td className="py-2.5 px-3 sticky left-0 bg-[#E6F5F6]" colSpan={9}>
                      TOTAL BURDENED LABOR / UNIT
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2.5 px-2.5 text-right font-mono text-sm">
                        {fmtCurrency(t.totalBurdenedLaborPerUnit)}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#373A3D] text-white font-bold">
                    <td className="py-2.5 px-3 sticky left-0 bg-[#373A3D]" colSpan={9}>
                      EXTENDED ORDER TOTAL ($)
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2.5 px-2.5 text-right font-mono">
                        {fmtCurrency(t.burdenedOrderTotal, 0)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {selectedStep && (
            <StepInspectorPanel
              step={selectedStep}
              stepResult={selectedStepResult}
              quote={quote}
              flowCalc={flowCalc}
              standards={standards}
              onChangeQuote={onChange}
              onUpdateStep={(patch) => updateStep(selectedStep.id, patch)}
              onDuplicateStep={() => duplicateStep(selectedStep.id)}
              onJumpToMechanical={onJumpToMechanical}
              numVal={numVal}
            />
          )}
        </div>
  );
}

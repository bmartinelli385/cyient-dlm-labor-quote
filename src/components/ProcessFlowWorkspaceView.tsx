import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitCompareArrows,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Table2,
  Trash2,
  Workflow,
  Wrench,
} from 'lucide-react';
import { COMPLEXITY_LABELS } from '../data/defaultStandards';
import {
  createProcessStepInstance,
  getProcessCatalogDef,
  getStageDef,
  PROCESS_STEP_CATALOG,
  renumberProcessFlow,
  syncQuoteFlagsFromProcessFlow,
} from '../data/processCatalog';
import type {
  CoatingMaterial,
  ComplexityLevel,
  IpcClass,
  ProcessCalcMode,
  ProcessFlowCalculationResult,
  ProcessStandards,
  ProcessStepInstance,
  ProcessStepTierResult,
  ProcessStepTypeId,
  ProcessValueClass,
  QuoteRecord,
  TraceabilityLevel,
} from '../types/quote';
import { fmtCurrency, fmtNumber } from '../utils/format';
import { buildProcessWhatIfScenario } from '../utils/processFlowEngine';
import type { WhatIfScenarioSpec } from '../utils/quoteEngine';

interface ProcessFlowWorkspaceViewProps {
  quote: QuoteRecord;
  flowCalc: ProcessFlowCalculationResult;
  standards: ProcessStandards;
  onChange: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onResetOverrides: () => void;
  onOpenDefinition: () => void;
  onJumpToMechanical: () => void;
  onNotify: (msg: string, tone?: 'success' | 'warn' | 'error') => void;
}

type WorkspaceMode = 'visual' | 'spreadsheet' | 'whatif';
type SheetFilter = 'ALL' | 'LABOR' | 'VA' | 'NVA';

function ComplexitySelect({
  value,
  onChange,
}: {
  value: ComplexityLevel;
  onChange: (v: ComplexityLevel) => void;
}) {
  return (
    <select
      className="cyient-input text-xs"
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

export function ProcessFlowWorkspaceView({
  quote,
  flowCalc,
  standards,
  onChange,
  onResetOverrides,
  onOpenDefinition,
  onJumpToMechanical,
  onNotify,
}: ProcessFlowWorkspaceViewProps) {
  const [mode, setMode] = useState<WorkspaceMode>('visual');
  const [sheetFilter, setSheetFilter] = useState<SheetFilter>('ALL');
  const [selectedStepId, setSelectedStepId] = useState<string>(quote.processFlow[0]?.id ?? '');
  const [selectedTierIdx, setSelectedTierIdx] = useState<number>(0); // 0 = first order tier, -1 = control
  const [addType, setAddType] = useState<ProcessStepTypeId>('custom');

  const [scenarioA, setScenarioA] = useState<WhatIfScenarioSpec>({
    label: 'Scenario A — Mature Repeat (85% LC)',
    presetId: 'easy',
  });
  const [scenarioB, setScenarioB] = useState<WhatIfScenarioSpec>({
    label: 'Scenario B — Hard / IPC-3',
    presetId: 'hard',
    ipcClass: 3,
  });

  const scenarioACalc = useMemo(
    () => buildProcessWhatIfScenario(quote, standards, scenarioA),
    [quote, standards, scenarioA]
  );
  const scenarioBCalc = useMemo(
    () => buildProcessWhatIfScenario(quote, standards, scenarioB),
    [quote, standards, scenarioB]
  );

  const flow = quote.processFlow ?? [];
  const allTiers = [flowCalc.controlTier, ...flowCalc.tiers];
  const displayTier =
    selectedTierIdx === -1
      ? flowCalc.controlTier
      : (flowCalc.tiers[selectedTierIdx] ?? flowCalc.tiers[0] ?? flowCalc.controlTier);

  const selectedStep = flow.find((s) => s.id === selectedStepId) ?? flow[0] ?? null;
  const selectedStepResult = selectedStep
    ? displayTier.steps.find((r) => r.stepId === selectedStep.id) ?? null
    : null;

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

  const updateStep = (stepId: string, patch: Partial<ProcessStepInstance>) => {
    onChange((q) => ({
      ...q,
      processFlow: q.processFlow.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    }));
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= flow.length) return;
    const next = [...flow];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    const renumbered = renumberProcessFlow(next);
    onChange((q) => syncQuoteFlagsFromProcessFlow(q, renumbered));
  };

  const removeStep = (stepId: string) => {
    const next = renumberProcessFlow(flow.filter((s) => s.id !== stepId));
    onChange((q) => ({ ...q, processFlow: next }));
    if (selectedStepId === stepId) {
      setSelectedStepId(next[0]?.id ?? '');
    }
  };

  const addStep = () => {
    const nextStep = createProcessStepInstance(
      addType,
      (flow.length + 1) * 10,
      addType === 'custom' ? `Custom Step ${flow.length + 1}` : undefined
    );
    const next = renumberProcessFlow([...flow, nextStep]);
    onChange((q) => syncQuoteFlagsFromProcessFlow(q, next));
    setSelectedStepId(nextStep.id);
    onNotify(`Added "${nextStep.label}" to process flow.`);
  };

  const filteredSheetSteps = useMemo(() => {
    return flow.filter((s) => {
      if (sheetFilter === 'LABOR') return s.applyLabor;
      if (sheetFilter === 'VA') return s.valueClass === 'VA';
      if (sheetFilter === 'NVA') return s.valueClass === 'NVA';
      return true;
    });
  }, [flow, sheetFilter]);

  const lcModelLabel =
    standards.learningCurve.model === 'wright-dejong'
      ? `Wright-DeJong · ${Math.round(standards.learningCurve.incompressibilityFactor * 100)}% floor`
      : standards.learningCurve.model === 'crawford'
        ? `Crawford · ${Math.round(standards.learningCurve.incompressibilityFactor * 100)}% floor`
        : 'Classic Wright';

  const totalDirectHrs = displayTier.vaHrsPerUnit + displayTier.nvaHrsPerUnit;
  const vaPctBar = totalDirectHrs > 0 ? displayTier.vaPct : 0;
  const nvaPctBar = totalDirectHrs > 0 ? Math.max(0, 100 - vaPctBar) : 0;

  return (
    <div className="space-y-4">
      {/* Top Sticky Summary, Mode Switch & VA/NVA Strip */}
      <div className="cyient-card p-4 sticky top-[68px] z-20 border-l-4 border-l-[#009CA6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Mode Switcher */}
          <div className="inline-flex bg-[#F4F5F6] p-1 rounded-lg border border-[#E2E5E9]">
            <button
              onClick={() => setMode('visual')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                mode === 'visual'
                  ? 'bg-[#009CA6] text-white shadow-xs'
                  : 'text-[#53565A] hover:text-[#373A3D]'
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
              Visual Flowchart
            </button>
            <button
              onClick={() => setMode('spreadsheet')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                mode === 'spreadsheet'
                  ? 'bg-[#009CA6] text-white shadow-xs'
                  : 'text-[#53565A] hover:text-[#373A3D]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Traditional Spreadsheet
            </button>
            <button
              onClick={() => setMode('whatif')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                mode === 'whatif'
                  ? 'bg-[#009CA6] text-white shadow-xs'
                  : 'text-[#53565A] hover:text-[#373A3D]'
              }`}
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              What-If Compare
            </button>
          </div>

          {/* Preset, LC & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Preview quantity tier"
              className="cyient-input w-48 text-xs font-semibold py-1"
              value={selectedTierIdx}
              onChange={(e) => setSelectedTierIdx(Number(e.target.value))}
            >
              <option value={-1}>Control (1 / 1)</option>
              {flowCalc.tiers.map((t, idx) => (
                <option key={t.id} value={idx}>
                  {t.label}
                </option>
              ))}
            </select>

            <div className="hidden lg:flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#009CA6]" />
              <select
                aria-label="Difficulty preset"
                className="cyient-input w-56 text-xs font-semibold py-1"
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
                {quote.overrides.presetId === null && (
                  <option value="custom">Custom Overrides</option>
                )}
              </select>
            </div>

            <div className="flex items-center gap-1 text-xs">
              <span className="font-semibold text-[#53565A]">LC%:</span>
              <input
                type="number"
                min={50}
                max={120}
                placeholder="Dept"
                title={lcModelLabel}
                className={`cyient-input w-16 text-xs font-mono text-right py-1 ${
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

            {flowCalc.overrideCount > 0 && (
              <button
                onClick={onResetOverrides}
                className="cyient-btn-secondary text-[11px] py-1 px-2"
                title="Clear all quote and step-level overrides"
              >
                <RotateCcw className="w-3 h-3" /> Reset ({flowCalc.overrideCount})
              </button>
            )}

            <button onClick={onOpenDefinition} className="cyient-btn-secondary text-xs py-1 px-2.5">
              Edit Routing
            </button>
          </div>
        </div>

        {/* VA vs NVA KPI Strip & Ratio Bar */}
        <div className="pt-2 border-t border-[#ECEEEF] grid grid-cols-2 md:grid-cols-6 gap-2.5 items-center">
          <div className="rounded-lg px-3 py-1.5 bg-emerald-50 border border-emerald-200">
            <div className="text-[10px] font-bold uppercase text-emerald-800">
              Value-Added (VA) · {flowCalc.vaStepCount} steps
            </div>
            <div className="font-mono text-sm font-bold text-emerald-700">
              {fmtNumber(displayTier.vaHrsPerUnit, 3)}h · {fmtCurrency(displayTier.vaBurdenedCostPerUnit)}/u
            </div>
            <div className="text-[10px] font-mono text-emerald-700">
              {displayTier.vaPct.toFixed(1)}% of active labor
            </div>
          </div>

          <div className="rounded-lg px-3 py-1.5 bg-amber-50 border border-amber-200">
            <div className="text-[10px] font-bold uppercase text-amber-800">
              Non-Value-Added (NVA) · {flowCalc.nvaStepCount} steps
            </div>
            <div className="font-mono text-sm font-bold text-amber-800">
              {fmtNumber(displayTier.nvaHrsPerUnit, 3)}h · {fmtCurrency(displayTier.nvaBurdenedCostPerUnit)}/u
            </div>
            <div className="text-[10px] font-mono text-amber-800">
              {nvaPctBar.toFixed(1)}% of active labor
            </div>
          </div>

          <div className="rounded-lg px-3 py-1.5 bg-[#F8FAFB] border border-[#E2E5E9]">
            <div className="text-[10px] font-bold uppercase text-[#53565A]">
              Burdened Unit ({displayTier.isControl ? '1/1' : `Ord ${displayTier.quoteQty.toLocaleString()}`})
            </div>
            <div className="font-mono text-sm font-bold text-[#007377]">
              {fmtCurrency(displayTier.totalBurdenedLaborPerUnit)}
              <span className="text-[10px] font-normal text-[#53565A]">/u</span>
            </div>
            <div className="text-[10px] font-mono text-[#53565A]">
              {fmtNumber(totalDirectHrs, 3)} hrs/u direct
            </div>
          </div>

          <div className="rounded-lg px-3 py-1.5 bg-[#F8FAFB] border border-[#E2E5E9]">
            <div className="text-[10px] font-bold uppercase text-[#53565A]">Order Labor Total</div>
            <div className="font-mono text-sm font-bold text-[#373A3D]">
              {fmtCurrency(displayTier.burdenedOrderTotal, 0)}
            </div>
            <div className="text-[10px] font-mono text-[#53565A]">
              OH {displayTier.mfgOhRate}x · {flowCalc.laborStepCount}/{flowCalc.activeStepCount} labor ON
            </div>
          </div>

          <div className="rounded-lg px-3 py-1.5 bg-[#E6F5F6] border border-[#99E0E5]">
            <div className="text-[10px] font-bold uppercase text-[#007377]">One-Time NRE</div>
            <div className="font-mono text-sm font-bold text-[#007377]">
              {fmtCurrency(flowCalc.nre.nrePrice)}
            </div>
            <div className="text-[10px] font-mono text-[#007377]">
              {fmtNumber(flowCalc.nre.totalSupportHours, 1)}h + tooling
            </div>
          </div>

          {/* Stacked VA / NVA Visual Ratio Bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] font-bold text-[#53565A]">
              <span className="text-emerald-700">VA {vaPctBar.toFixed(0)}%</span>
              <span className="text-amber-700">NVA {nvaPctBar.toFixed(0)}%</span>
            </div>
            <div className="h-3 rounded-full overflow-hidden bg-slate-200 flex">
              <div
                className="bg-emerald-500 h-full transition-all"
                style={{ width: `${vaPctBar}%` }}
                title={`Value-Added: ${vaPctBar.toFixed(1)}%`}
              />
              <div
                className="bg-amber-400 h-full transition-all"
                style={{ width: `${nvaPctBar}%` }}
                title={`Non-Value-Added: ${nvaPctBar.toFixed(1)}%`}
              />
            </div>
            <div className="text-[9px] text-[#53565A] truncate">{lcModelLabel}</div>
          </div>
        </div>
      </div>

      {/* Add Step Quick Bar */}
      {mode !== 'whatif' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#53565A]">
            <span className="font-semibold text-[#373A3D]">
              {flow.length} Process Steps
            </span>
            <span>•</span>
            <span>
              Click any step to inspect/edit labor, toggle <strong>Apply Labor</strong>, or switch <strong>VA / NVA</strong>.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Step type to add"
              className="cyient-input text-xs py-1 w-56"
              value={addType}
              onChange={(e) => setAddType(e.target.value as ProcessStepTypeId)}
            >
              <option value="custom">Custom Operation</option>
              {PROCESS_STEP_CATALOG.map((c) => (
                <option key={c.typeId} value={c.typeId}>
                  {c.label} ({c.defaultValueClass})
                </option>
              ))}
            </select>
            <button onClick={addStep} className="cyient-btn-secondary text-xs py-1 px-2.5">
              <Plus className="w-3.5 h-3.5 text-[#009CA6]" /> Add Step
            </button>
          </div>
        </div>
      )}

      {/* ==================== VISUAL FLOWCHART VIEW ==================== */}
      {mode === 'visual' && (
        <div className="space-y-4">
          {flow.length === 0 ? (
            <div className="cyient-card p-10 text-center space-y-3">
              <Workflow className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-[#373A3D]">
                No process steps defined yet
              </p>
              <button onClick={onOpenDefinition} className="cyient-btn-primary text-xs">
                Open Step 2: Process Definition
              </button>
            </div>
          ) : (
            <div className="cyient-card p-4">
              <div className="flex flex-wrap items-stretch gap-y-3 gap-x-1.5">
                {flow.map((step, idx) => {
                  const stage = getStageDef(step.stage);
                  const stepCalc = displayTier.steps.find((r) => r.stepId === step.id);
                  const isSelected = selectedStep?.id === step.id;
                  return (
                    <div key={step.id} className="flex items-center gap-1.5">
                      <div
                        onClick={() => setSelectedStepId(step.id)}
                        className={`w-[178px] rounded-xl border border-t-4 ${stage.borderTop} p-2.5 cursor-pointer transition select-none flex flex-col justify-between ${
                          isSelected
                            ? 'ring-2 ring-[#009CA6] border-[#009CA6] bg-[#F4FBFB] shadow-sm'
                            : step.applyLabor
                              ? 'bg-white border-[#D1D5DB] hover:border-[#009CA6]'
                              : 'bg-slate-50 border-dashed border-slate-300 opacity-70 hover:opacity-100'
                        }`}
                      >
                        {/* Top row: OP # + reorder/delete */}
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-[#373A3D]">
                            OP-{step.opNumber}
                          </span>
                          <div
                            className="flex items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              disabled={idx === 0}
                              onClick={() => moveStep(idx, -1)}
                              className="p-0.5 text-slate-400 hover:text-[#373A3D] disabled:opacity-25 cursor-pointer"
                              title="Move earlier"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              disabled={idx === flow.length - 1}
                              onClick={() => moveStep(idx, 1)}
                              className="p-0.5 text-slate-400 hover:text-[#373A3D] disabled:opacity-25 cursor-pointer"
                              title="Move later"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => removeStep(step.id)}
                              className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Remove step"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Step Title */}
                        <div className="mt-1.5">
                          <div className="text-xs font-bold text-[#373A3D] leading-tight line-clamp-2">
                            {step.label}
                          </div>
                          <div className="text-[9px] font-medium text-[#53565A] mt-0.5 flex items-center gap-1">
                            <span>{stage.shortLabel}</span>
                            <span>•</span>
                            <span className="font-mono">
                              {step.calcMode === 'engine' ? 'Engine' : 'Manual'}
                            </span>
                          </div>
                        </div>

                        {/* Quick VA/NVA & Apply Labor Toggles */}
                        <div
                          className="mt-2 flex items-center justify-between gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateStep(step.id, {
                                valueClass: step.valueClass === 'VA' ? 'NVA' : 'VA',
                              })
                            }
                            title="Toggle Value-Added / Non-Value-Added"
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer transition ${
                              step.valueClass === 'VA'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                            }`}
                          >
                            {step.valueClass}
                          </button>

                          <button
                            type="button"
                            onClick={() => updateStep(step.id, { applyLabor: !step.applyLabor })}
                            title="Toggle whether labor is applied to this operation"
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer transition ${
                              step.applyLabor
                                ? 'bg-[#E6F5F6] text-[#007377] border-[#99E0E5] hover:bg-[#CCECEF]'
                                : 'bg-slate-200 text-slate-600 border-slate-300 hover:bg-slate-300'
                            }`}
                          >
                            {step.applyLabor ? 'Labor ON' : 'No Labor'}
                          </button>
                        </div>

                        {/* Metrics Footer */}
                        <div className="mt-2 pt-1.5 border-t border-[#ECEEEF] flex items-center justify-between text-[10px] font-mono">
                          {step.applyLabor && stepCalc ? (
                            <>
                              <span className="text-[#53565A]">
                                {fmtNumber(stepCalc.secPerUnit, 1)}s
                              </span>
                              <span className="font-bold text-[#007377]">
                                {fmtCurrency(stepCalc.burdenedCostPerUnit)}/u
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 italic font-sans">Excluded ($0)</span>
                          )}
                        </div>
                      </div>
                      {idx < flow.length - 1 && (
                        <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected Step Inspector */}
          {selectedStep && (
            <StepInspectorPanel
              step={selectedStep}
              stepResult={selectedStepResult}
              quote={quote}
              flowCalc={flowCalc}
              standards={standards}
              onChangeQuote={onChange}
              onUpdateStep={(patch) => updateStep(selectedStep.id, patch)}
              onJumpToMechanical={onJumpToMechanical}
              numVal={numVal}
            />
          )}
        </div>
      )}

      {/* ==================== TRADITIONAL SPREADSHEET VIEW ==================== */}
      {mode === 'spreadsheet' && (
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
              Edit inline below, or click any step name to open its detailed engine panel underneath.
            </span>
          </div>

          <div className="cyient-card overflow-hidden">
            <div className="overflow-x-auto matrix-scroll">
              <table className="w-full text-[11px] border-collapse min-w-[1180px]">
                <thead>
                  <tr className="bg-[#373A3D] text-white text-[10px] font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-2 text-left sticky left-0 bg-[#373A3D] z-10 w-20">Op #</th>
                    <th className="py-2.5 px-2 text-left sticky left-[76px] bg-[#373A3D] z-10 min-w-[190px]">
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

                    return (
                      <tr
                        key={step.id}
                        className={`${
                          isSelected
                            ? 'bg-[#E6F5F6]/60'
                            : !step.applyLabor
                              ? 'bg-slate-50/70 opacity-65'
                              : 'hover:bg-[#F8FAFB]'
                        }`}
                      >
                        <td className="py-1.5 px-2 sticky left-0 bg-inherit z-10 border-r border-[#ECEEEF]">
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-bold text-[#373A3D]">
                              {step.opNumber}
                            </span>
                            <div className="flex flex-col">
                              <button
                                disabled={realIdx === 0}
                                onClick={() => moveStep(realIdx, -1)}
                                className="text-slate-400 hover:text-[#373A3D] disabled:opacity-20 cursor-pointer"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                disabled={realIdx === flow.length - 1}
                                onClick={() => moveStep(realIdx, 1)}
                                className="text-slate-400 hover:text-[#373A3D] disabled:opacity-20 cursor-pointer"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 sticky left-[76px] bg-inherit z-10 border-r border-[#ECEEEF]">
                          <button
                            type="button"
                            onClick={() => setSelectedStepId(step.id)}
                            className="text-left font-bold text-[#007377] hover:underline cursor-pointer"
                          >
                            {step.label}
                          </button>
                          <div className="text-[9px] text-[#53565A]">
                            {getStageDef(step.stage).shortLabel}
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
              onJumpToMechanical={onJumpToMechanical}
              numVal={numVal}
            />
          )}
        </div>
      )}

      {/* ==================== WHAT-IF COMPARE VIEW ==================== */}
      {mode === 'whatif' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: 'Comparison Scenario A', spec: scenarioA, setSpec: setScenarioA },
              { title: 'Comparison Scenario B', spec: scenarioB, setSpec: setScenarioB },
            ].map(({ title, spec, setSpec }) => (
              <div key={title} className="cyient-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-sm text-[#373A3D]">{title}</h4>
                  <input
                    className="cyient-input text-xs w-56 py-1"
                    value={spec.label}
                    onChange={(e) => setSpec({ ...spec, label: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="cyient-label">Preset</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.presetId ?? ''}
                      onChange={(e) =>
                        setSpec({ ...spec, presetId: e.target.value || undefined })
                      }
                    >
                      <option value="">Keep Current</option>
                      {standards.difficultyPresets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="cyient-label">IPC Class</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.ipcClass ?? ''}
                      onChange={(e) =>
                        setSpec({
                          ...spec,
                          ipcClass: e.target.value
                            ? (Number(e.target.value) as IpcClass)
                            : undefined,
                        })
                      }
                    >
                      <option value="">Keep ({quote.ipcClass})</option>
                      <option value={1}>Class 1</option>
                      <option value={2}>Class 2</option>
                      <option value={3}>Class 3</option>
                    </select>
                  </div>
                  <div>
                    <label className="cyient-label">Traceability</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.traceabilityLevel ?? ''}
                      onChange={(e) =>
                        setSpec({
                          ...spec,
                          traceabilityLevel:
                            e.target.value !== ''
                              ? (Number(e.target.value) as TraceabilityLevel)
                              : undefined,
                        })
                      }
                    >
                      <option value="">Keep ({quote.traceabilityLevel})</option>
                      {[0, 1, 2, 3, 4].map((l) => (
                        <option key={l} value={l}>
                          Level {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="cyient-label">TH Solder</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.solderMode ?? 'keep'}
                      onChange={(e) =>
                        setSpec({
                          ...spec,
                          solderMode: e.target.value as 'keep' | 'wave' | 'selective',
                        })
                      }
                    >
                      <option value="keep">Keep Current</option>
                      <option value="wave">Wave Solder</option>
                      <option value="selective">Selective Solder</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="cyient-card overflow-hidden">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#373A3D] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 text-left">Order / Kit Tier</th>
                  <th className="py-3 px-4 text-right">Baseline (Current)</th>
                  <th className="py-3 px-4 text-right">{scenarioA.label}</th>
                  <th className="py-3 px-4 text-right">Delta A</th>
                  <th className="py-3 px-4 text-right">{scenarioB.label}</th>
                  <th className="py-3 px-4 text-right">Delta B</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {flowCalc.tiers.map((t, idx) => {
                  const ta = scenarioACalc.tiers[idx];
                  const tb = scenarioBCalc.tiers[idx];
                  const dA = ta.totalBurdenedLaborPerUnit - t.totalBurdenedLaborPerUnit;
                  const pctA =
                    t.totalBurdenedLaborPerUnit > 0 ? (dA / t.totalBurdenedLaborPerUnit) * 100 : 0;
                  const dB = tb.totalBurdenedLaborPerUnit - t.totalBurdenedLaborPerUnit;
                  const pctB =
                    t.totalBurdenedLaborPerUnit > 0 ? (dB / t.totalBurdenedLaborPerUnit) * 100 : 0;

                  return (
                    <tr key={t.id} className="hover:bg-[#F8FAFB]">
                      <td className="py-3 px-4 font-semibold text-[#373A3D]">{t.label}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">
                          {fmtCurrency(t.totalBurdenedLaborPerUnit)}/u
                        </div>
                        <div className="text-[10px] text-[#53565A]">
                          VA {t.vaPct.toFixed(0)}% • {fmtCurrency(t.burdenedOrderTotal, 0)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">
                          {fmtCurrency(ta.totalBurdenedLaborPerUnit)}/u
                        </div>
                        <div className="text-[10px] text-[#53565A]">
                          VA {ta.vaPct.toFixed(0)}% • {fmtCurrency(ta.burdenedOrderTotal, 0)}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold ${
                          dA > 0 ? 'text-rose-600' : dA < 0 ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {dA >= 0 ? '+' : ''}
                        {fmtCurrency(dA)} ({pctA >= 0 ? '+' : ''}
                        {pctA.toFixed(1)}%)
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">
                          {fmtCurrency(tb.totalBurdenedLaborPerUnit)}/u
                        </div>
                        <div className="text-[10px] text-[#53565A]">
                          VA {tb.vaPct.toFixed(0)}% • {fmtCurrency(tb.burdenedOrderTotal, 0)}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold ${
                          dB > 0 ? 'text-rose-600' : dB < 0 ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {dB >= 0 ? '+' : ''}
                        {fmtCurrency(dB)} ({pctB >= 0 ? '+' : ''}
                        {pctB.toFixed(1)}%)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== STEP INSPECTOR PANEL ==================== */
function StepInspectorPanel({
  step,
  stepResult,
  quote,
  flowCalc,
  standards,
  onChangeQuote,
  onUpdateStep,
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

        <div className="flex flex-wrap items-center gap-3 text-xs">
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

/* ==================== ENGINE STEP FIELDS ==================== */
function EngineStepFields({
  step,
  stepResult,
  quote,
  flowCalc,
  standards,
  onChangeQuote,
  onUpdateStep,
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
  onJumpToMechanical: () => void;
  numVal: (v: string) => number;
}) {
  switch (step.typeId) {
    case 'smt':
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs uppercase tracking-wider text-[#373A3D]">
              SMT Line Parameters (Existing Rev 3.8.4 Engine)
            </span>
            <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={quote.smt.machineBuild}
                onChange={(e) =>
                  onChangeQuote((q) => ({
                    ...q,
                    smt: { ...q.smt, machineBuild: e.target.checked },
                  }))
                }
                className="accent-[#009CA6]"
              />
              Machine Build
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="cyient-label">SMT Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={quote.smt.codes}
                onChange={(e) =>
                  onChangeQuote((q) => ({
                    ...q,
                    smt: { ...q.smt, codes: numVal(e.target.value) },
                  }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">SMT Placements</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={quote.smt.parts}
                onChange={(e) =>
                  onChangeQuote((q) => ({
                    ...q,
                    smt: { ...q.smt, parts: numVal(e.target.value) },
                  }))
                }
              />
            </div>
            <div>
              <label className="cyient-label"># of Sides</label>
              <select
                className="cyient-input text-xs"
                value={quote.smt.sides}
                onChange={(e) =>
                  onChangeQuote((q) => ({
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
                onChange={(v) =>
                  onChangeQuote((q) => ({ ...q, smt: { ...q.smt, complexity: v } }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">X-Ray Parts</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={quote.smt.xrayParts}
                onChange={(e) =>
                  onChangeQuote((q) => ({
                    ...q,
                    smt: { ...q.smt, xrayParts: numVal(e.target.value) },
                  }))
                }
              />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={quote.smt.handSolder}
                  onChange={(e) =>
                    onChangeQuote((q) => ({
                      ...q,
                      smt: { ...q.smt, handSolder: e.target.checked },
                    }))
                  }
                  className="accent-[#009CA6]"
                />
                Hand Solder
              </label>
            </div>
            {quote.smt.handSolder && (
              <>
                <div>
                  <label className="cyient-label">Hand Solder Parts</label>
                  <input
                    type="number"
                    min={0}
                    className="cyient-input font-mono text-xs"
                    value={quote.smt.handSolderParts}
                    onChange={(e) =>
                      onChangeQuote((q) => ({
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
                      onChangeQuote((q) => ({
                        ...q,
                        smt: { ...q.smt, handSolderComplexity: v },
                      }))
                    }
                  />
                </div>
              </>
            )}
          </div>
          {stepResult?.subDetails && stepResult.subDetails.length > 0 && (
            <div className="pt-2 border-t border-[#E2E5E9]">
              <div className="text-[10px] font-bold uppercase text-[#53565A] mb-1.5">
                SMT Sub-Operation Breakdown
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                {stepResult.subDetails.map((sub) => (
                  <div
                    key={sub.label}
                    className="bg-white border border-[#E2E5E9] rounded px-2 py-1 flex justify-between gap-1 font-mono"
                  >
                    <span className="font-sans text-[#53565A] truncate">{sub.label}</span>
                    <span className="font-semibold text-[#007377]">
                      {fmtNumber(sub.secPerUnit, 1)}s
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      );

    case 'th_insertion_bw':
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="cyient-label">TH B/W Codes</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.thruHole.bwCodes}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  thruHole: { ...q.thruHole, bwAssembly: true, bwCodes: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">TH B/W Components</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.thruHole.bwComponents}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  thruHole: {
                    ...q.thruHole,
                    bwAssembly: true,
                    bwComponents: numVal(e.target.value),
                  },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">B/W Sides</label>
            <select
              className="cyient-input text-xs"
              value={quote.thruHole.bwSides}
              onChange={(e) =>
                onChangeQuote((q) => ({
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
                onChangeQuote((q) => ({ ...q, thruHole: { ...q.thruHole, bwComplexity: v } }))
              }
            />
          </div>
        </div>
      );

    case 'comp_prep':
      return (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="cyient-label">Prepped Codes</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.thruHole.preppedCodes}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  thruHole: {
                    ...q.thruHole,
                    preppedPartsKitting: true,
                    preppedCodes: numVal(e.target.value),
                  },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Prepped Parts / Unit</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.thruHole.preppedPartsPer}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  thruHole: {
                    ...q.thruHole,
                    preppedPartsKitting: true,
                    preppedPartsPer: numVal(e.target.value),
                  },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Mil-Spec Prepped Parts / Unit</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.thruHole.preppedMilSpecPartsPer}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  thruHole: {
                    ...q.thruHole,
                    preppedPartsKitting: true,
                    preppedMilSpecPartsPer: numVal(e.target.value),
                  },
                }))
              }
            />
          </div>
        </div>
      );

    case 'wave':
      return (
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-40">
            <label className="cyient-label">Wave Sides</label>
            <select
              className="cyient-input text-xs"
              value={quote.waveSs.waveSides}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  waveSs: {
                    ...q.waveSs,
                    wave: true,
                    waveSides: Number(e.target.value) as 1 | 2,
                  },
                }))
              }
            >
              <option value={1}>1 Side</option>
              <option value={2}>2 Sides</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold mt-4 cursor-pointer">
            <input
              type="checkbox"
              checked={quote.waveSs.waveFixtures}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  waveSs: { ...q.waveSs, waveFixtures: e.target.checked },
                }))
              }
              className="accent-[#009CA6]"
            />
            Wave Carrier Fixtures Required
          </label>
        </div>
      );

    case 'selective_solder':
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="cyient-label">SS Sides</label>
            <select
              className="cyient-input text-xs"
              value={quote.waveSs.ssSides}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  waveSs: {
                    ...q.waveSs,
                    selectiveSolder: true,
                    ssSides: Number(e.target.value) as 1 | 2,
                  },
                }))
              }
            >
              <option value={1}>1 Side</option>
              <option value={2}>2 Sides</option>
            </select>
          </div>
          <div>
            <label className="cyient-label">SS Parts</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.waveSs.ssParts}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  waveSs: {
                    ...q.waveSs,
                    selectiveSolder: true,
                    ssParts: numVal(e.target.value),
                  },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">SS Pins to Solder</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.waveSs.ssPinsToSolder}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  waveSs: {
                    ...q.waveSs,
                    selectiveSolder: true,
                    ssPinsToSolder: numVal(e.target.value),
                  },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">SS Complexity</label>
            <ComplexitySelect
              value={quote.waveSs.ssComplexity}
              onChange={(v) =>
                onChangeQuote((q) => ({ ...q, waveSs: { ...q.waveSs, ssComplexity: v } }))
              }
            />
          </div>
        </div>
      );

    case 'after_wave':
      return (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className="cyient-label">Trim / Touch-Up</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.aw.trimTouchUpParts}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  aw: { ...q.aw, enabled: true, trimTouchUpParts: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Hand Solder Parts</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.aw.handSolderParts}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  aw: { ...q.aw, enabled: true, handSolderParts: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Install Parts</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.aw.installParts}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  aw: { ...q.aw, enabled: true, installParts: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Add. Sec / Unit</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.aw.additionalSecPerUnit}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  aw: { ...q.aw, additionalSecPerUnit: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Complexity</label>
            <ComplexitySelect
              value={quote.aw.complexity}
              onChange={(v) => onChangeQuote((q) => ({ ...q, aw: { ...q.aw, complexity: v } }))}
            />
          </div>
        </div>
      );

    case 'secondary_ops':
      return (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={quote.finalAssembly.conformalCoating}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  finalAssembly: { ...q.finalAssembly, conformalCoating: e.target.checked },
                }))
              }
              className="accent-[#009CA6]"
            />
            Include Conformal Coating (Existing CC Engine)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="cyient-label">Coating Material</label>
              <select
                className="cyient-input text-xs"
                value={quote.finalAssembly.coatingMaterial}
                onChange={(e) =>
                  onChangeQuote((q) => ({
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
                  onChangeQuote((q) => ({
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
              <label className="cyient-label">Masked Areas</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={quote.finalAssembly.maskedAreas}
                onChange={(e) =>
                  onChangeQuote((q) => ({
                    ...q,
                    finalAssembly: { ...q.finalAssembly, maskedAreas: numVal(e.target.value) },
                  }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Extra Setup (m/kit)</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={step.setupMinPerLot}
                onChange={(e) => onUpdateStep({ setupMinPerLot: numVal(e.target.value) })}
              />
            </div>
            <div>
              <label className="cyient-label">Extra Run (s/unit)</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={step.runSecPerUnit}
                onChange={(e) => onUpdateStep({ runSecPerUnit: numVal(e.target.value) })}
              />
            </div>
          </div>
        </div>
      );

    case 'depanel_router':
      return (
        <div className="max-w-xs space-y-1.5">
          <label className="cyient-label">Total Route Tabs (from Step 1 Geometry)</label>
          <input
            type="number"
            min={0}
            className="cyient-input font-mono text-xs"
            value={quote.totalRouteTabs}
            onChange={(e) =>
              onChangeQuote((q) => ({ ...q, totalRouteTabs: numVal(e.target.value) }))
            }
          />
          <p className="text-[11px] text-[#53565A]">
            Standard: {standards.baseTimes.routeDepanelSec} sec / route tab.
          </p>
        </div>
      );

    case 'depanel_vscore':
      return (
        <div className="max-w-xs space-y-1.5">
          <label className="cyient-label">Total Rails (from Step 1 Geometry)</label>
          <input
            type="number"
            min={0}
            className="cyient-input font-mono text-xs"
            value={quote.totalRails}
            onChange={(e) => onChangeQuote((q) => ({ ...q, totalRails: numVal(e.target.value) }))}
          />
          <p className="text-[11px] text-[#53565A]">
            Standard: {standards.baseTimes.railDepanelSec} sec / rail.
          </p>
        </div>
      );

    case 'wash_machine':
      return (
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <div>
            <label className="cyient-label">Wash Complexity</label>
            <ComplexitySelect
              value={quote.wash.complexity}
              onChange={(v) =>
                onChangeQuote((q) => ({ ...q, wash: { ...q.wash, complexity: v } }))
              }
            />
          </div>
          <div className="flex flex-col justify-end text-xs text-[#53565A] pb-1">
            <span>
              Basket Capacity:{' '}
              <strong className="font-mono text-[#007377]">
                {flowCalc.maxBoardsPerWashBasket} boards
              </strong>
            </span>
          </div>
        </div>
      );

    case 'wash_manual':
      return (
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <div>
            <label className="cyient-label">Add. Manual Wash (sec / unit)</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.wash.additionalManualSec}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  wash: { ...q.wash, additionalManualSec: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div className="flex flex-col justify-end text-xs text-[#53565A] pb-1">
            <span>
              Board Area:{' '}
              <strong className="font-mono">{fmtNumber(flowCalc.boardAreaMm2, 0)} mm²</strong>
            </span>
          </div>
        </div>
      );

    case 'labeling':
      return (
        <div className="max-w-xs space-y-1.5">
          <label className="cyient-label"># of Labels per Unit</label>
          <input
            type="number"
            min={0}
            className="cyient-input font-mono text-xs"
            value={quote.finalAssembly.labels}
            onChange={(e) =>
              onChangeQuote((q) => ({
                ...q,
                finalAssembly: { ...q.finalAssembly, labels: numVal(e.target.value) },
              }))
            }
          />
          <p className="text-[11px] text-[#53565A]">
            Standard: {standards.baseTimes.labelSec} sec / label.
          </p>
        </div>
      );

    case 'packaging':
      return (
        <div className="max-w-xs space-y-1.5">
          <label className="cyient-label">Additional Pack-Out (sec / unit)</label>
          <input
            type="number"
            min={0}
            className="cyient-input font-mono text-xs"
            value={quote.finalAssembly.additionalPackOutSec}
            onChange={(e) =>
              onChangeQuote((q) => ({
                ...q,
                finalAssembly: {
                  ...q.finalAssembly,
                  packOut: true,
                  additionalPackOutSec: numVal(e.target.value),
                },
              }))
            }
          />
          <p className="text-[11px] text-[#53565A]">
            Base Packaging: {standards.baseTimes.packagingSec} sec / unit.
          </p>
        </div>
      );

    case 'test_ict':
      return (
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <div>
            <label className="cyient-label">ICT Test Time (min / unit)</label>
            <input
              type="number"
              min={0}
              step={0.1}
              className="cyient-input font-mono text-xs"
              value={quote.test.ictTimeMin ?? quote.test.totalTestTimeMin}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  test: { ...q.test, enabled: true, ictTimeMin: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Test Complexity</label>
            <ComplexitySelect
              value={quote.test.complexity}
              onChange={(v) =>
                onChangeQuote((q) => ({ ...q, test: { ...q.test, complexity: v } }))
              }
            />
          </div>
        </div>
      );

    case 'test_fct':
      return (
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <div>
            <label className="cyient-label">FCT Test Time (min / unit)</label>
            <input
              type="number"
              min={0}
              step={0.1}
              className="cyient-input font-mono text-xs"
              value={quote.test.fctTimeMin ?? quote.test.totalTestTimeMin}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  test: { ...q.test, enabled: true, fctTimeMin: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Test Complexity</label>
            <ComplexitySelect
              value={quote.test.complexity}
              onChange={(v) =>
                onChangeQuote((q) => ({ ...q, test: { ...q.test, complexity: v } }))
              }
            />
          </div>
        </div>
      );

    case 'test_fpt':
      return (
        <div className="grid grid-cols-3 gap-3 max-w-lg">
          <div>
            <label className="cyient-label">Net Count</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.test.fpNets}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  test: { ...q.test, flyingProbe: true, fpNets: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">Add. Sec / Unit</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={quote.test.fpTestTimeAddSec}
              onChange={(e) =>
                onChangeQuote((q) => ({
                  ...q,
                  test: { ...q.test, fpTestTimeAddSec: numVal(e.target.value) },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">FP Complexity</label>
            <ComplexitySelect
              value={quote.test.fpComplexity}
              onChange={(v) =>
                onChangeQuote((q) => ({ ...q, test: { ...q.test, fpComplexity: v } }))
              }
            />
          </div>
        </div>
      );

    case 'test_programming':
      return (
        <div className="max-w-xs space-y-1.5">
          <label className="cyient-label">Programming Time (min / unit)</label>
          <input
            type="number"
            min={0}
            step={0.1}
            className="cyient-input font-mono text-xs"
            value={quote.test.programTimeMin}
            onChange={(e) =>
              onChangeQuote((q) => ({
                ...q,
                test: { ...q.test, programming: true, programTimeMin: numVal(e.target.value) },
              }))
            }
          />
        </div>
      );

    case 'mech_assembly':
      return (
        <div className="rounded-lg bg-[#E6F5F6] border border-[#99E0E5] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#007377]">
              <Wrench className="w-4 h-4" />
              Multi-Level Mechanical / Box Build (Auto-Linked)
            </div>
            <div className="text-xs text-[#373A3D]">
              Run: <strong className="font-mono">{fmtNumber(flowCalc.mechanicalTotalRunMinPerTopUnit, 2)} min/top unit</strong>{' '}
              • Lot Setup:{' '}
              <strong className="font-mono">{fmtNumber(flowCalc.mechanicalTotalSetupMinPerTopLot, 1)} min/kit</strong>{' '}
              • {quote.mechanical.levels.reduce((s, l) => s + l.items.length, 0)} operations across{' '}
              {quote.mechanical.levels.length} levels.
            </div>
          </div>
          <button onClick={onJumpToMechanical} className="cyient-btn-primary text-xs">
            Open Mechanical Builder <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      );

    case 'inventory':
      return (
        <div className="max-w-sm space-y-1.5">
          <label className="cyient-label">Total Unique Codes (Stockroom Engine)</label>
          <input
            type="number"
            min={0}
            className="cyient-input font-mono text-xs"
            value={quote.totalCodes}
            onChange={(e) => onChangeQuote((q) => ({ ...q, totalCodes: numVal(e.target.value) }))}
          />
          <p className="text-[11px] text-[#53565A]">
            Uses Stockroom standard ({standards.baseTimes.stkKitPerCodeSec} sec/code ÷ kit qty × traceability).
          </p>
        </div>
      );

    case 'smt_kit':
      return (
        <div className="max-w-sm space-y-1.5">
          <label className="cyient-label">SMT Unique Codes (SMT Kit Engine)</label>
          <input
            type="number"
            min={0}
            className="cyient-input font-mono text-xs"
            value={quote.smt.codes}
            onChange={(e) =>
              onChangeQuote((q) => ({ ...q, smt: { ...q.smt, codes: numVal(e.target.value) } }))
            }
          />
          <p className="text-[11px] text-[#53565A]">
            Uses SMT Kit standard ({standards.baseTimes.smtKitPerCodeSec} sec/code ÷ kit qty × traceability).
          </p>
        </div>
      );

    default: {
      const defaultCountHint =
        step.typeId === 'recv_cots'
          ? quote.totalCodes
          : step.typeId === 'th_kit'
            ? quote.thruHole.bwCodes
            : quote.mechanical.levels.reduce((s, l) => s + l.items.length, 0);
      return (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="cyient-label">Setup (min / kit)</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={step.setupMinPerLot}
              onChange={(e) => onUpdateStep({ setupMinPerLot: numVal(e.target.value) })}
            />
          </div>
          <div>
            <label className="cyient-label">Sec / Code</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={step.perCodeSec}
              onChange={(e) => onUpdateStep({ perCodeSec: numVal(e.target.value) })}
            />
          </div>
          <div>
            <label className="cyient-label">
              Code / Line Count (auto: {defaultCountHint})
            </label>
            <input
              type="number"
              min={0}
              placeholder={String(defaultCountHint)}
              className="cyient-input font-mono text-xs"
              value={step.codeCountOverride ?? ''}
              onChange={(e) =>
                onUpdateStep({
                  codeCountOverride: e.target.value.trim() === '' ? null : numVal(e.target.value),
                })
              }
            />
          </div>
        </div>
      );
    }
  }
}

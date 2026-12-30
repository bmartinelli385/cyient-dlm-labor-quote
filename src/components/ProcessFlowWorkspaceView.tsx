import { useMemo, useState, type DragEvent } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  GitCompareArrows,
  GripVertical,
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
  duplicateProcessStep,
  extractEngineParamsForStep,
  getProcessCatalogDef,
  getStageDef,
  insertNewProcessStepAt,
  PROCESS_STEP_CATALOG,
  renumberProcessFlow,
  reorderProcessSteps,
  syncQuoteFlagsFromProcessFlow,
} from '../data/processCatalog';
import type {
  CoatingMaterial,
  ComplexityLevel,
  IpcClass,
  ProcessCalcMode,
  ProcessFlowCalculationResult,
  ProcessStandards,
  ProcessStepEngineParams,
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
type DropTarget =
  | { index: number; position: 'before' | 'after' }
  | { end: true }
  | null;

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
  const [dragStepIndex, setDragStepIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);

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
  const typeCounts = useMemo(() => {
    const map = new Map<ProcessStepTypeId, number>();
    for (const s of flow) {
      map.set(s.typeId, (map.get(s.typeId) ?? 0) + 1);
    }
    return map;
  }, [flow]);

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

  const clearDrag = () => {
    setDragStepIndex(null);
    setDropTarget(null);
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

  const duplicateStep = (stepId: string) => {
    const res = duplicateProcessStep(flow, stepId, quote);
    if (!res) return;
    onChange((q) => syncQuoteFlagsFromProcessFlow(q, res.nextFlow));
    setSelectedStepId(res.duplicatedStep.id);
    onNotify(
      `Duplicated as "${res.duplicatedStep.label}" (OP-${res.duplicatedStep.opNumber}) with independent parameters.`
    );
  };

  const removeStep = (stepId: string) => {
    const next = renumberProcessFlow(flow.filter((s) => s.id !== stepId));
    onChange((q) => ({ ...q, processFlow: next }));
    if (selectedStepId === stepId) {
      setSelectedStepId(next[0]?.id ?? '');
    }
  };

  const addStep = () => {
    const { nextFlow, insertedStep } = insertNewProcessStepAt(
      flow,
      addType,
      flow.length,
      quote,
      addType === 'custom' ? `Custom Step ${flow.length + 1}` : undefined
    );
    onChange((q) => syncQuoteFlagsFromProcessFlow(q, nextFlow));
    setSelectedStepId(insertedStep.id);
    onNotify(`Added "${insertedStep.label}" at OP-${insertedStep.opNumber}.`);
  };

  const handleStepDragStart = (e: DragEvent<HTMLElement>, index: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
    setDragStepIndex(index);
  };

  const resolveDraggedIndex = (e: DragEvent<HTMLElement>): number | null => {
    if (dragStepIndex !== null) return dragStepIndex;
    const parsed = parseInt(e.dataTransfer.getData('text/plain'), 10);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const handleCardDragOver = (e: DragEvent<HTMLElement>, index: number) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
    if (
      !dropTarget ||
      !('index' in dropTarget) ||
      dropTarget.index !== index ||
      dropTarget.position !== position
    ) {
      setDropTarget({ index, position });
    }
  };

  const handleCardDrop = (e: DragEvent<HTMLElement>, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    const fromIdx = resolveDraggedIndex(e);
    if (fromIdx !== null) {
      const rect = e.currentTarget.getBoundingClientRect();
      const position: 'before' | 'after' =
        e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
      const reordered = reorderProcessSteps(flow, fromIdx, targetIndex, position);
      if (reordered !== flow) {
        onChange((q) => syncQuoteFlagsFromProcessFlow(q, reordered));
      }
    }
    clearDrag();
  };

  const handleRowDragOver = (e: DragEvent<HTMLElement>, realIdx: number) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (
      !dropTarget ||
      !('index' in dropTarget) ||
      dropTarget.index !== realIdx ||
      dropTarget.position !== position
    ) {
      setDropTarget({ index: realIdx, position });
    }
  };

  const handleRowDrop = (e: DragEvent<HTMLElement>, targetIdx: number) => {
    e.preventDefault();
    e.stopPropagation();
    const fromIdx = resolveDraggedIndex(e);
    if (fromIdx !== null) {
      const rect = e.currentTarget.getBoundingClientRect();
      const position: 'before' | 'after' =
        e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      const reordered = reorderProcessSteps(flow, fromIdx, targetIdx, position);
      if (reordered !== flow) {
        onChange((q) => syncQuoteFlagsFromProcessFlow(q, reordered));
      }
    }
    clearDrag();
  };

  const handleFlowEndDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const fromIdx = resolveDraggedIndex(e);
    if (fromIdx !== null && flow.length > 0 && fromIdx !== flow.length - 1) {
      const reordered = reorderProcessSteps(flow, fromIdx, flow.length - 1, 'after');
      if (reordered !== flow) {
        onChange((q) => syncQuoteFlagsFromProcessFlow(q, reordered));
      }
    }
    clearDrag();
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
              <strong>Drag &amp; drop</strong> steps to reorder, click <strong>Duplicate</strong> for multi-pass operations, or click any step to edit labor / <strong>VA / NVA</strong>.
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
            <div
              className={`cyient-card p-4 transition ${
                dragStepIndex !== null && dropTarget && 'end' in dropTarget
                  ? 'ring-2 ring-dashed ring-[#009CA6] bg-[#E6F5F6]/30'
                  : ''
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                if (!dropTarget || !('end' in dropTarget)) {
                  setDropTarget({ end: true });
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDropTarget(null);
                }
              }}
              onDrop={handleFlowEndDrop}
            >
              <div className="flex flex-wrap items-stretch gap-y-3 gap-x-1.5">
                {flow.map((step, idx) => {
                  const stage = getStageDef(step.stage);
                  const stepCalc = displayTier.steps.find((r) => r.stepId === step.id);
                  const isSelected = selectedStep?.id === step.id;
                  const sameCount = typeCounts.get(step.typeId) ?? 1;
                  const isDraggingThis = dragStepIndex === idx;
                  const dropBefore =
                    dropTarget &&
                    'index' in dropTarget &&
                    dropTarget.index === idx &&
                    dropTarget.position === 'before';
                  const dropAfter =
                    dropTarget &&
                    'index' in dropTarget &&
                    dropTarget.index === idx &&
                    dropTarget.position === 'after';

                  return (
                    <div key={step.id} className="flex items-center gap-1.5 relative">
                      {dropBefore && (
                        <div
                          className="absolute -left-1 top-1 bottom-1 w-1 rounded-full bg-[#009CA6] z-10 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      <div
                        draggable
                        onDragStart={(e) => handleStepDragStart(e, idx)}
                        onDragOver={(e) => handleCardDragOver(e, idx)}
                        onDrop={(e) => handleCardDrop(e, idx)}
                        onDragEnd={clearDrag}
                        onClick={() => setSelectedStepId(step.id)}
                        className={`w-[186px] rounded-xl border border-t-4 ${stage.borderTop} p-2.5 cursor-pointer transition select-none flex flex-col justify-between ${
                          isDraggingThis
                            ? 'opacity-40 scale-95 ring-2 ring-[#009CA6]'
                            : isSelected
                              ? 'ring-2 ring-[#009CA6] border-[#009CA6] bg-[#F4FBFB] shadow-sm'
                              : step.applyLabor
                                ? 'bg-white border-[#D1D5DB] hover:border-[#009CA6]'
                                : 'bg-slate-50 border-dashed border-slate-300 opacity-70 hover:opacity-100'
                        }`}
                      >
                        {/* Top row: drag handle + OP # + reorder/duplicate/delete */}
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-0.5 min-w-0">
                            <GripVertical
                              className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab active:cursor-grabbing"
                              aria-label={`Drag OP-${step.opNumber} to reorder`}
                            />
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-[#373A3D]">
                              OP-{step.opNumber}
                            </span>
                          </div>
                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                            onDragStart={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveStep(idx, -1)}
                              className="p-0.5 text-slate-400 hover:text-[#373A3D] disabled:opacity-25 cursor-pointer"
                              title="Move earlier"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === flow.length - 1}
                              onClick={() => moveStep(idx, 1)}
                              className="p-0.5 text-slate-400 hover:text-[#373A3D] disabled:opacity-25 cursor-pointer"
                              title="Move later"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateStep(step.id)}
                              className="p-0.5 text-slate-400 hover:text-[#007377] cursor-pointer"
                              title="Duplicate step (add independent pass)"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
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
                          <div className="text-[9px] font-medium text-[#53565A] mt-0.5 flex flex-wrap items-center gap-1">
                            <span>{stage.shortLabel}</span>
                            <span>•</span>
                            <span className="font-mono">
                              {step.calcMode === 'engine' ? 'Engine' : 'Manual'}
                            </span>
                            {step.engineParams ? (
                              <span className="px-1 py-0.1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[8px]">
                                Indep.
                              </span>
                            ) : sameCount > 1 ? (
                              <span className="px-1 py-0.1 rounded bg-slate-100 text-slate-600 border border-slate-200 font-semibold text-[8px]">
                                Pass
                              </span>
                            ) : null}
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
                      {dropAfter && (
                        <div
                          className="absolute right-4 top-1 bottom-1 w-1 rounded-full bg-[#009CA6] z-10 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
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
              onDuplicateStep={() => duplicateStep(selectedStep.id)}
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
  const ep = step.engineParams;
  const sameTypeSteps = quote.processFlow.filter((s) => s.typeId === step.typeId);
  const sameTypeCount = sameTypeSteps.length;
  const passIdx = Math.max(1, sameTypeSteps.findIndex((s) => s.id === step.id) + 1);
  const isCodeCountStep =
    step.typeId === 'inventory' ||
    step.typeId === 'smt_kit' ||
    step.typeId === 'th_kit' ||
    step.typeId === 'mech_kit' ||
    step.typeId === 'recv_cots' ||
    step.typeId === 'recv_drawing';

  const updateEp = (patch: Partial<ProcessStepEngineParams>) => {
    onUpdateStep({ engineParams: { ...(ep ?? {}), ...patch } });
  };

  const makeIndependent = () => {
    const snapshot = extractEngineParamsForStep(step, quote);
    if (snapshot) {
      onUpdateStep({ engineParams: snapshot });
    }
  };

  const copyQuoteDefaults = () => {
    const snapshot = extractEngineParamsForStep({ typeId: step.typeId }, quote);
    if (snapshot) {
      onUpdateStep({ engineParams: snapshot });
    }
  };

  const showBanner = !isCodeCountStep && (Boolean(ep) || sameTypeCount > 1);

  const renderBanner = () => {
    if (!showBanner) return null;
    if (ep) {
      return (
        <div className="mb-3 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-indigo-800">
            Independent Pass Parameters (Pass {passIdx} of {sameTypeCount}) — edits here only affect OP-{step.opNumber}
          </span>
          <button
            type="button"
            onClick={copyQuoteDefaults}
            className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-800 font-semibold text-[10px] cursor-pointer"
          >
            Copy Quote Defaults
          </button>
        </div>
      );
    }
    return (
      <div className="mb-3 rounded-lg bg-slate-100 border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-slate-700">
          Pass {passIdx} of {sameTypeCount} (Quote-linked — edits on independent passes won&apos;t affect this step)
        </span>
        <button
          type="button"
          onClick={makeIndependent}
          className="px-2 py-0.5 rounded bg-white hover:bg-[#E6F5F6] border border-[#009CA6] text-[#007377] font-semibold text-[10px] cursor-pointer"
        >
          Make Independent
        </button>
      </div>
    );
  };

  const renderFields = () => {
    switch (step.typeId) {
      case 'smt': {
        const machineBuild = ep?.smtMachineBuild ?? quote.smt.machineBuild;
        const codes = ep?.smtCodes ?? quote.smt.codes;
        const parts = ep?.smtParts ?? quote.smt.parts;
        const sides = ep?.smtSides ?? quote.smt.sides;
        const complexity = ep?.smtComplexity ?? quote.smt.complexity;
        const xrayParts = ep?.smtXrayParts ?? quote.smt.xrayParts;
        const handSolder = ep?.smtHandSolder ?? quote.smt.handSolder;
        const handSolderParts = ep?.smtHandSolderParts ?? quote.smt.handSolderParts;
        const handSolderComplexity =
          ep?.smtHandSolderComplexity ?? quote.smt.handSolderComplexity;

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs uppercase tracking-wider text-[#373A3D]">
                SMT Line Parameters (Existing Rev 3.8.4 Engine)
              </span>
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={machineBuild}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtMachineBuild: e.target.checked })
                      : onChangeQuote((q) => ({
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
                  value={codes}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtCodes: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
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
                  value={parts}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtParts: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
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
                  value={sides}
                  onChange={(e) => {
                    const v = Number(e.target.value) as 1 | 2;
                    if (ep) updateEp({ smtSides: v });
                    else onChangeQuote((q) => ({ ...q, smt: { ...q.smt, sides: v } }));
                  }}
                >
                  <option value={1}>1 - Single Sided</option>
                  <option value={2}>2 - Double Sided</option>
                </select>
              </div>
              <div>
                <label className="cyient-label">Complexity</label>
                <ComplexitySelect
                  value={complexity}
                  onChange={(v) =>
                    ep
                      ? updateEp({ smtComplexity: v })
                      : onChangeQuote((q) => ({ ...q, smt: { ...q.smt, complexity: v } }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label">X-Ray Parts</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono text-xs"
                  value={xrayParts}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtXrayParts: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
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
                    checked={handSolder}
                    onChange={(e) =>
                      ep
                        ? updateEp({ smtHandSolder: e.target.checked })
                        : onChangeQuote((q) => ({
                            ...q,
                            smt: { ...q.smt, handSolder: e.target.checked },
                          }))
                    }
                    className="accent-[#009CA6]"
                  />
                  Hand Solder
                </label>
              </div>
              {handSolder && (
                <>
                  <div>
                    <label className="cyient-label">Hand Solder Parts</label>
                    <input
                      type="number"
                      min={0}
                      className="cyient-input font-mono text-xs"
                      value={handSolderParts}
                      onChange={(e) =>
                        ep
                          ? updateEp({ smtHandSolderParts: numVal(e.target.value) })
                          : onChangeQuote((q) => ({
                              ...q,
                              smt: { ...q.smt, handSolderParts: numVal(e.target.value) },
                            }))
                      }
                    />
                  </div>
                  <div>
                    <label className="cyient-label">Hand Complexity</label>
                    <ComplexitySelect
                      value={handSolderComplexity}
                      onChange={(v) =>
                        ep
                          ? updateEp({ smtHandSolderComplexity: v })
                          : onChangeQuote((q) => ({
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
      }

      case 'th_insertion_bw': {
        const bwCodes = ep?.bwCodes ?? quote.thruHole.bwCodes;
        const bwComponents = ep?.bwComponents ?? quote.thruHole.bwComponents;
        const bwSides = ep?.bwSides ?? quote.thruHole.bwSides;
        const bwComplexity = ep?.bwComplexity ?? quote.thruHole.bwComplexity;

        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="cyient-label">TH B/W Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={bwCodes}
                onChange={(e) =>
                  ep
                    ? updateEp({ bwCodes: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={bwComponents}
                onChange={(e) =>
                  ep
                    ? updateEp({ bwComponents: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={bwSides}
                onChange={(e) => {
                  const v = Number(e.target.value) as 1 | 2;
                  if (ep) updateEp({ bwSides: v });
                  else onChangeQuote((q) => ({ ...q, thruHole: { ...q.thruHole, bwSides: v } }));
                }}
              >
                <option value={1}>1 Side</option>
                <option value={2}>2 Sides</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">B/W Complexity</label>
              <ComplexitySelect
                value={bwComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ bwComplexity: v })
                    : onChangeQuote((q) => ({ ...q, thruHole: { ...q.thruHole, bwComplexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'comp_prep': {
        const preppedCodes = ep?.preppedCodes ?? quote.thruHole.preppedCodes;
        const preppedPartsPer = ep?.preppedPartsPer ?? quote.thruHole.preppedPartsPer;
        const preppedMilSpecPartsPer =
          ep?.preppedMilSpecPartsPer ?? quote.thruHole.preppedMilSpecPartsPer;

        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="cyient-label">Prepped Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={preppedCodes}
                onChange={(e) =>
                  ep
                    ? updateEp({ preppedCodes: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={preppedPartsPer}
                onChange={(e) =>
                  ep
                    ? updateEp({ preppedPartsPer: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={preppedMilSpecPartsPer}
                onChange={(e) =>
                  ep
                    ? updateEp({ preppedMilSpecPartsPer: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
      }

      case 'wave': {
        const waveSides = ep?.waveSides ?? quote.waveSs.waveSides;
        const waveFixtures = ep?.waveFixtures ?? quote.waveSs.waveFixtures;

        return (
          <div className="flex flex-wrap items-center gap-4">
            <div className="w-40">
              <label className="cyient-label">Wave Sides</label>
              <select
                className="cyient-input text-xs"
                value={waveSides}
                onChange={(e) => {
                  const v = Number(e.target.value) as 1 | 2;
                  if (ep) updateEp({ waveSides: v });
                  else
                    onChangeQuote((q) => ({
                      ...q,
                      waveSs: { ...q.waveSs, wave: true, waveSides: v },
                    }));
                }}
              >
                <option value={1}>1 Side</option>
                <option value={2}>2 Sides</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold mt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={waveFixtures}
                onChange={(e) =>
                  ep
                    ? updateEp({ waveFixtures: e.target.checked })
                    : onChangeQuote((q) => ({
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
      }

      case 'selective_solder': {
        const ssSides = ep?.ssSides ?? quote.waveSs.ssSides;
        const ssParts = ep?.ssParts ?? quote.waveSs.ssParts;
        const ssPinsToSolder = ep?.ssPinsToSolder ?? quote.waveSs.ssPinsToSolder;
        const ssComplexity = ep?.ssComplexity ?? quote.waveSs.ssComplexity;

        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="cyient-label">SS Sides</label>
              <select
                className="cyient-input text-xs"
                value={ssSides}
                onChange={(e) => {
                  const v = Number(e.target.value) as 1 | 2;
                  if (ep) updateEp({ ssSides: v });
                  else
                    onChangeQuote((q) => ({
                      ...q,
                      waveSs: { ...q.waveSs, selectiveSolder: true, ssSides: v },
                    }));
                }}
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
                value={ssParts}
                onChange={(e) =>
                  ep
                    ? updateEp({ ssParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={ssPinsToSolder}
                onChange={(e) =>
                  ep
                    ? updateEp({ ssPinsToSolder: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={ssComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ ssComplexity: v })
                    : onChangeQuote((q) => ({ ...q, waveSs: { ...q.waveSs, ssComplexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'after_wave': {
        const trim = ep?.awTrimTouchUpParts ?? quote.aw.trimTouchUpParts;
        const hand = ep?.awHandSolderParts ?? quote.aw.handSolderParts;
        const install = ep?.awInstallParts ?? quote.aw.installParts;
        const addSec = ep?.awAdditionalSecPerUnit ?? quote.aw.additionalSecPerUnit;
        const awComplexity = ep?.awComplexity ?? quote.aw.complexity;

        return (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="cyient-label">Trim / Touch-Up</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={trim}
                onChange={(e) =>
                  ep
                    ? updateEp({ awTrimTouchUpParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={hand}
                onChange={(e) =>
                  ep
                    ? updateEp({ awHandSolderParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={install}
                onChange={(e) =>
                  ep
                    ? updateEp({ awInstallParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={addSec}
                onChange={(e) =>
                  ep
                    ? updateEp({ awAdditionalSecPerUnit: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        aw: { ...q.aw, additionalSecPerUnit: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Complexity</label>
              <ComplexitySelect
                value={awComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ awComplexity: v })
                    : onChangeQuote((q) => ({ ...q, aw: { ...q.aw, complexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'secondary_ops': {
        const conformalCoating = ep?.conformalCoating ?? quote.finalAssembly.conformalCoating;
        const coatingMaterial = ep?.coatingMaterial ?? quote.finalAssembly.coatingMaterial;
        const coatingSides = ep?.coatingSides ?? quote.finalAssembly.coatingSides;
        const maskedAreas = ep?.maskedAreas ?? quote.finalAssembly.maskedAreas;

        return (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={conformalCoating}
                onChange={(e) =>
                  ep
                    ? updateEp({ conformalCoating: e.target.checked })
                    : onChangeQuote((q) => ({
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
                  value={coatingMaterial}
                  onChange={(e) => {
                    const v = e.target.value as CoatingMaterial;
                    if (ep) updateEp({ coatingMaterial: v });
                    else
                      onChangeQuote((q) => ({
                        ...q,
                        finalAssembly: { ...q.finalAssembly, coatingMaterial: v },
                      }));
                  }}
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
                  value={coatingSides}
                  onChange={(e) => {
                    const v = Number(e.target.value) as 1 | 2;
                    if (ep) updateEp({ coatingSides: v });
                    else
                      onChangeQuote((q) => ({
                        ...q,
                        finalAssembly: { ...q.finalAssembly, coatingSides: v },
                      }));
                  }}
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
                  value={maskedAreas}
                  onChange={(e) =>
                    ep
                      ? updateEp({ maskedAreas: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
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
      }

      case 'depanel_router': {
        const tabs = ep?.routeTabs ?? quote.totalRouteTabs;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">
              {ep ? 'Route Tabs (this pass)' : 'Total Route Tabs (from Step 1 Geometry)'}
            </label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={tabs}
              onChange={(e) =>
                ep
                  ? updateEp({ routeTabs: numVal(e.target.value) })
                  : onChangeQuote((q) => ({ ...q, totalRouteTabs: numVal(e.target.value) }))
              }
            />
            <p className="text-[11px] text-[#53565A]">
              Standard: {standards.baseTimes.routeDepanelSec} sec / route tab.
            </p>
          </div>
        );
      }

      case 'depanel_vscore': {
        const rails = ep?.rails ?? quote.totalRails;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">
              {ep ? 'Rails (this pass)' : 'Total Rails (from Step 1 Geometry)'}
            </label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={rails}
              onChange={(e) =>
                ep
                  ? updateEp({ rails: numVal(e.target.value) })
                  : onChangeQuote((q) => ({ ...q, totalRails: numVal(e.target.value) }))
              }
            />
            <p className="text-[11px] text-[#53565A]">
              Standard: {standards.baseTimes.railDepanelSec} sec / rail.
            </p>
          </div>
        );
      }

      case 'wash_machine': {
        const washComplexity = ep?.washComplexity ?? quote.wash.complexity;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">Wash Complexity</label>
              <ComplexitySelect
                value={washComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ washComplexity: v })
                    : onChangeQuote((q) => ({ ...q, wash: { ...q.wash, complexity: v } }))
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
      }

      case 'wash_manual': {
        const addManual = ep?.additionalManualWashSec ?? quote.wash.additionalManualSec;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">Add. Manual Wash (sec / unit)</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={addManual}
                onChange={(e) =>
                  ep
                    ? updateEp({ additionalManualWashSec: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
      }

      case 'labeling': {
        const labels = ep?.labels ?? quote.finalAssembly.labels;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label"># of Labels per Unit</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={labels}
              onChange={(e) =>
                ep
                  ? updateEp({ labels: numVal(e.target.value) })
                  : onChangeQuote((q) => ({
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
      }

      case 'packaging': {
        const addPack = ep?.additionalPackOutSec ?? quote.finalAssembly.additionalPackOutSec;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">Additional Pack-Out (sec / unit)</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={addPack}
              onChange={(e) =>
                ep
                  ? updateEp({ additionalPackOutSec: numVal(e.target.value) })
                  : onChangeQuote((q) => ({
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
      }

      case 'test_ict': {
        const ictTimeMin = ep?.ictTimeMin ?? quote.test.ictTimeMin ?? quote.test.totalTestTimeMin;
        const testComplexity = ep?.testComplexity ?? quote.test.complexity;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">ICT Test Time (min / unit)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono text-xs"
                value={ictTimeMin}
                onChange={(e) =>
                  ep
                    ? updateEp({ ictTimeMin: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        test: { ...q.test, enabled: true, ictTimeMin: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Test Complexity</label>
              <ComplexitySelect
                value={testComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ testComplexity: v })
                    : onChangeQuote((q) => ({ ...q, test: { ...q.test, complexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'test_fct': {
        const fctTimeMin = ep?.fctTimeMin ?? quote.test.fctTimeMin ?? quote.test.totalTestTimeMin;
        const testComplexity = ep?.testComplexity ?? quote.test.complexity;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">FCT Test Time (min / unit)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono text-xs"
                value={fctTimeMin}
                onChange={(e) =>
                  ep
                    ? updateEp({ fctTimeMin: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        test: { ...q.test, enabled: true, fctTimeMin: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Test Complexity</label>
              <ComplexitySelect
                value={testComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ testComplexity: v })
                    : onChangeQuote((q) => ({ ...q, test: { ...q.test, complexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'test_fpt': {
        const fpNets = ep?.fpNets ?? quote.test.fpNets;
        const fpAdd = ep?.fpTestTimeAddSec ?? quote.test.fpTestTimeAddSec;
        const fpComplexity = ep?.fpComplexity ?? quote.test.fpComplexity;
        return (
          <div className="grid grid-cols-3 gap-3 max-w-lg">
            <div>
              <label className="cyient-label">Net Count</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={fpNets}
                onChange={(e) =>
                  ep
                    ? updateEp({ fpNets: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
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
                value={fpAdd}
                onChange={(e) =>
                  ep
                    ? updateEp({ fpTestTimeAddSec: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        test: { ...q.test, fpTestTimeAddSec: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">FP Complexity</label>
              <ComplexitySelect
                value={fpComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ fpComplexity: v })
                    : onChangeQuote((q) => ({ ...q, test: { ...q.test, fpComplexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'test_programming': {
        const progMin = ep?.programTimeMin ?? quote.test.programTimeMin;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">Programming Time (min / unit)</label>
            <input
              type="number"
              min={0}
              step={0.1}
              className="cyient-input font-mono text-xs"
              value={progMin}
              onChange={(e) =>
                ep
                  ? updateEp({ programTimeMin: numVal(e.target.value) })
                  : onChangeQuote((q) => ({
                      ...q,
                      test: { ...q.test, programming: true, programTimeMin: numVal(e.target.value) },
                    }))
              }
            />
          </div>
        );
      }

      case 'mech_assembly': {
        const selectedLevelId = ep?.mechLevelId ?? 'ALL';
        const matchedLevel =
          selectedLevelId !== 'ALL'
            ? flowCalc.mechanicalLevels.find((l) => l.levelId === selectedLevelId)
            : null;
        const runMin = matchedLevel
          ? matchedLevel.runMinPerTopUnit
          : flowCalc.mechanicalTotalRunMinPerTopUnit;
        const setupMin = matchedLevel
          ? matchedLevel.setupMinPerTopLot
          : flowCalc.mechanicalTotalSetupMinPerTopLot;

        return (
          <div className="rounded-lg bg-[#E6F5F6] border border-[#99E0E5] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#007377]">
                  <Wrench className="w-4 h-4" />
                  Multi-Level Mechanical / Box Build (Auto-Linked)
                </div>
                <div className="text-xs text-[#373A3D]">
                  Run: <strong className="font-mono">{fmtNumber(runMin, 2)} min/top unit</strong>{' '}
                  • Lot Setup: <strong className="font-mono">{fmtNumber(setupMin, 1)} min/kit</strong>{' '}
                  •{' '}
                  {matchedLevel
                    ? `Scoped to "${matchedLevel.name}"`
                    : `${quote.mechanical.levels.reduce((s, l) => s + l.items.length, 0)} operations across ${quote.mechanical.levels.length} levels.`}
                </div>
              </div>
              <button onClick={onJumpToMechanical} className="cyient-btn-primary text-xs">
                Open Mechanical Builder <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {quote.mechanical.levels.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#99E0E5]/70 text-xs">
                <label className="font-semibold text-[#007377]">Level Scope for OP-{step.opNumber}:</label>
                <select
                  className="cyient-input text-xs py-1 w-64"
                  value={selectedLevelId}
                  onChange={(e) => updateEp({ mechLevelId: e.target.value })}
                >
                  <option value="ALL">All Mechanical Levels (Combined)</option>
                  {quote.mechanical.levels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.name} ({lvl.items.length} ops)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        );
      }

      case 'inventory': {
        const useOverride = step.codeCountOverride !== null;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div>
              <label className="cyient-label">
                {useOverride ? 'Code Count Override (This Pass)' : 'Total Unique Codes (Stockroom Engine)'}
              </label>
              <input
                type="number"
                min={0}
                className={`cyient-input font-mono text-xs ${useOverride ? 'override-ring' : ''}`}
                value={useOverride ? step.codeCountOverride ?? 0 : quote.totalCodes}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (useOverride) {
                    onUpdateStep({ codeCountOverride: raw === '' ? null : numVal(raw) });
                  } else {
                    onChangeQuote((q) => ({ ...q, totalCodes: numVal(raw) }));
                  }
                }}
              />
            </div>
            <div className="flex flex-col justify-end gap-1 pb-0.5 text-[11px] text-[#53565A]">
              <span>
                Stockroom standard: {standards.baseTimes.stkKitPerCodeSec} sec/code ÷ kit qty.
              </span>
              {useOverride ? (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: null })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Reset to Quote Total ({quote.totalCodes})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: quote.totalCodes })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Override for this pass only
                </button>
              )}
            </div>
          </div>
        );
      }

      case 'smt_kit': {
        const useOverride = step.codeCountOverride !== null;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div>
              <label className="cyient-label">
                {useOverride ? 'SMT Code Count Override (This Pass)' : 'SMT Unique Codes (SMT Kit Engine)'}
              </label>
              <input
                type="number"
                min={0}
                className={`cyient-input font-mono text-xs ${useOverride ? 'override-ring' : ''}`}
                value={useOverride ? step.codeCountOverride ?? 0 : quote.smt.codes}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (useOverride) {
                    onUpdateStep({ codeCountOverride: raw === '' ? null : numVal(raw) });
                  } else {
                    onChangeQuote((q) => ({
                      ...q,
                      smt: { ...q.smt, codes: numVal(raw) },
                    }));
                  }
                }}
              />
            </div>
            <div className="flex flex-col justify-end gap-1 pb-0.5 text-[11px] text-[#53565A]">
              <span>
                SMT Kit standard: {standards.baseTimes.smtKitPerCodeSec} sec/code ÷ kit qty.
              </span>
              {useOverride ? (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: null })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Reset to Quote SMT Codes ({quote.smt.codes})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: quote.smt.codes })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Override for this pass only
                </button>
              )}
            </div>
          </div>
        );
      }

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
  };

  return (
    <div>
      {renderBanner()}
      {renderFields()}
    </div>
  );
}

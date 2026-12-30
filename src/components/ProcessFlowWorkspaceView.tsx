import { useMemo, useState, type DragEvent } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitCompareArrows,
  GripVertical,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Table2,
  Trash2,
  Workflow,
} from 'lucide-react';
import {
  duplicateProcessStep,
  getStageDef,
  insertNewProcessStepAt,
  PROCESS_STEP_CATALOG,
  renumberProcessFlow,
  reorderProcessSteps,
  syncQuoteFlagsFromProcessFlow,
} from '../data/processCatalog';
import type {
  ProcessFlowCalculationResult,
  ProcessStandards,
  ProcessStepInstance,
  ProcessStepTypeId,
  QuoteRecord,
} from '../types/quote';
import { fmtCurrency, fmtNumber } from '../utils/format';
import { buildProcessWhatIfScenario } from '../utils/processFlowEngine';
import {
  NODE_HEIGHT,
  pruneAndBridgeEdgesOnDelete,
  snapToGrid,
} from '../utils/processFlowGraph';
import type { WhatIfScenarioSpec } from '../utils/quoteEngine';
import {
  ProcessSpreadsheetTable,
  type DropTarget,
  type SheetFilter,
} from './processFlow/ProcessSpreadsheetTable';
import { StepInspectorPanel } from './processFlow/StepInspectorPanel';
import { WhatIfComparePanel } from './processFlow/WhatIfComparePanel';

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
    const source = flow.find((s) => s.id === stepId);
    const positionedFlow = source?.position
      ? res.nextFlow.map((s) =>
          s.id === res.duplicatedStep.id
            ? {
                ...s,
                position: {
                  x: snapToGrid(source.position!.x + 40),
                  y: snapToGrid(source.position!.y + NODE_HEIGHT + 34),
                },
              }
            : s
        )
      : res.nextFlow;
    onChange((q) => syncQuoteFlagsFromProcessFlow(q, positionedFlow));
    setSelectedStepId(res.duplicatedStep.id);
    onNotify(
      `Duplicated as "${res.duplicatedStep.label}" (OP-${res.duplicatedStep.opNumber}) with independent parameters.`
    );
  };

  const removeStep = (stepId: string) => {
    const next = renumberProcessFlow(flow.filter((s) => s.id !== stepId));
    onChange((q) => ({
      ...q,
      processFlow: next,
      ...(Array.isArray(q.processEdges)
        ? { processEdges: pruneAndBridgeEdgesOnDelete(q.processEdges, stepId) }
        : {}),
    }));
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
        <ProcessSpreadsheetTable
          quote={quote}
          flow={flow}
          filteredSheetSteps={filteredSheetSteps}
          flowCalc={flowCalc}
          standards={standards}
          displayTier={displayTier}
          allTiers={allTiers}
          selectedStep={selectedStep}
          selectedStepResult={selectedStepResult}
          sheetFilter={sheetFilter}
          setSheetFilter={setSheetFilter}
          dragStepIndex={dragStepIndex}
          dropTarget={dropTarget}
          onSelectStep={setSelectedStepId}
          onUpdateStep={updateStep}
          onMoveStep={moveStep}
          onDuplicateStep={duplicateStep}
          onRemoveStep={removeStep}
          onStepDragStart={handleStepDragStart}
          onRowDragOver={handleRowDragOver}
          onRowDrop={handleRowDrop}
          onDragEnd={clearDrag}
          onChangeQuote={onChange}
          onJumpToMechanical={onJumpToMechanical}
          numVal={numVal}
        />
      )}

      {/* ==================== WHAT-IF COMPARE VIEW ==================== */}
      {mode === 'whatif' && (
        <WhatIfComparePanel
          quote={quote}
          flowCalc={flowCalc}
          standards={standards}
          scenarioA={scenarioA}
          setScenarioA={setScenarioA}
          scenarioB={scenarioB}
          setScenarioB={setScenarioB}
          scenarioACalc={scenarioACalc}
          scenarioBCalc={scenarioBCalc}
        />
      )}
    </div>
  );
}

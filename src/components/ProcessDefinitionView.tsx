import { useState, type DragEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  GripVertical,
  Plus,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import {
  buildFlowFromTypeIds,
  createProcessStepInstance,
  duplicateProcessStep,
  getStageDef,
  insertNewProcessStepAt,
  PROCESS_FLOW_TEMPLATES,
  PROCESS_STAGES,
  PROCESS_STEP_CATALOG,
  renumberProcessFlow,
  reorderProcessSteps,
  syncQuoteFlagsFromProcessFlow,
} from '../data/processCatalog';
import type {
  ProcessStepInstance,
  ProcessStepTypeId,
  QuoteRecord,
} from '../types/quote';

type DragPayload =
  | { kind: 'step'; index: number }
  | { kind: 'catalog'; typeId: ProcessStepTypeId }
  | null;

type DropTarget =
  | { index: number; position: 'before' | 'after' }
  | { end: true }
  | null;

interface ProcessDefinitionViewProps {
  quote: QuoteRecord;
  onChange: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onBackToSetup: () => void;
  onContinueToBom: () => void;
  onContinueToFlow: () => void;
  onNotify: (msg: string, tone?: 'success' | 'warn' | 'error') => void;
}

export function ProcessDefinitionView({
  quote,
  onChange,
  onBackToSetup,
  onContinueToBom,
  onContinueToFlow,
  onNotify,
}: ProcessDefinitionViewProps) {
  const [customLabel, setCustomLabel] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [dragPayload, setDragPayload] = useState<DragPayload>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);

  const flow = quote.processFlow ?? [];
  const typeCounts = new Map<ProcessStepTypeId, number>();
  for (const s of flow) {
    typeCounts.set(s.typeId, (typeCounts.get(s.typeId) ?? 0) + 1);
  }
  const activeTypeIds = new Set(typeCounts.keys());

  const clearDrag = () => {
    setDragPayload(null);
    setDropTarget(null);
  };

  const applyFlowUpdate = (nextSteps: ProcessStepInstance[]) => {
    const renumbered = renumberProcessFlow(nextSteps);
    onChange((q) => syncQuoteFlagsFromProcessFlow(q, renumbered));
  };

  const toggleCatalogStep = (typeId: ProcessStepTypeId) => {
    const count = typeCounts.get(typeId) ?? 0;
    if (count === 1) {
      applyFlowUpdate(flow.filter((s) => s.typeId !== typeId));
      return;
    }
    if (count > 1) {
      // Remove only the last occurrence so multi-pass sequences aren't wiped at once
      let lastIdx = -1;
      for (let i = flow.length - 1; i >= 0; i--) {
        if (flow[i].typeId === typeId) {
          lastIdx = i;
          break;
        }
      }
      if (lastIdx >= 0) {
        const removed = flow[lastIdx];
        applyFlowUpdate([...flow.slice(0, lastIdx), ...flow.slice(lastIdx + 1)]);
        onNotify(`Removed "${removed.label}".`);
      }
      return;
    }

    const catalogOrder = PROCESS_STEP_CATALOG.findIndex((c) => c.typeId === typeId);
    const newStep = createProcessStepInstance(typeId, 0);

    // Insert in logical manufacturing order relative to existing catalog steps
    let insertIdx = flow.length;
    for (let i = 0; i < flow.length; i++) {
      const existingOrder = PROCESS_STEP_CATALOG.findIndex((c) => c.typeId === flow[i].typeId);
      if (existingOrder !== -1 && existingOrder > catalogOrder) {
        insertIdx = i;
        break;
      }
    }
    const next = [...flow.slice(0, insertIdx), newStep, ...flow.slice(insertIdx)];
    applyFlowUpdate(next);
  };

  const addPassForType = (typeId: ProcessStepTypeId) => {
    let lastIdx = -1;
    for (let i = flow.length - 1; i >= 0; i--) {
      if (flow[i].typeId === typeId) {
        lastIdx = i;
        break;
      }
    }
    const insertIdx = lastIdx >= 0 ? lastIdx + 1 : flow.length;
    const { nextFlow, insertedStep } = insertNewProcessStepAt(flow, typeId, insertIdx, quote);
    applyFlowUpdate(nextFlow);
    onNotify(`Added pass "${insertedStep.label}" at OP-${insertedStep.opNumber}.`);
  };

  const duplicateStep = (stepId: string) => {
    const res = duplicateProcessStep(flow, stepId, quote);
    if (!res) return;
    applyFlowUpdate(res.nextFlow);
    onNotify(`Duplicated as "${res.duplicatedStep.label}" (OP-${res.duplicatedStep.opNumber}).`);
  };

  const applyTemplate = (templateId: string) => {
    const tpl = PROCESS_FLOW_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    if (
      flow.length > 0 &&
      !window.confirm(`Replace the current ${flow.length}-step flow with "${tpl.name}"?`)
    ) {
      return;
    }
    const next = buildFlowFromTypeIds(tpl.stepTypes);
    applyFlowUpdate(next);
    onNotify(`Applied template: ${tpl.name} (${next.length} steps).`);
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= flow.length) return;
    const next = [...flow];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    applyFlowUpdate(next);
  };

  const removeStep = (stepId: string) => {
    applyFlowUpdate(flow.filter((s) => s.id !== stepId));
  };

  const addCustomStep = () => {
    const name = customLabel.trim();
    if (!name) return;
    const { nextFlow, insertedStep } = insertNewProcessStepAt(
      flow,
      'custom',
      flow.length,
      quote,
      name
    );
    applyFlowUpdate(nextFlow);
    setCustomLabel('');
    setShowCustomInput(false);
    onNotify(`Added custom step "${insertedStep.label}".`);
  };

  const handleStepDragStart = (e: DragEvent<HTMLElement>, index: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `step:${index}`);
    setDragPayload({ kind: 'step', index });
  };

  const handleCatalogDragStart = (e: DragEvent<HTMLElement>, typeId: ProcessStepTypeId) => {
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', `catalog:${typeId}`);
    setDragPayload({ kind: 'catalog', typeId });
  };

  const parseFallbackPayload = (e: DragEvent<HTMLElement>): DragPayload => {
    if (dragPayload) return dragPayload;
    const raw = e.dataTransfer.getData('text/plain');
    if (raw.startsWith('step:')) {
      const idx = parseInt(raw.slice(5), 10);
      if (Number.isFinite(idx)) return { kind: 'step', index: idx };
    } else if (raw.startsWith('catalog:')) {
      return { kind: 'catalog', typeId: raw.slice(8) as ProcessStepTypeId };
    }
    return null;
  };

  const handleChipDragOver = (e: DragEvent<HTMLElement>, index: number) => {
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

  const handleChipDrop = (e: DragEvent<HTMLElement>, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    const payload = parseFallbackPayload(e);
    if (!payload) {
      clearDrag();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';

    if (payload.kind === 'step') {
      const reordered = reorderProcessSteps(flow, payload.index, targetIndex, position);
      if (reordered !== flow) {
        applyFlowUpdate(reordered);
      }
    } else {
      const insertIdx = position === 'before' ? targetIndex : targetIndex + 1;
      const { nextFlow, insertedStep } = insertNewProcessStepAt(
        flow,
        payload.typeId,
        insertIdx,
        quote
      );
      applyFlowUpdate(nextFlow);
      onNotify(`Inserted "${insertedStep.label}" at OP-${insertedStep.opNumber}.`);
    }
    clearDrag();
  };

  const handleContainerDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dropTarget || !('end' in dropTarget)) {
      setDropTarget({ end: true });
    }
  };

  const handleContainerDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const payload = parseFallbackPayload(e);
    if (!payload) {
      clearDrag();
      return;
    }
    if (payload.kind === 'step') {
      if (flow.length > 0 && payload.index !== flow.length - 1) {
        const reordered = reorderProcessSteps(flow, payload.index, flow.length - 1, 'after');
        if (reordered !== flow) applyFlowUpdate(reordered);
      }
    } else {
      const { nextFlow, insertedStep } = insertNewProcessStepAt(
        flow,
        payload.typeId,
        flow.length,
        quote
      );
      applyFlowUpdate(nextFlow);
      onNotify(`Added "${insertedStep.label}" at OP-${insertedStep.opNumber}.`);
    }
    clearDrag();
  };

  const vaCount = flow.filter((s) => s.valueClass === 'VA').length;
  const nvaCount = flow.filter((s) => s.valueClass === 'NVA').length;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="cyient-card p-5 border-l-4 border-l-[#009CA6] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#007377]">
            Step 2 of 5 · High-Level Process Definition
          </div>
          <h2 className="text-lg font-bold text-[#373A3D] mt-0.5">
            Define the Assembly&apos;s Process Routing
          </h2>
          <p className="text-xs text-[#53565A] mt-0.5">
            Select every operation this assembly passes through. This establishes both the visual flowchart and the labor/VA-vs-NVA sheet in Step 4.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={onContinueToBom} className="cyient-btn-secondary text-xs">
            <ClipboardList className="w-4 h-4" /> Continue to BOM Upload
          </button>
          <button onClick={onContinueToFlow} className="cyient-btn-primary text-xs">
            Go to Flow &amp; Labor <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick-Start Templates */}
      <div className="cyient-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#53565A]">
            Quick-Start Process Templates
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCustomInput((v) => !v)}
              className="cyient-btn-secondary text-[11px] py-1 px-2.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#009CA6]" /> Add Custom Step
            </button>
            <button
              disabled={flow.length === 0}
              onClick={() => {
                if (window.confirm('Clear all steps from this process flow?')) {
                  applyFlowUpdate([]);
                }
              }}
              className="cyient-btn-secondary text-[11px] py-1 px-2.5 text-rose-600 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear All
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {PROCESS_FLOW_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => applyTemplate(tpl.id)}
              title={tpl.description}
              className="px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#E6F5F6] hover:border-[#009CA6] text-xs font-semibold text-[#373A3D] cursor-pointer transition flex items-center gap-1.5"
            >
              <Workflow className="w-3.5 h-3.5 text-[#009CA6]" />
              {tpl.name}
              <span className="text-[10px] font-mono text-[#53565A]">({tpl.stepTypes.length})</span>
            </button>
          ))}
        </div>

        {showCustomInput && (
          <div className="pt-2 border-t border-[#ECEEEF] flex flex-wrap items-center gap-2">
            <input
              className="cyient-input text-xs w-72"
              placeholder="Custom operation name (e.g., Burn-In, Potting Cure)..."
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addCustomStep();
              }}
            />
            <button onClick={addCustomStep} className="cyient-btn-primary text-xs py-1.5">
              Add Step
            </button>
            <button
              onClick={() => {
                setShowCustomInput(false);
                setCustomLabel('');
              }}
              className="cyient-btn-secondary text-xs py-1.5"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Live Mini Flowchart Preview */}
      <div className="cyient-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm text-[#373A3D]">
              Selected Process Flow ({flow.length} steps)
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              VA: {vaCount}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              NVA: {nvaCount}
            </span>
          </div>
          <span className="text-[11px] text-[#53565A]">
            <strong>Drag &amp; drop</strong> chips to reorder, drag catalog cards into any slot, or click <strong>Duplicate / + Pass</strong> for multi-pass operations.
          </span>
        </div>

        <div
          onDragOver={handleContainerDragOver}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDropTarget(null);
            }
          }}
          onDrop={handleContainerDrop}
          className={`rounded-lg p-2 transition ${
            dragPayload && dropTarget && 'end' in dropTarget
              ? 'border-2 border-dashed border-[#009CA6] bg-[#E6F5F6]/50'
              : 'border border-transparent'
          }`}
        >
          {flow.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#D1D5DB] py-6 text-center text-xs text-[#53565A]">
              No steps selected yet. Choose a template above, click operations, or <strong>drag catalog cards here</strong> to build your flowchart.
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {flow.map((step, idx) => {
                const stage = getStageDef(step.stage);
                const isDraggingThis =
                  dragPayload?.kind === 'step' && dragPayload.index === idx;
                const dropBefore =
                  dropTarget && 'index' in dropTarget && dropTarget.index === idx && dropTarget.position === 'before';
                const dropAfter =
                  dropTarget && 'index' in dropTarget && dropTarget.index === idx && dropTarget.position === 'after';
                return (
                  <div key={step.id} className="flex items-center gap-1.5 relative">
                    {dropBefore && (
                      <div
                        className="absolute -left-1 top-0 bottom-0 w-1 rounded-full bg-[#009CA6] z-10 pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                    <div
                      draggable
                      onDragStart={(e) => handleStepDragStart(e, idx)}
                      onDragOver={(e) => handleChipDragOver(e, idx)}
                      onDrop={(e) => handleChipDrop(e, idx)}
                      onDragEnd={clearDrag}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] border-t-2 ${stage.borderTop} bg-white shadow-2xs text-xs cursor-grab active:cursor-grabbing transition ${
                        isDraggingThis ? 'opacity-40 scale-95 border-[#009CA6]' : 'hover:border-[#009CA6]'
                      }`}
                    >
                      <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono text-[10px] font-bold text-[#53565A]">
                        {step.opNumber}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          step.valueClass === 'VA' ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                        title={step.valueClass === 'VA' ? 'Value-Added' : 'Non-Value-Added'}
                      />
                      <span className="font-semibold text-[#373A3D] whitespace-nowrap">
                        {step.label}
                      </span>
                      <div
                        className="flex items-center ml-1 border-l border-[#ECEEEF] pl-1"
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
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    {dropAfter && (
                      <div
                        className="absolute right-3.5 top-0 bottom-0 w-1 rounded-full bg-[#009CA6] z-10 pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                    {idx < flow.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 8-Stage Process Selection Grid (all 31 steps) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {PROCESS_STAGES.map((stage) => {
          const items = PROCESS_STEP_CATALOG.filter((c) => c.stage === stage.id);
          return (
            <div key={stage.id} className={`cyient-card p-4 border-t-4 ${stage.borderTop} space-y-2.5`}>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-xs uppercase tracking-wider text-[#373A3D]">
                  {stage.label}
                </h3>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${stage.badgeBg} ${stage.badgeText}`}>
                  {items.filter((i) => activeTypeIds.has(i.typeId)).length}/{items.length}
                </span>
              </div>

              <div className="space-y-2">
                {items.map((item) => {
                  const count = typeCounts.get(item.typeId) ?? 0;
                  const selected = count > 0;
                  return (
                    <div
                      key={item.typeId}
                      role="button"
                      tabIndex={0}
                      draggable
                      onDragStart={(e) => handleCatalogDragStart(e, item.typeId)}
                      onDragEnd={clearDrag}
                      onClick={() => toggleCatalogStep(item.typeId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleCatalogStep(item.typeId);
                        }
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border transition cursor-pointer ${
                        selected
                          ? 'bg-[#E6F5F6] border-[#009CA6] ring-1 ring-[#009CA6]/30'
                          : 'bg-white border-[#E2E5E9] hover:border-[#9CA3AF] hover:bg-[#F8FAFB]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GripVertical
                            className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab active:cursor-grabbing"
                            aria-hidden="true"
                          />
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              selected ? 'text-[#007377]' : 'text-slate-300'
                            }`}
                          />
                          <span className="text-xs font-bold text-[#373A3D] leading-tight">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {count > 0 && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[#007377] text-white">
                              ×{count}
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                              item.defaultValueClass === 'VA'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {item.defaultValueClass}
                          </span>
                        </div>
                      </div>
                      <p className="text-[10px] text-[#53565A] mt-1 leading-snug pl-9">
                        {item.description}
                      </p>
                      <div className="mt-1.5 pl-9 flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-mono font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                            {item.supportsEngine ? 'Engine Calc' : 'Manual Entry'}
                          </span>
                          {item.category === 'test' && (
                            <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700">
                              Test Rate
                            </span>
                          )}
                        </div>
                        {selected && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addPassForType(item.typeId);
                            }}
                            title={`Add another ${item.label} pass`}
                            className="px-1.5 py-0.5 rounded bg-white hover:bg-[#009CA6] hover:text-white border border-[#009CA6] text-[#007377] text-[9px] font-bold cursor-pointer transition inline-flex items-center gap-0.5"
                          >
                            <Plus className="w-2.5 h-2.5" /> Pass
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Workflow Navigation */}
      <div className="cyient-card p-4 flex flex-wrap items-center justify-between gap-3">
        <button onClick={onBackToSetup} className="cyient-btn-secondary text-xs">
          <ArrowLeft className="w-4 h-4" /> Back to Basic Info
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={onContinueToBom} className="cyient-btn-secondary text-xs">
            <ClipboardList className="w-4 h-4" /> Continue to BOM Upload (Optional)
          </button>
          <button onClick={onContinueToFlow} className="cyient-btn-primary text-xs">
            Go Straight to Flow &amp; Labor <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

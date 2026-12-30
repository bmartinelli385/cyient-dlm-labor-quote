import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  Workflow,
} from 'lucide-react';
import { makeId } from '../data/defaultStandards';
import {
  buildFlowFromTypeIds,
  duplicateProcessStep,
  insertNewProcessStepAt,
  PROCESS_FLOW_TEMPLATES,
  syncQuoteFlagsFromProcessFlow,
} from '../data/processCatalog';
import type {
  ProcessFlowEdge,
  ProcessPortSide,
  ProcessStepInstance,
  ProcessStepTypeId,
  QuoteRecord,
} from '../types/quote';
import {
  computeAutoLayout,
  createSequentialEdges,
  ensureFlowGraphInitialized,
  NODE_HEIGHT,
  NODE_WIDTH,
  pruneAndBridgeEdgesOnDelete,
  snapToGrid,
  topologicalSortSteps,
  type Point2D,
} from '../utils/processFlowGraph';
import { FlowCanvasInspector } from './processMap/FlowCanvasInspector';
import { FlowCanvasToolbar, type CanvasMode } from './processMap/FlowCanvasToolbar';
import {
  ProcessFlowCanvas,
  type ProcessFlowCanvasHandle,
} from './processMap/ProcessFlowCanvas';
import { ProcessKeyPalette } from './processMap/ProcessKeyPalette';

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
  const canvasRef = useRef<ProcessFlowCanvasHandle | null>(null);
  const [mode, setMode] = useState<CanvasMode>('select');
  const [snapGrid, setSnapGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);

  // Initialize positions/edges safely for legacy or partially migrated quotes
  const graph = useMemo(
    () => ensureFlowGraphInitialized(quote.processFlow ?? [], quote.processEdges),
    [quote.processFlow, quote.processEdges]
  );

  const steps = graph.steps;
  const edges = graph.edges;

  const vaCount = useMemo(
    () => steps.filter((s) => s.valueClass === 'VA').length,
    [steps]
  );
  const nvaCount = steps.length - vaCount;

  const selectedNode = useMemo(
    () => (selectedNodeId ? steps.find((s) => s.id === selectedNodeId) ?? null : null),
    [steps, selectedNodeId]
  );
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? edges.find((e) => e.id === selectedEdgeId) ?? null : null),
    [edges, selectedEdgeId]
  );
  const edgeSourceStep = useMemo(
    () =>
      selectedEdge ? steps.find((s) => s.id === selectedEdge.sourceStepId) ?? null : null,
    [steps, selectedEdge]
  );
  const edgeTargetStep = useMemo(
    () =>
      selectedEdge ? steps.find((s) => s.id === selectedEdge.targetStepId) ?? null : null,
    [steps, selectedEdge]
  );

  const scheduleFitView = useCallback(() => {
    requestAnimationFrame(() => {
      canvasRef.current?.fitView();
    });
  }, []);

  // Auto-fit when opening the tab or switching quotes
  useEffect(() => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectFromId(null);
    setMode('select');
    scheduleFitView();
  }, [quote.id, scheduleFitView]);

  // Persist initial graph coordinates/edges once if missing on a legacy quote
  useEffect(() => {
    const rawSteps = quote.processFlow ?? [];
    const needsPos = rawSteps.some((s) => !s.position);
    const needsEdges = quote.processEdges === undefined && rawSteps.length > 0;
    if (needsPos || needsEdges) {
      const initialized = ensureFlowGraphInitialized(rawSteps, quote.processEdges);
      onChange((q) => ({
        ...q,
        processFlow: initialized.steps,
        processEdges: initialized.edges,
      }));
    }
  }, [quote.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const commitGraph = useCallback(
    (nextSteps: ProcessStepInstance[], nextEdges: ProcessFlowEdge[], skipSort = false) => {
      const ordered = skipSort ? nextSteps : topologicalSortSteps(nextSteps, nextEdges);
      onChange((q) => ({
        ...syncQuoteFlagsFromProcessFlow(q, ordered),
        processEdges: nextEdges,
      }));
    },
    [onChange]
  );

  const getQuickAddPosition = useCallback((): Point2D => {
    if (steps.length === 0) return { x: 48, y: 48 };
    let rightmost = steps[0].position ?? { x: 48, y: 48 };
    for (const s of steps) {
      const pos = s.position ?? { x: 48, y: 48 };
      if (pos.x > rightmost.x || (pos.x === rightmost.x && pos.y > rightmost.y)) {
        rightmost = pos;
      }
    }
    const rawX = rightmost.x + NODE_WIDTH + 52;
    const rawY = rightmost.y;
    const x = snapGrid ? snapToGrid(rawX) : rawX;
    const y = snapGrid ? snapToGrid(rawY) : rawY;
    return { x, y };
  }, [steps, snapGrid]);

  const addCatalogStepAt = useCallback(
    (typeId: ProcessStepTypeId, pos: Point2D, customLabel?: string) => {
      const { nextFlow, insertedStep } = insertNewProcessStepAt(
        steps,
        typeId,
        steps.length,
        quote,
        customLabel
      );
      const positioned = nextFlow.map((s) =>
        s.id === insertedStep.id ? { ...s, position: pos } : s
      );
      commitGraph(positioned, edges);
      setSelectedNodeId(insertedStep.id);
      setSelectedEdgeId(null);
      onNotify(`Added "${insertedStep.label}" (OP-${insertedStep.opNumber}) to map.`);
    },
    [steps, edges, quote, commitGraph, onNotify]
  );

  const handleQuickAdd = useCallback(
    (typeId: ProcessStepTypeId) => {
      const pos = getQuickAddPosition();
      addCatalogStepAt(typeId, pos);
    },
    [getQuickAddPosition, addCatalogStepAt]
  );

  const handleAddCustom = useCallback(
    (label: string) => {
      const pos = getQuickAddPosition();
      addCatalogStepAt('custom', pos, label);
    },
    [getQuickAddPosition, addCatalogStepAt]
  );

  const handleMoveNode = useCallback(
    (stepId: string, pos: Point2D) => {
      const nextSteps = steps.map((s) => (s.id === stepId ? { ...s, position: pos } : s));
      // Re-sort so tie-breaks follow canvas placement if branches share order
      commitGraph(nextSteps, edges);
    },
    [steps, edges, commitGraph]
  );

  const handleCreateEdge = useCallback(
    (
      sourceStepId: string,
      targetStepId: string,
      sourcePort?: ProcessPortSide,
      targetPort?: ProcessPortSide
    ) => {
      if (sourceStepId === targetStepId) return;
      const existing = edges.find(
        (e) => e.sourceStepId === sourceStepId && e.targetStepId === targetStepId
      );
      if (existing) {
        setSelectedEdgeId(existing.id);
        setSelectedNodeId(null);
        onNotify('Those two operations are already connected.', 'warn');
        return;
      }

      const newEdge: ProcessFlowEdge = {
        id: makeId('edge'),
        sourceStepId,
        targetStepId,
        ...(sourcePort ? { sourcePort } : {}),
        ...(targetPort ? { targetPort } : {}),
        style: 'solid',
      };
      const nextEdges = [...edges, newEdge];
      commitGraph(steps, nextEdges);
      setSelectedEdgeId(newEdge.id);
      setSelectedNodeId(null);

      const src = steps.find((s) => s.id === sourceStepId);
      const tgt = steps.find((s) => s.id === targetStepId);
      if (src && tgt) {
        onNotify(`Connected "${src.label}" → "${tgt.label}".`);
      }
    },
    [steps, edges, commitGraph, onNotify]
  );

  const handleUpdateNode = useCallback(
    (stepId: string, patch: Partial<ProcessStepInstance>) => {
      const nextSteps = steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s));
      commitGraph(nextSteps, edges, true);
    },
    [steps, edges, commitGraph]
  );

  const handleDuplicateNode = useCallback(
    (stepId: string) => {
      const res = duplicateProcessStep(steps, stepId, quote);
      if (!res) return;
      const source = steps.find((s) => s.id === stepId);
      const basePos = source?.position ?? { x: 48, y: 48 };
      const dupPos = {
        x: snapGrid ? snapToGrid(basePos.x + 40) : basePos.x + 40,
        y: snapGrid ? snapToGrid(basePos.y + NODE_HEIGHT + 34) : basePos.y + 120,
      };
      const positioned = res.nextFlow.map((s) =>
        s.id === res.duplicatedStep.id ? { ...s, position: dupPos } : s
      );
      commitGraph(positioned, edges);
      setSelectedNodeId(res.duplicatedStep.id);
      setSelectedEdgeId(null);
      onNotify(
        `Duplicated as "${res.duplicatedStep.label}" (OP-${res.duplicatedStep.opNumber}).`
      );
    },
    [steps, edges, quote, snapGrid, commitGraph, onNotify]
  );

  const handleDeleteNode = useCallback(
    (stepId: string) => {
      const removed = steps.find((s) => s.id === stepId);
      const nextSteps = steps.filter((s) => s.id !== stepId);
      const nextEdges = pruneAndBridgeEdgesOnDelete(edges, stepId);
      commitGraph(nextSteps, nextEdges);
      if (selectedNodeId === stepId) setSelectedNodeId(null);
      if (connectFromId === stepId) setConnectFromId(null);
      if (selectedEdgeId && !nextEdges.some((e) => e.id === selectedEdgeId)) {
        setSelectedEdgeId(null);
      }
      if (removed) {
        onNotify(`Removed "${removed.label}" from process map.`);
      }
    },
    [steps, edges, selectedNodeId, selectedEdgeId, connectFromId, commitGraph, onNotify]
  );

  const handleConnectFromNode = useCallback((stepId: string) => {
    setMode('connect');
    setConnectFromId(stepId);
    setSelectedNodeId(stepId);
    setSelectedEdgeId(null);
  }, []);

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: Partial<ProcessFlowEdge>) => {
      const nextEdges = edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e));
      // Changing style (solid <-> dashed) affects topological sorting
      commitGraph(steps, nextEdges, patch.style === undefined);
    },
    [steps, edges, commitGraph]
  );

  const handleFlipEdge = useCallback(
    (edgeId: string) => {
      const nextEdges = edges.map((e) =>
        e.id === edgeId
          ? {
              ...e,
              sourceStepId: e.targetStepId,
              targetStepId: e.sourceStepId,
              sourcePort: e.targetPort,
              targetPort: e.sourcePort,
            }
          : e
      );
      commitGraph(steps, nextEdges);
    },
    [steps, edges, commitGraph]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      const nextEdges = edges.filter((e) => e.id !== edgeId);
      commitGraph(steps, nextEdges);
      if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
      onNotify('Removed connector.');
    },
    [steps, edges, selectedEdgeId, commitGraph, onNotify]
  );

  const handleAutoLayout = useCallback(() => {
    if (steps.length === 0) return;
    const laidOut = computeAutoLayout(steps, edges);
    commitGraph(laidOut.steps, laidOut.edges, true);
    scheduleFitView();
    onNotify('Auto-arranged process map and updated OP numbering.');
  }, [steps, edges, commitGraph, scheduleFitView, onNotify]);

  const handleApplyTemplate = useCallback(
    (templateId: string) => {
      const tpl = PROCESS_FLOW_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      if (
        steps.length > 0 &&
        !window.confirm(`Replace the current ${steps.length}-node map with "${tpl.name}"?`)
      ) {
        return;
      }
      const builtSteps = buildFlowFromTypeIds(tpl.stepTypes);
      const seqEdges = createSequentialEdges(builtSteps);
      const laidOut = computeAutoLayout(builtSteps, seqEdges);
      commitGraph(laidOut.steps, laidOut.edges, true);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
      scheduleFitView();
      onNotify(`Loaded template "${tpl.name}" (${laidOut.steps.length} ops).`);
    },
    [steps.length, commitGraph, scheduleFitView, onNotify]
  );

  const handleClearMap = useCallback(() => {
    if (steps.length === 0 && edges.length === 0) return;
    if (!window.confirm('Clear all operations and connectors from the process map?')) {
      return;
    }
    commitGraph([], [], true);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectFromId(null);
    onNotify('Cleared process map.');
  }, [steps.length, edges.length, commitGraph, onNotify]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="cyient-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#007377]">
            <Workflow className="w-4 h-4" /> Step 2 of 5 · Interactive Process Flow Map
          </div>
          <h2 className="text-xl font-bold text-[#111827] mt-1">
            Process Definition Flowchart
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Drag operations from the Process Key onto the grid and wire them together with
            arrows, parallel branches, duplicate passes, or dashed rework loops. OP numbers sync
            automatically to Step 4.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onContinueToBom}
            className="cyient-btn-secondary text-xs"
          >
            <ClipboardList className="w-4 h-4" /> Upload BOM (Optional)
          </button>
          <button
            type="button"
            onClick={onContinueToFlow}
            className="cyient-btn-primary text-xs"
          >
            Continue to Flow &amp; Labor <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top Process Key Palette */}
      <ProcessKeyPalette
        flow={steps}
        onQuickAdd={handleQuickAdd}
        onAddCustom={handleAddCustom}
      />

      {/* Interactive draw.io-style Canvas Card */}
      <div className="cyient-card overflow-hidden p-0">
        <FlowCanvasToolbar
          mode={mode}
          onModeChange={(nextMode) => {
            setMode(nextMode);
            setConnectFromId(null);
          }}
          snapGrid={snapGrid}
          onToggleSnapGrid={() => setSnapGrid((prev) => !prev)}
          zoom={zoom}
          onZoomIn={() => canvasRef.current?.zoomIn()}
          onZoomOut={() => canvasRef.current?.zoomOut()}
          onFitView={() => canvasRef.current?.fitView()}
          onAutoLayout={handleAutoLayout}
          onApplyTemplate={handleApplyTemplate}
          onClearMap={handleClearMap}
          stepCount={steps.length}
          edgeCount={edges.length}
          vaCount={vaCount}
          nvaCount={nvaCount}
        />

        <ProcessFlowCanvas
          ref={canvasRef}
          steps={steps}
          edges={edges}
          mode={mode}
          snapGrid={snapGrid}
          selectedNodeId={selectedNodeId}
          selectedEdgeId={selectedEdgeId}
          connectFromId={connectFromId}
          onZoomChange={setZoom}
          onSelectNode={setSelectedNodeId}
          onSelectEdge={setSelectedEdgeId}
          onConnectFromChange={setConnectFromId}
          onExitConnectMode={() => setMode('select')}
          onMoveNode={handleMoveNode}
          onDropCatalogStep={(typeId, pos) => addCatalogStepAt(typeId, pos)}
          onCreateEdge={handleCreateEdge}
          onDuplicateNode={handleDuplicateNode}
          onDeleteNode={handleDeleteNode}
          onDeleteEdge={handleDeleteEdge}
        />

        <FlowCanvasInspector
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          sourceStep={edgeSourceStep}
          targetStep={edgeTargetStep}
          onUpdateNode={handleUpdateNode}
          onDuplicateNode={handleDuplicateNode}
          onConnectFromNode={handleConnectFromNode}
          onDeleteNode={handleDeleteNode}
          onUpdateEdge={handleUpdateEdge}
          onFlipEdge={handleFlipEdge}
          onDeleteEdge={handleDeleteEdge}
        />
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

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Copy, X } from 'lucide-react';
import { getStageDef } from '../../data/processCatalog';
import type {
  ProcessFlowEdge,
  ProcessPortSide,
  ProcessStepInstance,
  ProcessStepTypeId,
} from '../../types/quote';
import {
  chooseBestPorts,
  computeEdgeSvgPath,
  getPortPoint,
  GRID_SIZE,
  NODE_HEIGHT,
  NODE_WIDTH,
  snapToGrid,
  type Point2D,
} from '../../utils/processFlowGraph';
import type { CanvasMode } from './FlowCanvasToolbar';

const PORT_SIDES: ProcessPortSide[] = ['top', 'right', 'bottom', 'left'];
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.8;

const PORT_POSITION_CLASS: Record<ProcessPortSide, string> = {
  top: '-top-[6px] left-1/2 -translate-x-1/2',
  right: '-right-[6px] top-1/2 -translate-y-1/2',
  bottom: '-bottom-[6px] left-1/2 -translate-x-1/2',
  left: '-left-[6px] top-1/2 -translate-y-1/2',
};

export interface ProcessFlowCanvasHandle {
  fitView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

interface ProcessFlowCanvasProps {
  steps: ProcessStepInstance[];
  edges: ProcessFlowEdge[];
  mode: CanvasMode;
  snapGrid: boolean;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  connectFromId: string | null;
  onZoomChange: (zoom: number) => void;
  onSelectNode: (stepId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onConnectFromChange: (stepId: string | null) => void;
  onExitConnectMode: () => void;
  onMoveNode: (stepId: string, pos: Point2D) => void;
  onDropCatalogStep: (typeId: ProcessStepTypeId, pos: Point2D) => void;
  onCreateEdge: (
    sourceStepId: string,
    targetStepId: string,
    sourcePort?: ProcessPortSide,
    targetPort?: ProcessPortSide
  ) => void;
  onDuplicateNode: (stepId: string) => void;
  onDeleteNode: (stepId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
}

interface DragNodeState {
  stepId: string;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  currentX: number;
  currentY: number;
  moved: boolean;
}

interface PanState {
  startClientX: number;
  startClientY: number;
  origPanX: number;
  origPanY: number;
}

interface DraftWireState {
  sourceStepId: string;
  sourcePort: ProcessPortSide;
  endWorld: Point2D;
  hoverStepId: string | null;
  hoverPort: ProcessPortSide | null;
}

export const ProcessFlowCanvas = forwardRef<ProcessFlowCanvasHandle, ProcessFlowCanvasProps>(
  function ProcessFlowCanvas(
    {
      steps,
      edges,
      mode,
      snapGrid,
      selectedNodeId,
      selectedEdgeId,
      connectFromId,
      onZoomChange,
      onSelectNode,
      onSelectEdge,
      onConnectFromChange,
      onExitConnectMode,
      onMoveNode,
      onDropCatalogStep,
      onCreateEdge,
      onDuplicateNode,
      onDeleteNode,
      onDeleteEdge,
    },
    ref
  ) {
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const [pan, setPan] = useState<Point2D>({ x: 16, y: 16 });
    const [zoom, setZoom] = useState<number>(1);
    const [draggingNode, setDraggingNode] = useState<DragNodeState | null>(null);
    const [panning, setPanning] = useState<PanState | null>(null);
    const [draftWire, setDraftWire] = useState<DraftWireState | null>(null);
    const [isCatalogOver, setIsCatalogOver] = useState(false);
    const [dropPreviewPos, setDropPreviewPos] = useState<Point2D | null>(null);

    const panRef = useRef(pan);
    const zoomRef = useRef(zoom);
    const snapGridRef = useRef(snapGrid);
    const stepsRef = useRef(steps);

    panRef.current = pan;
    zoomRef.current = zoom;
    snapGridRef.current = snapGrid;
    stepsRef.current = steps;

    const updateZoom = useCallback(
      (nextZoom: number) => {
        const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2))));
        setZoom(clamped);
        onZoomChange(clamped);
        return clamped;
      },
      [onZoomChange]
    );

    const fitView = useCallback(() => {
      const vp = viewportRef.current;
      const currentSteps = stepsRef.current;
      if (!vp || currentSteps.length === 0) {
        setPan({ x: 24, y: 24 });
        updateZoom(1);
        return;
      }

      const rect = vp.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (const s of currentSteps) {
        const px = s.position?.x ?? 48;
        const py = s.position?.y ?? 48;
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px + NODE_WIDTH);
        maxY = Math.max(maxY, py + NODE_HEIGHT);
      }

      const pad = 48;
      const contentW = Math.max(100, maxX - minX);
      const contentH = Math.max(100, maxY - minY);
      const scaleX = (rect.width - pad * 2) / contentW;
      const scaleY = (rect.height - pad * 2) / contentH;
      const targetZoom = Math.max(MIN_ZOOM, Math.min(1.05, Math.min(scaleX, scaleY)));
      const clampedZoom = updateZoom(targetZoom);

      const offsetX = (rect.width - contentW * clampedZoom) / 2 - minX * clampedZoom;
      const offsetY = (rect.height - contentH * clampedZoom) / 2 - minY * clampedZoom;
      setPan({ x: Math.round(offsetX), y: Math.round(offsetY) });
    }, [updateZoom]);

    const zoomAtCenter = useCallback(
      (factor: number) => {
        const vp = viewportRef.current;
        if (!vp) {
          updateZoom(zoomRef.current * factor);
          return;
        }
        const rect = vp.getBoundingClientRect();
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const oldZoom = zoomRef.current;
        const newZoom = updateZoom(oldZoom * factor);
        const worldX = (cx - panRef.current.x) / oldZoom;
        const worldY = (cy - panRef.current.y) / oldZoom;
        setPan({
          x: Math.round(cx - worldX * newZoom),
          y: Math.round(cy - worldY * newZoom),
        });
      },
      [updateZoom]
    );

    useImperativeHandle(
      ref,
      () => ({
        fitView,
        zoomIn: () => zoomAtCenter(1.18),
        zoomOut: () => zoomAtCenter(1 / 1.18),
      }),
      [fitView, zoomAtCenter]
    );

    // Non-passive wheel listener for Ctrl/Cmd + Scroll cursor-centered zoom
    useEffect(() => {
      const el = viewportRef.current;
      if (!el) return;
      const onWheel = (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const oldZoom = zoomRef.current;
        const deltaFactor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
        const newZoom = updateZoom(oldZoom * deltaFactor);
        const worldX = (cursorX - panRef.current.x) / oldZoom;
        const worldY = (cursorY - panRef.current.y) / oldZoom;
        setPan({
          x: Math.round(cursorX - worldX * newZoom),
          y: Math.round(cursorY - worldY * newZoom),
        });
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    }, [updateZoom]);

    const clientToWorld = useCallback((clientX: number, clientY: number): Point2D => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { x: 48, y: 48 };
      return {
        x: (clientX - rect.left - panRef.current.x) / zoomRef.current,
        y: (clientY - rect.top - panRef.current.y) / zoomRef.current,
      };
    }, []);

    // Global window listeners for port-to-port wire dragging
    useEffect(() => {
      if (!draftWire) return;

      const onMove = (e: globalThis.PointerEvent) => {
        const endWorld = clientToWorld(e.clientX, e.clientY);
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const portEl = el?.closest('[data-port]') as HTMLElement | null;
        const nodeEl = el?.closest('[data-node-id]') as HTMLElement | null;

        let hoverStepId: string | null = null;
        let hoverPort: ProcessPortSide | null = null;

        if (portEl) {
          const sid = portEl.dataset.stepId ?? null;
          const p = (portEl.dataset.port as ProcessPortSide | undefined) ?? null;
          if (sid && sid !== draftWire.sourceStepId) {
            hoverStepId = sid;
            hoverPort = p;
          }
        } else if (nodeEl) {
          const sid = nodeEl.dataset.nodeId ?? null;
          if (sid && sid !== draftWire.sourceStepId) {
            hoverStepId = sid;
            hoverPort = null;
          }
        }

        setDraftWire((prev) =>
          prev ? { ...prev, endWorld, hoverStepId, hoverPort } : null
        );
      };

      const onUp = (e: globalThis.PointerEvent) => {
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const portEl = el?.closest('[data-port]') as HTMLElement | null;
        const nodeEl = el?.closest('[data-node-id]') as HTMLElement | null;

        if (portEl) {
          const targetStepId = portEl.dataset.stepId;
          const targetPort = portEl.dataset.port as ProcessPortSide | undefined;
          if (targetStepId && targetStepId !== draftWire.sourceStepId) {
            onCreateEdge(
              draftWire.sourceStepId,
              targetStepId,
              draftWire.sourcePort,
              targetPort
            );
          }
        } else if (nodeEl) {
          const targetStepId = nodeEl.dataset.nodeId;
          if (targetStepId && targetStepId !== draftWire.sourceStepId) {
            onCreateEdge(draftWire.sourceStepId, targetStepId, draftWire.sourcePort, undefined);
          }
        }

        setDraftWire(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
    }, [draftWire, clientToWorld, onCreateEdge]);

    // Global window listeners for smooth node dragging (avoids capture quirks)
    useEffect(() => {
      if (!draggingNode) return;

      const onMove = (e: globalThis.PointerEvent) => {
        const dx = (e.clientX - draggingNode.startClientX) / zoomRef.current;
        const dy = (e.clientY - draggingNode.startClientY) / zoomRef.current;
        const rawX = draggingNode.origX + dx;
        const rawY = draggingNode.origY + dy;
        const nextX = snapGridRef.current ? snapToGrid(rawX) : Math.round(rawX);
        const nextY = snapGridRef.current ? snapToGrid(rawY) : Math.round(rawY);
        const moved = draggingNode.moved || Math.hypot(dx, dy) > 3;

        setDraggingNode((prev) =>
          prev ? { ...prev, currentX: nextX, currentY: nextY, moved } : null
        );
      };

      const onUp = () => {
        setDraggingNode((prev) => {
          if (prev && prev.moved) {
            onMoveNode(prev.stepId, { x: prev.currentX, y: prev.currentY });
          }
          return null;
        });
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
    }, [draggingNode, onMoveNode]);

    // Resolve live node positions (including active drag override)
    const positionById = useMemo(() => {
      const map = new Map<string, Point2D>();
      for (const s of steps) {
        if (draggingNode && draggingNode.stepId === s.id) {
          map.set(s.id, { x: draggingNode.currentX, y: draggingNode.currentY });
        } else {
          map.set(s.id, s.position ?? { x: 48, y: 48 });
        }
      }
      return map;
    }, [steps, draggingNode]);

    const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (
        target.closest('[data-node-id]') ||
        target.closest('[data-port]') ||
        target.closest('[data-edge-hit]')
      ) {
        return;
      }

      viewportRef.current?.focus();
      onSelectNode(null);
      onSelectEdge(null);
      if (connectFromId) onConnectFromChange(null);

      e.currentTarget.setPointerCapture(e.pointerId);
      setPanning({
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
    };

    const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!panning) return;
      setPan({
        x: Math.round(panning.origPanX + (e.clientX - panning.startClientX)),
        y: Math.round(panning.origPanY + (e.clientY - panning.startClientY)),
      });
    };

    const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!panning) return;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
      setPanning(null);
    };

    const handleNodePointerDown = (
      e: ReactPointerEvent<HTMLDivElement>,
      step: ProcessStepInstance
    ) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (target.closest('[data-port]') || target.closest('button')) return;

      e.stopPropagation();
      viewportRef.current?.focus();

      if (mode === 'connect') {
        if (!connectFromId) {
          onConnectFromChange(step.id);
          onSelectNode(step.id);
          onSelectEdge(null);
        } else if (connectFromId === step.id) {
          onConnectFromChange(null);
        } else {
          onCreateEdge(connectFromId, step.id);
          onConnectFromChange(null);
        }
        return;
      }

      onSelectNode(step.id);
      onSelectEdge(null);

      const pos = step.position ?? { x: 48, y: 48 };
      setDraggingNode({
        stepId: step.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: pos.x,
        origY: pos.y,
        currentX: pos.x,
        currentY: pos.y,
        moved: false,
      });
    };

    const handlePortPointerDown = (
      e: ReactPointerEvent<HTMLDivElement>,
      stepId: string,
      port: ProcessPortSide
    ) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      viewportRef.current?.focus();
      onSelectNode(stepId);
      onSelectEdge(null);

      const pos = positionById.get(stepId) ?? { x: 48, y: 48 };
      setDraftWire({
        sourceStepId: stepId,
        sourcePort: port,
        endWorld: getPortPoint(pos, port),
        hoverStepId: null,
        hoverPort: null,
      });
    };

    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
      if (!e.dataTransfer.types.includes('text/plain')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      const world = clientToWorld(e.clientX, e.clientY);
      const x = world.x - NODE_WIDTH / 2;
      const y = world.y - NODE_HEIGHT / 2;
      setIsCatalogOver(true);
      setDropPreviewPos({
        x: snapGrid ? snapToGrid(x) : Math.round(x),
        y: snapGrid ? snapToGrid(y) : Math.round(y),
      });
    };

    const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setIsCatalogOver(false);
      setDropPreviewPos(null);
    };

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsCatalogOver(false);
      setDropPreviewPos(null);
      const raw = e.dataTransfer.getData('text/plain');
      if (!raw.startsWith('catalog:')) return;
      const typeId = raw.slice('catalog:'.length) as ProcessStepTypeId;
      if (!typeId) return;

      const world = clientToWorld(e.clientX, e.clientY);
      const x = world.x - NODE_WIDTH / 2;
      const y = world.y - NODE_HEIGHT / 2;
      onDropCatalogStep(typeId, {
        x: snapGrid ? snapToGrid(x) : Math.round(x),
        y: snapGrid ? snapToGrid(y) : Math.round(y),
      });
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;
      const tag = target.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (draftWire) setDraftWire(null);
        if (connectFromId) onConnectFromChange(null);
        if (mode === 'connect') onExitConnectMode();
        onSelectNode(null);
        onSelectEdge(null);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId) {
          e.preventDefault();
          onDeleteEdge(selectedEdgeId);
        } else if (selectedNodeId) {
          e.preventDefault();
          onDeleteNode(selectedNodeId);
        }
      }
    };

    // Compute draft wire Bezier preview
    const draftPathD = useMemo(() => {
      if (!draftWire) return null;
      const srcPos = positionById.get(draftWire.sourceStepId);
      if (!srcPos) return null;
      const start = getPortPoint(srcPos, draftWire.sourcePort);
      const end =
        draftWire.hoverStepId && draftWire.hoverPort && positionById.has(draftWire.hoverStepId)
          ? getPortPoint(positionById.get(draftWire.hoverStepId)!, draftWire.hoverPort)
          : draftWire.endWorld;

      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const dist = Math.hypot(dx, dy);
      const handle = Math.max(30, Math.min(100, dist * 0.4));

      const dir =
        draftWire.sourcePort === 'top'
          ? { x: 0, y: -1 }
          : draftWire.sourcePort === 'right'
            ? { x: 1, y: 0 }
            : draftWire.sourcePort === 'bottom'
              ? { x: 0, y: 1 }
              : { x: -1, y: 0 };

      const c1x = start.x + dir.x * handle;
      const c1y = start.y + dir.y * handle;
      const c2x = end.x - dir.x * (handle * 0.35);
      const c2y = end.y - dir.y * (handle * 0.35);

      return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    }, [draftWire, positionById]);

    const gridDotSpacing = Math.max(8, GRID_SIZE * zoom);

    return (
      <div
        ref={viewportRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        data-testid="process-flow-canvas"
        className={`relative h-[560px] lg:h-[620px] w-full overflow-hidden select-none bg-[#F8FAFC] outline-none ${
          panning
            ? 'cursor-grabbing'
            : mode === 'connect'
              ? 'cursor-crosshair'
              : isCatalogOver
                ? 'ring-2 ring-inset ring-[#009CA6]'
                : 'cursor-grab'
        }`}
        style={{
          backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)',
          backgroundSize: `${gridDotSpacing}px ${gridDotSpacing}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        {/* Connect Mode Status Banner */}
        {mode === 'connect' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full bg-[#007377] text-white text-[11px] font-semibold shadow-md pointer-events-none">
            {connectFromId
              ? 'Click a target node to finish the connector (Esc to cancel)'
              : 'Connect Mode: Click a source node, then a target node'}
          </div>
        )}

        {/* Empty State */}
        {steps.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
            <div className="text-center max-w-sm px-6 py-5 rounded-xl bg-white/90 border border-dashed border-slate-300 shadow-sm">
              <div className="text-sm font-bold text-[#111827]">Your Process Map is Empty</div>
              <p className="mt-1 text-xs text-slate-500">
                Drag operations from the Process Key above onto this grid, click a tile to add it,
                or pick a starter layout from Templates.
              </p>
            </div>
          </div>
        )}

        {/* Scaled & Panned World Layer */}
        <div
          className="absolute inset-0"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          {/* Main SVG Connector Layer */}
          <svg
            className="absolute top-0 left-0 pointer-events-none z-10"
            width={1}
            height={1}
            style={{ overflow: 'visible' }}
          >
            <defs>
              <marker
                id="arrow-solid"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#64748b" />
              </marker>
              <marker
                id="arrow-selected"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#007377" />
              </marker>
              <marker
                id="arrow-dashed"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#d97706" />
              </marker>
              <marker
                id="arrow-draft"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#009CA6" />
              </marker>
            </defs>

            {edges.map((edge) => {
              const srcPos = positionById.get(edge.sourceStepId);
              const tgtPos = positionById.get(edge.targetStepId);
              if (!srcPos || !tgtPos) return null;

              const { sourcePort, targetPort } = chooseBestPorts(
                srcPos,
                tgtPos,
                edge.sourcePort,
                edge.targetPort
              );
              const isDashed = edge.style === 'dashed';
              const isSelected = edge.id === selectedEdgeId;
              const { d, labelX, labelY } = computeEdgeSvgPath(
                srcPos,
                tgtPos,
                sourcePort,
                targetPort,
                isDashed ? 'dashed' : 'solid'
              );

              const stroke = isSelected ? '#007377' : isDashed ? '#d97706' : '#64748b';
              const markerEnd = isSelected
                ? 'url(#arrow-selected)'
                : isDashed
                  ? 'url(#arrow-dashed)'
                  : 'url(#arrow-solid)';

              const hasLabel = Boolean(edge.label && edge.label.trim());
              const pillWidth = hasLabel ? Math.max(44, edge.label!.trim().length * 6.5 + 16) : 0;

              const selectEdge = (e: ReactPointerEvent<SVGElement> | React.MouseEvent<SVGElement>) => {
                e.stopPropagation();
                viewportRef.current?.focus();
                onSelectEdge(edge.id);
                onSelectNode(null);
              };

              return (
                <g key={edge.id} data-edge-id={edge.id}>
                  {/* Wide transparent hit area for easy selection */}
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    data-edge-hit={edge.id}
                    className="pointer-events-auto cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                    }}
                    onClick={selectEdge}
                  />
                  {/* Visible connector line */}
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isSelected ? 3 : 2}
                    strokeDasharray={isDashed ? '6 4' : undefined}
                    markerEnd={markerEnd}
                    className="pointer-events-none"
                  />
                  {/* Connector Label Pill */}
                  {hasLabel && (
                    <g
                      transform={`translate(${labelX}, ${labelY})`}
                      data-edge-hit={edge.id}
                      className="pointer-events-auto cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={selectEdge}
                    >
                      <rect
                        x={-pillWidth / 2}
                        y={-10}
                        width={pillWidth}
                        height={20}
                        rx={10}
                        fill={isSelected ? '#007377' : isDashed ? '#FFFBEB' : '#FFFFFF'}
                        stroke={isSelected ? '#005e61' : isDashed ? '#D97706' : '#CBD5E1'}
                        strokeWidth={1.25}
                      />
                      <text
                        x={0}
                        y={3.5}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={700}
                        fill={isSelected ? '#FFFFFF' : isDashed ? '#92400E' : '#334155'}
                      >
                        {edge.label!.trim()}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Drop Preview Outline from Process Key */}
          {isCatalogOver && dropPreviewPos && (
            <div
              className="absolute rounded-lg border-2 border-dashed border-[#009CA6] bg-teal-50/50 pointer-events-none z-10 flex items-center justify-center text-[11px] font-bold text-[#007377]"
              style={{
                left: dropPreviewPos.x,
                top: dropPreviewPos.y,
                width: NODE_WIDTH,
                height: NODE_HEIGHT,
              }}
            >
              Drop operation here
            </div>
          )}

          {/* Process Nodes */}
          {steps.map((step) => {
            const pos = positionById.get(step.id) ?? { x: 48, y: 48 };
            const stage = getStageDef(step.stage);
            const isSelected = step.id === selectedNodeId;
            const isConnectSource = step.id === connectFromId;
            const isHoverTarget = draftWire?.hoverStepId === step.id;
            const isVa = step.valueClass === 'VA';
            const isDraggingThis = draggingNode?.stepId === step.id;

            return (
              <div
                key={step.id}
                data-node-id={step.id}
                onPointerDown={(e) => handleNodePointerDown(e, step)}
                style={{
                  left: pos.x,
                  top: pos.y,
                  width: NODE_WIDTH,
                  height: NODE_HEIGHT,
                  borderTopWidth: '3px',
                  borderTopColor: stage.accentHex,
                }}
                className={`group absolute rounded-lg bg-white border px-2.5 py-2 flex flex-col justify-between transition-shadow ${
                  isDraggingThis
                    ? 'z-30 shadow-xl ring-2 ring-[#009CA6] cursor-grabbing'
                    : isSelected || isConnectSource || isHoverTarget
                      ? 'z-20 shadow-md ring-2 ring-[#009CA6] border-[#009CA6]'
                      : 'z-20 shadow-sm border-slate-200 hover:shadow-md hover:border-slate-300'
                } ${mode === 'connect' ? 'cursor-crosshair' : isDraggingThis ? '' : 'cursor-grab'}`}
              >
                {/* Top row: OP number, stage short label, VA/NVA pill */}
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="px-1.5 py-0.2 rounded bg-[#111827] text-white font-mono text-[9px] font-bold shrink-0">
                      OP-{step.opNumber}
                    </span>
                    <span className="text-[9px] font-semibold text-slate-500 truncate">
                      {stage.shortLabel}
                    </span>
                  </div>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.2 rounded shrink-0 ${
                      isVa
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {step.valueClass}
                  </span>
                </div>

                {/* Title */}
                <div className="text-[11px] font-bold text-[#111827] leading-tight line-clamp-2 pr-1">
                  {step.label}
                </div>

                {/* Bottom metadata row */}
                <div className="flex items-center justify-between gap-1 text-[9px] font-semibold">
                  <div className="flex items-center gap-1">
                    <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                      {step.calcMode === 'engine' ? 'Engine' : 'Manual'}
                    </span>
                    {step.engineParams && (
                      <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Indep.
                      </span>
                    )}
                  </div>
                  <span
                    className={`px-1.5 py-0.2 rounded ${
                      step.applyLabor
                        ? 'bg-teal-50 text-[#007377] border border-teal-200'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {step.applyLabor ? 'Labor ON' : 'No Labor'}
                  </span>
                </div>

                {/* Hover quick actions */}
                <div className="absolute -top-2.5 right-1.5 hidden group-hover:flex items-center gap-0.5 z-30">
                  <button
                    type="button"
                    title="Duplicate operation node"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateNode(step.id);
                    }}
                    className="w-5 h-5 rounded-full bg-white border border-slate-300 shadow-sm flex items-center justify-center text-slate-600 hover:bg-[#007377] hover:text-white hover:border-[#007377] cursor-pointer"
                  >
                    <Copy className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete operation node"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNode(step.id);
                    }}
                    className="w-5 h-5 rounded-full bg-white border border-slate-300 shadow-sm flex items-center justify-center text-rose-600 hover:bg-rose-600 hover:text-white hover:border-rose-600 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>

                {/* 4 Connection Ports */}
                {PORT_SIDES.map((port) => {
                  const isHighlightedPort =
                    draftWire?.hoverStepId === step.id && draftWire?.hoverPort === port;
                  return (
                    <div
                      key={port}
                      data-port={port}
                      data-step-id={step.id}
                      title={`Drag from ${port} port to connect`}
                      onPointerDown={(e) => handlePortPointerDown(e, step.id, port)}
                      className={`absolute ${PORT_POSITION_CLASS[port]} w-3 h-3 rounded-full border-2 cursor-crosshair z-30 transition-all ${
                        isHighlightedPort
                          ? 'bg-[#009CA6] border-white scale-125 opacity-100 shadow'
                          : isSelected || mode === 'connect' || draftWire
                            ? 'bg-white border-[#009CA6] opacity-100 hover:bg-[#009CA6] hover:scale-125'
                            : 'bg-white border-slate-400 opacity-45 group-hover:opacity-100 group-hover:border-[#009CA6] hover:bg-[#009CA6] hover:scale-125'
                      }`}
                    />
                  );
                })}
              </div>
            );
          })}

          {/* Draft Connector Wire Overlay */}
          {draftPathD && (
            <svg
              className="absolute top-0 left-0 pointer-events-none z-30"
              width={1}
              height={1}
              style={{ overflow: 'visible' }}
            >
              <path
                d={draftPathD}
                fill="none"
                stroke="#009CA6"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                markerEnd="url(#arrow-draft)"
              />
            </svg>
          )}
        </div>
      </div>
    );
  }
);

import { makeId } from '../data/defaultStandards';
import { renumberProcessFlow } from '../data/processCatalog';
import type {
  ProcessEdgeStyle,
  ProcessFlowEdge,
  ProcessPortSide,
  ProcessStepInstance,
} from '../types/quote';

export const NODE_WIDTH = 192;
export const NODE_HEIGHT = 86;
export const GRID_SIZE = 20;

const SNAKE_COLS = 5;
const SNAKE_X_STEP = 244;
const SNAKE_Y_STEP = 152;
const LAYOUT_PAD_X = 48;
const LAYOUT_PAD_Y = 48;
const BRANCH_X_STEP = 250;
const BRANCH_Y_STEP = 136;

export interface Point2D {
  x: number;
  y: number;
}

export function snapToGrid(value: number, grid = GRID_SIZE): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value / grid) * grid;
}

export function createSequentialEdges(steps: ProcessStepInstance[]): ProcessFlowEdge[] {
  const edges: ProcessFlowEdge[] = [];
  for (let i = 0; i < steps.length - 1; i++) {
    edges.push({
      id: makeId('edge'),
      sourceStepId: steps[i].id,
      targetStepId: steps[i + 1].id,
      sourcePort: 'right',
      targetPort: 'left',
      style: 'solid',
    });
  }
  return edges;
}

export function getPortPoint(pos: Point2D, port: ProcessPortSide): Point2D {
  switch (port) {
    case 'top':
      return { x: pos.x + NODE_WIDTH / 2, y: pos.y };
    case 'right':
      return { x: pos.x + NODE_WIDTH, y: pos.y + NODE_HEIGHT / 2 };
    case 'bottom':
      return { x: pos.x + NODE_WIDTH / 2, y: pos.y + NODE_HEIGHT };
    case 'left':
      return { x: pos.x, y: pos.y + NODE_HEIGHT / 2 };
  }
}

export function chooseBestPorts(
  srcPos: Point2D,
  tgtPos: Point2D,
  preferredSrc?: ProcessPortSide,
  preferredTgt?: ProcessPortSide
): { sourcePort: ProcessPortSide; targetPort: ProcessPortSide } {
  if (preferredSrc && preferredTgt) {
    return { sourcePort: preferredSrc, targetPort: preferredTgt };
  }

  const dx = tgtPos.x - srcPos.x;
  const dy = tgtPos.y - srcPos.y;

  let autoSrc: ProcessPortSide;
  let autoTgt: ProcessPortSide;

  if (dx < -40 && Math.abs(dy) < 90) {
    // Same-row rework / back-edge routes neatly underneath
    autoSrc = 'bottom';
    autoTgt = 'bottom';
  } else if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) {
      autoSrc = 'right';
      autoTgt = 'left';
    } else {
      autoSrc = 'left';
      autoTgt = 'right';
    }
  } else if (dy >= 0) {
    autoSrc = 'bottom';
    autoTgt = 'top';
  } else {
    autoSrc = 'top';
    autoTgt = 'bottom';
  }

  return {
    sourcePort: preferredSrc ?? autoSrc,
    targetPort: preferredTgt ?? autoTgt,
  };
}

function portDirectionVector(port: ProcessPortSide): Point2D {
  switch (port) {
    case 'top':
      return { x: 0, y: -1 };
    case 'right':
      return { x: 1, y: 0 };
    case 'bottom':
      return { x: 0, y: 1 };
    case 'left':
      return { x: -1, y: 0 };
  }
}

export function computeEdgeSvgPath(
  srcPos: Point2D,
  tgtPos: Point2D,
  sourcePort: ProcessPortSide,
  targetPort: ProcessPortSide,
  style: ProcessEdgeStyle = 'solid'
): { d: string; labelX: number; labelY: number } {
  const start = getPortPoint(srcPos, sourcePort);
  const end = getPortPoint(tgtPos, targetPort);

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);

  const isSameSideLoop = sourcePort === targetPort;
  const isHorizontalBackEdge =
    style === 'dashed' &&
    ((sourcePort === 'right' && targetPort === 'left' && dx < 0) ||
      (sourcePort === 'bottom' && targetPort === 'bottom'));

  let c1: Point2D;
  let c2: Point2D;

  if (isSameSideLoop && (sourcePort === 'bottom' || sourcePort === 'top')) {
    const sign = sourcePort === 'bottom' ? 1 : -1;
    const drop = Math.max(54, Math.min(130, 44 + Math.abs(dx) * 0.16));
    c1 = { x: start.x, y: start.y + sign * drop };
    c2 = { x: end.x, y: end.y + sign * drop };
  } else if (isSameSideLoop && (sourcePort === 'left' || sourcePort === 'right')) {
    const sign = sourcePort === 'right' ? 1 : -1;
    const push = Math.max(56, Math.min(130, 44 + Math.abs(dy) * 0.2));
    c1 = { x: start.x + sign * push, y: start.y };
    c2 = { x: end.x + sign * push, y: end.y };
  } else if (isHorizontalBackEdge) {
    const drop = Math.max(72, Math.min(140, Math.abs(dx) * 0.22));
    const v1 = portDirectionVector(sourcePort);
    const v2 = portDirectionVector(targetPort);
    c1 = { x: start.x + v1.x * 36, y: start.y + drop };
    c2 = { x: end.x + v2.x * 36, y: end.y + drop };
  } else {
    const handle = Math.max(36, Math.min(120, dist * 0.42));
    const v1 = portDirectionVector(sourcePort);
    const v2 = portDirectionVector(targetPort);
    c1 = { x: start.x + v1.x * handle, y: start.y + v1.y * handle };
    c2 = { x: end.x + v2.x * handle, y: end.y + v2.y * handle };
  }

  // Evaluate cubic Bezier at t = 0.5 for label placement
  const t = 0.5;
  const mt = 1 - t;
  const labelX =
    mt * mt * mt * start.x +
    3 * mt * mt * t * c1.x +
    3 * mt * t * t * c2.x +
    t * t * t * end.x;
  const labelY =
    mt * mt * mt * start.y +
    3 * mt * mt * t * c1.y +
    3 * mt * t * t * c2.y +
    t * t * t * end.y;

  const fmt = (n: number) => (Number.isFinite(n) ? Number(n.toFixed(1)) : 0);
  const d = `M ${fmt(start.x)} ${fmt(start.y)} C ${fmt(c1.x)} ${fmt(c1.y)}, ${fmt(c2.x)} ${fmt(c2.y)}, ${fmt(end.x)} ${fmt(end.y)}`;

  return { d, labelX: fmt(labelX), labelY: fmt(labelY) };
}

function compareStepsForTieBreak(
  a: ProcessStepInstance,
  b: ProcessStepInstance,
  originalIndex: Map<string, number>
): number {
  const ax = Math.round((a.position?.x ?? 0) / 40);
  const bx = Math.round((b.position?.x ?? 0) / 40);
  if (ax !== bx) return ax - bx;

  const ay = Math.round((a.position?.y ?? 0) / 40);
  const by = Math.round((b.position?.y ?? 0) / 40);
  if (ay !== by) return ay - by;

  return (originalIndex.get(a.id) ?? 0) - (originalIndex.get(b.id) ?? 0);
}

/**
 * Kahn's topological sort ignoring dashed rework edges.
 * Uses deterministic tie-breaking by grid X, grid Y, then original array index,
 * and falls back cleanly on any solid-edge cycles.
 */
export function topologicalSortSteps(
  steps: ProcessStepInstance[],
  edges: ProcessFlowEdge[]
): ProcessStepInstance[] {
  if (steps.length <= 1) {
    return renumberProcessFlow(steps);
  }

  const stepMap = new Map<string, ProcessStepInstance>();
  const originalIndex = new Map<string, number>();
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  steps.forEach((step, idx) => {
    stepMap.set(step.id, step);
    originalIndex.set(step.id, idx);
    inDegree.set(step.id, 0);
    adjacency.set(step.id, []);
  });

  // Deduplicate solid non-self-loop edges for topological counting
  const seenPairs = new Set<string>();
  for (const edge of edges) {
    if (edge.style === 'dashed') continue;
    if (edge.sourceStepId === edge.targetStepId) continue;
    if (!stepMap.has(edge.sourceStepId) || !stepMap.has(edge.targetStepId)) continue;
    const pairKey = `${edge.sourceStepId}->${edge.targetStepId}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    adjacency.get(edge.sourceStepId)!.push(edge.targetStepId);
    inDegree.set(edge.targetStepId, (inDegree.get(edge.targetStepId) ?? 0) + 1);
  }

  const ready: ProcessStepInstance[] = [];
  for (const step of steps) {
    if ((inDegree.get(step.id) ?? 0) === 0) {
      ready.push(step);
    }
  }

  const ordered: ProcessStepInstance[] = [];
  const emitted = new Set<string>();

  while (ordered.length < steps.length) {
    if (ready.length === 0) {
      // Cycle fallback: pick unemitted step with lowest remaining in-degree, then tie-break
      const remaining = steps.filter((s) => !emitted.has(s.id));
      remaining.sort((a, b) => {
        const degDiff = (inDegree.get(a.id) ?? 0) - (inDegree.get(b.id) ?? 0);
        if (degDiff !== 0) return degDiff;
        return compareStepsForTieBreak(a, b, originalIndex);
      });
      ready.push(remaining[0]);
    }

    ready.sort((a, b) => compareStepsForTieBreak(a, b, originalIndex));
    const current = ready.shift()!;
    if (emitted.has(current.id)) continue;

    emitted.add(current.id);
    ordered.push(current);

    for (const nextId of adjacency.get(current.id) ?? []) {
      if (emitted.has(nextId)) continue;
      const nextDeg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg <= 0) {
        const nextStep = stepMap.get(nextId);
        if (nextStep) ready.push(nextStep);
      }
    }
  }

  return renumberProcessFlow(ordered);
}

function isBranchingGraph(steps: ProcessStepInstance[], edges: ProcessFlowEdge[]): boolean {
  const stepIds = new Set(steps.map((s) => s.id));
  const outCount = new Map<string, number>();
  const inCount = new Map<string, number>();

  for (const edge of edges) {
    if (edge.style === 'dashed') continue;
    if (edge.sourceStepId === edge.targetStepId) continue;
    if (!stepIds.has(edge.sourceStepId) || !stepIds.has(edge.targetStepId)) continue;
    outCount.set(edge.sourceStepId, (outCount.get(edge.sourceStepId) ?? 0) + 1);
    inCount.set(edge.targetStepId, (inCount.get(edge.targetStepId) ?? 0) + 1);
    if ((outCount.get(edge.sourceStepId) ?? 0) > 1) return true;
    if ((inCount.get(edge.targetStepId) ?? 0) > 1) return true;
  }
  return false;
}

export function computeAutoLayout(
  steps: ProcessStepInstance[],
  edges: ProcessFlowEdge[]
): { steps: ProcessStepInstance[]; edges: ProcessFlowEdge[] } {
  if (steps.length === 0) {
    return { steps: [], edges: [] };
  }

  const sorted = topologicalSortSteps(steps, edges);
  const branching = isBranchingGraph(sorted, edges);

  let laidOutSteps: ProcessStepInstance[];
  const posById = new Map<string, Point2D>();

  if (!branching) {
    // 5-column snake layout for clean linear flows
    laidOutSteps = sorted.map((step, idx) => {
      const row = Math.floor(idx / SNAKE_COLS);
      const colInRow = idx % SNAKE_COLS;
      const col = row % 2 === 0 ? colInRow : SNAKE_COLS - 1 - colInRow;
      const pos = {
        x: LAYOUT_PAD_X + col * SNAKE_X_STEP,
        y: LAYOUT_PAD_Y + row * SNAKE_Y_STEP,
      };
      posById.set(step.id, pos);
      return { ...step, position: pos };
    });
  } else {
    // Layered DAG column layout by longest solid path depth
    const stepIds = new Set(sorted.map((s) => s.id));
    const incoming = new Map<string, string[]>();
    for (const s of sorted) incoming.set(s.id, []);

    for (const edge of edges) {
      if (edge.style === 'dashed') continue;
      if (edge.sourceStepId === edge.targetStepId) continue;
      if (!stepIds.has(edge.sourceStepId) || !stepIds.has(edge.targetStepId)) continue;
      incoming.get(edge.targetStepId)!.push(edge.sourceStepId);
    }

    const rank = new Map<string, number>();
    for (const step of sorted) {
      const preds = incoming.get(step.id) ?? [];
      let maxPredRank = -1;
      for (const p of preds) {
        const r = rank.get(p);
        if (r !== undefined && r > maxPredRank) {
          maxPredRank = r;
        }
      }
      rank.set(step.id, maxPredRank + 1);
    }

    const columns = new Map<number, ProcessStepInstance[]>();
    for (const step of sorted) {
      const col = rank.get(step.id) ?? 0;
      const bucket = columns.get(col) ?? [];
      bucket.push(step);
      columns.set(col, bucket);
    }

    laidOutSteps = sorted.map((step) => {
      const col = rank.get(step.id) ?? 0;
      const bucket = columns.get(col) ?? [step];
      const row = bucket.findIndex((s) => s.id === step.id);
      const pos = {
        x: LAYOUT_PAD_X + col * BRANCH_X_STEP,
        y: LAYOUT_PAD_Y + Math.max(0, row) * BRANCH_Y_STEP,
      };
      posById.set(step.id, pos);
      return { ...step, position: pos };
    });
  }

  const laidOutEdges = edges
    .filter((edge) => posById.has(edge.sourceStepId) && posById.has(edge.targetStepId))
    .map((edge) => {
      const srcPos = posById.get(edge.sourceStepId)!;
      const tgtPos = posById.get(edge.targetStepId)!;
      const { sourcePort, targetPort } = chooseBestPorts(srcPos, tgtPos);
      return {
        ...edge,
        sourcePort,
        targetPort,
      };
    });

  return { steps: laidOutSteps, edges: laidOutEdges };
}

export function ensureFlowGraphInitialized(
  steps: ProcessStepInstance[],
  edges?: ProcessFlowEdge[]
): { steps: ProcessStepInstance[]; edges: ProcessFlowEdge[] } {
  if (steps.length === 0) {
    return { steps: [], edges: [] };
  }

  const stepIds = new Set(steps.map((s) => s.id));

  // undefined -> legacy quote, synthesize sequential edges; explicit array (even []) -> preserve and prune dangling
  const workingEdges: ProcessFlowEdge[] =
    edges === undefined
      ? createSequentialEdges(steps)
      : edges.filter((e) => stepIds.has(e.sourceStepId) && stepIds.has(e.targetStepId));

  const hasValidPos = (s: ProcessStepInstance) =>
    !!s.position && Number.isFinite(s.position.x) && Number.isFinite(s.position.y);

  const positionedCount = steps.filter(hasValidPos).length;

  if (positionedCount === 0) {
    return computeAutoLayout(steps, workingEdges);
  }

  if (positionedCount === steps.length) {
    return { steps, edges: workingEdges };
  }

  // Place only missing steps cleanly without disturbing existing positioned nodes
  let maxX = LAYOUT_PAD_X;
  let maxY = LAYOUT_PAD_Y;
  let anchorY = LAYOUT_PAD_Y;

  for (const s of steps) {
    if (hasValidPos(s)) {
      if (s.position!.x > maxX) {
        maxX = s.position!.x;
        anchorY = s.position!.y;
      }
      if (s.position!.y > maxY) {
        maxY = s.position!.y;
      }
    }
  }

  let nextIdx = 0;
  const nextSteps = steps.map((s) => {
    if (hasValidPos(s)) return s;
    const col = nextIdx % 3;
    const row = Math.floor(nextIdx / 3);
    nextIdx++;
    const x =
      row === 0
        ? snapToGrid(maxX + SNAKE_X_STEP * (col + 1))
        : snapToGrid(LAYOUT_PAD_X + col * SNAKE_X_STEP);
    const y =
      row === 0
        ? snapToGrid(anchorY)
        : snapToGrid(maxY + SNAKE_Y_STEP * row);
    return {
      ...s,
      position: { x, y },
    };
  });

  return { steps: nextSteps, edges: workingEdges };
}

export function pruneAndBridgeEdgesOnDelete(
  edges: ProcessFlowEdge[],
  deletedStepId: string
): ProcessFlowEdge[] {
  const incomingSolid = edges.filter(
    (e) => e.targetStepId === deletedStepId && e.style !== 'dashed'
  );
  const outgoingSolid = edges.filter(
    (e) => e.sourceStepId === deletedStepId && e.style !== 'dashed'
  );

  const remaining = edges.filter(
    (e) => e.sourceStepId !== deletedStepId && e.targetStepId !== deletedStepId
  );

  if (incomingSolid.length === 1 && outgoingSolid.length === 1) {
    const src = incomingSolid[0].sourceStepId;
    const dst = outgoingSolid[0].targetStepId;
    const exists = remaining.some((e) => e.sourceStepId === src && e.targetStepId === dst);
    if (src !== dst && !exists) {
      remaining.push({
        id: makeId('edge'),
        sourceStepId: src,
        targetStepId: dst,
        style: 'solid',
      });
    }
  }

  return remaining;
}

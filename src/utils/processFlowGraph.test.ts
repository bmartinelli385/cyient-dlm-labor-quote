import { describe, expect, it } from 'vitest';
import { createProcessStepInstance } from '../data/processCatalog';
import type { ProcessFlowEdge, ProcessStepInstance } from '../types/quote';
import {
  chooseBestPorts,
  computeAutoLayout,
  computeEdgeSvgPath,
  createSequentialEdges,
  ensureFlowGraphInitialized,
  NODE_HEIGHT,
  NODE_WIDTH,
  pruneAndBridgeEdgesOnDelete,
  snapToGrid,
  topologicalSortSteps,
} from './processFlowGraph';

function makeStep(
  id: string,
  label: string,
  x?: number,
  y?: number,
  typeId: ProcessStepInstance['typeId'] = 'custom'
): ProcessStepInstance {
  const step = createProcessStepInstance(typeId, 10, label);
  return {
    ...step,
    id,
    ...(x !== undefined && y !== undefined ? { position: { x, y } } : {}),
  };
}

function rectsOverlap(a: ProcessStepInstance, b: ProcessStepInstance): boolean {
  const ax = a.position!.x;
  const ay = a.position!.y;
  const bx = b.position!.x;
  const by = b.position!.y;
  return (
    ax < bx + NODE_WIDTH &&
    ax + NODE_WIDTH > bx &&
    ay < by + NODE_HEIGHT &&
    ay + NODE_HEIGHT > by
  );
}

describe('processFlowGraph', () => {
  describe('snapToGrid', () => {
    it('snaps coordinates to nearest grid increment', () => {
      expect(snapToGrid(0)).toBe(0);
      expect(snapToGrid(9)).toBe(0);
      expect(snapToGrid(11)).toBe(20);
      expect(snapToGrid(53)).toBe(60);
      expect(snapToGrid(-29)).toBe(-20);
      expect(snapToGrid(Number.NaN)).toBe(0);
    });
  });

  describe('ensureFlowGraphInitialized', () => {
    it('synthesizes sequential edges and coordinates for legacy quotes (edges undefined)', () => {
      const steps = [makeStep('a', 'Recv'), makeStep('b', 'SMT'), makeStep('c', 'Pack')];
      const init = ensureFlowGraphInitialized(steps, undefined);

      expect(init.steps.every((s) => !!s.position)).toBe(true);
      expect(init.edges).toHaveLength(2);
      expect(init.edges[0].sourceStepId).toBe('a');
      expect(init.edges[0].targetStepId).toBe('b');
      expect(init.edges[1].sourceStepId).toBe('b');
      expect(init.edges[1].targetStepId).toBe('c');
    });

    it('preserves explicit empty edges array without synthesizing connectors', () => {
      const steps = [makeStep('a', 'A', 40, 40), makeStep('b', 'B', 300, 40)];
      const init = ensureFlowGraphInitialized(steps, []);

      expect(init.edges).toEqual([]);
      expect(init.steps[0].position).toEqual({ x: 40, y: 40 });
      expect(init.steps[1].position).toEqual({ x: 300, y: 40 });
    });

    it('prunes dangling edges referencing deleted steps', () => {
      const steps = [makeStep('a', 'A', 40, 40), makeStep('b', 'B', 300, 40)];
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'a', targetStepId: 'b', style: 'solid' },
        { id: 'e2', sourceStepId: 'b', targetStepId: 'missing', style: 'solid' },
        { id: 'e3', sourceStepId: 'ghost', targetStepId: 'a', style: 'solid' },
      ];
      const init = ensureFlowGraphInitialized(steps, edges);
      expect(init.edges.map((e) => e.id)).toEqual(['e1']);
    });

    it('places only unpositioned newly added nodes without moving existing nodes', () => {
      const steps = [
        makeStep('a', 'A', 40, 40),
        makeStep('b', 'B', 280, 40),
        makeStep('c', 'New BOM Op 1'),
        makeStep('d', 'New BOM Op 2'),
      ];
      const init = ensureFlowGraphInitialized(steps, createSequentialEdges(steps.slice(0, 2)));

      expect(init.steps[0].position).toEqual({ x: 40, y: 40 });
      expect(init.steps[1].position).toEqual({ x: 280, y: 40 });
      expect(init.steps[2].position).toBeDefined();
      expect(init.steps[3].position).toBeDefined();
      expect(rectsOverlap(init.steps[2], init.steps[3])).toBe(false);
    });
  });

  describe('topologicalSortSteps', () => {
    it('reorders nodes according to solid edges even when array order is reversed', () => {
      const steps = [makeStep('c', 'Ship'), makeStep('a', 'Recv'), makeStep('b', 'SMT')];
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'a', targetStepId: 'b', style: 'solid' },
        { id: 'e2', sourceStepId: 'b', targetStepId: 'c', style: 'solid' },
      ];
      const sorted = topologicalSortSteps(steps, edges);

      expect(sorted.map((s) => s.id)).toEqual(['a', 'b', 'c']);
      expect(sorted.map((s) => s.opNumber)).toEqual([10, 20, 30]);
    });

    it('orders converging parallel branches deterministically', () => {
      const steps = [
        makeStep('end', 'Final', 600, 120),
        makeStep('b2', 'Branch B', 300, 220),
        makeStep('b1', 'Branch A', 300, 40),
        makeStep('start', 'Start', 40, 120),
      ];
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'start', targetStepId: 'b1', style: 'solid' },
        { id: 'e2', sourceStepId: 'start', targetStepId: 'b2', style: 'solid' },
        { id: 'e3', sourceStepId: 'b1', targetStepId: 'end', style: 'solid' },
        { id: 'e4', sourceStepId: 'b2', targetStepId: 'end', style: 'solid' },
      ];
      const sorted = topologicalSortSteps(steps, edges);
      expect(sorted.map((s) => s.id)).toEqual(['start', 'b1', 'b2', 'end']);
    });

    it('ignores dashed rework edges so rework loops do not disturb forward numbering', () => {
      const steps = [
        makeStep('s1', 'TH #1', 40, 40),
        makeStep('s2', 'Test', 300, 40),
        makeStep('s3', 'Pack', 560, 40),
      ];
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 's1', targetStepId: 's2', style: 'solid' },
        { id: 'e2', sourceStepId: 's2', targetStepId: 's3', style: 'solid' },
        { id: 'e3', sourceStepId: 's2', targetStepId: 's1', style: 'dashed', label: 'Fail / Rework' },
      ];
      const sorted = topologicalSortSteps(steps, edges);
      expect(sorted.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    });

    it('falls back deterministically when solid edges contain a cycle', () => {
      const steps = [makeStep('a', 'A', 40, 40), makeStep('b', 'B', 300, 40)];
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'a', targetStepId: 'b', style: 'solid' },
        { id: 'e2', sourceStepId: 'b', targetStepId: 'a', style: 'solid' },
      ];
      const sorted = topologicalSortSteps(steps, edges);
      expect(sorted).toHaveLength(2);
      expect(sorted.map((s) => s.id)).toEqual(['a', 'b']);
    });
  });

  describe('computeAutoLayout', () => {
    it('arranges long linear flows into non-overlapping snake rows', () => {
      const steps = Array.from({ length: 12 }, (_, i) => makeStep(`s${i}`, `Op ${i + 1}`));
      const edges = createSequentialEdges(steps);
      const laidOut = computeAutoLayout(steps, edges);

      expect(laidOut.steps).toHaveLength(12);
      for (let i = 0; i < laidOut.steps.length; i++) {
        for (let j = i + 1; j < laidOut.steps.length; j++) {
          expect(rectsOverlap(laidOut.steps[i], laidOut.steps[j])).toBe(false);
        }
      }
      // Row 0 moves L->R, Row 1 wraps R->L
      expect(laidOut.steps[4].position!.x).toBeGreaterThan(laidOut.steps[0].position!.x);
      expect(laidOut.steps[5].position!.y).toBeGreaterThan(laidOut.steps[4].position!.y);
      expect(laidOut.steps[5].position!.x).toBe(laidOut.steps[4].position!.x);
      expect(laidOut.steps[6].position!.x).toBeLessThan(laidOut.steps[5].position!.x);
      // Snake turn edge uses bottom->top
      expect(laidOut.edges[4].sourcePort).toBe('bottom');
      expect(laidOut.edges[4].targetPort).toBe('top');
    });

    it('arranges branching DAG flows into layered columns without overlap', () => {
      const steps = [
        makeStep('start', 'Kit'),
        makeStep('smt', 'SMT'),
        makeStep('mech', 'Mech'),
        makeStep('final', 'Final'),
      ];
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'start', targetStepId: 'smt', style: 'solid' },
        { id: 'e2', sourceStepId: 'start', targetStepId: 'mech', style: 'solid' },
        { id: 'e3', sourceStepId: 'smt', targetStepId: 'final', style: 'solid' },
        { id: 'e4', sourceStepId: 'mech', targetStepId: 'final', style: 'solid' },
      ];
      const laidOut = computeAutoLayout(steps, edges);
      const byId = new Map(laidOut.steps.map((s) => [s.id, s]));

      expect(byId.get('start')!.position!.x).toBeLessThan(byId.get('smt')!.position!.x);
      expect(byId.get('smt')!.position!.x).toBe(byId.get('mech')!.position!.x);
      expect(byId.get('smt')!.position!.y).not.toBe(byId.get('mech')!.position!.y);
      expect(byId.get('final')!.position!.x).toBeGreaterThan(byId.get('smt')!.position!.x);
      expect(rectsOverlap(byId.get('smt')!, byId.get('mech')!)).toBe(false);
    });
  });

  describe('pruneAndBridgeEdgesOnDelete', () => {
    it('bridges 1 incoming solid edge to 1 outgoing solid edge cleanly', () => {
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'a', targetStepId: 'b', style: 'solid' },
        { id: 'e2', sourceStepId: 'b', targetStepId: 'c', style: 'solid' },
      ];
      const next = pruneAndBridgeEdgesOnDelete(edges, 'b');
      expect(next).toHaveLength(1);
      expect(next[0].sourceStepId).toBe('a');
      expect(next[0].targetStepId).toBe('c');
    });

    it('does not create self-loops or duplicate edges when bridging', () => {
      const loopEdges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'a', targetStepId: 'b', style: 'solid' },
        { id: 'e2', sourceStepId: 'b', targetStepId: 'a', style: 'solid' },
      ];
      expect(pruneAndBridgeEdgesOnDelete(loopEdges, 'b')).toHaveLength(0);

      const dupEdges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'a', targetStepId: 'b', style: 'solid' },
        { id: 'e2', sourceStepId: 'b', targetStepId: 'c', style: 'solid' },
        { id: 'e3', sourceStepId: 'a', targetStepId: 'c', style: 'solid' },
      ];
      const next = pruneAndBridgeEdgesOnDelete(dupEdges, 'b');
      expect(next).toHaveLength(1);
      expect(next[0].id).toBe('e3');
    });

    it('does not bridge when deleted node has multiple outgoing solid branches', () => {
      const edges: ProcessFlowEdge[] = [
        { id: 'e1', sourceStepId: 'a', targetStepId: 'b', style: 'solid' },
        { id: 'e2', sourceStepId: 'b', targetStepId: 'c', style: 'solid' },
        { id: 'e3', sourceStepId: 'b', targetStepId: 'd', style: 'solid' },
      ];
      expect(pruneAndBridgeEdgesOnDelete(edges, 'b')).toHaveLength(0);
    });
  });

  describe('chooseBestPorts and computeEdgeSvgPath', () => {
    it('routes same-row back-edges via bottom->bottom', () => {
      const ports = chooseBestPorts({ x: 500, y: 100 }, { x: 100, y: 100 });
      expect(ports).toEqual({ sourcePort: 'bottom', targetPort: 'bottom' });
    });

    it('produces finite valid SVG Bezier paths for forward and rework edges', () => {
      const forward = computeEdgeSvgPath(
        { x: 48, y: 48 },
        { x: 292, y: 48 },
        'right',
        'left',
        'solid'
      );
      expect(forward.d).toMatch(/^M .+ C .+,.+,.+$/);
      expect(Number.isFinite(forward.labelX)).toBe(true);
      expect(Number.isFinite(forward.labelY)).toBe(true);

      const rework = computeEdgeSvgPath(
        { x: 500, y: 48 },
        { x: 48, y: 48 },
        'bottom',
        'bottom',
        'dashed'
      );
      expect(rework.d).toMatch(/^M .+ C .+,.+,.+$/);
      // Label sits clearly below the node bottom edge
      expect(rework.labelY).toBeGreaterThan(48 + NODE_HEIGHT);
      expect(Number.isFinite(rework.labelX)).toBe(true);
    });
  });
});

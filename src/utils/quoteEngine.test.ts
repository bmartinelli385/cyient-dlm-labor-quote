import { describe, expect, it } from 'vitest';
import { createBlankQuote, DEFAULT_STANDARDS } from '../data/defaultStandards';
import { SAMPLE_QUOTES } from '../data/sampleQuotes';
import {
  buildWhatIfScenario,
  calculateQuote,
  getDepartmentById,
  learningCurveFactor,
} from './quoteEngine';

describe('quoteEngine', () => {
  it('handles blank zero-input quotes safely with no NaN or Infinity', () => {
    const blank = createBlankQuote(DEFAULT_STANDARDS, 0);
    blank.boardLength = 0;
    blank.boardWidth = 0;
    blank.panelQty = 0;
    blank.qtyTiers = [{ id: 't0', quoteQty: 0, kitQty: 0 }];

    const res = calculateQuote(blank, DEFAULT_STANDARDS);
    expect(res.boardAreaMm2).toBe(0);
    expect(res.maxBoardsPerWashBasket).toBe(0);
    expect(Number.isFinite(res.controlTier.totalBurdenedLaborPerUnit)).toBe(true);
    expect(Number.isFinite(res.tiers[0].totalBurdenedLaborPerUnit)).toBe(true);
    expect(Number.isFinite(res.nre.nrePrice)).toBe(true);
    for (const d of res.tiers[0].departments) {
      expect(Number.isNaN(d.secPerUnit)).toBe(false);
      expect(Number.isFinite(d.costPerUnit)).toBe(true);
    }
  });

  it('Fix #1: smtPrint uses # of sides, NOT SMT complexity', () => {
    const q1 = createBlankQuote(DEFAULT_STANDARDS, 0);
    q1.panelQty = 4;
    q1.smt.machineBuild = true;
    q1.smt.sides = 1;
    q1.smt.complexity = 5; // Should NOT double stencil print!
    q1.ipcClass = 2;

    const q2 = structuredClone(q1);
    q2.smt.sides = 2;
    q2.smt.complexity = 1;

    const r1 = calculateQuote(q1, DEFAULT_STANDARDS);
    const r2 = calculateQuote(q2, DEFAULT_STANDARDS);

    expect(getDepartmentById(r1.controlTier, 'smtPrint')?.secPerUnit).toBeCloseTo(5, 4); // 20 / 4
    expect(getDepartmentById(r2.controlTier, 'smtPrint')?.secPerUnit).toBeCloseTo(10, 4); // 40 / 4
  });

  it('Fix #2: testProgCostPerUnit sums test dollar costs for the matching tier', () => {
    const q = structuredClone(SAMPLE_QUOTES[0]);
    const res = calculateQuote(q, DEFAULT_STANDARDS);

    for (const tier of res.tiers) {
      const tp = getDepartmentById(tier, 'testProg')!.costPerUnit;
      const t = getDepartmentById(tier, 'test')!.costPerUnit;
      const fp = getDepartmentById(tier, 'flyingProbe')!.costPerUnit;
      expect(tier.testProgCostPerUnit).toBeCloseTo(tp + t + fp, 6);
      expect(tier.testProgCostPerUnit).toBeGreaterThan(0);
    }
  });

  it('Fix #3: stockroom and ss apply consistent traceability across Control and volume tiers', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 0);
    q.totalCodes = 100;
    q.traceabilityLevel = 3; // stockroom = 3.0, ssWaveCc = 1.1
    q.waveSs.selectiveSolder = true;
    q.waveSs.ssParts = 10;
    q.waveSs.ssPinsToSolder = 40;
    q.waveSs.ssSides = 1;
    q.qtyTiers = [{ id: 't1', quoteQty: 1, kitQty: 1 }];

    const res = calculateQuote(q, DEFAULT_STANDARDS);
    const ctrlStock = getDepartmentById(res.controlTier, 'stockroom')!;
    const tierStock = getDepartmentById(res.tiers[0], 'stockroom')!;
    expect(ctrlStock.traceFactor).toBe(3);
    expect(tierStock.traceFactor).toBe(3);
    expect(ctrlStock.secPerUnit).toBeCloseTo(tierStock.secPerUnit, 5);

    const ctrlSs = getDepartmentById(res.controlTier, 'ss')!;
    const tierSs = getDepartmentById(res.tiers[0], 'ss')!;
    expect(ctrlSs.traceFactor).toBe(1.1);
    expect(tierSs.traceFactor).toBe(1.1);
    expect(ctrlSs.secPerUnit).toBeCloseTo(tierSs.secPerUnit, 5);
  });

  it('Fix #4: Mechanical builder rolls up multi-level run + amortized setup minutes', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 0);
    q.ipcClass = 2;
    q.overrides.globalLearningCurve = 1.0; // isolate math
    q.qtyTiers = [{ id: 't1', quoteQty: 10, kitQty: 10 }];
    q.mechanical.enabled = true;
    q.mechanical.levels = [
      {
        id: 'l1',
        name: 'Sub A',
        description: '',
        qtyPerTopAssembly: 2,
        items: [
          {
            id: 'i1',
            station: 'S1',
            description: 'Custom op',
            category: 'Hardware & Fasteners',
            operationId: null,
            operationName: 'Custom',
            setupMinutesOverride: 10, // 10 min lot setup -> 1 min/unit at kit 10
            runMinutesOverride: 1.5, // 1.5 * 4 * 1.3 (complexity 2) = 7.8 min/sub * 2 subs = 15.6 min/top
            quantity: 4,
            complexity: 2,
          },
        ],
      },
    ];

    const res = calculateQuote(q, DEFAULT_STANDARDS);
    expect(res.mechanicalTotalRunMinPerTopUnit).toBeCloseTo(15.6, 4);
    expect(res.mechanicalTotalSetupMinPerTopLot).toBeCloseTo(10, 4);
    const mechDept = getDepartmentById(res.tiers[0], 'mech')!;
    expect(mechDept.secPerUnit).toBeCloseTo((15.6 + 1.0) * 60, 4);
  });

  it('detects panel-divisibility warning accurately', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 0);
    q.panelQty = 4;
    q.qtyTiers = [
      { id: 't1', quoteQty: 100, kitQty: 100 },
      { id: 't2', quoteQty: 102, kitQty: 102 },
    ];
    const res = calculateQuote(q, DEFAULT_STANDARDS);
    expect(res.tiers[0].panelDivisibleWarning).toBe(false);
    expect(res.tiers[1].panelDivisibleWarning).toBe(true);
  });

  it('computes Wright learning curve correctly', () => {
    expect(learningCurveFactor(0.9, 1)).toBeCloseTo(1, 6);
    expect(learningCurveFactor(0.9, 2)).toBeCloseTo(0.9, 6);
    expect(learningCurveFactor(0.9, 4)).toBeCloseTo(0.81, 6);
  });

  it('calculates conformal coating, wash baskets, NRE stencil auto-price, OH, and markup', () => {
    const q = structuredClone(SAMPLE_QUOTES[0]);
    q.finalAssembly.conformalCoating = true;
    q.finalAssembly.coatingMaterial = 'ER'; // 3x
    q.finalAssembly.coatingSides = 1;
    q.finalAssembly.maskedAreas = 4;
    q.nre.includeFpCadGen = true;
    q.nre.includeFpSetup = true;
    q.nre.toolingItems = [
      { id: 's1', description: 'Nano Stencil', qty: 2, costPer: 0, isStencil: true, stencilType: 'Nano' },
    ];

    const res = calculateQuote(q, DEFAULT_STANDARDS);
    expect(res.maxBoardsPerWashBasket).toBeGreaterThan(0);
    expect(getDepartmentById(res.tiers[0], 'conformalCoating')!.secPerUnit).toBeGreaterThan(0);
    // 2 Nano stencils @ $450 = $900
    expect(res.nre.toolingCost).toBeCloseTo(900, 2);
    // FP CAD Gen: (28800 + 180*60)/3600 * 60 = 11 * 60 = 660
    expect(res.nre.fpCadGenCost).toBeCloseTo(660, 2);
    // FP Debug: (180*300)/3600 * 60 = 15 * 60 = 900
    expect(res.nre.fpDebugCost).toBeCloseTo(900, 2);
    expect(res.nre.nrePrice).toBeCloseTo(res.nre.totalNreBeforeMarkup * 1.1, 4);
  });

  it('applies per-quote base time, department, and global difficulty overrides', () => {
    const base = structuredClone(SAMPLE_QUOTES[0]);
    const rBase = calculateQuote(base, DEFAULT_STANDARDS);

    const ov = structuredClone(base);
    ov.overrides.globalDifficultyFactor = 1.2;
    ov.overrides.departments.smt = { hourlyRate: 90, timeMultiplier: 1.1 };
    ov.overrides.baseTimes.labelSec = 30; // double from 15

    const rOv = calculateQuote(ov, DEFAULT_STANDARDS);
    expect(rOv.overrideCount).toBe(4);
    expect(getDepartmentById(rOv.controlTier, 'labels')!.secPerUnit).toBeCloseTo(
      getDepartmentById(rBase.controlTier, 'labels')!.secPerUnit * 2 * 1.2,
      4
    );
    const smtBase = getDepartmentById(rBase.controlTier, 'smt')!;
    const smtOv = getDepartmentById(rOv.controlTier, 'smt')!;
    expect(smtOv.isOverridden).toBe(true);
    expect(smtOv.hourlyRate).toBe(90);
    expect(smtOv.secPerUnit).toBeCloseTo(smtBase.secPerUnit * 1.1 * 1.2, 4);
  });

  it('builds What-If scenarios showing higher cost for IPC-3 than IPC-2', () => {
    const q = structuredClone(SAMPLE_QUOTES[0]);
    const ipc2 = buildWhatIfScenario(q, DEFAULT_STANDARDS, { label: 'IPC-2', ipcClass: 2 });
    const ipc3 = buildWhatIfScenario(q, DEFAULT_STANDARDS, { label: 'IPC-3', ipcClass: 3 });
    expect(ipc3.tiers[0].totalBurdenedLaborPerUnit).toBeGreaterThan(
      ipc2.tiers[0].totalBurdenedLaborPerUnit
    );
  });
});

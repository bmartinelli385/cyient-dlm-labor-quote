import { describe, expect, it } from 'vitest';
import { createBlankQuote, DEFAULT_STANDARDS } from '../data/defaultStandards';
import { SAMPLE_QUOTES } from '../data/sampleQuotes';
import { mergeStandards } from '../services/dataService';
import type { ProcessStandards } from '../types/quote';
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

  it('supports Wright-DeJong floor, Crawford unit curve, and plateauQty cap', () => {
    const dejong = { model: 'wright-dejong' as const, incompressibilityFactor: 0.5, plateauQty: 1000 };
    const wright = { model: 'wright' as const, incompressibilityFactor: 0, plateauQty: 0 };
    const crawford = { model: 'crawford' as const, incompressibilityFactor: 0.5, plateauQty: 1000 };

    const dj1 = learningCurveFactor(0.85, 1, dejong);
    const dj100 = learningCurveFactor(0.85, 100, dejong);
    const dj1000 = learningCurveFactor(0.85, 1000, dejong);
    const dj5000 = learningCurveFactor(0.85, 5000, dejong);
    const wr100 = learningCurveFactor(0.85, 100, wright);
    const cr100 = learningCurveFactor(0.85, 100, crawford);

    expect(dj1).toBe(1);
    expect(dj100).toBeLessThan(dj1);
    expect(dj100).toBeGreaterThan(0.5);
    expect(dj100).toBeGreaterThan(wr100);
    expect(dj1000).toBeGreaterThan(0.5);
    expect(dj5000).toBeCloseTo(dj1000, 10); // plateau cap at 1000
    expect(cr100).toBeGreaterThan(wr100); // Crawford cum avg w/ floor is more conservative than pure Wright
  });

  it('applies per-department industry slopes when globalLearningCurve is null', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 0);
    q.overrides.globalLearningCurve = null;
    q.smt.machineBuild = true;
    q.smt.parts = 100;
    q.qtyTiers = [
      { id: 't1', quoteQty: 1, kitQty: 1 },
      { id: 't2', quoteQty: 100, kitQty: 100 },
    ];

    const res = calculateQuote(q, DEFAULT_STANDARDS);
    expect(getDepartmentById(res.tiers[1], 'mech')!.learningCurve).toBe(0.85);
    expect(getDepartmentById(res.tiers[1], 'stockroom')!.learningCurve).toBe(0.92);
    // SMT placement is machine-paced (applyLearningCurve = false), so secPerUnit stays flat
    expect(getDepartmentById(res.tiers[1], 'smt')!.secPerUnit).toBeCloseTo(
      getDepartmentById(res.tiers[0], 'smt')!.secPerUnit,
      6
    );
  });

  it('falls back effectiveKitQty to Order Qty when kitQty is 0 and warns on panel divisibility for both', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 0);
    q.panelQty = 4;
    q.smt.machineBuild = true;
    q.smt.parts = 200;
    q.qtyTiers = [
      { id: 't1', quoteQty: 400, kitQty: 0 }, // blank kit -> effective 400 (1 kit), divisible by 4
      { id: 't2', quoteQty: 400, kitQty: 102 }, // order divisible by 4, kit NOT divisible by 4 -> warning
    ];

    const res = calculateQuote(q, DEFAULT_STANDARDS);
    expect(res.tiers[0].effectiveKitQty).toBe(400);
    expect(res.tiers[0].kitCount).toBe(1);
    expect(res.tiers[0].totalBurdenedLaborPerUnit).toBeGreaterThan(0);
    expect(res.tiers[0].panelDivisibleWarning).toBe(false);
    expect(res.tiers[1].panelDivisibleWarning).toBe(true);
  });

  it('migrates legacy 3.8.4-web-1 99% departments to industry slopes while preserving custom rates', () => {
    const legacy = {
      version: '3.8.4-web-1',
      departments: DEFAULT_STANDARDS.departments.map((d) => ({
        ...d,
        hourlyRate: d.id === 'mech' ? 95 : d.hourlyRate,
        defaultLearningCurve: 0.99,
      })),
      difficultyPresets: [
        {
          id: 'normal',
          name: 'Normal (99% LC)',
          description: 'Old preset',
          learningCurve: 0.99,
          globalDifficultyFactor: 1.0,
          builtIn: true,
        },
        {
          id: 'custom_shop',
          name: 'My Custom Preset',
          description: 'Keep me',
          learningCurve: 0.87,
          globalDifficultyFactor: 1.08,
          builtIn: false,
        },
      ],
    } as unknown as Partial<ProcessStandards>;

    const migrated = mergeStandards(legacy);
    expect(migrated.version).toBe('3.8.4-web-2');
    expect(migrated.learningCurve.model).toBe('wright-dejong');
    expect(migrated.learningCurve.incompressibilityFactor).toBe(0.5);
    expect(migrated.learningCurve.plateauQty).toBe(1000);
    const mech = migrated.departments.find((d) => d.id === 'mech')!;
    expect(mech.hourlyRate).toBe(95); // custom rate preserved
    expect(mech.defaultLearningCurve).toBe(0.85); // slope migrated
    const stock = migrated.departments.find((d) => d.id === 'stockroom')!;
    expect(stock.defaultLearningCurve).toBe(0.92);
    expect(migrated.departments.find((d) => d.id === 'conformalCoating')!.applyLearningCurve).toBe(true);
    expect(migrated.difficultyPresets.some((p) => p.id === 'custom_shop')).toBe(true);
    expect(migrated.difficultyPresets.some((p) => p.id === 'legacy-384')).toBe(true);
  });
});

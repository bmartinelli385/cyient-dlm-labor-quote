import { describe, expect, it } from 'vitest';
import { createBlankQuote, DEFAULT_STANDARDS } from '../data/defaultStandards';
import {
  buildFlowFromTypeIds,
  deriveInitialProcessFlowFromQuote,
  duplicateProcessStep,
  insertNewProcessStepAt,
  PROCESS_STEP_CATALOG,
  reorderProcessSteps,
  suggestStepTypesFromBom,
} from '../data/processCatalog';
import { SAMPLE_QUOTES } from '../data/sampleQuotes';
import type { BomSummary } from '../types/quote';
import { buildProcessWhatIfScenario, calculateProcessFlowQuote } from './processFlowEngine';
import { calculateQuote } from './quoteEngine';

describe('processFlowEngine', () => {
  it('computes finite, non-NaN values for all 31 catalog step types plus custom', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 1);
    q.totalCodes = 40;
    q.totalRails = 4;
    q.totalRouteTabs = 6;
    q.smt = {
      ...q.smt,
      machineBuild: true,
      codes: 25,
      parts: 150,
      sides: 2,
      xrayParts: 4,
      handSolder: true,
      handSolderParts: 6,
    };
    q.thruHole = {
      ...q.thruHole,
      bwAssembly: true,
      bwCodes: 8,
      bwComponents: 14,
      preppedPartsKitting: true,
      preppedCodes: 5,
      preppedPartsPer: 10,
      preppedMilSpecPartsPer: 4,
    };
    q.waveSs = {
      ...q.waveSs,
      wave: true,
      selectiveSolder: true,
      ssParts: 3,
      ssPinsToSolder: 24,
    };
    q.wash = {
      ...q.wash,
      machineWash: true,
      manualWash: true,
      additionalManualSec: 30,
    };
    q.aw = {
      ...q.aw,
      enabled: true,
      installParts: 5,
      trimTouchUpParts: 4,
      handSolderParts: 2,
    };
    q.finalAssembly = {
      ...q.finalAssembly,
      conformalCoating: true,
      labels: 3,
      packOut: true,
    };
    q.test = {
      ...q.test,
      enabled: true,
      totalTestTimeMin: 4,
      ictTimeMin: 1.5,
      fctTimeMin: 2.5,
      flyingProbe: true,
      fpNets: 180,
      programming: true,
      programTimeMin: 1.2,
    };
    q.processFlow = [
      ...buildFlowFromTypeIds(PROCESS_STEP_CATALOG.map((item) => item.typeId)),
      ...buildFlowFromTypeIds(['custom']),
    ];

    const res = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    expect(res.activeStepCount).toBe(32);
    expect(res.laborStepCount).toBe(32);
    expect(res.tiers.length).toBeGreaterThan(0);

    for (const tier of res.tiers) {
      expect(Number.isFinite(tier.vaSecPerUnit)).toBe(true);
      expect(Number.isFinite(tier.nvaSecPerUnit)).toBe(true);
      expect(Number.isFinite(tier.stdLaborHrsPerUnit)).toBe(true);
      expect(Number.isFinite(tier.testProgHrsPerUnit)).toBe(true);
      expect(Number.isFinite(tier.totalBurdenedLaborPerUnit)).toBe(true);
      expect(Number.isFinite(tier.vaPct)).toBe(true);
      for (const st of tier.steps) {
        expect(Number.isFinite(st.secPerUnit)).toBe(true);
        expect(Number.isFinite(st.directCostPerUnit)).toBe(true);
        expect(Number.isFinite(st.burdenedCostPerUnit)).toBe(true);
      }
    }
  });

  it('excludes applyLabor=false steps from labor totals while keeping activeStepCount', () => {
    const q = structuredClone(SAMPLE_QUOTES[0]);
    const baseline = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const baseTier = baseline.tiers.find((t) => t.quoteQty > 0)!;

    const smtIdx = q.processFlow.findIndex((s) => s.typeId === 'smt');
    expect(smtIdx).toBeGreaterThanOrEqual(0);
    q.processFlow[smtIdx].applyLabor = false;

    const after = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const afterTier = after.tiers.find((t) => t.quoteQty > 0)!;
    const smtAfter = afterTier.steps.find((s) => s.typeId === 'smt')!;

    expect(after.activeStepCount).toBe(baseline.activeStepCount);
    expect(after.laborStepCount).toBe(baseline.laborStepCount - 1);
    expect(smtAfter.secPerUnit).toBe(0);
    expect(smtAfter.directCostPerUnit).toBe(0);
    expect(afterTier.totalBurdenedLaborPerUnit).toBeLessThan(baseTier.totalBurdenedLaborPerUnit);
  });

  it('keeps VA + NVA subtotals equal to total direct/burdened labor and matches vaPct', () => {
    const q = structuredClone(SAMPLE_QUOTES[0]);
    const res = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const tier = res.tiers.find((t) => t.quoteQty > 0)!;

    const totalSec = tier.vaSecPerUnit + tier.nvaSecPerUnit;
    const totalHrs = tier.stdLaborHrsPerUnit + tier.testProgHrsPerUnit;
    const totalDirect = tier.stdLaborCostPerUnit + tier.testProgCostPerUnit;

    expect(tier.vaHrsPerUnit + tier.nvaHrsPerUnit).toBeCloseTo(totalHrs, 6);
    expect(tier.vaDirectCostPerUnit + tier.nvaDirectCostPerUnit).toBeCloseTo(totalDirect, 4);
    expect(tier.vaBurdenedCostPerUnit + tier.nvaBurdenedCostPerUnit).toBeCloseTo(
      tier.totalBurdenedLaborPerUnit,
      4
    );
    expect(tier.vaPct).toBeCloseTo((tier.vaSecPerUnit / totalSec) * 100, 4);
  });

  it('splits ICT and FCT without double counting total test time and populates SMT subDetails', () => {
    const q = structuredClone(SAMPLE_QUOTES[0]);
    q.test.enabled = true;
    q.test.ictTimeMin = 1.5;
    q.test.fctTimeMin = 2.5;
    q.test.totalTestTimeMin = 99; // should not double count when ICT/FCT present

    const legacy = calculateQuote(
      { ...q, test: { ...q.test, totalTestTimeMin: 4.0 } },
      DEFAULT_STANDARDS
    );
    const flowRes = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const flowTier = flowRes.tiers.find((t) => t.quoteQty > 0)!;
    const legacyTier = legacy.tiers.find((t) => t.quoteQty > 0)!;

    const ict = flowTier.steps.find((s) => s.typeId === 'test_ict');
    const fct = flowTier.steps.find((s) => s.typeId === 'test_fct');
    const legacyTestDept = legacyTier.departments.find((d) => d.id === 'test');
    const smt = flowTier.steps.find((s) => s.typeId === 'smt');

    if (ict && fct && legacyTestDept) {
      expect(ict.secPerUnit + fct.secPerUnit).toBeCloseTo(legacyTestDept.secPerUnit, 3);
    }
    expect(smt?.subDetails?.length).toBeGreaterThan(0);
  });

  it('distinguishes router vs vscore depanel and machine vs manual wash', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 2);
    q.totalRouteTabs = 8;
    q.totalRails = 2;
    q.boardLength = 100;
    q.boardWidth = 80;
    q.wash.machineWash = true;
    q.wash.manualWash = true;
    q.wash.additionalManualSec = 45;
    q.processFlow = buildFlowFromTypeIds([
      'depanel_router',
      'depanel_vscore',
      'wash_machine',
      'wash_manual',
    ]);

    const res = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const tier = res.tiers.find((t) => t.quoteQty > 0)!;
    const router = tier.steps.find((s) => s.typeId === 'depanel_router')!;
    const vscore = tier.steps.find((s) => s.typeId === 'depanel_vscore')!;
    const washMach = tier.steps.find((s) => s.typeId === 'wash_machine')!;
    const washMan = tier.steps.find((s) => s.typeId === 'wash_manual')!;

    expect(router.secPerUnit).toBeGreaterThan(0);
    expect(vscore.secPerUnit).toBeGreaterThan(0);
    expect(washMach.secPerUnit).toBeGreaterThan(0);
    expect(washMan.secPerUnit).toBeGreaterThan(0);
  });

  it('suggests process steps from BOM summary and derives initial flow for legacy quotes', () => {
    const summary: BomSummary = {
      totalLines: 10,
      activeCodes: 10,
      smdCodes: 5,
      smdParts: 50,
      xrayParts: 2,
      finePitchParts: 2,
      handSolderSmtParts: 0,
      thCodes: 2,
      thParts: 4,
      bwCodes: 1,
      bwParts: 2,
      ssCodes: 1,
      ssParts: 1,
      ssPins: 6,
      awCodes: 1,
      awParts: 1,
      milSpecPrepParts: 0,
      mechCodes: 1,
      mechParts: 1,
      chemicalCodes: 1,
      chemicalArLines: 1,
      cableCodes: 0,
      cableParts: 0,
      pcbCodes: 1,
      labelPackCodes: 1,
      labelPackParts: 2,
      dnpCodes: 0,
      suggestedComplexity: 3,
      suggestedMechanicalItems: [],
      lowConfidenceCount: 0,
    };
    const suggested = suggestStepTypesFromBom(summary);
    expect(suggested).toContain('smt');
    expect(suggested).toContain('smt_kit');
    expect(suggested).toContain('th_insertion_bw');
    expect(suggested).toContain('wave');
    expect(suggested).toContain('selective_solder');
    expect(suggested).toContain('after_wave');
    expect(suggested).toContain('mech_assembly');
    expect(suggested).toContain('labeling');

    const derived = deriveInitialProcessFlowFromQuote({
      smt: { ...createBlankQuote(DEFAULT_STANDARDS, 0).smt, machineBuild: true, codes: 10, parts: 40 },
      finalAssembly: { ...createBlankQuote(DEFAULT_STANDARDS, 0).finalAssembly, packOut: true, labels: 2 },
    });
    expect(derived.some((s) => s.typeId === 'smt')).toBe(true);
    expect(derived.some((s) => s.typeId === 'packaging')).toBe(true);
  });

  it('reorders steps cleanly with before/after semantics and renumbers OP numbers', () => {
    const initial = buildFlowFromTypeIds(['recv_cots', 'smt', 'th_insertion_bw', 'selective_solder']);
    // Move selective_solder (3) before smt (1)
    const movedBack = reorderProcessSteps(initial, 3, 1, 'before');
    expect(movedBack.map((s) => s.typeId)).toEqual([
      'recv_cots',
      'selective_solder',
      'smt',
      'th_insertion_bw',
    ]);
    expect(movedBack.map((s) => s.opNumber)).toEqual([10, 20, 30, 40]);

    // Move recv_cots (0) after th_insertion_bw (3)
    const movedFwd = reorderProcessSteps(movedBack, 0, 3, 'after');
    expect(movedFwd.map((s) => s.typeId)).toEqual([
      'selective_solder',
      'smt',
      'th_insertion_bw',
      'recv_cots',
    ]);
    expect(movedFwd.map((s) => s.opNumber)).toEqual([10, 20, 30, 40]);

    // No-op drops return same reference
    expect(reorderProcessSteps(initial, 1, 1, 'before')).toBe(initial);
    expect(reorderProcessSteps(initial, 1, 0, 'after')).toBe(initial);
    expect(reorderProcessSteps(initial, -1, 2, 'before')).toBe(initial);
  });

  it('supports interleaved TH -> Selective Solder -> TH #2 -> Selective Solder #2 with independent engineParams', () => {
    const q = createBlankQuote(DEFAULT_STANDARDS, 5);
    q.thruHole = {
      ...q.thruHole,
      bwAssembly: true,
      bwCodes: 6,
      bwComponents: 10,
      bwComplexity: 2,
    };
    q.waveSs = {
      ...q.waveSs,
      selectiveSolder: true,
      ssSides: 1,
      ssParts: 4,
      ssPinsToSolder: 16,
      ssComplexity: 2,
    };
    q.processFlow = buildFlowFromTypeIds(['th_insertion_bw', 'selective_solder']);

    // Duplicate TH then Selective Solder, then interleave as TH #1 -> SS #1 -> TH #2 -> SS #2
    const thDup = duplicateProcessStep(q.processFlow, q.processFlow[0].id, q)!;
    const ss1 = thDup.nextFlow.find((s) => s.typeId === 'selective_solder')!;
    const ssDup = duplicateProcessStep(thDup.nextFlow, ss1.id, q)!;
    // Current order: TH1 (0), TH2 (1), SS1 (2), SS2 (3) -> move SS1 (2) before TH2 (1)
    q.processFlow = reorderProcessSteps(ssDup.nextFlow, 2, 1, 'before');

    expect(q.processFlow.map((s) => s.label)).toEqual([
      'TH-Insertion (B/W)',
      'Selective Solder',
      'TH-Insertion (B/W) #2',
      'Selective Solder #2',
    ]);
    expect(q.processFlow.map((s) => s.opNumber)).toEqual([10, 20, 30, 40]);

    // Parity right after duplication
    const parityCalc = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const pTier = parityCalc.tiers[0];
    expect(pTier.steps[0].secPerUnit).toBeCloseTo(pTier.steps[2].secPerUnit, 6);
    expect(pTier.steps[1].secPerUnit).toBeCloseTo(pTier.steps[3].secPerUnit, 6);
    expect(pTier.vaSecPerUnit).toBeCloseTo(
      pTier.steps[0].secPerUnit +
        pTier.steps[1].secPerUnit +
        pTier.steps[2].secPerUnit +
        pTier.steps[3].secPerUnit,
      4
    );

    // Edit Pass 2 independently — Pass 1 must remain untouched
    const th1Before = pTier.steps[0].secPerUnit;
    const ss1Before = pTier.steps[1].secPerUnit;
    q.processFlow[2].engineParams = {
      ...q.processFlow[2].engineParams,
      bwComponents: 25,
    };
    q.processFlow[3].engineParams = {
      ...q.processFlow[3].engineParams,
      ssParts: 12,
      ssPinsToSolder: 60,
    };

    const editedCalc = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const eTier = editedCalc.tiers[0];
    expect(eTier.steps[0].secPerUnit).toBeCloseTo(th1Before, 6);
    expect(eTier.steps[1].secPerUnit).toBeCloseTo(ss1Before, 6);
    expect(eTier.steps[2].secPerUnit).toBeGreaterThan(th1Before);
    expect(eTier.steps[3].secPerUnit).toBeGreaterThan(ss1Before);

    // Edit quote-level Pass 1 — Pass 2 must remain untouched
    const th2Before = eTier.steps[2].secPerUnit;
    const ss2Before = eTier.steps[3].secPerUnit;
    q.thruHole.bwComponents = 3;
    q.waveSs.ssPinsToSolder = 4;

    const quoteEditedCalc = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const qTier = quoteEditedCalc.tiers[0];
    expect(qTier.steps[0].secPerUnit).toBeLessThan(th1Before);
    expect(qTier.steps[1].secPerUnit).toBeLessThan(ss1Before);
    expect(qTier.steps[2].secPerUnit).toBeCloseTo(th2Before, 6);
    expect(qTier.steps[3].secPerUnit).toBeCloseTo(ss2Before, 6);
  });

  it('supports independent duplicated SMT, after-wave, comp prep, inventory/smt_kit, and mech level scope', () => {
    const q = structuredClone(SAMPLE_QUOTES[0]);
    q.processFlow = buildFlowFromTypeIds([
      'inventory',
      'smt_kit',
      'comp_prep',
      'smt',
      'after_wave',
      'mech_assembly',
    ]);

    const invDup = duplicateProcessStep(q.processFlow, q.processFlow[0].id, q)!;
    invDup.duplicatedStep.codeCountOverride = 5;
    let flow = invDup.nextFlow.map((s) =>
      s.id === invDup.duplicatedStep.id ? invDup.duplicatedStep : s
    );

    const smtKitStep = flow.find((s) => s.typeId === 'smt_kit')!;
    const smtKitIns = insertNewProcessStepAt(flow, 'smt_kit', flow.length, q);
    flow = smtKitIns.nextFlow.map((s) =>
      s.id === smtKitIns.insertedStep.id ? { ...s, codeCountOverride: 3 } : s
    );
    expect(smtKitStep).toBeDefined();

    const smtStep = flow.find((s) => s.typeId === 'smt')!;
    const smtDup = duplicateProcessStep(flow, smtStep.id, q)!;
    flow = smtDup.nextFlow.map((s) =>
      s.id === smtDup.duplicatedStep.id
        ? { ...s, engineParams: { ...s.engineParams, smtParts: 20, smtCodes: 4 } }
        : s
    );

    const awStep = flow.find((s) => s.typeId === 'after_wave')!;
    const awDup = duplicateProcessStep(flow, awStep.id, q)!;
    flow = awDup.nextFlow.map((s) =>
      s.id === awDup.duplicatedStep.id
        ? { ...s, engineParams: { ...s.engineParams, awInstallParts: 15 } }
        : s
    );

    const prepStep = flow.find((s) => s.typeId === 'comp_prep')!;
    const prepDup = duplicateProcessStep(flow, prepStep.id, q)!;
    flow = prepDup.nextFlow.map((s) =>
      s.id === prepDup.duplicatedStep.id
        ? { ...s, engineParams: { ...s.engineParams, preppedPartsPer: 20 } }
        : s
    );

    const mechLevelId = q.mechanical.levels[0]?.id;
    const mechStep = flow.find((s) => s.typeId === 'mech_assembly')!;
    const mechDup = duplicateProcessStep(flow, mechStep.id, q)!;
    flow = mechDup.nextFlow.map((s) =>
      s.id === mechDup.duplicatedStep.id && mechLevelId
        ? { ...s, engineParams: { mechLevelId } }
        : s
    );

    q.processFlow = flow;
    const res = calculateProcessFlowQuote(q, DEFAULT_STANDARDS);
    const tier = res.tiers.find((t) => t.quoteQty > 0)!;

    const smt2 = tier.steps.find((s) => s.stepId === smtDup.duplicatedStep.id)!;
    const smt1 = tier.steps.find((s) => s.stepId === smtStep.id)!;
    expect(smt2.subDetails?.length).toBeGreaterThan(0);
    expect(smt2.secPerUnit).not.toBeCloseTo(smt1.secPerUnit, 2);

    const inv2 = tier.steps.find((s) => s.stepId === invDup.duplicatedStep.id)!;
    expect(inv2.secPerUnit).toBeGreaterThan(0);

    const smtKit2 = tier.steps.find((s) => s.stepId === smtKitIns.insertedStep.id)!;
    expect(smtKit2.secPerUnit).toBeGreaterThan(0);

    // Ensure buildProcessWhatIfScenario shifts complexity on independent engineParams too
    const harder = buildProcessWhatIfScenario(q, DEFAULT_STANDARDS, {
      label: 'Harder',
      complexityShift: 1,
    });
    const hardSmt2 = harder.tiers
      .find((t) => t.quoteQty > 0)!
      .steps.find((s) => s.stepId === smtDup.duplicatedStep.id)!;
    expect(hardSmt2.secPerUnit).toBeGreaterThanOrEqual(smt2.secPerUnit);
  });
});

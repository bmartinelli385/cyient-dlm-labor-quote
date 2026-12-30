import { describe, expect, it } from 'vitest';
import { createBlankQuote, DEFAULT_STANDARDS } from '../data/defaultStandards';
import {
  buildFlowFromTypeIds,
  deriveInitialProcessFlowFromQuote,
  PROCESS_STEP_CATALOG,
  suggestStepTypesFromBom,
} from '../data/processCatalog';
import { SAMPLE_QUOTES } from '../data/sampleQuotes';
import type { BomSummary } from '../types/quote';
import { calculateProcessFlowQuote } from './processFlowEngine';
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
});

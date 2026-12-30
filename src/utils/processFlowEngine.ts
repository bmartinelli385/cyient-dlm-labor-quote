import { getProcessCatalogDef } from '../data/processCatalog';
import type {
  DepartmentId,
  ProcessFlowCalculationResult,
  ProcessStandards,
  ProcessStepInstance,
  ProcessStepSubDetail,
  ProcessStepTierResult,
  ProcessTierCalculationResult,
  QtyTierResult,
  QuoteRecord,
  TierDepartmentResult,
} from '../types/quote';
import {
  calculateQuote,
  getEffectiveBaseTimes,
  learningCurveFactor,
  safeDiv,
  type WhatIfScenarioSpec,
} from './quoteEngine';

function getStepEffectiveFactors(
  step: ProcessStepInstance,
  quote: QuoteRecord,
  standards: ProcessStandards,
  effectiveKit: number,
  defaultRate?: number,
  defaultLc?: number
): {
  hourlyRate: number;
  lc: number;
  lcFac: number;
  ipcFac: number;
  traceFac: number;
  timeMult: number;
  globalDiff: number;
} {
  const def = getProcessCatalogDef(step.typeId);
  const ipcRow = standards.ipcMatrix[quote.ipcClass] ?? standards.ipcMatrix[2];
  const traceRow =
    standards.traceabilityMatrix[quote.traceabilityLevel] ?? standards.traceabilityMatrix[0];

  const hourlyRate = step.hourlyRateOverride ?? defaultRate ?? def.defaultRate;
  const lc =
    step.learningCurveOverride ??
    quote.overrides.globalLearningCurve ??
    defaultLc ??
    def.defaultLearningCurve;

  const lcFac =
    step.applyLearningCurve && effectiveKit > 0
      ? learningCurveFactor(lc, effectiveKit, standards.learningCurve)
      : 1;
  const ipcFac = step.applyIpc ? (ipcRow[def.ipcKey] ?? 1) : 1;
  const traceFac = step.applyTraceability ? (traceRow[def.traceKey] ?? 1) : 1;
  const timeMult =
    Number.isFinite(step.timeMultiplier) && step.timeMultiplier > 0 ? step.timeMultiplier : 1;
  const globalDiff =
    Number.isFinite(quote.overrides.globalDifficultyFactor) &&
    quote.overrides.globalDifficultyFactor > 0
      ? quote.overrides.globalDifficultyFactor
      : 1;

  return { hourlyRate, lc, lcFac, ipcFac, traceFac, timeMult, globalDiff };
}

function getDept(tier: QtyTierResult, id: DepartmentId): TierDepartmentResult | undefined {
  return tier.departments.find((d) => d.id === id);
}

function scaleFromDept(
  dept: TierDepartmentResult | undefined,
  step: ProcessStepInstance,
  effectiveKit: number,
  standards: ProcessStandards,
  deptAppliesLc: boolean
): {
  secPerUnit: number;
  hourlyRate: number;
  lc: number;
  ipcFactor: number;
  traceFactor: number;
  directCostPerUnit: number;
} {
  if (!dept) {
    return {
      secPerUnit: 0,
      hourlyRate: step.hourlyRateOverride ?? getProcessCatalogDef(step.typeId).defaultRate,
      lc: step.learningCurveOverride ?? getProcessCatalogDef(step.typeId).defaultLearningCurve,
      ipcFactor: 1,
      traceFactor: 1,
      directCostPerUnit: 0,
    };
  }
  const timeMult =
    Number.isFinite(step.timeMultiplier) && step.timeMultiplier > 0 ? step.timeMultiplier : 1;
  const hourlyRate = step.hourlyRateOverride ?? dept.hourlyRate;
  const lc = step.learningCurveOverride ?? dept.learningCurve;

  let sec = dept.secPerUnit * timeMult;

  if (step.learningCurveOverride !== null && deptAppliesLc && effectiveKit > 0) {
    const oldFac = learningCurveFactor(dept.learningCurve, effectiveKit, standards.learningCurve);
    const newFac = learningCurveFactor(step.learningCurveOverride, effectiveKit, standards.learningCurve);
    if (oldFac > 0) {
      sec = sec * (newFac / oldFac);
    }
  }
  if (!step.applyLearningCurve && deptAppliesLc && effectiveKit > 0) {
    const oldFac = learningCurveFactor(dept.learningCurve, effectiveKit, standards.learningCurve);
    if (oldFac > 0) {
      sec = sec / oldFac;
    }
  }

  return {
    secPerUnit: Number.isFinite(sec) && sec > 0 ? sec : 0,
    hourlyRate,
    lc,
    ipcFactor: dept.ipcFactor,
    traceFactor: dept.traceFactor,
    directCostPerUnit: (sec / 3600) * hourlyRate,
  };
}

function computeSingleStepForTier(
  step: ProcessStepInstance,
  tier: QtyTierResult,
  quote: QuoteRecord,
  standards: ProcessStandards,
  base: ReturnType<typeof getEffectiveBaseTimes>,
  boardAreaMm2: number,
  maxBoardsPerWashBasket: number,
  bothIctAndFctActive: boolean
): ProcessStepTierResult {
  const mfgOhRate = tier.mfgOhRate;
  const effectiveKit = tier.isControl ? 1 : tier.effectiveKitQty;
  const k = effectiveKit > 0 ? effectiveKit : 1;
  const mechLineCount = quote.mechanical.levels.reduce((sum, l) => sum + l.items.length, 0);

  if (!step.applyLabor) {
    const factors = getStepEffectiveFactors(step, quote, standards, effectiveKit);
    return {
      stepId: step.id,
      typeId: step.typeId,
      opNumber: step.opNumber,
      label: step.label,
      stage: step.stage,
      category: step.category,
      applyLabor: false,
      valueClass: step.valueClass,
      calcMode: step.calcMode,
      hourlyRate: factors.hourlyRate,
      learningCurve: factors.lc,
      applyLearningCurve: step.applyLearningCurve,
      ipcFactor: factors.ipcFac,
      traceFactor: factors.traceFac,
      secPerUnit: 0,
      hrsPerUnit: 0,
      directCostPerUnit: 0,
      burdenedCostPerUnit: 0,
    };
  }

  let secPerUnit = 0;
  let hourlyRate = step.hourlyRateOverride ?? getProcessCatalogDef(step.typeId).defaultRate;
  let learningCurve =
    step.learningCurveOverride ??
    quote.overrides.globalLearningCurve ??
    getProcessCatalogDef(step.typeId).defaultLearningCurve;
  let ipcFactor = 1;
  let traceFactor = 1;
  let directCostPerUnit = 0;
  let subDetails: ProcessStepSubDetail[] | undefined;

  const zeroTier = !tier.isControl && tier.effectiveKitQty <= 0;

  if (!zeroTier) {
    if (step.calcMode === 'manual') {
      const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
      const compFac = standards.complexityTables.mechanical[step.complexity] ?? 1;
      const codeCount = step.codeCountOverride ?? 0;
      const setupSec = safeDiv(step.setupMinPerLot * 60 + codeCount * step.perCodeSec, k);
      const runSec = step.runSecPerUnit * compFac;
      secPerUnit = (setupSec + runSec) * f.lcFac * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
      hourlyRate = f.hourlyRate;
      learningCurve = f.lc;
      ipcFactor = f.ipcFac;
      traceFactor = f.traceFac;
      directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
    } else {
      // Engine mode — reuses existing Rev 3.8.4 + Industry LC engine departments
      const stdDeptMap = new Map(standards.departments.map((d) => [d.id, d]));
      const fromDept = (deptId: DepartmentId) =>
        scaleFromDept(
          getDept(tier, deptId),
          step,
          effectiveKit,
          standards,
          Boolean(stdDeptMap.get(deptId)?.applyLearningCurve)
        );

      switch (step.typeId) {
        case 'inventory': {
          const r = fromDept('stockroom');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'smt_kit': {
          const r = fromDept('smtKit');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'comp_prep': {
          const r = fromDept('prep');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'smt': {
          const smtIds: DepartmentId[] = [
            'smtSetup',
            'smtPrintSetup',
            'smtPrint',
            'smt',
            'spiSetup',
            'aoi',
            'xray',
            'smtHand',
          ];
          subDetails = [];
          let totalSec = 0;
          let totalCost = 0;
          let lastRate = hourlyRate;
          let lastLc = learningCurve;
          let lastIpc = 1;
          let lastTrace = 1;
          for (const id of smtIds) {
            const sub = fromDept(id);
            if (sub.secPerUnit > 0) {
              subDetails.push({
                label: getDept(tier, id)?.label ?? id,
                secPerUnit: sub.secPerUnit,
                costPerUnit: sub.directCostPerUnit,
              });
            }
            totalSec += sub.secPerUnit;
            totalCost += sub.directCostPerUnit;
            if (id === 'smt') {
              lastRate = sub.hourlyRate;
              lastLc = sub.lc;
              lastIpc = sub.ipcFactor;
              lastTrace = sub.traceFactor;
            }
          }
          secPerUnit = totalSec;
          directCostPerUnit = totalCost;
          hourlyRate = lastRate;
          learningCurve = lastLc;
          ipcFactor = lastIpc;
          traceFactor = lastTrace;
          break;
        }
        case 'secondary_ops': {
          const cc = fromDept('conformalCoating');
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const extraSec =
            (safeDiv(step.setupMinPerLot * 60, k) + step.runSecPerUnit) *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          secPerUnit = cc.secPerUnit + extraSec;
          hourlyRate = cc.hourlyRate;
          learningCurve = cc.lc;
          ipcFactor = cc.ipcFactor;
          traceFactor = cc.traceFactor;
          directCostPerUnit = cc.directCostPerUnit + (extraSec / 3600) * f.hourlyRate;
          if (cc.secPerUnit > 0 || extraSec > 0) {
            subDetails = [];
            if (cc.secPerUnit > 0) {
              subDetails.push({
                label: 'Conformal Coating',
                secPerUnit: cc.secPerUnit,
                costPerUnit: cc.directCostPerUnit,
              });
            }
            if (extraSec > 0) {
              subDetails.push({
                label: 'Additional Secondary Op',
                secPerUnit: extraSec,
                costPerUnit: (extraSec / 3600) * f.hourlyRate,
              });
            }
          }
          break;
        }
        case 'th_insertion_bw': {
          const r = fromDept('bw');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'wave': {
          const r = fromDept('wave');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'selective_solder': {
          const r = fromDept('ss');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'after_wave': {
          const r = fromDept('aw');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'labeling': {
          const r = fromDept('labels');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'test_fpt': {
          const r = fromDept('flyingProbe');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'test_programming': {
          const r = fromDept('testProg');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'mech_assembly': {
          const r = fromDept('mech');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'packaging': {
          const r = fromDept('packaging');
          ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          break;
        }
        case 'depanel_router': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          secPerUnit =
            quote.totalRouteTabs *
            base.routeDepanelSec *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'depanel_vscore': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          secPerUnit =
            quote.totalRails *
            base.railDepanelSec *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'wash_machine': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const washComp = standards.complexityTables.wash[quote.wash.complexity] ?? 1;
          const raw =
            (safeDiv(base.washLoadUnloadPerBasketSec, maxBoardsPerWashBasket) +
              safeDiv(base.washSetupSec, k) +
              base.washLoadPerPcbSec) *
            washComp;
          secPerUnit = raw * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'wash_manual': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const raw =
            safeDiv(boardAreaMm2, base.manualWashDivisorMm2) +
            (base.manualWashBaseSec + quote.wash.additionalManualSec) * f.lcFac;
          secPerUnit = raw * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'test_ict': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit, 70, 0.95);
          const testComp = standards.complexityTables.test[quote.test.complexity] ?? 1;
          const explicitIct = quote.test.ictTimeMin ?? 0;
          const explicitFct = quote.test.fctTimeMin ?? 0;
          const mins =
            explicitIct > 0
              ? explicitIct
              : bothIctAndFctActive && explicitFct <= 0
                ? quote.test.totalTestTimeMin * 0.45
                : quote.test.totalTestTimeMin;
          secPerUnit = mins * 60 * testComp * f.lcFac * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'test_fct': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit, 70, 0.95);
          const testComp = standards.complexityTables.test[quote.test.complexity] ?? 1;
          const explicitIct = quote.test.ictTimeMin ?? 0;
          const explicitFct = quote.test.fctTimeMin ?? 0;
          const mins =
            explicitFct > 0
              ? explicitFct
              : bothIctAndFctActive && explicitIct <= 0
                ? quote.test.totalTestTimeMin * 0.55
                : quote.test.totalTestTimeMin;
          secPerUnit = mins * 60 * testComp * f.lcFac * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'recv_cots': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const codes = step.codeCountOverride ?? quote.totalCodes;
          secPerUnit =
            safeDiv(step.setupMinPerLot * 60 + codes * step.perCodeSec, k) *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'recv_drawing': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const codes = step.codeCountOverride ?? (mechLineCount > 0 ? mechLineCount : 0);
          secPerUnit =
            safeDiv(step.setupMinPerLot * 60 + codes * step.perCodeSec, k) *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'th_kit': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const codes = step.codeCountOverride ?? quote.thruHole.bwCodes;
          secPerUnit =
            safeDiv(codes * base.stkKitPerCodeSec, k) *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        case 'mech_kit': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const codes = step.codeCountOverride ?? mechLineCount;
          secPerUnit =
            safeDiv(codes * base.stkKitPerCodeSec, k) *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
        default: {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const compFac = standards.complexityTables.mechanical[step.complexity] ?? 1;
          const codeCount = step.codeCountOverride ?? 0;
          const raw =
            safeDiv(step.setupMinPerLot * 60 + codeCount * step.perCodeSec, k) +
            step.runSecPerUnit * compFac;
          secPerUnit = raw * f.lcFac * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
          hourlyRate = f.hourlyRate;
          learningCurve = f.lc;
          ipcFactor = f.ipcFac;
          traceFactor = f.traceFac;
          directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          break;
        }
      }
    }
  }

  secPerUnit = Number.isFinite(secPerUnit) && secPerUnit > 0 ? secPerUnit : 0;
  directCostPerUnit = Number.isFinite(directCostPerUnit) && directCostPerUnit > 0 ? directCostPerUnit : 0;
  const hrsPerUnit = secPerUnit / 3600;
  const burdenedCostPerUnit = directCostPerUnit * (1 + mfgOhRate);

  return {
    stepId: step.id,
    typeId: step.typeId,
    opNumber: step.opNumber,
    label: step.label,
    stage: step.stage,
    category: step.category,
    applyLabor: true,
    valueClass: step.valueClass,
    calcMode: step.calcMode,
    hourlyRate,
    learningCurve,
    applyLearningCurve: step.applyLearningCurve,
    ipcFactor,
    traceFactor,
    secPerUnit,
    hrsPerUnit,
    directCostPerUnit,
    burdenedCostPerUnit,
    subDetails,
  };
}

function aggregateTier(
  tier: QtyTierResult,
  quote: QuoteRecord,
  standards: ProcessStandards,
  base: ReturnType<typeof getEffectiveBaseTimes>,
  boardAreaMm2: number,
  maxBoardsPerWashBasket: number
): ProcessTierCalculationResult {
  const flow = quote.processFlow ?? [];
  const bothIctAndFctActive =
    flow.some((s) => s.typeId === 'test_ict' && s.applyLabor) &&
    flow.some((s) => s.typeId === 'test_fct' && s.applyLabor);

  const steps = flow.map((step) =>
    computeSingleStepForTier(
      step,
      tier,
      quote,
      standards,
      base,
      boardAreaMm2,
      maxBoardsPerWashBasket,
      bothIctAndFctActive
    )
  );

  let vaSecPerUnit = 0;
  let vaDirectCostPerUnit = 0;
  let nvaSecPerUnit = 0;
  let nvaDirectCostPerUnit = 0;
  let stdLaborSecPerUnit = 0;
  let stdLaborCostPerUnit = 0;
  let testProgSecPerUnit = 0;
  let testProgCostPerUnit = 0;

  for (const s of steps) {
    if (!s.applyLabor) continue;
    if (s.valueClass === 'VA') {
      vaSecPerUnit += s.secPerUnit;
      vaDirectCostPerUnit += s.directCostPerUnit;
    } else {
      nvaSecPerUnit += s.secPerUnit;
      nvaDirectCostPerUnit += s.directCostPerUnit;
    }
    if (s.category === 'test') {
      testProgSecPerUnit += s.secPerUnit;
      testProgCostPerUnit += s.directCostPerUnit;
    } else {
      stdLaborSecPerUnit += s.secPerUnit;
      stdLaborCostPerUnit += s.directCostPerUnit;
    }
  }

  const totalSec = vaSecPerUnit + nvaSecPerUnit;
  const vaHrsPerUnit = vaSecPerUnit / 3600;
  const nvaHrsPerUnit = nvaSecPerUnit / 3600;
  const stdLaborHrsPerUnit = stdLaborSecPerUnit / 3600;
  const testProgHrsPerUnit = testProgSecPerUnit / 3600;
  const mfgOhCostPerUnit = tier.mfgOhRate * (stdLaborCostPerUnit + testProgCostPerUnit);
  const vaBurdenedCostPerUnit = vaDirectCostPerUnit * (1 + tier.mfgOhRate);
  const nvaBurdenedCostPerUnit = nvaDirectCostPerUnit * (1 + tier.mfgOhRate);
  const totalBurdenedLaborPerUnit = stdLaborCostPerUnit + testProgCostPerUnit + mfgOhCostPerUnit;
  const vaPct = totalSec > 0 ? (vaSecPerUnit / totalSec) * 100 : 0;

  return {
    id: tier.id,
    label: tier.label,
    isControl: tier.isControl,
    quoteQty: tier.quoteQty,
    kitQty: tier.kitQty,
    effectiveKitQty: tier.effectiveKitQty,
    kitCount: tier.kitCount,
    panelDivisibleWarning: tier.panelDivisibleWarning,
    steps,
    vaSecPerUnit,
    vaHrsPerUnit,
    vaDirectCostPerUnit,
    vaBurdenedCostPerUnit,
    nvaSecPerUnit,
    nvaHrsPerUnit,
    nvaDirectCostPerUnit,
    nvaBurdenedCostPerUnit,
    vaPct,
    stdLaborSecPerUnit,
    stdLaborHrsPerUnit,
    stdLaborCostPerUnit,
    testProgSecPerUnit,
    testProgHrsPerUnit,
    testProgCostPerUnit,
    mfgOhRate: tier.mfgOhRate,
    mfgOhCostPerUnit,
    totalBurdenedLaborPerUnit,
    stdOrderTotal: stdLaborCostPerUnit * tier.quoteQty,
    burdenedOrderTotal: totalBurdenedLaborPerUnit * tier.quoteQty,
  };
}

export function calculateProcessFlowQuote(
  quote: QuoteRecord,
  standards: ProcessStandards
): ProcessFlowCalculationResult {
  const baseCalc = calculateQuote(quote, standards);
  const baseTimes = getEffectiveBaseTimes(quote, standards);

  const controlTier = aggregateTier(
    baseCalc.controlTier,
    quote,
    standards,
    baseTimes,
    baseCalc.boardAreaMm2,
    baseCalc.maxBoardsPerWashBasket
  );

  const tiers = baseCalc.tiers.map((t) =>
    aggregateTier(
      t,
      quote,
      standards,
      baseTimes,
      baseCalc.boardAreaMm2,
      baseCalc.maxBoardsPerWashBasket
    )
  );

  const flow = quote.processFlow ?? [];
  let stepOverrides = 0;
  let laborStepCount = 0;
  let vaStepCount = 0;
  let nvaStepCount = 0;

  for (const s of flow) {
    if (s.applyLabor) {
      laborStepCount++;
      if (s.valueClass === 'VA') vaStepCount++;
      else nvaStepCount++;
    }
    if (s.hourlyRateOverride !== null) stepOverrides++;
    if (s.learningCurveOverride !== null) stepOverrides++;
    if (s.timeMultiplier !== 1) stepOverrides++;
  }

  return {
    boardAreaMm2: baseCalc.boardAreaMm2,
    panelAreaMm2: baseCalc.panelAreaMm2,
    maxBoardsPerWashBasket: baseCalc.maxBoardsPerWashBasket,
    controlTier,
    tiers,
    mechanicalLevels: baseCalc.mechanicalLevels,
    mechanicalTotalRunMinPerTopUnit: baseCalc.mechanicalTotalRunMinPerTopUnit,
    mechanicalTotalSetupMinPerTopLot: baseCalc.mechanicalTotalSetupMinPerTopLot,
    mechanicalTotalHrsPerTopUnitAtPrimaryTier: baseCalc.mechanicalTotalHrsPerTopUnitAtPrimaryTier,
    nre: baseCalc.nre,
    overrideCount: baseCalc.overrideCount + stepOverrides,
    activeStepCount: flow.length,
    laborStepCount,
    vaStepCount,
    nvaStepCount,
  };
}

export function buildProcessWhatIfScenario(
  quote: QuoteRecord,
  standards: ProcessStandards,
  spec: WhatIfScenarioSpec
): ProcessFlowCalculationResult {
  const cloned: QuoteRecord = structuredClone(quote);
  if (spec.presetId) {
    const preset = standards.difficultyPresets.find((p) => p.id === spec.presetId);
    if (preset) {
      cloned.overrides.presetId = preset.id;
      cloned.overrides.globalLearningCurve = preset.learningCurve;
      cloned.overrides.globalDifficultyFactor = preset.globalDifficultyFactor;
      if (preset.defaultIpcClass) cloned.ipcClass = preset.defaultIpcClass;
    }
  }
  if (spec.learningCurve !== undefined) {
    cloned.overrides.globalLearningCurve = spec.learningCurve;
  }
  if (spec.globalDifficultyFactor !== undefined) {
    cloned.overrides.globalDifficultyFactor = spec.globalDifficultyFactor;
  }
  if (spec.ipcClass !== undefined) {
    cloned.ipcClass = spec.ipcClass;
  }
  if (spec.traceabilityLevel !== undefined) {
    cloned.traceabilityLevel = spec.traceabilityLevel;
  }
  if (spec.solderMode === 'wave') {
    cloned.waveSs.wave = true;
    cloned.waveSs.selectiveSolder = false;
    cloned.processFlow = cloned.processFlow.map((s) => {
      if (s.typeId === 'wave') return { ...s, applyLabor: true };
      if (s.typeId === 'selective_solder') return { ...s, applyLabor: false };
      return s;
    });
  } else if (spec.solderMode === 'selective') {
    cloned.waveSs.wave = false;
    cloned.waveSs.selectiveSolder = true;
    if (cloned.waveSs.ssParts === 0 && cloned.thruHole.bwComponents > 0) {
      cloned.waveSs.ssParts = cloned.thruHole.bwComponents;
      cloned.waveSs.ssPinsToSolder = cloned.thruHole.bwComponents * 4;
    }
    cloned.processFlow = cloned.processFlow.map((s) => {
      if (s.typeId === 'wave') return { ...s, applyLabor: false };
      if (s.typeId === 'selective_solder') return { ...s, applyLabor: true };
      return s;
    });
  }
  if (spec.complexityShift) {
    const shift = (v: number): 1 | 2 | 3 | 4 | 5 =>
      Math.max(1, Math.min(5, Math.round(v + spec.complexityShift!))) as 1 | 2 | 3 | 4 | 5;
    cloned.smt.complexity = shift(cloned.smt.complexity);
    cloned.thruHole.bwComplexity = shift(cloned.thruHole.bwComplexity);
    cloned.aw.complexity = shift(cloned.aw.complexity);
    cloned.waveSs.ssComplexity = shift(cloned.waveSs.ssComplexity);
    cloned.test.complexity = shift(cloned.test.complexity);
  }
  return calculateProcessFlowQuote(cloned, standards);
}

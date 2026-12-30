import { getProcessCatalogDef } from '../data/processCatalog';
import type {
  DepartmentId,
  MechanicalLevelResult,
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

function getDeptEffectiveFactors(
  deptId: DepartmentId,
  step: ProcessStepInstance,
  quote: QuoteRecord,
  standards: ProcessStandards,
  effectiveKit: number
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
  const dept = standards.departments.find((d) => d.id === deptId);
  const deptOv = quote.overrides.departments[deptId];
  const ipcRow = standards.ipcMatrix[quote.ipcClass] ?? standards.ipcMatrix[2];
  const traceRow =
    standards.traceabilityMatrix[quote.traceabilityLevel] ?? standards.traceabilityMatrix[0];

  const hourlyRate =
    step.hourlyRateOverride ?? deptOv?.hourlyRate ?? dept?.hourlyRate ?? def.defaultRate;
  const lc =
    step.learningCurveOverride ??
    deptOv?.learningCurve ??
    quote.overrides.globalLearningCurve ??
    dept?.defaultLearningCurve ??
    def.defaultLearningCurve;
  const applyLc =
    step.applyLearningCurve && Boolean(dept?.applyLearningCurve ?? def.defaultApplyLearningCurve);
  const lcFac =
    applyLc && effectiveKit > 0
      ? learningCurveFactor(lc, effectiveKit, standards.learningCurve)
      : 1;

  const ipcKey = dept?.ipcKey ?? def.ipcKey;
  const traceKey = dept?.traceKey ?? def.traceKey;
  const ipcFac =
    step.applyIpc && (dept?.applyIpc ?? true) ? (ipcRow[ipcKey] ?? 1) : 1;
  const traceFac =
    step.applyTraceability && (dept?.applyTraceability ?? true) ? (traceRow[traceKey] ?? 1) : 1;

  const deptTimeMult =
    deptOv?.timeMultiplier !== undefined && deptOv.timeMultiplier > 0 ? deptOv.timeMultiplier : 1;
  const stepTimeMult =
    Number.isFinite(step.timeMultiplier) && step.timeMultiplier > 0 ? step.timeMultiplier : 1;
  const timeMult = deptTimeMult * stepTimeMult;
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
  mechanicalLevels: MechanicalLevelResult[],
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

      const ep = step.engineParams;

      switch (step.typeId) {
        case 'inventory': {
          if (step.codeCountOverride !== null) {
            const f = getDeptEffectiveFactors('stockroom', step, quote, standards, effectiveKit);
            secPerUnit =
              safeDiv(step.codeCountOverride * base.stkKitPerCodeSec * f.traceFac * f.lcFac, k) *
              f.timeMult *
              f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('stockroom');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'smt_kit': {
          if (step.codeCountOverride !== null) {
            const f = getDeptEffectiveFactors('smtKit', step, quote, standards, effectiveKit);
            secPerUnit =
              safeDiv(step.codeCountOverride * base.smtKitPerCodeSec, k) *
              f.traceFac *
              f.lcFac *
              f.timeMult *
              f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('smtKit');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'comp_prep': {
          if (ep) {
            const f = getDeptEffectiveFactors('prep', step, quote, standards, effectiveKit);
            const preppedCodes = ep.preppedCodes ?? quote.thruHole.preppedCodes;
            const preppedPartsPer = ep.preppedPartsPer ?? quote.thruHole.preppedPartsPer;
            const preppedMilSpecPartsPer =
              ep.preppedMilSpecPartsPer ?? quote.thruHole.preppedMilSpecPartsPer;
            const perKit = safeDiv(preppedCodes * base.prepPerCodeSec, k);
            const perUnit =
              preppedPartsPer * base.prepPerPartSec +
              preppedMilSpecPartsPer * base.milSpecPrepPerPartSec;
            secPerUnit = (perKit + perUnit) * f.ipcFac * f.traceFac * f.lcFac * f.timeMult * f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('prep');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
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

          if (ep) {
            const machineBuild = ep.smtMachineBuild ?? quote.smt.machineBuild;
            const codes = ep.smtCodes ?? quote.smt.codes;
            const parts = ep.smtParts ?? quote.smt.parts;
            const sides = ep.smtSides ?? quote.smt.sides;
            const complexity = ep.smtComplexity ?? quote.smt.complexity;
            const xrayParts = ep.smtXrayParts ?? quote.smt.xrayParts;
            const handSolder = ep.smtHandSolder ?? quote.smt.handSolder;
            const handSolderParts = ep.smtHandSolderParts ?? quote.smt.handSolderParts;
            const handSolderComplexity =
              ep.smtHandSolderComplexity ?? quote.smt.handSolderComplexity;
            const smtBwComp = standards.complexityTables.smtBw[complexity] ?? 1;
            const smtHandComp = standards.complexityTables.smtHand[handSolderComplexity] ?? 1;

            for (const id of smtIds) {
              const f = getDeptEffectiveFactors(id, step, quote, standards, effectiveKit);
              let raw = 0;
              switch (id) {
                case 'smtSetup':
                  if (codes > 0) {
                    const sidesMult = sides === 2 ? base.doubleSidedFactor : 1;
                    raw =
                      safeDiv(codes * base.smtSetupPerCodeSec * sidesMult, k) *
                      f.lcFac *
                      f.ipcFac *
                      f.traceFac;
                  }
                  break;
                case 'smtPrintSetup':
                  if (machineBuild && codes > 0) {
                    raw =
                      safeDiv(base.smtPrintSetupSec * (sides === 2 ? 2 : 1), k) *
                      f.lcFac *
                      f.ipcFac *
                      f.traceFac;
                  }
                  break;
                case 'smtPrint':
                  if (machineBuild && quote.panelQty > 0) {
                    raw =
                      safeDiv(base.smtStencilPrintSec * (sides === 2 ? 2 : 1), quote.panelQty) *
                      f.ipcFac *
                      f.lcFac *
                      f.traceFac;
                  }
                  break;
                case 'smt':
                  if (machineBuild) {
                    raw = parts * base.smtPerComponentSec * smtBwComp * f.ipcFac * f.traceFac * f.lcFac;
                  }
                  break;
                case 'spiSetup':
                  if (machineBuild) {
                    raw =
                      (safeDiv(boardAreaMm2, base.spiSpeedMm2PerSec) +
                        safeDiv(base.spiAoiSetupSec, k)) *
                      f.ipcFac *
                      f.traceFac *
                      f.lcFac;
                  }
                  break;
                case 'aoi':
                  if (machineBuild) {
                    raw =
                      (safeDiv(boardAreaMm2, base.aoiSpeedMm2PerSec) * f.ipcFac +
                        safeDiv(base.spiAoiSetupSec, k)) *
                      f.traceFac *
                      f.lcFac;
                  }
                  break;
                case 'xray':
                  if (machineBuild) {
                    raw = xrayParts * base.xrayPerPartSec * f.ipcFac * f.traceFac * f.lcFac;
                  }
                  break;
                case 'smtHand':
                  if (handSolder) {
                    raw =
                      handSolderParts *
                      base.smtHandSolderPerPartSec *
                      smtHandComp *
                      f.ipcFac *
                      f.traceFac *
                      f.lcFac;
                  }
                  break;
              }
              const subSec = Number.isFinite(raw) && raw > 0 ? raw * f.timeMult * f.globalDiff : 0;
              const subCost = (subSec / 3600) * f.hourlyRate;
              if (subSec > 0) {
                subDetails.push({
                  label: getDept(tier, id)?.label ?? id,
                  secPerUnit: subSec,
                  costPerUnit: subCost,
                });
              }
              totalSec += subSec;
              totalCost += subCost;
              if (id === 'smt') {
                lastRate = f.hourlyRate;
                lastLc = f.lc;
                lastIpc = f.ipcFac;
                lastTrace = f.traceFac;
              }
            }
          } else {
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
          let ccSec = 0;
          let ccCost = 0;
          let ccRate = hourlyRate;
          let ccLc = learningCurve;
          let ccIpc = 1;
          let ccTrace = 1;

          if (ep) {
            const ccF = getDeptEffectiveFactors('conformalCoating', step, quote, standards, effectiveKit);
            const enabled = ep.conformalCoating ?? quote.finalAssembly.conformalCoating;
            if (enabled) {
              const sides = ep.coatingSides ?? quote.finalAssembly.coatingSides;
              const mat = ep.coatingMaterial ?? quote.finalAssembly.coatingMaterial;
              const masked = ep.maskedAreas ?? quote.finalAssembly.maskedAreas;
              const coatFactor = standards.coatingFactors[mat] ?? 1;
              const setupPart = safeDiv(base.ccSetupSec * sides, k);
              const sprayPart = safeDiv(boardAreaMm2, base.ccSpeedMm2PerSec) * sides * coatFactor;
              const maskPart = base.ccMaskedPartSec * masked;
              ccSec =
                (setupPart + sprayPart + maskPart) *
                ccF.ipcFac *
                ccF.traceFac *
                ccF.lcFac *
                ccF.timeMult *
                ccF.globalDiff;
              ccCost = (ccSec / 3600) * ccF.hourlyRate;
            }
            ccRate = ccF.hourlyRate;
            ccLc = ccF.lc;
            ccIpc = ccF.ipcFac;
            ccTrace = ccF.traceFac;
          } else {
            const cc = fromDept('conformalCoating');
            ccSec = cc.secPerUnit;
            ccCost = cc.directCostPerUnit;
            ccRate = cc.hourlyRate;
            ccLc = cc.lc;
            ccIpc = cc.ipcFactor;
            ccTrace = cc.traceFactor;
          }

          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const extraSec =
            (safeDiv(step.setupMinPerLot * 60, k) + step.runSecPerUnit) *
            f.lcFac *
            f.ipcFac *
            f.traceFac *
            f.timeMult *
            f.globalDiff;
          secPerUnit = ccSec + extraSec;
          hourlyRate = ccRate;
          learningCurve = ccLc;
          ipcFactor = ccIpc;
          traceFactor = ccTrace;
          directCostPerUnit = ccCost + (extraSec / 3600) * f.hourlyRate;
          if (ccSec > 0 || extraSec > 0) {
            subDetails = [];
            if (ccSec > 0) {
              subDetails.push({
                label: 'Conformal Coating',
                secPerUnit: ccSec,
                costPerUnit: ccCost,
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
          if (ep) {
            const f = getDeptEffectiveFactors('bw', step, quote, standards, effectiveKit);
            const bwCodes = ep.bwCodes ?? quote.thruHole.bwCodes;
            const bwComponents = ep.bwComponents ?? quote.thruHole.bwComponents;
            const bwComp =
              standards.complexityTables.smtBw[ep.bwComplexity ?? quote.thruHole.bwComplexity] ?? 1;
            const runPart = bwComponents * base.bwPerPartSec * bwComp;
            const setupPart = safeDiv(bwCodes * base.bwSetupPerCodeSec, k);
            secPerUnit =
              (runPart + setupPart) * f.ipcFac * f.traceFac * f.lcFac * f.timeMult * f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('bw');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'wave': {
          if (ep) {
            const f = getDeptEffectiveFactors('wave', step, quote, standards, effectiveKit);
            const sides = ep.waveSides ?? quote.waveSs.waveSides;
            const amortized = safeDiv(sides * base.waveRunSec + sides * base.waveOnePieceSec, k);
            const perUnit = sides * base.waveLoadUnloadSec;
            secPerUnit =
              (amortized + perUnit) * f.ipcFac * f.traceFac * f.lcFac * f.timeMult * f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('wave');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'selective_solder': {
          if (ep) {
            const f = getDeptEffectiveFactors('ss', step, quote, standards, effectiveKit);
            const ssSides = ep.ssSides ?? quote.waveSs.ssSides;
            const ssParts = ep.ssParts ?? quote.waveSs.ssParts;
            const ssPins = ep.ssPinsToSolder ?? quote.waveSs.ssPinsToSolder;
            const ssComp =
              standards.complexityTables.ss[ep.ssComplexity ?? quote.waveSs.ssComplexity] ?? 1;
            const runPart = (ssParts * base.ssPerPartSec + ssPins * base.ssPerPinSec) * ssComp;
            const setupPart = safeDiv(ssSides * base.ssSetupSec, k);
            secPerUnit =
              (runPart + setupPart) * f.ipcFac * f.traceFac * f.lcFac * f.timeMult * f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('ss');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'after_wave': {
          if (ep) {
            const f = getDeptEffectiveFactors('aw', step, quote, standards, effectiveKit);
            const trim = ep.awTrimTouchUpParts ?? quote.aw.trimTouchUpParts;
            const hand = ep.awHandSolderParts ?? quote.aw.handSolderParts;
            const install = ep.awInstallParts ?? quote.aw.installParts;
            const addSec = ep.awAdditionalSecPerUnit ?? quote.aw.additionalSecPerUnit;
            const awComp =
              standards.complexityTables.aw[ep.awComplexity ?? quote.aw.complexity] ?? 1;
            const partsSec =
              trim * base.awTrimTouchUpPerPartSec +
              hand * base.awHandSolderPerPartSec +
              install * base.awInstallPerPartSec;
            const setupSec = safeDiv(base.awSetupSec, k);
            const extraSec = base.awInspectionSec + addSec;
            secPerUnit =
              (partsSec + setupSec + extraSec) *
              awComp *
              f.ipcFac *
              f.traceFac *
              f.lcFac *
              f.timeMult *
              f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('aw');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'labeling': {
          if (ep) {
            const f = getDeptEffectiveFactors('labels', step, quote, standards, effectiveKit);
            const labels = ep.labels ?? quote.finalAssembly.labels;
            secPerUnit =
              labels * base.labelSec * f.lcFac * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('labels');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'test_fpt': {
          if (ep) {
            const f = getDeptEffectiveFactors('flyingProbe', step, quote, standards, effectiveKit);
            const fpNets = ep.fpNets ?? quote.test.fpNets;
            const fpAdd = ep.fpTestTimeAddSec ?? quote.test.fpTestTimeAddSec;
            const fpComp =
              standards.complexityTables.flyingProbe[ep.fpComplexity ?? quote.test.fpComplexity] ?? 1;
            secPerUnit =
              (fpNets * base.fpSecPerNet * fpComp + fpAdd) *
              f.ipcFac *
              f.traceFac *
              f.lcFac *
              f.timeMult *
              f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('flyingProbe');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'test_programming': {
          if (ep) {
            const f = getDeptEffectiveFactors('testProg', step, quote, standards, effectiveKit);
            const progMin = ep.programTimeMin ?? quote.test.programTimeMin;
            secPerUnit =
              progMin * 60 * f.lcFac * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('testProg');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'mech_assembly': {
          if (ep?.mechLevelId && ep.mechLevelId !== 'ALL') {
            const lvl = mechanicalLevels.find((l) => l.levelId === ep.mechLevelId);
            const f = getDeptEffectiveFactors('mech', step, quote, standards, effectiveKit);
            if (lvl && (lvl.runMinPerTopUnit > 0 || lvl.setupMinPerTopLot > 0)) {
              const runSec = lvl.runMinPerTopUnit * 60 * f.lcFac;
              const setupSec = safeDiv(lvl.setupMinPerTopLot * 60, k);
              secPerUnit = (runSec + setupSec) * f.ipcFac * f.traceFac * f.timeMult * f.globalDiff;
            }
            hourlyRate = f.hourlyRate;
            learningCurve = f.lc;
            ipcFactor = f.ipcFac;
            traceFactor = f.traceFac;
            directCostPerUnit = (secPerUnit / 3600) * hourlyRate;
          } else {
            const r = fromDept('mech');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'packaging': {
          if (ep) {
            const f = getDeptEffectiveFactors('packaging', step, quote, standards, effectiveKit);
            const addSec = ep.additionalPackOutSec ?? quote.finalAssembly.additionalPackOutSec;
            secPerUnit =
              (base.packagingSec + addSec) *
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
          } else {
            const r = fromDept('packaging');
            ({ secPerUnit, hourlyRate, lc: learningCurve, ipcFactor, traceFactor, directCostPerUnit } = r);
          }
          break;
        }
        case 'depanel_router': {
          const f = getStepEffectiveFactors(step, quote, standards, effectiveKit);
          const tabs = ep?.routeTabs ?? quote.totalRouteTabs;
          secPerUnit =
            tabs *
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
          const rails = ep?.rails ?? quote.totalRails;
          secPerUnit =
            rails *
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
          const washComp =
            standards.complexityTables.wash[ep?.washComplexity ?? quote.wash.complexity] ?? 1;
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
          const addManual = ep?.additionalManualWashSec ?? quote.wash.additionalManualSec;
          const raw =
            safeDiv(boardAreaMm2, base.manualWashDivisorMm2) +
            (base.manualWashBaseSec + addManual) * f.lcFac;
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
          const testComp =
            standards.complexityTables.test[ep?.testComplexity ?? quote.test.complexity] ?? 1;
          const explicitIct = quote.test.ictTimeMin ?? 0;
          const explicitFct = quote.test.fctTimeMin ?? 0;
          const mins =
            ep?.ictTimeMin !== undefined
              ? ep.ictTimeMin
              : explicitIct > 0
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
          const testComp =
            standards.complexityTables.test[ep?.testComplexity ?? quote.test.complexity] ?? 1;
          const explicitIct = quote.test.ictTimeMin ?? 0;
          const explicitFct = quote.test.fctTimeMin ?? 0;
          const mins =
            ep?.fctTimeMin !== undefined
              ? ep.fctTimeMin
              : explicitFct > 0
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
  maxBoardsPerWashBasket: number,
  mechanicalLevels: MechanicalLevelResult[]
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
      mechanicalLevels,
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
    baseCalc.maxBoardsPerWashBasket,
    baseCalc.mechanicalLevels
  );

  const tiers = baseCalc.tiers.map((t) =>
    aggregateTier(
      t,
      quote,
      standards,
      baseTimes,
      baseCalc.boardAreaMm2,
      baseCalc.maxBoardsPerWashBasket,
      baseCalc.mechanicalLevels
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
    cloned.processFlow = cloned.processFlow.map((s) => {
      if (!s.engineParams) return s;
      const ep = { ...s.engineParams };
      if (ep.smtComplexity !== undefined) ep.smtComplexity = shift(ep.smtComplexity);
      if (ep.smtHandSolderComplexity !== undefined) {
        ep.smtHandSolderComplexity = shift(ep.smtHandSolderComplexity);
      }
      if (ep.bwComplexity !== undefined) ep.bwComplexity = shift(ep.bwComplexity);
      if (ep.ssComplexity !== undefined) ep.ssComplexity = shift(ep.ssComplexity);
      if (ep.awComplexity !== undefined) ep.awComplexity = shift(ep.awComplexity);
      if (ep.washComplexity !== undefined) ep.washComplexity = shift(ep.washComplexity);
      if (ep.testComplexity !== undefined) ep.testComplexity = shift(ep.testComplexity);
      if (ep.fpComplexity !== undefined) ep.fpComplexity = shift(ep.fpComplexity);
      return { ...s, engineParams: ep };
    });
  }
  return calculateProcessFlowQuote(cloned, standards);
}

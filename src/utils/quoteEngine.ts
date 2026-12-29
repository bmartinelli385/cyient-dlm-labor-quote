import type {
  BaseProcessTimes,
  ComplexityLevel,
  DepartmentConfig,
  DepartmentId,
  DimensionUnit,
  IpcClass,
  LearningCurveConfig,
  MechanicalItemResult,
  MechanicalLevelResult,
  NreResult,
  ProcessStandards,
  QtyTierResult,
  QuoteCalculationResult,
  QuoteRecord,
  TierDepartmentResult,
  TraceabilityLevel,
} from '../types/quote';

export function safeDiv(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return numerator / denominator;
}

export function learningCurveFactor(
  lc: number,
  kitQty: number,
  config?: LearningCurveConfig
): number {
  if (kitQty <= 1 || !Number.isFinite(lc) || lc <= 0) {
    return 1;
  }
  const effectiveLc = Math.min(Math.max(lc, 0.5), 1.2);
  if (!config) {
    return Math.pow(effectiveLc, Math.log(kitQty) / Math.LN2);
  }

  const n = config.plateauQty > 0 ? Math.min(kitQty, config.plateauQty) : kitQty;
  if (n <= 1) {
    return 1;
  }
  const b = Math.log(effectiveLc) / Math.LN2;
  const m = Math.min(
    Math.max(Number.isFinite(config.incompressibilityFactor) ? config.incompressibilityFactor : 0, 0),
    0.9
  );

  if (config.model === 'wright') {
    return Math.pow(n, b);
  }

  if (config.model === 'crawford') {
    let crawfordAvg: number;
    if (n <= 2000) {
      const units = Math.round(n);
      let sum = 0;
      for (let i = 1; i <= units; i++) {
        sum += Math.pow(i, b);
      }
      crawfordAvg = sum / units;
    } else {
      crawfordAvg =
        Math.abs(b + 1) < 1e-9
          ? Math.log(n) / n
          : (Math.pow(n + 0.5, b + 1) - Math.pow(0.5, b + 1)) / (n * (b + 1));
    }
    return m + (1 - m) * crawfordAvg;
  }

  // Default: Wright-DeJong with incompressibility floor
  return m + (1 - m) * Math.pow(n, b);
}

export function toMm(value: number, unit: DimensionUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return unit === 'in' ? value * 25.4 : value;
}

export function computeAreaMm2(length: number, width: number, unit: DimensionUnit): number {
  return toMm(length, unit) * toMm(width, unit);
}

export function getEffectiveBaseTimes(
  quote: QuoteRecord,
  standards: ProcessStandards
): BaseProcessTimes {
  return {
    ...standards.baseTimes,
    ...quote.overrides.baseTimes,
  };
}

export function countActiveOverrides(quote: QuoteRecord, standards: ProcessStandards): number {
  let count = Object.keys(quote.overrides.baseTimes).length;
  for (const [, ov] of Object.entries(quote.overrides.departments)) {
    if (!ov) continue;
    if (ov.hourlyRate !== undefined) count++;
    if (ov.learningCurve !== undefined) count++;
    if (ov.timeMultiplier !== undefined && ov.timeMultiplier !== 1) count++;
  }
  if (quote.overrides.globalLearningCurve !== null) count++;
  if (quote.overrides.mfgOhRate !== null && quote.overrides.mfgOhRate !== standards.rates.mfgOhRate) count++;
  if (quote.overrides.nreOhRate !== null && quote.overrides.nreOhRate !== standards.rates.nreOhRate) count++;
  if (quote.overrides.nreBlendedRate !== null && quote.overrides.nreBlendedRate !== standards.rates.nreBlendedRate) count++;
  if (quote.overrides.nreMarkupPct !== null && quote.overrides.nreMarkupPct !== standards.rates.nreMarkupPct) count++;
  if (quote.overrides.globalDifficultyFactor !== 1) count++;
  for (const lvl of quote.mechanical.levels) {
    for (const item of lvl.items) {
      if (item.setupMinutesOverride !== null) count++;
      if (item.runMinutesOverride !== null) count++;
    }
  }
  if (quote.nre.mechNre.docHoursOverride !== null) count++;
  return count;
}

function getEffectiveLearningCurve(
  dept: DepartmentConfig,
  quote: QuoteRecord
): { value: number; overridden: boolean } {
  const deptOv = quote.overrides.departments[dept.id];
  if (deptOv?.learningCurve !== undefined) {
    return { value: deptOv.learningCurve, overridden: true };
  }
  if (quote.overrides.globalLearningCurve !== null) {
    return {
      value: quote.overrides.globalLearningCurve,
      overridden: quote.overrides.globalLearningCurve !== dept.defaultLearningCurve,
    };
  }
  return { value: dept.defaultLearningCurve, overridden: false };
}

function computeMechanicalLevels(
  quote: QuoteRecord,
  standards: ProcessStandards
): {
  levels: MechanicalLevelResult[];
  totalRunMinPerTopUnit: number;
  totalSetupMinPerTopLot: number;
} {
  if (!quote.mechanical.enabled) {
    return { levels: [], totalRunMinPerTopUnit: 0, totalSetupMinPerTopLot: 0 };
  }

  const opMap = new Map(standards.mechanicalCatalog.map((op) => [op.id, op]));
  let totalRunMinPerTopUnit = 0;
  let totalSetupMinPerTopLot = 0;

  const levels: MechanicalLevelResult[] = quote.mechanical.levels.map((lvl) => {
    let levelRunMin = 0;
    let levelSetupMin = 0;
    const lvlQty = lvl.qtyPerTopAssembly > 0 ? lvl.qtyPerTopAssembly : 0;

    const items: MechanicalItemResult[] = lvl.items.map((item) => {
      const op = item.operationId ? opMap.get(item.operationId) : undefined;
      const baseSetup = op?.setupMinutes ?? 0;
      const baseRun = op?.runMinutesPerUnit ?? 0;
      const setupOverridden = item.setupMinutesOverride !== null;
      const runOverridden = item.runMinutesOverride !== null;
      const setupMin = setupOverridden ? item.setupMinutesOverride! : baseSetup;
      const runMinPerUnit = runOverridden ? item.runMinutesOverride! : baseRun;
      const complexityFactor = standards.complexityTables.mechanical[item.complexity] ?? 1;
      const qty = item.quantity > 0 ? item.quantity : 0;

      const totalRunMinPerLevelUnit = runMinPerUnit * qty * complexityFactor;
      const totalSetupMinPerLevel = qty > 0 ? setupMin : 0;

      levelRunMin += totalRunMinPerLevelUnit;
      levelSetupMin += totalSetupMinPerLevel;

      return {
        itemId: item.id,
        levelId: lvl.id,
        setupMin,
        runMinPerUnit,
        complexityFactor,
        totalRunMinPerLevelUnit,
        totalSetupMinPerLevel,
        setupOverridden,
        runOverridden,
      };
    });

    const runMinPerTopUnit = levelRunMin * lvlQty;
    const setupMinPerTopLot = levelSetupMin;
    totalRunMinPerTopUnit += runMinPerTopUnit;
    totalSetupMinPerTopLot += setupMinPerTopLot;

    return {
      levelId: lvl.id,
      name: lvl.name,
      qtyPerTopAssembly: lvlQty,
      runMinPerTopUnit,
      setupMinPerTopLot,
      items,
    };
  });

  return { levels, totalRunMinPerTopUnit, totalSetupMinPerTopLot };
}

function computeTier(
  tierId: string,
  label: string,
  isControl: boolean,
  quoteQty: number,
  kitQty: number,
  quote: QuoteRecord,
  standards: ProcessStandards,
  base: BaseProcessTimes,
  boardAreaMm2: number,
  maxBoardsPerWashBasket: number,
  mechRunMinPerTopUnit: number,
  mechSetupMinPerTopLot: number
): QtyTierResult {
  const mfgOhRate = quote.overrides.mfgOhRate ?? standards.rates.mfgOhRate;
  const globalDiff =
    Number.isFinite(quote.overrides.globalDifficultyFactor) &&
    quote.overrides.globalDifficultyFactor > 0
      ? quote.overrides.globalDifficultyFactor
      : 1;

  const ipcRow = standards.ipcMatrix[quote.ipcClass] ?? standards.ipcMatrix[2];
  const traceRow = standards.traceabilityMatrix[quote.traceabilityLevel] ?? standards.traceabilityMatrix[0];

  const smtBwComp = standards.complexityTables.smtBw[quote.smt.complexity] ?? 1;
  const bwComp = standards.complexityTables.smtBw[quote.thruHole.bwComplexity] ?? 1;
  const smtHandComp = standards.complexityTables.smtHand[quote.smt.handSolderComplexity] ?? 1;
  const ssComp = standards.complexityTables.ss[quote.waveSs.ssComplexity] ?? 1;
  const awComp = standards.complexityTables.aw[quote.aw.complexity] ?? 1;
  const washComp = standards.complexityTables.wash[quote.wash.complexity] ?? 1;
  const testComp = standards.complexityTables.test[quote.test.complexity] ?? 1;
  const fpComp = standards.complexityTables.flyingProbe[quote.test.fpComplexity] ?? 1;

  const effectiveKit = kitQty > 0 ? kitQty : quoteQty > 0 ? quoteQty : 0;
  const activeKit = effectiveKit;
  const kitCount = quoteQty > 0 && effectiveKit > 0 ? quoteQty / effectiveKit : 0;

  const panelDivisibleWarning =
    !isControl &&
    quote.panelQty > 1 &&
    ((quoteQty > 0 && quoteQty % quote.panelQty !== 0) ||
      (effectiveKit > 0 && effectiveKit % quote.panelQty !== 0));

  const departments: TierDepartmentResult[] = standards.departments.map((dept) => {
    const deptOv = quote.overrides.departments[dept.id];
    const hourlyRate = deptOv?.hourlyRate ?? dept.hourlyRate;
    const rateOverridden = deptOv?.hourlyRate !== undefined && deptOv.hourlyRate !== dept.hourlyRate;
    const { value: lc, overridden: lcOverridden } = getEffectiveLearningCurve(dept, quote);
    const timeMult =
      deptOv?.timeMultiplier !== undefined && deptOv.timeMultiplier > 0
        ? deptOv.timeMultiplier
        : 1;
    const timeMultOverridden = timeMult !== 1;

    const lcFac =
      dept.applyLearningCurve && activeKit > 0
        ? learningCurveFactor(lc, activeKit, standards.learningCurve)
        : 1;
    const ipcFac = dept.applyIpc ? (ipcRow[dept.ipcKey] ?? 1) : 1;
    const traceFac = dept.applyTraceability ? (traceRow[dept.traceKey] ?? 1) : 1;

    let rawSec = 0;

    if (activeKit > 0 || isControl) {
      const k = activeKit > 0 ? activeKit : 1;
      switch (dept.id) {
        case 'stockroom':
          // Fix #3: Always use trace.stockroom consistently across Control and all volume tiers
          rawSec = safeDiv(quote.totalCodes * base.stkKitPerCodeSec * traceFac * lcFac, k);
          break;

        case 'prep':
          if (quote.thruHole.preppedPartsKitting) {
            const perKit = safeDiv(quote.thruHole.preppedCodes * base.prepPerCodeSec, k);
            const perUnit =
              quote.thruHole.preppedPartsPer * base.prepPerPartSec +
              quote.thruHole.preppedMilSpecPartsPer * base.milSpecPrepPerPartSec;
            rawSec = (perKit + perUnit) * ipcFac * traceFac * lcFac;
          }
          break;

        case 'smtKit':
          rawSec = safeDiv(quote.smt.codes * base.smtKitPerCodeSec, k) * traceFac * lcFac;
          break;

        case 'smtSetup':
          if (quote.smt.codes > 0) {
            const sidesMult = quote.smt.sides === 2 ? base.doubleSidedFactor : 1;
            rawSec = safeDiv(quote.smt.codes * base.smtSetupPerCodeSec * sidesMult, k) * lcFac * ipcFac * traceFac;
          }
          break;

        case 'smtPrintSetup':
          if (quote.smt.machineBuild && quote.smt.codes > 0) {
            const sides = quote.smt.sides === 2 ? 2 : 1;
            rawSec = safeDiv(base.smtPrintSetupSec * sides, k) * lcFac * ipcFac * traceFac;
          }
          break;

        case 'smtPrint':
          // Fix #1: Check quote.smt.sides === 2 instead of complexity
          if (quote.smt.machineBuild && quote.panelQty > 0) {
            const sides = quote.smt.sides === 2 ? 2 : 1;
            rawSec = safeDiv(base.smtStencilPrintSec * sides, quote.panelQty) * ipcFac * lcFac * traceFac;
          }
          break;

        case 'smt':
          if (quote.smt.machineBuild) {
            rawSec = quote.smt.parts * base.smtPerComponentSec * smtBwComp * ipcFac * traceFac * lcFac;
          }
          break;

        case 'aoi':
          if (quote.smt.machineBuild) {
            rawSec =
              (safeDiv(boardAreaMm2, base.aoiSpeedMm2PerSec) * ipcFac +
                safeDiv(base.spiAoiSetupSec, k)) *
              traceFac *
              lcFac;
          }
          break;

        case 'spiSetup':
          if (quote.smt.machineBuild) {
            rawSec =
              (safeDiv(boardAreaMm2, base.spiSpeedMm2PerSec) + safeDiv(base.spiAoiSetupSec, k)) *
              ipcFac *
              traceFac *
              lcFac;
          }
          break;

        case 'xray':
          if (quote.smt.machineBuild) {
            rawSec = quote.smt.xrayParts * base.xrayPerPartSec * ipcFac * traceFac * lcFac;
          }
          break;

        case 'smtHand':
          if (quote.smt.handSolder) {
            rawSec =
              quote.smt.handSolderParts *
              base.smtHandSolderPerPartSec *
              smtHandComp *
              ipcFac *
              traceFac *
              lcFac;
          }
          break;

        case 'bw':
          if (quote.thruHole.bwAssembly) {
            const runPart = quote.thruHole.bwComponents * base.bwPerPartSec * bwComp;
            const setupPart = safeDiv(quote.thruHole.bwCodes * base.bwSetupPerCodeSec, k);
            rawSec = (runPart + setupPart) * ipcFac * traceFac * lcFac;
          }
          break;

        case 'ss':
          // Fix #3: Always use trace.ssWaveCc consistently across Control and all volume tiers
          if (quote.waveSs.selectiveSolder) {
            const runPart =
              (quote.waveSs.ssParts * base.ssPerPartSec +
                quote.waveSs.ssPinsToSolder * base.ssPerPinSec) *
              ssComp;
            const setupPart = safeDiv(quote.waveSs.ssSides * base.ssSetupSec, k);
            rawSec = (runPart + setupPart) * ipcFac * traceFac * lcFac;
          }
          break;

        case 'wave':
          if (quote.waveSs.wave) {
            const sides = quote.waveSs.waveSides;
            const amortized = safeDiv(sides * base.waveRunSec + sides * base.waveOnePieceSec, k);
            const perUnit = sides * base.waveLoadUnloadSec;
            rawSec = (amortized + perUnit) * ipcFac * traceFac * lcFac;
          }
          break;

        case 'conformalCoating':
          if (quote.finalAssembly.conformalCoating) {
            const sides = quote.finalAssembly.coatingSides;
            const coatFactor = standards.coatingFactors[quote.finalAssembly.coatingMaterial] ?? 1;
            const setupPart = safeDiv(base.ccSetupSec * sides, k);
            const sprayPart = safeDiv(boardAreaMm2, base.ccSpeedMm2PerSec) * sides * coatFactor;
            const maskPart = base.ccMaskedPartSec * quote.finalAssembly.maskedAreas;
            rawSec = (setupPart + sprayPart + maskPart) * ipcFac * traceFac * lcFac;
          }
          break;

        case 'mech':
          // Fix #4: Directly roll up multi-level Mechanical Builder run + amortized setup minutes
          if (quote.mechanical.enabled && (mechRunMinPerTopUnit > 0 || mechSetupMinPerTopLot > 0)) {
            const runSec = mechRunMinPerTopUnit * 60 * lcFac;
            const setupSec = safeDiv(mechSetupMinPerTopLot * 60, k);
            rawSec = (runSec + setupSec) * ipcFac * traceFac;
          }
          break;

        case 'wash': {
          let machineSec = 0;
          let manualSec = 0;
          if (quote.wash.machineWash) {
            machineSec =
              (safeDiv(base.washLoadUnloadPerBasketSec, maxBoardsPerWashBasket) +
                safeDiv(base.washSetupSec, k) +
                base.washLoadPerPcbSec) *
              washComp;
          }
          if (quote.wash.manualWash) {
            manualSec =
              safeDiv(boardAreaMm2, base.manualWashDivisorMm2) +
              (base.manualWashBaseSec + quote.wash.additionalManualSec) * lcFac;
          }
          rawSec = (machineSec + manualSec) * ipcFac * traceFac;
          break;
        }

        case 'aw':
          if (quote.aw.enabled) {
            const partsSec =
              quote.aw.trimTouchUpParts * base.awTrimTouchUpPerPartSec +
              quote.aw.handSolderParts * base.awHandSolderPerPartSec +
              quote.aw.installParts * base.awInstallPerPartSec;
            const setupSec = safeDiv(base.awSetupSec, k);
            const extraSec = base.awInspectionSec + quote.aw.additionalSecPerUnit;
            rawSec = (partsSec + setupSec + extraSec) * awComp * ipcFac * traceFac * lcFac;
          }
          break;

        case 'depanel':
          rawSec =
            (quote.totalRails * base.railDepanelSec +
              quote.totalRouteTabs * base.routeDepanelSec) *
            lcFac *
            ipcFac *
            traceFac;
          break;

        case 'labels':
          rawSec = quote.finalAssembly.labels * base.labelSec * lcFac * ipcFac * traceFac;
          break;

        case 'packaging':
          if (quote.finalAssembly.packOut) {
            rawSec =
              (base.packagingSec + quote.finalAssembly.additionalPackOutSec) *
              lcFac *
              ipcFac *
              traceFac;
          }
          break;

        case 'testProg':
          if (quote.test.programming) {
            rawSec = quote.test.programTimeMin * 60 * lcFac * ipcFac * traceFac;
          }
          break;

        case 'test':
          if (quote.test.enabled) {
            rawSec = quote.test.totalTestTimeMin * 60 * testComp * ipcFac * traceFac * lcFac;
          }
          break;

        case 'flyingProbe':
          if (quote.test.flyingProbe) {
            rawSec =
              (quote.test.fpNets * base.fpSecPerNet * fpComp + quote.test.fpTestTimeAddSec) *
              ipcFac *
              traceFac *
              lcFac;
          }
          break;
      }
    }

    const secPerUnit = Number.isFinite(rawSec) && rawSec > 0 ? rawSec * timeMult * globalDiff : 0;
    const hrsPerUnit = secPerUnit / 3600;
    const costPerUnit = hrsPerUnit * hourlyRate;

    return {
      id: dept.id,
      label: dept.label,
      group: dept.group,
      category: dept.category,
      hourlyRate,
      learningCurve: lc,
      ipcFactor: ipcFac,
      traceFactor: traceFac,
      timeMultiplier: timeMult,
      isOverridden: rateOverridden || lcOverridden || timeMultOverridden,
      secPerUnit,
      hrsPerUnit,
      costPerUnit,
    };
  });

  // Fix #2: Test/Prog cost strictly sums dollar costs for the matching tier
  let stdLaborSecPerUnit = 0;
  let stdLaborCostPerUnit = 0;
  let testProgSecPerUnit = 0;
  let testProgCostPerUnit = 0;

  for (const d of departments) {
    if (d.category === 'test') {
      testProgSecPerUnit += d.secPerUnit;
      testProgCostPerUnit += d.costPerUnit;
    } else {
      stdLaborSecPerUnit += d.secPerUnit;
      stdLaborCostPerUnit += d.costPerUnit;
    }
  }

  const stdLaborHrsPerUnit = stdLaborSecPerUnit / 3600;
  const testProgHrsPerUnit = testProgSecPerUnit / 3600;
  const mfgOhCostPerUnit = mfgOhRate * (stdLaborCostPerUnit + testProgCostPerUnit);
  const totalBurdenedLaborPerUnit = stdLaborCostPerUnit + testProgCostPerUnit + mfgOhCostPerUnit;

  return {
    id: tierId,
    label,
    isControl,
    quoteQty,
    kitQty,
    effectiveKitQty: effectiveKit,
    kitCount,
    panelDivisibleWarning,
    departments,
    stdLaborSecPerUnit,
    stdLaborHrsPerUnit,
    stdLaborCostPerUnit,
    testProgSecPerUnit,
    testProgHrsPerUnit,
    testProgCostPerUnit,
    mfgOhRate,
    mfgOhCostPerUnit,
    totalBurdenedLaborPerUnit,
    stdOrderTotal: stdLaborCostPerUnit * quoteQty,
    burdenedOrderTotal: totalBurdenedLaborPerUnit * quoteQty,
  };
}

function computeNre(
  quote: QuoteRecord,
  standards: ProcessStandards,
  base: BaseProcessTimes
): NreResult {
  const nreBlendedRate = quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate;
  const nreOhRate = quote.overrides.nreOhRate ?? standards.rates.nreOhRate;
  const markupPct = quote.overrides.nreMarkupPct ?? standards.rates.nreMarkupPct;

  const pcbSupportHours = quote.nre.pcbSupportItems.reduce(
    (sum, item) => sum + (item.hours || 0) + (item.additionalHours || 0),
    0
  );
  const pcbSupportCost = pcbSupportHours * nreBlendedRate;

  const docTier = standards.nreMechDocTiers.find((t) => t.id === quote.nre.mechNre.docTierId);
  const mechDocHours =
    quote.nre.mechNre.docHoursOverride !== null
      ? quote.nre.mechNre.docHoursOverride
      : (docTier?.defaultHours ?? 0);

  const mechSupportHours =
    mechDocHours +
    (quote.nre.mechNre.customerEngAdderHours || 0) +
    (quote.nre.mechNre.as9102FaiHours || 0);
  const mechSupportCost = mechSupportHours * nreBlendedRate;

  const totalSupportHours = pcbSupportHours + mechSupportHours;
  const totalSupportCost = pcbSupportCost + mechSupportCost;
  const supportOhCost = totalSupportCost * nreOhRate;
  const totalSupportAndOh = totalSupportCost + supportOhCost;

  const toolingCost = quote.nre.toolingItems.reduce((sum, item) => {
    const unitCost =
      item.isStencil && item.stencilType
        ? (standards.rates.stencilCosts[item.stencilType] ?? item.costPer)
        : item.costPer;
    return sum + (item.qty || 0) * (unitCost || 0);
  }, 0);

  const mechFixtureCost = quote.nre.mechNre.fixtures.reduce(
    (sum, fx) => sum + (fx.qty || 0) * (fx.costPer || 0),
    0
  );

  const fpCadGenCost = quote.nre.includeFpCadGen
    ? ((base.cadGenBaseSec + quote.test.fpNets * base.cadGenSecPerNet) / 3600) *
      base.cadGenHourlyRate
    : 0;

  const fpDebugCost = quote.nre.includeFpSetup
    ? ((base.fpDebugSecPerNet * quote.test.fpNets) / 3600) * base.fpDebugHourlyRate
    : 0;

  const fpFixtureCost = quote.nre.fpFixtureCost || 0;

  const totalToolingCost =
    toolingCost + mechFixtureCost + fpCadGenCost + fpDebugCost + fpFixtureCost;
  const totalNreBeforeMarkup = totalSupportAndOh + totalToolingCost;
  const markupAmount = totalNreBeforeMarkup * markupPct;
  const nrePrice = totalNreBeforeMarkup + markupAmount;

  return {
    pcbSupportHours,
    pcbSupportCost,
    mechDocHours,
    mechSupportHours,
    mechSupportCost,
    totalSupportHours,
    totalSupportCost,
    nreOhRate,
    supportOhCost,
    totalSupportAndOh,
    toolingCost,
    mechFixtureCost,
    fpCadGenCost,
    fpDebugCost,
    fpFixtureCost,
    totalToolingCost,
    totalNreBeforeMarkup,
    markupPct,
    markupAmount,
    nrePrice,
  };
}

export function calculateQuote(
  quote: QuoteRecord,
  standards: ProcessStandards
): QuoteCalculationResult {
  const base = getEffectiveBaseTimes(quote, standards);
  const boardAreaMm2 = computeAreaMm2(quote.boardLength, quote.boardWidth, quote.boardUnit);
  const panelAreaMm2 = computeAreaMm2(quote.panelLength, quote.panelWidth, quote.panelUnit);
  const maxBoardsPerWashBasket =
    boardAreaMm2 > 0 ? Math.floor(safeDiv(base.washBasketMm2, boardAreaMm2)) : 0;

  const mech = computeMechanicalLevels(quote, standards);

  const controlTier = computeTier(
    'control',
    'Control (1/1)',
    true,
    1,
    1,
    quote,
    standards,
    base,
    boardAreaMm2,
    maxBoardsPerWashBasket,
    mech.totalRunMinPerTopUnit,
    mech.totalSetupMinPerTopLot
  );

  const tiers = quote.qtyTiers.map((t) =>
    computeTier(
      t.id,
      `Order ${t.quoteQty.toLocaleString()} (Kit ${(t.kitQty > 0 ? t.kitQty : t.quoteQty).toLocaleString()})`,
      false,
      t.quoteQty,
      t.kitQty,
      quote,
      standards,
      base,
      boardAreaMm2,
      maxBoardsPerWashBasket,
      mech.totalRunMinPerTopUnit,
      mech.totalSetupMinPerTopLot
    )
  ).map((tr, i) => ({
    ...tr,
    label: quote.qtyTiers[i].quoteQty > 0 ? tr.label : `Tier ${i + 1}`,
  }));

  const primaryTier = tiers.find((t) => t.quoteQty > 0) ?? controlTier;
  const mechDept = primaryTier.departments.find((d) => d.id === 'mech');
  const mechanicalTotalHrsPerTopUnitAtPrimaryTier = mechDept?.hrsPerUnit ?? 0;

  const nre = computeNre(quote, standards, base);

  return {
    boardAreaMm2,
    panelAreaMm2,
    maxBoardsPerWashBasket,
    controlTier,
    tiers,
    mechanicalLevels: mech.levels,
    mechanicalTotalRunMinPerTopUnit: mech.totalRunMinPerTopUnit,
    mechanicalTotalSetupMinPerTopLot: mech.totalSetupMinPerTopLot,
    mechanicalTotalHrsPerTopUnitAtPrimaryTier,
    nre,
    overrideCount: countActiveOverrides(quote, standards),
  };
}

export interface WhatIfScenarioSpec {
  label: string;
  presetId?: string;
  learningCurve?: number | null;
  globalDifficultyFactor?: number;
  ipcClass?: IpcClass;
  traceabilityLevel?: TraceabilityLevel;
  solderMode?: 'keep' | 'wave' | 'selective';
  complexityShift?: number;
}

function clampComplexity(val: number): ComplexityLevel {
  if (val <= 1) return 1;
  if (val >= 5) return 5;
  return Math.round(val) as ComplexityLevel;
}

export function buildWhatIfScenario(
  quote: QuoteRecord,
  standards: ProcessStandards,
  spec: WhatIfScenarioSpec
): QuoteCalculationResult {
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
  } else if (spec.solderMode === 'selective') {
    cloned.waveSs.wave = false;
    cloned.waveSs.selectiveSolder = true;
    if (cloned.waveSs.ssParts === 0 && cloned.thruHole.bwComponents > 0) {
      cloned.waveSs.ssParts = cloned.thruHole.bwComponents;
      cloned.waveSs.ssPinsToSolder = cloned.thruHole.bwComponents * 4;
    }
  }
  if (spec.complexityShift) {
    const s = spec.complexityShift;
    cloned.smt.complexity = clampComplexity(cloned.smt.complexity + s);
    cloned.thruHole.bwComplexity = clampComplexity(cloned.thruHole.bwComplexity + s);
    cloned.aw.complexity = clampComplexity(cloned.aw.complexity + s);
    cloned.waveSs.ssComplexity = clampComplexity(cloned.waveSs.ssComplexity + s);
    cloned.test.complexity = clampComplexity(cloned.test.complexity + s);
  }
  return calculateQuote(cloned, standards);
}

export function getDepartmentById(
  tier: QtyTierResult,
  id: DepartmentId
): TierDepartmentResult | undefined {
  return tier.departments.find((d) => d.id === id);
}

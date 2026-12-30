export type DepartmentId =
  | 'stockroom'
  | 'prep'
  | 'smtKit'
  | 'smtSetup'
  | 'smtPrintSetup'
  | 'smtPrint'
  | 'smt'
  | 'aoi'
  | 'spiSetup'
  | 'xray'
  | 'smtHand'
  | 'bw'
  | 'ss'
  | 'wave'
  | 'conformalCoating'
  | 'mech'
  | 'wash'
  | 'aw'
  | 'depanel'
  | 'labels'
  | 'packaging'
  | 'testProg'
  | 'test'
  | 'flyingProbe';

export type ComplexityLevel = 1 | 2 | 3 | 4 | 5;
export type IpcClass = 1 | 2 | 3;
export type TraceabilityLevel = 0 | 1 | 2 | 3 | 4;
export type CoatingMaterial = 'AR' | 'ER' | 'SR' | 'UR';
export type StencilType = 'SS Laser' | 'Nano' | 'Electro' | 'Stepped' | 'None';
export type DimensionUnit = 'in' | 'mm';
export type QuoteStatus = 'Draft' | 'Submitted' | 'Won' | 'Lost';
export type BomCategory =
  | 'SMD'
  | 'TH'
  | 'Mechanical'
  | 'Chemical'
  | 'Cable'
  | 'PCB'
  | 'LabelPack'
  | 'DNP';
export type ThRouting = 'BW' | 'SS' | 'AW';

export type MechanicalCategory =
  | 'Rail & Panel Assembly'
  | 'Hardware & Fasteners'
  | 'Wires, Cables & Harnesses'
  | 'Tie-Wrap, Lacing & Dress'
  | 'Chemicals, Adhesives & Thermal'
  | 'Enclosure Modifications'
  | 'Mechanical / Electrical Tests'
  | 'Label, Bag/Tag & Pack';

export interface BaseProcessTimes {
  // Stockroom (sec)
  stkKitPerCodeSec: number;

  // SMT (sec or mm²/sec)
  smtKitPerCodeSec: number;
  smtSetupPerCodeSec: number;
  aoiSpeedMm2PerSec: number;
  smtPerComponentSec: number;
  smtStencilPrintSec: number;
  doubleSidedFactor: number;
  smtPrintSetupSec: number;
  spiAoiSetupSec: number;
  spiSpeedMm2PerSec: number;
  xrayPerPartSec: number;
  smtHandSolderPerPartSec: number;
  aoiProgramPerCodeSec: number;
  smtProgramPerCodeSec: number;

  // Thru-Hole & Prep (sec)
  prepPerCodeSec: number;
  prepPerPartSec: number;
  milSpecPrepPerPartSec: number;
  bwPerPartSec: number;
  bwSetupPerCodeSec: number;
  awHandSolderPerPartSec: number;
  awSetupSec: number;
  awTrimTouchUpPerPartSec: number;
  awInstallPerPartSec: number;
  awInspectionSec: number;

  // Wave & Selective Solder (sec)
  waveRunSec: number;
  waveOnePieceSec: number;
  waveSetupSec: number;
  waveLoadUnloadSec: number;
  ssPerPartSec: number;
  ssSetupSec: number;
  ssPerPinSec: number;
  ssLoadUnloadSec: number;
  ssProgramPerCodeSec: number;

  // Conformal Coating (sec or mm²/sec)
  ccSpeedMm2PerSec: number;
  ccMaskedPartSec: number;
  ccSetupSec: number;

  // Wash (sec or mm²)
  washSpeedMm2PerSec: number;
  washBasketMm2: number;
  washLoadUnloadPerBasketSec: number;
  washSetupSec: number;
  washLoadPerPcbSec: number;
  manualWashDivisorMm2: number;
  manualWashBaseSec: number;

  // Depanel & Final Assembly (sec)
  railDepanelSec: number;
  routeDepanelSec: number;
  labelSec: number;
  packagingSec: number;

  // Test & Flying Probe (sec & $/hr)
  fpSecPerNet: number;
  fpDebugSecPerNet: number;
  fpDebugHourlyRate: number;
  cadGenBaseSec: number;
  cadGenSecPerNet: number;
  cadGenHourlyRate: number;
}

export type IpcMatrixKey =
  | 'standard'
  | 'smt'
  | 'xray'
  | 'smtHand'
  | 'bw'
  | 'wave'
  | 'cc'
  | 'mech'
  | 'programming'
  | 'aw'
  | 'aoi'
  | 'wash'
  | 'ss';

export type TraceMatrixKey =
  | 'standard'
  | 'stockroom'
  | 'smtKit'
  | 'smt'
  | 'ssWaveCc'
  | 'aw';

export interface DepartmentConfig {
  id: DepartmentId;
  label: string;
  group: string;
  category: 'standard' | 'test';
  hourlyRate: number;
  defaultLearningCurve: number;
  applyLearningCurve: boolean;
  applyIpc: boolean;
  applyTraceability: boolean;
  ipcKey: IpcMatrixKey;
  traceKey: TraceMatrixKey;
}

export type ComplexityTable = Record<ComplexityLevel, number>;

export interface ComplexityTables {
  smtBw: ComplexityTable;
  aw: ComplexityTable;
  ss: ComplexityTable;
  smtHand: ComplexityTable;
  wash: ComplexityTable;
  test: ComplexityTable;
  flyingProbe: ComplexityTable;
  mechanical: ComplexityTable;
}

export type IpcRow = Record<IpcMatrixKey, number>;
export type TraceRow = Record<TraceMatrixKey, number>;

export interface RateStandards {
  mfgOhRate: number;
  nreOhRate: number;
  nreBlendedRate: number;
  nreMarkupPct: number;
  stencilCosts: Record<StencilType, number>;
}

export interface MechanicalOperation {
  id: string;
  category: MechanicalCategory;
  name: string;
  setupMinutes: number;
  runMinutesPerUnit: number;
  unitLabel: string;
  notes?: string;
}

export interface NrePcbDocTemplate {
  id: string;
  label: string;
  defaultHours: number;
}

export interface NreMechDocTier {
  id: string;
  label: string;
  pageRange: string;
  defaultHours: number;
  notes?: string;
}

export type LearningCurveModel = 'wright-dejong' | 'wright' | 'crawford';

export interface LearningCurveConfig {
  model: LearningCurveModel;
  incompressibilityFactor: number; // DeJong M in [0, 0.9], default 0.50
  plateauQty: number; // 0 = no cap, default 1000
}

export interface DifficultyPreset {
  id: string;
  name: string;
  description: string;
  learningCurve: number | null;
  globalDifficultyFactor: number;
  defaultIpcClass?: IpcClass;
  defaultComplexity?: ComplexityLevel;
  builtIn?: boolean;
}

export interface BrandingConfig {
  companyName: string;
  appSubtitle: string;
  quotePrefix: string;
}

export type BomColumnField =
  | 'level'
  | 'findNumber'
  | 'customerPartNumber'
  | 'partType'
  | 'refDes'
  | 'mpn'
  | 'manufacturer'
  | 'description'
  | 'packageFootprint'
  | 'qty'
  | 'subQty'
  | 'uom'
  | 'dnp';

export type BomColumnMapping = Record<BomColumnField, number | null>;

export interface CustomerBomTemplate {
  id: string;
  customer: string;
  templateName: string;
  sheetNameHint?: string;
  headerRowOffset: number;
  consolidate: boolean;
  columnHeaders: Partial<Record<BomColumnField, string>>;
  columnIndices: BomColumnMapping;
  headerFingerprint: string[];
  updatedAt: string;
}

export interface ProcessStandards {
  version: string;
  baseTimes: BaseProcessTimes;
  coatingFactors: Record<CoatingMaterial, number>;
  departments: DepartmentConfig[];
  complexityTables: ComplexityTables;
  ipcMatrix: Record<IpcClass, IpcRow>;
  traceabilityMatrix: Record<TraceabilityLevel, TraceRow>;
  rates: RateStandards;
  learningCurve: LearningCurveConfig;
  mechanicalCatalog: MechanicalOperation[];
  nrePcbDocTemplates: NrePcbDocTemplate[];
  nreMechDocTiers: NreMechDocTier[];
  difficultyPresets: DifficultyPreset[];
  branding: BrandingConfig;
  bomTemplates: CustomerBomTemplate[];
}

export interface QtyTierInput {
  id: string;
  quoteQty: number;
  kitQty: number;
}

export interface MechanicalLineItem {
  id: string;
  station: string;
  description: string;
  category: MechanicalCategory;
  operationId: string | null;
  operationName: string;
  setupMinutesOverride: number | null;
  runMinutesOverride: number | null;
  quantity: number;
  complexity: ComplexityLevel;
  sourceBomItemId?: string;
}

export interface MechanicalLevel {
  id: string;
  name: string;
  description: string;
  qtyPerTopAssembly: number;
  items: MechanicalLineItem[];
}

export interface NreSupportItem {
  id: string;
  templateId: string | null;
  description: string;
  hours: number;
  additionalHours: number;
}

export interface NreToolingItem {
  id: string;
  description: string;
  qty: number;
  costPer: number;
  isStencil?: boolean;
  stencilType?: StencilType;
}

export interface MechanicalNreData {
  docTierId: string;
  docHoursOverride: number | null;
  customerEngAdderHours: number;
  customerEngNotes: string;
  as9102FaiHours: number;
  fixtures: Array<{
    id: string;
    description: string;
    qty: number;
    costPer: number;
  }>;
}

export interface DepartmentOverride {
  hourlyRate?: number;
  learningCurve?: number;
  timeMultiplier?: number;
}

export interface QuoteOverrides {
  presetId: string | null;
  globalLearningCurve: number | null;
  globalDifficultyFactor: number;
  mfgOhRate: number | null;
  nreOhRate: number | null;
  nreBlendedRate: number | null;
  nreMarkupPct: number | null;
  baseTimes: Partial<Record<keyof BaseProcessTimes, number>>;
  departments: Partial<Record<DepartmentId, DepartmentOverride>>;
}

export type ClassificationConfidence = 'high' | 'medium' | 'low';
export type ClassificationSource = 'cache' | 'heuristic' | 'digikey' | 'mouser' | 'findchips' | 'manual';

export interface BomAlternate {
  manufacturer: string;
  mpn: string;
  customerPartNumber?: string;
  status?: string;
  notes?: string;
}

export interface BomLineItem {
  id: string;
  rowNumber: number;
  level: string;
  assemblyGroup: string;
  findNumber: string;
  customerPartNumber: string;
  partType: string;
  uom: string;
  refDes: string;
  refDesList: string[];
  mpn: string;
  manufacturer: string;
  alternates: BomAlternate[];
  mergedRowCount: number;
  description: string;
  packageFootprint: string;
  rawQty: string;
  qtyPerAssembly: number;
  isAsRequired: boolean;
  dnpRaw: string;
  category: BomCategory;
  thRouting: ThRouting | null;
  pinCount: number;
  xrayFlag: boolean;
  finePitchFlag: boolean;
  handSolderSmtFlag: boolean;
  milSpecPrepFlag: boolean;
  suggestedMechOpId: string | null;
  confidence: ClassificationConfidence;
  source: ClassificationSource;
  rememberMpn: boolean;
  apiNotes?: string;
  datasheetUrl?: string;
  productUrl?: string;
}

export interface QuoteRevisionSnapshot {
  id: string;
  revisionLabel: string;
  savedAt: string;
  note: string;
  summaryHrsUnit: number;
  summaryBurdenedUnit: number;
  summaryNrePrice: number;
  snapshot: Omit<QuoteRecord, 'revisions'>;
}

export interface QuoteRecord {
  id: string;
  quoteNumber: string;
  customer: string;
  productName: string;
  partNumber: string;
  assemblyRev: string;
  bomRev: string;
  quoteNeededBy: string;
  status: QuoteStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;

  // Assembly & Standards
  totalCodes: number;
  ipcClass: IpcClass;
  traceabilityLevel: TraceabilityLevel;
  as9102FaiRequired: boolean;

  // Board / Panel Geometry
  boardUnit: DimensionUnit;
  boardLength: number;
  boardWidth: number;
  panelUnit: DimensionUnit;
  panelLength: number;
  panelWidth: number;
  panelQty: number;
  totalRails: number;
  totalRouteTabs: number;

  // Quantity Tiers (up to 8)
  qtyTiers: QtyTierInput[];

  // SMT Data
  smt: {
    machineBuild: boolean;
    codes: number;
    parts: number;
    sides: 1 | 2;
    complexity: ComplexityLevel;
    xrayParts: number;
    handSolder: boolean;
    handSolderParts: number;
    handSolderComplexity: ComplexityLevel;
  };

  // Thru-Hole & Prep Data
  thruHole: {
    bwAssembly: boolean;
    bwCodes: number;
    bwComponents: number;
    bwSides: 1 | 2;
    bwComplexity: ComplexityLevel;
    preppedPartsKitting: boolean;
    preppedCodes: number;
    preppedPartsPer: number;
    preppedMilSpecPartsPer: number;
  };

  // Wave / Selective Solder
  waveSs: {
    wave: boolean;
    waveSides: 1 | 2;
    waveFixtures: boolean;
    selectiveSolder: boolean;
    ssSides: 1 | 2;
    ssParts: number;
    ssPinsToSolder: number;
    ssComplexity: ComplexityLevel;
  };

  // After-Wave (AW)
  aw: {
    enabled: boolean;
    complexity: ComplexityLevel;
    trimTouchUpParts: number;
    handSolderParts: number;
    installParts: number;
    additionalSecPerUnit: number;
  };

  // Wash
  wash: {
    machineWash: boolean;
    complexity: ComplexityLevel;
    manualWash: boolean;
    additionalManualSec: number;
  };

  // Final Assembly
  finalAssembly: {
    conformalCoating: boolean;
    coatingMaterial: CoatingMaterial;
    coatingSides: 1 | 2;
    maskedAreas: number;
    labels: number;
    packOut: boolean;
    additionalPackOutSec: number;
  };

  // Test / Flying Probe / Programming
  test: {
    enabled: boolean;
    complexity: ComplexityLevel;
    totalTestTimeMin: number;
    ictTimeMin?: number;
    fctTimeMin?: number;
    flyingProbe: boolean;
    fpComplexity: ComplexityLevel;
    fpNets: number;
    cadProvidedForFp: boolean;
    fpTestTimeAddSec: number;
    programming: boolean;
    programTimeMin: number;
  };

  // Mechanical / Box Build
  mechanical: {
    enabled: boolean;
    levels: MechanicalLevel[];
  };

  // NRE
  nre: {
    pcbSupportItems: NreSupportItem[];
    mechNre: MechanicalNreData;
    toolingItems: NreToolingItem[];
    includeFpCadGen: boolean;
    includeFpSetup: boolean;
    fpFixtureCost: number;
  };

  // Per-quote overrides
  overrides: QuoteOverrides;

  // Embedded classified BOM
  bomItems: BomLineItem[];

  // Process Flow Routing & Labor Definitions
  processFlow: ProcessStepInstance[];
  processEdges?: ProcessFlowEdge[];

  // Revision snapshots
  revisions: QuoteRevisionSnapshot[];
}

export interface PartCacheEntry {
  normalizedMpn: string;
  mpn: string;
  manufacturer: string;
  description: string;
  packageCase: string;
  mountingType: string;
  category: BomCategory;
  thRouting: ThRouting | null;
  pinCount: number;
  xrayFlag: boolean;
  finePitchFlag: boolean;
  suggestedMechOpId: string | null;
  source: ClassificationSource;
  datasheetUrl?: string;
  productUrl?: string;
  updatedAt: string;
}

export interface ApiConfig {
  digikeyClientId: string;
  digikeyClientSecret: string;
  digikeySandbox: boolean;
  mouserApiKey: string;
  enableFindChipsFallback: boolean;
}

export interface TierDepartmentResult {
  id: DepartmentId;
  label: string;
  group: string;
  category: 'standard' | 'test';
  hourlyRate: number;
  learningCurve: number;
  ipcFactor: number;
  traceFactor: number;
  timeMultiplier: number;
  isOverridden: boolean;
  secPerUnit: number;
  hrsPerUnit: number;
  costPerUnit: number;
}

export interface QtyTierResult {
  id: string;
  label: string;
  isControl: boolean;
  quoteQty: number;
  kitQty: number;
  effectiveKitQty: number;
  kitCount: number;
  panelDivisibleWarning: boolean;
  departments: TierDepartmentResult[];
  stdLaborSecPerUnit: number;
  stdLaborHrsPerUnit: number;
  stdLaborCostPerUnit: number;
  testProgSecPerUnit: number;
  testProgHrsPerUnit: number;
  testProgCostPerUnit: number;
  mfgOhRate: number;
  mfgOhCostPerUnit: number;
  totalBurdenedLaborPerUnit: number;
  stdOrderTotal: number;
  burdenedOrderTotal: number;
}

export interface MechanicalItemResult {
  itemId: string;
  levelId: string;
  setupMin: number;
  runMinPerUnit: number;
  complexityFactor: number;
  totalRunMinPerLevelUnit: number;
  totalSetupMinPerLevel: number;
  setupOverridden: boolean;
  runOverridden: boolean;
}

export interface MechanicalLevelResult {
  levelId: string;
  name: string;
  qtyPerTopAssembly: number;
  runMinPerTopUnit: number;
  setupMinPerTopLot: number;
  items: MechanicalItemResult[];
}

export interface NreResult {
  pcbSupportHours: number;
  pcbSupportCost: number;
  mechDocHours: number;
  mechSupportHours: number;
  mechSupportCost: number;
  totalSupportHours: number;
  totalSupportCost: number;
  nreOhRate: number;
  supportOhCost: number;
  totalSupportAndOh: number;
  toolingCost: number;
  mechFixtureCost: number;
  fpCadGenCost: number;
  fpDebugCost: number;
  fpFixtureCost: number;
  totalToolingCost: number;
  totalNreBeforeMarkup: number;
  markupPct: number;
  markupAmount: number;
  nrePrice: number;
}

export interface QuoteCalculationResult {
  boardAreaMm2: number;
  panelAreaMm2: number;
  maxBoardsPerWashBasket: number;
  controlTier: QtyTierResult;
  tiers: QtyTierResult[];
  mechanicalLevels: MechanicalLevelResult[];
  mechanicalTotalRunMinPerTopUnit: number;
  mechanicalTotalSetupMinPerTopLot: number;
  mechanicalTotalHrsPerTopUnitAtPrimaryTier: number;
  nre: NreResult;
  overrideCount: number;
}

export interface SuggestedMechanicalItem {
  bomItemId: string;
  assemblyGroup: string;
  mpn: string;
  description: string;
  qty: number;
  isAsRequired: boolean;
  suggestedOperationId: string;
  suggestedOperationName: string;
  suggestedCategory: MechanicalCategory;
}

export interface BomSummary {
  totalLines: number;
  activeCodes: number;
  smdCodes: number;
  smdParts: number;
  xrayParts: number;
  finePitchParts: number;
  handSolderSmtParts: number;
  thCodes: number;
  thParts: number;
  bwCodes: number;
  bwParts: number;
  ssCodes: number;
  ssParts: number;
  ssPins: number;
  awCodes: number;
  awParts: number;
  milSpecPrepParts: number;
  mechCodes: number;
  mechParts: number;
  chemicalCodes: number;
  chemicalArLines: number;
  cableCodes: number;
  cableParts: number;
  pcbCodes: number;
  labelPackCodes: number;
  labelPackParts: number;
  dnpCodes: number;
  suggestedComplexity: ComplexityLevel;
  suggestedMechanicalItems: SuggestedMechanicalItem[];
  lowConfidenceCount: number;
}

export type ProcessStageId =
  | 'incoming'
  | 'kitting'
  | 'prep'
  | 'smt'
  | 'thru_hole'
  | 'wash_finish'
  | 'test_rework'
  | 'mech_ship';

export type ProcessStepTypeId =
  | 'recv_cots'
  | 'recv_drawing'
  | 'inventory'
  | 'smt_kit'
  | 'th_kit'
  | 'mech_kit'
  | 'comp_prep'
  | 'board_prep_uid'
  | 'smt'
  | 'secondary_ops'
  | 'modification'
  | 'th_insertion_bw'
  | 'wave'
  | 'selective_solder'
  | 'depanel_router'
  | 'depanel_vscore'
  | 'wash_machine'
  | 'wash_manual'
  | 'after_wave'
  | 'labeling'
  | 'test_ict'
  | 'test_fct'
  | 'test_fpt'
  | 'test_programming'
  | 'rework'
  | 'mech_assembly'
  | 'mech_test'
  | 'commissioning'
  | 'final_inspection'
  | 'packaging'
  | 'shipping'
  | 'custom';

export type ProcessValueClass = 'VA' | 'NVA';
export type ProcessCalcMode = 'engine' | 'manual';

export interface ProcessStepEngineParams {
  // SMT
  smtMachineBuild?: boolean;
  smtCodes?: number;
  smtParts?: number;
  smtSides?: 1 | 2;
  smtComplexity?: ComplexityLevel;
  smtXrayParts?: number;
  smtHandSolder?: boolean;
  smtHandSolderParts?: number;
  smtHandSolderComplexity?: ComplexityLevel;

  // Thru-Hole B/W
  bwCodes?: number;
  bwComponents?: number;
  bwSides?: 1 | 2;
  bwComplexity?: ComplexityLevel;

  // Component Prep
  preppedCodes?: number;
  preppedPartsPer?: number;
  preppedMilSpecPartsPer?: number;

  // Wave & Selective Solder
  waveSides?: 1 | 2;
  waveFixtures?: boolean;
  ssSides?: 1 | 2;
  ssParts?: number;
  ssPinsToSolder?: number;
  ssComplexity?: ComplexityLevel;

  // After-Wave
  awTrimTouchUpParts?: number;
  awHandSolderParts?: number;
  awInstallParts?: number;
  awAdditionalSecPerUnit?: number;
  awComplexity?: ComplexityLevel;

  // Secondary Ops / Conformal Coating
  conformalCoating?: boolean;
  coatingMaterial?: CoatingMaterial;
  coatingSides?: 1 | 2;
  maskedAreas?: number;

  // Depanel
  routeTabs?: number;
  rails?: number;

  // Wash
  washComplexity?: ComplexityLevel;
  additionalManualWashSec?: number;

  // Labeling / Packaging
  labels?: number;
  additionalPackOutSec?: number;

  // Test
  ictTimeMin?: number;
  fctTimeMin?: number;
  testComplexity?: ComplexityLevel;
  fpNets?: number;
  fpTestTimeAddSec?: number;
  fpComplexity?: ComplexityLevel;
  programTimeMin?: number;

  // Mechanical Assembly ('ALL' or specific MechanicalLevel.id)
  mechLevelId?: string;
}

export type ProcessPortSide = 'top' | 'right' | 'bottom' | 'left';
export type ProcessEdgeStyle = 'solid' | 'dashed';

export interface ProcessFlowEdge {
  id: string;
  sourceStepId: string;
  targetStepId: string;
  sourcePort?: ProcessPortSide;
  targetPort?: ProcessPortSide;
  label?: string;
  style?: ProcessEdgeStyle;
}

export interface ProcessStepInstance {
  id: string;
  typeId: ProcessStepTypeId;
  opNumber: number;
  label: string;
  stage: ProcessStageId;
  category: 'standard' | 'test';
  applyLabor: boolean;
  valueClass: ProcessValueClass;
  calcMode: ProcessCalcMode;
  setupMinPerLot: number;
  runSecPerUnit: number;
  perCodeSec: number;
  codeCountOverride: number | null;
  complexity: ComplexityLevel;
  hourlyRateOverride: number | null;
  learningCurveOverride: number | null;
  applyLearningCurve: boolean;
  applyIpc: boolean;
  applyTraceability: boolean;
  timeMultiplier: number;
  notes: string;
  engineParams?: ProcessStepEngineParams;
  position?: { x: number; y: number };
}

export interface ProcessStepSubDetail {
  label: string;
  secPerUnit: number;
  costPerUnit: number;
}

export interface ProcessStepTierResult {
  stepId: string;
  typeId: ProcessStepTypeId;
  opNumber: number;
  label: string;
  stage: ProcessStageId;
  category: 'standard' | 'test';
  applyLabor: boolean;
  valueClass: ProcessValueClass;
  calcMode: ProcessCalcMode;
  hourlyRate: number;
  learningCurve: number;
  applyLearningCurve: boolean;
  ipcFactor: number;
  traceFactor: number;
  secPerUnit: number;
  hrsPerUnit: number;
  directCostPerUnit: number;
  burdenedCostPerUnit: number;
  subDetails?: ProcessStepSubDetail[];
}

export interface ProcessTierCalculationResult {
  id: string;
  label: string;
  isControl: boolean;
  quoteQty: number;
  kitQty: number;
  effectiveKitQty: number;
  kitCount: number;
  panelDivisibleWarning: boolean;
  steps: ProcessStepTierResult[];
  vaSecPerUnit: number;
  vaHrsPerUnit: number;
  vaDirectCostPerUnit: number;
  vaBurdenedCostPerUnit: number;
  nvaSecPerUnit: number;
  nvaHrsPerUnit: number;
  nvaDirectCostPerUnit: number;
  nvaBurdenedCostPerUnit: number;
  vaPct: number;
  stdLaborSecPerUnit: number;
  stdLaborHrsPerUnit: number;
  stdLaborCostPerUnit: number;
  testProgSecPerUnit: number;
  testProgHrsPerUnit: number;
  testProgCostPerUnit: number;
  mfgOhRate: number;
  mfgOhCostPerUnit: number;
  totalBurdenedLaborPerUnit: number;
  stdOrderTotal: number;
  burdenedOrderTotal: number;
}

export interface ProcessFlowCalculationResult {
  boardAreaMm2: number;
  panelAreaMm2: number;
  maxBoardsPerWashBasket: number;
  controlTier: ProcessTierCalculationResult;
  tiers: ProcessTierCalculationResult[];
  mechanicalLevels: MechanicalLevelResult[];
  mechanicalTotalRunMinPerTopUnit: number;
  mechanicalTotalSetupMinPerTopLot: number;
  mechanicalTotalHrsPerTopUnitAtPrimaryTier: number;
  nre: NreResult;
  overrideCount: number;
  activeStepCount: number;
  laborStepCount: number;
  vaStepCount: number;
  nvaStepCount: number;
}

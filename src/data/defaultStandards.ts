import type {
  ApiConfig,
  ComplexityLevel,
  DepartmentConfig,
  MechanicalCategory,
  MechanicalOperation,
  ProcessStandards,
  QuoteRecord,
} from '../types/quote';
import { buildFlowFromTypeIds } from './processCatalog';
import { ensureFlowGraphInitialized } from '../utils/processFlowGraph';

export const MECHANICAL_CATEGORIES: MechanicalCategory[] = [
  'Rail & Panel Assembly',
  'Hardware & Fasteners',
  'Wires, Cables & Harnesses',
  'Tie-Wrap, Lacing & Dress',
  'Chemicals, Adhesives & Thermal',
  'Enclosure Modifications',
  'Mechanical / Electrical Tests',
  'Label, Bag/Tag & Pack',
];

export const DEFAULT_DEPARTMENTS: DepartmentConfig[] = [
  { id: 'stockroom', label: 'Stockroom', group: 'Prep & Kitting', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.92, applyLearningCurve: true, applyIpc: false, applyTraceability: true, ipcKey: 'standard', traceKey: 'stockroom' },
  { id: 'prep', label: 'Prep', group: 'Prep & Kitting', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.88, applyLearningCurve: true, applyIpc: true, applyTraceability: true, ipcKey: 'bw', traceKey: 'standard' },
  { id: 'smtKit', label: 'SMT Kit', group: 'SMT', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.92, applyLearningCurve: true, applyIpc: false, applyTraceability: true, ipcKey: 'standard', traceKey: 'smtKit' },
  { id: 'smtSetup', label: 'SMT Setup', group: 'SMT', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.92, applyLearningCurve: true, applyIpc: true, applyTraceability: true, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'smtPrintSetup', label: 'SMT Print Setup', group: 'SMT', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.92, applyLearningCurve: true, applyIpc: true, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'smtPrint', label: 'SMT Print', group: 'SMT', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: true, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'smt', label: 'SMT Placement', group: 'SMT', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: true, applyTraceability: true, ipcKey: 'smt', traceKey: 'smt' },
  { id: 'aoi', label: 'AOI', group: 'Inspection', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: true, applyTraceability: false, ipcKey: 'aoi', traceKey: 'standard' },
  { id: 'spiSetup', label: 'SPI + Setup', group: 'Inspection', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: true, applyTraceability: false, ipcKey: 'smt', traceKey: 'standard' },
  { id: 'xray', label: 'X-Ray Inspection', group: 'Inspection', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.92, applyLearningCurve: true, applyIpc: true, applyTraceability: false, ipcKey: 'xray', traceKey: 'standard' },
  { id: 'smtHand', label: 'SMT Hand Solder', group: 'SMT', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.88, applyLearningCurve: true, applyIpc: true, applyTraceability: true, ipcKey: 'smtHand', traceKey: 'standard' },
  { id: 'bw', label: 'BW (Before Wave)', group: 'Thru-Hole', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.85, applyLearningCurve: true, applyIpc: true, applyTraceability: true, ipcKey: 'bw', traceKey: 'standard' },
  { id: 'ss', label: 'Selective Solder (SS)', group: 'Thru-Hole', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: true, applyTraceability: true, ipcKey: 'ss', traceKey: 'ssWaveCc' },
  { id: 'wave', label: 'Wave Solder', group: 'Thru-Hole', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: true, applyTraceability: true, ipcKey: 'wave', traceKey: 'ssWaveCc' },
  { id: 'conformalCoating', label: 'Conformal Coating', group: 'Final Assembly', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.92, applyLearningCurve: true, applyIpc: true, applyTraceability: false, ipcKey: 'cc', traceKey: 'ssWaveCc' },
  { id: 'mech', label: 'Mechanical / Box Build', group: 'Mechanical', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.85, applyLearningCurve: true, applyIpc: true, applyTraceability: false, ipcKey: 'mech', traceKey: 'standard' },
  { id: 'wash', label: 'Wash', group: 'Final Assembly', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.9, applyLearningCurve: true, applyIpc: true, applyTraceability: false, ipcKey: 'wash', traceKey: 'standard' },
  { id: 'aw', label: 'AW (After Wave)', group: 'Thru-Hole', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.85, applyLearningCurve: true, applyIpc: true, applyTraceability: true, ipcKey: 'aw', traceKey: 'aw' },
  { id: 'depanel', label: 'Depanel', group: 'Final Assembly', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.9, applyLearningCurve: true, applyIpc: true, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'labels', label: 'Labels', group: 'Final Assembly', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.9, applyLearningCurve: true, applyIpc: true, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'packaging', label: 'Packaging', group: 'Final Assembly', category: 'standard', hourlyRate: 60, defaultLearningCurve: 0.9, applyLearningCurve: true, applyIpc: false, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'testProg', label: 'Test - Programming', group: 'Test & Programming', category: 'test', hourlyRate: 70, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: false, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'test', label: 'Test (ICT / Functional)', group: 'Test & Programming', category: 'test', hourlyRate: 70, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: true, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
  { id: 'flyingProbe', label: 'Flying Probe', group: 'Test & Programming', category: 'test', hourlyRate: 70, defaultLearningCurve: 0.95, applyLearningCurve: false, applyIpc: false, applyTraceability: false, ipcKey: 'standard', traceKey: 'standard' },
];

export const DEFAULT_MECHANICAL_CATALOG: MechanicalOperation[] = [
  // Rail & Panel Assembly
  { id: 'rail-cut-rails', category: 'Rail & Panel Assembly', name: 'Cut DIN Rails', setupMinutes: 3, runMinutesPerUnit: 3.24, unitLabel: 'cut', notes: 'Rev 3.8.4 Mechanical/Sheet2' },
  { id: 'rail-cut-duct', category: 'Rail & Panel Assembly', name: 'Cut Wire Duct', setupMinutes: 3, runMinutesPerUnit: 3.2, unitLabel: 'cut', notes: 'Sheet2 baseline' },
  { id: 'rail-mod-duct', category: 'Rail & Panel Assembly', name: 'Modify Wire Duct', setupMinutes: 2, runMinutesPerUnit: 2.16, unitLabel: 'loc', notes: 'Rev 3.8.4 Mechanical' },
  { id: 'rail-asm-tb', category: 'Rail & Panel Assembly', name: 'Assemble Terminal Block on Rail', setupMinutes: 1, runMinutesPerUnit: 0.32, unitLabel: 'ea' },
  { id: 'rail-asm-cb', category: 'Rail & Panel Assembly', name: 'Assemble Circuit Breaker on Rail', setupMinutes: 1, runMinutesPerUnit: 0.32, unitLabel: 'ea' },
  { id: 'rail-asm-ps', category: 'Rail & Panel Assembly', name: 'Assemble Power Supply on Rail', setupMinutes: 1, runMinutesPerUnit: 0.32, unitLabel: 'ea' },
  { id: 'rail-label-comp', category: 'Rail & Panel Assembly', name: 'Label TB / CB / PS (per label)', setupMinutes: 1, runMinutesPerUnit: 0.32, unitLabel: 'label' },
  { id: 'rail-install-screw', category: 'Rail & Panel Assembly', name: 'Install DIN Rail (per screw)', setupMinutes: 2, runMinutesPerUnit: 0.45, unitLabel: 'screw' },
  { id: 'rail-rem-cb', category: 'Rail & Panel Assembly', name: 'Remove CB from Rail', setupMinutes: 0, runMinutesPerUnit: 0.32, unitLabel: 'ea' },
  { id: 'rail-rem-tb', category: 'Rail & Panel Assembly', name: 'Remove TB from Rail', setupMinutes: 0, runMinutesPerUnit: 0.32, unitLabel: 'ea' },
  { id: 'rail-rem-ps', category: 'Rail & Panel Assembly', name: 'Remove PS from Rail', setupMinutes: 0, runMinutesPerUnit: 0.32, unitLabel: 'ea' },

  // Hardware & Fasteners
  { id: 'hw-standoffs', category: 'Hardware & Fasteners', name: 'Install Standoffs / PEMs / Spacers', setupMinutes: 2, runMinutesPerUnit: 0.43, unitLabel: 'ea' },
  { id: 'hw-small', category: 'Hardware & Fasteners', name: 'Small Hardware (Screws / Nuts / Washers)', setupMinutes: 2, runMinutesPerUnit: 0.43, unitLabel: 'ea' },
  { id: 'hw-large', category: 'Hardware & Fasteners', name: 'Large Hardware / Brackets / Heatsinks', setupMinutes: 3, runMinutesPerUnit: 1.08, unitLabel: 'ea' },
  { id: 'hw-torque-seal', category: 'Hardware & Fasteners', name: 'Torque-Critical Fastener + Torque Seal', setupMinutes: 3, runMinutesPerUnit: 0.85, unitLabel: 'ea', notes: 'Calibrated driver + paint witness mark' },
  { id: 'hw-rivets', category: 'Hardware & Fasteners', name: 'Install Rivets', setupMinutes: 4, runMinutesPerUnit: 0.76, unitLabel: 'ea' },
  { id: 'hw-pcb-chassis', category: 'Hardware & Fasteners', name: 'Mount PCB to Chassis / Sub-Panel', setupMinutes: 3, runMinutesPerUnit: 1.5, unitLabel: 'board' },
  { id: 'hw-panel-mount', category: 'Hardware & Fasteners', name: 'Install Panel-Mount Switch / Connector / Fan', setupMinutes: 3, runMinutesPerUnit: 2.0, unitLabel: 'ea' },

  // Wires, Cables & Harnesses
  { id: 'wire-csct', category: 'Wires, Cables & Harnesses', name: 'Cut / Strip / Crimp / Label (per wire)', setupMinutes: 5, runMinutesPerUnit: 4.5, unitLabel: 'wire' },
  { id: 'wire-harness-conn', category: 'Wires, Cables & Harnesses', name: 'Harness / Connector Termination', setupMinutes: 5, runMinutesPerUnit: 2.16, unitLabel: 'conn' },
  { id: 'wire-ribbon', category: 'Wires, Cables & Harnesses', name: 'Ribbon Cable Assembly', setupMinutes: 5, runMinutesPerUnit: 6.48, unitLabel: 'cable' },
  { id: 'wire-routing', category: 'Wires, Cables & Harnesses', name: 'Wire / Harness Routing & Termination', setupMinutes: 3, runMinutesPerUnit: 0.86, unitLabel: 'wire' },
  { id: 'wire-sleeving', category: 'Wires, Cables & Harnesses', name: 'Install Sleeving / Expandable Mesh', setupMinutes: 2, runMinutesPerUnit: 1.62, unitLabel: 'cable' },
  { id: 'wire-braiding', category: 'Wires, Cables & Harnesses', name: 'Braiding Application', setupMinutes: 5, runMinutesPerUnit: 2.5, unitLabel: 'cable', notes: 'Estimated default (was blank in Sheet2)' },
  { id: 'wire-spiral-wrap', category: 'Wires, Cables & Harnesses', name: 'Spiral Wrapping', setupMinutes: 2, runMinutesPerUnit: 1.5, unitLabel: 'bundle', notes: 'Estimated default (was blank in Sheet2)' },
  { id: 'wire-tin', category: 'Wires, Cables & Harnesses', name: 'Tin Wires (per wire)', setupMinutes: 3, runMinutesPerUnit: 0.75, unitLabel: 'wire' },
  { id: 'wire-heat-shrink', category: 'Wires, Cables & Harnesses', name: 'Heat-Shrink Application', setupMinutes: 2, runMinutesPerUnit: 2.15, unitLabel: 'loc' },
  { id: 'wire-ultrasonic', category: 'Wires, Cables & Harnesses', name: 'Ultrasonic Welding', setupMinutes: 15, runMinutesPerUnit: 1.5, unitLabel: 'weld', notes: 'Estimated default (was blank in Sheet2)' },

  // Tie-Wrap, Lacing & Dress
  { id: 'tie-base', category: 'Tie-Wrap, Lacing & Dress', name: 'Apply Tie-Wrap Base / Anchor', setupMinutes: 1, runMinutesPerUnit: 0.32, unitLabel: 'ea' },
  { id: 'tie-wrap', category: 'Tie-Wrap, Lacing & Dress', name: 'Apply Tie-Wraps / Cable Ties', setupMinutes: 1, runMinutesPerUnit: 0.43, unitLabel: 'ea' },
  { id: 'tie-lacing', category: 'Tie-Wrap, Lacing & Dress', name: 'Lacing Application (IPC/WHMA-A-620)', setupMinutes: 5, runMinutesPerUnit: 2.0, unitLabel: 'loc', notes: 'Estimated default (was blank in Sheet2)' },
  { id: 'tie-dress', category: 'Tie-Wrap, Lacing & Dress', name: 'Dress Cables (per bundle)', setupMinutes: 1, runMinutesPerUnit: 0.76, unitLabel: 'bundle' },

  // Chemicals, Adhesives & Thermal
  { id: 'chem-thermal', category: 'Chemicals, Adhesives & Thermal', name: 'Apply Thermal Compound / TIM Pad', setupMinutes: 3, runMinutesPerUnit: 2.16, unitLabel: 'loc' },
  { id: 'chem-grease', category: 'Chemicals, Adhesives & Thermal', name: 'Apply Grease / Lubricant', setupMinutes: 2, runMinutesPerUnit: 2.16, unitLabel: 'loc' },
  { id: 'chem-loctite', category: 'Chemicals, Adhesives & Thermal', name: 'Apply Loctite / Threadlocker', setupMinutes: 2, runMinutesPerUnit: 0.35, unitLabel: 'fastener' },
  { id: 'chem-rtv', category: 'Chemicals, Adhesives & Thermal', name: 'Apply RTV / Silicone / Staking Adhesive', setupMinutes: 5, runMinutesPerUnit: 1.75, unitLabel: 'loc' },
  { id: 'chem-potting', category: 'Chemicals, Adhesives & Thermal', name: 'Potting / Encapsulation (Mix & Dispense)', setupMinutes: 15, runMinutesPerUnit: 4.5, unitLabel: 'unit', notes: 'Estimated default (was blank in Sheet2)' },
  { id: 'chem-paint', category: 'Chemicals, Adhesives & Thermal', name: 'Paint / Touch-Up Coating', setupMinutes: 10, runMinutesPerUnit: 5.4, unitLabel: 'loc' },
  { id: 'chem-mask-cure', category: 'Chemicals, Adhesives & Thermal', name: 'Masking / Cure Oven Prep & Unmask', setupMinutes: 10, runMinutesPerUnit: 2.0, unitLabel: 'unit' },

  // Enclosure Modifications
  { id: 'mod-fixture', category: 'Enclosure Modifications', name: 'Fixture Set-Up', setupMinutes: 5, runMinutesPerUnit: 1.62, unitLabel: 'setup' },
  { id: 'mod-drill', category: 'Enclosure Modifications', name: 'Drill / Mod Enclosure (Pilot Incl.)', setupMinutes: 10, runMinutesPerUnit: 4.56, unitLabel: 'hole' },
  { id: 'mod-deburr', category: 'Enclosure Modifications', name: 'De-burr / Paint (per location)', setupMinutes: 3, runMinutesPerUnit: 2.16, unitLabel: 'loc' },
  { id: 'mod-gasket', category: 'Enclosure Modifications', name: 'Install Gasket / EMI Shielding', setupMinutes: 3, runMinutesPerUnit: 2.5, unitLabel: 'ea' },

  // Mechanical / Electrical Tests
  { id: 'test-crimp-height', category: 'Mechanical / Electrical Tests', name: 'Crimp Height Test (per wire)', setupMinutes: 5, runMinutesPerUnit: 0.5, unitLabel: 'wire', notes: 'Estimated default (was blank in Sheet2)' },
  { id: 'test-continuity', category: 'Mechanical / Electrical Tests', name: 'Continuity Test (per wire)', setupMinutes: 5, runMinutesPerUnit: 0.5, unitLabel: 'wire', notes: 'Estimated default (was blank in Sheet2)' },
  { id: 'test-pull', category: 'Mechanical / Electrical Tests', name: 'Computerized Pull Test', setupMinutes: 8, runMinutesPerUnit: 1.0, unitLabel: 'pull', notes: 'Estimated default (was blank in Sheet2)' },
  { id: 'test-hipot', category: 'Mechanical / Electrical Tests', name: 'Hi-Pot / Ground Bond Test', setupMinutes: 10, runMinutesPerUnit: 2.5, unitLabel: 'unit' },
  { id: 'test-torque-fit', category: 'Mechanical / Electrical Tests', name: 'Final Mechanical Torque / Fit Inspection', setupMinutes: 3, runMinutesPerUnit: 1.5, unitLabel: 'unit' },

  // Label, Bag/Tag & Pack
  { id: 'pack-label', category: 'Label, Bag/Tag & Pack', name: 'Apply Label (per label)', setupMinutes: 2, runMinutesPerUnit: 0.86, unitLabel: 'label' },
  { id: 'pack-bag-tag', category: 'Label, Bag/Tag & Pack', name: 'Bag & Tag (ESD / Hardware Kit)', setupMinutes: 2, runMinutesPerUnit: 0.76, unitLabel: 'bag' },
  { id: 'pack-final', category: 'Label, Bag/Tag & Pack', name: 'Final Pack-Out (Box / Foam / Cushion)', setupMinutes: 5, runMinutesPerUnit: 6.48, unitLabel: 'unit' },
];

export const DEFAULT_STANDARDS: ProcessStandards = {
  version: '3.8.4-web-2',
  learningCurve: {
    model: 'wright-dejong',
    incompressibilityFactor: 0.5,
    plateauQty: 1000,
  },
  baseTimes: {
    stkKitPerCodeSec: 130,
    smtKitPerCodeSec: 380,
    smtSetupPerCodeSec: 60,
    aoiSpeedMm2PerSec: 500,
    smtPerComponentSec: 0.45,
    smtStencilPrintSec: 20,
    doubleSidedFactor: 2.5,
    smtPrintSetupSec: 350,
    spiAoiSetupSec: 240,
    spiSpeedMm2PerSec: 700,
    xrayPerPartSec: 20,
    smtHandSolderPerPartSec: 125,
    aoiProgramPerCodeSec: 600,
    smtProgramPerCodeSec: 315,
    prepPerCodeSec: 200,
    prepPerPartSec: 4.5,
    milSpecPrepPerPartSec: 30,
    bwPerPartSec: 7,
    bwSetupPerCodeSec: 20,
    awHandSolderPerPartSec: 60,
    awSetupSec: 120,
    awTrimTouchUpPerPartSec: 2,
    awInstallPerPartSec: 10,
    awInspectionSec: 30,
    waveRunSec: 420,
    waveOnePieceSec: 720,
    waveSetupSec: 720,
    waveLoadUnloadSec: 30,
    ssPerPartSec: 5,
    ssSetupSec: 300,
    ssPerPinSec: 5,
    ssLoadUnloadSec: 30,
    ssProgramPerCodeSec: 300,
    ccSpeedMm2PerSec: 200,
    ccMaskedPartSec: 15,
    ccSetupSec: 1800,
    washSpeedMm2PerSec: 3645,
    washBasketMm2: 200000,
    washLoadUnloadPerBasketSec: 20,
    washSetupSec: 240,
    washLoadPerPcbSec: 10,
    manualWashDivisorMm2: 250,
    manualWashBaseSec: 8,
    railDepanelSec: 5,
    routeDepanelSec: 10,
    labelSec: 15,
    packagingSec: 20,
    fpSecPerNet: 2.5,
    fpDebugSecPerNet: 300,
    fpDebugHourlyRate: 60,
    cadGenBaseSec: 28800,
    cadGenSecPerNet: 60,
    cadGenHourlyRate: 60,
  },
  coatingFactors: {
    AR: 1,
    ER: 3,
    SR: 1.5,
    UR: 1.75,
  },
  departments: structuredClone(DEFAULT_DEPARTMENTS),
  complexityTables: {
    smtBw: { 1: 1, 2: 1.2, 3: 1.4, 4: 1.6, 5: 2 },
    aw: { 1: 1, 2: 1.6, 3: 1.8, 4: 2, 5: 2.1 },
    ss: { 1: 1, 2: 1.6, 3: 1.8, 4: 2, 5: 2.1 },
    smtHand: { 1: 1, 2: 1.2, 3: 1.4, 4: 1.6, 5: 2 },
    wash: { 1: 1, 2: 1.25, 3: 2, 4: 2.5, 5: 3 },
    test: { 1: 1, 2: 1.2, 3: 1.4, 4: 1.6, 5: 2 },
    flyingProbe: { 1: 1, 2: 1.2, 3: 1.4, 4: 1.6, 5: 2 },
    mechanical: { 1: 1, 2: 1.3, 3: 1.6, 4: 2, 5: 2.3 },
  },
  ipcMatrix: {
    1: { standard: 1, smt: 1, xray: 1, smtHand: 1, bw: 1, wave: 1, cc: 1, mech: 1, programming: 1, aw: 1, aoi: 1, wash: 1, ss: 1 },
    2: { standard: 1, smt: 1, xray: 1, smtHand: 1, bw: 1, wave: 1, cc: 1, mech: 1, programming: 1, aw: 1, aoi: 1, wash: 1, ss: 1 },
    3: { standard: 1.75, smt: 1.2, xray: 1.1, smtHand: 1.5, bw: 1.5, wave: 1.1, cc: 1.75, mech: 1.25, programming: 1.5, aw: 1.5, aoi: 1.3, wash: 1.3, ss: 1.5 },
  },
  traceabilityMatrix: {
    0: { standard: 1, stockroom: 1, smtKit: 1, smt: 1, ssWaveCc: 1, aw: 1 },
    1: { standard: 1.2, stockroom: 2, smtKit: 1.1, smt: 1.2, ssWaveCc: 1.1, aw: 1.2 },
    2: { standard: 1.5, stockroom: 2.5, smtKit: 1.2, smt: 1.3, ssWaveCc: 1.1, aw: 1.5 },
    3: { standard: 2, stockroom: 3, smtKit: 1.3, smt: 1.5, ssWaveCc: 1.1, aw: 2 },
    4: { standard: 2.5, stockroom: 3, smtKit: 1.3, smt: 2, ssWaveCc: 1.1, aw: 2.5 },
  },
  rates: {
    mfgOhRate: 2.25,
    nreOhRate: 2.25,
    nreBlendedRate: 60,
    nreMarkupPct: 0.1,
    stencilCosts: {
      'SS Laser': 275,
      Nano: 450,
      Electro: 550,
      Stepped: 475,
      None: 0,
    },
  },
  mechanicalCatalog: structuredClone(DEFAULT_MECHANICAL_CATALOG),
  nrePcbDocTemplates: [
    { id: 'pcb-cad-ss', label: 'New Document with CAD single sided SMT/TH (100-300 parts)', defaultHours: 4 },
    { id: 'pcb-cad-ds', label: 'New Document with CAD double sided SMT/TH (100-300 parts)', defaultHours: 5 },
    { id: 'pcb-gerber-ss', label: 'New Document with Gerber single sided SMT/TH (100-300 parts)', defaultHours: 6 },
    { id: 'pcb-gerber-ds', label: 'New Document with Gerber double sided SMT/TH (100-300 parts)', defaultHours: 8 },
    { id: 'pcb-uprev-none', label: 'Up-rev with no artwork change', defaultHours: 2 },
    { id: 'pcb-uprev-minor', label: 'Up-rev with minor artwork change (copy/paste most info)', defaultHours: 3 },
    { id: 'pcb-uprev-major', label: 'Up-rev with major artwork change (cannot copy/paste)', defaultHours: 8 },
    { id: 'pcb-bom-1-5', label: 'Manual BOM Change (1-5 parts)', defaultHours: 0.25 },
    { id: 'pcb-bom-6-10', label: 'Manual BOM Change (6-10 parts)', defaultHours: 0.5 },
    { id: 'pcb-bom-10plus', label: 'BOM Change >10 parts (input new BOM)', defaultHours: 2 },
  ],
  nreMechDocTiers: [
    { id: 'mech-none', label: 'None / Existing Docs', pageRange: '0 pages', defaultHours: 0 },
    { id: 'mech-small', label: 'Small Assembly', pageRange: '1-5 pages', defaultHours: 8, notes: 'Rev 3.8.4: 1 Day' },
    { id: 'mech-medium', label: 'Medium Assembly', pageRange: '6-15 pages', defaultHours: 20, notes: 'Rev 3.8.4: 2-3 Days' },
    { id: 'mech-large', label: 'Large Assembly', pageRange: '16-25 pages', defaultHours: 32, notes: 'Rev 3.8.4: 3-5 Days' },
    { id: 'mech-vlarge', label: 'Very Large Assembly (50+ pg w/ subs)', pageRange: '50+ pages', defaultHours: 120, notes: 'Rev 3.8.4: 2-5 Weeks' },
  ],
  difficultyPresets: [
    {
      id: 'normal',
      name: 'Standard EMS (Dept Slopes 85–92%)',
      description: 'Industry per-department learning slopes: 85% manual/box build, 88% skilled manual, 90% handling, 92% kitting/setup; fixed machine cycles',
      learningCurve: null,
      globalDifficultyFactor: 1.0,
      defaultComplexity: 2,
      builtIn: true,
    },
    {
      id: 'easy',
      name: 'Mature Repeat / High Learning (85% LC)',
      description: 'Repeatable builds with strong operator learning across active departments',
      learningCurve: 0.85,
      globalDifficultyFactor: 1.0,
      defaultComplexity: 1,
      builtIn: true,
    },
    {
      id: 'npi',
      name: 'NPI / Moderate Learning (92% LC)',
      description: 'New product introduction with moderate learning curve and 1.05x baseline buffer',
      learningCurve: 0.92,
      globalDifficultyFactor: 1.05,
      defaultComplexity: 2,
      builtIn: true,
    },
    {
      id: 'hard',
      name: 'Hard / High-Complexity (95% LC, 1.15x)',
      description: 'High-complexity assembly with shallow 95% learning curve and 1.15x difficulty multiplier',
      learningCurve: 0.95,
      globalDifficultyFactor: 1.15,
      defaultComplexity: 4,
      builtIn: true,
    },
    {
      id: 'aerospace',
      name: 'Aerospace / IPC-3 (95% LC, 1.10x)',
      description: 'IPC Class 3 defaults, 95% learning curve, and 1.10x handling/inspection buffer',
      learningCurve: 0.95,
      globalDifficultyFactor: 1.1,
      defaultIpcClass: 3,
      defaultComplexity: 3,
      builtIn: true,
    },
    {
      id: 'quickturn',
      name: 'Quick-Turn Proto (100% Flat, 1.25x)',
      description: 'Low-volume prototype setup factor with zero learning curve credit',
      learningCurve: 1.0,
      globalDifficultyFactor: 1.25,
      defaultComplexity: 3,
      builtIn: true,
    },
    {
      id: 'legacy-384',
      name: 'Legacy Rev 3.8.4 (99% Flat LC)',
      description: 'Matches legacy spreadsheet Rev 3.8.4 Normal macro (99% LC across active departments)',
      learningCurve: 0.99,
      globalDifficultyFactor: 1.0,
      defaultComplexity: 2,
      builtIn: true,
    },
  ],
  branding: {
    companyName: 'Cyient DLM',
    appSubtitle: 'Electronics & Box Build Labor Quoting Tool',
    quotePrefix: 'CLQ',
  },
  bomTemplates: [],
};

export const DEFAULT_API_CONFIG: ApiConfig = {
  digikeyClientId: '',
  digikeyClientSecret: '',
  digikeySandbox: false,
  mouserApiKey: '',
  enableFindChipsFallback: true,
};

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createBlankQuote(standards: ProcessStandards, existingCount = 0): QuoteRecord {
  const now = new Date().toISOString();
  const num = String(existingCount + 1).padStart(4, '0');
  const year = new Date().getFullYear();

  return {
    id: makeId('qt'),
    quoteNumber: `${standards.branding.quotePrefix}-${year}-${num}`,
    customer: '',
    productName: '',
    partNumber: '',
    assemblyRev: 'A',
    bomRev: '1',
    quoteNeededBy: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    status: 'Draft',
    notes: '',
    createdAt: now,
    updatedAt: now,

    totalCodes: 0,
    ipcClass: 2,
    traceabilityLevel: 0,
    as9102FaiRequired: false,

    boardUnit: 'in',
    boardLength: 4,
    boardWidth: 3,
    panelUnit: 'in',
    panelLength: 10,
    panelWidth: 8,
    panelQty: 1,
    totalRails: 2,
    totalRouteTabs: 4,

    qtyTiers: [
      { id: makeId('tier'), quoteQty: 100, kitQty: 100 },
      { id: makeId('tier'), quoteQty: 500, kitQty: 250 },
      { id: makeId('tier'), quoteQty: 1000, kitQty: 500 },
    ],

    smt: {
      machineBuild: true,
      codes: 0,
      parts: 0,
      sides: 1,
      complexity: 1,
      xrayParts: 0,
      handSolder: false,
      handSolderParts: 0,
      handSolderComplexity: 1,
    },

    thruHole: {
      bwAssembly: false,
      bwCodes: 0,
      bwComponents: 0,
      bwSides: 1,
      bwComplexity: 1,
      preppedPartsKitting: false,
      preppedCodes: 0,
      preppedPartsPer: 0,
      preppedMilSpecPartsPer: 0,
    },

    waveSs: {
      wave: false,
      waveSides: 1,
      waveFixtures: false,
      selectiveSolder: false,
      ssSides: 1,
      ssParts: 0,
      ssPinsToSolder: 0,
      ssComplexity: 1,
    },

    aw: {
      enabled: false,
      complexity: 1,
      trimTouchUpParts: 0,
      handSolderParts: 0,
      installParts: 0,
      additionalSecPerUnit: 0,
    },

    wash: {
      machineWash: false,
      complexity: 1,
      manualWash: false,
      additionalManualSec: 0,
    },

    finalAssembly: {
      conformalCoating: false,
      coatingMaterial: 'AR',
      coatingSides: 1,
      maskedAreas: 0,
      labels: 2,
      packOut: true,
      additionalPackOutSec: 0,
    },

    test: {
      enabled: false,
      complexity: 1,
      totalTestTimeMin: 0,
      ictTimeMin: 0,
      fctTimeMin: 0,
      flyingProbe: false,
      fpComplexity: 1,
      fpNets: 0,
      cadProvidedForFp: true,
      fpTestTimeAddSec: 0,
      programming: false,
      programTimeMin: 0,
    },

    mechanical: {
      enabled: true,
      levels: [
        { id: makeId('lvl'), name: 'Box / Enclosure', description: 'Top-level enclosure assembly, hardware, wiring, and pack-out', qtyPerTopAssembly: 1, items: [] },
        { id: makeId('lvl'), name: 'A-Level', description: 'Primary sub-assembly or rail/chassis module', qtyPerTopAssembly: 1, items: [] },
        { id: makeId('lvl'), name: 'B-Level', description: 'Secondary sub-assembly or bracket', qtyPerTopAssembly: 1, items: [] },
        { id: makeId('lvl'), name: 'Cable / Harness', description: 'Interconnect wire harnesses and ribbon cables', qtyPerTopAssembly: 1, items: [] },
      ],
    },

    nre: {
      pcbSupportItems: [],
      mechNre: {
        docTierId: 'mech-none',
        docHoursOverride: null,
        customerEngAdderHours: 0,
        customerEngNotes: '',
        as9102FaiHours: 0,
        fixtures: [],
      },
      toolingItems: [
        { id: makeId('tool'), description: 'SMT Stencil', qty: 1, costPer: 275, isStencil: true, stencilType: 'SS Laser' },
      ],
      includeFpCadGen: false,
      includeFpSetup: false,
      fpFixtureCost: 0,
    },

    overrides: {
      presetId: 'normal',
      globalLearningCurve: null,
      globalDifficultyFactor: 1.0,
      mfgOhRate: null,
      nreOhRate: null,
      nreBlendedRate: null,
      nreMarkupPct: null,
      baseTimes: {},
      departments: {},
    },

    bomItems: [],
    ...(() => {
      const graph = ensureFlowGraphInitialized(
        buildFlowFromTypeIds([
          'recv_cots',
          'inventory',
          'smt_kit',
          'smt',
          'labeling',
          'final_inspection',
          'packaging',
          'shipping',
        ])
      );
      return { processFlow: graph.steps, processEdges: graph.edges };
    })(),
    revisions: [],
  };
}

export const COMPLEXITY_LABELS: Record<ComplexityLevel, string> = {
  1: '1 - Simple',
  2: '2 - Standard',
  3: '3 - Moderate',
  4: '4 - Complex',
  5: '5 - Very High',
};

export const TRACEABILITY_LABELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: '0 - N/A',
  1: '1 - Per Lot',
  2: '2 - Per PCB',
  3: '3 - Per Code',
  4: '4 - Per RefDes',
};

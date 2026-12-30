import type {
  BomSummary,
  IpcMatrixKey,
  ProcessCalcMode,
  ProcessStageId,
  ProcessStepEngineParams,
  ProcessStepInstance,
  ProcessStepTypeId,
  ProcessValueClass,
  QuoteRecord,
  TraceMatrixKey,
} from '../types/quote';
import { makeId } from './defaultStandards';

export interface ProcessStageDef {
  id: ProcessStageId;
  label: string;
  shortLabel: string;
  accentHex: string;
  badgeBg: string;
  badgeText: string;
  borderTop: string;
}

export const PROCESS_STAGES: ProcessStageDef[] = [
  {
    id: 'incoming',
    label: 'Receiving & Inventory',
    shortLabel: 'Incoming',
    accentHex: '#64748B',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
    borderTop: 'border-t-slate-500',
  },
  {
    id: 'kitting',
    label: 'Kitting',
    shortLabel: 'Kitting',
    accentHex: '#D97706',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    borderTop: 'border-t-amber-500',
  },
  {
    id: 'prep',
    label: 'Component & Board Prep',
    shortLabel: 'Prep / UID',
    accentHex: '#0284C7',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-800',
    borderTop: 'border-t-sky-500',
  },
  {
    id: 'smt',
    label: 'SMT & Secondary Ops',
    shortLabel: 'SMT',
    accentHex: '#009CA6',
    badgeBg: 'bg-teal-50',
    badgeText: 'text-teal-800',
    borderTop: 'border-t-[#009CA6]',
  },
  {
    id: 'thru_hole',
    label: 'Thru-Hole & Depanel',
    shortLabel: 'TH / Depanel',
    accentHex: '#2563EB',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-800',
    borderTop: 'border-t-blue-500',
  },
  {
    id: 'wash_finish',
    label: 'Wash, AW & Labeling',
    shortLabel: 'Wash / Label',
    accentHex: '#7C3AED',
    badgeBg: 'bg-violet-50',
    badgeText: 'text-violet-800',
    borderTop: 'border-t-violet-500',
  },
  {
    id: 'test_rework',
    label: 'Test & Rework',
    shortLabel: 'Test / Rework',
    accentHex: '#059669',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-800',
    borderTop: 'border-t-emerald-500',
  },
  {
    id: 'mech_ship',
    label: 'Mechanical, Final & Ship',
    shortLabel: 'Mech / Ship',
    accentHex: '#4F46E5',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-800',
    borderTop: 'border-t-indigo-500',
  },
];

export interface ProcessCatalogItem {
  typeId: ProcessStepTypeId;
  orderIndex: number;
  label: string;
  shortLabel: string;
  stage: ProcessStageId;
  category: 'standard' | 'test';
  defaultValueClass: ProcessValueClass;
  supportsEngine: boolean;
  defaultCalcMode: ProcessCalcMode;
  defaultSetupMin: number;
  defaultRunSec: number;
  defaultPerCodeSec: number;
  defaultRate: number;
  defaultLearningCurve: number;
  defaultApplyLearningCurve: boolean;
  defaultApplyIpc: boolean;
  defaultApplyTraceability: boolean;
  ipcKey: IpcMatrixKey;
  traceKey: TraceMatrixKey;
  description: string;
}

export const PROCESS_STEP_CATALOG: ProcessCatalogItem[] = [
  // Incoming & Inventory
  {
    typeId: 'recv_cots',
    orderIndex: 1,
    label: 'Receiving — COTS',
    shortLabel: 'Recv COTS',
    stage: 'incoming',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 10,
    defaultRunSec: 0,
    defaultPerCodeSec: 30,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: false,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'stockroom',
    description: 'Dock receipt, PO count verification, and lot entry for commercial off-the-shelf parts.',
  },
  {
    typeId: 'recv_drawing',
    orderIndex: 2,
    label: 'Receiving — Parts to a Drawing',
    shortLabel: 'Recv Dwg',
    stage: 'incoming',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 15,
    defaultRunSec: 0,
    defaultPerCodeSec: 180,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'stockroom',
    description: 'Incoming dimensional/visual inspection against customer drawings and CofC verification.',
  },
  {
    typeId: 'inventory',
    orderIndex: 3,
    label: 'Inventory',
    shortLabel: 'Inventory',
    stage: 'incoming',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 130,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: false,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'stockroom',
    description: 'Put-away, ESD storage, cycle counting, and stockroom issuance (uses Stockroom engine).',
  },

  // Kitting
  {
    typeId: 'smt_kit',
    orderIndex: 4,
    label: 'SMT-Kit',
    shortLabel: 'SMT-Kit',
    stage: 'kitting',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 380,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: false,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'smtKit',
    description: 'Reel/tray pull, moisture barrier check, and feeder kitting (uses SMT Kit engine).',
  },
  {
    typeId: 'th_kit',
    orderIndex: 5,
    label: 'TH-Kit',
    shortLabel: 'TH-Kit',
    stage: 'kitting',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 130,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: false,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'stockroom',
    description: 'Thru-hole component kit pull using TH B/W unique codes × Stockroom kit time.',
  },
  {
    typeId: 'mech_kit',
    orderIndex: 6,
    label: 'Mechanical-Kit',
    shortLabel: 'Mech-Kit',
    stage: 'kitting',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 130,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: false,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'stockroom',
    description: 'Hardware, chassis, cable, and chemical kit pull based on Mechanical Builder line count.',
  },

  // Component & Board Prep
  {
    typeId: 'comp_prep',
    orderIndex: 7,
    label: 'Component Prep',
    shortLabel: 'Comp Prep',
    stage: 'prep',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 200,
    defaultRate: 60,
    defaultLearningCurve: 0.88,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'bw',
    traceKey: 'standard',
    description: 'Lead forming, cutting, pre-tinning, and mil-spec prep (uses Prep engine).',
  },
  {
    typeId: 'board_prep_uid',
    orderIndex: 8,
    label: 'Board Prep / Laser Marking / UID',
    shortLabel: 'UID / Prep',
    stage: 'prep',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: false,
    defaultCalcMode: 'manual',
    defaultSetupMin: 10,
    defaultRunSec: 20,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Bake-out, depanel prep, laser serialization, 2D DataMatrix UID marking & verification.',
  },

  // SMT & Secondary Ops
  {
    typeId: 'smt',
    orderIndex: 9,
    label: 'SMT',
    shortLabel: 'SMT',
    stage: 'smt',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'smt',
    traceKey: 'smt',
    description: 'Composite SMT line: Setup, Print Setup, Print, Placement, SPI, AOI, X-Ray & Hand Solder.',
  },
  {
    typeId: 'secondary_ops',
    orderIndex: 10,
    label: 'Secondary Ops',
    shortLabel: 'Secondary',
    stage: 'smt',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.92,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'cc',
    traceKey: 'ssWaveCc',
    description: 'Conformal coating, underfill, potting, staking, or supplemental secondary process adder.',
  },
  {
    typeId: 'modification',
    orderIndex: 11,
    label: 'Modification',
    shortLabel: 'Mod / ECO',
    stage: 'smt',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: false,
    defaultCalcMode: 'manual',
    defaultSetupMin: 10,
    defaultRunSec: 90,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.85,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'aw',
    traceKey: 'aw',
    description: 'Blue-wire ECO jumps, trace cuts, component swaps, or customer-directed rework mods.',
  },

  // Thru-Hole & Depanel
  {
    typeId: 'th_insertion_bw',
    orderIndex: 12,
    label: 'TH-Insertion (B/W)',
    shortLabel: 'TH (B/W)',
    stage: 'thru_hole',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.85,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'bw',
    traceKey: 'standard',
    description: 'Before-wave manual thru-hole insertion & pre-wave inspection (uses BW engine).',
  },
  {
    typeId: 'wave',
    orderIndex: 13,
    label: 'Wave',
    shortLabel: 'Wave',
    stage: 'thru_hole',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.95,
    defaultApplyLearningCurve: false,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'wave',
    traceKey: 'ssWaveCc',
    description: 'Wave solder machine setup, run, and carrier load/unload (uses Wave engine).',
  },
  {
    typeId: 'selective_solder',
    orderIndex: 14,
    label: 'Selective Solder',
    shortLabel: 'Sel. Solder',
    stage: 'thru_hole',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.95,
    defaultApplyLearningCurve: false,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'ss',
    traceKey: 'ssWaveCc',
    description: 'Automated selective soldering per component & pin count (uses SS engine).',
  },
  {
    typeId: 'depanel_router',
    orderIndex: 15,
    label: 'PCB Router Depanel',
    shortLabel: 'Router',
    stage: 'thru_hole',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Routed tab break-out / CNC depaneling (uses Total Route Tabs × Route Tab sec).',
  },
  {
    typeId: 'depanel_vscore',
    orderIndex: 16,
    label: 'PCB V-Score Depanel',
    shortLabel: 'V-Score',
    stage: 'thru_hole',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'V-score pizza-cutter / rail shear depaneling (uses Total Rails × Rail Depanel sec).',
  },

  // Wash, AW & Labeling
  {
    typeId: 'wash_machine',
    orderIndex: 17,
    label: 'Wash — Machine',
    shortLabel: 'Wash Mach',
    stage: 'wash_finish',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'wash',
    traceKey: 'standard',
    description: 'Inline / batch aqueous wash basket load, cycle setup, and PCB unload.',
  },
  {
    typeId: 'wash_manual',
    orderIndex: 18,
    label: 'Wash — Manual',
    shortLabel: 'Wash Man',
    stage: 'wash_finish',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'wash',
    traceKey: 'standard',
    description: 'Hand brush / spot clean flux removal scaled by board area + manual adder.',
  },
  {
    typeId: 'after_wave',
    orderIndex: 19,
    label: 'After Wave',
    shortLabel: 'After Wave',
    stage: 'wash_finish',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.85,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'aw',
    traceKey: 'aw',
    description: 'Post-wave installation, hand soldering, trim/touch-up, and inspection (uses AW engine).',
  },
  {
    typeId: 'labeling',
    orderIndex: 20,
    label: 'Labeling',
    shortLabel: 'Labeling',
    stage: 'wash_finish',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Serial, barcode, Kapton, and agency label application (uses Labels engine).',
  },

  // Test & Rework
  {
    typeId: 'test_ict',
    orderIndex: 21,
    label: 'Test — ICT',
    shortLabel: 'ICT',
    stage: 'test_rework',
    category: 'test',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 70,
    defaultLearningCurve: 0.95,
    defaultApplyLearningCurve: false,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Bed-of-nails In-Circuit Test time per board with complexity & IPC multipliers.',
  },
  {
    typeId: 'test_fct',
    orderIndex: 22,
    label: 'Test — FCT',
    shortLabel: 'FCT',
    stage: 'test_rework',
    category: 'test',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 70,
    defaultLearningCurve: 0.95,
    defaultApplyLearningCurve: false,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Functional Circuit Test (power-up, stimuli, measurement, and pass/fail logging).',
  },
  {
    typeId: 'test_fpt',
    orderIndex: 23,
    label: 'Test — FPT',
    shortLabel: 'FPT',
    stage: 'test_rework',
    category: 'test',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 70,
    defaultLearningCurve: 0.95,
    defaultApplyLearningCurve: false,
    defaultApplyIpc: false,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Flying Probe Test scaled by net count & complexity (uses Flying Probe engine).',
  },
  {
    typeId: 'test_programming',
    orderIndex: 24,
    label: 'Test — Programming',
    shortLabel: 'Program',
    stage: 'test_rework',
    category: 'test',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 70,
    defaultLearningCurve: 0.95,
    defaultApplyLearningCurve: false,
    defaultApplyIpc: false,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'In-system firmware flashing, CPLD/FPGA load, and checksum verification.',
  },
  {
    typeId: 'rework',
    orderIndex: 25,
    label: 'Rework',
    shortLabel: 'Rework',
    stage: 'test_rework',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: false,
    defaultCalcMode: 'manual',
    defaultSetupMin: 0,
    defaultRunSec: 30,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'aw',
    traceKey: 'aw',
    description: 'Expected yield-fallout allowance for solder touch-up, BGA/QFN rework & re-test.',
  },

  // Mechanical, Final & Ship
  {
    typeId: 'mech_assembly',
    orderIndex: 26,
    label: 'Mechanical Assembly',
    shortLabel: 'Mech Assy',
    stage: 'mech_ship',
    category: 'standard',
    defaultValueClass: 'VA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.85,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'mech',
    traceKey: 'standard',
    description: 'Multi-level Box Build / chassis / sub-assembly / harness labor (auto-linked to Mechanical Builder).',
  },
  {
    typeId: 'mech_test',
    orderIndex: 27,
    label: 'Mechanical Test',
    shortLabel: 'Mech Test',
    stage: 'mech_ship',
    category: 'test',
    defaultValueClass: 'NVA',
    supportsEngine: false,
    defaultCalcMode: 'manual',
    defaultSetupMin: 10,
    defaultRunSec: 120,
    defaultPerCodeSec: 0,
    defaultRate: 70,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: false,
    ipcKey: 'mech',
    traceKey: 'standard',
    description: 'Hi-pot, ground bond, torque audit, enclosure fit, pull test, or leak/pressure checks.',
  },
  {
    typeId: 'commissioning',
    orderIndex: 28,
    label: 'Commissioning',
    shortLabel: 'Commission',
    stage: 'mech_ship',
    category: 'test',
    defaultValueClass: 'VA',
    supportsEngine: false,
    defaultCalcMode: 'manual',
    defaultSetupMin: 15,
    defaultRunSec: 300,
    defaultPerCodeSec: 0,
    defaultRate: 70,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'System bring-up, calibration, burn-in verification, and customer acceptance configuration.',
  },
  {
    typeId: 'final_inspection',
    orderIndex: 29,
    label: 'Final Inspection',
    shortLabel: 'Final Insp',
    stage: 'mech_ship',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: false,
    defaultCalcMode: 'manual',
    defaultSetupMin: 10,
    defaultRunSec: 60,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: true,
    defaultApplyTraceability: true,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Outgoing QA visual audit, traveler review, serialization check, and CofC sign-off.',
  },
  {
    typeId: 'packaging',
    orderIndex: 30,
    label: 'Packaging',
    shortLabel: 'Packaging',
    stage: 'mech_ship',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: true,
    defaultCalcMode: 'engine',
    defaultSetupMin: 0,
    defaultRunSec: 0,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: false,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'ESD bagging, foam/cushioning, box kitting, and pack-out (uses Packaging engine).',
  },
  {
    typeId: 'shipping',
    orderIndex: 31,
    label: 'Shipping',
    shortLabel: 'Shipping',
    stage: 'mech_ship',
    category: 'standard',
    defaultValueClass: 'NVA',
    supportsEngine: false,
    defaultCalcMode: 'manual',
    defaultSetupMin: 15,
    defaultRunSec: 15,
    defaultPerCodeSec: 0,
    defaultRate: 60,
    defaultLearningCurve: 0.9,
    defaultApplyLearningCurve: true,
    defaultApplyIpc: false,
    defaultApplyTraceability: false,
    ipcKey: 'standard',
    traceKey: 'standard',
    description: 'Palletizing, packing list, BOL / ASN paperwork, carrier handoff, and dock staging.',
  },
];

const CATALOG_MAP = new Map<ProcessStepTypeId, ProcessCatalogItem>(
  PROCESS_STEP_CATALOG.map((item) => [item.typeId, item])
);

const CUSTOM_CATALOG_DEF: ProcessCatalogItem = {
  typeId: 'custom',
  orderIndex: 99,
  label: 'Custom Operation',
  shortLabel: 'Custom',
  stage: 'mech_ship',
  category: 'standard',
  defaultValueClass: 'VA',
  supportsEngine: false,
  defaultCalcMode: 'manual',
  defaultSetupMin: 10,
  defaultRunSec: 60,
  defaultPerCodeSec: 0,
  defaultRate: 60,
  defaultLearningCurve: 0.9,
  defaultApplyLearningCurve: true,
  defaultApplyIpc: false,
  defaultApplyTraceability: false,
  ipcKey: 'standard',
  traceKey: 'standard',
  description: 'User-defined custom operation step.',
};

export function getProcessCatalogDef(typeId: ProcessStepTypeId): ProcessCatalogItem {
  return CATALOG_MAP.get(typeId) ?? CUSTOM_CATALOG_DEF;
}

export function getStageDef(stageId: ProcessStageId): ProcessStageDef {
  return PROCESS_STAGES.find((s) => s.id === stageId) ?? PROCESS_STAGES[PROCESS_STAGES.length - 1];
}

export function createProcessStepInstance(
  typeId: ProcessStepTypeId,
  opNumber: number,
  customLabel?: string
): ProcessStepInstance {
  const def = getProcessCatalogDef(typeId);
  return {
    id: makeId('op'),
    typeId,
    opNumber,
    label: customLabel?.trim() || def.label,
    stage: def.stage,
    category: def.category,
    applyLabor: true,
    valueClass: def.defaultValueClass,
    calcMode: def.defaultCalcMode,
    setupMinPerLot: def.defaultSetupMin,
    runSecPerUnit: def.defaultRunSec,
    perCodeSec: def.defaultPerCodeSec,
    codeCountOverride: null,
    complexity: 1,
    hourlyRateOverride: null,
    learningCurveOverride: null,
    applyLearningCurve: def.defaultApplyLearningCurve,
    applyIpc: def.defaultApplyIpc,
    applyTraceability: def.defaultApplyTraceability,
    timeMultiplier: 1,
    notes: '',
  };
}

export function renumberProcessFlow(steps: ProcessStepInstance[]): ProcessStepInstance[] {
  return steps.map((s, idx) => ({ ...s, opNumber: (idx + 1) * 10 }));
}

export function buildFlowFromTypeIds(typeIds: ProcessStepTypeId[]): ProcessStepInstance[] {
  return typeIds.map((typeId, idx) => createProcessStepInstance(typeId, (idx + 1) * 10));
}

export interface ProcessFlowTemplate {
  id: string;
  name: string;
  description: string;
  stepTypes: ProcessStepTypeId[];
}

export const PROCESS_FLOW_TEMPLATES: ProcessFlowTemplate[] = [
  {
    id: 'standard-pcba',
    name: 'Standard PCBA (SMT + TH)',
    description: 'Mixed-technology PCBA flow from receiving through SMT, wave, wash, test, and ship.',
    stepTypes: [
      'recv_cots',
      'inventory',
      'smt_kit',
      'th_kit',
      'comp_prep',
      'smt',
      'th_insertion_bw',
      'wave',
      'depanel_router',
      'wash_machine',
      'after_wave',
      'labeling',
      'test_ict',
      'test_fct',
      'final_inspection',
      'packaging',
      'shipping',
    ],
  },
  {
    id: 'turnkey-box-build',
    name: 'Turnkey Box Build (Full)',
    description: 'End-to-end PCBA + drawing-controlled parts + mechanical integration + commissioning.',
    stepTypes: [
      'recv_cots',
      'recv_drawing',
      'inventory',
      'smt_kit',
      'th_kit',
      'mech_kit',
      'comp_prep',
      'board_prep_uid',
      'smt',
      'th_insertion_bw',
      'wave',
      'depanel_router',
      'wash_machine',
      'after_wave',
      'labeling',
      'test_fpt',
      'test_programming',
      'test_fct',
      'mech_assembly',
      'mech_test',
      'commissioning',
      'final_inspection',
      'packaging',
      'shipping',
    ],
  },
  {
    id: 'smt-only',
    name: 'SMT-Only Quick Flow',
    description: 'Pure surface-mount PCB assembly with minimal manual steps.',
    stepTypes: [
      'recv_cots',
      'inventory',
      'smt_kit',
      'smt',
      'depanel_vscore',
      'labeling',
      'test_fpt',
      'final_inspection',
      'packaging',
      'shipping',
    ],
  },
  {
    id: 'box-build-only',
    name: 'Box Build / Mechanical Only',
    description: 'Top-level enclosure integration, harness routing, mechanical test, and commissioning.',
    stepTypes: [
      'recv_cots',
      'recv_drawing',
      'inventory',
      'mech_kit',
      'labeling',
      'mech_assembly',
      'mech_test',
      'commissioning',
      'final_inspection',
      'packaging',
      'shipping',
    ],
  },
  {
    id: 'aerospace-ipc3',
    name: 'Aerospace / Defense (IPC-3)',
    description: 'Full traceability flow with drawing inspection, UID laser mark, selective solder, coat, rework allowance & QA.',
    stepTypes: [
      'recv_cots',
      'recv_drawing',
      'inventory',
      'smt_kit',
      'th_kit',
      'mech_kit',
      'comp_prep',
      'board_prep_uid',
      'smt',
      'secondary_ops',
      'th_insertion_bw',
      'selective_solder',
      'depanel_router',
      'wash_machine',
      'wash_manual',
      'after_wave',
      'labeling',
      'test_fpt',
      'test_programming',
      'test_fct',
      'rework',
      'mech_assembly',
      'mech_test',
      'commissioning',
      'final_inspection',
      'packaging',
      'shipping',
    ],
  },
];

export function deriveInitialProcessFlowFromQuote(quote: Partial<QuoteRecord>): ProcessStepInstance[] {
  const types: ProcessStepTypeId[] = ['recv_cots', 'inventory'];
  const hasMech =
    Boolean(quote.mechanical?.enabled) &&
    (quote.mechanical?.levels?.some((l) => l.items && l.items.length > 0) ?? false);
  const hasSmt =
    Boolean(quote.smt?.machineBuild) || (quote.smt?.codes ?? 0) > 0 || (quote.smt?.parts ?? 0) > 0;
  const hasBw =
    Boolean(quote.thruHole?.bwAssembly) ||
    (quote.thruHole?.bwCodes ?? 0) > 0 ||
    (quote.thruHole?.bwComponents ?? 0) > 0;

  if (hasMech) types.push('recv_drawing');
  if (hasSmt) types.push('smt_kit');
  if (hasBw) types.push('th_kit');
  if (hasMech) types.push('mech_kit');
  if (quote.thruHole?.preppedPartsKitting) types.push('comp_prep');
  if (hasSmt) types.push('smt');
  if (quote.finalAssembly?.conformalCoating) types.push('secondary_ops');
  if (hasBw) types.push('th_insertion_bw');
  if (quote.waveSs?.wave) types.push('wave');
  if (quote.waveSs?.selectiveSolder) types.push('selective_solder');
  if ((quote.totalRouteTabs ?? 0) > 0) types.push('depanel_router');
  else if ((quote.totalRails ?? 0) > 0) types.push('depanel_vscore');
  if (quote.wash?.machineWash) types.push('wash_machine');
  if (quote.wash?.manualWash) types.push('wash_manual');
  if (quote.aw?.enabled) types.push('after_wave');
  if ((quote.finalAssembly?.labels ?? 0) > 0) types.push('labeling');
  if (quote.test?.flyingProbe) types.push('test_fpt');
  if (quote.test?.programming) types.push('test_programming');
  if (quote.test?.enabled) {
    if ((quote.test?.ictTimeMin ?? 0) > 0) types.push('test_ict');
    types.push('test_fct');
  }
  if (hasMech) types.push('mech_assembly');
  types.push('final_inspection');
  if (quote.finalAssembly?.packOut !== false) types.push('packaging');
  types.push('shipping');

  return buildFlowFromTypeIds(types);
}

/**
 * Keeps underlying engine boolean flags enabled whenever a user adds the
 * corresponding step into the process flow so existing engine formulas produce labor immediately.
 */
export function syncQuoteFlagsFromProcessFlow(
  quote: QuoteRecord,
  flow: ProcessStepInstance[]
): QuoteRecord {
  const active = new Set(flow.map((s) => s.typeId));
  return {
    ...quote,
    processFlow: flow,
    smt: {
      ...quote.smt,
      machineBuild: active.has('smt') ? true : quote.smt.machineBuild,
    },
    thruHole: {
      ...quote.thruHole,
      bwAssembly: active.has('th_insertion_bw') ? true : quote.thruHole.bwAssembly,
      preppedPartsKitting: active.has('comp_prep') ? true : quote.thruHole.preppedPartsKitting,
    },
    waveSs: {
      ...quote.waveSs,
      wave: active.has('wave') ? true : quote.waveSs.wave,
      selectiveSolder: active.has('selective_solder') ? true : quote.waveSs.selectiveSolder,
    },
    aw: {
      ...quote.aw,
      enabled: active.has('after_wave') ? true : quote.aw.enabled,
    },
    wash: {
      ...quote.wash,
      machineWash: active.has('wash_machine') ? true : quote.wash.machineWash,
      manualWash: active.has('wash_manual') ? true : quote.wash.manualWash,
    },
    finalAssembly: {
      ...quote.finalAssembly,
      conformalCoating: active.has('secondary_ops')
        ? true
        : quote.finalAssembly.conformalCoating,
      packOut: active.has('packaging') ? true : quote.finalAssembly.packOut,
    },
    test: {
      ...quote.test,
      enabled: active.has('test_ict') || active.has('test_fct') ? true : quote.test.enabled,
      flyingProbe: active.has('test_fpt') ? true : quote.test.flyingProbe,
      programming: active.has('test_programming') ? true : quote.test.programming,
    },
    mechanical: {
      ...quote.mechanical,
      enabled: active.has('mech_assembly') ? true : quote.mechanical.enabled,
    },
  };
}

export function suggestStepTypesFromBom(summary: BomSummary): ProcessStepTypeId[] {
  const suggested = new Set<ProcessStepTypeId>(['recv_cots', 'inventory']);
  if (summary.smdParts > 0 || summary.smdCodes > 0) {
    suggested.add('smt_kit');
    suggested.add('smt');
  }
  if (summary.bwParts > 0) {
    suggested.add('th_kit');
    suggested.add('comp_prep');
    suggested.add('th_insertion_bw');
    suggested.add('wave');
  }
  if (summary.ssParts > 0) {
    suggested.add('th_kit');
    suggested.add('th_insertion_bw');
    suggested.add('selective_solder');
  }
  if (summary.awParts > 0) {
    suggested.add('after_wave');
  }
  if (
    summary.mechCodes > 0 ||
    summary.cableCodes > 0 ||
    summary.chemicalCodes > 0
  ) {
    suggested.add('recv_drawing');
    suggested.add('mech_kit');
    suggested.add('mech_assembly');
  }
  if (summary.labelPackParts > 0 || summary.labelPackCodes > 0) {
    suggested.add('labeling');
  }
  suggested.add('final_inspection');
  suggested.add('packaging');
  suggested.add('shipping');

  return PROCESS_STEP_CATALOG.filter((item) => suggested.has(item.typeId)).map((i) => i.typeId);
}

const CODE_COUNT_STEP_TYPES = new Set<ProcessStepTypeId>([
  'inventory',
  'smt_kit',
  'th_kit',
  'mech_kit',
  'recv_cots',
  'recv_drawing',
]);

export function reorderProcessSteps(
  steps: ProcessStepInstance[],
  fromIndex: number,
  toIndex: number,
  position: 'before' | 'after'
): ProcessStepInstance[] {
  if (
    fromIndex < 0 ||
    fromIndex >= steps.length ||
    toIndex < 0 ||
    toIndex >= steps.length
  ) {
    return steps;
  }
  const rawInsertIdx = position === 'before' ? toIndex : toIndex + 1;
  const insertIdx = fromIndex < rawInsertIdx ? rawInsertIdx - 1 : rawInsertIdx;
  if (insertIdx === fromIndex) {
    return steps;
  }
  const next = [...steps];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(insertIdx, 0, moved);
  return renumberProcessFlow(next);
}

export function getNextDuplicateLabel(
  baseLabel: string,
  flow: ProcessStepInstance[],
  typeId: ProcessStepTypeId
): string {
  const root = baseLabel.replace(/\s*#\d+$/, '').trim() || getProcessCatalogDef(typeId).label;
  let n = flow.filter((s) => s.typeId === typeId).length + 1;
  const existingLabels = new Set(flow.map((s) => s.label.trim().toLowerCase()));
  while (existingLabels.has(`${root} #${n}`.toLowerCase())) {
    n++;
  }
  return `${root} #${n}`;
}

export function getDefaultCodeCountForStep(
  typeId: ProcessStepTypeId,
  quote: QuoteRecord
): number | null {
  switch (typeId) {
    case 'inventory':
    case 'recv_cots':
      return quote.totalCodes;
    case 'smt_kit':
      return quote.smt.codes;
    case 'th_kit':
      return quote.thruHole.bwCodes;
    case 'mech_kit':
    case 'recv_drawing':
      return quote.mechanical.levels.reduce((sum, l) => sum + l.items.length, 0);
    default:
      return null;
  }
}

export function extractEngineParamsForStep(
  step: Pick<ProcessStepInstance, 'typeId' | 'engineParams'>,
  quote: QuoteRecord
): ProcessStepEngineParams | undefined {
  if (step.engineParams) {
    return structuredClone(step.engineParams);
  }
  switch (step.typeId) {
    case 'smt':
      return {
        smtMachineBuild: quote.smt.machineBuild,
        smtCodes: quote.smt.codes,
        smtParts: quote.smt.parts,
        smtSides: quote.smt.sides,
        smtComplexity: quote.smt.complexity,
        smtXrayParts: quote.smt.xrayParts,
        smtHandSolder: quote.smt.handSolder,
        smtHandSolderParts: quote.smt.handSolderParts,
        smtHandSolderComplexity: quote.smt.handSolderComplexity,
      };
    case 'th_insertion_bw':
      return {
        bwCodes: quote.thruHole.bwCodes,
        bwComponents: quote.thruHole.bwComponents,
        bwSides: quote.thruHole.bwSides,
        bwComplexity: quote.thruHole.bwComplexity,
      };
    case 'comp_prep':
      return {
        preppedCodes: quote.thruHole.preppedCodes,
        preppedPartsPer: quote.thruHole.preppedPartsPer,
        preppedMilSpecPartsPer: quote.thruHole.preppedMilSpecPartsPer,
      };
    case 'wave':
      return {
        waveSides: quote.waveSs.waveSides,
        waveFixtures: quote.waveSs.waveFixtures,
      };
    case 'selective_solder':
      return {
        ssSides: quote.waveSs.ssSides,
        ssParts: quote.waveSs.ssParts,
        ssPinsToSolder: quote.waveSs.ssPinsToSolder,
        ssComplexity: quote.waveSs.ssComplexity,
      };
    case 'after_wave':
      return {
        awTrimTouchUpParts: quote.aw.trimTouchUpParts,
        awHandSolderParts: quote.aw.handSolderParts,
        awInstallParts: quote.aw.installParts,
        awAdditionalSecPerUnit: quote.aw.additionalSecPerUnit,
        awComplexity: quote.aw.complexity,
      };
    case 'secondary_ops':
      return {
        conformalCoating: quote.finalAssembly.conformalCoating,
        coatingMaterial: quote.finalAssembly.coatingMaterial,
        coatingSides: quote.finalAssembly.coatingSides,
        maskedAreas: quote.finalAssembly.maskedAreas,
      };
    case 'depanel_router':
      return { routeTabs: quote.totalRouteTabs };
    case 'depanel_vscore':
      return { rails: quote.totalRails };
    case 'wash_machine':
      return { washComplexity: quote.wash.complexity };
    case 'wash_manual':
      return { additionalManualWashSec: quote.wash.additionalManualSec };
    case 'labeling':
      return { labels: quote.finalAssembly.labels };
    case 'packaging':
      return { additionalPackOutSec: quote.finalAssembly.additionalPackOutSec };
    case 'test_ict':
      return {
        ictTimeMin: quote.test.ictTimeMin ?? quote.test.totalTestTimeMin,
        testComplexity: quote.test.complexity,
      };
    case 'test_fct':
      return {
        fctTimeMin: quote.test.fctTimeMin ?? quote.test.totalTestTimeMin,
        testComplexity: quote.test.complexity,
      };
    case 'test_fpt':
      return {
        fpNets: quote.test.fpNets,
        fpTestTimeAddSec: quote.test.fpTestTimeAddSec,
        fpComplexity: quote.test.fpComplexity,
      };
    case 'test_programming':
      return { programTimeMin: quote.test.programTimeMin };
    case 'mech_assembly':
      return { mechLevelId: 'ALL' };
    default:
      return undefined;
  }
}

export function duplicateProcessStep(
  flow: ProcessStepInstance[],
  stepId: string,
  quote: QuoteRecord
): { nextFlow: ProcessStepInstance[]; duplicatedStep: ProcessStepInstance } | null {
  const index = flow.findIndex((s) => s.id === stepId);
  if (index === -1) return null;
  const source = flow[index];
  const engineParams = extractEngineParamsForStep(source, quote);
  const codeCountOverride =
    source.codeCountOverride !== null
      ? source.codeCountOverride
      : CODE_COUNT_STEP_TYPES.has(source.typeId)
        ? getDefaultCodeCountForStep(source.typeId, quote)
        : null;

  const duplicatedStep: ProcessStepInstance = {
    ...structuredClone(source),
    id: makeId('op'),
    label: getNextDuplicateLabel(source.label, flow, source.typeId),
    codeCountOverride,
    ...(engineParams ? { engineParams } : {}),
  };

  const next = [...flow.slice(0, index + 1), duplicatedStep, ...flow.slice(index + 1)];
  const renumbered = renumberProcessFlow(next);
  const finalDup = renumbered.find((s) => s.id === duplicatedStep.id) ?? duplicatedStep;
  return { nextFlow: renumbered, duplicatedStep: finalDup };
}

export function insertNewProcessStepAt(
  flow: ProcessStepInstance[],
  typeId: ProcessStepTypeId,
  insertIndex: number,
  quote: QuoteRecord,
  customLabel?: string
): { nextFlow: ProcessStepInstance[]; insertedStep: ProcessStepInstance } {
  const alreadyPresent = flow.some((s) => s.typeId === typeId);
  const baseStep = createProcessStepInstance(typeId, 0, customLabel);

  const insertedStep: ProcessStepInstance = alreadyPresent
    ? {
        ...baseStep,
        label: getNextDuplicateLabel(baseStep.label, flow, typeId),
        codeCountOverride: CODE_COUNT_STEP_TYPES.has(typeId)
          ? getDefaultCodeCountForStep(typeId, quote)
          : baseStep.codeCountOverride,
        ...(extractEngineParamsForStep(baseStep, quote)
          ? { engineParams: extractEngineParamsForStep(baseStep, quote) }
          : {}),
      }
    : baseStep;

  const clampedIdx = Math.max(0, Math.min(flow.length, insertIndex));
  const next = [...flow.slice(0, clampedIdx), insertedStep, ...flow.slice(clampedIdx)];
  const renumbered = renumberProcessFlow(next);
  const finalInserted = renumbered.find((s) => s.id === insertedStep.id) ?? insertedStep;
  return { nextFlow: renumbered, insertedStep: finalInserted };
}

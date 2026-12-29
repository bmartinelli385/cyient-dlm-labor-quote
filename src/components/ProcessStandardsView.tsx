import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FolderOpen,
  KeyRound,
  Layers,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
  Wrench,
  XCircle,
} from 'lucide-react';
import { DEFAULT_STANDARDS, makeId, MECHANICAL_CATEGORIES } from '../data/defaultStandards';
import { dataService, type DesktopServerInfo } from '../services/dataService';
import type {
  ApiConfig,
  BaseProcessTimes,
  ComplexityLevel,
  ComplexityTables,
  IpcClass,
  IpcMatrixKey,
  LearningCurveModel,
  MechanicalCategory,
  PartCacheEntry,
  ProcessStandards,
  QuoteRecord,
  TraceabilityLevel,
  TraceMatrixKey,
} from '../types/quote';
import { learningCurveFactor } from '../utils/quoteEngine';

interface ProcessStandardsViewProps {
  standards: ProcessStandards;
  apiConfig: ApiConfig;
  partCache: Record<string, PartCacheEntry>;
  quotes: QuoteRecord[];
  desktopInfo: DesktopServerInfo;
  onSaveStandards: (next: ProcessStandards) => void;
  onSaveApiConfig: (next: ApiConfig) => void;
  onSavePartCache: (next: Record<string, PartCacheEntry>) => void;
  onRestoreBackup: (payload: {
    quotes?: QuoteRecord[];
    standards?: ProcessStandards;
    partCache?: Record<string, PartCacheEntry>;
  }) => void;
  onNotify: (msg: string, tone?: 'success' | 'warn' | 'error') => void;
}

type StandardsTab = 'times' | 'depts' | 'mech' | 'presets' | 'apis' | 'branding';

const BASE_TIME_LABELS: Array<{ key: keyof BaseProcessTimes; label: string; group: string; unit: string }> = [
  { key: 'stkKitPerCodeSec', label: 'Stockroom Kit Time / Code', group: 'Stockroom', unit: 'sec' },
  { key: 'smtKitPerCodeSec', label: 'SMT Kit Time / Code', group: 'SMT', unit: 'sec' },
  { key: 'smtSetupPerCodeSec', label: 'SMT Setup / Code', group: 'SMT', unit: 'sec' },
  { key: 'smtPerComponentSec', label: 'SMT Placement / Part', group: 'SMT', unit: 'sec' },
  { key: 'smtStencilPrintSec', label: 'SMT Stencil Print / Side', group: 'SMT', unit: 'sec' },
  { key: 'doubleSidedFactor', label: 'Double-Sided Setup Factor', group: 'SMT', unit: 'x' },
  { key: 'smtPrintSetupSec', label: 'SMT Print Setup / Side', group: 'SMT', unit: 'sec' },
  { key: 'spiAoiSetupSec', label: 'SPI / AOI Setup', group: 'SMT', unit: 'sec' },
  { key: 'aoiSpeedMm2PerSec', label: 'AOI Speed', group: 'SMT', unit: 'mm²/s' },
  { key: 'spiSpeedMm2PerSec', label: 'SPI Speed', group: 'SMT', unit: 'mm²/s' },
  { key: 'xrayPerPartSec', label: 'X-Ray / Part', group: 'SMT', unit: 'sec' },
  { key: 'smtHandSolderPerPartSec', label: 'SMT Hand Solder / Part', group: 'SMT', unit: 'sec' },
  { key: 'aoiProgramPerCodeSec', label: 'AOI Program / Code', group: 'SMT', unit: 'sec' },
  { key: 'smtProgramPerCodeSec', label: 'SMT Program / Code', group: 'SMT', unit: 'sec' },
  { key: 'prepPerCodeSec', label: 'Prep / Code', group: 'Thru-Hole', unit: 'sec' },
  { key: 'prepPerPartSec', label: 'Prep / Part', group: 'Thru-Hole', unit: 'sec' },
  { key: 'milSpecPrepPerPartSec', label: 'Mil-Spec Prep / Part', group: 'Thru-Hole', unit: 'sec' },
  { key: 'bwPerPartSec', label: 'B/W Build + Insp / Part', group: 'Thru-Hole', unit: 'sec' },
  { key: 'bwSetupPerCodeSec', label: 'B/W Setup / Code', group: 'Thru-Hole', unit: 'sec' },
  { key: 'awHandSolderPerPartSec', label: 'A/W Hand Solder / Part', group: 'Thru-Hole', unit: 'sec' },
  { key: 'awSetupSec', label: 'A/W Setup', group: 'Thru-Hole', unit: 'sec' },
  { key: 'awTrimTouchUpPerPartSec', label: 'A/W Trim / Touch-Up / Part', group: 'Thru-Hole', unit: 'sec' },
  { key: 'awInstallPerPartSec', label: 'A/W Install / Part', group: 'Thru-Hole', unit: 'sec' },
  { key: 'awInspectionSec', label: 'A/W Inspection', group: 'Thru-Hole', unit: 'sec' },
  { key: 'waveRunSec', label: 'Wave Run', group: 'Wave / SS', unit: 'sec' },
  { key: 'waveOnePieceSec', label: 'Wave Setup (1-pc)', group: 'Wave / SS', unit: 'sec' },
  { key: 'waveSetupSec', label: 'Wave Base Setup', group: 'Wave / SS', unit: 'sec' },
  { key: 'waveLoadUnloadSec', label: 'Wave Load / Unload', group: 'Wave / SS', unit: 'sec' },
  { key: 'ssPerPartSec', label: 'SS / Part', group: 'Wave / SS', unit: 'sec' },
  { key: 'ssSetupSec', label: 'SS Setup / Side', group: 'Wave / SS', unit: 'sec' },
  { key: 'ssPerPinSec', label: 'SS / Pin', group: 'Wave / SS', unit: 'sec' },
  { key: 'ssLoadUnloadSec', label: 'SS Load / Unload', group: 'Wave / SS', unit: 'sec' },
  { key: 'ssProgramPerCodeSec', label: 'SS Program / Code', group: 'Wave / SS', unit: 'sec' },
  { key: 'ccSpeedMm2PerSec', label: 'Conformal Coat Speed', group: 'Final / Wash', unit: 'mm²/s' },
  { key: 'ccMaskedPartSec', label: 'CC Masked Area / Part', group: 'Final / Wash', unit: 'sec' },
  { key: 'ccSetupSec', label: 'CC Setup / Side', group: 'Final / Wash', unit: 'sec' },
  { key: 'washSpeedMm2PerSec', label: 'Wash Speed', group: 'Final / Wash', unit: 'mm²/s' },
  { key: 'washBasketMm2', label: 'Wash Basket Area', group: 'Final / Wash', unit: 'mm²' },
  { key: 'washLoadUnloadPerBasketSec', label: 'Wash Load/Unload / Basket', group: 'Final / Wash', unit: 'sec' },
  { key: 'washSetupSec', label: 'Wash Setup', group: 'Final / Wash', unit: 'sec' },
  { key: 'washLoadPerPcbSec', label: 'Wash Load / PCB', group: 'Final / Wash', unit: 'sec' },
  { key: 'manualWashDivisorMm2', label: 'Manual Wash Area Divisor', group: 'Final / Wash', unit: 'mm²' },
  { key: 'manualWashBaseSec', label: 'Manual Wash Base', group: 'Final / Wash', unit: 'sec' },
  { key: 'railDepanelSec', label: 'Rail Depanel / Rail', group: 'Final / Wash', unit: 'sec' },
  { key: 'routeDepanelSec', label: 'Route Depanel / Tab', group: 'Final / Wash', unit: 'sec' },
  { key: 'labelSec', label: 'Label Apply / Label', group: 'Final / Wash', unit: 'sec' },
  { key: 'packagingSec', label: 'Standard Packaging', group: 'Final / Wash', unit: 'sec' },
  { key: 'fpSecPerNet', label: 'Flying Probe / Net', group: 'Test / FP', unit: 'sec' },
  { key: 'fpDebugSecPerNet', label: 'FP Debug / Net', group: 'Test / FP', unit: 'sec' },
  { key: 'fpDebugHourlyRate', label: 'FP Debug Rate', group: 'Test / FP', unit: '$/hr' },
  { key: 'cadGenBaseSec', label: 'FP CAD Gen Base (8h)', group: 'Test / FP', unit: 'sec' },
  { key: 'cadGenSecPerNet', label: 'FP CAD Gen / Net', group: 'Test / FP', unit: 'sec' },
  { key: 'cadGenHourlyRate', label: 'FP CAD Gen Rate', group: 'Test / FP', unit: '$/hr' },
];

export function ProcessStandardsView({
  standards,
  apiConfig,
  partCache,
  quotes,
  desktopInfo,
  onSaveStandards,
  onSaveApiConfig,
  onSavePartCache,
  onRestoreBackup,
  onNotify,
}: ProcessStandardsViewProps) {
  const [subTab, setSubTab] = useState<StandardsTab>('times');
  const [cacheSearch, setCacheSearch] = useState('');
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});

  const updateBaseTime = (key: keyof BaseProcessTimes, value: number) => {
    onSaveStandards({
      ...standards,
      baseTimes: { ...standards.baseTimes, [key]: value },
    });
  };

  const handleTest = async (provider: 'digikey' | 'mouser' | 'findchips') => {
    setTestingProvider(provider);
    try {
      const res = await dataService.testApiConnection(provider, apiConfig);
      setTestResults((prev) => ({ ...prev, [provider]: res }));
      onNotify(res.message, res.ok ? 'success' : 'warn');
    } finally {
      setTestingProvider(null);
    }
  };

  const exportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      quotes,
      standards,
      partCache,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyient-labor-quote-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        quotes?: QuoteRecord[];
        standards?: ProcessStandards;
        partCache?: Record<string, PartCacheEntry>;
      };
      onRestoreBackup(parsed);
      onNotify('Backup restored successfully.');
    } catch (err) {
      onNotify(`Backup import failed: ${(err as Error).message}`, 'error');
    }
  };

  const cacheEntries = Object.values(partCache).filter((entry) => {
    const t = cacheSearch.trim().toLowerCase();
    if (!t) return true;
    return (
      entry.mpn.toLowerCase().includes(t) ||
      entry.description.toLowerCase().includes(t) ||
      entry.category.toLowerCase().includes(t)
    );
  });

  const tabs: Array<{ id: StandardsTab; label: string; icon: typeof Sliders }> = [
    { id: 'times', label: 'Base Process Times', icon: Sliders },
    { id: 'depts', label: 'Departments & Matrices', icon: Layers },
    { id: 'mech', label: 'Mechanical Catalog', icon: Wrench },
    { id: 'presets', label: 'Difficulty Presets', icon: RotateCcw },
    { id: 'apis', label: 'APIs, Cache & BOM Formats', icon: KeyRound },
    { id: 'branding', label: 'Branding & Data', icon: Palette },
  ];

  return (
    <div className="space-y-5">
      <div className="cyient-card p-2 flex flex-wrap gap-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                active ? 'bg-[#009CA6] text-white' : 'text-[#53565A] hover:bg-[#F4F5F6]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Sub-tab 1: Base Process Times */}
      {subTab === 'times' && (
        <div className="cyient-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-[#373A3D]">Base Process Times (Rev 3.8.4 Data Validation Library)</h3>
              <p className="text-xs text-[#53565A]">
                All times are in seconds (except speeds in mm²/s and FP rates in $/hr). Changes apply immediately as defaults for all quotes.
              </p>
            </div>
            <button
              onClick={() => {
                if (window.confirm('Reset all base process times back to Rev 3.8.4 defaults?')) {
                  onSaveStandards({
                    ...standards,
                    baseTimes: structuredClone(DEFAULT_STANDARDS.baseTimes),
                  });
                  onNotify('Base process times reset to Rev 3.8.4 defaults.');
                }
              }}
              className="cyient-btn-secondary text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Times to Rev 3.8.4
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {BASE_TIME_LABELS.map((item) => {
              const stdDefault = DEFAULT_STANDARDS.baseTimes[item.key];
              const current = standards.baseTimes[item.key];
              const modified = current !== stdDefault;
              return (
                <div
                  key={item.key}
                  className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                    modified ? 'bg-amber-50 border-amber-300' : 'bg-[#F8FAFB] border-[#E2E5E9]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase text-[#53565A]">{item.group}</div>
                    <div className="text-xs font-semibold text-[#373A3D] truncate">{item.label}</div>
                    {modified && (
                      <div className="text-[10px] text-amber-800">Factory: {stdDefault} {item.unit}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      step={item.unit === 'sec' ? 0.5 : 0.05}
                      className="cyient-input w-20 text-xs font-mono text-right py-1"
                      value={current}
                      onChange={(e) => updateBaseTime(item.key, parseFloat(e.target.value) || 0)}
                    />
                    <span className="text-[10px] text-[#53565A] w-10">{item.unit}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Departments, Rates & Matrices */}
      {subTab === 'depts' && (
        <div className="space-y-5">
          {/* Global OH & NRE rates */}
          <div className="cyient-card p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="cyient-label">Default Mfg. OH Multiplier</label>
              <input
                type="number"
                step={0.05}
                className="cyient-input font-mono"
                value={standards.rates.mfgOhRate}
                onChange={(e) =>
                  onSaveStandards({
                    ...standards,
                    rates: { ...standards.rates, mfgOhRate: parseFloat(e.target.value) || 0 },
                  })
                }
              />
            </div>
            <div>
              <label className="cyient-label">Default NRE OH Multiplier</label>
              <input
                type="number"
                step={0.05}
                className="cyient-input font-mono"
                value={standards.rates.nreOhRate}
                onChange={(e) =>
                  onSaveStandards({
                    ...standards,
                    rates: { ...standards.rates, nreOhRate: parseFloat(e.target.value) || 0 },
                  })
                }
              />
            </div>
            <div>
              <label className="cyient-label">NRE Blended Rate ($/hr)</label>
              <input
                type="number"
                step={1}
                className="cyient-input font-mono"
                value={standards.rates.nreBlendedRate}
                onChange={(e) =>
                  onSaveStandards({
                    ...standards,
                    rates: { ...standards.rates, nreBlendedRate: parseFloat(e.target.value) || 0 },
                  })
                }
              />
            </div>
            <div>
              <label className="cyient-label">NRE Default Markup (%)</label>
              <input
                type="number"
                step={0.5}
                className="cyient-input font-mono"
                value={Number((standards.rates.nreMarkupPct * 100).toFixed(2))}
                onChange={(e) =>
                  onSaveStandards({
                    ...standards,
                    rates: {
                      ...standards.rates,
                      nreMarkupPct: (parseFloat(e.target.value) || 0) / 100,
                    },
                  })
                }
              />
            </div>
          </div>

          {/* Industry Learning Curve Model */}
          <div className="cyient-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-[#373A3D]">Industry Learning Curve Model</h3>
                <p className="text-xs text-[#53565A]">
                  Controls how labor time improves with kit lot size. DeJong adds an incompressibility floor (M) so automated/machine-paced and irreducible manual work never drops unrealistically near zero.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSaveStandards({
                    ...standards,
                    learningCurve: structuredClone(DEFAULT_STANDARDS.learningCurve),
                  });
                  onNotify('Learning curve model reset to EMS standard (Wright-DeJong, 50% floor, plateau 1,000).');
                }}
                className="cyient-btn-secondary text-xs py-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset LC Model
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="cyient-label">Learning Curve Formula</label>
                <select
                  className="cyient-input text-xs font-semibold"
                  value={standards.learningCurve.model}
                  onChange={(e) =>
                    onSaveStandards({
                      ...standards,
                      learningCurve: {
                        ...standards.learningCurve,
                        model: e.target.value as LearningCurveModel,
                      },
                    })
                  }
                >
                  <option value="wright-dejong">Wright + Floor (DeJong — EMS Standard)</option>
                  <option value="wright">Classic Wright (Cumulative Avg)</option>
                  <option value="crawford">Crawford Unit Curve (DoD / Aerospace)</option>
                </select>
              </div>
              <div>
                <label className="cyient-label">
                  Incompressibility Floor M (%)
                  {standards.learningCurve.model === 'wright' && (
                    <span className="ml-1 font-normal text-slate-400">(N/A in Classic Wright)</span>
                  )}
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  step={5}
                  disabled={standards.learningCurve.model === 'wright'}
                  className="cyient-input text-xs font-mono text-right"
                  value={Number((standards.learningCurve.incompressibilityFactor * 100).toFixed(0))}
                  onChange={(e) => {
                    const raw = parseFloat(e.target.value);
                    const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 90) / 100 : 0.5;
                    onSaveStandards({
                      ...standards,
                      learningCurve: {
                        ...standards.learningCurve,
                        incompressibilityFactor: clamped,
                      },
                    });
                  }}
                />
              </div>
              <div>
                <label className="cyient-label">Maturity Plateau Qty (0 = no cap)</label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  className="cyient-input text-xs font-mono text-right"
                  value={standards.learningCurve.plateauQty}
                  onChange={(e) => {
                    const raw = parseInt(e.target.value, 10);
                    onSaveStandards({
                      ...standards,
                      learningCurve: {
                        ...standards.learningCurve,
                        plateauQty: Number.isFinite(raw) && raw >= 0 ? raw : 0,
                      },
                    });
                  }}
                />
              </div>
            </div>

            {/* Live Multiplier Preview */}
            <div className="overflow-x-auto border border-[#E2E5E9] rounded-lg">
              <table className="w-full text-[11px] border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-[#F8FAFB] border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A]">
                    <th className="py-2 px-3 text-left">Slope / Dept Type (Kit Qty →)</th>
                    {[1, 10, 25, 50, 100, 250, 500, 1000].map((qty) => (
                      <th key={qty} className="py-2 px-2 text-right font-mono">
                        {qty.toLocaleString()}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF] font-mono">
                  {[
                    { label: '85% (Manual / Box Build)', slope: 0.85 },
                    { label: '90% (Handling / Wash / Pack)', slope: 0.9 },
                    { label: '92% (Kitting / Setup / Coat)', slope: 0.92 },
                  ].map((row) => (
                    <tr key={row.slope}>
                      <td className="py-1.5 px-3 font-sans font-semibold text-[#373A3D]">
                        {row.label}
                      </td>
                      {[1, 10, 25, 50, 100, 250, 500, 1000].map((qty) => {
                        const f = learningCurveFactor(row.slope, qty, standards.learningCurve);
                        return (
                          <td key={qty} className="py-1.5 px-2 text-right text-[#007377]">
                            {(f * 100).toFixed(1)}%
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 24 Departments Config */}
          <div className="cyient-card p-5 space-y-3 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[#373A3D]">Department Rates &amp; Calculation Flags</h3>
              <button
                type="button"
                onClick={() => {
                  const defMap = new Map(DEFAULT_STANDARDS.departments.map((d) => [d.id, d]));
                  onSaveStandards({
                    ...standards,
                    departments: standards.departments.map((d) => {
                      const def = defMap.get(d.id);
                      if (!def) return d;
                      return {
                        ...d,
                        defaultLearningCurve: def.defaultLearningCurve,
                        applyLearningCurve: def.applyLearningCurve,
                      };
                    }),
                  });
                  onNotify('Department learning curve slopes reset to industry EMS defaults.');
                }}
                className="cyient-btn-secondary text-xs py-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Dept LC Defaults
              </button>
            </div>
            <table className="w-full text-xs border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                  <th className="py-2">Department</th>
                  <th className="py-2">Group</th>
                  <th className="py-2 w-24 text-right">Rate ($/hr)</th>
                  <th className="py-2 w-24 text-right">Default LC%</th>
                  <th className="py-2 text-center">Apply LC</th>
                  <th className="py-2 text-center">Apply IPC</th>
                  <th className="py-2 text-center">Apply Trace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {standards.departments.map((d) => (
                  <tr key={d.id}>
                    <td className="py-1.5 font-semibold text-[#373A3D]">{d.label}</td>
                    <td className="py-1.5 text-[#53565A]">{d.group}</td>
                    <td className="py-1.5">
                      <input
                        type="number"
                        className="cyient-input text-xs font-mono text-right py-0.5"
                        value={d.hourlyRate}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            departments: standards.departments.map((x) =>
                              x.id === d.id ? { ...x, hourlyRate: parseFloat(e.target.value) || 0 } : x
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="py-1.5">
                      <input
                        type="number"
                        step={1}
                        className="cyient-input text-xs font-mono text-right py-0.5"
                        value={Number((d.defaultLearningCurve * 100).toFixed(1))}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            departments: standards.departments.map((x) =>
                              x.id === d.id
                                ? { ...x, defaultLearningCurve: (parseFloat(e.target.value) || 99) / 100 }
                                : x
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={d.applyLearningCurve}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            departments: standards.departments.map((x) =>
                              x.id === d.id ? { ...x, applyLearningCurve: e.target.checked } : x
                            ),
                          })
                        }
                        className="accent-[#009CA6]"
                      />
                    </td>
                    <td className="py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={d.applyIpc}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            departments: standards.departments.map((x) =>
                              x.id === d.id ? { ...x, applyIpc: e.target.checked } : x
                            ),
                          })
                        }
                        className="accent-[#009CA6]"
                      />
                    </td>
                    <td className="py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={d.applyTraceability}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            departments: standards.departments.map((x) =>
                              x.id === d.id ? { ...x, applyTraceability: e.target.checked } : x
                            ),
                          })
                        }
                        className="accent-[#009CA6]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Complexity 1-5 Tables */}
          <div className="cyient-card p-5 space-y-3 overflow-x-auto">
            <h3 className="font-bold text-sm text-[#373A3D]">Complexity Multiplier Tables (Levels 1–5)</h3>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A]">
                  <th className="py-2 text-left">Process</th>
                  {[1, 2, 3, 4, 5].map((l) => (
                    <th key={l} className="py-2 text-right">Level {l}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {(Object.keys(standards.complexityTables) as Array<keyof ComplexityTables>).map((k) => (
                  <tr key={k}>
                    <td className="py-1.5 font-semibold capitalize">{k}</td>
                    {([1, 2, 3, 4, 5] as ComplexityLevel[]).map((l) => (
                      <td key={l} className="py-1.5 pl-2">
                        <input
                          type="number"
                          step={0.05}
                          className="cyient-input text-xs font-mono text-right py-0.5 w-20 ml-auto"
                          value={standards.complexityTables[k][l]}
                          onChange={(e) =>
                            onSaveStandards({
                              ...standards,
                              complexityTables: {
                                ...standards.complexityTables,
                                [k]: {
                                  ...standards.complexityTables[k],
                                  [l]: parseFloat(e.target.value) || 1,
                                },
                              },
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* IPC Matrix */}
          <div className="cyient-card p-5 space-y-3 overflow-x-auto">
            <h3 className="font-bold text-sm text-[#373A3D]">IPC Class Multipliers (Class 1 / 2 / 3)</h3>
            <table className="w-full text-xs border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A]">
                  <th className="py-2 text-left">Class</th>
                  {(Object.keys(standards.ipcMatrix[3]) as IpcMatrixKey[]).map((k) => (
                    <th key={k} className="py-2 px-1 text-right">{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {([1, 2, 3] as IpcClass[]).map((cls) => (
                  <tr key={cls}>
                    <td className="py-1.5 font-bold">Class {cls}</td>
                    {(Object.keys(standards.ipcMatrix[cls]) as IpcMatrixKey[]).map((k) => (
                      <td key={k} className="py-1.5 px-1">
                        <input
                          type="number"
                          step={0.05}
                          className="cyient-input text-[11px] font-mono text-right py-0.5 px-1 w-14 ml-auto"
                          value={standards.ipcMatrix[cls][k]}
                          onChange={(e) =>
                            onSaveStandards({
                              ...standards,
                              ipcMatrix: {
                                ...standards.ipcMatrix,
                                [cls]: {
                                  ...standards.ipcMatrix[cls],
                                  [k]: parseFloat(e.target.value) || 1,
                                },
                              },
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Traceability Matrix */}
          <div className="cyient-card p-5 space-y-3 overflow-x-auto">
            <h3 className="font-bold text-sm text-[#373A3D]">Traceability Multipliers (Levels 0–4)</h3>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A]">
                  <th className="py-2 text-left">Traceability Level</th>
                  {(Object.keys(standards.traceabilityMatrix[0]) as TraceMatrixKey[]).map((k) => (
                    <th key={k} className="py-2 text-right">{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {([0, 1, 2, 3, 4] as TraceabilityLevel[]).map((lvl) => (
                  <tr key={lvl}>
                    <td className="py-1.5 font-bold">Level {lvl}</td>
                    {(Object.keys(standards.traceabilityMatrix[lvl]) as TraceMatrixKey[]).map((k) => (
                      <td key={k} className="py-1.5 pl-2">
                        <input
                          type="number"
                          step={0.05}
                          className="cyient-input text-xs font-mono text-right py-0.5 w-20 ml-auto"
                          value={standards.traceabilityMatrix[lvl][k]}
                          onChange={(e) =>
                            onSaveStandards({
                              ...standards,
                              traceabilityMatrix: {
                                ...standards.traceabilityMatrix,
                                [lvl]: {
                                  ...standards.traceabilityMatrix[lvl],
                                  [k]: parseFloat(e.target.value) || 1,
                                },
                              },
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Mechanical Catalog */}
      {subTab === 'mech' && (
        <div className="cyient-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-[#373A3D]">Mechanical / Box Build Operations Catalog</h3>
              <p className="text-xs text-[#53565A]">Add, customize, or update standard Setup Min and Run Min/Unit times across all 8 categories.</p>
            </div>
            <button
              onClick={() =>
                onSaveStandards({
                  ...standards,
                  mechanicalCatalog: [
                    {
                      id: makeId('op'),
                      category: 'Hardware & Fasteners',
                      name: 'New Mechanical Operation',
                      setupMinutes: 2,
                      runMinutesPerUnit: 1.0,
                      unitLabel: 'ea',
                    },
                    ...standards.mechanicalCatalog,
                  ],
                })
              }
              className="cyient-btn-primary text-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Add Operation
            </button>
          </div>
          <div className="overflow-x-auto max-h-[60vh] matrix-scroll">
            <table className="w-full text-xs border-collapse min-w-[780px]">
              <thead className="sticky top-0 bg-[#F8FAFB] border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                <tr>
                  <th className="py-2 px-2 w-48">Category</th>
                  <th className="py-2 px-2">Operation Name</th>
                  <th className="py-2 px-2 w-24 text-right">Setup (m)</th>
                  <th className="py-2 px-2 w-24 text-right">Run (m)</th>
                  <th className="py-2 px-2 w-20">Unit</th>
                  <th className="py-2 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {standards.mechanicalCatalog.map((op) => (
                  <tr key={op.id}>
                    <td className="py-1.5 px-2">
                      <select
                        className="cyient-input text-xs py-1"
                        value={op.category}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            mechanicalCatalog: standards.mechanicalCatalog.map((o) =>
                              o.id === op.id ? { ...o, category: e.target.value as MechanicalCategory } : o
                            ),
                          })
                        }
                      >
                        {MECHANICAL_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        className="cyient-input text-xs py-1"
                        value={op.name}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            mechanicalCatalog: standards.mechanicalCatalog.map((o) =>
                              o.id === op.id ? { ...o, name: e.target.value } : o
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        step={0.5}
                        className="cyient-input text-xs font-mono text-right py-1"
                        value={op.setupMinutes}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            mechanicalCatalog: standards.mechanicalCatalog.map((o) =>
                              o.id === op.id ? { ...o, setupMinutes: parseFloat(e.target.value) || 0 } : o
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        step={0.05}
                        className="cyient-input text-xs font-mono text-right py-1"
                        value={op.runMinutesPerUnit}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            mechanicalCatalog: standards.mechanicalCatalog.map((o) =>
                              o.id === op.id
                                ? { ...o, runMinutesPerUnit: parseFloat(e.target.value) || 0 }
                                : o
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        className="cyient-input text-xs py-1"
                        value={op.unitLabel}
                        onChange={(e) =>
                          onSaveStandards({
                            ...standards,
                            mechanicalCatalog: standards.mechanicalCatalog.map((o) =>
                              o.id === op.id ? { ...o, unitLabel: e.target.value } : o
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <button
                        onClick={() =>
                          onSaveStandards({
                            ...standards,
                            mechanicalCatalog: standards.mechanicalCatalog.filter((o) => o.id !== op.id),
                          })
                        }
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Difficulty Presets */}
      {subTab === 'presets' && (
        <div className="cyient-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-[#373A3D]">Saved Difficulty &amp; Process Presets</h3>
              <p className="text-xs text-[#53565A]">Replaces Rev 3.8.4 Excel macros (Easy / Normal / Keebler fudge factor) with reusable presets.</p>
            </div>
            <button
              onClick={() =>
                onSaveStandards({
                  ...standards,
                  difficultyPresets: [
                    ...standards.difficultyPresets,
                    {
                      id: makeId('preset'),
                      name: 'Custom Preset',
                      description: 'Describe when to use this profile...',
                      learningCurve: 0.95,
                      globalDifficultyFactor: 1.05,
                    },
                  ],
                })
              }
              className="cyient-btn-primary text-xs"
            >
              <Plus className="w-3.5 h-3.5" /> New Preset
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {standards.difficultyPresets.map((p) => (
              <div key={p.id} className="p-4 rounded-lg border border-[#E2E5E9] bg-[#F8FAFB] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <input
                    className="cyient-input text-xs font-bold"
                    value={p.name}
                    onChange={(e) =>
                      onSaveStandards({
                        ...standards,
                        difficultyPresets: standards.difficultyPresets.map((x) =>
                          x.id === p.id ? { ...x, name: e.target.value } : x
                        ),
                      })
                    }
                  />
                  {!p.builtIn && (
                    <button
                      onClick={() =>
                        onSaveStandards({
                          ...standards,
                          difficultyPresets: standards.difficultyPresets.filter((x) => x.id !== p.id),
                        })
                      }
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <input
                  className="cyient-input text-xs"
                  value={p.description}
                  onChange={(e) =>
                    onSaveStandards({
                      ...standards,
                      difficultyPresets: standards.difficultyPresets.map((x) =>
                        x.id === p.id ? { ...x, description: e.target.value } : x
                      ),
                    })
                  }
                />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="cyient-label">Learning Curve %</label>
                    <input
                      type="number"
                      step={1}
                      placeholder="Dept (85–92%)"
                      title="Leave blank to use per-department industry slopes"
                      className="cyient-input text-xs font-mono text-right"
                      value={
                        p.learningCurve === null ? '' : Number((p.learningCurve * 100).toFixed(1))
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const nextLc =
                          raw === ''
                            ? null
                            : Number.isFinite(parseFloat(raw))
                              ? parseFloat(raw) / 100
                              : null;
                        onSaveStandards({
                          ...standards,
                          difficultyPresets: standards.difficultyPresets.map((x) =>
                            x.id === p.id ? { ...x, learningCurve: nextLc } : x
                          ),
                        });
                      }}
                    />
                  </div>
                  <div>
                    <label className="cyient-label">Difficulty Mult (x)</label>
                    <input
                      type="number"
                      step={0.05}
                      className="cyient-input text-xs font-mono text-right"
                      value={p.globalDifficultyFactor}
                      onChange={(e) =>
                        onSaveStandards({
                          ...standards,
                          difficultyPresets: standards.difficultyPresets.map((x) =>
                            x.id === p.id
                              ? { ...x, globalDifficultyFactor: parseFloat(e.target.value) || 1 }
                              : x
                          ),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="cyient-label">Default IPC</label>
                    <select
                      className="cyient-input text-xs"
                      value={p.defaultIpcClass ?? ''}
                      onChange={(e) =>
                        onSaveStandards({
                          ...standards,
                          difficultyPresets: standards.difficultyPresets.map((x) =>
                            x.id === p.id
                              ? {
                                  ...x,
                                  defaultIpcClass: e.target.value
                                    ? (Number(e.target.value) as IpcClass)
                                    : undefined,
                                }
                              : x
                          ),
                        })
                      }
                    >
                      <option value="">Keep</option>
                      <option value={1}>Class 1</option>
                      <option value={2}>Class 2</option>
                      <option value={3}>Class 3</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-tab 5: API Keys & Part Cache */}
      {subTab === 'apis' && (
        <div className="space-y-5">
          <div className="cyient-card p-5 space-y-4">
            <div>
              <h3 className="font-bold text-sm text-[#373A3D]">Live Part Lookup APIs (Stored Locally in api-config.json)</h3>
              <p className="text-xs text-[#53565A]">
                Credentials are saved only in your local portable <code className="font-mono">cyient-quote-data/api-config.json</code> next to the <code className="font-mono">.exe</code> and are never embedded in the app or sent to GitHub.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* DigiKey */}
              <div className="p-4 rounded-lg border border-[#E2E5E9] bg-[#F8FAFB] space-y-2.5">
                <div className="font-bold text-xs text-[#373A3D]">1. DigiKey Product Info API v4</div>
                <input
                  className="cyient-input text-xs font-mono"
                  placeholder="Client ID"
                  value={apiConfig.digikeyClientId}
                  onChange={(e) => onSaveApiConfig({ ...apiConfig, digikeyClientId: e.target.value })}
                />
                <input
                  type="password"
                  className="cyient-input text-xs font-mono"
                  placeholder="Client Secret"
                  value={apiConfig.digikeyClientSecret}
                  onChange={(e) => onSaveApiConfig({ ...apiConfig, digikeyClientSecret: e.target.value })}
                />
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={apiConfig.digikeySandbox}
                    onChange={(e) => onSaveApiConfig({ ...apiConfig, digikeySandbox: e.target.checked })}
                    className="accent-[#009CA6]"
                  />
                  Use Sandbox API endpoint
                </label>
                <button
                  disabled={testingProvider === 'digikey'}
                  onClick={() => void handleTest('digikey')}
                  className="cyient-btn-secondary w-full text-xs"
                >
                  {testingProvider === 'digikey' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Test DigiKey Connection
                </button>
                {testResults.digikey && (
                  <div className={`text-[11px] flex items-start gap-1 ${testResults.digikey.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {testResults.digikey.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    <span>{testResults.digikey.message}</span>
                  </div>
                )}
              </div>

              {/* Mouser */}
              <div className="p-4 rounded-lg border border-[#E2E5E9] bg-[#F8FAFB] space-y-2.5">
                <div className="font-bold text-xs text-[#373A3D]">2. Mouser Search API v1</div>
                <input
                  type="password"
                  className="cyient-input text-xs font-mono"
                  placeholder="Mouser Search API Key"
                  value={apiConfig.mouserApiKey}
                  onChange={(e) => onSaveApiConfig({ ...apiConfig, mouserApiKey: e.target.value })}
                />
                <p className="text-[11px] text-[#53565A]">
                  Used automatically when DigiKey has no hit or is unconfigured.
                </p>
                <button
                  disabled={testingProvider === 'mouser'}
                  onClick={() => void handleTest('mouser')}
                  className="cyient-btn-secondary w-full text-xs"
                >
                  {testingProvider === 'mouser' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Test Mouser Connection
                </button>
                {testResults.mouser && (
                  <div className={`text-[11px] flex items-start gap-1 ${testResults.mouser.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {testResults.mouser.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    <span>{testResults.mouser.message}</span>
                  </div>
                )}
              </div>

              {/* FindChips */}
              <div className="p-4 rounded-lg border border-[#E2E5E9] bg-[#F8FAFB] space-y-2.5">
                <div className="font-bold text-xs text-[#373A3D]">3. FindChips Web Fallback</div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={apiConfig.enableFindChipsFallback}
                    onChange={(e) =>
                      onSaveApiConfig({ ...apiConfig, enableFindChipsFallback: e.target.checked })
                    }
                    className="accent-[#009CA6]"
                  />
                  Enable FindChips metadata fallback
                </label>
                <p className="text-[11px] text-[#53565A]">
                  Best-effort public search fallback when APIs miss. Respects site blocks/bot gates gracefully without bypassing them.
                </p>
                <button
                  disabled={testingProvider === 'findchips'}
                  onClick={() => void handleTest('findchips')}
                  className="cyient-btn-secondary w-full text-xs"
                >
                  {testingProvider === 'findchips' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Test FindChips Reachability
                </button>
                {testResults.findchips && (
                  <div className={`text-[11px] flex items-start gap-1 ${testResults.findchips.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {testResults.findchips.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    <span>{testResults.findchips.message}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Learned Part Cache */}
          <div className="cyient-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#009CA6]" />
                <h3 className="font-bold text-sm text-[#373A3D]">
                  Learned Part Cache ({Object.keys(partCache).length} MPNs)
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <input
                  className="cyient-input w-56 text-xs py-1"
                  placeholder="Search cache..."
                  value={cacheSearch}
                  onChange={(e) => setCacheSearch(e.target.value)}
                />
                <button
                  disabled={Object.keys(partCache).length === 0}
                  onClick={() => {
                    if (window.confirm('Clear all cached MPN classifications?')) {
                      onSavePartCache({});
                      onNotify('Part cache cleared.');
                    }
                  }}
                  className="cyient-btn-secondary text-xs text-rose-600 disabled:opacity-40"
                >
                  Clear Cache
                </button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-72 matrix-scroll">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                    <th className="py-2">MPN</th>
                    <th className="py-2">Description</th>
                    <th className="py-2">Category</th>
                    <th className="py-2">Route / Pins</th>
                    <th className="py-2">Source</th>
                    <th className="py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {cacheEntries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[#53565A]">
                        Cache is empty. Classifications saved from the BOM Analyzer or API hits appear here automatically.
                      </td>
                    </tr>
                  ) : (
                    cacheEntries.map((entry) => (
                      <tr key={entry.normalizedMpn}>
                        <td className="py-1.5 font-mono font-semibold text-[#007377]">{entry.mpn}</td>
                        <td className="py-1.5 text-[#373A3D] truncate max-w-xs">{entry.description}</td>
                        <td className="py-1.5 font-semibold">{entry.category}</td>
                        <td className="py-1.5 font-mono">{entry.thRouting || '—'} {entry.pinCount ? `(${entry.pinCount}p)` : ''}</td>
                        <td className="py-1.5 capitalize text-[#53565A]">{entry.source}</td>
                        <td className="py-1.5 text-right">
                          <button
                            onClick={() => {
                              const next = { ...partCache };
                              delete next[entry.normalizedMpn];
                              onSavePartCache(next);
                            }}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Learned Customer BOM Formats */}
          <div className="cyient-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#009CA6]" />
                <h3 className="font-bold text-sm text-[#373A3D]">
                  Learned Customer BOM Formats ({(standards.bomTemplates ?? []).length})
                </h3>
              </div>
              <span className="text-[11px] text-[#53565A]">
                Auto-saved from the BOM Analyzer whenever you map columns for a customer.
              </span>
            </div>

            <div className="overflow-x-auto max-h-72 matrix-scroll">
              <table className="w-full text-xs border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Format Name</th>
                    <th className="py-2 pr-3 w-20 text-right">Hdr Row</th>
                    <th className="py-2 pr-3 w-24 text-center">Consolidate</th>
                    <th className="py-2 pr-3">Mapped Columns</th>
                    <th className="py-2 pr-3 w-28">Updated</th>
                    <th className="py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {(standards.bomTemplates ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[#53565A]">
                        No customer BOM formats saved yet. Upload a BOM in the BOM Analyzer, adjust columns if needed, and click <strong>Save Customer Format</strong>.
                      </td>
                    </tr>
                  ) : (
                    (standards.bomTemplates ?? []).map((tpl) => {
                      const mappedEntries = Object.entries(tpl.columnIndices).filter(
                        ([, idx]) => idx !== null
                      );
                      return (
                        <tr key={tpl.id}>
                          <td className="py-2 pr-3 font-bold text-[#373A3D]">{tpl.customer}</td>
                          <td className="py-2 pr-3 text-[#007377] font-semibold">
                            {tpl.templateName}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">
                            {tpl.headerRowOffset + 1}
                          </td>
                          <td className="py-2 pr-3 text-center">
                            {tpl.consolidate ? 'Yes' : 'No'}
                          </td>
                          <td className="py-2 pr-3">
                            <div className="flex flex-wrap gap-1">
                              {mappedEntries.map(([field, colIdx]) => {
                                const hdr =
                                  tpl.columnHeaders[
                                    field as keyof typeof tpl.columnHeaders
                                  ];
                                return (
                                  <span
                                    key={field}
                                    className="px-1.5 py-0.5 rounded bg-[#E6F5F6] text-[#007377] border border-[#99E0E5] text-[10px] font-mono"
                                  >
                                    {field}: {hdr || `Col ${(colIdx ?? 0) + 1}`}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-2 pr-3 text-[11px] text-[#53565A]">
                            {tpl.updatedAt.slice(0, 10)}
                          </td>
                          <td className="py-2 text-right">
                            <button
                              title="Delete saved BOM format"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Delete saved BOM format "${tpl.customer} — ${tpl.templateName}"?`
                                  )
                                ) {
                                  onSaveStandards({
                                    ...standards,
                                    bomTemplates: (standards.bomTemplates ?? []).filter(
                                      (t) => t.id !== tpl.id
                                    ),
                                  });
                                  onNotify(`Deleted BOM format "${tpl.customer} — ${tpl.templateName}".`);
                                }
                              }}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 6: Branding & Data */}
      {subTab === 'branding' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="cyient-card p-5 space-y-3">
            <h3 className="font-bold text-sm text-[#373A3D]">Company Branding &amp; Quote Numbering</h3>
            <div>
              <label className="cyient-label">Company Name</label>
              <input
                className="cyient-input"
                value={standards.branding.companyName}
                onChange={(e) =>
                  onSaveStandards({
                    ...standards,
                    branding: { ...standards.branding, companyName: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className="cyient-label">App Subtitle</label>
              <input
                className="cyient-input"
                value={standards.branding.appSubtitle}
                onChange={(e) =>
                  onSaveStandards({
                    ...standards,
                    branding: { ...standards.branding, appSubtitle: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className="cyient-label">Quote Number Prefix</label>
              <input
                className="cyient-input font-mono w-32"
                value={standards.branding.quotePrefix}
                onChange={(e) =>
                  onSaveStandards({
                    ...standards,
                    branding: { ...standards.branding, quotePrefix: e.target.value.toUpperCase() },
                  })
                }
              />
            </div>
          </div>

          <div className="cyient-card p-5 space-y-3">
            <h3 className="font-bold text-sm text-[#373A3D]">Portable Storage &amp; Backups</h3>
            <p className="text-xs text-[#53565A]">
              {desktopInfo.available
                ? `Connected to portable folder: ${desktopInfo.dataDir}`
                : 'Running in browser localStorage mode. Build/launch the .exe for shared-drive portable JSON storage and live part API lookups.'}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {desktopInfo.available && (
                <button
                  onClick={() => void dataService.openDataDir()}
                  className="cyient-btn-secondary text-xs"
                >
                  <FolderOpen className="w-4 h-4" /> Open Data Folder
                </button>
              )}
              <button onClick={exportBackup} className="cyient-btn-primary text-xs">
                <Download className="w-4 h-4" /> Export Full JSON Backup
              </button>
              <label className="cyient-btn-secondary text-xs cursor-pointer">
                <Upload className="w-4 h-4" /> Import JSON Backup
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importBackup(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

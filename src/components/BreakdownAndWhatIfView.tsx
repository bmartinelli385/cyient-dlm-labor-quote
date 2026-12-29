import { useMemo, useState } from 'react';
import { BarChart3, GitCompareArrows, RotateCcw } from 'lucide-react';
import type {
  DepartmentId,
  IpcClass,
  ProcessStandards,
  QuoteCalculationResult,
  QuoteRecord,
  TraceabilityLevel,
} from '../types/quote';
import { fmtCurrency, fmtNumber } from '../utils/format';
import { buildWhatIfScenario, type WhatIfScenarioSpec } from '../utils/quoteEngine';

interface BreakdownAndWhatIfViewProps {
  quote: QuoteRecord;
  calc: QuoteCalculationResult;
  standards: ProcessStandards;
  onChange: (updater: (q: QuoteRecord) => QuoteRecord) => void;
}

export function BreakdownAndWhatIfView({
  quote,
  calc,
  standards,
  onChange,
}: BreakdownAndWhatIfViewProps) {
  const [subTab, setSubTab] = useState<'depts' | 'whatif'>('depts');
  const [editingDeptId, setEditingDeptId] = useState<DepartmentId | null>(null);

  const [scenarioA, setScenarioA] = useState<WhatIfScenarioSpec>({
    label: 'Scenario A — Mature Repeat (85% LC)',
    presetId: 'easy',
  });
  const [scenarioB, setScenarioB] = useState<WhatIfScenarioSpec>({
    label: 'Scenario B — Hard / IPC-3',
    presetId: 'hard',
    ipcClass: 3,
  });

  const scenarioACalc = useMemo(
    () => buildWhatIfScenario(quote, standards, scenarioA),
    [quote, standards, scenarioA]
  );
  const scenarioBCalc = useMemo(
    () => buildWhatIfScenario(quote, standards, scenarioB),
    [quote, standards, scenarioB]
  );

  const allTiers = [calc.controlTier, ...calc.tiers];
  const primaryTier = calc.tiers.find((t) => t.quoteQty > 0) ?? calc.controlTier;
  const maxCost = Math.max(
    0.01,
    ...primaryTier.departments.map((d) => d.costPerUnit)
  );

  const updateDeptOverride = (
    deptId: DepartmentId,
    patch: { hourlyRate?: number; learningCurve?: number; timeMultiplier?: number }
  ) => {
    onChange((q) => {
      const existing = q.overrides.departments[deptId] ?? {};
      return {
        ...q,
        overrides: {
          ...q.overrides,
          departments: {
            ...q.overrides.departments,
            [deptId]: { ...existing, ...patch },
          },
        },
      };
    });
  };

  const resetDeptOverride = (deptId: DepartmentId) => {
    onChange((q) => {
      const copy = { ...q.overrides.departments };
      delete copy[deptId];
      return { ...q, overrides: { ...q.overrides, departments: copy } };
    });
  };

  return (
    <div className="space-y-5">
      {/* Sub-tab bar */}
      <div className="cyient-card p-2 inline-flex gap-1">
        <button
          onClick={() => setSubTab('depts')}
          className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer transition ${
            subTab === 'depts'
              ? 'bg-[#009CA6] text-white'
              : 'text-[#53565A] hover:bg-[#F4F5F6]'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Department Times &amp; Costs
        </button>
        <button
          onClick={() => setSubTab('whatif')}
          className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer transition ${
            subTab === 'whatif'
              ? 'bg-[#009CA6] text-white'
              : 'text-[#53565A] hover:bg-[#F4F5F6]'
          }`}
        >
          <GitCompareArrows className="w-4 h-4" />
          Side-by-Side What-If Comparison
        </button>
      </div>

      {subTab === 'depts' && (
        <>
          {/* Cost Distribution Bar Chart */}
          <div className="cyient-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-[#373A3D]">
                  Direct Labor Cost Distribution — {primaryTier.label}
                </h3>
                <p className="text-xs text-[#53565A]">Click any department row below to override hourly rate, learning curve %, or time multiplier.</p>
              </div>
              <div className="font-mono text-sm font-bold text-[#007377]">
                {fmtCurrency(primaryTier.stdLaborCostPerUnit + primaryTier.testProgCostPerUnit)} direct •{' '}
                {fmtCurrency(primaryTier.totalBurdenedLaborPerUnit)} burdened/u
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1.5">
              {primaryTier.departments
                .filter((d) => d.secPerUnit > 0)
                .sort((a, b) => b.costPerUnit - a.costPerUnit)
                .slice(0, 12)
                .map((d) => (
                  <div key={d.id} className="flex items-center gap-3 text-xs">
                    <span className="w-40 truncate font-medium text-[#373A3D]">{d.label}</span>
                    <div className="flex-1 h-4 bg-[#ECEEEF] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${d.category === 'test' ? 'bg-[#373A3D]' : 'bg-[#009CA6]'}`}
                        style={{ width: `${Math.max(2, (d.costPerUnit / maxCost) * 100)}%` }}
                      />
                    </div>
                    <span className="w-16 text-right font-mono text-[11px] font-semibold">
                      {fmtCurrency(d.costPerUnit)}
                    </span>
                  </div>
                ))}
            </div>
          </div>

          {/* 24-Department Matrix Table */}
          <div className="cyient-card overflow-hidden">
            <div className="overflow-x-auto matrix-scroll">
              <table className="w-full text-xs border-collapse min-w-[980px]">
                <thead>
                  <tr className="bg-[#373A3D] text-white text-[10px] font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3 text-left sticky left-0 bg-[#373A3D] z-10">Department</th>
                    <th className="py-2.5 px-2 text-right">Rate</th>
                    <th className="py-2.5 px-2 text-right">LC%</th>
                    <th className="py-2.5 px-2 text-right">IPC</th>
                    <th className="py-2.5 px-2 text-right">Trace</th>
                    {allTiers.map((t) => (
                      <th key={t.id} className="py-2.5 px-3 text-right whitespace-nowrap">
                        {t.isControl ? 'Control (1/1)' : `Order ${t.quoteQty.toLocaleString()}`}
                        <div className="text-[9px] font-normal text-slate-300">
                          {t.isControl ? 'sec / $' : `Kit ${t.effectiveKitQty.toLocaleString()}`}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {calc.controlTier.departments.map((cd, rowIdx) => {
                    const isEditing = editingDeptId === cd.id;
                    const stdDept = standards.departments[rowIdx];
                    const deptOv = quote.overrides.departments[cd.id];
                    return (
                      <tr
                        key={cd.id}
                        className={`hover:bg-[#F4F9F9] cursor-pointer ${cd.isOverridden ? 'bg-amber-50/60' : ''}`}
                        onClick={() => setEditingDeptId(isEditing ? null : cd.id)}
                      >
                        <td className="py-2 px-3 font-medium text-[#373A3D] sticky left-0 bg-inherit z-10 border-r border-[#ECEEEF]">
                          <div className="flex items-center justify-between gap-2">
                            <span>{cd.label}</span>
                            {cd.isOverridden && <span className="override-badge">OV</span>}
                          </div>
                          {isEditing && (
                            <div
                              className="mt-2 p-2 bg-white border border-amber-300 rounded-lg space-y-1.5 shadow-sm cursor-default"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                                <div>
                                  <span className="text-[#53565A] block">Rate ($/h)</span>
                                  <input
                                    type="number"
                                    min={0}
                                    className="cyient-input text-[11px] py-0.5 px-1 font-mono"
                                    value={deptOv?.hourlyRate ?? stdDept.hourlyRate}
                                    onChange={(e) =>
                                      updateDeptOverride(cd.id, {
                                        hourlyRate: parseFloat(e.target.value) || 0,
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <span className="text-[#53565A] block">LC %</span>
                                  <input
                                    type="number"
                                    min={50}
                                    max={120}
                                    className="cyient-input text-[11px] py-0.5 px-1 font-mono"
                                    value={Number(((deptOv?.learningCurve ?? cd.learningCurve) * 100).toFixed(1))}
                                    onChange={(e) =>
                                      updateDeptOverride(cd.id, {
                                        learningCurve: (parseFloat(e.target.value) || 92) / 100,
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <span className="text-[#53565A] block">Time Mult</span>
                                  <input
                                    type="number"
                                    min={0.1}
                                    max={5}
                                    step={0.05}
                                    className="cyient-input text-[11px] py-0.5 px-1 font-mono"
                                    value={deptOv?.timeMultiplier ?? 1}
                                    onChange={(e) =>
                                      updateDeptOverride(cd.id, {
                                        timeMultiplier: parseFloat(e.target.value) || 1,
                                      })
                                    }
                                  />
                                </div>
                              </div>
                              {cd.isOverridden && (
                                <button
                                  onClick={() => resetDeptOverride(cd.id)}
                                  className="text-[10px] font-semibold text-amber-800 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" /> Reset dept override
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-mono">${cd.hourlyRate}</td>
                        <td className="py-2 px-2 text-right font-mono">
                          {stdDept.applyLearningCurve ? (
                            <span>{(cd.learningCurve * 100).toFixed(0)}%</span>
                          ) : (
                            <span
                              className="text-[10px] text-slate-400 font-sans"
                              title="Machine-paced — LC disabled in Standards"
                            >
                              Fixed
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-mono">{cd.ipcFactor}x</td>
                        <td className="py-2 px-2 text-right font-mono">{cd.traceFactor}x</td>
                        {allTiers.map((t) => {
                          const td = t.departments[rowIdx];
                          return (
                            <td key={t.id} className="py-2 px-3 text-right font-mono">
                              <div className={td.secPerUnit > 0 ? 'text-[#373A3D]' : 'text-slate-300'}>
                                {fmtNumber(td.secPerUnit, 1)}s
                              </div>
                              <div className={`text-[10px] ${td.costPerUnit > 0 ? 'text-[#007377] font-semibold' : 'text-slate-300'}`}>
                                {fmtCurrency(td.costPerUnit)}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}

                  {/* Summary Subtotals */}
                  <tr className="bg-[#F4F5F6] font-bold border-t-2 border-[#D1D5DB]">
                    <td className="py-2 px-3 sticky left-0 bg-[#F4F5F6]" colSpan={5}>Standard Direct Labor (hrs / $)</td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-3 text-right font-mono">
                        <div>{fmtNumber(t.stdLaborHrsPerUnit, 3)}h</div>
                        <div className="text-[#007377]">{fmtCurrency(t.stdLaborCostPerUnit)}</div>
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#F4F5F6] font-bold">
                    <td className="py-2 px-3 sticky left-0 bg-[#F4F5F6]" colSpan={5}>Test / Prog / Flying Probe (hrs / $)</td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-3 text-right font-mono">
                        <div>{fmtNumber(t.testProgHrsPerUnit, 3)}h</div>
                        <div className="text-[#007377]">{fmtCurrency(t.testProgCostPerUnit)}</div>
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#F8FAFB]">
                    <td className="py-2 px-3 sticky left-0 bg-[#F8FAFB] font-semibold" colSpan={5}>
                      Mfg. Overhead ({calc.controlTier.mfgOhRate}x)
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-2 px-3 text-right font-mono text-[#53565A]">
                        {fmtCurrency(t.mfgOhCostPerUnit)}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#E6F5F6] font-bold text-[#007377] border-t-2 border-[#009CA6]">
                    <td className="py-3 px-3 sticky left-0 bg-[#E6F5F6]" colSpan={5}>
                      TOTAL BURDENED LABOR / UNIT
                    </td>
                    {allTiers.map((t) => (
                      <td key={t.id} className="py-3 px-3 text-right font-mono text-sm">
                        {fmtCurrency(t.totalBurdenedLaborPerUnit)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subTab === 'whatif' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: 'Comparison Scenario A', spec: scenarioA, setSpec: setScenarioA },
              { title: 'Comparison Scenario B', spec: scenarioB, setSpec: setScenarioB },
            ].map(({ title, spec, setSpec }) => (
              <div key={title} className="cyient-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-[#373A3D]">{title}</h4>
                  <input
                    className="cyient-input text-xs w-52 py-1"
                    value={spec.label}
                    onChange={(e) => setSpec({ ...spec, label: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="cyient-label">Preset</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.presetId ?? ''}
                      onChange={(e) => setSpec({ ...spec, presetId: e.target.value || undefined })}
                    >
                      <option value="">Keep Current</option>
                      {standards.difficultyPresets.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="cyient-label">IPC Class</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.ipcClass ?? ''}
                      onChange={(e) =>
                        setSpec({
                          ...spec,
                          ipcClass: e.target.value ? (Number(e.target.value) as IpcClass) : undefined,
                        })
                      }
                    >
                      <option value="">Keep ({quote.ipcClass})</option>
                      <option value={1}>Class 1</option>
                      <option value={2}>Class 2</option>
                      <option value={3}>Class 3</option>
                    </select>
                  </div>
                  <div>
                    <label className="cyient-label">Traceability</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.traceabilityLevel ?? ''}
                      onChange={(e) =>
                        setSpec({
                          ...spec,
                          traceabilityLevel:
                            e.target.value !== ''
                              ? (Number(e.target.value) as TraceabilityLevel)
                              : undefined,
                        })
                      }
                    >
                      <option value="">Keep ({quote.traceabilityLevel})</option>
                      {[0, 1, 2, 3, 4].map((l) => (
                        <option key={l} value={l}>Level {l}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="cyient-label">TH Solder</label>
                    <select
                      className="cyient-input text-xs py-1"
                      value={spec.solderMode ?? 'keep'}
                      onChange={(e) =>
                        setSpec({
                          ...spec,
                          solderMode: e.target.value as 'keep' | 'wave' | 'selective',
                        })
                      }
                    >
                      <option value="keep">Keep Current</option>
                      <option value="wave">Wave Solder</option>
                      <option value="selective">Selective Solder</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="cyient-card overflow-hidden">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#373A3D] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 text-left">Quantity Tier</th>
                  <th className="py-3 px-4 text-right">Baseline (Current)</th>
                  <th className="py-3 px-4 text-right">{scenarioA.label}</th>
                  <th className="py-3 px-4 text-right">Delta A</th>
                  <th className="py-3 px-4 text-right">{scenarioB.label}</th>
                  <th className="py-3 px-4 text-right">Delta B</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {calc.tiers.map((t, idx) => {
                  const ta = scenarioACalc.tiers[idx];
                  const tb = scenarioBCalc.tiers[idx];
                  const dA = ta.totalBurdenedLaborPerUnit - t.totalBurdenedLaborPerUnit;
                  const pctA = t.totalBurdenedLaborPerUnit > 0 ? (dA / t.totalBurdenedLaborPerUnit) * 100 : 0;
                  const dB = tb.totalBurdenedLaborPerUnit - t.totalBurdenedLaborPerUnit;
                  const pctB = t.totalBurdenedLaborPerUnit > 0 ? (dB / t.totalBurdenedLaborPerUnit) * 100 : 0;

                  return (
                    <tr key={t.id} className="hover:bg-[#F8FAFB]">
                      <td className="py-3 px-4 font-semibold text-[#373A3D]">{t.label}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">{fmtCurrency(t.totalBurdenedLaborPerUnit)}/u</div>
                        <div className="text-[10px] text-[#53565A]">
                          {fmtNumber(t.stdLaborHrsPerUnit + t.testProgHrsPerUnit, 3)}h • {fmtCurrency(t.burdenedOrderTotal, 0)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">{fmtCurrency(ta.totalBurdenedLaborPerUnit)}/u</div>
                        <div className="text-[10px] text-[#53565A]">{fmtCurrency(ta.burdenedOrderTotal, 0)}</div>
                      </td>
                      <td className={`py-3 px-4 text-right font-mono font-bold ${dA > 0 ? 'text-rose-600' : dA < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {dA >= 0 ? '+' : ''}{fmtCurrency(dA)} ({pctA >= 0 ? '+' : ''}{pctA.toFixed(1)}%)
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">{fmtCurrency(tb.totalBurdenedLaborPerUnit)}/u</div>
                        <div className="text-[10px] text-[#53565A]">{fmtCurrency(tb.burdenedOrderTotal, 0)}</div>
                      </td>
                      <td className={`py-3 px-4 text-right font-mono font-bold ${dB > 0 ? 'text-rose-600' : dB < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {dB >= 0 ? '+' : ''}{fmtCurrency(dB)} ({pctB >= 0 ? '+' : ''}{pctB.toFixed(1)}%)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

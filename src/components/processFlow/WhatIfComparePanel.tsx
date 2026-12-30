import type {
  IpcClass,
  ProcessFlowCalculationResult,
  ProcessStandards,
  QuoteRecord,
  TraceabilityLevel,
} from '../../types/quote';
import { fmtCurrency } from '../../utils/format';
import type { WhatIfScenarioSpec } from '../../utils/quoteEngine';

interface WhatIfComparePanelProps {
  quote: QuoteRecord;
  flowCalc: ProcessFlowCalculationResult;
  standards: ProcessStandards;
  scenarioA: WhatIfScenarioSpec;
  setScenarioA: (spec: WhatIfScenarioSpec) => void;
  scenarioB: WhatIfScenarioSpec;
  setScenarioB: (spec: WhatIfScenarioSpec) => void;
  scenarioACalc: ProcessFlowCalculationResult;
  scenarioBCalc: ProcessFlowCalculationResult;
}

export function WhatIfComparePanel({
  quote,
  flowCalc,
  standards,
  scenarioA,
  setScenarioA,
  scenarioB,
  setScenarioB,
  scenarioACalc,
  scenarioBCalc,
}: WhatIfComparePanelProps) {
  return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: 'Comparison Scenario A', spec: scenarioA, setSpec: setScenarioA },
              { title: 'Comparison Scenario B', spec: scenarioB, setSpec: setScenarioB },
            ].map(({ title, spec, setSpec }) => (
              <div key={title} className="cyient-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-sm text-[#373A3D]">{title}</h4>
                  <input
                    className="cyient-input text-xs w-56 py-1"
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
                      onChange={(e) =>
                        setSpec({ ...spec, presetId: e.target.value || undefined })
                      }
                    >
                      <option value="">Keep Current</option>
                      {standards.difficultyPresets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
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
                          ipcClass: e.target.value
                            ? (Number(e.target.value) as IpcClass)
                            : undefined,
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
                        <option key={l} value={l}>
                          Level {l}
                        </option>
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
                  <th className="py-3 px-4 text-left">Order / Kit Tier</th>
                  <th className="py-3 px-4 text-right">Baseline (Current)</th>
                  <th className="py-3 px-4 text-right">{scenarioA.label}</th>
                  <th className="py-3 px-4 text-right">Delta A</th>
                  <th className="py-3 px-4 text-right">{scenarioB.label}</th>
                  <th className="py-3 px-4 text-right">Delta B</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEF]">
                {flowCalc.tiers.map((t, idx) => {
                  const ta = scenarioACalc.tiers[idx];
                  const tb = scenarioBCalc.tiers[idx];
                  const dA = ta.totalBurdenedLaborPerUnit - t.totalBurdenedLaborPerUnit;
                  const pctA =
                    t.totalBurdenedLaborPerUnit > 0 ? (dA / t.totalBurdenedLaborPerUnit) * 100 : 0;
                  const dB = tb.totalBurdenedLaborPerUnit - t.totalBurdenedLaborPerUnit;
                  const pctB =
                    t.totalBurdenedLaborPerUnit > 0 ? (dB / t.totalBurdenedLaborPerUnit) * 100 : 0;

                  return (
                    <tr key={t.id} className="hover:bg-[#F8FAFB]">
                      <td className="py-3 px-4 font-semibold text-[#373A3D]">{t.label}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">
                          {fmtCurrency(t.totalBurdenedLaborPerUnit)}/u
                        </div>
                        <div className="text-[10px] text-[#53565A]">
                          VA {t.vaPct.toFixed(0)}% • {fmtCurrency(t.burdenedOrderTotal, 0)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">
                          {fmtCurrency(ta.totalBurdenedLaborPerUnit)}/u
                        </div>
                        <div className="text-[10px] text-[#53565A]">
                          VA {ta.vaPct.toFixed(0)}% • {fmtCurrency(ta.burdenedOrderTotal, 0)}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold ${
                          dA > 0 ? 'text-rose-600' : dA < 0 ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {dA >= 0 ? '+' : ''}
                        {fmtCurrency(dA)} ({pctA >= 0 ? '+' : ''}
                        {pctA.toFixed(1)}%)
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold">
                          {fmtCurrency(tb.totalBurdenedLaborPerUnit)}/u
                        </div>
                        <div className="text-[10px] text-[#53565A]">
                          VA {tb.vaPct.toFixed(0)}% • {fmtCurrency(tb.burdenedOrderTotal, 0)}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold ${
                          dB > 0 ? 'text-rose-600' : dB < 0 ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {dB >= 0 ? '+' : ''}
                        {fmtCurrency(dB)} ({pctB >= 0 ? '+' : ''}
                        {pctB.toFixed(1)}%)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
  );
}

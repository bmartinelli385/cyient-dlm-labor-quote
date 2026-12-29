import { Plus, Trash2 } from 'lucide-react';
import { makeId } from '../data/defaultStandards';
import type {
  ProcessStandards,
  QuoteCalculationResult,
  QuoteRecord,
  StencilType,
} from '../types/quote';
import { fmtCurrency, fmtNumber } from '../utils/format';

interface NreViewProps {
  quote: QuoteRecord;
  calc: QuoteCalculationResult;
  standards: ProcessStandards;
  onChange: (updater: (q: QuoteRecord) => QuoteRecord) => void;
}

export function NreView({ quote, calc, standards, onChange }: NreViewProps) {
  const effectiveBlendedRate = quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate;
  const effectiveOhRate = quote.overrides.nreOhRate ?? standards.rates.nreOhRate;
  const effectiveMarkupPct = quote.overrides.nreMarkupPct ?? standards.rates.nreMarkupPct;

  const selectedMechTier = standards.nreMechDocTiers.find(
    (t) => t.id === quote.nre.mechNre.docTierId
  );

  return (
    <div className="space-y-5">
      {/* Top NRE Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="cyient-card p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#53565A]">Total Support Hrs</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#373A3D]">
            {fmtNumber(calc.nre.totalSupportHours, 2)} hrs
          </div>
          <div className="text-[11px] text-[#53565A]">
            PCB {fmtNumber(calc.nre.pcbSupportHours, 1)} • Mech {fmtNumber(calc.nre.mechSupportHours, 1)}
          </div>
        </div>
        <div className="cyient-card p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#53565A]">Support + OH</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#373A3D]">
            {fmtCurrency(calc.nre.totalSupportAndOh)}
          </div>
          <div className="text-[11px] text-[#53565A]">
            Rate {fmtCurrency(effectiveBlendedRate)}/hr • OH {effectiveOhRate}x
          </div>
        </div>
        <div className="cyient-card p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#53565A]">Tooling &amp; Fixtures</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#373A3D]">
            {fmtCurrency(calc.nre.totalToolingCost)}
          </div>
          <div className="text-[11px] text-[#53565A]">
            Mech fx {fmtCurrency(calc.nre.mechFixtureCost)}
          </div>
        </div>
        <div className="cyient-card p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#53565A]">Markup</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#373A3D]">
            {fmtCurrency(calc.nre.markupAmount)}
          </div>
          <div className="text-[11px] text-[#53565A]">
            {(effectiveMarkupPct * 100).toFixed(1)}% markup
          </div>
        </div>
        <div className="cyient-card p-4 bg-[#E6F5F6] border-[#99E0E5]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#007377]">Final NRE Price</div>
          <div className="mt-1 text-2xl font-bold font-mono text-[#007377]">
            {fmtCurrency(calc.nre.nrePrice)}
          </div>
          <div className="text-[11px] text-[#007377]">
            Pre-markup {fmtCurrency(calc.nre.totalNreBeforeMarkup)}
          </div>
        </div>
      </div>

      {/* Rate Overrides */}
      <div className="cyient-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="cyient-label">
            NRE Blended Hourly Rate ($/hr)
            {quote.overrides.nreBlendedRate !== null && (
              <span className="override-badge ml-2">Std: ${standards.rates.nreBlendedRate}</span>
            )}
          </label>
          <input
            type="number"
            min={0}
            step={1}
            className={`cyient-input font-mono ${quote.overrides.nreBlendedRate !== null ? 'override-ring' : ''}`}
            value={effectiveBlendedRate}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              onChange((q) => ({
                ...q,
                overrides: {
                  ...q.overrides,
                  nreBlendedRate: Number.isFinite(v) && v !== standards.rates.nreBlendedRate ? v : null,
                },
              }));
            }}
          />
        </div>
        <div>
          <label className="cyient-label">
            NRE OH Multiplier
            {quote.overrides.nreOhRate !== null && (
              <span className="override-badge ml-2">Std: {standards.rates.nreOhRate}x</span>
            )}
          </label>
          <input
            type="number"
            min={0}
            step={0.05}
            className={`cyient-input font-mono ${quote.overrides.nreOhRate !== null ? 'override-ring' : ''}`}
            value={effectiveOhRate}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              onChange((q) => ({
                ...q,
                overrides: {
                  ...q.overrides,
                  nreOhRate: Number.isFinite(v) && v !== standards.rates.nreOhRate ? v : null,
                },
              }));
            }}
          />
        </div>
        <div>
          <label className="cyient-label">
            NRE Markup (%)
            {quote.overrides.nreMarkupPct !== null && (
              <span className="override-badge ml-2">Std: {(standards.rates.nreMarkupPct * 100).toFixed(1)}%</span>
            )}
          </label>
          <input
            type="number"
            min={0}
            step={0.5}
            className={`cyient-input font-mono ${quote.overrides.nreMarkupPct !== null ? 'override-ring' : ''}`}
            value={Number((effectiveMarkupPct * 100).toFixed(2))}
            onChange={(e) => {
              const v = parseFloat(e.target.value) / 100;
              onChange((q) => ({
                ...q,
                overrides: {
                  ...q.overrides,
                  nreMarkupPct: Number.isFinite(v) && Math.abs(v - standards.rates.nreMarkupPct) > 0.0001 ? v : null,
                },
              }));
            }}
          />
        </div>
      </div>

      {/* PCB Product Support */}
      <div className="cyient-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#373A3D]">PCB Product Support &amp; Engineering Documentation</h3>
            <p className="text-xs text-[#53565A]">Based on Rev 3.8.4 Data Validation templates — add CAD/Gerber, up-rev, or BOM change hours.</p>
          </div>
          <button
            className="cyient-btn-primary text-xs"
            onClick={() =>
              onChange((q) => ({
                ...q,
                nre: {
                  ...q.nre,
                  pcbSupportItems: [
                    ...q.nre.pcbSupportItems,
                    {
                      id: makeId('ns'),
                      templateId: standards.nrePcbDocTemplates[0]?.id ?? null,
                      description: standards.nrePcbDocTemplates[0]?.label ?? 'Custom PCB Engineering',
                      hours: standards.nrePcbDocTemplates[0]?.defaultHours ?? 2,
                      additionalHours: 0,
                    },
                  ],
                },
              }))
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Support Line
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E5E9] text-[11px] font-bold uppercase text-[#53565A] text-left">
                <th className="py-2 pr-3 w-72">Template</th>
                <th className="py-2 pr-3">Description</th>
                <th className="py-2 pr-3 w-24 text-right">Base Hrs</th>
                <th className="py-2 pr-3 w-24 text-right">Add. Hrs</th>
                <th className="py-2 pr-3 w-28 text-right">Cost</th>
                <th className="py-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEF]">
              {quote.nre.pcbSupportItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-xs text-[#53565A]">
                    No PCB engineering support lines added.
                  </td>
                </tr>
              ) : (
                quote.nre.pcbSupportItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-3">
                      <select
                        className="cyient-input text-xs"
                        value={item.templateId ?? 'custom'}
                        onChange={(e) => {
                          const tpl = standards.nrePcbDocTemplates.find((t) => t.id === e.target.value);
                          onChange((q) => ({
                            ...q,
                            nre: {
                              ...q.nre,
                              pcbSupportItems: q.nre.pcbSupportItems.map((s) =>
                                s.id === item.id
                                  ? {
                                      ...s,
                                      templateId: tpl ? tpl.id : null,
                                      description: tpl ? tpl.label : s.description,
                                      hours: tpl ? tpl.defaultHours : s.hours,
                                    }
                                  : s
                              ),
                            },
                          }));
                        }}
                      >
                        {standards.nrePcbDocTemplates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label} ({t.defaultHours}h)
                          </option>
                        ))}
                        <option value="custom">Custom...</option>
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        className="cyient-input text-xs"
                        value={item.description}
                        onChange={(e) =>
                          onChange((q) => ({
                            ...q,
                            nre: {
                              ...q.nre,
                              pcbSupportItems: q.nre.pcbSupportItems.map((s) =>
                                s.id === item.id ? { ...s, description: e.target.value } : s
                              ),
                            },
                          }))
                        }
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        min={0}
                        step={0.25}
                        className="cyient-input text-xs text-right font-mono"
                        value={item.hours}
                        onChange={(e) =>
                          onChange((q) => ({
                            ...q,
                            nre: {
                              ...q.nre,
                              pcbSupportItems: q.nre.pcbSupportItems.map((s) =>
                                s.id === item.id ? { ...s, hours: parseFloat(e.target.value) || 0 } : s
                              ),
                            },
                          }))
                        }
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        min={0}
                        step={0.25}
                        className="cyient-input text-xs text-right font-mono"
                        value={item.additionalHours}
                        onChange={(e) =>
                          onChange((q) => ({
                            ...q,
                            nre: {
                              ...q.nre,
                              pcbSupportItems: q.nre.pcbSupportItems.map((s) =>
                                s.id === item.id ? { ...s, additionalHours: parseFloat(e.target.value) || 0 } : s
                              ),
                            },
                          }))
                        }
                      />
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-xs font-semibold">
                      {fmtCurrency((item.hours + item.additionalHours) * effectiveBlendedRate)}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() =>
                          onChange((q) => ({
                            ...q,
                            nre: {
                              ...q.nre,
                              pcbSupportItems: q.nre.pcbSupportItems.filter((s) => s.id !== item.id),
                            },
                          }))
                        }
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mechanical NRE Estimator */}
      <div className="cyient-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#373A3D]">Mechanical / Box Build NRE Estimator</h3>
            <p className="text-xs text-[#53565A]">
              Work instruction tiers from Rev 3.8.4 (Small 1–5 pg, Medium 6–15 pg, Large 16–25 pg, Very Large 50+ pg), customer engineering adders, AS9102 FAI, and mechanical fixtures.
            </p>
          </div>
          <div className="font-mono text-sm font-bold text-[#007377]">
            {fmtNumber(calc.nre.mechSupportHours, 1)} hrs ({fmtCurrency(calc.nre.mechSupportCost)}) + Fixtures {fmtCurrency(calc.nre.mechFixtureCost)}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="cyient-label">Work Instruction / Doc Tier</label>
            <select
              className="cyient-input"
              value={quote.nre.mechNre.docTierId}
              onChange={(e) =>
                onChange((q) => ({
                  ...q,
                  nre: {
                    ...q.nre,
                    mechNre: {
                      ...q.nre.mechNre,
                      docTierId: e.target.value,
                      docHoursOverride: null,
                    },
                  },
                }))
              }
            >
              {standards.nreMechDocTiers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} ({t.pageRange} • {t.defaultHours}h)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="cyient-label">
              Doc Hours
              {quote.nre.mechNre.docHoursOverride !== null && (
                <span className="override-badge ml-1">Std: {selectedMechTier?.defaultHours ?? 0}h</span>
              )}
            </label>
            <input
              type="number"
              min={0}
              step={1}
              className={`cyient-input font-mono ${quote.nre.mechNre.docHoursOverride !== null ? 'override-ring' : ''}`}
              value={calc.nre.mechDocHours}
              onChange={(e) => {
                const v = parseFloat(e.target.value) || 0;
                const std = selectedMechTier?.defaultHours ?? 0;
                onChange((q) => ({
                  ...q,
                  nre: {
                    ...q.nre,
                    mechNre: {
                      ...q.nre.mechNre,
                      docHoursOverride: v !== std ? v : null,
                    },
                  },
                }));
              }}
            />
          </div>
          <div>
            <label className="cyient-label">Customer Eng / Attention Adder (hrs)</label>
            <input
              type="number"
              min={0}
              step={1}
              className="cyient-input font-mono"
              value={quote.nre.mechNre.customerEngAdderHours}
              onChange={(e) =>
                onChange((q) => ({
                  ...q,
                  nre: {
                    ...q.nre,
                    mechNre: {
                      ...q.nre.mechNre,
                      customerEngAdderHours: parseFloat(e.target.value) || 0,
                    },
                  },
                }))
              }
            />
          </div>
          <div>
            <label className="cyient-label">AS9102 FAI Paperwork (hrs)</label>
            <input
              type="number"
              min={0}
              step={0.5}
              className="cyient-input font-mono"
              value={quote.nre.mechNre.as9102FaiHours}
              onChange={(e) =>
                onChange((q) => ({
                  ...q,
                  nre: {
                    ...q.nre,
                    mechNre: {
                      ...q.nre.mechNre,
                      as9102FaiHours: parseFloat(e.target.value) || 0,
                    },
                  },
                }))
              }
            />
          </div>
        </div>

        <div>
          <label className="cyient-label">Customer Engineering / Special Requirements Note</label>
          <input
            className="cyient-input"
            placeholder="e.g., Special torque verification, Otis/Hamilton-level doc review, cable pull-test qualification..."
            value={quote.nre.mechNre.customerEngNotes}
            onChange={(e) =>
              onChange((q) => ({
                ...q,
                nre: {
                  ...q.nre,
                  mechNre: { ...q.nre.mechNre, customerEngNotes: e.target.value },
                },
              }))
            }
          />
        </div>

        <div className="pt-2 border-t border-[#ECEEEF] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#53565A]">Mechanical, Cable &amp; Test Fixtures</span>
            <button
              className="cyient-btn-secondary text-xs"
              onClick={() =>
                onChange((q) => ({
                  ...q,
                  nre: {
                    ...q.nre,
                    mechNre: {
                      ...q.nre.mechNre,
                      fixtures: [
                        ...q.nre.mechNre.fixtures,
                        { id: makeId('mf'), description: 'Assembly / Test Fixture', qty: 1, costPer: 500 },
                      ],
                    },
                  },
                }))
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add Fixture
            </button>
          </div>
          {quote.nre.mechNre.fixtures.map((fx) => (
            <div key={fx.id} className="grid grid-cols-12 gap-2 items-center">
              <input
                className="cyient-input col-span-6 text-xs"
                value={fx.description}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    nre: {
                      ...q.nre,
                      mechNre: {
                        ...q.nre.mechNre,
                        fixtures: q.nre.mechNre.fixtures.map((f) =>
                          f.id === fx.id ? { ...f, description: e.target.value } : f
                        ),
                      },
                    },
                  }))
                }
              />
              <input
                type="number"
                min={0}
                className="cyient-input col-span-2 text-xs text-right font-mono"
                value={fx.qty}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    nre: {
                      ...q.nre,
                      mechNre: {
                        ...q.nre.mechNre,
                        fixtures: q.nre.mechNre.fixtures.map((f) =>
                          f.id === fx.id ? { ...f, qty: parseFloat(e.target.value) || 0 } : f
                        ),
                      },
                    },
                  }))
                }
              />
              <input
                type="number"
                min={0}
                className="cyient-input col-span-2 text-xs text-right font-mono"
                value={fx.costPer}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    nre: {
                      ...q.nre,
                      mechNre: {
                        ...q.nre.mechNre,
                        fixtures: q.nre.mechNre.fixtures.map((f) =>
                          f.id === fx.id ? { ...f, costPer: parseFloat(e.target.value) || 0 } : f
                        ),
                      },
                    },
                  }))
                }
              />
              <div className="col-span-1 text-right font-mono text-xs font-semibold">
                {fmtCurrency(fx.qty * fx.costPer, 0)}
              </div>
              <div className="col-span-1 text-right">
                <button
                  onClick={() =>
                    onChange((q) => ({
                      ...q,
                      nre: {
                        ...q.nre,
                        mechNre: {
                          ...q.nre.mechNre,
                          fixtures: q.nre.mechNre.fixtures.filter((f) => f.id !== fx.id),
                        },
                      },
                    }))
                  }
                  className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tooling & Flying Probe NRE */}
      <div className="cyient-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-[#373A3D]">SMT Tooling, Wave Pallets &amp; Test NRE</h3>
          <div className="flex gap-2">
            <button
              className="cyient-btn-secondary text-xs"
              onClick={() =>
                onChange((q) => ({
                  ...q,
                  nre: {
                    ...q.nre,
                    toolingItems: [
                      ...q.nre.toolingItems,
                      {
                        id: makeId('nt'),
                        description: 'SMT Stencil',
                        qty: 1,
                        costPer: standards.rates.stencilCosts['SS Laser'],
                        isStencil: true,
                        stencilType: 'SS Laser',
                      },
                    ],
                  },
                }))
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add Stencil
            </button>
            <button
              className="cyient-btn-primary text-xs"
              onClick={() =>
                onChange((q) => ({
                  ...q,
                  nre: {
                    ...q.nre,
                    toolingItems: [
                      ...q.nre.toolingItems,
                      { id: makeId('nt'), description: 'Custom Tooling / Pallet', qty: 1, costPer: 500 },
                    ],
                  },
                }))
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add Tooling
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {quote.nre.toolingItems.map((item) => {
            const effectiveUnit =
              item.isStencil && item.stencilType
                ? standards.rates.stencilCosts[item.stencilType]
                : item.costPer;
            return (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  className="cyient-input col-span-4 text-xs"
                  value={item.description}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      nre: {
                        ...q.nre,
                        toolingItems: q.nre.toolingItems.map((t) =>
                          t.id === item.id ? { ...t, description: e.target.value } : t
                        ),
                      },
                    }))
                  }
                />
                <div className="col-span-3">
                  {item.isStencil ? (
                    <select
                      className="cyient-input text-xs"
                      value={item.stencilType ?? 'SS Laser'}
                      onChange={(e) => {
                        const st = e.target.value as StencilType;
                        onChange((q) => ({
                          ...q,
                          nre: {
                            ...q.nre,
                            toolingItems: q.nre.toolingItems.map((t) =>
                              t.id === item.id
                                ? { ...t, stencilType: st, costPer: standards.rates.stencilCosts[st] }
                                : t
                            ),
                          },
                        }));
                      }}
                    >
                      {(['SS Laser', 'Nano', 'Electro', 'Stepped', 'None'] as StencilType[]).map((st) => (
                        <option key={st} value={st}>
                          {st} (${standards.rates.stencilCosts[st]})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[11px] text-[#53565A] px-2">Custom Tooling</span>
                  )}
                </div>
                <input
                  type="number"
                  min={0}
                  className="cyient-input col-span-1 text-xs text-right font-mono"
                  value={item.qty}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      nre: {
                        ...q.nre,
                        toolingItems: q.nre.toolingItems.map((t) =>
                          t.id === item.id ? { ...t, qty: parseFloat(e.target.value) || 0 } : t
                        ),
                      },
                    }))
                  }
                />
                <input
                  type="number"
                  min={0}
                  disabled={item.isStencil}
                  className="cyient-input col-span-2 text-xs text-right font-mono"
                  value={effectiveUnit}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      nre: {
                        ...q.nre,
                        toolingItems: q.nre.toolingItems.map((t) =>
                          t.id === item.id ? { ...t, costPer: parseFloat(e.target.value) || 0 } : t
                        ),
                      },
                    }))
                  }
                />
                <div className="col-span-1 text-right font-mono text-xs font-semibold">
                  {fmtCurrency(item.qty * effectiveUnit, 0)}
                </div>
                <div className="col-span-1 text-right">
                  <button
                    onClick={() =>
                      onChange((q) => ({
                        ...q,
                        nre: {
                          ...q.nre,
                          toolingItems: q.nre.toolingItems.filter((t) => t.id !== item.id),
                        },
                      }))
                    }
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Flying Probe NRE auto-calc toggles */}
        <div className="pt-3 border-t border-[#ECEEEF] grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#373A3D] cursor-pointer">
            <input
              type="checkbox"
              checked={quote.nre.includeFpCadGen}
              onChange={(e) =>
                onChange((q) => ({ ...q, nre: { ...q.nre, includeFpCadGen: e.target.checked } }))
              }
              className="rounded accent-[#009CA6]"
            />
            <span>
              Flying Probe CAD Gen ({quote.test.fpNets} nets) —{' '}
              <span className="font-mono text-[#007377]">{fmtCurrency(calc.nre.fpCadGenCost)}</span>
            </span>
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#373A3D] cursor-pointer">
            <input
              type="checkbox"
              checked={quote.nre.includeFpSetup}
              onChange={(e) =>
                onChange((q) => ({ ...q, nre: { ...q.nre, includeFpSetup: e.target.checked } }))
              }
              className="rounded accent-[#009CA6]"
            />
            <span>
              Flying Probe Debug/Setup —{' '}
              <span className="font-mono text-[#007377]">{fmtCurrency(calc.nre.fpDebugCost)}</span>
            </span>
          </label>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-[#53565A] shrink-0">FP Fixture ($)</label>
            <input
              type="number"
              min={0}
              className="cyient-input text-xs font-mono text-right"
              value={quote.nre.fpFixtureCost}
              onChange={(e) =>
                onChange((q) => ({
                  ...q,
                  nre: { ...q.nre, fpFixtureCost: parseFloat(e.target.value) || 0 },
                }))
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}

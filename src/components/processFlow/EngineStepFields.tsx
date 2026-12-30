import { ArrowRight, Wrench } from 'lucide-react';
import { extractEngineParamsForStep } from '../../data/processCatalog';
import type {
  CoatingMaterial,
  ProcessFlowCalculationResult,
  ProcessStandards,
  ProcessStepEngineParams,
  ProcessStepInstance,
  ProcessStepTierResult,
  QuoteRecord,
} from '../../types/quote';
import { fmtNumber } from '../../utils/format';
import { ComplexitySelect } from './ComplexitySelect';

export function EngineStepFields({
  step,
  stepResult,
  quote,
  flowCalc,
  standards,
  onChangeQuote,
  onUpdateStep,
  onJumpToMechanical,
  numVal,
}: {
  step: ProcessStepInstance;
  stepResult: ProcessStepTierResult | null;
  quote: QuoteRecord;
  flowCalc: ProcessFlowCalculationResult;
  standards: ProcessStandards;
  onChangeQuote: (updater: (q: QuoteRecord) => QuoteRecord) => void;
  onUpdateStep: (patch: Partial<ProcessStepInstance>) => void;
  onJumpToMechanical: () => void;
  numVal: (v: string) => number;
}) {
  const ep = step.engineParams;
  const sameTypeSteps = quote.processFlow.filter((s) => s.typeId === step.typeId);
  const sameTypeCount = sameTypeSteps.length;
  const passIdx = Math.max(1, sameTypeSteps.findIndex((s) => s.id === step.id) + 1);
  const isCodeCountStep =
    step.typeId === 'inventory' ||
    step.typeId === 'smt_kit' ||
    step.typeId === 'th_kit' ||
    step.typeId === 'mech_kit' ||
    step.typeId === 'recv_cots' ||
    step.typeId === 'recv_drawing';

  const updateEp = (patch: Partial<ProcessStepEngineParams>) => {
    onUpdateStep({ engineParams: { ...(ep ?? {}), ...patch } });
  };

  const makeIndependent = () => {
    const snapshot = extractEngineParamsForStep(step, quote);
    if (snapshot) {
      onUpdateStep({ engineParams: snapshot });
    }
  };

  const copyQuoteDefaults = () => {
    const snapshot = extractEngineParamsForStep({ typeId: step.typeId }, quote);
    if (snapshot) {
      onUpdateStep({ engineParams: snapshot });
    }
  };

  const showBanner = !isCodeCountStep && (Boolean(ep) || sameTypeCount > 1);

  const renderBanner = () => {
    if (!showBanner) return null;
    if (ep) {
      return (
        <div className="mb-3 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-indigo-800">
            Independent Pass Parameters (Pass {passIdx} of {sameTypeCount}) — edits here only affect OP-{step.opNumber}
          </span>
          <button
            type="button"
            onClick={copyQuoteDefaults}
            className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-800 font-semibold text-[10px] cursor-pointer"
          >
            Copy Quote Defaults
          </button>
        </div>
      );
    }
    return (
      <div className="mb-3 rounded-lg bg-slate-100 border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-slate-700">
          Pass {passIdx} of {sameTypeCount} (Quote-linked — edits on independent passes won&apos;t affect this step)
        </span>
        <button
          type="button"
          onClick={makeIndependent}
          className="px-2 py-0.5 rounded bg-white hover:bg-[#E6F5F6] border border-[#009CA6] text-[#007377] font-semibold text-[10px] cursor-pointer"
        >
          Make Independent
        </button>
      </div>
    );
  };

  const renderFields = () => {
    switch (step.typeId) {
      case 'smt': {
        const machineBuild = ep?.smtMachineBuild ?? quote.smt.machineBuild;
        const codes = ep?.smtCodes ?? quote.smt.codes;
        const parts = ep?.smtParts ?? quote.smt.parts;
        const sides = ep?.smtSides ?? quote.smt.sides;
        const complexity = ep?.smtComplexity ?? quote.smt.complexity;
        const xrayParts = ep?.smtXrayParts ?? quote.smt.xrayParts;
        const handSolder = ep?.smtHandSolder ?? quote.smt.handSolder;
        const handSolderParts = ep?.smtHandSolderParts ?? quote.smt.handSolderParts;
        const handSolderComplexity =
          ep?.smtHandSolderComplexity ?? quote.smt.handSolderComplexity;

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs uppercase tracking-wider text-[#373A3D]">
                SMT Line Parameters (Existing Rev 3.8.4 Engine)
              </span>
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={machineBuild}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtMachineBuild: e.target.checked })
                      : onChangeQuote((q) => ({
                          ...q,
                          smt: { ...q.smt, machineBuild: e.target.checked },
                        }))
                  }
                  className="accent-[#009CA6]"
                />
                Machine Build
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="cyient-label">SMT Codes</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono text-xs"
                  value={codes}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtCodes: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
                          ...q,
                          smt: { ...q.smt, codes: numVal(e.target.value) },
                        }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label">SMT Placements</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono text-xs"
                  value={parts}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtParts: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
                          ...q,
                          smt: { ...q.smt, parts: numVal(e.target.value) },
                        }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label"># of Sides</label>
                <select
                  className="cyient-input text-xs"
                  value={sides}
                  onChange={(e) => {
                    const v = Number(e.target.value) as 1 | 2;
                    if (ep) updateEp({ smtSides: v });
                    else onChangeQuote((q) => ({ ...q, smt: { ...q.smt, sides: v } }));
                  }}
                >
                  <option value={1}>1 - Single Sided</option>
                  <option value={2}>2 - Double Sided</option>
                </select>
              </div>
              <div>
                <label className="cyient-label">Complexity</label>
                <ComplexitySelect
                  value={complexity}
                  onChange={(v) =>
                    ep
                      ? updateEp({ smtComplexity: v })
                      : onChangeQuote((q) => ({ ...q, smt: { ...q.smt, complexity: v } }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label">X-Ray Parts</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono text-xs"
                  value={xrayParts}
                  onChange={(e) =>
                    ep
                      ? updateEp({ smtXrayParts: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
                          ...q,
                          smt: { ...q.smt, xrayParts: numVal(e.target.value) },
                        }))
                  }
                />
              </div>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={handSolder}
                    onChange={(e) =>
                      ep
                        ? updateEp({ smtHandSolder: e.target.checked })
                        : onChangeQuote((q) => ({
                            ...q,
                            smt: { ...q.smt, handSolder: e.target.checked },
                          }))
                    }
                    className="accent-[#009CA6]"
                  />
                  Hand Solder
                </label>
              </div>
              {handSolder && (
                <>
                  <div>
                    <label className="cyient-label">Hand Solder Parts</label>
                    <input
                      type="number"
                      min={0}
                      className="cyient-input font-mono text-xs"
                      value={handSolderParts}
                      onChange={(e) =>
                        ep
                          ? updateEp({ smtHandSolderParts: numVal(e.target.value) })
                          : onChangeQuote((q) => ({
                              ...q,
                              smt: { ...q.smt, handSolderParts: numVal(e.target.value) },
                            }))
                      }
                    />
                  </div>
                  <div>
                    <label className="cyient-label">Hand Complexity</label>
                    <ComplexitySelect
                      value={handSolderComplexity}
                      onChange={(v) =>
                        ep
                          ? updateEp({ smtHandSolderComplexity: v })
                          : onChangeQuote((q) => ({
                              ...q,
                              smt: { ...q.smt, handSolderComplexity: v },
                            }))
                      }
                    />
                  </div>
                </>
              )}
            </div>
            {stepResult?.subDetails && stepResult.subDetails.length > 0 && (
              <div className="pt-2 border-t border-[#E2E5E9]">
                <div className="text-[10px] font-bold uppercase text-[#53565A] mb-1.5">
                  SMT Sub-Operation Breakdown
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {stepResult.subDetails.map((sub) => (
                    <div
                      key={sub.label}
                      className="bg-white border border-[#E2E5E9] rounded px-2 py-1 flex justify-between gap-1 font-mono"
                    >
                      <span className="font-sans text-[#53565A] truncate">{sub.label}</span>
                      <span className="font-semibold text-[#007377]">
                        {fmtNumber(sub.secPerUnit, 1)}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'th_insertion_bw': {
        const bwCodes = ep?.bwCodes ?? quote.thruHole.bwCodes;
        const bwComponents = ep?.bwComponents ?? quote.thruHole.bwComponents;
        const bwSides = ep?.bwSides ?? quote.thruHole.bwSides;
        const bwComplexity = ep?.bwComplexity ?? quote.thruHole.bwComplexity;

        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="cyient-label">TH B/W Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={bwCodes}
                onChange={(e) =>
                  ep
                    ? updateEp({ bwCodes: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        thruHole: { ...q.thruHole, bwAssembly: true, bwCodes: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">TH B/W Components</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={bwComponents}
                onChange={(e) =>
                  ep
                    ? updateEp({ bwComponents: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        thruHole: {
                          ...q.thruHole,
                          bwAssembly: true,
                          bwComponents: numVal(e.target.value),
                        },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">B/W Sides</label>
              <select
                className="cyient-input text-xs"
                value={bwSides}
                onChange={(e) => {
                  const v = Number(e.target.value) as 1 | 2;
                  if (ep) updateEp({ bwSides: v });
                  else onChangeQuote((q) => ({ ...q, thruHole: { ...q.thruHole, bwSides: v } }));
                }}
              >
                <option value={1}>1 Side</option>
                <option value={2}>2 Sides</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">B/W Complexity</label>
              <ComplexitySelect
                value={bwComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ bwComplexity: v })
                    : onChangeQuote((q) => ({ ...q, thruHole: { ...q.thruHole, bwComplexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'comp_prep': {
        const preppedCodes = ep?.preppedCodes ?? quote.thruHole.preppedCodes;
        const preppedPartsPer = ep?.preppedPartsPer ?? quote.thruHole.preppedPartsPer;
        const preppedMilSpecPartsPer =
          ep?.preppedMilSpecPartsPer ?? quote.thruHole.preppedMilSpecPartsPer;

        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="cyient-label">Prepped Codes</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={preppedCodes}
                onChange={(e) =>
                  ep
                    ? updateEp({ preppedCodes: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        thruHole: {
                          ...q.thruHole,
                          preppedPartsKitting: true,
                          preppedCodes: numVal(e.target.value),
                        },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Prepped Parts / Unit</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={preppedPartsPer}
                onChange={(e) =>
                  ep
                    ? updateEp({ preppedPartsPer: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        thruHole: {
                          ...q.thruHole,
                          preppedPartsKitting: true,
                          preppedPartsPer: numVal(e.target.value),
                        },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Mil-Spec Prepped Parts / Unit</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={preppedMilSpecPartsPer}
                onChange={(e) =>
                  ep
                    ? updateEp({ preppedMilSpecPartsPer: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        thruHole: {
                          ...q.thruHole,
                          preppedPartsKitting: true,
                          preppedMilSpecPartsPer: numVal(e.target.value),
                        },
                      }))
                }
              />
            </div>
          </div>
        );
      }

      case 'wave': {
        const waveSides = ep?.waveSides ?? quote.waveSs.waveSides;
        const waveFixtures = ep?.waveFixtures ?? quote.waveSs.waveFixtures;

        return (
          <div className="flex flex-wrap items-center gap-4">
            <div className="w-40">
              <label className="cyient-label">Wave Sides</label>
              <select
                className="cyient-input text-xs"
                value={waveSides}
                onChange={(e) => {
                  const v = Number(e.target.value) as 1 | 2;
                  if (ep) updateEp({ waveSides: v });
                  else
                    onChangeQuote((q) => ({
                      ...q,
                      waveSs: { ...q.waveSs, wave: true, waveSides: v },
                    }));
                }}
              >
                <option value={1}>1 Side</option>
                <option value={2}>2 Sides</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold mt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={waveFixtures}
                onChange={(e) =>
                  ep
                    ? updateEp({ waveFixtures: e.target.checked })
                    : onChangeQuote((q) => ({
                        ...q,
                        waveSs: { ...q.waveSs, waveFixtures: e.target.checked },
                      }))
                }
                className="accent-[#009CA6]"
              />
              Wave Carrier Fixtures Required
            </label>
          </div>
        );
      }

      case 'selective_solder': {
        const ssSides = ep?.ssSides ?? quote.waveSs.ssSides;
        const ssParts = ep?.ssParts ?? quote.waveSs.ssParts;
        const ssPinsToSolder = ep?.ssPinsToSolder ?? quote.waveSs.ssPinsToSolder;
        const ssComplexity = ep?.ssComplexity ?? quote.waveSs.ssComplexity;

        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="cyient-label">SS Sides</label>
              <select
                className="cyient-input text-xs"
                value={ssSides}
                onChange={(e) => {
                  const v = Number(e.target.value) as 1 | 2;
                  if (ep) updateEp({ ssSides: v });
                  else
                    onChangeQuote((q) => ({
                      ...q,
                      waveSs: { ...q.waveSs, selectiveSolder: true, ssSides: v },
                    }));
                }}
              >
                <option value={1}>1 Side</option>
                <option value={2}>2 Sides</option>
              </select>
            </div>
            <div>
              <label className="cyient-label">SS Parts</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={ssParts}
                onChange={(e) =>
                  ep
                    ? updateEp({ ssParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        waveSs: {
                          ...q.waveSs,
                          selectiveSolder: true,
                          ssParts: numVal(e.target.value),
                        },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">SS Pins to Solder</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={ssPinsToSolder}
                onChange={(e) =>
                  ep
                    ? updateEp({ ssPinsToSolder: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        waveSs: {
                          ...q.waveSs,
                          selectiveSolder: true,
                          ssPinsToSolder: numVal(e.target.value),
                        },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">SS Complexity</label>
              <ComplexitySelect
                value={ssComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ ssComplexity: v })
                    : onChangeQuote((q) => ({ ...q, waveSs: { ...q.waveSs, ssComplexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'after_wave': {
        const trim = ep?.awTrimTouchUpParts ?? quote.aw.trimTouchUpParts;
        const hand = ep?.awHandSolderParts ?? quote.aw.handSolderParts;
        const install = ep?.awInstallParts ?? quote.aw.installParts;
        const addSec = ep?.awAdditionalSecPerUnit ?? quote.aw.additionalSecPerUnit;
        const awComplexity = ep?.awComplexity ?? quote.aw.complexity;

        return (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="cyient-label">Trim / Touch-Up</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={trim}
                onChange={(e) =>
                  ep
                    ? updateEp({ awTrimTouchUpParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        aw: { ...q.aw, enabled: true, trimTouchUpParts: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Hand Solder Parts</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={hand}
                onChange={(e) =>
                  ep
                    ? updateEp({ awHandSolderParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        aw: { ...q.aw, enabled: true, handSolderParts: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Install Parts</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={install}
                onChange={(e) =>
                  ep
                    ? updateEp({ awInstallParts: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        aw: { ...q.aw, enabled: true, installParts: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Add. Sec / Unit</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={addSec}
                onChange={(e) =>
                  ep
                    ? updateEp({ awAdditionalSecPerUnit: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        aw: { ...q.aw, additionalSecPerUnit: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Complexity</label>
              <ComplexitySelect
                value={awComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ awComplexity: v })
                    : onChangeQuote((q) => ({ ...q, aw: { ...q.aw, complexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'secondary_ops': {
        const conformalCoating = ep?.conformalCoating ?? quote.finalAssembly.conformalCoating;
        const coatingMaterial = ep?.coatingMaterial ?? quote.finalAssembly.coatingMaterial;
        const coatingSides = ep?.coatingSides ?? quote.finalAssembly.coatingSides;
        const maskedAreas = ep?.maskedAreas ?? quote.finalAssembly.maskedAreas;

        return (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={conformalCoating}
                onChange={(e) =>
                  ep
                    ? updateEp({ conformalCoating: e.target.checked })
                    : onChangeQuote((q) => ({
                        ...q,
                        finalAssembly: { ...q.finalAssembly, conformalCoating: e.target.checked },
                      }))
                }
                className="accent-[#009CA6]"
              />
              Include Conformal Coating (Existing CC Engine)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="cyient-label">Coating Material</label>
                <select
                  className="cyient-input text-xs"
                  value={coatingMaterial}
                  onChange={(e) => {
                    const v = e.target.value as CoatingMaterial;
                    if (ep) updateEp({ coatingMaterial: v });
                    else
                      onChangeQuote((q) => ({
                        ...q,
                        finalAssembly: { ...q.finalAssembly, coatingMaterial: v },
                      }));
                  }}
                >
                  {(['AR', 'ER', 'SR', 'UR'] as CoatingMaterial[]).map((m) => (
                    <option key={m} value={m}>
                      {m} ({standards.coatingFactors[m]}x)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cyient-label">Sides</label>
                <select
                  className="cyient-input text-xs"
                  value={coatingSides}
                  onChange={(e) => {
                    const v = Number(e.target.value) as 1 | 2;
                    if (ep) updateEp({ coatingSides: v });
                    else
                      onChangeQuote((q) => ({
                        ...q,
                        finalAssembly: { ...q.finalAssembly, coatingSides: v },
                      }));
                  }}
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </div>
              <div>
                <label className="cyient-label">Masked Areas</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono text-xs"
                  value={maskedAreas}
                  onChange={(e) =>
                    ep
                      ? updateEp({ maskedAreas: numVal(e.target.value) })
                      : onChangeQuote((q) => ({
                          ...q,
                          finalAssembly: { ...q.finalAssembly, maskedAreas: numVal(e.target.value) },
                        }))
                  }
                />
              </div>
              <div>
                <label className="cyient-label">Extra Setup (m/kit)</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono text-xs"
                  value={step.setupMinPerLot}
                  onChange={(e) => onUpdateStep({ setupMinPerLot: numVal(e.target.value) })}
                />
              </div>
              <div>
                <label className="cyient-label">Extra Run (s/unit)</label>
                <input
                  type="number"
                  min={0}
                  className="cyient-input font-mono text-xs"
                  value={step.runSecPerUnit}
                  onChange={(e) => onUpdateStep({ runSecPerUnit: numVal(e.target.value) })}
                />
              </div>
            </div>
          </div>
        );
      }

      case 'depanel_router': {
        const tabs = ep?.routeTabs ?? quote.totalRouteTabs;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">
              {ep ? 'Route Tabs (this pass)' : 'Total Route Tabs (from Step 1 Geometry)'}
            </label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={tabs}
              onChange={(e) =>
                ep
                  ? updateEp({ routeTabs: numVal(e.target.value) })
                  : onChangeQuote((q) => ({ ...q, totalRouteTabs: numVal(e.target.value) }))
              }
            />
            <p className="text-[11px] text-[#53565A]">
              Standard: {standards.baseTimes.routeDepanelSec} sec / route tab.
            </p>
          </div>
        );
      }

      case 'depanel_vscore': {
        const rails = ep?.rails ?? quote.totalRails;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">
              {ep ? 'Rails (this pass)' : 'Total Rails (from Step 1 Geometry)'}
            </label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={rails}
              onChange={(e) =>
                ep
                  ? updateEp({ rails: numVal(e.target.value) })
                  : onChangeQuote((q) => ({ ...q, totalRails: numVal(e.target.value) }))
              }
            />
            <p className="text-[11px] text-[#53565A]">
              Standard: {standards.baseTimes.railDepanelSec} sec / rail.
            </p>
          </div>
        );
      }

      case 'wash_machine': {
        const washComplexity = ep?.washComplexity ?? quote.wash.complexity;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">Wash Complexity</label>
              <ComplexitySelect
                value={washComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ washComplexity: v })
                    : onChangeQuote((q) => ({ ...q, wash: { ...q.wash, complexity: v } }))
                }
              />
            </div>
            <div className="flex flex-col justify-end text-xs text-[#53565A] pb-1">
              <span>
                Basket Capacity:{' '}
                <strong className="font-mono text-[#007377]">
                  {flowCalc.maxBoardsPerWashBasket} boards
                </strong>
              </span>
            </div>
          </div>
        );
      }

      case 'wash_manual': {
        const addManual = ep?.additionalManualWashSec ?? quote.wash.additionalManualSec;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">Add. Manual Wash (sec / unit)</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={addManual}
                onChange={(e) =>
                  ep
                    ? updateEp({ additionalManualWashSec: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        wash: { ...q.wash, additionalManualSec: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div className="flex flex-col justify-end text-xs text-[#53565A] pb-1">
              <span>
                Board Area:{' '}
                <strong className="font-mono">{fmtNumber(flowCalc.boardAreaMm2, 0)} mm²</strong>
              </span>
            </div>
          </div>
        );
      }

      case 'labeling': {
        const labels = ep?.labels ?? quote.finalAssembly.labels;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label"># of Labels per Unit</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={labels}
              onChange={(e) =>
                ep
                  ? updateEp({ labels: numVal(e.target.value) })
                  : onChangeQuote((q) => ({
                      ...q,
                      finalAssembly: { ...q.finalAssembly, labels: numVal(e.target.value) },
                    }))
              }
            />
            <p className="text-[11px] text-[#53565A]">
              Standard: {standards.baseTimes.labelSec} sec / label.
            </p>
          </div>
        );
      }

      case 'packaging': {
        const addPack = ep?.additionalPackOutSec ?? quote.finalAssembly.additionalPackOutSec;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">Additional Pack-Out (sec / unit)</label>
            <input
              type="number"
              min={0}
              className="cyient-input font-mono text-xs"
              value={addPack}
              onChange={(e) =>
                ep
                  ? updateEp({ additionalPackOutSec: numVal(e.target.value) })
                  : onChangeQuote((q) => ({
                      ...q,
                      finalAssembly: {
                        ...q.finalAssembly,
                        packOut: true,
                        additionalPackOutSec: numVal(e.target.value),
                      },
                    }))
              }
            />
            <p className="text-[11px] text-[#53565A]">
              Base Packaging: {standards.baseTimes.packagingSec} sec / unit.
            </p>
          </div>
        );
      }

      case 'test_ict': {
        const ictTimeMin = ep?.ictTimeMin ?? quote.test.ictTimeMin ?? quote.test.totalTestTimeMin;
        const testComplexity = ep?.testComplexity ?? quote.test.complexity;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">ICT Test Time (min / unit)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono text-xs"
                value={ictTimeMin}
                onChange={(e) =>
                  ep
                    ? updateEp({ ictTimeMin: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        test: { ...q.test, enabled: true, ictTimeMin: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Test Complexity</label>
              <ComplexitySelect
                value={testComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ testComplexity: v })
                    : onChangeQuote((q) => ({ ...q, test: { ...q.test, complexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'test_fct': {
        const fctTimeMin = ep?.fctTimeMin ?? quote.test.fctTimeMin ?? quote.test.totalTestTimeMin;
        const testComplexity = ep?.testComplexity ?? quote.test.complexity;
        return (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="cyient-label">FCT Test Time (min / unit)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                className="cyient-input font-mono text-xs"
                value={fctTimeMin}
                onChange={(e) =>
                  ep
                    ? updateEp({ fctTimeMin: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        test: { ...q.test, enabled: true, fctTimeMin: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Test Complexity</label>
              <ComplexitySelect
                value={testComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ testComplexity: v })
                    : onChangeQuote((q) => ({ ...q, test: { ...q.test, complexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'test_fpt': {
        const fpNets = ep?.fpNets ?? quote.test.fpNets;
        const fpAdd = ep?.fpTestTimeAddSec ?? quote.test.fpTestTimeAddSec;
        const fpComplexity = ep?.fpComplexity ?? quote.test.fpComplexity;
        return (
          <div className="grid grid-cols-3 gap-3 max-w-lg">
            <div>
              <label className="cyient-label">Net Count</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={fpNets}
                onChange={(e) =>
                  ep
                    ? updateEp({ fpNets: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        test: { ...q.test, flyingProbe: true, fpNets: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">Add. Sec / Unit</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={fpAdd}
                onChange={(e) =>
                  ep
                    ? updateEp({ fpTestTimeAddSec: numVal(e.target.value) })
                    : onChangeQuote((q) => ({
                        ...q,
                        test: { ...q.test, fpTestTimeAddSec: numVal(e.target.value) },
                      }))
                }
              />
            </div>
            <div>
              <label className="cyient-label">FP Complexity</label>
              <ComplexitySelect
                value={fpComplexity}
                onChange={(v) =>
                  ep
                    ? updateEp({ fpComplexity: v })
                    : onChangeQuote((q) => ({ ...q, test: { ...q.test, fpComplexity: v } }))
                }
              />
            </div>
          </div>
        );
      }

      case 'test_programming': {
        const progMin = ep?.programTimeMin ?? quote.test.programTimeMin;
        return (
          <div className="max-w-xs space-y-1.5">
            <label className="cyient-label">Programming Time (min / unit)</label>
            <input
              type="number"
              min={0}
              step={0.1}
              className="cyient-input font-mono text-xs"
              value={progMin}
              onChange={(e) =>
                ep
                  ? updateEp({ programTimeMin: numVal(e.target.value) })
                  : onChangeQuote((q) => ({
                      ...q,
                      test: { ...q.test, programming: true, programTimeMin: numVal(e.target.value) },
                    }))
              }
            />
          </div>
        );
      }

      case 'mech_assembly': {
        const selectedLevelId = ep?.mechLevelId ?? 'ALL';
        const matchedLevel =
          selectedLevelId !== 'ALL'
            ? flowCalc.mechanicalLevels.find((l) => l.levelId === selectedLevelId)
            : null;
        const runMin = matchedLevel
          ? matchedLevel.runMinPerTopUnit
          : flowCalc.mechanicalTotalRunMinPerTopUnit;
        const setupMin = matchedLevel
          ? matchedLevel.setupMinPerTopLot
          : flowCalc.mechanicalTotalSetupMinPerTopLot;

        return (
          <div className="rounded-lg bg-[#E6F5F6] border border-[#99E0E5] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#007377]">
                  <Wrench className="w-4 h-4" />
                  Multi-Level Mechanical / Box Build (Auto-Linked)
                </div>
                <div className="text-xs text-[#373A3D]">
                  Run: <strong className="font-mono">{fmtNumber(runMin, 2)} min/top unit</strong>{' '}
                  • Lot Setup: <strong className="font-mono">{fmtNumber(setupMin, 1)} min/kit</strong>{' '}
                  •{' '}
                  {matchedLevel
                    ? `Scoped to "${matchedLevel.name}"`
                    : `${quote.mechanical.levels.reduce((s, l) => s + l.items.length, 0)} operations across ${quote.mechanical.levels.length} levels.`}
                </div>
              </div>
              <button onClick={onJumpToMechanical} className="cyient-btn-primary text-xs">
                Open Mechanical Builder <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {quote.mechanical.levels.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#99E0E5]/70 text-xs">
                <label className="font-semibold text-[#007377]">Level Scope for OP-{step.opNumber}:</label>
                <select
                  className="cyient-input text-xs py-1 w-64"
                  value={selectedLevelId}
                  onChange={(e) => updateEp({ mechLevelId: e.target.value })}
                >
                  <option value="ALL">All Mechanical Levels (Combined)</option>
                  {quote.mechanical.levels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.name} ({lvl.items.length} ops)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        );
      }

      case 'inventory': {
        const useOverride = step.codeCountOverride !== null;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div>
              <label className="cyient-label">
                {useOverride ? 'Code Count Override (This Pass)' : 'Total Unique Codes (Stockroom Engine)'}
              </label>
              <input
                type="number"
                min={0}
                className={`cyient-input font-mono text-xs ${useOverride ? 'override-ring' : ''}`}
                value={useOverride ? step.codeCountOverride ?? 0 : quote.totalCodes}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (useOverride) {
                    onUpdateStep({ codeCountOverride: raw === '' ? null : numVal(raw) });
                  } else {
                    onChangeQuote((q) => ({ ...q, totalCodes: numVal(raw) }));
                  }
                }}
              />
            </div>
            <div className="flex flex-col justify-end gap-1 pb-0.5 text-[11px] text-[#53565A]">
              <span>
                Stockroom standard: {standards.baseTimes.stkKitPerCodeSec} sec/code ÷ kit qty.
              </span>
              {useOverride ? (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: null })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Reset to Quote Total ({quote.totalCodes})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: quote.totalCodes })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Override for this pass only
                </button>
              )}
            </div>
          </div>
        );
      }

      case 'smt_kit': {
        const useOverride = step.codeCountOverride !== null;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div>
              <label className="cyient-label">
                {useOverride ? 'SMT Code Count Override (This Pass)' : 'SMT Unique Codes (SMT Kit Engine)'}
              </label>
              <input
                type="number"
                min={0}
                className={`cyient-input font-mono text-xs ${useOverride ? 'override-ring' : ''}`}
                value={useOverride ? step.codeCountOverride ?? 0 : quote.smt.codes}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (useOverride) {
                    onUpdateStep({ codeCountOverride: raw === '' ? null : numVal(raw) });
                  } else {
                    onChangeQuote((q) => ({
                      ...q,
                      smt: { ...q.smt, codes: numVal(raw) },
                    }));
                  }
                }}
              />
            </div>
            <div className="flex flex-col justify-end gap-1 pb-0.5 text-[11px] text-[#53565A]">
              <span>
                SMT Kit standard: {standards.baseTimes.smtKitPerCodeSec} sec/code ÷ kit qty.
              </span>
              {useOverride ? (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: null })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Reset to Quote SMT Codes ({quote.smt.codes})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onUpdateStep({ codeCountOverride: quote.smt.codes })}
                  className="text-left text-[#007377] font-semibold hover:underline cursor-pointer"
                >
                  Override for this pass only
                </button>
              )}
            </div>
          </div>
        );
      }

      default: {
        const defaultCountHint =
          step.typeId === 'recv_cots'
            ? quote.totalCodes
            : step.typeId === 'th_kit'
              ? quote.thruHole.bwCodes
              : quote.mechanical.levels.reduce((s, l) => s + l.items.length, 0);
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="cyient-label">Setup (min / kit)</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={step.setupMinPerLot}
                onChange={(e) => onUpdateStep({ setupMinPerLot: numVal(e.target.value) })}
              />
            </div>
            <div>
              <label className="cyient-label">Sec / Code</label>
              <input
                type="number"
                min={0}
                className="cyient-input font-mono text-xs"
                value={step.perCodeSec}
                onChange={(e) => onUpdateStep({ perCodeSec: numVal(e.target.value) })}
              />
            </div>
            <div>
              <label className="cyient-label">
                Code / Line Count (auto: {defaultCountHint})
              </label>
              <input
                type="number"
                min={0}
                placeholder={String(defaultCountHint)}
                className="cyient-input font-mono text-xs"
                value={step.codeCountOverride ?? ''}
                onChange={(e) =>
                  onUpdateStep({
                    codeCountOverride: e.target.value.trim() === '' ? null : numVal(e.target.value),
                  })
                }
              />
            </div>
          </div>
        );
      }
    }
  };

  return (
    <div>
      {renderBanner()}
      {renderFields()}
    </div>
  );
}

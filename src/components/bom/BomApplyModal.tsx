import { X } from 'lucide-react';
import type { BomSummary, QuoteRecord } from '../../types/quote';

interface BomApplyModalProps {
  quote: QuoteRecord;
  summary: BomSummary;
  includeSuggestedMech: boolean;
  setIncludeSuggestedMech: (val: boolean) => void;
  includeSuggestedSteps: boolean;
  setIncludeSuggestedSteps: (val: boolean) => void;
  showProcessStepOption: boolean;
  onApply: () => void;
  onClose: () => void;
}

export function BomApplyModal({
  quote,
  summary,
  includeSuggestedMech,
  setIncludeSuggestedMech,
  includeSuggestedSteps,
  setIncludeSuggestedSteps,
  showProcessStepOption,
  onApply,
  onClose,
}: BomApplyModalProps) {
  const setShowApplyModal = (val: boolean) => {
    if (!val) onClose();
  };
  const applyBomToQuote = onApply;
  const onApplyBomProcessSteps = showProcessStepOption;

  return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-[#E2E5E9]">
            <div className="px-5 py-4 bg-[#373A3D] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">Apply Classified BOM to Quote</h3>
                <p className="text-xs text-slate-300">
                  Review changes before updating PCBA &amp; Mechanical counts.
                </p>
              </div>
              <button
                onClick={() => setShowApplyModal(false)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E5E9] text-[10px] font-bold uppercase text-[#53565A] text-left">
                    <th className="py-2">Quote Field</th>
                    <th className="py-2 text-right">Current</th>
                    <th className="py-2 text-right">New from BOM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF] font-mono">
                  <tr>
                    <td className="py-1.5 font-sans">Total Unique Codes</td>
                    <td className="text-right">{quote.totalCodes}</td>
                    <td className="text-right font-bold text-[#007377]">{summary.activeCodes}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">SMT Codes</td>
                    <td className="text-right">{quote.smt.codes}</td>
                    <td className="text-right font-bold text-[#007377]">{summary.smdCodes}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">SMT Parts / Placements</td>
                    <td className="text-right">{quote.smt.parts}</td>
                    <td className="text-right font-bold text-[#007377]">{summary.smdParts}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">X-Ray Parts (BGA/QFN/LGA)</td>
                    <td className="text-right">{quote.smt.xrayParts}</td>
                    <td className="text-right font-bold text-[#007377]">{summary.xrayParts}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">Suggested SMT Complexity</td>
                    <td className="text-right">Level {quote.smt.complexity}</td>
                    <td className="text-right font-bold text-[#007377]">
                      Level {summary.suggestedComplexity}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">TH Before-Wave Codes / Parts</td>
                    <td className="text-right">
                      {quote.thruHole.bwCodes} / {quote.thruHole.bwComponents}
                    </td>
                    <td className="text-right font-bold text-[#007377]">
                      {summary.bwCodes} / {summary.bwParts}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">Selective Solder Parts / Pins</td>
                    <td className="text-right">
                      {quote.waveSs.ssParts} / {quote.waveSs.ssPinsToSolder}
                    </td>
                    <td className="text-right font-bold text-[#007377]">
                      {summary.ssParts} / {summary.ssPins}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">After-Wave Install Parts</td>
                    <td className="text-right">{quote.aw.installParts}</td>
                    <td className="text-right font-bold text-[#007377]">{summary.awParts}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans">Labels</td>
                    <td className="text-right">{quote.finalAssembly.labels}</td>
                    <td className="text-right font-bold text-[#007377]">
                      {summary.labelPackParts > 0
                        ? summary.labelPackParts
                        : quote.finalAssembly.labels}
                    </td>
                  </tr>
                </tbody>
              </table>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#373A3D] bg-[#E6F5F6] p-3 rounded-lg border border-[#99E0E5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSuggestedMech}
                  onChange={(e) => setIncludeSuggestedMech(e.target.checked)}
                  className="accent-[#009CA6]"
                />
                Also append {summary.suggestedMechanicalItems.length} suggested Mechanical / Chemical / Cable / Label operations to Mechanical Builder (skips duplicates)
              </label>

              {onApplyBomProcessSteps && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[#373A3D] bg-emerald-50 p-3 rounded-lg border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSuggestedSteps}
                    onChange={(e) => setIncludeSuggestedSteps(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  Also add/enable matching Process Flow steps from BOM (SMT, Thru-Hole, Mechanical, Labels)
                </label>
              )}
            </div>
            <div className="px-5 py-3 bg-[#F8FAFB] border-t border-[#E2E5E9] flex justify-end gap-2">
              <button
                onClick={() => setShowApplyModal(false)}
                className="cyient-btn-secondary text-xs"
              >
                Cancel
              </button>
              <button onClick={applyBomToQuote} className="cyient-btn-primary text-xs">
                Apply to Quote
              </button>
            </div>
          </div>
        </div>
  );
}

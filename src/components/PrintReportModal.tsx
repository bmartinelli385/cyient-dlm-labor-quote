import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type {
  ProcessStandards,
  QuoteCalculationResult,
  QuoteRecord,
} from '../types/quote';
import { fmtCurrency, fmtDate, fmtNumber } from '../utils/format';

interface PrintReportModalProps {
  quote: QuoteRecord;
  calc: QuoteCalculationResult;
  standards: ProcessStandards;
  onClose: () => void;
}

export function PrintReportModal({
  quote,
  calc,
  standards,
  onClose,
}: PrintReportModalProps) {
  const [mode, setMode] = useState<'internal' | 'customer'>('customer');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block">
      <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full overflow-hidden border border-[#E2E5E9] my-auto print:shadow-none print:border-0 print:max-w-none print:rounded-none">
        {/* Toolbar (hidden when printing) */}
        <div className="no-print px-5 py-3 bg-[#373A3D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="font-bold text-sm">Print / PDF Quote Report</h3>
            <div className="flex bg-white/10 p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setMode('customer')}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  mode === 'customer' ? 'bg-[#009CA6] text-white' : 'text-slate-200 hover:text-white'
                }`}
              >
                Customer-Facing
              </button>
              <button
                onClick={() => setMode('internal')}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  mode === 'internal' ? 'bg-[#009CA6] text-white' : 'text-slate-200 hover:text-white'
                }`}
              >
                Internal Cost Breakdown
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => window.print()} className="cyient-btn-primary text-xs">
              <Printer className="w-4 h-4" />
              Print / Save PDF
            </button>
            <button onClick={onClose} className="p-1.5 rounded hover:bg-white/10 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Report Body */}
        <div className="p-8 space-y-6 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">
          <div className="flex items-start justify-between border-b-2 border-[#009CA6] pb-4">
            <div>
              <h1 className="text-2xl font-bold text-[#373A3D]">{standards.branding.companyName}</h1>
              <p className="text-sm text-[#53565A]">
                {mode === 'customer' ? 'Labor & NRE Quote Summary' : 'Internal Labor Cost Breakdown'}
              </p>
            </div>
            <div className="text-right text-xs text-[#53565A] space-y-0.5">
              <div className="font-mono font-bold text-sm text-[#007377]">{quote.quoteNumber}</div>
              <div>Date: {fmtDate(quote.updatedAt)}</div>
              <div>Needed By: {quote.quoteNeededBy || '—'}</div>
              <div>Status: {quote.status}</div>
            </div>
          </div>

          {/* Assembly info */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs bg-[#F8FAFB] border border-[#E2E5E9] rounded-lg p-4">
            <div>
              <div className="text-[#53565A] font-semibold">Customer</div>
              <div className="font-bold text-[#373A3D]">{quote.customer || '—'}</div>
            </div>
            <div>
              <div className="text-[#53565A] font-semibold">Part Number</div>
              <div className="font-mono font-bold text-[#373A3D]">{quote.partNumber || '—'}</div>
            </div>
            <div>
              <div className="text-[#53565A] font-semibold">Assy / BOM Rev</div>
              <div className="font-bold text-[#373A3D]">Rev {quote.assemblyRev} / BOM {quote.bomRev}</div>
            </div>
            <div>
              <div className="text-[#53565A] font-semibold">Standards</div>
              <div className="font-bold text-[#373A3D]">
                IPC Class {quote.ipcClass} • Trace Lvl {quote.traceabilityLevel}
                {quote.as9102FaiRequired ? ' • AS9102' : ''}
              </div>
            </div>
          </div>

          {/* Pricing Table */}
          <div className="print-avoid-break">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#53565A] mb-2">
              Volume Tier Pricing Summary
            </h2>
            <table className="w-full text-xs border-collapse border border-[#E2E5E9]">
              <thead>
                <tr className="bg-[#373A3D] text-white">
                  <th className="py-2 px-3 text-left">Quantity Tier</th>
                  <th className="py-2 px-3 text-right">Order Qty</th>
                  <th className="py-2 px-3 text-right">Kit Qty</th>
                  {mode === 'internal' && (
                    <>
                      <th className="py-2 px-3 text-right">Std Hrs/U</th>
                      <th className="py-2 px-3 text-right">Direct Std $/U</th>
                      <th className="py-2 px-3 text-right">Test/Prog $/U</th>
                      <th className="py-2 px-3 text-right">OH $/U</th>
                    </>
                  )}
                  <th className="py-2 px-3 text-right">Unit Labor Price</th>
                  <th className="py-2 px-3 text-right">Extended Order Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E9]">
                {calc.tiers.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 px-3 font-medium">{t.label}</td>
                    <td className="py-2 px-3 text-right font-mono">{t.quoteQty.toLocaleString()}</td>
                    <td className="py-2 px-3 text-right font-mono">{t.effectiveKitQty.toLocaleString()}</td>
                    {mode === 'internal' && (
                      <>
                        <td className="py-2 px-3 text-right font-mono">{fmtNumber(t.stdLaborHrsPerUnit, 3)}</td>
                        <td className="py-2 px-3 text-right font-mono">{fmtCurrency(t.stdLaborCostPerUnit)}</td>
                        <td className="py-2 px-3 text-right font-mono">{fmtCurrency(t.testProgCostPerUnit)}</td>
                        <td className="py-2 px-3 text-right font-mono">{fmtCurrency(t.mfgOhCostPerUnit)}</td>
                      </>
                    )}
                    <td className="py-2 px-3 text-right font-mono font-bold text-[#007377]">
                      {fmtCurrency(t.totalBurdenedLaborPerUnit)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {fmtCurrency(t.burdenedOrderTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* NRE Summary */}
          <div className="print-avoid-break grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-[#E2E5E9] rounded-lg p-4 space-y-1.5 text-xs">
              <h2 className="font-bold uppercase tracking-wider text-[#53565A] mb-2">NRE Summary</h2>
              {mode === 'internal' && (
                <>
                  <div className="flex justify-between"><span>PCB Engineering Support ({fmtNumber(calc.nre.pcbSupportHours, 1)}h)</span><span className="font-mono">{fmtCurrency(calc.nre.pcbSupportCost)}</span></div>
                  <div className="flex justify-between"><span>Mechanical NRE ({fmtNumber(calc.nre.mechSupportHours, 1)}h)</span><span className="font-mono">{fmtCurrency(calc.nre.mechSupportCost)}</span></div>
                  <div className="flex justify-between"><span>Support OH ({calc.nre.nreOhRate}x)</span><span className="font-mono">{fmtCurrency(calc.nre.supportOhCost)}</span></div>
                  <div className="flex justify-between"><span>Tooling &amp; Fixtures</span><span className="font-mono">{fmtCurrency(calc.nre.totalToolingCost)}</span></div>
                  <div className="flex justify-between"><span>Markup ({(calc.nre.markupPct * 100).toFixed(1)}%)</span><span className="font-mono">{fmtCurrency(calc.nre.markupAmount)}</span></div>
                </>
              )}
              {mode === 'customer' && (
                <>
                  <div className="flex justify-between"><span>Engineering &amp; Documentation NRE</span><span className="font-mono">{fmtCurrency(calc.nre.totalSupportAndOh * (1 + calc.nre.markupPct))}</span></div>
                  <div className="flex justify-between"><span>Tooling, Stencils &amp; Test Setup</span><span className="font-mono">{fmtCurrency(calc.nre.totalToolingCost * (1 + calc.nre.markupPct))}</span></div>
                </>
              )}
              <div className="flex justify-between pt-2 border-t border-[#E2E5E9] font-bold text-sm text-[#007377]">
                <span>Total One-Time NRE</span>
                <span className="font-mono">{fmtCurrency(calc.nre.nrePrice)}</span>
              </div>
            </div>

            <div className="border border-[#E2E5E9] rounded-lg p-4 text-xs space-y-1.5">
              <h2 className="font-bold uppercase tracking-wider text-[#53565A] mb-2">Assembly Scope</h2>
              <div className="flex justify-between"><span>Total Unique Codes</span><span className="font-mono">{quote.totalCodes}</span></div>
              <div className="flex justify-between"><span>SMT Codes / Placements</span><span className="font-mono">{quote.smt.codes} / {quote.smt.parts} ({quote.smt.sides}-sided)</span></div>
              <div className="flex justify-between"><span>Thru-Hole B/W Codes / Parts</span><span className="font-mono">{quote.thruHole.bwCodes} / {quote.thruHole.bwComponents}</span></div>
              <div className="flex justify-between"><span>Mechanical Run Min / Top Unit</span><span className="font-mono">{fmtNumber(calc.mechanicalTotalRunMinPerTopUnit, 2)} min</span></div>
              <div className="flex justify-between"><span>Board Size ({quote.boardUnit})</span><span className="font-mono">{quote.boardLength} × {quote.boardWidth} ({quote.panelQty}-up panel)</span></div>
            </div>
          </div>

          {/* Internal Department Breakdown */}
          {mode === 'internal' && (
            <div className="print-avoid-break">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#53565A] mb-2">
                Department Breakdown (Primary Tier: {calc.tiers[0]?.label ?? 'Control'})
              </h2>
              <table className="w-full text-[11px] border-collapse border border-[#E2E5E9]">
                <thead>
                  <tr className="bg-[#F4F5F6]">
                    <th className="py-1.5 px-2 text-left">Department</th>
                    <th className="py-1.5 px-2 text-right">Rate</th>
                    <th className="py-1.5 px-2 text-right">LC %</th>
                    <th className="py-1.5 px-2 text-right">IPC</th>
                    <th className="py-1.5 px-2 text-right">Trace</th>
                    <th className="py-1.5 px-2 text-right">Sec/Unit</th>
                    <th className="py-1.5 px-2 text-right">Cost/Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEF]">
                  {(calc.tiers[0] ?? calc.controlTier).departments
                    .filter((d) => d.secPerUnit > 0)
                    .map((d) => (
                      <tr key={d.id}>
                        <td className="py-1 px-2 font-medium">{d.label}</td>
                        <td className="py-1 px-2 text-right font-mono">${d.hourlyRate}</td>
                        <td className="py-1 px-2 text-right font-mono">{(d.learningCurve * 100).toFixed(0)}%</td>
                        <td className="py-1 px-2 text-right font-mono">{d.ipcFactor}x</td>
                        <td className="py-1 px-2 text-right font-mono">{d.traceFactor}x</td>
                        <td className="py-1 px-2 text-right font-mono">{fmtNumber(d.secPerUnit, 1)}</td>
                        <td className="py-1 px-2 text-right font-mono font-semibold">{fmtCurrency(d.costPerUnit)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {quote.notes && (
            <div className="text-xs text-[#53565A] border-t border-[#ECEEEF] pt-3">
              <span className="font-bold text-[#373A3D]">Notes: </span>{quote.notes}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Copy,
  FilePlus2,
  FolderOpen,
  History,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ProcessStandards,
  QuoteRecord,
  QuoteRevisionSnapshot,
  QuoteStatus,
} from '../types/quote';
import { fmtCurrency, fmtDate, fmtNumber } from '../utils/format';
import { calculateProcessFlowQuote } from '../utils/processFlowEngine';

interface QuoteLibraryViewProps {
  quotes: QuoteRecord[];
  activeQuoteId: string;
  standards: ProcessStandards;
  onOpenQuote: (id: string) => void;
  onNewQuote: () => void;
  onCloneQuote: (id: string) => void;
  onDeleteQuote: (id: string) => void;
  onUpdateStatus: (id: string, status: QuoteStatus) => void;
  onRestoreRevision: (quoteId: string, revision: QuoteRevisionSnapshot) => void;
}

const STATUS_BADGES: Record<QuoteStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  Submitted: 'bg-blue-50 text-blue-700 border-blue-200',
  Won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Lost: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function QuoteLibraryView({
  quotes,
  activeQuoteId,
  standards,
  onOpenQuote,
  onNewQuote,
  onCloneQuote,
  onDeleteQuote,
  onUpdateStatus,
  onRestoreRevision,
}: QuoteLibraryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | QuoteStatus>('ALL');
  const [revModalQuote, setRevModalQuote] = useState<QuoteRecord | null>(null);

  const stats = useMemo(() => {
    return {
      total: quotes.length,
      draft: quotes.filter((q) => q.status === 'Draft').length,
      submitted: quotes.filter((q) => q.status === 'Submitted').length,
      won: quotes.filter((q) => q.status === 'Won').length,
    };
  }, [quotes]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quotes
      .filter((q) => statusFilter === 'ALL' || q.status === statusFilter)
      .filter((q) => {
        if (!term) return true;
        return (
          q.quoteNumber.toLowerCase().includes(term) ||
          q.customer.toLowerCase().includes(term) ||
          q.partNumber.toLowerCase().includes(term) ||
          q.notes.toLowerCase().includes(term)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [quotes, search, statusFilter]);

  return (
    <div className="space-y-5">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="cyient-card p-4">
          <div className="text-xs font-semibold text-[#53565A] uppercase tracking-wider">Total Quotes</div>
          <div className="mt-1 text-2xl font-bold text-[#373A3D] font-mono">{stats.total}</div>
        </div>
        <div className="cyient-card p-4">
          <div className="text-xs font-semibold text-[#53565A] uppercase tracking-wider">Active Drafts</div>
          <div className="mt-1 text-2xl font-bold text-slate-700 font-mono">{stats.draft}</div>
        </div>
        <div className="cyient-card p-4">
          <div className="text-xs font-semibold text-[#53565A] uppercase tracking-wider">Submitted</div>
          <div className="mt-1 text-2xl font-bold text-blue-700 font-mono">{stats.submitted}</div>
        </div>
        <div className="cyient-card p-4">
          <div className="text-xs font-semibold text-[#53565A] uppercase tracking-wider">Won</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 font-mono">{stats.won}</div>
        </div>
      </div>

      {/* Filter & Actions */}
      <div className="cyient-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#53565A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="cyient-input pl-9"
              placeholder="Search quote #, customer, part #, notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-1 bg-[#F4F5F6] p-1 rounded-lg border border-[#E2E5E9]">
            {(['ALL', 'Draft', 'Submitted', 'Won', 'Lost'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-[#007377] shadow-xs border border-[#E2E5E9]'
                    : 'text-[#53565A] hover:text-[#373A3D]'
                }`}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>
        <button onClick={onNewQuote} className="cyient-btn-primary">
          <FilePlus2 className="w-4 h-4" />
          New Quote
        </button>
      </div>

      {/* Quotes Table */}
      <div className="cyient-card overflow-hidden">
        <div className="overflow-x-auto matrix-scroll">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8FAFB] border-b border-[#E2E5E9] text-[11px] font-bold uppercase tracking-wider text-[#53565A]">
                <th className="py-3 px-4">Quote #</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Product / Part # / Rev</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Primary Tier &amp; VA%</th>
                <th className="py-3 px-4 text-right">Burdened / Unit</th>
                <th className="py-3 px-4 text-right">NRE Price</th>
                <th className="py-3 px-4">Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#53565A]">
                    No quotes match your search. Click <strong>New Quote</strong> to get started.
                  </td>
                </tr>
              ) : (
                filtered.map((q) => {
                  const flowCalc = calculateProcessFlowQuote(q, standards);
                  const primaryTier =
                    flowCalc.tiers.find((t) => t.quoteQty > 0) ?? flowCalc.controlTier;
                  const isActive = q.id === activeQuoteId;
                  return (
                    <tr
                      key={q.id}
                      className={`hover:bg-[#F4F9F9] transition ${isActive ? 'bg-[#E6F5F6]/50' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#007377]">
                        <button
                          onClick={() => onOpenQuote(q.id)}
                          className="hover:underline cursor-pointer text-left"
                        >
                          {q.quoteNumber}
                        </button>
                        {isActive && (
                          <span className="ml-2 text-[10px] font-sans uppercase px-1.5 py-0.5 rounded bg-[#009CA6] text-white">
                            Open
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#373A3D]">
                        {q.customer || <span className="text-slate-400 italic">Untitled</span>}
                      </td>
                      <td className="py-3 px-4">
                        {q.productName && (
                          <div className="text-xs font-semibold text-[#373A3D] truncate max-w-[240px]">
                            {q.productName}
                          </div>
                        )}
                        <div className="font-mono text-xs text-[#007377]">{q.partNumber || '—'}</div>
                        <div className="text-[11px] text-[#53565A]">
                          Assy Rev {q.assemblyRev || '—'} • BOM Rev {q.bomRev || '—'} • IPC-{q.ipcClass} •{' '}
                          <span className="font-semibold text-[#373A3D]">
                            {flowCalc.activeStepCount} steps
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Status for ${q.quoteNumber}`}
                          value={q.status}
                          onChange={(e) => onUpdateStatus(q.id, e.target.value as QuoteStatus)}
                          className={`text-xs font-semibold px-2 py-1 rounded-full border cursor-pointer ${STATUS_BADGES[q.status]}`}
                        >
                          <option value="Draft">Draft</option>
                          <option value="Submitted">Submitted</option>
                          <option value="Won">Won</option>
                          <option value="Lost">Lost</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#373A3D]">
                        {primaryTier.quoteQty.toLocaleString()} pcs
                        <div className="text-[11px] text-[#53565A] flex items-center justify-end gap-1.5 mt-0.5">
                          <span>{fmtNumber(primaryTier.stdLaborHrsPerUnit + primaryTier.testProgHrsPerUnit, 3)} hrs/u</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            VA {primaryTier.vaPct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#373A3D]">
                        {fmtCurrency(primaryTier.totalBurdenedLaborPerUnit)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#373A3D]">
                        {fmtCurrency(flowCalc.nre.nrePrice)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#53565A]">{fmtDate(q.updatedAt)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onOpenQuote(q.id)}
                            title="Open Quote"
                            className="p-1.5 rounded hover:bg-[#E6F5F6] text-[#007377] cursor-pointer"
                          >
                            <FolderOpen className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onCloneQuote(q.id)}
                            title="Clone Quote"
                            className="p-1.5 rounded hover:bg-slate-100 text-[#53565A] cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setRevModalQuote(q)}
                            title={`Revision History (${q.revisions.length})`}
                            className="p-1.5 rounded hover:bg-slate-100 text-[#53565A] cursor-pointer relative"
                          >
                            <History className="w-4 h-4" />
                            {q.revisions.length > 0 && (
                              <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#009CA6] text-white text-[9px] font-bold flex items-center justify-center">
                                {q.revisions.length}
                              </span>
                            )}
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm(`Delete quote ${q.quoteNumber} (${q.customer || 'Untitled'})?`)) {
                                onDeleteQuote(q.id);
                              }
                            }}
                            title="Delete Quote"
                            className="p-1.5 rounded hover:bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Revision History Modal */}
      {revModalQuote && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-[#E2E5E9]">
            <div className="px-5 py-4 bg-[#373A3D] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Revision History — {revModalQuote.quoteNumber}</h3>
                <p className="text-xs text-slate-300">
                  {revModalQuote.customer || 'Untitled'} • {revModalQuote.partNumber || 'No Part #'}
                </p>
              </div>
              <button
                onClick={() => setRevModalQuote(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto">
              {revModalQuote.revisions.length === 0 ? (
                <p className="text-sm text-[#53565A] py-8 text-center">
                  No revision snapshots saved yet. Open this quote and click <strong>Save Revision</strong> in the header bar.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {[...revModalQuote.revisions].reverse().map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3.5 rounded-lg border border-[#E2E5E9] flex items-center justify-between gap-4 hover:bg-[#F8FAFB]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#007377] bg-[#E6F5F6] px-2 py-0.5 rounded">
                            {rev.revisionLabel}
                          </span>
                          <span className="text-xs text-[#53565A]">{fmtDate(rev.savedAt)}</span>
                        </div>
                        {rev.note && <p className="text-xs text-[#373A3D] mt-1">{rev.note}</p>}
                        <div className="text-[11px] font-mono text-[#53565A] mt-1">
                          {fmtNumber(rev.summaryHrsUnit, 3)} hrs/u • {fmtCurrency(rev.summaryBurdenedUnit)}/u • NRE {fmtCurrency(rev.summaryNrePrice)}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (window.confirm(`Restore snapshot ${rev.revisionLabel}? Current unsaved changes will be replaced.`)) {
                            onRestoreRevision(revModalQuote.id, rev);
                            setRevModalQuote(null);
                          }
                        }}
                        className="cyient-btn-secondary shrink-0 text-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileSpreadsheet,
  FolderKanban,
  GitBranch,
  HardDrive,
  History,
  Info,
  Plus,
  Printer,
  Save,
  Settings,
  Workflow,
  Wrench,
} from 'lucide-react';
import { BomAnalyzerView } from './components/BomAnalyzerView';
import { MechanicalBuilderView } from './components/MechanicalBuilderView';
import { NreView } from './components/NreView';
import { PrintReportModal } from './components/PrintReportModal';
import { ProcessDefinitionView } from './components/ProcessDefinitionView';
import { ProcessFlowWorkspaceView } from './components/ProcessFlowWorkspaceView';
import { ProcessStandardsView } from './components/ProcessStandardsView';
import { QuoteLibraryView } from './components/QuoteLibraryView';
import { QuoteSetupView } from './components/QuoteSetupView';
import { createBlankQuote, DEFAULT_API_CONFIG, DEFAULT_STANDARDS, makeId } from './data/defaultStandards';
import {
  createProcessStepInstance,
  PROCESS_STEP_CATALOG,
  renumberProcessFlow,
  syncQuoteFlagsFromProcessFlow,
} from './data/processCatalog';
import { SAMPLE_QUOTES } from './data/sampleQuotes';
import { dataService, type DesktopServerInfo } from './services/dataService';
import { exportQuoteToExcel } from './services/excelExport';
import type {
  ApiConfig,
  PartCacheEntry,
  ProcessStandards,
  ProcessStepTypeId,
  QuoteRecord,
  QuoteRevisionSnapshot,
  QuoteStatus,
} from './types/quote';
import { calculateProcessFlowQuote } from './utils/processFlowEngine';
import { ensureFlowGraphInitialized } from './utils/processFlowGraph';
import { calculateQuote } from './utils/quoteEngine';

type ActiveTab =
  | 'setup'
  | 'define'
  | 'bom'
  | 'flow'
  | 'nre'
  | 'mechanical'
  | 'library'
  | 'standards';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('flow');
  const [desktopInfo, setDesktopInfo] = useState<DesktopServerInfo>({ available: false });
  const [standards, setStandards] = useState<ProcessStandards>(() =>
    structuredClone(DEFAULT_STANDARDS)
  );
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);
  const [activeQuoteId, setActiveQuoteId] = useState<string>('');
  const [partCache, setPartCache] = useState<Record<string, PartCacheEntry>>({});
  const [apiConfig, setApiConfig] = useState<ApiConfig>({ ...DEFAULT_API_CONFIG });
  const [dirty, setDirty] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'warn' | 'error' } | null>(null);

  const notify = (message: string, tone: 'success' | 'warn' | 'error' = 'success') => {
    setToast({ message, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const info = await dataService.detectDesktopMode();
        if (cancelled) return;
        setDesktopInfo(info);

        const [loadedStd, loadedQuotes, loadedCache, loadedApi] = await Promise.all([
          dataService.loadStandards(),
          dataService.loadQuotes(),
          dataService.loadPartCache(),
          dataService.loadApiConfig(),
        ]);
        if (cancelled) return;
        setStandards(loadedStd);
        setQuotes(loadedQuotes);
        setActiveQuoteId(loadedQuotes[0]?.id ?? '');
        setPartCache(loadedCache);
        setApiConfig(loadedApi);
      } catch (err) {
        console.error('Startup load failed:', err);
        if (cancelled) return;
        setStandards(structuredClone(DEFAULT_STANDARDS));
        const fallback = structuredClone(SAMPLE_QUOTES);
        setQuotes(fallback);
        setActiveQuoteId(fallback[0]?.id ?? '');
        notify('Recovered from data load issue using defaults.', 'warn');
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeQuote = useMemo(() => {
    return quotes.find((q) => q.id === activeQuoteId) ?? quotes[0];
  }, [quotes, activeQuoteId]);

  const calc = useMemo(() => {
    if (!activeQuote) return null;
    return calculateQuote(activeQuote, standards);
  }, [activeQuote, standards]);

  const flowCalc = useMemo(() => {
    if (!activeQuote) return null;
    return calculateProcessFlowQuote(activeQuote, standards);
  }, [activeQuote, standards]);

  const updateActiveQuote = (updater: (q: QuoteRecord) => QuoteRecord) => {
    if (!activeQuote) return;
    setQuotes((prev) =>
      prev.map((q) =>
        q.id === activeQuote.id
          ? { ...updater(q), updatedAt: new Date().toISOString() }
          : q
      )
    );
    setDirty(true);
  };

  const handleSaveAll = async () => {
    try {
      await dataService.saveQuotes(quotes);
      setDirty(false);
      notify('Quotes saved.');
    } catch (err) {
      notify(`Save failed: ${(err as Error).message}`, 'error');
    }
  };

  const handleSaveRevision = async () => {
    if (!activeQuote || !flowCalc) return;
    const nextIdx = activeQuote.revisions.length + 1;
    const note = window.prompt(
      `Snapshot note for Rev ${activeQuote.assemblyRev}.${nextIdx}:`,
      'Quote checkpoint'
    );
    if (note === null) return;

    const primary = flowCalc.tiers.find((t) => t.quoteQty > 0) ?? flowCalc.controlTier;
    const { revisions: _ignore, ...snapshot } = activeQuote;
    void _ignore;
    const rev: QuoteRevisionSnapshot = {
      id: makeId('rev'),
      revisionLabel: `Rev ${activeQuote.assemblyRev}.${nextIdx}`,
      savedAt: new Date().toISOString(),
      note,
      summaryHrsUnit: primary.stdLaborHrsPerUnit + primary.testProgHrsPerUnit,
      summaryBurdenedUnit: primary.totalBurdenedLaborPerUnit,
      summaryNrePrice: flowCalc.nre.nrePrice,
      snapshot: structuredClone(snapshot),
    };

    const nextQuotes = quotes.map((q) =>
      q.id === activeQuote.id
        ? { ...q, revisions: [...q.revisions, rev], updatedAt: new Date().toISOString() }
        : q
    );
    setQuotes(nextQuotes);
    setDirty(false);
    await dataService.saveQuotes(nextQuotes);
    notify(`Saved revision ${rev.revisionLabel}.`);
  };

  const handleNewQuote = () => {
    const prefix = standards.branding.quotePrefix;
    const year = new Date().getFullYear();
    const seqRx = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-${year}-(\\d+)$`);
    let maxSeq = 0;
    for (const existing of quotes) {
      const m = existing.quoteNumber.match(seqRx);
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    const q = createBlankQuote(standards, Math.max(maxSeq, quotes.length));
    const next = [q, ...quotes];
    setQuotes(next);
    setActiveQuoteId(q.id);
    setActiveTab('setup');
    setDirty(false);
    void dataService.saveQuotes(next);
    notify(`Created ${q.quoteNumber}.`);
  };

  const handleCloneQuote = (id: string) => {
    const src = quotes.find((q) => q.id === id);
    if (!src) return;
    const num = String(quotes.length + 1).padStart(4, '0');
    const cloned: QuoteRecord = {
      ...structuredClone(src),
      id: makeId('qt'),
      quoteNumber: `${standards.branding.quotePrefix}-${new Date().getFullYear()}-${num}`,
      customer: src.customer ? `${src.customer} (Copy)` : 'Untitled (Copy)',
      status: 'Draft',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revisions: [],
    };
    const next = [cloned, ...quotes];
    setQuotes(next);
    setActiveQuoteId(cloned.id);
    void dataService.saveQuotes(next);
    notify(`Cloned to ${cloned.quoteNumber}.`);
  };

  const handleDeleteQuote = (id: string) => {
    let next = quotes.filter((q) => q.id !== id);
    if (next.length === 0) {
      next = [createBlankQuote(standards, 0)];
    }
    setQuotes(next);
    if (activeQuoteId === id) {
      setActiveQuoteId(next[0].id);
    }
    void dataService.saveQuotes(next);
    notify('Quote deleted.');
  };

  const handleUpdateStatus = (id: string, status: QuoteStatus) => {
    const next = quotes.map((q) =>
      q.id === id ? { ...q, status, updatedAt: new Date().toISOString() } : q
    );
    setQuotes(next);
    void dataService.saveQuotes(next);
  };

  const handleRestoreRevision = (quoteId: string, revision: QuoteRevisionSnapshot) => {
    const next = quotes.map((q) =>
      q.id === quoteId
        ? {
            ...structuredClone(revision.snapshot),
            revisions: q.revisions,
            updatedAt: new Date().toISOString(),
          }
        : q
    );
    setQuotes(next);
    setActiveQuoteId(quoteId);
    setActiveTab('flow');
    void dataService.saveQuotes(next);
    notify(`Restored ${revision.revisionLabel}.`);
  };

  const handleApplyBomProcessSteps = (stepTypes: ProcessStepTypeId[]) => {
    const orderMap = new Map(PROCESS_STEP_CATALOG.map((item) => [item.typeId, item.orderIndex]));
    updateActiveQuote((q) => {
      const merged = (q.processFlow ?? []).map((s) =>
        stepTypes.includes(s.typeId) ? { ...s, applyLabor: true } : s
      );
      const present = new Set(merged.map((s) => s.typeId));
      const missing = stepTypes
        .filter((t) => !present.has(t))
        .sort((a, b) => (orderMap.get(a) ?? 999) - (orderMap.get(b) ?? 999));

      for (const typeId of missing) {
        const targetOrder = orderMap.get(typeId) ?? 999;
        let insertIdx = merged.length;
        for (let i = 0; i < merged.length; i++) {
          const existingOrder = orderMap.get(merged[i].typeId);
          if (existingOrder !== undefined && existingOrder > targetOrder) {
            insertIdx = i;
            break;
          }
        }
        merged.splice(insertIdx, 0, createProcessStepInstance(typeId, 0));
      }

      const renumbered = renumberProcessFlow(merged);
      const initialized = ensureFlowGraphInitialized(renumbered, q.processEdges);
      return {
        ...syncQuoteFlagsFromProcessFlow(q, initialized.steps),
        processEdges: initialized.edges,
      };
    });
  };

  const handleSaveStandards = (next: ProcessStandards) => {
    setStandards(next);
    void dataService.saveStandards(next);
  };

  const handleSavePartCache = (next: Record<string, PartCacheEntry>) => {
    setPartCache(next);
    void dataService.savePartCache(next);
  };

  const handleSaveApiConfig = (next: ApiConfig) => {
    setApiConfig(next);
    void dataService.saveApiConfig(next);
  };

  const workflowNavItems: Array<{ id: ActiveTab; label: string; icon: typeof Info }> = [
    { id: 'setup', label: '1. Basic Info', icon: Info },
    { id: 'define', label: '2. Process Definition', icon: GitBranch },
    { id: 'bom', label: '3. BOM Analyzer', icon: ClipboardList },
    { id: 'flow', label: '4. Flow & Labor', icon: Workflow },
    { id: 'nre', label: '5. NRE & Export', icon: DollarSign },
  ];

  const utilityNavItems: Array<{ id: ActiveTab; label: string; icon: typeof Info }> = [
    { id: 'mechanical', label: 'Mechanical Builder', icon: Wrench },
    { id: 'library', label: 'Quote Library', icon: FolderKanban },
    { id: 'standards', label: 'Standards & Settings', icon: Settings },
  ];

  if (!loaded || !activeQuote || !calc || !flowCalc) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F5F6] text-[#373A3D]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-4 border-[#009CA6] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold">Loading Cyient DLM Labor Quoting Tool...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F6] text-[#373A3D] flex flex-col">
      {/* Top App Header */}
      <header className="no-print sticky top-0 z-30 bg-[#373A3D] text-white border-b border-[#2A2D30] shadow-md">
        <div className="max-w-[1600px] mx-auto px-4 h-[60px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#009CA6] flex items-center justify-center font-bold text-white text-sm shrink-0">
              CD
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">
                {standards.branding.companyName}
              </div>
              <div className="text-[11px] text-slate-300 leading-tight truncate">
                {standards.branding.appSubtitle}
              </div>
            </div>
            <div className="hidden xl:flex items-center gap-2 ml-4 pl-4 border-l border-white/15 text-xs">
              <span className="font-mono font-bold text-[#66D1D8]">{activeQuote.quoteNumber}</span>
              <span className="text-slate-300 truncate max-w-[320px]">
                {activeQuote.customer || 'Untitled'}
                {activeQuote.productName ? ` • ${activeQuote.productName}` : ''} •{' '}
                {activeQuote.partNumber || 'No Part #'}
              </span>
              {dirty && (
                <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold">
                  Unsaved
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                desktopInfo.available
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-500/25 text-slate-200'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5" />
              {desktopInfo.available ? 'Portable Folder' : 'Browser Mode'}
            </span>
            <button
              onClick={handleNewQuote}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              New Quote
            </button>
            <button
              onClick={() => void handleSaveAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#009CA6] hover:bg-[#007377] text-white text-xs font-semibold cursor-pointer transition"
            >
              <Save className="w-3.5 h-3.5" />
              Save
            </button>
            <button
              onClick={() => void handleSaveRevision()}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition"
            >
              <History className="w-3.5 h-3.5" />
              Save Rev
            </button>
            <button
              onClick={() => {
                exportQuoteToExcel(activeQuote, calc, flowCalc, standards);
                notify('Excel workbook downloaded.');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              onClick={() => setShowPrint(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        {/* Navigation Tab Bar */}
        <nav className="bg-[#2F3235] border-t border-white/10">
          <div className="max-w-[1600px] mx-auto px-4 flex overflow-x-auto items-center justify-between gap-2 py-1">
            <div className="flex items-center gap-1">
              {workflowNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                      active
                        ? 'bg-[#009CA6] text-white shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                    {item.id === 'define' && (
                      <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                        {flowCalc.activeStepCount}
                      </span>
                    )}
                    {item.id === 'bom' && activeQuote.bomItems.length > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                        {activeQuote.bomItems.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1 pl-2 border-l border-white/15 shrink-0">
              {utilityNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                      active
                        ? 'bg-[#009CA6] text-white shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="no-print flex-1 max-w-[1600px] w-full mx-auto px-4 py-5">
        {activeTab === 'setup' && (
          <QuoteSetupView
            quote={activeQuote}
            flowCalc={flowCalc}
            standards={standards}
            onChange={updateActiveQuote}
            onResetOverrides={() =>
              updateActiveQuote((q) => ({
                ...q,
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
                mechanical: {
                  ...q.mechanical,
                  levels: q.mechanical.levels.map((l) => ({
                    ...l,
                    items: l.items.map((it) => ({
                      ...it,
                      setupMinutesOverride: null,
                      runMinutesOverride: null,
                    })),
                  })),
                },
                processFlow: (q.processFlow ?? []).map((s) => ({
                  ...s,
                  hourlyRateOverride: null,
                  learningCurveOverride: null,
                  timeMultiplier: 1,
                })),
              }))
            }
            onContinueToProcess={() => setActiveTab('define')}
            onSkipToBom={() => setActiveTab('bom')}
          />
        )}

        {activeTab === 'define' && (
          <ProcessDefinitionView
            quote={activeQuote}
            onChange={updateActiveQuote}
            onBackToSetup={() => setActiveTab('setup')}
            onContinueToBom={() => setActiveTab('bom')}
            onContinueToFlow={() => setActiveTab('flow')}
            onNotify={notify}
          />
        )}

        {activeTab === 'bom' && (
          <BomAnalyzerView
            quote={activeQuote}
            standards={standards}
            partCache={partCache}
            apiConfig={apiConfig}
            desktopAvailable={desktopInfo.available}
            onChangeQuote={updateActiveQuote}
            onUpdatePartCache={handleSavePartCache}
            onSaveStandards={handleSaveStandards}
            onApplyBomProcessSteps={handleApplyBomProcessSteps}
            onContinueToFlow={() => setActiveTab('flow')}
            onNotify={notify}
          />
        )}

        {activeTab === 'flow' && (
          <ProcessFlowWorkspaceView
            quote={activeQuote}
            flowCalc={flowCalc}
            standards={standards}
            onChange={updateActiveQuote}
            onResetOverrides={() =>
              updateActiveQuote((q) => ({
                ...q,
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
                mechanical: {
                  ...q.mechanical,
                  levels: q.mechanical.levels.map((l) => ({
                    ...l,
                    items: l.items.map((it) => ({
                      ...it,
                      setupMinutesOverride: null,
                      runMinutesOverride: null,
                    })),
                  })),
                },
                processFlow: (q.processFlow ?? []).map((s) => ({
                  ...s,
                  hourlyRateOverride: null,
                  learningCurveOverride: null,
                  timeMultiplier: 1,
                })),
              }))
            }
            onOpenDefinition={() => setActiveTab('define')}
            onJumpToMechanical={() => setActiveTab('mechanical')}
            onNotify={notify}
          />
        )}

        {activeTab === 'mechanical' && (
          <MechanicalBuilderView
            quote={activeQuote}
            calc={calc}
            standards={standards}
            onChange={updateActiveQuote}
          />
        )}

        {activeTab === 'nre' && (
          <NreView
            quote={activeQuote}
            calc={calc}
            standards={standards}
            onChange={updateActiveQuote}
          />
        )}

        {activeTab === 'library' && (
          <QuoteLibraryView
            quotes={quotes}
            activeQuoteId={activeQuote.id}
            standards={standards}
            onOpenQuote={(id) => {
              setActiveQuoteId(id);
              setActiveTab('flow');
            }}
            onNewQuote={handleNewQuote}
            onCloneQuote={handleCloneQuote}
            onDeleteQuote={handleDeleteQuote}
            onUpdateStatus={handleUpdateStatus}
            onRestoreRevision={handleRestoreRevision}
          />
        )}

        {activeTab === 'standards' && (
          <ProcessStandardsView
            standards={standards}
            apiConfig={apiConfig}
            partCache={partCache}
            quotes={quotes}
            desktopInfo={desktopInfo}
            onSaveStandards={handleSaveStandards}
            onSaveApiConfig={handleSaveApiConfig}
            onSavePartCache={handleSavePartCache}
            onRestoreBackup={(payload) => {
              if (payload.standards) handleSaveStandards(payload.standards);
              if (payload.partCache) handleSavePartCache(payload.partCache);
              if (payload.quotes && payload.quotes.length > 0) {
                setQuotes(payload.quotes);
                setActiveQuoteId(payload.quotes[0].id);
                void dataService.saveQuotes(payload.quotes);
              }
            }}
            onNotify={notify}
          />
        )}
      </main>

      {/* Print Report Modal */}
      {showPrint && (
        <PrintReportModal
          quote={activeQuote}
          calc={calc}
          flowCalc={flowCalc}
          standards={standards}
          onClose={() => setShowPrint(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toast.tone === 'error'
              ? 'bg-rose-600 text-white border-rose-700'
              : toast.tone === 'warn'
                ? 'bg-amber-500 text-white border-amber-600'
                : 'bg-[#373A3D] text-white border-[#009CA6]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

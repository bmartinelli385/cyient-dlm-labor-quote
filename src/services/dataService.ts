import { createBlankQuote, DEFAULT_API_CONFIG, DEFAULT_STANDARDS } from '../data/defaultStandards';
import { deriveInitialProcessFlowFromQuote } from '../data/processCatalog';
import { SAMPLE_QUOTES } from '../data/sampleQuotes';
import type {
  ApiConfig,
  BomCategory,
  BomLineItem,
  PartCacheEntry,
  ProcessStandards,
  QuoteRecord,
} from '../types/quote';
import type { ApiLookupItemResult } from '../utils/bomClassifier';
import { ensureFlowGraphInitialized } from '../utils/processFlowGraph';

const VALID_BOM_CATEGORIES = new Set<BomCategory>([
  'SMD',
  'TH',
  'Mechanical',
  'Chemical',
  'Cable',
  'PCB',
  'LabelPack',
  'DNP',
]);

function normalizeBomItem(raw: Partial<BomLineItem>, idx: number): BomLineItem {
  const refDes = typeof raw.refDes === 'string' ? raw.refDes : '';
  const refDesList = Array.isArray(raw.refDesList)
    ? raw.refDesList.map((r) => String(r))
    : refDes
      ? refDes.split(/[,;\s]+/).filter(Boolean)
      : [];
  const category: BomCategory =
    raw.category && VALID_BOM_CATEGORIES.has(raw.category) ? raw.category : 'SMD';

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `bom_${idx + 1}`,
    rowNumber: typeof raw.rowNumber === 'number' ? raw.rowNumber : idx + 1,
    level: typeof raw.level === 'string' ? raw.level : '',
    assemblyGroup: typeof raw.assemblyGroup === 'string' ? raw.assemblyGroup : 'PCBA',
    findNumber: typeof raw.findNumber === 'string' ? raw.findNumber : '',
    customerPartNumber: typeof raw.customerPartNumber === 'string' ? raw.customerPartNumber : '',
    partType: typeof raw.partType === 'string' ? raw.partType : '',
    uom: typeof raw.uom === 'string' ? raw.uom : '',
    refDes,
    refDesList,
    mpn: typeof raw.mpn === 'string' ? raw.mpn : '',
    manufacturer: typeof raw.manufacturer === 'string' ? raw.manufacturer : '',
    alternates: Array.isArray(raw.alternates) ? raw.alternates : [],
    mergedRowCount:
      typeof raw.mergedRowCount === 'number' && raw.mergedRowCount > 0 ? raw.mergedRowCount : 1,
    description: typeof raw.description === 'string' ? raw.description : '',
    packageFootprint: typeof raw.packageFootprint === 'string' ? raw.packageFootprint : '',
    rawQty: typeof raw.rawQty === 'string' ? raw.rawQty : String(raw.qtyPerAssembly ?? 0),
    qtyPerAssembly: typeof raw.qtyPerAssembly === 'number' ? raw.qtyPerAssembly : 0,
    isAsRequired: Boolean(raw.isAsRequired),
    dnpRaw: typeof raw.dnpRaw === 'string' ? raw.dnpRaw : '',
    category,
    thRouting: raw.thRouting === 'BW' || raw.thRouting === 'SS' || raw.thRouting === 'AW' ? raw.thRouting : null,
    pinCount: typeof raw.pinCount === 'number' ? raw.pinCount : 0,
    xrayFlag: Boolean(raw.xrayFlag),
    finePitchFlag: Boolean(raw.finePitchFlag),
    handSolderSmtFlag: Boolean(raw.handSolderSmtFlag),
    milSpecPrepFlag: Boolean(raw.milSpecPrepFlag),
    suggestedMechOpId: typeof raw.suggestedMechOpId === 'string' ? raw.suggestedMechOpId : null,
    confidence:
      raw.confidence === 'high' || raw.confidence === 'medium' || raw.confidence === 'low'
        ? raw.confidence
        : 'low',
    source:
      raw.source === 'cache' ||
      raw.source === 'heuristic' ||
      raw.source === 'digikey' ||
      raw.source === 'mouser' ||
      raw.source === 'findchips' ||
      raw.source === 'manual'
        ? raw.source
        : 'heuristic',
    rememberMpn: Boolean(raw.rememberMpn),
    ...(raw.apiNotes ? { apiNotes: raw.apiNotes } : {}),
    ...(raw.datasheetUrl ? { datasheetUrl: raw.datasheetUrl } : {}),
    ...(raw.productUrl ? { productUrl: raw.productUrl } : {}),
  };
}

export function normalizeQuote(raw: Partial<QuoteRecord>): QuoteRecord {
  const base = createBlankQuote(DEFAULT_STANDARDS, 0);
  const bomItems = Array.isArray(raw.bomItems)
    ? raw.bomItems
        .filter((it: unknown): it is Partial<BomLineItem> => !!it && typeof it === 'object')
        .map((it, idx) => normalizeBomItem(it, idx))
    : [];

  const merged: QuoteRecord = {
    ...base,
    ...raw,
    id: typeof raw.id === 'string' && raw.id ? raw.id : base.id,
    productName: typeof raw.productName === 'string' ? raw.productName : '',
    qtyTiers:
      Array.isArray(raw.qtyTiers) && raw.qtyTiers.length > 0 ? raw.qtyTiers : base.qtyTiers,
    smt: { ...base.smt, ...(raw.smt ?? {}) },
    thruHole: { ...base.thruHole, ...(raw.thruHole ?? {}) },
    waveSs: { ...base.waveSs, ...(raw.waveSs ?? {}) },
    aw: { ...base.aw, ...(raw.aw ?? {}) },
    wash: { ...base.wash, ...(raw.wash ?? {}) },
    finalAssembly: { ...base.finalAssembly, ...(raw.finalAssembly ?? {}) },
    test: { ...base.test, ...(raw.test ?? {}) },
    mechanical: {
      ...base.mechanical,
      ...(raw.mechanical ?? {}),
      levels:
        Array.isArray(raw.mechanical?.levels) && raw.mechanical.levels.length > 0
          ? raw.mechanical.levels.map((lvl) => ({
              ...lvl,
              items: Array.isArray(lvl.items) ? lvl.items : [],
            }))
          : base.mechanical.levels,
    },
    nre: {
      ...base.nre,
      ...(raw.nre ?? {}),
      pcbSupportItems: Array.isArray(raw.nre?.pcbSupportItems) ? raw.nre.pcbSupportItems : [],
      toolingItems: Array.isArray(raw.nre?.toolingItems) ? raw.nre.toolingItems : [],
      mechNre: {
        ...base.nre.mechNre,
        ...(raw.nre?.mechNre ?? {}),
        fixtures: Array.isArray(raw.nre?.mechNre?.fixtures) ? raw.nre.mechNre.fixtures : [],
      },
    },
    overrides: {
      ...base.overrides,
      ...(raw.overrides ?? {}),
      baseTimes: { ...(raw.overrides?.baseTimes ?? {}) },
      departments: { ...(raw.overrides?.departments ?? {}) },
    },
    bomItems,
    processFlow:
      Array.isArray(raw.processFlow) && raw.processFlow.length > 0
        ? raw.processFlow
        : [],
    ...(Array.isArray(raw.processEdges) ? { processEdges: raw.processEdges } : {}),
    revisions: Array.isArray(raw.revisions) ? raw.revisions : [],
  };

  if (merged.processFlow.length === 0) {
    merged.processFlow = deriveInitialProcessFlowFromQuote(merged);
  }

  const initializedGraph = ensureFlowGraphInitialized(
    merged.processFlow,
    Array.isArray(raw.processEdges) ? raw.processEdges : undefined
  );
  merged.processFlow = initializedGraph.steps;
  merged.processEdges = initializedGraph.edges;

  return merged;
}

export interface DesktopServerInfo {
  available: boolean;
  version?: string;
  dataDir?: string;
}

const LS_KEYS = {
  quotes: 'cyient_dlm_quotes_v1',
  standards: 'cyient_dlm_standards_v1',
  partCache: 'cyient_dlm_part_cache_v1',
  apiConfig: 'cyient_dlm_api_config_v1',
};

let serverAvailable = false;

export function mergeStandards(raw: Partial<ProcessStandards> | null | undefined): ProcessStandards {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_STANDARDS);
  }
  const isLegacyLc = !raw.learningCurve || raw.version === '3.8.4-web-1';
  const defaultDeptMap = new Map(DEFAULT_STANDARDS.departments.map((d) => [d.id, d]));

  let departments =
    Array.isArray(raw.departments) && raw.departments.length === DEFAULT_STANDARDS.departments.length
      ? raw.departments
      : structuredClone(DEFAULT_STANDARDS.departments);

  if (
    isLegacyLc &&
    Array.isArray(raw.departments) &&
    raw.departments.length === DEFAULT_STANDARDS.departments.length &&
    raw.departments.every((d) => d.defaultLearningCurve === 0.99)
  ) {
    departments = raw.departments.map((d) => {
      const def = defaultDeptMap.get(d.id);
      if (!def) return d;
      return {
        ...d,
        defaultLearningCurve: def.defaultLearningCurve,
        applyLearningCurve:
          d.id === 'conformalCoating' ? def.applyLearningCurve : d.applyLearningCurve,
      };
    });
  }

  let difficultyPresets =
    Array.isArray(raw.difficultyPresets) && raw.difficultyPresets.length > 0
      ? raw.difficultyPresets
      : structuredClone(DEFAULT_STANDARDS.difficultyPresets);

  if (isLegacyLc && Array.isArray(raw.difficultyPresets) && raw.difficultyPresets.length > 0) {
    const customPresets = raw.difficultyPresets.filter((p) => !p.builtIn);
    difficultyPresets = [...structuredClone(DEFAULT_STANDARDS.difficultyPresets), ...customPresets];
  }

  return {
    version: isLegacyLc ? DEFAULT_STANDARDS.version : (raw.version ?? DEFAULT_STANDARDS.version),
    baseTimes: { ...DEFAULT_STANDARDS.baseTimes, ...(raw.baseTimes ?? {}) },
    coatingFactors: { ...DEFAULT_STANDARDS.coatingFactors, ...(raw.coatingFactors ?? {}) },
    departments,
    complexityTables: {
      ...DEFAULT_STANDARDS.complexityTables,
      ...(raw.complexityTables ?? {}),
    },
    ipcMatrix: {
      ...DEFAULT_STANDARDS.ipcMatrix,
      ...(raw.ipcMatrix ?? {}),
    },
    traceabilityMatrix: {
      ...DEFAULT_STANDARDS.traceabilityMatrix,
      ...(raw.traceabilityMatrix ?? {}),
    },
    rates: {
      ...DEFAULT_STANDARDS.rates,
      ...(raw.rates ?? {}),
      stencilCosts: {
        ...DEFAULT_STANDARDS.rates.stencilCosts,
        ...(raw.rates?.stencilCosts ?? {}),
      },
    },
    learningCurve: {
      ...DEFAULT_STANDARDS.learningCurve,
      ...(raw.learningCurve ?? {}),
    },
    mechanicalCatalog:
      Array.isArray(raw.mechanicalCatalog) && raw.mechanicalCatalog.length > 0
        ? raw.mechanicalCatalog
        : structuredClone(DEFAULT_STANDARDS.mechanicalCatalog),
    nrePcbDocTemplates:
      Array.isArray(raw.nrePcbDocTemplates) && raw.nrePcbDocTemplates.length > 0
        ? raw.nrePcbDocTemplates
        : structuredClone(DEFAULT_STANDARDS.nrePcbDocTemplates),
    nreMechDocTiers:
      Array.isArray(raw.nreMechDocTiers) && raw.nreMechDocTiers.length > 0
        ? raw.nreMechDocTiers
        : structuredClone(DEFAULT_STANDARDS.nreMechDocTiers),
    difficultyPresets,
    branding: {
      ...DEFAULT_STANDARDS.branding,
      ...(raw.branding ?? {}),
    },
    bomTemplates: Array.isArray(raw.bomTemplates) ? raw.bomTemplates : [],
  };
}

export const dataService = {
  async detectDesktopMode(): Promise<DesktopServerInfo> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1200);
      const res = await fetch('/api/health', { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) throw new Error('not ok');
      const data = (await res.json()) as { version?: string; dataDir?: string };
      serverAvailable = true;
      return {
        available: true,
        version: data.version,
        dataDir: data.dataDir,
      };
    } catch {
      serverAvailable = false;
      return { available: false };
    }
  },

  async loadQuotes(): Promise<QuoteRecord[]> {
    if (serverAvailable) {
      try {
        const res = await fetch('/api/quotes');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            const normalized = data
              .filter((q): q is Partial<QuoteRecord> => !!q && typeof q === 'object')
              .map((q) => normalizeQuote(q));
            if (normalized.length > 0) return normalized;
          }
        }
      } catch {
        // Fall through to sample
      }
      return structuredClone(SAMPLE_QUOTES);
    }

    try {
      const raw = localStorage.getItem(LS_KEYS.quotes);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const normalized = parsed
            .filter((q): q is Partial<QuoteRecord> => !!q && typeof q === 'object')
            .map((q) => normalizeQuote(q));
          if (normalized.length > 0) return normalized;
        }
      }
    } catch {
      // Ignore parse error
    }
    return structuredClone(SAMPLE_QUOTES);
  },

  async saveQuotes(quotes: QuoteRecord[]): Promise<void> {
    if (serverAvailable) {
      const res = await fetch('/api/quotes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quotes),
      });
      if (!res.ok) throw new Error('Failed to save quotes.json');
      return;
    }
    localStorage.setItem(LS_KEYS.quotes, JSON.stringify(quotes));
  },

  async loadStandards(): Promise<ProcessStandards> {
    if (serverAvailable) {
      try {
        const res = await fetch('/api/standards');
        if (res.ok) {
          const data = await res.json();
          if (data) return mergeStandards(data);
        }
      } catch {
        // Use defaults
      }
      return structuredClone(DEFAULT_STANDARDS);
    }

    try {
      const raw = localStorage.getItem(LS_KEYS.standards);
      if (raw) return mergeStandards(JSON.parse(raw));
    } catch {
      // Ignore
    }
    return structuredClone(DEFAULT_STANDARDS);
  },

  async saveStandards(standards: ProcessStandards): Promise<void> {
    if (serverAvailable) {
      const res = await fetch('/api/standards', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(standards),
      });
      if (!res.ok) throw new Error('Failed to save standards.json');
      return;
    }
    localStorage.setItem(LS_KEYS.standards, JSON.stringify(standards));
  },

  async loadPartCache(): Promise<Record<string, PartCacheEntry>> {
    if (serverAvailable) {
      try {
        const res = await fetch('/api/part-cache');
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') return data as Record<string, PartCacheEntry>;
        }
      } catch {
        // Ignore
      }
      return {};
    }

    try {
      const raw = localStorage.getItem(LS_KEYS.partCache);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, PartCacheEntry>;
      }
    } catch {
      // Ignore
    }
    return {};
  },

  async savePartCache(cache: Record<string, PartCacheEntry>): Promise<void> {
    if (serverAvailable) {
      const res = await fetch('/api/part-cache', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cache),
      });
      if (!res.ok) throw new Error('Failed to save part-cache.json');
      return;
    }
    localStorage.setItem(LS_KEYS.partCache, JSON.stringify(cache));
  },

  async loadApiConfig(): Promise<ApiConfig> {
    if (serverAvailable) {
      try {
        const res = await fetch('/api/api-config');
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') {
            return { ...DEFAULT_API_CONFIG, ...data };
          }
        }
      } catch {
        // Ignore
      }
      return { ...DEFAULT_API_CONFIG };
    }

    try {
      const raw = localStorage.getItem(LS_KEYS.apiConfig);
      if (raw) return { ...DEFAULT_API_CONFIG, ...JSON.parse(raw) };
    } catch {
      // Ignore
    }
    return { ...DEFAULT_API_CONFIG };
  },

  async saveApiConfig(config: ApiConfig): Promise<void> {
    if (serverAvailable) {
      const res = await fetch('/api/api-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Failed to save api-config.json');
      return;
    }
    localStorage.setItem(LS_KEYS.apiConfig, JSON.stringify(config));
  },

  async lookupPartsOnline(
    mpns: string[],
    forceRefresh = false
  ): Promise<ApiLookupItemResult[]> {
    if (!serverAvailable) {
      throw new Error(
        'Live part API lookups (DigiKey / Mouser / FindChips) require the desktop .exe server. Running offline in browser mode — local cache and heuristic rules are active.'
      );
    }
    const res = await fetch('/api/parts/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mpns, forceRefresh }),
    });
    if (!res.ok) {
      throw new Error(`Part lookup HTTP ${res.status}`);
    }
    const data = (await res.json()) as { results?: ApiLookupItemResult[] };
    return data.results ?? [];
  },

  async testApiConnection(
    provider: 'digikey' | 'mouser' | 'findchips',
    config: ApiConfig
  ): Promise<{ ok: boolean; message: string }> {
    if (!serverAvailable) {
      return {
        ok: false,
        message: 'Connection test requires running the desktop .exe backend.',
      };
    }
    const res = await fetch('/api/parts/test-connection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, config }),
    });
    if (!res.ok) {
      return { ok: false, message: `Server returned HTTP ${res.status}` };
    }
    const data = (await res.json()) as { ok: boolean; message: string };
    return data;
  },

  async openDataDir(): Promise<void> {
    if (!serverAvailable) return;
    await fetch('/api/open-data-dir', { method: 'POST' });
  },
};

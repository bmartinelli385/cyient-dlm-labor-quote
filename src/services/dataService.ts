import { DEFAULT_API_CONFIG, DEFAULT_STANDARDS } from '../data/defaultStandards';
import { SAMPLE_QUOTES } from '../data/sampleQuotes';
import type {
  ApiConfig,
  PartCacheEntry,
  ProcessStandards,
  QuoteRecord,
} from '../types/quote';
import type { ApiLookupItemResult } from '../utils/bomClassifier';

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

function mergeStandards(raw: Partial<ProcessStandards> | null | undefined): ProcessStandards {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_STANDARDS);
  }
  return {
    version: raw.version ?? DEFAULT_STANDARDS.version,
    baseTimes: { ...DEFAULT_STANDARDS.baseTimes, ...(raw.baseTimes ?? {}) },
    coatingFactors: { ...DEFAULT_STANDARDS.coatingFactors, ...(raw.coatingFactors ?? {}) },
    departments:
      Array.isArray(raw.departments) && raw.departments.length === DEFAULT_STANDARDS.departments.length
        ? raw.departments
        : structuredClone(DEFAULT_STANDARDS.departments),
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
    difficultyPresets:
      Array.isArray(raw.difficultyPresets) && raw.difficultyPresets.length > 0
        ? raw.difficultyPresets
        : structuredClone(DEFAULT_STANDARDS.difficultyPresets),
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
          if (Array.isArray(data) && data.length > 0) return data as QuoteRecord[];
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
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as QuoteRecord[];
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

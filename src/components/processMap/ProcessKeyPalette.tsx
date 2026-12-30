import { useMemo, useState, type DragEvent } from 'react';
import { GripVertical, Plus, Search, X } from 'lucide-react';
import {
  getStageDef,
  PROCESS_STAGES,
  PROCESS_STEP_CATALOG,
} from '../../data/processCatalog';
import type {
  ProcessStageId,
  ProcessStepInstance,
  ProcessStepTypeId,
} from '../../types/quote';

interface ProcessKeyPaletteProps {
  flow: ProcessStepInstance[];
  onQuickAdd: (typeId: ProcessStepTypeId) => void;
  onAddCustom: (label: string) => void;
  onDragCatalogStart?: (typeId: ProcessStepTypeId) => void;
  onDragCatalogEnd?: () => void;
}

export function ProcessKeyPalette({
  flow,
  onQuickAdd,
  onAddCustom,
  onDragCatalogStart,
  onDragCatalogEnd,
}: ProcessKeyPaletteProps) {
  const [stageFilter, setStageFilter] = useState<'all' | ProcessStageId>('all');
  const [search, setSearch] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customLabel, setCustomLabel] = useState('');

  const typeCounts = useMemo(() => {
    const counts = new Map<ProcessStepTypeId, number>();
    for (const s of flow) {
      counts.set(s.typeId, (counts.get(s.typeId) ?? 0) + 1);
    }
    return counts;
  }, [flow]);

  const stageCatalogCounts = useMemo(() => {
    const counts = new Map<ProcessStageId, number>();
    for (const item of PROCESS_STEP_CATALOG) {
      counts.set(item.stage, (counts.get(item.stage) ?? 0) + 1);
    }
    return counts;
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PROCESS_STEP_CATALOG.filter((item) => {
      if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
      if (!q) return true;
      const stageLabel = getStageDef(item.stage).label.toLowerCase();
      return (
        item.label.toLowerCase().includes(q) ||
        item.shortLabel.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        stageLabel.includes(q)
      );
    });
  }, [stageFilter, search]);

  const handleDragStart = (e: DragEvent<HTMLButtonElement>, typeId: ProcessStepTypeId) => {
    e.dataTransfer.setData('text/plain', `catalog:${typeId}`);
    e.dataTransfer.effectAllowed = 'copy';
    onDragCatalogStart?.(typeId);
  };

  const handleCreateCustom = () => {
    const trimmed = customLabel.trim();
    if (!trimmed) return;
    onAddCustom(trimmed);
    setCustomLabel('');
    setShowCustomForm(false);
  };

  return (
    <div className="cyient-card p-3.5 space-y-2.5">
      {/* Row 1: Title, Legend, Search, Custom button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#111827]">
              Process Key
            </span>
            <span className="text-[10px] text-slate-500 font-medium">
              Drag tiles onto map or click to add
            </span>
          </div>

          {/* Inline Legend */}
          <div className="hidden xl:flex items-center gap-2.5 pl-3 border-l border-slate-200 text-[10px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                VA
              </span>
              Value-Added
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-amber-800">
                NVA
              </span>
              Non-Value-Added
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-4 border-t-2 border-slate-600" />
              Flow
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-4 border-t-2 border-dashed border-amber-600" />
              Rework / Alt
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search processes..."
              aria-label="Search process key"
              className="pl-7 pr-6 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md w-44 focus:outline-none focus:border-[#009CA6] focus:bg-white transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                title="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {!showCustomForm ? (
            <button
              type="button"
              onClick={() => setShowCustomForm(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border border-[#009CA6] text-[#007377] bg-teal-50/70 hover:bg-[#009CA6] hover:text-white transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Custom
            </button>
          ) : (
            <div className="flex items-center gap-1.5 bg-teal-50/70 border border-[#009CA6] rounded-md px-2 py-0.5">
              <input
                type="text"
                autoFocus
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateCustom();
                  if (e.key === 'Escape') {
                    setShowCustomForm(false);
                    setCustomLabel('');
                  }
                }}
                placeholder="Custom operation label..."
                className="text-xs bg-white border border-slate-200 rounded px-2 py-0.5 w-44 focus:outline-none focus:border-[#009CA6]"
              />
              <button
                type="button"
                onClick={handleCreateCustom}
                disabled={!customLabel.trim()}
                className="px-2 py-0.5 rounded bg-[#007377] text-white text-[11px] font-semibold hover:bg-[#005e61] disabled:opacity-40 cursor-pointer"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCustomForm(false);
                  setCustomLabel('');
                }}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
                title="Cancel custom operation"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Stage Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setStageFilter('all')}
          className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
            stageFilter === 'all'
              ? 'bg-[#111827] text-white border-[#111827]'
              : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          All ({PROCESS_STEP_CATALOG.length})
        </button>
        {PROCESS_STAGES.map((stage) => {
          const active = stageFilter === stage.id;
          const cnt = stageCatalogCounts.get(stage.id) ?? 0;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setStageFilter(stage.id)}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                active
                  ? 'bg-[#111827] text-white border-[#111827]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: stage.accentHex }}
              />
              <span>{stage.shortLabel}</span>
              <span className={active ? 'text-slate-300' : 'text-slate-400'}>{cnt}</span>
            </button>
          );
        })}
      </div>

      {/* Row 3: Compact flex-wrap stencil tiles */}
      <div className="flex flex-wrap gap-1.5 max-h-[138px] overflow-y-auto pr-1 pt-0.5">
        {filteredItems.length === 0 ? (
          <div className="text-xs text-slate-500 italic py-2">
            No process operations match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          filteredItems.map((item) => {
            const stage = getStageDef(item.stage);
            const count = typeCounts.get(item.typeId) ?? 0;
            const isVa = item.defaultValueClass === 'VA';
            return (
              <button
                key={item.typeId}
                type="button"
                draggable
                onDragStart={(e) => handleDragStart(e, item.typeId)}
                onDragEnd={() => onDragCatalogEnd?.()}
                onClick={() => onQuickAdd(item.typeId)}
                title={`${item.label} — ${item.description}\nDrag onto map or click to add.`}
                data-catalog-type={item.typeId}
                className="group relative inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-md bg-white border border-slate-200 hover:border-[#009CA6] hover:bg-teal-50/40 hover:shadow-sm transition cursor-grab active:cursor-grabbing text-left overflow-hidden"
                style={{ borderLeftWidth: '3px', borderLeftColor: stage.accentHex }}
              >
                <GripVertical className="w-3 h-3 text-slate-300 group-hover:text-[#007377] shrink-0" />
                <span className="text-[11px] font-semibold text-[#111827] whitespace-nowrap">
                  {item.label}
                </span>
                <span
                  className={`text-[9px] font-bold px-1 py-0.2 rounded shrink-0 ${
                    isVa
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {item.defaultValueClass}
                </span>
                {count > 0 && (
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-[#007377] text-white shrink-0">
                    ×{count}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

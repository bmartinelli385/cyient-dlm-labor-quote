import {
  Grid3x3,
  LayoutGrid,
  Link2,
  Maximize2,
  MousePointer2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PROCESS_FLOW_TEMPLATES } from '../../data/processCatalog';

export type CanvasMode = 'select' | 'connect';

interface FlowCanvasToolbarProps {
  mode: CanvasMode;
  onModeChange: (mode: CanvasMode) => void;
  snapGrid: boolean;
  onToggleSnapGrid: () => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onAutoLayout: () => void;
  onApplyTemplate: (templateId: string) => void;
  onClearMap: () => void;
  stepCount: number;
  edgeCount: number;
  vaCount: number;
  nvaCount: number;
}

export function FlowCanvasToolbar({
  mode,
  onModeChange,
  snapGrid,
  onToggleSnapGrid,
  zoom,
  onZoomIn,
  onZoomOut,
  onFitView,
  onAutoLayout,
  onApplyTemplate,
  onClearMap,
  stepCount,
  edgeCount,
  vaCount,
  nvaCount,
}: FlowCanvasToolbarProps) {
  const zoomPct = Math.round(zoom * 100);

  return (
    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
      {/* Left: Tool Mode + Templates + Layout */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Select / Connect Mode */}
        <div className="inline-flex rounded-md border border-slate-300 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => onModeChange('select')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
              mode === 'select'
                ? 'bg-[#007377] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title="Select, move nodes, or drag port dots to connect"
          >
            <MousePointer2 className="w-3.5 h-3.5" /> Select / Move
          </button>
          <button
            type="button"
            onClick={() => onModeChange('connect')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border-l border-slate-300 transition cursor-pointer ${
              mode === 'connect'
                ? 'bg-[#007377] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title="Click a source node, then click a target node to connect"
          >
            <Link2 className="w-3.5 h-3.5" /> Connect
          </button>
        </div>

        {/* Templates */}
        <select
          aria-label="Quick-start template"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) {
              onApplyTemplate(e.target.value);
              e.target.value = '';
            }
          }}
          className="text-[11px] font-semibold bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-700 hover:border-[#009CA6] focus:outline-none focus:border-[#009CA6] cursor-pointer"
        >
          <option value="" disabled>
            Templates…
          </option>
          {PROCESS_FLOW_TEMPLATES.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.name} ({tpl.stepTypes.length} ops)
            </option>
          ))}
        </select>

        {/* Auto-Layout */}
        <button
          type="button"
          onClick={onAutoLayout}
          disabled={stepCount === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:border-[#009CA6] hover:text-[#007377] disabled:opacity-40 transition cursor-pointer"
          title="Auto-arrange nodes and connectors in topological order"
        >
          <LayoutGrid className="w-3.5 h-3.5" /> Auto-Layout
        </button>

        {/* Snap Grid */}
        <button
          type="button"
          onClick={onToggleSnapGrid}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
            snapGrid
              ? 'bg-teal-50 border-[#009CA6] text-[#007377]'
              : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
          }`}
          title="Snap dragged and dropped nodes to the 20px grid"
        >
          <Grid3x3 className="w-3.5 h-3.5" /> Snap Grid
        </button>
      </div>

      {/* Right: Stats + Zoom + Fit + Clear */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          data-testid="flow-map-stats"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
        >
          <span>{stepCount} ops</span>
          <span className="text-slate-300">·</span>
          <span>{edgeCount} links</span>
          <span className="text-slate-300">·</span>
          <span className="text-emerald-700">{vaCount} VA</span>
          <span className="text-slate-400">/</span>
          <span className="text-amber-700">{nvaCount} NVA</span>
        </div>

        {/* Zoom controls */}
        <div className="inline-flex items-center rounded-md border border-slate-300 bg-white overflow-hidden">
          <button
            type="button"
            onClick={onZoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="px-1.5 py-1 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 py-1 text-[11px] font-mono font-semibold text-slate-700 border-x border-slate-200 min-w-[44px] text-center">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={onZoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="px-1.5 py-1 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onFitView}
          disabled={stepCount === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:border-[#009CA6] hover:text-[#007377] disabled:opacity-40 transition cursor-pointer"
          title="Zoom and pan to fit the entire process map"
        >
          <Maximize2 className="w-3.5 h-3.5" /> Fit View
        </button>

        <button
          type="button"
          onClick={onClearMap}
          disabled={stepCount === 0 && edgeCount === 0}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-300 text-rose-700 hover:bg-rose-50 hover:border-rose-300 disabled:opacity-40 transition cursor-pointer"
          title="Clear all operations and connectors from the map"
        >
          <Trash2 className="w-3.5 h-3.5" /> Clear Map
        </button>
      </div>
    </div>
  );
}

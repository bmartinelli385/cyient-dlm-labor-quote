import {
  ArrowLeftRight,
  Copy,
  Link2,
  Trash2,
} from 'lucide-react';
import type {
  ProcessEdgeStyle,
  ProcessFlowEdge,
  ProcessStepInstance,
} from '../../types/quote';

const QUICK_EDGE_LABELS = ['Pass', 'Fail / Rework', 'Side 2'];

interface FlowCanvasInspectorProps {
  selectedNode: ProcessStepInstance | null;
  selectedEdge: ProcessFlowEdge | null;
  sourceStep: ProcessStepInstance | null;
  targetStep: ProcessStepInstance | null;
  onUpdateNode: (stepId: string, patch: Partial<ProcessStepInstance>) => void;
  onDuplicateNode: (stepId: string) => void;
  onConnectFromNode: (stepId: string) => void;
  onDeleteNode: (stepId: string) => void;
  onUpdateEdge: (edgeId: string, patch: Partial<ProcessFlowEdge>) => void;
  onFlipEdge: (edgeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
}

export function FlowCanvasInspector({
  selectedNode,
  selectedEdge,
  sourceStep,
  targetStep,
  onUpdateNode,
  onDuplicateNode,
  onConnectFromNode,
  onDeleteNode,
  onUpdateEdge,
  onFlipEdge,
  onDeleteEdge,
}: FlowCanvasInspectorProps) {
  if (selectedNode) {
    return (
      <div className="px-3.5 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-2 py-0.5 rounded bg-[#111827] text-white font-mono text-[11px] font-bold">
            OP-{selectedNode.opNumber}
          </span>
          <input
            type="text"
            value={selectedNode.label}
            aria-label="Selected operation label"
            onChange={(e) => onUpdateNode(selectedNode.id, { label: e.target.value })}
            className="text-xs font-semibold text-[#111827] bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1 w-56 focus:outline-none focus:border-[#009CA6] focus:bg-white"
          />

          {/* VA / NVA Toggle */}
          <div className="inline-flex rounded-md border border-slate-300 overflow-hidden text-[11px] font-bold">
            <button
              type="button"
              onClick={() => onUpdateNode(selectedNode.id, { valueClass: 'VA' })}
              className={`px-2 py-1 cursor-pointer transition ${
                selectedNode.valueClass === 'VA'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              VA
            </button>
            <button
              type="button"
              onClick={() => onUpdateNode(selectedNode.id, { valueClass: 'NVA' })}
              className={`px-2 py-1 border-l border-slate-300 cursor-pointer transition ${
                selectedNode.valueClass === 'NVA'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              NVA
            </button>
          </div>

          {/* Labor Toggle */}
          <button
            type="button"
            onClick={() =>
              onUpdateNode(selectedNode.id, { applyLabor: !selectedNode.applyLabor })
            }
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition ${
              selectedNode.applyLabor
                ? 'bg-teal-50 border-[#009CA6] text-[#007377]'
                : 'bg-slate-100 border-slate-300 text-slate-600'
            }`}
          >
            {selectedNode.applyLabor ? 'Labor ON' : 'No Labor'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onDuplicateNode(selectedNode.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:border-[#009CA6] hover:text-[#007377] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </button>
          <button
            type="button"
            onClick={() => onConnectFromNode(selectedNode.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:border-[#009CA6] hover:text-[#007377] cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" /> Connect From Here
          </button>
          <button
            type="button"
            onClick={() => onDeleteNode(selectedNode.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Node
          </button>
        </div>
      </div>
    );
  }

  if (selectedEdge) {
    const style: ProcessEdgeStyle = selectedEdge.style === 'dashed' ? 'dashed' : 'solid';
    return (
      <div className="px-3.5 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[#111827] font-mono text-[11px] font-bold">
            OP-{sourceStep?.opNumber ?? '?'} → OP-{targetStep?.opNumber ?? '?'}
          </span>

          <input
            type="text"
            value={selectedEdge.label ?? ''}
            aria-label="Connector label"
            placeholder="Connector label…"
            onChange={(e) => onUpdateEdge(selectedEdge.id, { label: e.target.value })}
            className="text-xs font-medium text-[#111827] bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1 w-40 focus:outline-none focus:border-[#009CA6] focus:bg-white"
          />

          <div className="flex items-center gap-1">
            {QUICK_EDGE_LABELS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onUpdateEdge(selectedEdge.id, { label: chip })}
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                  selectedEdge.label === chip
                    ? 'bg-[#007377] text-white border-[#007377]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#009CA6] hover:text-[#007377]'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-md border border-slate-300 overflow-hidden text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => onUpdateEdge(selectedEdge.id, { style: 'solid' })}
              className={`px-2 py-1 cursor-pointer transition ${
                style === 'solid'
                  ? 'bg-[#111827] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Solid
            </button>
            <button
              type="button"
              onClick={() => onUpdateEdge(selectedEdge.id, { style: 'dashed' })}
              className={`px-2 py-1 border-l border-slate-300 cursor-pointer transition ${
                style === 'dashed'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Dashed
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFlipEdge(selectedEdge.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:border-[#009CA6] hover:text-[#007377] cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Flip Direction
          </button>
          <button
            type="button"
            onClick={() => onDeleteEdge(selectedEdge.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Connector
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3.5 py-2 bg-slate-50/70 border-t border-slate-200 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
      <span>
        Tip: Drag operations from the <strong className="text-slate-700">Process Key</strong> onto the grid · drag nodes to arrange · drag any circle port to connect (or use <strong className="text-slate-700">Connect</strong> mode) · click a connector to label, dash, flip, or delete.
      </span>
      <span className="font-mono text-[10px] text-slate-400">
        Drag background to pan · Ctrl/Cmd+Scroll to zoom · Del removes selected
      </span>
    </div>
  );
}

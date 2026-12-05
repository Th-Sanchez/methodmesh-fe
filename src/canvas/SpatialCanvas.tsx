import { useEffect } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  useReactFlow,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { LayoutGrid, Maximize2, Plus, Trash2 } from 'lucide-react';
import { MethodNode } from '../components/MethodNode';
import type { MethodFlowEdge, MethodFlowNode } from './types';

const nodeTypes = {
  methodNode: MethodNode,
};

interface SpatialCanvasProps {
  nodes: MethodFlowNode[];
  edges: MethodFlowEdge[];
  focusNodeId: string | null;
  layoutNonce: number;
  onFocusHandled: () => void;
  onNodesChange: OnNodesChange<MethodFlowNode>;
  onEdgesChange: OnEdgesChange<MethodFlowEdge>;
  onOpenSearch: () => void;
  onAutoLayout: () => void;
  onClearCanvas: () => void;
}

export function SpatialCanvas({
  nodes,
  edges,
  focusNodeId,
  layoutNonce,
  onFocusHandled,
  onNodesChange,
  onEdgesChange,
  onOpenSearch,
  onAutoLayout,
  onClearCanvas,
}: SpatialCanvasProps) {
  const { fitView, setCenter, getNode } = useReactFlow<MethodFlowNode, MethodFlowEdge>();

  useEffect(() => {
    if (!focusNodeId) {
      return;
    }
    const timer = window.setTimeout(() => {
      const target = getNode(focusNodeId);
      if (target) {
        const width = target.measured?.width ?? 520;
        const height = target.measured?.height ?? 240;
        void setCenter(target.position.x + width / 2, target.position.y + height / 2, {
          zoom: 0.92,
          duration: 380,
        });
      }
      onFocusHandled();
    }, 60);

    return () => window.clearTimeout(timer);
  }, [focusNodeId, getNode, setCenter, onFocusHandled]);

  useEffect(() => {
    if (layoutNonce === 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.2, duration: 380, maxZoom: 0.95 });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [layoutNonce, fitView]);

  return (
    <div className="h-full w-full bg-[#070b14]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        colorMode="dark"
        minZoom={0.2}
        maxZoom={1.75}
        fitView
        fitViewOptions={{ padding: 0.25, maxZoom: 0.95 }}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{
          type: 'default',
          style: { stroke: '#6366f1', strokeWidth: 2 },
        }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.2}
          color="#1e293b"
        />

        <Controls
          showInteractive={false}
          className="!border-slate-800 !bg-slate-900/95 !shadow-xl"
        />

        <MiniMap<MethodFlowNode>
          pannable
          zoomable
          nodeColor={(node) => {
            const annotations = node.data.method.typeAnnotations;
            if (annotations.includes('RestController') || annotations.includes('Controller')) {
              return '#34d399';
            }
            if (annotations.includes('Service')) {
              return '#38bdf8';
            }
            if (annotations.includes('Repository')) {
              return '#fbbf24';
            }
            return '#818cf8';
          }}
          maskColor="rgba(2, 6, 23, 0.72)"
          className="!border-slate-800 !bg-slate-900/90 !rounded-lg"
        />

        <Panel position="top-right" className="flex items-center gap-2 flex-wrap justify-end">
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-[11px] text-slate-300 shadow-lg">
            <span className="font-semibold text-indigo-300">{nodes.length}</span>{' '}
            {nodes.length === 1 ? 'bloco' : 'blocos'} ·{' '}
            <span className="font-semibold text-slate-200">{edges.length}</span>{' '}
            {edges.length === 1 ? 'conexão' : 'conexões'}
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 text-xs text-slate-200 shadow-lg transition hover:border-indigo-500/60 hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-indigo-400" />
            Adicionar nó
          </button>

          <button
            type="button"
            title="Auto-organizar nós da esquerda para a direita"
            onClick={onAutoLayout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 text-xs text-slate-200 shadow-lg transition hover:border-indigo-500/60 hover:bg-slate-800 cursor-pointer"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-sky-400" />
            Organizar
          </button>

          <button
            type="button"
            title="Enquadrar todos os nós"
            onClick={() => void fitView({ padding: 0.2, duration: 350, maxZoom: 1 })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 text-xs text-slate-200 shadow-lg transition hover:bg-slate-800 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
            Enquadrar
          </button>

          <button
            type="button"
            title="Limpar canvas e voltar aos pontos de entrada"
            onClick={onClearCanvas}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 text-xs text-rose-300 shadow-lg transition hover:border-rose-500/50 hover:bg-rose-950/50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Limpar
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}

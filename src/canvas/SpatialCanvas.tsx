import { useEffect } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  useReactFlow,
  useViewport,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { Expand, Filter, Layers, Minus, Plus, RotateCcw } from 'lucide-react';
import { GroupBackdropNode } from '../components/GroupBackdropNode';
import { MethodNode } from '../components/MethodNode';
import { NoteNode } from '../components/NoteNode';
import type { GroupByMode } from '../utils/canvasStorage';
import { getTypeRoleMeta } from '../utils/typeBadges';
import { useTheme } from '../utils/ThemeContext';
import type { CanvasNoiseFilters } from './canvasFilters';
import type { CanvasFlowNode, MethodFlowEdge } from './types';

const nodeTypes = {
  methodNode: MethodNode,
  noteNode: NoteNode,
  groupBackdrop: GroupBackdropNode,
};

function LinearZoomControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();

  return (
    <Panel position="bottom-left" className="!m-4">
      <div className="inline-flex items-center rounded-md border border-white/[0.08] bg-[#121316] shadow-[0_8px_24px_rgba(0,0,0,0.55)] h-7 overflow-hidden select-none">
        <button
          type="button"
          title="Diminuir zoom"
          onClick={() => void zoomOut({ duration: 180 })}
          className="h-full w-7 inline-flex items-center justify-center text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
        >
          <Minus className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Enquadrar canvas"
          onClick={() => void fitView({ padding: 0.22, duration: 280, maxZoom: 0.95 })}
          className="h-full border-x border-white/[0.07] px-2.5 font-mono text-[11px] text-[#B4B8C2] hover:text-[#F7F8F8] hover:bg-white/[0.04] transition tabular-nums cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          title="Aumentar zoom"
          onClick={() => void zoomIn({ duration: 180 })}
          className="h-full w-7 inline-flex items-center justify-center text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </Panel>
  );
}

interface SpatialCanvasProps {
  nodes: CanvasFlowNode[];
  edges: MethodFlowEdge[];
  focusNodeId: string | null;
  fitViewNonce: number;
  groupBy: GroupByMode;
  noiseFilters: CanvasNoiseFilters;
  hiddenByFilterCount: number;
  collapsedMethodCount: number;
  onSetGroupBy: (mode: GroupByMode) => void;
  onToggleNoiseFilter: (key: keyof CanvasNoiseFilters) => void;
  onResetNoiseFilters: () => void;
  onExpandAllGroups: () => void;
  onFocusHandled: () => void;
  onNodesChange: OnNodesChange<CanvasFlowNode>;
  onEdgesChange: OnEdgesChange<MethodFlowEdge>;
}

export function SpatialCanvas({
  nodes,
  edges,
  focusNodeId,
  fitViewNonce,
  groupBy,
  noiseFilters,
  hiddenByFilterCount,
  collapsedMethodCount,
  onSetGroupBy,
  onToggleNoiseFilter,
  onResetNoiseFilters,
  onExpandAllGroups,
  onFocusHandled,
  onNodesChange,
  onEdgesChange,
}: SpatialCanvasProps) {
  const { resolvedTheme } = useTheme();
  const { fitView, setCenter, getNode } = useReactFlow<CanvasFlowNode, MethodFlowEdge>();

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
          duration: 340,
        });
      }
      onFocusHandled();
    }, 60);

    return () => window.clearTimeout(timer);
  }, [focusNodeId, getNode, setCenter, onFocusHandled]);

  useEffect(() => {
    if (fitViewNonce === 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.22, duration: 340, maxZoom: 0.95 });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [fitViewNonce, fitView]);

  return (
    <div className={`h-full w-full ${resolvedTheme === 'light' ? 'bg-[#F4F5F7]' : 'bg-[#08090A]'}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        colorMode={resolvedTheme}
        minZoom={0.2}
        maxZoom={1.75}
        fitView
        fitViewOptions={{ padding: 0.25, maxZoom: 0.95 }}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{
          type: 'default',
          style: { stroke: resolvedTheme === 'light' ? '#94A3B8' : '#3A3D45', strokeWidth: 1.5 },
        }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color={resolvedTheme === 'light' ? '#CBD5E1' : '#1D1F24'}
        />

        <LinearZoomControls />

        <Panel position="top-right" className="!m-3">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121316]/95 px-2 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-sm select-none">
            <div className="inline-flex items-center gap-0.5 pr-1.5 border-r border-white/[0.08]">
              <Layers className="h-3 w-3 text-[#6E727B] mr-1" />
              {(
                [
                  { id: 'none', label: 'Livre' },
                  { id: 'module', label: 'Módulo' },
                  { id: 'package', label: 'Pacote' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetGroupBy(opt.id)}
                  className={`h-5 rounded px-1.5 text-[10.5px] font-medium transition cursor-pointer ${
                    groupBy === opt.id
                      ? 'bg-[#5E6AD2]/25 text-[#A8AEF9] border border-[#5E6AD2]/40'
                      : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1">
              <Filter className="h-3 w-3 text-[#6E727B] mr-0.5" />
              {(
                [
                  { key: 'hideExternalLibs', label: 'Ocultar Libs' },
                  { key: 'hideDtosAndMappers', label: 'DTO/Mapper' },
                  { key: 'hideTrivialGetters', label: 'Getters' },
                ] as const
              ).map((item) => {
                const active = noiseFilters[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleNoiseFilter(item.key)}
                    title={active ? `Mostrar ${item.label}` : `Ocultar ${item.label}`}
                    className={`h-5 rounded px-1.5 text-[10.5px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-[#E5A93B]/20 text-[#EBC275] border border-[#E5A93B]/40'
                        : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              {hiddenByFilterCount > 0 && (
                <button
                  type="button"
                  onClick={onResetNoiseFilters}
                  title="Limpar filtros de ruído"
                  className="h-5 inline-flex items-center gap-1 rounded border border-white/[0.1] bg-white/[0.04] px-1.5 text-[10px] text-[#B4B8C2] hover:bg-white/[0.08] cursor-pointer"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  {hiddenByFilterCount}
                </button>
              )}

              {collapsedMethodCount > 0 && (
                <button
                  type="button"
                  onClick={onExpandAllGroups}
                  title="Expandir todos os grupos recolhidos"
                  className="h-5 inline-flex items-center gap-1 rounded border border-[#5E6AD2]/35 bg-[#5E6AD2]/15 px-1.5 text-[10px] text-[#A8AEF9] hover:bg-[#5E6AD2]/25 cursor-pointer"
                >
                  <Expand className="h-2.5 w-2.5" />
                  Expandir ({collapsedMethodCount})
                </button>
              )}
            </div>
          </div>
        </Panel>

        <MiniMap<CanvasFlowNode>
          pannable
          zoomable
          nodeColor={(node) => {
            if (node.type === 'groupBackdrop') {
              return resolvedTheme === 'light' ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.06)';
            }
            if (node.type === 'noteNode') {
              return '#E5A93B';
            }
            return getTypeRoleMeta(
              node.data.method.typeKind,
              node.data.method.typeAnnotations,
            ).minimapColor;
          }}
          maskColor={resolvedTheme === 'light' ? 'rgba(244, 245, 247, 0.72)' : 'rgba(8, 9, 10, 0.72)'}
          className="!m-4 hidden sm:block"
        />
      </ReactFlow>
    </div>
  );
}

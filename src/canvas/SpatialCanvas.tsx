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
import { Minus, Plus } from 'lucide-react';
import { GroupBackdropNode } from '../components/GroupBackdropNode';
import { MethodNode } from '../components/MethodNode';
import { NoteNode } from '../components/NoteNode';
import { getTypeRoleMeta } from '../utils/typeBadges';
import { useTheme } from '../utils/ThemeContext';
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
  onFocusHandled: () => void;
  onNodesChange: OnNodesChange<CanvasFlowNode>;
  onEdgesChange: OnEdgesChange<MethodFlowEdge>;
}

export function SpatialCanvas({
  nodes,
  edges,
  focusNodeId,
  fitViewNonce,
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

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  MiniMap,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  FolderTree,
  Globe,
  Layers,
  Loader2,
  Network,
  Radio,
  RefreshCw,
  Server,
  X,
  Zap,
} from 'lucide-react';
import { getArchitectureMap } from '../api/client';
import { useTheme } from '../utils/ThemeContext';
import type {
  ArchitectureBridgeDto,
  ArchitectureGroupBy,
  ArchitectureGroupEdgeDto,
  ArchitectureGroupNodeDto,
  ArchitectureMapResponse,
  MethodSummaryDto,
} from '../types/api';

interface ArchitectureMapModalProps {
  isOpen: boolean;
  hasExistingNodes: boolean;
  onClose: () => void;
  onOpenBridges: (bridges: ArchitectureBridgeDto[], replaceCanvas: boolean) => void;
  onOpenEntryPoint: (method: MethodSummaryDto) => void;
}

interface MacroNodeData extends Record<string, unknown> {
  group: ArchitectureGroupNodeDto;
  accentColor: string;
  isSelected: boolean;
}

type MacroFlowNode = Node<MacroNodeData, 'macroGroup'>;

const GROUP_COLORS = [
  '#2DD4BF',
  '#5E6AD2',
  '#38BDF8',
  '#A855F7',
  '#46A758',
  '#E5A93B',
  '#F472B6',
  '#FB923C',
];

function formatEdgeLabel(edge: ArchitectureGroupEdgeDto): string {
  const parts: string[] = [];
  if (edge.crossServiceHttpCount > 0) {
    parts.push(`${edge.crossServiceHttpCount} HTTP`);
  }
  if (edge.crossServiceBrokerCount > 0) {
    parts.push(`${edge.crossServiceBrokerCount} Broker`);
  }
  if (edge.eventCount > 0) {
    parts.push(`${edge.eventCount} ${edge.eventCount === 1 ? 'Evento' : 'Eventos'}`);
  }
  if (edge.directCallCount > 0) {
    parts.push(`${edge.directCallCount} ${edge.directCallCount === 1 ? 'chamada' : 'chamadas'}`);
  }
  return parts.join(' · ') || `${edge.totalCount}`;
}

function getEdgeAccent(edge: ArchitectureGroupEdgeDto): string {
  if (edge.crossServiceHttpCount > 0 || edge.crossServiceBrokerCount > 0) {
    return '#2DD4BF';
  }
  if (edge.eventCount > 0) {
    return '#A855F7';
  }
  return '#7C86E8';
}

function layoutMacroNodes(
  groups: ArchitectureGroupNodeDto[],
  edges: ArchitectureGroupEdgeDto[],
  selectedNodeId: string | null,
): MacroFlowNode[] {
  if (groups.length === 0) {
    return [];
  }

  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  for (const g of groups) {
    inDegree.set(g.id, 0);
    outgoing.set(g.id, []);
  }
  for (const e of edges) {
    if (inDegree.has(e.targetGroupId) && outgoing.has(e.sourceGroupId)) {
      inDegree.set(e.targetGroupId, (inDegree.get(e.targetGroupId) ?? 0) + 1);
      outgoing.get(e.sourceGroupId)!.push(e.targetGroupId);
    }
  }

  // Assign columns via layered BFS (roots = nodes with inDegree 0 or highest entryPointCount)
  const levelById = new Map<string, number>();
  const roots = groups.filter((g) => (inDegree.get(g.id) ?? 0) === 0);
  const queue: string[] = (roots.length > 0 ? roots : [groups[0]]).map((g) => g.id);
  for (const id of queue) {
    levelById.set(id, 0);
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLevel = levelById.get(curr) ?? 0;
    for (const next of outgoing.get(curr) ?? []) {
      if (!levelById.has(next)) {
        levelById.set(next, currLevel + 1);
        queue.push(next);
      }
    }
  }

  // Handle disconnected or pure-cycle nodes
  for (const g of groups) {
    if (!levelById.has(g.id)) {
      levelById.set(g.id, 0);
    }
  }

  const byCol = new Map<number, ArchitectureGroupNodeDto[]>();
  for (const g of groups) {
    const col = levelById.get(g.id) ?? 0;
    const list = byCol.get(col);
    if (list) {
      list.push(g);
    } else {
      byCol.set(col, [g]);
    }
  }

  const COL_GAP = 370;
  const ROW_GAP = 165;
  const nodes: MacroFlowNode[] = [];
  let colorIdx = 0;

  const sortedCols = [...byCol.keys()].sort((a, b) => a - b);
  for (const col of sortedCols) {
    const colGroups = byCol.get(col) ?? [];
    const totalHeight = (colGroups.length - 1) * ROW_GAP;
    const startY = -totalHeight / 2;

    colGroups.forEach((group, rowIdx) => {
      const accentColor = GROUP_COLORS[colorIdx % GROUP_COLORS.length];
      colorIdx++;
      nodes.push({
        id: group.id,
        type: 'macroGroup',
        position: {
          x: 60 + col * COL_GAP,
          y: Math.round(startY + rowIdx * ROW_GAP),
        },
        data: {
          group,
          accentColor,
          isSelected: group.id === selectedNodeId,
        },
      });
    });
  }

  return nodes;
}

const MacroGroupNodeComponent = memo(function MacroGroupNodeComponent({
  data,
}: NodeProps<MacroFlowNode>) {
  const { group, accentColor, isSelected } = data;
  const Icon =
    group.kind === 'service' ? Server : group.kind === 'module' ? Boxes : FolderTree;

  return (
    <div
      className="w-[260px] rounded-xl border border-white/[0.1] bg-[#131418] transition-all shadow-[0_12px_32px_rgba(0,0,0,0.45)] overflow-hidden"
      style={
        isSelected
          ? {
              borderColor: accentColor,
              boxShadow: `0 0 0 1px ${accentColor}, 0 16px 38px rgba(0,0,0,0.65)`,
            }
          : undefined
      }
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !bg-[#5E6AD2] !border-2 !border-[#F7F8F8]"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !bg-[#5E6AD2] !border-2 !border-[#F7F8F8]"
      />

      <div className="h-1 w-full" style={{ backgroundColor: accentColor }} />

      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border border-white/[0.08]"
              style={{ backgroundColor: `${accentColor}1A`, color: accentColor }}
            >
              <Icon className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <div
                className="text-[12.5px] font-semibold text-[#F7F8F8] truncate"
                title={group.label}
              >
                {group.label}
              </div>
              <div className="text-[10px] uppercase tracking-[0.06em] text-[#6E727B]">
                {group.kind === 'service'
                  ? 'Serviço'
                  : group.kind === 'module'
                    ? 'Módulo'
                    : 'Pacote'}
              </div>
            </div>
          </div>

          {group.warningCount > 0 && (
            <span
              title={`${group.warningCount} alerta(s) arquiteturais neste grupo`}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5A93B]/40 bg-[#E5A93B]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#F2CB7F] shrink-0"
            >
              <AlertTriangle className="h-2.5 w-2.5" />
              {group.warningCount}
            </span>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-white/[0.06] grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-md bg-[#0C0D10] py-1.5 px-1 border border-white/[0.04]">
            <div className="font-mono text-[12px] font-semibold text-[#A8AEF9] tabular-nums">
              {group.entryPointCount}
            </div>
            <div className="text-[9.5px] text-[#6E727B]">entry pts</div>
          </div>
          <div className="rounded-md bg-[#0C0D10] py-1.5 px-1 border border-white/[0.04]">
            <div className="font-mono text-[12px] font-semibold text-[#E3E4E8] tabular-nums">
              {group.methodCount}
            </div>
            <div className="text-[9.5px] text-[#6E727B]">métodos</div>
          </div>
          <div className="rounded-md bg-[#0C0D10] py-1.5 px-1 border border-white/[0.04]">
            <div className="font-mono text-[12px] font-semibold text-[#B4B8C2] tabular-nums">
              {group.typeCount}
            </div>
            <div className="text-[9.5px] text-[#6E727B]">tipos</div>
          </div>
        </div>
      </div>
    </div>
  );
});

const NODE_TYPES = {
  macroGroup: MacroGroupNodeComponent,
};

function BridgeKindBadge({ kind }: { kind: ArchitectureBridgeDto['kind'] }) {
  if (kind === 'CROSS_SERVICE_HTTP') {
    return (
      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#2DD4BF]/15 text-[#5EEAD4] border border-[#2DD4BF]/35">
        <Globe className="h-2.5 w-2.5" />
        HTTP Mesh
      </span>
    );
  }
  if (kind === 'CROSS_SERVICE_BROKER') {
    return (
      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/35">
        <Radio className="h-2.5 w-2.5" />
        Broker
      </span>
    );
  }
  if (kind === 'EVENT') {
    return (
      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#A855F7]/15 text-[#D8B4FE] border border-[#A855F7]/35">
        <Zap className="h-2.5 w-2.5" />
        Evento
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#5E6AD2]/15 text-[#A8AEF9] border border-[#5E6AD2]/35">
      <ArrowRight className="h-2.5 w-2.5" />
      Direta
    </span>
  );
}

export function ArchitectureMapModal({
  isOpen,
  hasExistingNodes,
  onClose,
  onOpenBridges,
  onOpenEntryPoint,
}: ArchitectureMapModalProps) {
  const { resolvedTheme } = useTheme();
  const [groupBy, setGroupBy] = useState<ArchitectureGroupBy | undefined>(undefined);
  const [data, setData] = useState<ArchitectureMapResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [replaceCanvas, setReplaceCanvas] = useState(!hasExistingNodes);

  const fetchMap = useCallback(async (requestedGroupBy?: ArchitectureGroupBy) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await getArchitectureMap(requestedGroupBy);
      setData(response);
      setGroupBy(response.groupBy);
      setSelectedNodeId(null);
      setSelectedEdgeId(response.edges.length === 1 ? response.edges[0].id : null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível carregar o Mapa Macro de Arquitetura.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setReplaceCanvas(!hasExistingNodes);
    void fetchMap(groupBy);
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleChangeGroupBy = (next: ArchitectureGroupBy) => {
    setGroupBy(next);
    void fetchMap(next);
  };

  const flowNodes = useMemo(
    () => (data ? layoutMacroNodes(data.nodes, data.edges, selectedNodeId) : []),
    [data, selectedNodeId],
  );

  const flowEdges = useMemo<Edge[]>(() => {
    if (!data) {
      return [];
    }
    return data.edges.map((edge) => {
      const isSelected = edge.id === selectedEdgeId;
      const accent = getEdgeAccent(edge);
      const isCrossService =
        edge.crossServiceHttpCount > 0 || edge.crossServiceBrokerCount > 0;
      return {
        id: edge.id,
        source: edge.sourceGroupId,
        target: edge.targetGroupId,
        type: 'smoothstep',
        animated: isCrossService || isSelected,
        label: formatEdgeLabel(edge),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isSelected ? (resolvedTheme === 'light' ? '#0F172A' : '#F7F8F8') : accent,
          width: 18,
          height: 18,
        },
        style: {
          stroke: isSelected ? (resolvedTheme === 'light' ? '#0F172A' : '#F7F8F8') : accent,
          strokeWidth: isSelected ? 2.75 : isCrossService ? 2.1 : 1.6,
          opacity: selectedEdgeId && !isSelected ? 0.35 : 0.92,
          cursor: 'pointer',
        },
        labelStyle: {
          fill: isSelected ? '#FFFFFF' : resolvedTheme === 'light' ? '#0F172A' : '#E3E4E8',
          fontSize: 11,
          fontWeight: 600,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        },
        labelBgStyle: {
          fill: isSelected ? '#0F766E' : resolvedTheme === 'light' ? '#FFFFFF' : '#14161B',
          stroke: isSelected ? '#2DD4BF' : accent,
          strokeWidth: 1,
          fillOpacity: 0.96,
        },
        labelBgPadding: [8, 4] as [number, number],
        labelBgBorderRadius: 6,
      };
    });
  }, [data, selectedEdgeId, resolvedTheme]);

  const selectedEdge = useMemo(
    () => data?.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [data, selectedEdgeId],
  );

  const selectedGroup = useMemo(
    () => data?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [data, selectedNodeId],
  );

  if (!isOpen) {
    return null;
  }

  const handleOpenSingleBridge = (bridge: ArchitectureBridgeDto) => {
    onOpenBridges([bridge], replaceCanvas);
    onClose();
  };

  const handleOpenAllEdgeBridges = (edge: ArchitectureGroupEdgeDto) => {
    onOpenBridges(edge.bridges, replaceCanvas);
    onClose();
  };

  const handleOpenGroupEntryPoint = (ep: MethodSummaryDto) => {
    onOpenEntryPoint(ep);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-[95vw] max-w-[1320px] h-[88vh] flex flex-col rounded-xl border border-white/[0.1] bg-[#0F1013] shadow-[0_28px_90px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top Toolbar */}
        <div className="px-4 py-3 border-b border-white/[0.08] bg-[#121317] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-md border border-[#2DD4BF]/35 bg-[#2DD4BF]/10 flex items-center justify-center text-[#5EEAD4] shrink-0">
              <Network className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[13.5px] font-semibold text-[#F7F8F8] tracking-[-0.01em]">
                Mapa Macro de Arquitetura
              </h2>
              <p className="text-[11px] text-[#8A8F98] truncate">
                Visão top-down de serviços, módulos e pacotes — clique em uma aresta para fazer drill-down nas pontes
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Granularity Switcher */}
            <div className="inline-flex items-center rounded-md border border-white/[0.09] bg-[#0B0C0F] p-0.5">
              {(
                [
                  { id: 'service', label: 'Serviços', Icon: Server },
                  { id: 'module', label: 'Módulos', Icon: Boxes },
                  { id: 'package', label: 'Pacotes', Icon: FolderTree },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = (data?.groupBy ?? groupBy) === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleChangeGroupBy(id)}
                    className={`h-6.5 px-2.5 rounded text-[11.5px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-[#5E6AD2] text-white shadow-sm'
                        : 'text-[#8A8F98] hover:text-[#F7F8F8]'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {data && (
              <div className="hidden md:flex items-center gap-2 font-mono text-[11px] text-[#8A8F98] px-2">
                <span>{data.totalGroups} grupos</span>
                <span className="text-[#464952]">·</span>
                <span>{data.totalEdges} arestas</span>
                <span className="text-[#464952]">·</span>
                <span>{data.totalBridges} pontes</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void fetchMap(groupBy)}
              disabled={isLoading}
              title="Recalcular mapa macro"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-white/[0.08] bg-[#16181D] text-[#8A8F98] hover:text-[#F7F8F8] transition disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#6E727B] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Main Split: Macro React Flow Canvas + Contextual Bridge Inspector */}
        <div className="flex-1 flex min-h-0">
          {/* Left: Macro Graph */}
          <div className="flex-1 relative min-w-0 bg-[#08090B]">
            {error && (
              <div className="absolute top-3 left-3 right-3 z-20 flex items-start gap-2 rounded-lg border border-[#E5484D]/35 bg-[#1B1012]/95 px-3 py-2 text-[12px] text-[#FCA5A5]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {isLoading && !data ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
                <Loader2 className="h-5 w-5 animate-spin text-[#2DD4BF]" />
                <span>Construindo topologia macro da arquitetura...</span>
              </div>
            ) : data && data.nodes.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
                <Layers className="h-6 w-6 text-[#52555E]" />
                <span>Nenhum grupo encontrado neste projeto.</span>
              </div>
            ) : (
              <ReactFlowProvider>
                <ReactFlow
                  key={`${data?.groupBy ?? 'init'}-${data?.totalGroups ?? 0}-${data?.totalEdges ?? 0}`}
                  nodes={flowNodes}
                  edges={flowEdges}
                  nodeTypes={NODE_TYPES}
                  colorMode={resolvedTheme}
                  fitView
                  fitViewOptions={{ padding: 0.28, maxZoom: 1.15 }}
                  minZoom={0.2}
                  maxZoom={1.6}
                  proOptions={{ hideAttribution: true }}
                  onNodeClick={(_e, node) => {
                    setSelectedNodeId(node.id);
                    setSelectedEdgeId(null);
                  }}
                  onEdgeClick={(_e, edge) => {
                    setSelectedEdgeId(edge.id);
                    setSelectedNodeId(null);
                  }}
                  onPaneClick={() => {
                    setSelectedEdgeId(null);
                    setSelectedNodeId(null);
                  }}
                >
                  <Background
                    variant={BackgroundVariant.Dots}
                    gap={20}
                    size={1}
                    color={resolvedTheme === 'light' ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.08)'}
                  />
                  <Controls
                    showInteractive={false}
                    className={
                      resolvedTheme === 'light'
                        ? '!bg-white !border-slate-200 !shadow-md [&>button]:!bg-white [&>button]:!border-slate-200 [&>button]:!text-slate-700 [&>button:hover]:!bg-slate-100'
                        : '!bg-[#141519] !border-white/[0.1] !shadow-lg [&>button]:!bg-[#141519] [&>button]:!border-white/[0.08] [&>button]:!text-[#B4B8C2] [&>button:hover]:!bg-white/[0.06]'
                    }
                  />
                  <MiniMap
                    pannable
                    zoomable
                    nodeColor={() => (resolvedTheme === 'light' ? '#CBD5E1' : '#2A2D36')}
                    maskColor={resolvedTheme === 'light' ? 'rgba(244,245,247,0.75)' : 'rgba(8,9,11,0.75)'}
                    className={
                      resolvedTheme === 'light'
                        ? '!bg-white !border !border-slate-200 !rounded-lg'
                        : '!bg-[#111216] !border !border-white/[0.08] !rounded-lg'
                    }
                  />
                </ReactFlow>
              </ReactFlowProvider>
            )}
          </div>

          {/* Right: Edge Bridges / Group Inspector */}
          <aside className="w-[380px] max-w-[42vw] shrink-0 border-l border-white/[0.08] bg-[#111216] flex flex-col min-h-0">
            {selectedEdge ? (
              <>
                <div className="p-3.5 border-b border-white/[0.07] shrink-0 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#5EEAD4]">
                      Pontes da Conexão
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedEdgeId(null)}
                      className="text-[11px] text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer"
                    >
                      Ver todas
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[#F7F8F8] flex-wrap">
                    <span className="truncate">{selectedEdge.sourceGroupId}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#2DD4BF] shrink-0" />
                    <span className="truncate">{selectedEdge.targetGroupId}</span>
                  </div>

                  <div className="text-[11px] text-[#8A8F98]">
                    {formatEdgeLabel(selectedEdge)}
                  </div>

                  {hasExistingNodes && (
                    <label className="flex items-center gap-2 text-[11px] text-[#9FA4B0] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={replaceCanvas}
                        onChange={(e) => setReplaceCanvas(e.target.checked)}
                        className="rounded border-white/20 bg-[#0B0C0F] accent-[#5E6AD2]"
                      />
                      <span>Substituir canvas atual ao abrir</span>
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenAllEdgeBridges(selectedEdge)}
                    className="w-full h-8 rounded-md bg-[#5E6AD2] hover:bg-[#6E7BF2] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>
                      Abrir todas as {selectedEdge.bridges.length}{' '}
                      {selectedEdge.bridges.length === 1 ? 'ponte' : 'pontes'} no Canvas
                    </span>
                  </button>
                </div>

                <ul className="flex-1 overflow-y-auto p-3 space-y-2">
                  {selectedEdge.bridges.map((bridge, idx) => (
                    <li
                      key={`${bridge.sourceMethodId}::${bridge.relativeLine}::${bridge.targetMethodId}::${idx}`}
                      className="rounded-lg border border-white/[0.07] bg-[#16181D] hover:border-white/[0.15] transition p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <BridgeKindBadge kind={bridge.kind} />
                        {bridge.detail && (
                          <span
                            className="font-mono text-[10.5px] text-[#C8CBD0] truncate max-w-[200px]"
                            title={bridge.detail}
                          >
                            {bridge.detail}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 font-mono text-[11px]">
                        <div className="text-[#E3E4E8] truncate" title={bridge.sourceMethodId}>
                          {bridge.sourceClassName}#{bridge.sourceMethodName}
                          <span className="text-[#6E727B]"> :L{bridge.relativeLine}</span>
                        </div>
                        <div className="flex items-center gap-1 text-[#5EEAD4] truncate" title={bridge.targetMethodId}>
                          <ArrowRight className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {bridge.targetClassName}#{bridge.targetMethodName}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenSingleBridge(bridge)}
                        className="w-full h-7 rounded-md border border-[#2DD4BF]/35 bg-[#2DD4BF]/10 hover:bg-[#2DD4BF]/20 text-[#5EEAD4] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <ArrowUpRight className="h-3 w-3" />
                        <span>Abrir ponte no Canvas de Métodos</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : selectedGroup ? (
              <>
                <div className="p-3.5 border-b border-white/[0.07] shrink-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#A8AEF9]">
                      Detalhes do Grupo
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedNodeId(null)}
                      className="text-[11px] text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer"
                    >
                      Ver conexões
                    </button>
                  </div>
                  <div className="text-[13px] font-semibold text-[#F7F8F8] break-all">
                    {selectedGroup.label}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#8A8F98]">
                    <span>{selectedGroup.typeCount} tipos</span>
                    <span>·</span>
                    <span>{selectedGroup.methodCount} métodos</span>
                    <span>·</span>
                    <span className="text-[#A8AEF9]">{selectedGroup.entryPointCount} entry points</span>
                    {selectedGroup.warningCount > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-[#F2CB7F]">{selectedGroup.warningCount} alertas</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-4">
                  {/* Top Entry Points of this group */}
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#6E727B] mb-2">
                      Entry Points principais
                    </div>
                    {selectedGroup.topEntryPoints.length === 0 ? (
                      <p className="text-[11.5px] text-[#6E727B]">
                        Nenhum entry point direto neste grupo.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {selectedGroup.topEntryPoints.map((ep) => (
                          <li key={ep.id}>
                            <button
                              type="button"
                              onClick={() => handleOpenGroupEntryPoint(ep)}
                              className="w-full text-left rounded-md border border-white/[0.07] bg-[#16181D] hover:border-[#5E6AD2]/50 hover:bg-[#1A1C23] px-2.5 py-2 transition cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] text-[#E3E4E8] truncate">
                                  {ep.className}#{ep.methodName}
                                </span>
                                <span className="text-[9.5px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/[0.05] text-[#A8AEF9] shrink-0">
                                  {ep.entryPointKind}
                                </span>
                              </div>
                              {ep.httpRoute && (
                                <div className="mt-0.5 font-mono text-[10.5px] text-[#5EEAD4] truncate">
                                  {ep.httpRoute}
                                </div>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Connections involving this group */}
                  {data && (
                    <div>
                      <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#6E727B] mb-2">
                        Integrações deste grupo
                      </div>
                      <ul className="space-y-1.5">
                        {data.edges
                          .filter(
                            (e) =>
                              e.sourceGroupId === selectedGroup.id ||
                              e.targetGroupId === selectedGroup.id,
                          )
                          .map((edge) => (
                            <li key={edge.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedEdgeId(edge.id);
                                  setSelectedNodeId(null);
                                }}
                                className="w-full text-left rounded-md border border-white/[0.07] bg-[#16181D] hover:border-[#2DD4BF]/40 px-2.5 py-2 transition cursor-pointer"
                              >
                                <div className="flex items-center gap-1 font-mono text-[11px] text-[#E3E4E8] truncate">
                                  <span className="truncate">{edge.sourceGroupId}</span>
                                  <ArrowRight className="h-3 w-3 text-[#2DD4BF] shrink-0" />
                                  <span className="truncate">{edge.targetGroupId}</span>
                                </div>
                                <div className="mt-0.5 text-[10.5px] text-[#8A8F98]">
                                  {formatEdgeLabel(edge)}
                                </div>
                              </button>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="p-3.5 border-b border-white/[0.07] shrink-0">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#8A8F98]">
                    Integrações Detectadas ({data?.edges.length ?? 0})
                  </div>
                  <p className="mt-1 text-[11px] text-[#6E727B]">
                    Selecione uma aresta no mapa ou na lista abaixo para inspecionar e abrir as pontes exatas no Canvas de Métodos.
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto p-3">
                  {!data || data.edges.length === 0 ? (
                    <div className="rounded-lg border border-white/[0.06] bg-[#15171C] p-4 text-center text-[11.5px] text-[#8A8F98]">
                      Nenhuma conexão inter-grupos detectada em{' '}
                      <span className="font-mono text-[#E3E4E8]">{data?.groupBy ?? 'service'}</span>.
                      {data?.groupBy === 'service' && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() => handleChangeGroupBy('module')}
                            className="text-[#5EEAD4] hover:underline cursor-pointer"
                          >
                            Alternar para visão por Módulos →
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-1.5">
                      {data.edges.map((edge) => {
                        const isCross =
                          edge.crossServiceHttpCount > 0 || edge.crossServiceBrokerCount > 0;
                        return (
                          <li key={edge.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedEdgeId(edge.id)}
                              className="w-full text-left rounded-lg border border-white/[0.07] bg-[#16181D] hover:border-[#2DD4BF]/45 hover:bg-[#1A1D24] px-3 py-2.5 transition cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 font-mono text-[11.5px] font-medium text-[#F7F8F8]">
                                <span className="truncate">{edge.sourceGroupId}</span>
                                <ArrowRight
                                  className={`h-3 w-3 shrink-0 ${
                                    isCross ? 'text-[#2DD4BF]' : 'text-[#7C86E8]'
                                  }`}
                                />
                                <span className="truncate">{edge.targetGroupId}</span>
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px]">
                                <span className={isCross ? 'text-[#5EEAD4]' : 'text-[#8A8F98]'}>
                                  {formatEdgeLabel(edge)}
                                </span>
                                <span className="text-[#6E727B]">Inspecionar →</span>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

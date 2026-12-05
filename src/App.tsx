import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  MarkerType,
  ReactFlowProvider,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import {
  fetchHealth,
  getMethodDetail,
  getProjectStatus,
  loadProject,
  reloadProject,
  searchMethods,
} from './api/client';
import {
  autoLayoutGraph,
  collectExclusiveDescendantIds,
  computeChildNodePosition,
  computeRootNodePosition,
} from './canvas/layout';
import { SpatialCanvas } from './canvas/SpatialCanvas';
import type { MethodFlowEdge, MethodFlowNode } from './canvas/types';
import { EntryPointsPanel } from './components/EntryPointsPanel';
import { MethodSearchModal } from './components/MethodSearchModal';
import { TopBar } from './components/TopBar';
import type {
  MethodDetailResponse,
  MethodSummaryDto,
  ProjectStatusResponse,
} from './types/api';
import { getRecentProjects, saveRecentProject } from './utils/recentProjects';

function buildEdge(
  sourceMethodId: string,
  relativeLine: number,
  targetMethodId: string,
): MethodFlowEdge {
  const edgeId = `${sourceMethodId}::line-${relativeLine}::${targetMethodId}`;
  return {
    id: edgeId,
    source: sourceMethodId,
    sourceHandle: `line-${relativeLine}`,
    target: targetMethodId,
    targetHandle: 'header',
    type: 'default',
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: '#818cf8',
      width: 18,
      height: 18,
    },
    style: {
      stroke: '#6366f1',
      strokeWidth: 2,
    },
    data: {
      relativeLine,
    },
  };
}

export function App() {
  const [apiOnline, setApiOnline] = useState(false);
  const [projectStatus, setProjectStatus] = useState<ProjectStatusResponse | null>(null);
  const [entryPoints, setEntryPoints] = useState<MethodSummaryDto[]>([]);
  const [projectPathInput, setProjectPathInput] = useState('');
  const [recentProjects, setRecentProjects] = useState<string[]>(() => getRecentProjects());

  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoadingProject, setIsLoadingProject] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [nodes, setNodes] = useState<MethodFlowNode[]>([]);
  const [edges, setEdges] = useState<MethodFlowEdge[]>([]);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [highlightedNodeId, setHighlightedNodeId] = useState<string | null>(null);
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<Set<string>>(() => new Set());
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredCallLine, setHoveredCallLine] = useState<{
    sourceId: string;
    relativeLine: number;
  } | null>(null);
  const [loadingCallId, setLoadingCallId] = useState<string | null>(null);
  const [layoutNonce, setLayoutNonce] = useState(0);

  const nodesRef = useRef<MethodFlowNode[]>(nodes);
  nodesRef.current = nodes;

  const edgesRef = useRef<MethodFlowEdge[]>(edges);
  edgesRef.current = edges;

  const highlightTimerRef = useRef<number | null>(null);

  const pulseNodeHighlight = useCallback((nodeId: string) => {
    setHighlightedNodeId(nodeId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedNodeId((current) => (current === nodeId ? null : current));
    }, 1800);
  }, []);

  const onNodesChange: OnNodesChange<MethodFlowNode> = useCallback((changes) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  const onEdgesChange: OnEdgesChange<MethodFlowEdge> = useCallback((changes) => {
    setEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  const handleToggleCollapse = useCallback((methodId: string) => {
    setCollapsedNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(methodId)) {
        next.delete(methodId);
      } else {
        next.add(methodId);
      }
      return next;
    });
  }, []);

  const handleCloseNode = useCallback((methodId: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== methodId));
    setEdges((prev) => prev.filter((e) => e.source !== methodId && e.target !== methodId));
    setCollapsedNodeIds((prev) => {
      if (!prev.has(methodId)) {
        return prev;
      }
      const next = new Set(prev);
      next.delete(methodId);
      return next;
    });
  }, []);

  const handleCloseSubtree = useCallback((rootMethodId: string) => {
    const descendantIds = collectExclusiveDescendantIds(rootMethodId, edgesRef.current);
    if (descendantIds.size === 0) {
      return;
    }
    setNodes((prev) => prev.filter((n) => !descendantIds.has(n.id)));
    setEdges((prev) =>
      prev.filter(
        (e) =>
          !descendantIds.has(e.source) &&
          !descendantIds.has(e.target) &&
          !(e.source === rootMethodId && descendantIds.has(e.target)),
      ),
    );
    setCollapsedNodeIds((prev) => {
      const next = new Set(prev);
      for (const id of descendantIds) {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const handleHoverCallLine = useCallback((sourceId: string, relativeLine: number | null) => {
    if (relativeLine === null) {
      setHoveredCallLine(null);
    } else {
      setHoveredCallLine({ sourceId, relativeLine });
    }
  }, []);

  const createFlowNode = useCallback(
    (
      method: MethodDetailResponse,
      position: { x: number; y: number },
      handlers: {
        onExpandTarget: (
          sourceMethodId: string,
          relativeLine: number,
          targetMethodId: string,
          callId: string,
        ) => void;
        onExpandMultipleTargets: (
          sourceMethodId: string,
          relativeLine: number,
          targetMethodIds: string[],
          callId: string,
        ) => void;
      },
    ): MethodFlowNode => ({
      id: method.id,
      type: 'methodNode',
      position,
      data: {
        method,
        isHighlighted: false,
        isCollapsed: false,
        hasChildNodes: false,
        expandedTargetIds: [],
        loadingCallId: null,
        onExpandTarget: handlers.onExpandTarget,
        onExpandMultipleTargets: handlers.onExpandMultipleTargets,
        onToggleCollapse: handleToggleCollapse,
        onCloseNode: handleCloseNode,
        onCloseSubtree: handleCloseSubtree,
        onHoverNode: setHoveredNodeId,
        onHoverCallLine: handleHoverCallLine,
      },
    }),
    [handleToggleCollapse, handleCloseNode, handleCloseSubtree, handleHoverCallLine],
  );

  const expandTargetRef = useRef<
    (sourceMethodId: string, relativeLine: number, targetMethodId: string, callId: string) => void
  >(() => {});
  const expandMultipleRef = useRef<
    (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodIds: string[],
      callId: string,
    ) => void
  >(() => {});

  const handleExpandTarget = useCallback(
    async (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodId: string,
      callId: string,
    ) => {
      setBannerError(null);

      const nextEdge = buildEdge(sourceMethodId, relativeLine, targetMethodId);
      setEdges((prev) => (prev.some((e) => e.id === nextEdge.id) ? prev : [...prev, nextEdge]));

      const existingNode = nodesRef.current.find((n) => n.id === targetMethodId);
      if (existingNode) {
        pulseNodeHighlight(targetMethodId);
        setFocusNodeId(targetMethodId);
        return;
      }

      const loadingKey = `${sourceMethodId}::${callId}`;
      setLoadingCallId(loadingKey);
      try {
        const detail = await getMethodDetail(targetMethodId);
        setNodes((prev) => {
          if (prev.some((n) => n.id === detail.id)) {
            return prev;
          }
          const parentNode = prev.find((n) => n.id === sourceMethodId);
          const position = parentNode
            ? computeChildNodePosition(parentNode, relativeLine, detail, prev)
            : computeRootNodePosition(prev);

          const newNode = createFlowNode(detail, position, {
            onExpandTarget: (src, line, tgt, cid) => expandTargetRef.current(src, line, tgt, cid),
            onExpandMultipleTargets: (src, line, tgts, cid) =>
              expandMultipleRef.current(src, line, tgts, cid),
          });
          return [...prev, newNode];
        });
        pulseNodeHighlight(detail.id);
        setFocusNodeId(detail.id);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao abrir método chamado');
      } finally {
        setLoadingCallId((current) => (current === loadingKey ? null : current));
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  const handleExpandMultipleTargets = useCallback(
    async (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodIds: string[],
      callId: string,
    ) => {
      setBannerError(null);
      const loadingKey = `${sourceMethodId}::${callId}`;
      setLoadingCallId(loadingKey);

      try {
        const toFetch = targetMethodIds.filter(
          (id) => !nodesRef.current.some((n) => n.id === id),
        );
        const fetchedDetails = await Promise.all(toFetch.map((id) => getMethodDetail(id)));

        setEdges((prev) => {
          const next = [...prev];
          for (const targetId of targetMethodIds) {
            const edge = buildEdge(sourceMethodId, relativeLine, targetId);
            if (!next.some((e) => e.id === edge.id)) {
              next.push(edge);
            }
          }
          return next;
        });

        if (fetchedDetails.length > 0) {
          setNodes((prev) => {
            const next = [...prev];
            const parentNode = next.find((n) => n.id === sourceMethodId);
            for (const detail of fetchedDetails) {
              if (next.some((n) => n.id === detail.id)) {
                continue;
              }
              const position = parentNode
                ? computeChildNodePosition(parentNode, relativeLine, detail, next)
                : computeRootNodePosition(next);

              next.push(
                createFlowNode(detail, position, {
                  onExpandTarget: (src, line, tgt, cid) =>
                    expandTargetRef.current(src, line, tgt, cid),
                  onExpandMultipleTargets: (src, line, tgts, cid) =>
                    expandMultipleRef.current(src, line, tgts, cid),
                }),
              );
            }
            return next;
          });
        }

        const firstId = targetMethodIds[0];
        if (firstId) {
          pulseNodeHighlight(firstId);
          setFocusNodeId(firstId);
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao abrir implementações');
      } finally {
        setLoadingCallId((current) => (current === loadingKey ? null : current));
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  expandTargetRef.current = (src, line, tgt, cid) => {
    void handleExpandTarget(src, line, tgt, cid);
  };
  expandMultipleRef.current = (src, line, tgts, cid) => {
    void handleExpandMultipleTargets(src, line, tgts, cid);
  };

  const handleOpenRootMethod = useCallback(
    async (method: MethodSummaryDto) => {
      setBannerError(null);
      const existing = nodesRef.current.find((n) => n.id === method.id);
      if (existing) {
        pulseNodeHighlight(method.id);
        setFocusNodeId(method.id);
        return;
      }

      try {
        const detail = await getMethodDetail(method.id);
        setNodes((prev) => {
          if (prev.some((n) => n.id === detail.id)) {
            return prev;
          }
          const position = computeRootNodePosition(prev);
          const newNode = createFlowNode(detail, position, {
            onExpandTarget: (src, line, tgt, cid) => expandTargetRef.current(src, line, tgt, cid),
            onExpandMultipleTargets: (src, line, tgts, cid) =>
              expandMultipleRef.current(src, line, tgts, cid),
          });
          return [...prev, newNode];
        });
        pulseNodeHighlight(detail.id);
        setFocusNodeId(detail.id);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao abrir método');
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  const hydrateFromBackend = useCallback(async () => {
    setIsInitializing(true);
    setBannerError(null);
    try {
      await fetchHealth();
      setApiOnline(true);

      const status = await getProjectStatus();
      setProjectStatus(status);
      if (status.loaded && status.projectPath) {
        setProjectPathInput(status.projectPath);
        const epResponse = await searchMethods({ onlyEntryPoints: true, limit: 100 });
        setEntryPoints(epResponse.methods);
      } else {
        setEntryPoints([]);
      }
    } catch (err) {
      setApiOnline(false);
      setBannerError(
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar ao methodmesh-api em http://localhost:8080',
      );
    } finally {
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    void hydrateFromBackend();
  }, [hydrateFromBackend]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (!projectStatus?.loaded) {
          return;
        }
        event.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [projectStatus?.loaded]);

  const handleLoadProject = async (path: string) => {
    setIsLoadingProject(true);
    setBannerError(null);
    try {
      const result = await loadProject(path);
      setApiOnline(true);
      setProjectStatus({
        loaded: true,
        projectName: result.projectName,
        projectPath: result.projectPath,
        sourceRoots: result.sourceRoots,
        indexedAt: result.indexedAt,
        stats: result.stats,
      });
      setEntryPoints(result.entryPoints);
      setProjectPathInput(result.projectPath);
      setRecentProjects(saveRecentProject(result.projectPath));
      setNodes([]);
      setEdges([]);
      setCollapsedNodeIds(new Set());
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Erro ao carregar projeto');
    } finally {
      setIsLoadingProject(false);
    }
  };

  const handleReloadProject = async () => {
    setIsReloading(true);
    setBannerError(null);
    try {
      const result = await reloadProject();
      setProjectStatus({
        loaded: true,
        projectName: result.projectName,
        projectPath: result.projectPath,
        sourceRoots: result.sourceRoots,
        indexedAt: result.indexedAt,
        stats: result.stats,
      });
      setEntryPoints(result.entryPoints);

      const openIds = nodesRef.current.map((n) => n.id);
      if (openIds.length > 0) {
        const refreshedEntries = await Promise.all(
          openIds.map(async (id) => {
            try {
              return await getMethodDetail(id);
            } catch {
              return null;
            }
          }),
        );
        const refreshedMap = new Map(
          refreshedEntries
            .filter((m): m is MethodDetailResponse => m !== null)
            .map((m) => [m.id, m]),
        );

        setNodes((prev) =>
          prev
            .filter((n) => refreshedMap.has(n.id))
            .map((n) => ({
              ...n,
              data: {
                ...n.data,
                method: refreshedMap.get(n.id)!,
              },
            })),
        );
        setEdges((prev) =>
          prev.filter((e) => refreshedMap.has(e.source) && refreshedMap.has(e.target)),
        );
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Erro ao recarregar índice');
    } finally {
      setIsReloading(false);
    }
  };

  const handleAutoLayout = useCallback(() => {
    setNodes((prev) => autoLayoutGraph(prev, edgesRef.current));
    setLayoutNonce((n) => n + 1);
  }, []);

  const handleClearCanvas = useCallback(() => {
    setNodes([]);
    setEdges([]);
    setCollapsedNodeIds(new Set());
    setHighlightedNodeId(null);
    setHoveredNodeId(null);
    setHoveredCallLine(null);
    setFocusNodeId(null);
  }, []);

  // Derive live visual state on nodes and edges
  const openNodeIds = useMemo(() => nodes.map((n) => n.id), [nodes]);
  const nodeIdsWithChildren = useMemo(() => {
    const set = new Set<string>();
    for (const edge of edges) {
      if (edge.source !== edge.target) {
        set.add(edge.source);
      }
    }
    return set;
  }, [edges]);

  const decoratedNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          isHighlighted: node.id === highlightedNodeId,
          isCollapsed: collapsedNodeIds.has(node.id),
          hasChildNodes: nodeIdsWithChildren.has(node.id),
          expandedTargetIds: openNodeIds,
          loadingCallId,
        },
      })),
    [nodes, highlightedNodeId, collapsedNodeIds, nodeIdsWithChildren, openNodeIds, loadingCallId],
  );

  const decoratedEdges = useMemo(() => {
    const hasHoverContext = hoveredCallLine !== null || hoveredNodeId !== null;
    if (!hasHoverContext) {
      return edges;
    }

    return edges.map((edge) => {
      const matchesCallLine =
        hoveredCallLine !== null &&
        edge.source === hoveredCallLine.sourceId &&
        edge.sourceHandle === `line-${hoveredCallLine.relativeLine}`;

      const matchesNode =
        hoveredCallLine === null &&
        hoveredNodeId !== null &&
        (edge.source === hoveredNodeId || edge.target === hoveredNodeId);

      const isActive = matchesCallLine || matchesNode;
      const strokeColor = matchesCallLine ? '#34d399' : isActive ? '#818cf8' : '#334155';

      return {
        ...edge,
        animated: isActive,
        zIndex: isActive ? 20 : 0,
        style: {
          ...edge.style,
          stroke: strokeColor,
          strokeWidth: isActive ? 2.75 : 1.5,
          opacity: isActive ? 1 : 0.35,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: isActive ? 20 : 16,
          height: isActive ? 20 : 16,
        },
      };
    });
  }, [edges, hoveredNodeId, hoveredCallLine]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-950 text-slate-100">
      <TopBar
        projectStatus={projectStatus}
        projectPathInput={projectPathInput}
        onProjectPathChange={setProjectPathInput}
        recentProjects={recentProjects}
        isLoadingProject={isLoadingProject}
        isReloading={isReloading}
        apiOnline={apiOnline}
        onLoadProject={(path) => void handleLoadProject(path)}
        onReloadProject={() => void handleReloadProject()}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      {bannerError && (
        <div className="shrink-0 border-b border-rose-500/30 bg-rose-950/70 px-4 py-2 text-xs text-rose-200 flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span className="truncate">{bannerError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!apiOnline && (
              <button
                type="button"
                onClick={() => void hydrateFromBackend()}
                className="rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium hover:bg-rose-500/30 cursor-pointer"
              >
                Tentar novamente
              </button>
            )}
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="rounded p-0.5 hover:bg-rose-500/20 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col min-h-0 relative">
        {isInitializing ? (
          <div className="flex-1 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            Conectando ao methodmesh-api...
          </div>
        ) : decoratedNodes.length > 0 ? (
          <ReactFlowProvider>
            <SpatialCanvas
              nodes={decoratedNodes}
              edges={decoratedEdges}
              focusNodeId={focusNodeId}
              layoutNonce={layoutNonce}
              onFocusHandled={() => setFocusNodeId(null)}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onOpenSearch={() => setIsSearchOpen(true)}
              onAutoLayout={handleAutoLayout}
              onClearCanvas={handleClearCanvas}
            />
          </ReactFlowProvider>
        ) : (
          <EntryPointsPanel
            projectStatus={projectStatus}
            entryPoints={entryPoints}
            onSelectMethod={(method) => void handleOpenRootMethod(method)}
            onOpenSearch={() => setIsSearchOpen(true)}
          />
        )}
      </main>

      <MethodSearchModal
        isOpen={isSearchOpen}
        entryPointCount={projectStatus?.stats?.entryPointCount ?? entryPoints.length}
        onClose={() => setIsSearchOpen(false)}
        onSelectMethod={(method) => void handleOpenRootMethod(method)}
      />
    </div>
  );
}

export default App;

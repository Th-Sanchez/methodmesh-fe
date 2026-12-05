import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  MarkerType,
  ReactFlowProvider,
  type NodeChange,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { AlertCircle, Bug, GitCompare, Loader2, X } from 'lucide-react';
import {
  expandMethodGraph,
  fetchHealth,
  getMethodDetail,
  getProjectEventsUrl,
  getProjectStatus,
  loadProject,
  locateMethod,
  reloadProject,
  searchMethods,
} from './api/client';
import { buildGroupBackdropNodes } from './canvas/grouping';
import {
  autoLayoutGraph,
  collectExclusiveDescendantIds,
  computeCallerNodePosition,
  computeChildNodePosition,
  computeRootNodePosition,
} from './canvas/layout';
import { SpatialCanvas } from './canvas/SpatialCanvas';
import type {
  CanvasFlowNode,
  MethodFlowEdge,
  MethodFlowNode,
  NodeDiffInfo,
  NodeTraceInfo,
  NoteFlowNode,
} from './canvas/types';
import { EntryPointsPanel } from './components/EntryPointsPanel';
import { ExportFlowModal } from './components/ExportFlowModal';
import { GitDiffModal } from './components/GitDiffModal';
import { LeftSidebar } from './components/LeftSidebar';
import { MethodSearchModal } from './components/MethodSearchModal';
import { PathFinderModal } from './components/PathFinderModal';
import { StacktraceModal } from './components/StacktraceModal';
import { TopBar } from './components/TopBar';
import { TypeInspectorModal } from './components/TypeInspectorModal';
import type {
  GitDiffResponse,
  MethodDetailResponse,
  MethodPathsResponse,
  MethodSummaryDto,
  ProjectReloadEventDto,
  ProjectStatusResponse,
  StacktraceResolveResponse,
} from './types/api';
import {
  type CanvasSnapshot,
  type GroupByMode,
  type NoteTone,
  type PersistedNote,
  type SavedFlow,
  deleteSavedFlow,
  loadAutoSavedCanvas,
  loadSavedFlows,
  saveAutoSavedCanvas,
  upsertSavedFlow,
} from './utils/canvasStorage';
import {
  type IdePreference,
  buildIdeFileUrl,
  getIdePreference,
  saveIdePreference,
} from './utils/ideLinks';
import { getRecentProjects, saveRecentProject } from './utils/recentProjects';

declare global {
  interface Window {
    __methodMeshIdeOpenFile?: (filePath: string, line: number) => void;
    __methodMeshOpenAt?: (filePath: string, line: number) => void;
  }
}

function buildEdge(
  sourceMethodId: string,
  relativeLine: number,
  targetMethodId: string,
  options: { isStacktrace?: boolean; isAsyncEvent?: boolean } = {},
): MethodFlowEdge {
  const { isStacktrace = false, isAsyncEvent = false } = options;
  const edgeId = `${sourceMethodId}::line-${relativeLine}::${targetMethodId}`;
  const defaultColor = isStacktrace ? '#A83B40' : isAsyncEvent ? '#8867C6' : '#3A3D45';
  const markerColor = isStacktrace ? '#C9474D' : isAsyncEvent ? '#9D7CD8' : '#4A4D56';

  return {
    id: edgeId,
    source: sourceMethodId,
    sourceHandle: `line-${relativeLine}`,
    target: targetMethodId,
    targetHandle: 'header',
    type: 'default',
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: markerColor,
      width: 15,
      height: 15,
    },
    style: {
      stroke: defaultColor,
      strokeWidth: isStacktrace ? 1.75 : 1.5,
      strokeDasharray: isAsyncEvent ? '5 4' : undefined,
    },
    data: {
      relativeLine,
      isStacktrace,
      isAsyncEvent,
    },
  };
}

function findCallerCallMatches(
  caller: MethodDetailResponse,
  targetMethodId: string,
): Array<{ relativeLine: number; isAsyncEvent: boolean }> {
  const byLine = new Map<number, boolean>();
  for (const call of caller.outgoingCalls) {
    if (!call.isProjectCode) {
      continue;
    }
    const matchesTarget =
      call.targetMethodId === targetMethodId ||
      call.resolvedTargets.some((t) => t.methodId === targetMethodId);
    if (matchesTarget) {
      const isEvent = call.resolutionKind === 'EVENT_LISTENER';
      byLine.set(call.relativeLine, (byLine.get(call.relativeLine) ?? false) || isEvent);
    }
  }
  if (byLine.size === 0) {
    return [{ relativeLine: 1, isAsyncEvent: false }];
  }
  return [...byLine.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([relativeLine, isAsyncEvent]) => ({ relativeLine, isAsyncEvent }));
}

export function App() {
  const [apiOnline, setApiOnline] = useState(false);
  const [projectStatus, setProjectStatus] = useState<ProjectStatusResponse | null>(null);
  const [entryPoints, setEntryPoints] = useState<MethodSummaryDto[]>([]);
  const [projectPathInput, setProjectPathInput] = useState('');
  const [recentProjects, setRecentProjects] = useState<string[]>(() => getRecentProjects());
  const [idePreference, setIdePreference] = useState<IdePreference>(() => getIdePreference());

  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoadingProject, setIsLoadingProject] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isStacktraceOpen, setIsStacktraceOpen] = useState(false);
  const [isPathFinderOpen, setIsPathFinderOpen] = useState(false);
  const [isGitDiffOpen, setIsGitDiffOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [inspectedTypeFqn, setInspectedTypeFqn] = useState<string | null>(null);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const [nodes, setNodes] = useState<MethodFlowNode[]>([]);
  const [noteNodes, setNoteNodes] = useState<NoteFlowNode[]>([]);
  const [groupBy, setGroupBy] = useState<GroupByMode>('none');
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
  const [loadingCallerId, setLoadingCallerId] = useState<string | null>(null);
  const [expandingNodeId, setExpandingNodeId] = useState<string | null>(null);
  const [fitViewNonce, setFitViewNonce] = useState(0);

  const [savedFlows, setSavedFlows] = useState<SavedFlow[]>([]);
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null);

  const [traceInfoByNodeId, setTraceInfoByNodeId] = useState<Record<string, NodeTraceInfo>>({});
  const [activeTraceSummary, setActiveTraceSummary] = useState<{
    exceptionHeader: string | null;
    matchedCount: number;
    totalFrames: number;
  } | null>(null);
  const [diffInfoByNodeId, setDiffInfoByNodeId] = useState<Record<string, NodeDiffInfo>>({});
  const [activeDiffSummary, setActiveDiffSummary] = useState<{
    baseRef: string;
    currentBranch: string | null;
    changedMethodCount: number;
    changedFileCount: number;
  } | null>(null);

  const nodesRef = useRef<MethodFlowNode[]>(nodes);
  nodesRef.current = nodes;

  const noteNodesRef = useRef<NoteFlowNode[]>(noteNodes);
  noteNodesRef.current = noteNodes;

  const edgesRef = useRef<MethodFlowEdge[]>(edges);
  edgesRef.current = edges;

  const projectStatusRef = useRef<ProjectStatusResponse | null>(projectStatus);
  projectStatusRef.current = projectStatus;

  const idePreferenceRef = useRef<IdePreference>(idePreference);
  idePreferenceRef.current = idePreference;

  const isHydratingCanvasRef = useRef(false);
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

  const handleChangeNoteText = useCallback((noteId: string, text: string) => {
    setNoteNodes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, data: { ...n.data, text } } : n)),
    );
  }, []);

  const handleCycleNoteTone = useCallback((noteId: string) => {
    const order: NoteTone[] = ['neutral', 'indigo', 'amber'];
    setNoteNodes((prev) =>
      prev.map((n) => {
        if (n.id !== noteId) {
          return n;
        }
        const nextTone = order[(order.indexOf(n.data.tone) + 1) % order.length];
        return { ...n, data: { ...n.data, tone: nextTone } };
      }),
    );
  }, []);

  const handleDeleteNote = useCallback((noteId: string) => {
    setNoteNodes((prev) => prev.filter((n) => n.id !== noteId));
  }, []);

  const createNoteFlowNode = useCallback(
    (persisted: PersistedNote): NoteFlowNode => ({
      id: persisted.id,
      type: 'noteNode',
      position: persisted.position,
      data: {
        text: persisted.text,
        tone: persisted.tone,
        onChangeText: handleChangeNoteText,
        onCycleTone: handleCycleNoteTone,
        onDelete: handleDeleteNote,
      },
    }),
    [handleChangeNoteText, handleCycleNoteTone, handleDeleteNote],
  );

  const handleAddNote = useCallback(() => {
    const existing = nodesRef.current;
    const minX = existing.length > 0 ? Math.min(...existing.map((n) => n.position.x)) : 80;
    const minY = existing.length > 0 ? Math.min(...existing.map((n) => n.position.y)) : 80;
    const offset = noteNodesRef.current.length * 28;
    const note: PersistedNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: '',
      tone: 'amber',
      position: { x: Math.round(minX + offset), y: Math.round(Math.max(20, minY - 170) + offset) },
    };
    setNoteNodes((prev) => [...prev, createNoteFlowNode(note)]);
    setFocusNodeId(note.id);
  }, [createNoteFlowNode]);

  const handleCycleGroupBy = useCallback(() => {
    setGroupBy((prev) => (prev === 'none' ? 'module' : prev === 'module' ? 'package' : 'none'));
  }, []);

  const onNodesChange: OnNodesChange<CanvasFlowNode> = useCallback((changes) => {
    const methodIds = new Set(nodesRef.current.map((n) => n.id));
    const noteIds = new Set(noteNodesRef.current.map((n) => n.id));

    const methodChanges: NodeChange<MethodFlowNode>[] = [];
    const noteChanges: NodeChange<NoteFlowNode>[] = [];

    for (const change of changes) {
      if (!('id' in change)) {
        continue;
      }
      if (methodIds.has(change.id)) {
        methodChanges.push(change as NodeChange<MethodFlowNode>);
      } else if (noteIds.has(change.id)) {
        noteChanges.push(change as NodeChange<NoteFlowNode>);
      }
    }

    if (methodChanges.length > 0) {
      setNodes((nds) => applyNodeChanges(methodChanges, nds));
    }
    if (noteChanges.length > 0) {
      setNoteNodes((nds) => applyNodeChanges(noteChanges, nds));
    }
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
    setTraceInfoByNodeId((prev) => {
      if (!(methodId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[methodId];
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

  const handleOpenInIde = useCallback((filePath: string, line: number) => {
    if (typeof window.__methodMeshIdeOpenFile === 'function') {
      window.__methodMeshIdeOpenFile(filePath, line);
      return;
    }
    const projectPath = projectStatusRef.current?.projectPath;
    if (!projectPath) {
      return;
    }
    const url = buildIdeFileUrl(idePreferenceRef.current, projectPath, filePath, line);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }, []);

  const handleToggleIdePreference = useCallback(() => {
    setIdePreference((prev) => {
      const next: IdePreference = prev === 'idea' ? 'vscode' : 'idea';
      saveIdePreference(next);
      return next;
    });
  }, []);

  const expandTargetRef = useRef<
    (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodId: string,
      callId: string,
      isAsyncEvent?: boolean,
    ) => void
  >(() => {});
  const expandMultipleRef = useRef<
    (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodIds: string[],
      callId: string,
      isAsyncEvent?: boolean,
    ) => void
  >(() => {});
  const expandCallerRef = useRef<(targetMethodId: string, callerMethodId: string) => void>(
    () => {},
  );
  const expandAllCallersRef = useRef<(targetMethodId: string, callerMethodIds: string[]) => void>(
    () => {},
  );
  const autoExpandRef = useRef<(methodId: string, maxDepth: number) => void>(() => {});

  const createFlowNode = useCallback(
    (method: MethodDetailResponse, position: { x: number; y: number }): MethodFlowNode => ({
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
        loadingCallerId: null,
        isExpandingSubgraph: false,
        idePreference: idePreferenceRef.current,
        traceInfo: null,
        diffInfo: null,
        extraSourceHandleLines: [],
        onExpandTarget: (src, line, tgt, cid, isAsyncEvent) =>
          expandTargetRef.current(src, line, tgt, cid, isAsyncEvent),
        onExpandMultipleTargets: (src, line, tgts, cid, isAsyncEvent) =>
          expandMultipleRef.current(src, line, tgts, cid, isAsyncEvent),
        onExpandCaller: (tgt, caller) => expandCallerRef.current(tgt, caller),
        onExpandAllCallers: (tgt, callers) => expandAllCallersRef.current(tgt, callers),
        onAutoExpand: (mid, depth) => autoExpandRef.current(mid, depth),
        onInspectType: (fqn) => setInspectedTypeFqn(fqn),
        onOpenInIde: handleOpenInIde,
        onToggleCollapse: handleToggleCollapse,
        onCloseNode: handleCloseNode,
        onCloseSubtree: handleCloseSubtree,
        onHoverNode: setHoveredNodeId,
        onHoverCallLine: handleHoverCallLine,
      },
    }),
    [handleOpenInIde, handleToggleCollapse, handleCloseNode, handleCloseSubtree, handleHoverCallLine],
  );

  const handleExpandTarget = useCallback(
    async (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodId: string,
      callId: string,
      isAsyncEvent = false,
    ) => {
      setBannerError(null);

      const nextEdge = buildEdge(sourceMethodId, relativeLine, targetMethodId, { isAsyncEvent });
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

          return [...prev, createFlowNode(detail, position)];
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
      isAsyncEvent = false,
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
            const edge = buildEdge(sourceMethodId, relativeLine, targetId, { isAsyncEvent });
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

              next.push(createFlowNode(detail, position));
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

  const handleExpandCaller = useCallback(
    async (targetMethodId: string, callerMethodId: string) => {
      setBannerError(null);
      setLoadingCallerId(targetMethodId);

      try {
        const existingCaller = nodesRef.current.find((n) => n.id === callerMethodId);
        const callerDetail = existingCaller
          ? existingCaller.data.method
          : await getMethodDetail(callerMethodId);

        const callMatches = findCallerCallMatches(callerDetail, targetMethodId);

        setEdges((prev) => {
          const next = [...prev];
          for (const match of callMatches) {
            const edge = buildEdge(callerDetail.id, match.relativeLine, targetMethodId, {
              isAsyncEvent: match.isAsyncEvent,
            });
            if (!next.some((e) => e.id === edge.id)) {
              next.push(edge);
            }
          }
          return next;
        });

        if (!existingCaller) {
          setNodes((prev) => {
            if (prev.some((n) => n.id === callerDetail.id)) {
              return prev;
            }
            const targetNode = prev.find((n) => n.id === targetMethodId);
            const position = targetNode
              ? computeCallerNodePosition(targetNode, callerDetail, prev)
              : computeRootNodePosition(prev);
            return [...prev, createFlowNode(callerDetail, position)];
          });
        }

        pulseNodeHighlight(callerDetail.id);
        setFocusNodeId(callerDetail.id);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao abrir método chamador');
      } finally {
        setLoadingCallerId((current) => (current === targetMethodId ? null : current));
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  const handleExpandAllCallers = useCallback(
    async (targetMethodId: string, callerMethodIds: string[]) => {
      if (callerMethodIds.length === 0) {
        return;
      }
      setBannerError(null);
      setLoadingCallerId(targetMethodId);

      try {
        const existingById = new Map(nodesRef.current.map((n) => [n.id, n.data.method]));
        const toFetch = callerMethodIds.filter((id) => !existingById.has(id));
        const fetched = await Promise.all(toFetch.map((id) => getMethodDetail(id)));
        const allCallerDetails: MethodDetailResponse[] = [
          ...callerMethodIds
            .map((id) => existingById.get(id))
            .filter((m): m is MethodDetailResponse => m !== undefined),
          ...fetched,
        ];

        setEdges((prev) => {
          const next = [...prev];
          for (const caller of allCallerDetails) {
            const matches = findCallerCallMatches(caller, targetMethodId);
            for (const match of matches) {
              const edge = buildEdge(caller.id, match.relativeLine, targetMethodId, {
                isAsyncEvent: match.isAsyncEvent,
              });
              if (!next.some((e) => e.id === edge.id)) {
                next.push(edge);
              }
            }
          }
          return next;
        });

        if (fetched.length > 0) {
          setNodes((prev) => {
            const next = [...prev];
            const targetNode = next.find((n) => n.id === targetMethodId);
            for (const caller of fetched) {
              if (next.some((n) => n.id === caller.id)) {
                continue;
              }
              const position = targetNode
                ? computeCallerNodePosition(targetNode, caller, next)
                : computeRootNodePosition(next);
              next.push(createFlowNode(caller, position));
            }
            return next;
          });
        }

        const firstId = callerMethodIds[0];
        if (firstId) {
          pulseNodeHighlight(firstId);
          setFitViewNonce((n) => n + 1);
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao abrir chamadores');
      } finally {
        setLoadingCallerId((current) => (current === targetMethodId ? null : current));
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  const handleAutoExpand = useCallback(
    async (methodId: string, maxDepth: number) => {
      setBannerError(null);
      setBannerNotice(null);
      setExpandingNodeId(methodId);

      try {
        const response = await expandMethodGraph(methodId, maxDepth, 30);

        const nextEdges = [...edgesRef.current];
        for (const dto of response.edges) {
          const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
            isAsyncEvent: Boolean(dto.isAsyncEvent),
          });
          if (!nextEdges.some((e) => e.id === edge.id)) {
            nextEdges.push(edge);
          }
        }

        const nextNodes = [...nodesRef.current];
        for (const detail of response.methods) {
          if (!nextNodes.some((n) => n.id === detail.id)) {
            nextNodes.push(createFlowNode(detail, computeRootNodePosition(nextNodes)));
          }
        }

        const laidOutNodes = autoLayoutGraph(nextNodes, nextEdges);
        setNodes(laidOutNodes);
        setEdges(nextEdges);
        setFitViewNonce((n) => n + 1);
        pulseNodeHighlight(methodId);

        if (response.truncated) {
          setBannerNotice(
            `Auto-expansão limitada a ${response.methods.length} nós para manter o canvas legível.`,
          );
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao expandir fluxo');
      } finally {
        setExpandingNodeId((current) => (current === methodId ? null : current));
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  expandTargetRef.current = (src, line, tgt, cid, isAsyncEvent) => {
    void handleExpandTarget(src, line, tgt, cid, isAsyncEvent);
  };
  expandMultipleRef.current = (src, line, tgts, cid, isAsyncEvent) => {
    void handleExpandMultipleTargets(src, line, tgts, cid, isAsyncEvent);
  };
  expandCallerRef.current = (tgt, caller) => {
    void handleExpandCaller(tgt, caller);
  };
  expandAllCallersRef.current = (tgt, callers) => {
    void handleExpandAllCallers(tgt, callers);
  };
  autoExpandRef.current = (mid, depth) => {
    void handleAutoExpand(mid, depth);
  };

  const restoreCanvasSnapshot = useCallback(
    async (snapshot: CanvasSnapshot | null) => {
      if (!snapshot || (snapshot.nodes.length === 0 && (snapshot.notes?.length ?? 0) === 0)) {
        setNodes([]);
        setNoteNodes([]);
        setEdges([]);
        setCollapsedNodeIds(new Set());
        setGroupBy('none');
        return;
      }

      isHydratingCanvasRef.current = true;
      try {
        const fetched = await Promise.all(
          snapshot.nodes.map(async (persisted) => {
            try {
              const detail = await getMethodDetail(persisted.id);
              return { detail, position: persisted.position };
            } catch {
              return null;
            }
          }),
        );

        const validEntries = fetched.filter(
          (entry): entry is { detail: MethodDetailResponse; position: { x: number; y: number } } =>
            entry !== null,
        );
        const validIds = new Set(validEntries.map((e) => e.detail.id));

        const restoredNodes = validEntries.map((entry) =>
          createFlowNode(entry.detail, entry.position),
        );
        const restoredEdges: MethodFlowEdge[] = [];
        for (const pe of snapshot.edges) {
          if (!validIds.has(pe.source) || !validIds.has(pe.target)) {
            continue;
          }
          const edge = buildEdge(pe.source, pe.relativeLine, pe.target, {
            isStacktrace: Boolean(pe.isStacktrace),
            isAsyncEvent: Boolean(pe.isAsyncEvent),
          });
          if (!restoredEdges.some((e) => e.id === edge.id)) {
            restoredEdges.push(edge);
          }
        }

        const restoredCollapsed = new Set(
          snapshot.collapsedNodeIds.filter((id) => validIds.has(id)),
        );
        const restoredNotes = (snapshot.notes ?? []).map((n) => createNoteFlowNode(n));

        setNodes(restoredNodes);
        setNoteNodes(restoredNotes);
        setEdges(restoredEdges);
        setCollapsedNodeIds(restoredCollapsed);
        setGroupBy(snapshot.groupBy ?? 'none');
        setTraceInfoByNodeId({});
        setActiveTraceSummary(null);
        setFitViewNonce((n) => n + 1);
      } finally {
        window.setTimeout(() => {
          isHydratingCanvasRef.current = false;
        }, 50);
      }
    },
    [createFlowNode, createNoteFlowNode],
  );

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
          return [...prev, createFlowNode(detail, position)];
        });
        pulseNodeHighlight(detail.id);
        setFocusNodeId(detail.id);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao abrir método');
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  const handleOpenAtLocation = useCallback(
    async (filePath: string, line: number) => {
      setBannerError(null);
      try {
        const detail = await locateMethod(filePath, line);
        const existing = nodesRef.current.find((n) => n.id === detail.id);
        if (!existing) {
          setNodes((prev) => {
            if (prev.some((n) => n.id === detail.id)) {
              return prev;
            }
            const position = computeRootNodePosition(prev);
            return [...prev, createFlowNode(detail, position)];
          });
        }
        pulseNodeHighlight(detail.id);
        setFocusNodeId(detail.id);
      } catch (err) {
        setBannerError(
          err instanceof Error
            ? err.message
            : `Nenhum método localizado em ${filePath}:${line}`,
        );
      }
    },
    [createFlowNode, pulseNodeHighlight],
  );

  useEffect(() => {
    window.__methodMeshOpenAt = (filePath: string, line: number) => {
      void handleOpenAtLocation(filePath, line);
    };
    return () => {
      delete window.__methodMeshOpenAt;
    };
  }, [handleOpenAtLocation]);

  const handleFocusOpenNode = useCallback(
    (methodId: string) => {
      pulseNodeHighlight(methodId);
      setFocusNodeId(methodId);
    },
    [pulseNodeHighlight],
  );

  const buildCurrentSnapshot = useCallback((): CanvasSnapshot => {
    return {
      nodes: nodesRef.current.map((n) => ({
        id: n.id,
        position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
      })),
      edges: edgesRef.current.map((e) => ({
        source: e.source,
        relativeLine: e.data?.relativeLine ?? 1,
        target: e.target,
        isStacktrace: e.data?.isStacktrace,
        isAsyncEvent: e.data?.isAsyncEvent,
      })),
      collapsedNodeIds: [...collapsedNodeIds],
      notes: noteNodesRef.current.map((n) => ({
        id: n.id,
        text: n.data.text,
        tone: n.data.tone,
        position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
      })),
      groupBy,
      updatedAt: new Date().toISOString(),
    };
  }, [collapsedNodeIds, groupBy]);

  const handleApplyPaths = useCallback(
    (result: MethodPathsResponse, replaceCanvas: boolean) => {
      setBannerError(null);
      const baseNodes = replaceCanvas ? [] : [...nodesRef.current];
      const baseEdges = replaceCanvas ? [] : [...edgesRef.current];

      for (const detail of result.methods) {
        if (!baseNodes.some((n) => n.id === detail.id)) {
          baseNodes.push(createFlowNode(detail, computeRootNodePosition(baseNodes)));
        }
      }

      for (const dto of result.edges) {
        const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
          isAsyncEvent: Boolean(dto.isAsyncEvent),
        });
        if (!baseEdges.some((e) => e.id === edge.id)) {
          baseEdges.push(edge);
        }
      }

      const laidOut = autoLayoutGraph(baseNodes, baseEdges);
      setNodes(laidOut);
      setEdges(baseEdges);
      if (replaceCanvas) {
        setNoteNodes([]);
        setCollapsedNodeIds(new Set());
        setActiveFlowId(null);
        setTraceInfoByNodeId({});
        setActiveTraceSummary(null);
      }
      setFitViewNonce((n) => n + 1);
      pulseNodeHighlight(result.toMethodId);
      setBannerNotice(
        `${result.pathCount} caminho(s) encontrado(s) (${result.methods.length} métodos)${result.truncated ? ' — limitado aos mais curtos' : ''}.`,
      );
    },
    [createFlowNode, pulseNodeHighlight],
  );

  const handleImportSnapshot = useCallback(
    async (snapshot: CanvasSnapshot, importedProjectName: string | null) => {
      setBannerError(null);
      setActiveFlowId(null);
      await restoreCanvasSnapshot(snapshot);
      setBannerNotice(
        `Fluxo importado${importedProjectName ? ` (${importedProjectName})` : ''}: ${snapshot.nodes.length} nós.`,
      );
    },
    [restoreCanvasSnapshot],
  );

  const handleApplyGitDiff = useCallback(
    (result: GitDiffResponse, mode: 'graph-replace' | 'graph-merge' | 'overlay-only') => {
      setBannerError(null);
      setBannerNotice(null);

      const nextDiffMap: Record<string, NodeDiffInfo> = {};
      for (const item of result.changedMethods) {
        nextDiffMap[item.methodId] = {
          changeKind: item.changeKind,
          addedLineCount: item.addedLineCount,
          deletedLineCount: item.deletedLineCount,
          addedRelativeLines: item.addedRelativeLines,
        };
      }
      setDiffInfoByNodeId(nextDiffMap);
      setActiveDiffSummary({
        baseRef: result.baseRef,
        currentBranch: result.currentBranch,
        changedMethodCount: result.changedMethodCount,
        changedFileCount: result.changedFileCount,
      });

      if (mode === 'overlay-only') {
        return;
      }

      const replaceCanvas = mode === 'graph-replace';
      const baseNodes = replaceCanvas ? [] : [...nodesRef.current];
      const baseEdges = replaceCanvas ? [] : [...edgesRef.current];

      for (const item of result.changedMethods) {
        if (!baseNodes.some((n) => n.id === item.method.id)) {
          baseNodes.push(createFlowNode(item.method, computeRootNodePosition(baseNodes)));
        }
      }

      for (const dto of result.edges) {
        const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
          isAsyncEvent: Boolean(dto.isAsyncEvent),
        });
        if (!baseEdges.some((e) => e.id === edge.id)) {
          baseEdges.push(edge);
        }
      }

      const laidOut = autoLayoutGraph(baseNodes, baseEdges);
      setNodes(laidOut);
      setEdges(baseEdges);
      if (replaceCanvas) {
        setNoteNodes([]);
        setCollapsedNodeIds(new Set());
        setActiveFlowId(null);
        setTraceInfoByNodeId({});
        setActiveTraceSummary(null);
      }
      setFitViewNonce((n) => n + 1);
    },
    [createFlowNode],
  );

  const handleClearGitDiff = useCallback(() => {
    setDiffInfoByNodeId({});
    setActiveDiffSummary(null);
  }, []);

  const handleSaveFlow = useCallback(
    (name: string) => {
      const projectPath = projectStatusRef.current?.projectPath;
      if (!projectPath || nodesRef.current.length === 0) {
        return;
      }
      const snapshot = buildCurrentSnapshot();
      const { flows, saved } = upsertSavedFlow(projectPath, name, snapshot, activeFlowId);
      setSavedFlows(flows);
      setActiveFlowId(saved.id);
      setBannerNotice(`Fluxo "${saved.name}" salvo (${saved.snapshot.nodes.length} nós).`);
    },
    [activeFlowId, buildCurrentSnapshot],
  );

  const handleLoadFlow = useCallback(
    async (flow: SavedFlow) => {
      setBannerError(null);
      setBannerNotice(null);
      setActiveFlowId(flow.id);
      await restoreCanvasSnapshot(flow.snapshot);
    },
    [restoreCanvasSnapshot],
  );

  const handleDeleteFlow = useCallback((flowId: string) => {
    const projectPath = projectStatusRef.current?.projectPath;
    if (!projectPath) {
      return;
    }
    const nextFlows = deleteSavedFlow(projectPath, flowId);
    setSavedFlows(nextFlows);
    setActiveFlowId((current) => (current === flowId ? null : current));
  }, []);

  const handleApplyStacktrace = useCallback(
    (result: StacktraceResolveResponse, replaceCanvas: boolean) => {
      setBannerError(null);
      setBannerNotice(null);

      const matchedFrames = result.frames.filter(
        (frame): frame is typeof frame & { method: MethodDetailResponse } =>
          frame.matched && frame.method !== null,
      );

      if (matchedFrames.length === 0) {
        return;
      }

      const nextTraceInfo: Record<string, NodeTraceInfo> = replaceCanvas
        ? {}
        : { ...traceInfoByNodeId };
      const baseNodes = replaceCanvas ? [] : [...nodesRef.current];
      const baseEdges = replaceCanvas ? [] : [...edgesRef.current];

      let originMethodId: string | null = null;

      for (const frame of matchedFrames) {
        const method = frame.method;
        if (!baseNodes.some((n) => n.id === method.id)) {
          baseNodes.push(createFlowNode(method, computeRootNodePosition(baseNodes)));
        }

        const existingInfo = nextTraceInfo[method.id];
        const isOrigin = frame.isOriginFrame || Boolean(existingInfo?.isOriginFrame);
        nextTraceInfo[method.id] = {
          relativeLine: frame.relativeLine ?? existingInfo?.relativeLine ?? null,
          fileLine: frame.fileLine ?? existingInfo?.fileLine ?? null,
          isOriginFrame: isOrigin,
          exceptionHeader: result.exceptionHeader,
        };
        if (frame.isOriginFrame) {
          originMethodId = method.id;
        }
      }

      for (const dto of result.edges) {
        const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
          isStacktrace: true,
        });
        const existingIdx = baseEdges.findIndex((e) => e.id === edge.id);
        if (existingIdx >= 0) {
          baseEdges[existingIdx] = edge;
        } else {
          baseEdges.push(edge);
        }
      }

      const laidOut = autoLayoutGraph(baseNodes, baseEdges);
      setNodes(laidOut);
      setEdges(baseEdges);
      if (replaceCanvas) {
        setCollapsedNodeIds(new Set());
        setActiveFlowId(null);
      }
      setTraceInfoByNodeId(nextTraceInfo);
      setActiveTraceSummary({
        exceptionHeader: result.exceptionHeader,
        matchedCount: result.matchedCount,
        totalFrames: result.totalFrames,
      });
      setFitViewNonce((n) => n + 1);

      if (originMethodId) {
        pulseNodeHighlight(originMethodId);
      }
    },
    [createFlowNode, pulseNodeHighlight, traceInfoByNodeId],
  );

  const handleClearTraceHighlight = useCallback(() => {
    setTraceInfoByNodeId({});
    setActiveTraceSummary(null);
    setEdges((prev) =>
      prev.map((edge) =>
        edge.data?.isStacktrace
          ? buildEdge(edge.source, edge.data.relativeLine, edge.target, {
              isStacktrace: false,
              isAsyncEvent: edge.data.isAsyncEvent,
            })
          : edge,
      ),
    );
  }, []);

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
        setSavedFlows(loadSavedFlows(status.projectPath));
        const epResponse = await searchMethods({ onlyEntryPoints: true, limit: 150 });
        setEntryPoints(epResponse.methods);

        const autoSaved = loadAutoSavedCanvas(status.projectPath);
        if (autoSaved && autoSaved.nodes.length > 0) {
          await restoreCanvasSnapshot(autoSaved);
        }

        const urlParams = new URLSearchParams(window.location.search);
        const openFile = urlParams.get('openFile');
        const openLineRaw = urlParams.get('openLine');
        if (openFile && openLineRaw) {
          const parsedLine = Number.parseInt(openLineRaw, 10);
          if (!Number.isNaN(parsedLine) && parsedLine > 0) {
            await handleOpenAtLocation(openFile, parsedLine);
          }
        }
      } else {
        setEntryPoints([]);
        setSavedFlows([]);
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
  }, [restoreCanvasSnapshot, handleOpenAtLocation]);

  useEffect(() => {
    void hydrateFromBackend();
  }, [hydrateFromBackend]);

  // Live reload via backend File Watcher SSE stream
  useEffect(() => {
    if (!apiOnline || !projectStatus?.loaded) {
      setIsLiveConnected(false);
      return;
    }

    const eventSource = new EventSource(getProjectEventsUrl());

    eventSource.addEventListener('connected', () => {
      setIsLiveConnected(true);
    });

    eventSource.addEventListener('project-reloaded', (rawEvent) => {
      void (async () => {
        try {
          const payload = JSON.parse((rawEvent as MessageEvent<string>).data) as ProjectReloadEventDto;
          setProjectStatus((prev) =>
            prev
              ? {
                  ...prev,
                  projectName: payload.projectName,
                  projectPath: payload.projectPath,
                  indexedAt: payload.indexedAt,
                  stats: payload.stats,
                }
              : prev,
          );

          const epResponse = await searchMethods({ onlyEntryPoints: true, limit: 150 });
          setEntryPoints(epResponse.methods);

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

          const changedCount = payload.changedFiles?.length ?? 0;
          if (changedCount > 0) {
            const fileLabel =
              changedCount === 1
                ? payload.changedFiles[0].split('/').pop()
                : `${changedCount} arquivos`;
            setBannerNotice(`Live reload: ${fileLabel} atualizado no índice.`);
          }
        } catch {
          // Ignore malformed SSE payloads
        }
      })();
    });

    eventSource.onerror = () => {
      setIsLiveConnected(false);
    };

    return () => {
      setIsLiveConnected(false);
      eventSource.close();
    };
  }, [apiOnline, projectStatus?.loaded, projectStatus?.projectPath]);

  // Auto-save current canvas per project (debounced)
  useEffect(() => {
    if (isInitializing || isHydratingCanvasRef.current) {
      return;
    }
    const projectPath = projectStatus?.loaded ? projectStatus.projectPath : null;
    if (!projectPath) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (isHydratingCanvasRef.current) {
        return;
      }
      saveAutoSavedCanvas(projectPath, {
        nodes: nodes.map((n) => ({
          id: n.id,
          position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
        })),
        edges: edges.map((e) => ({
          source: e.source,
          relativeLine: e.data?.relativeLine ?? 1,
          target: e.target,
          isStacktrace: e.data?.isStacktrace,
          isAsyncEvent: e.data?.isAsyncEvent,
        })),
        collapsedNodeIds: [...collapsedNodeIds],
        notes: noteNodes.map((n) => ({
          id: n.id,
          text: n.data.text,
          tone: n.data.tone,
          position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
        })),
        groupBy,
        updatedAt: new Date().toISOString(),
      });
    }, 250);

    return () => window.clearTimeout(timer);
  }, [nodes, noteNodes, edges, collapsedNodeIds, groupBy, projectStatus, isInitializing]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (!projectStatus?.loaded) {
          return;
        }
        event.preventDefault();
        setIsStacktraceOpen(false);
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [projectStatus?.loaded]);

  const handleLoadProject = async (path: string) => {
    setIsLoadingProject(true);
    setBannerError(null);
    setBannerNotice(null);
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
      setSavedFlows(loadSavedFlows(result.projectPath));
      setActiveFlowId(null);
      setTraceInfoByNodeId({});
      setActiveTraceSummary(null);
      setDiffInfoByNodeId({});
      setActiveDiffSummary(null);

      const autoSaved = loadAutoSavedCanvas(result.projectPath);
      if (autoSaved && (autoSaved.nodes.length > 0 || (autoSaved.notes?.length ?? 0) > 0)) {
        await restoreCanvasSnapshot(autoSaved);
      } else {
        setNodes([]);
        setNoteNodes([]);
        setEdges([]);
        setCollapsedNodeIds(new Set());
        setGroupBy('none');
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Erro ao carregar projeto');
    } finally {
      setIsLoadingProject(false);
    }
  };

  const handleReloadProject = async () => {
    setIsReloading(true);
    setBannerError(null);
    setBannerNotice(null);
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
    setFitViewNonce((n) => n + 1);
  }, []);

  const handleFitView = useCallback(() => {
    setFitViewNonce((n) => n + 1);
  }, []);

  const handleClearCanvas = useCallback(() => {
    setNodes([]);
    setNoteNodes([]);
    setEdges([]);
    setCollapsedNodeIds(new Set());
    setGroupBy('none');
    setHighlightedNodeId(null);
    setHoveredNodeId(null);
    setHoveredCallLine(null);
    setFocusNodeId(null);
    setActiveFlowId(null);
    setTraceInfoByNodeId({});
    setActiveTraceSummary(null);
    setDiffInfoByNodeId({});
    setActiveDiffSummary(null);
    setBannerNotice(null);
  }, []);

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

  const extraHandleLinesByNode = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const edge of edges) {
      const line = edge.data?.relativeLine;
      if (typeof line !== 'number' || line < 1) {
        continue;
      }
      const list = map.get(edge.source);
      if (list) {
        if (!list.includes(line)) {
          list.push(line);
        }
      } else {
        map.set(edge.source, [line]);
      }
    }
    return map;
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
          loadingCallerId,
          isExpandingSubgraph: expandingNodeId === node.id,
          idePreference,
          traceInfo: traceInfoByNodeId[node.id] ?? null,
          diffInfo: diffInfoByNodeId[node.id] ?? null,
          extraSourceHandleLines: extraHandleLinesByNode.get(node.id) ?? [],
        },
      })),
    [
      nodes,
      highlightedNodeId,
      collapsedNodeIds,
      nodeIdsWithChildren,
      openNodeIds,
      loadingCallId,
      loadingCallerId,
      expandingNodeId,
      idePreference,
      traceInfoByNodeId,
      diffInfoByNodeId,
      extraHandleLinesByNode,
    ],
  );

  const groupBackdropNodes = useMemo(
    () => buildGroupBackdropNodes(decoratedNodes, groupBy),
    [decoratedNodes, groupBy],
  );

  const allCanvasNodes = useMemo<CanvasFlowNode[]>(
    () => [...groupBackdropNodes, ...decoratedNodes, ...noteNodes],
    [groupBackdropNodes, decoratedNodes, noteNodes],
  );

  const currentSnapshotForExport = useMemo(
    () => buildCurrentSnapshot(),
    // Recompute whenever export modal opens or canvas changes
    [buildCurrentSnapshot, nodes, noteNodes, edges, isExportOpen],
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
      const activeColor = edge.data?.isStacktrace
        ? '#E5484D'
        : edge.data?.isAsyncEvent
          ? '#9D7CD8'
          : '#5E6AD2';
      const strokeColor = isActive ? activeColor : '#26282F';

      return {
        ...edge,
        animated: isActive,
        zIndex: isActive ? 20 : 0,
        style: {
          ...edge.style,
          stroke: strokeColor,
          strokeWidth: isActive ? 2 : 1.25,
          opacity: isActive ? 1 : 0.4,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: isActive ? 17 : 14,
          height: isActive ? 17 : 14,
        },
      };
    });
  }, [edges, hoveredNodeId, hoveredCallLine]);

  const isLoaded = Boolean(projectStatus?.loaded);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#08090A] text-[#F7F8F8]">
      <TopBar
        projectStatus={projectStatus}
        projectPathInput={projectPathInput}
        onProjectPathChange={setProjectPathInput}
        recentProjects={recentProjects}
        isLoadingProject={isLoadingProject}
        isReloading={isReloading}
        apiOnline={apiOnline}
        isLiveConnected={isLiveConnected}
        hasCanvasNodes={decoratedNodes.length > 0 || noteNodes.length > 0}
        isSidebarOpen={isSidebarOpen}
        groupBy={groupBy}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        onLoadProject={(path) => void handleLoadProject(path)}
        onReloadProject={() => void handleReloadProject()}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenStacktrace={() => setIsStacktraceOpen(true)}
        onOpenPathFinder={() => setIsPathFinderOpen(true)}
        onOpenGitDiff={() => setIsGitDiffOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        hasActiveGitDiff={activeDiffSummary !== null}
        onAddNote={handleAddNote}
        onCycleGroupBy={handleCycleGroupBy}
        onAutoLayout={handleAutoLayout}
        onFitView={handleFitView}
        onClearCanvas={handleClearCanvas}
      />

      {bannerError && (
        <div className="shrink-0 border-b border-[#E5484D]/25 bg-[#1B1113] px-4 py-1.5 text-[12px] text-[#F2B8B5] flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
            <span className="truncate">{bannerError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!apiOnline && (
              <button
                type="button"
                onClick={() => void hydrateFromBackend()}
                className="rounded border border-white/[0.1] bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#F7F8F8] hover:bg-white/[0.1] cursor-pointer"
              >
                Tentar novamente
              </button>
            )}
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="rounded p-0.5 text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {!bannerError && activeTraceSummary && (
        <div className="shrink-0 border-b border-[#E5484D]/25 bg-[#161012] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <Bug className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
            <span className="font-mono text-[11.5px] text-[#F2B8B5] truncate">
              {activeTraceSummary.exceptionHeader ?? 'Stacktrace ativa'}
            </span>
            <span className="text-[#5C6066]">·</span>
            <span className="font-mono text-[11px] text-[#8A8F98] shrink-0 tabular-nums">
              {activeTraceSummary.matchedCount}/{activeTraceSummary.totalFrames} frames do projeto
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearTraceHighlight}
            className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            Limpar destaque
          </button>
        </div>
      )}

      {!bannerError && !activeTraceSummary && activeDiffSummary && (
        <div className="shrink-0 border-b border-[#E5A93B]/25 bg-[#17140E] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <GitCompare className="h-3.5 w-3.5 shrink-0 text-[#E5A93B]" />
            <span className="font-mono text-[11.5px] text-[#EBC275] truncate">
              PR / Diff vs {activeDiffSummary.baseRef}
              {activeDiffSummary.currentBranch ? ` (${activeDiffSummary.currentBranch})` : ''}
            </span>
            <span className="text-[#5C6066]">·</span>
            <span className="font-mono text-[11px] text-[#8A8F98] shrink-0 tabular-nums">
              {activeDiffSummary.changedMethodCount} métodos em {activeDiffSummary.changedFileCount} arquivos
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearGitDiff}
            className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            Limpar diff
          </button>
        </div>
      )}

      {!bannerError && !activeTraceSummary && !activeDiffSummary && bannerNotice && (
        <div className="shrink-0 border-b border-[#5E6AD2]/25 bg-[#11131C] px-4 py-1.5 text-[12px] text-[#C8CBD0] flex items-center justify-between gap-3 z-20">
          <span className="truncate">{bannerNotice}</span>
          <button
            type="button"
            onClick={() => setBannerNotice(null)}
            className="rounded p-0.5 text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0 relative">
        {isLoaded && isSidebarOpen && (
          <LeftSidebar
            entryPoints={entryPoints}
            openNodes={decoratedNodes}
            activeNodeId={highlightedNodeId}
            savedFlows={savedFlows}
            activeFlowId={activeFlowId}
            idePreference={idePreference}
            onSelectEntryPoint={(method) => void handleOpenRootMethod(method)}
            onFocusOpenNode={handleFocusOpenNode}
            onCloseOpenNode={handleCloseNode}
            onSaveFlow={handleSaveFlow}
            onLoadFlow={(flow) => void handleLoadFlow(flow)}
            onDeleteFlow={handleDeleteFlow}
            onToggleIdePreference={handleToggleIdePreference}
          />
        )}

        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {isInitializing ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5E6AD2]" />
              Conectando ao methodmesh-api...
            </div>
          ) : decoratedNodes.length > 0 || noteNodes.length > 0 ? (
            <ReactFlowProvider>
              <SpatialCanvas
                nodes={allCanvasNodes}
                edges={decoratedEdges}
                focusNodeId={focusNodeId}
                fitViewNonce={fitViewNonce}
                onFocusHandled={() => setFocusNodeId(null)}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
              />
            </ReactFlowProvider>
          ) : (
            <EntryPointsPanel
              projectStatus={projectStatus}
              entryPoints={entryPoints}
              projectPathInput={projectPathInput}
              recentProjects={recentProjects}
              isLoadingProject={isLoadingProject}
              onProjectPathChange={setProjectPathInput}
              onLoadProject={(path) => void handleLoadProject(path)}
              onSelectMethod={(method) => void handleOpenRootMethod(method)}
              onOpenSearch={() => setIsSearchOpen(true)}
            />
          )}
        </main>
      </div>

      <MethodSearchModal
        isOpen={isSearchOpen}
        entryPointCount={projectStatus?.stats?.entryPointCount ?? entryPoints.length}
        onClose={() => setIsSearchOpen(false)}
        onSelectMethod={(method) => void handleOpenRootMethod(method)}
      />

      <StacktraceModal
        isOpen={isStacktraceOpen}
        hasExistingNodes={decoratedNodes.length > 0}
        onClose={() => setIsStacktraceOpen(false)}
        onApplyStacktrace={handleApplyStacktrace}
      />

      <PathFinderModal
        isOpen={isPathFinderOpen}
        hasExistingNodes={decoratedNodes.length > 0}
        onClose={() => setIsPathFinderOpen(false)}
        onApplyPaths={handleApplyPaths}
      />

      <GitDiffModal
        isOpen={isGitDiffOpen}
        hasExistingNodes={decoratedNodes.length > 0}
        onClose={() => setIsGitDiffOpen(false)}
        onApplyDiff={handleApplyGitDiff}
      />

      <ExportFlowModal
        isOpen={isExportOpen}
        projectName={projectStatus?.projectName ?? 'methodmesh'}
        methodNodes={decoratedNodes}
        allCanvasNodes={allCanvasNodes}
        edges={decoratedEdges}
        snapshot={currentSnapshotForExport}
        onClose={() => setIsExportOpen(false)}
        onImportSnapshot={(snap, name) => void handleImportSnapshot(snap, name)}
      />

      <TypeInspectorModal
        typeFqn={inspectedTypeFqn}
        idePreference={idePreference}
        onClose={() => setInspectedTypeFqn(null)}
        onSelectType={(fqn) => setInspectedTypeFqn(fqn)}
        onOpenMethodOnCanvas={(method) => void handleOpenRootMethod(method)}
        onOpenInIde={handleOpenInIde}
      />
    </div>
  );
}

export default App;

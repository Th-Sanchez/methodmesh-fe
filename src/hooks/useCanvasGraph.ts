import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  type NodeChange,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import {
  analyzeDatabaseImpact,
  analyzeMethodImpact,
  expandMethodGraph,
  getMethodDetail,
  locateMethod,
  traceMethodDataFlow,
} from '../api/client';
import {
  type CanvasNoiseFilters,
  DEFAULT_CANVAS_NOISE_FILTERS,
  projectCanvasGraph,
} from '../canvas/canvasFilters';
import { buildEdge, decorateEdgesForHover, findCallerCallMatches } from '../canvas/edges';
import {
  autoLayoutGraph,
  collectConnectedChainIds,
  collectExclusiveDescendantIds,
  computeCallerNodePosition,
  computeChildNodePosition,
  computeRootNodePosition,
} from '../canvas/layout';
import type {
  CanvasFlowNode,
  MethodFlowEdge,
  MethodFlowNode,
  NodeDataFlowInfo,
  NodeDiffInfo,
  NodeTelemetryInfo,
  NodeTraceInfo,
  NoteFlowNode,
} from '../canvas/types';
import type {
  ActiveDataFlowSummary,
  ActiveDiffSummary,
  ActiveImpactSummary,
  ActiveSpotlightSummary,
  ActiveTelemetrySummary,
  ActiveTraceSummary,
} from '../components/StatusBanners';
import type {
  ArchitectureBridgeDto,
  DatabaseImpactResponse,
  FlowTimeMachineResponse,
  GitDiffResponse,
  MethodDetailResponse,
  MethodPathsResponse,
  MethodSummaryDto,
  StacktraceResolveResponse,
  TelemetryTraceResponse,
} from '../types/api';
import type { CanvasSnapshot, GroupByMode, NoteTone, PersistedNote } from '../utils/canvasStorage';
import type { IdePreference } from '../utils/ideLinks';

interface HistoryEntry {
  nodes: MethodFlowNode[];
  noteNodes: NoteFlowNode[];
  edges: MethodFlowEdge[];
  collapsedNodeIds: Set<string>;
  groupBy: GroupByMode;
}

const MAX_HISTORY = 40;

interface UseCanvasGraphOptions {
  idePreference: IdePreference;
  onInspectType: (typeFqn: string) => void;
  onOpenInIde: (filePath: string, line: number) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onActiveFlowCleared: () => void;
}

export function useCanvasGraph({
  idePreference,
  onInspectType,
  onOpenInIde,
  onError,
  onNotice,
  onActiveFlowCleared,
}: UseCanvasGraphOptions) {
  const [nodes, setNodes] = useState<MethodFlowNode[]>([]);
  const [noteNodes, setNoteNodes] = useState<NoteFlowNode[]>([]);
  const [groupBy, setGroupBy] = useState<GroupByMode>('none');
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(() => new Set());
  const [noiseFilters, setNoiseFilters] = useState<CanvasNoiseFilters>(
    () => DEFAULT_CANVAS_NOISE_FILTERS,
  );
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
  const [analyzingImpactNodeId, setAnalyzingImpactNodeId] = useState<string | null>(null);
  const [fitViewNonce, setFitViewNonce] = useState(0);

  const [traceInfoByNodeId, setTraceInfoByNodeId] = useState<Record<string, NodeTraceInfo>>({});
  const [activeTraceSummary, setActiveTraceSummary] = useState<ActiveTraceSummary | null>(null);
  const [diffInfoByNodeId, setDiffInfoByNodeId] = useState<Record<string, NodeDiffInfo>>({});
  const [activeDiffSummary, setActiveDiffSummary] = useState<ActiveDiffSummary | null>(null);
  const [dataFlowByNodeId, setDataFlowByNodeId] = useState<Record<string, NodeDataFlowInfo>>({});
  const [activeDataFlowSummary, setActiveDataFlowSummary] = useState<ActiveDataFlowSummary | null>(null);
  const [activeImpactSummary, setActiveImpactSummary] = useState<ActiveImpactSummary | null>(null);
  const [spotlightNodeId, setSpotlightNodeId] = useState<string | null>(null);
  const [telemetryInfoByNodeId, setTelemetryInfoByNodeId] = useState<
    Record<string, NodeTelemetryInfo>
  >({});
  const [activeTelemetrySummary, setActiveTelemetrySummary] =
    useState<ActiveTelemetrySummary | null>(null);
  const [isDatabaseLensActive, setIsDatabaseLensActive] = useState(false);
  const [databaseImpact, setDatabaseImpact] = useState<DatabaseImpactResponse | null>(null);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const nodesRef = useRef<MethodFlowNode[]>(nodes);
  nodesRef.current = nodes;

  const noteNodesRef = useRef<NoteFlowNode[]>(noteNodes);
  noteNodesRef.current = noteNodes;

  const edgesRef = useRef<MethodFlowEdge[]>(edges);
  edgesRef.current = edges;

  const collapsedRef = useRef<Set<string>>(collapsedNodeIds);
  collapsedRef.current = collapsedNodeIds;

  const groupByRef = useRef<GroupByMode>(groupBy);
  groupByRef.current = groupBy;

  const hoveredNodeIdRef = useRef<string | null>(hoveredNodeId);
  hoveredNodeIdRef.current = hoveredNodeId;

  const highlightedNodeIdRef = useRef<string | null>(highlightedNodeId);
  highlightedNodeIdRef.current = highlightedNodeId;

  const spotlightNodeIdRef = useRef<string | null>(spotlightNodeId);
  spotlightNodeIdRef.current = spotlightNodeId;

  const pastRef = useRef<HistoryEntry[]>([]);
  const futureRef = useRef<HistoryEntry[]>([]);

  const idePreferenceRef = useRef<IdePreference>(idePreference);
  idePreferenceRef.current = idePreference;

  const isHydratingCanvasRef = useRef(false);
  const highlightTimerRef = useRef<number | null>(null);

  const captureHistoryEntry = useCallback(
    (): HistoryEntry => ({
      nodes: nodesRef.current.map((n) => ({ ...n, position: { ...n.position } })),
      noteNodes: noteNodesRef.current.map((n) => ({ ...n, position: { ...n.position } })),
      edges: [...edgesRef.current],
      collapsedNodeIds: new Set(collapsedRef.current),
      groupBy: groupByRef.current,
    }),
    [],
  );

  const pushHistory = useCallback(() => {
    const entry = captureHistoryEntry();
    pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), entry];
    futureRef.current = [];
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(false);
  }, [captureHistoryEntry]);

  const applyHistoryEntry = useCallback((entry: HistoryEntry) => {
    setNodes(entry.nodes);
    setNoteNodes(entry.noteNodes);
    setEdges(entry.edges);
    setCollapsedNodeIds(new Set(entry.collapsedNodeIds));
    setGroupBy(entry.groupBy);
    setSpotlightNodeId((cur) =>
      cur && entry.nodes.some((n) => n.id === cur) ? cur : null,
    );
  }, []);

  const handleUndo = useCallback(() => {
    if (pastRef.current.length === 0) {
      return;
    }
    const previous = pastRef.current[pastRef.current.length - 1];
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, captureHistoryEntry()];
    applyHistoryEntry(previous);
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, [applyHistoryEntry, captureHistoryEntry]);

  const handleRedo = useCallback(() => {
    if (futureRef.current.length === 0) {
      return;
    }
    const next = futureRef.current[futureRef.current.length - 1];
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, captureHistoryEntry()];
    applyHistoryEntry(next);
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, [applyHistoryEntry, captureHistoryEntry]);

  const handleToggleSpotlight = useCallback((methodId: string) => {
    setSpotlightNodeId((current) => (current === methodId ? null : methodId));
  }, []);

  const handleClearSpotlight = useCallback(() => {
    setSpotlightNodeId(null);
  }, []);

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

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      pushHistory();
      setNoteNodes((prev) => prev.filter((n) => n.id !== noteId));
    },
    [pushHistory],
  );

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
    pushHistory();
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
    pushHistory();
    setCollapsedGroupIds(new Set());
    setGroupBy((prev) => (prev === 'none' ? 'module' : prev === 'module' ? 'package' : 'none'));
  }, [pushHistory]);

  const handleSetGroupBy = useCallback(
    (nextMode: GroupByMode) => {
      if (nextMode === groupByRef.current) {
        return;
      }
      pushHistory();
      setCollapsedGroupIds(new Set());
      setGroupBy(nextMode);
    },
    [pushHistory],
  );

  const handleToggleGroupCollapse = useCallback((groupId: string) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }, []);

  const handleExpandAllGroups = useCallback(() => {
    setCollapsedGroupIds(new Set());
  }, []);

  const handleToggleNoiseFilter = useCallback((key: keyof CanvasNoiseFilters) => {
    setNoiseFilters((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  const handleResetNoiseFilters = useCallback(() => {
    setNoiseFilters(DEFAULT_CANVAS_NOISE_FILTERS);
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

  const handleCloseNode = useCallback(
    (methodId: string) => {
      pushHistory();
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
      setTelemetryInfoByNodeId((prev) => {
        if (!(methodId in prev)) {
          return prev;
        }
        const next = { ...prev };
        delete next[methodId];
        return next;
      });
      setSpotlightNodeId((cur) => (cur === methodId ? null : cur));
    },
    [pushHistory],
  );

  const handleCloseSubtree = useCallback(
    (rootMethodId: string) => {
      const descendantIds = collectExclusiveDescendantIds(rootMethodId, edgesRef.current);
      if (descendantIds.size === 0) {
        return;
      }
      pushHistory();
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
      setSpotlightNodeId((cur) => (cur && descendantIds.has(cur) ? null : cur));
    },
    [pushHistory],
  );

  const handleHoverCallLine = useCallback((sourceId: string, relativeLine: number | null) => {
    if (relativeLine === null) {
      setHoveredCallLine(null);
    } else {
      setHoveredCallLine({ sourceId, relativeLine });
    }
  }, []);

  const expandTargetRef = useRef<
    (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodId: string,
      callId: string,
      isAsyncEvent?: boolean,
      isCrossService?: boolean,
      isAsyncBoundary?: boolean,
    ) => void
  >(() => {});
  const expandMultipleRef = useRef<
    (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodIds: string[],
      callId: string,
      isAsyncEvent?: boolean,
      isCrossService?: boolean,
      isAsyncBoundary?: boolean,
    ) => void
  >(() => {});
  const expandCallerRef = useRef<(targetMethodId: string, callerMethodId: string) => void>(
    () => {},
  );
  const expandAllCallersRef = useRef<(targetMethodId: string, callerMethodIds: string[]) => void>(
    () => {},
  );
  const autoExpandRef = useRef<(methodId: string, maxDepth: number, includeTrivialAccessors?: boolean) => void>(() => {});
  const analyzeImpactRef = useRef<(methodId: string) => void>(() => {});
  const traceDataFlowRef = useRef<(methodId: string, symbol: string) => void>(() => {});

  const createFlowNode = useCallback(
    (method: MethodDetailResponse, position: { x: number; y: number }): MethodFlowNode => ({
      id: method.id,
      type: 'methodNode',
      position,
      data: {
        method,
        isHighlighted: false,
        isSpotlighted: false,
        isDimmed: false,
        isCollapsed: false,
        hasChildNodes: false,
        expandedTargetIds: [],
        loadingCallId: null,
        loadingCallerId: null,
        isExpandingSubgraph: false,
        isAnalyzingImpact: false,
        idePreference: idePreferenceRef.current,
        traceInfo: null,
        diffInfo: null,
        dataFlowInfo: null,
        telemetryInfo: null,
        dbAccesses: [],
        extraSourceHandleLines: [],
        onExpandTarget: (src, line, tgt, cid, isAsyncEvent, isCrossService, isAsyncBoundary) =>
          expandTargetRef.current(src, line, tgt, cid, isAsyncEvent, isCrossService, isAsyncBoundary),
        onExpandMultipleTargets: (src, line, tgts, cid, isAsyncEvent, isCrossService, isAsyncBoundary) =>
          expandMultipleRef.current(src, line, tgts, cid, isAsyncEvent, isCrossService, isAsyncBoundary),
        onExpandCaller: (tgt, caller) => expandCallerRef.current(tgt, caller),
        onExpandAllCallers: (tgt, callers) => expandAllCallersRef.current(tgt, callers),
        onAnalyzeImpact: (mid) => analyzeImpactRef.current(mid),
        onAutoExpand: (mid, depth, includeTrivialAccessors) =>
          autoExpandRef.current(mid, depth, includeTrivialAccessors),
        onInspectType,
        onTraceDataFlow: (mid, sym) => traceDataFlowRef.current(mid, sym),
        onOpenInIde,
        onToggleCollapse: handleToggleCollapse,
        onToggleSpotlight: handleToggleSpotlight,
        onCloseNode: handleCloseNode,
        onCloseSubtree: handleCloseSubtree,
        onHoverNode: setHoveredNodeId,
        onHoverCallLine: handleHoverCallLine,
      },
    }),
    [
      onInspectType,
      onOpenInIde,
      handleToggleCollapse,
      handleToggleSpotlight,
      handleCloseNode,
      handleCloseSubtree,
      handleHoverCallLine,
    ],
  );

  const handleExpandTarget = useCallback(
    async (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodId: string,
      callId: string,
      isAsyncEvent = false,
      isCrossService = false,
      isAsyncBoundary = false,
    ) => {
      onError(null);

      const nextEdge = buildEdge(sourceMethodId, relativeLine, targetMethodId, {
        isAsyncEvent,
        isCrossService,
        isAsyncBoundary,
      });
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
        // External methods may resolve to an inherited/concrete canonical id slightly different from placeholder signature
        const resolvedEdge =
          detail.id !== targetMethodId
            ? buildEdge(sourceMethodId, relativeLine, detail.id, {
                isAsyncEvent,
                isCrossService,
                isAsyncBoundary,
              })
            : nextEdge;
        if (detail.id !== targetMethodId) {
          setEdges((prev) => {
            const filtered = prev.filter((e) => e.id !== nextEdge.id);
            return filtered.some((e) => e.id === resolvedEdge.id)
              ? filtered
              : [...filtered, resolvedEdge];
          });
        }
        pushHistory();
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
        setEdges((prev) => prev.filter((e) => e.id !== nextEdge.id));
        onError(err instanceof Error ? err.message : 'Erro ao abrir método chamado');
      } finally {
        setLoadingCallId((current) => (current === loadingKey ? null : current));
      }
    },
    [createFlowNode, onError, pulseNodeHighlight],
  );

  const handleExpandMultipleTargets = useCallback(
    async (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodIds: string[],
      callId: string,
      isAsyncEvent = false,
      isCrossService = false,
      isAsyncBoundary = false,
    ) => {
      onError(null);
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
            const edge = buildEdge(sourceMethodId, relativeLine, targetId, {
              isAsyncEvent,
              isCrossService,
              isAsyncBoundary,
            });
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
        onError(err instanceof Error ? err.message : 'Erro ao abrir implementações');
      } finally {
        setLoadingCallId((current) => (current === loadingKey ? null : current));
      }
    },
    [createFlowNode, onError, pulseNodeHighlight],
  );

  const handleExpandCaller = useCallback(
    async (targetMethodId: string, callerMethodId: string) => {
      onError(null);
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
              isCrossService: match.isCrossService,
              isAsyncBoundary: match.isAsyncBoundary,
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
        onError(err instanceof Error ? err.message : 'Erro ao abrir método chamador');
      } finally {
        setLoadingCallerId((current) => (current === targetMethodId ? null : current));
      }
    },
    [createFlowNode, onError, pulseNodeHighlight],
  );

  const handleExpandAllCallers = useCallback(
    async (targetMethodId: string, callerMethodIds: string[]) => {
      if (callerMethodIds.length === 0) {
        return;
      }
      onError(null);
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
                isCrossService: match.isCrossService,
                isAsyncBoundary: match.isAsyncBoundary,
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
        onError(err instanceof Error ? err.message : 'Erro ao abrir chamadores');
      } finally {
        setLoadingCallerId((current) => (current === targetMethodId ? null : current));
      }
    },
    [createFlowNode, onError, pulseNodeHighlight],
  );

  const handleAutoExpand = useCallback(
    async (methodId: string, maxDepth: number, includeTrivialAccessors = false) => {
      onError(null);
      onNotice(null);
      setExpandingNodeId(methodId);

      try {
        const response = await expandMethodGraph(methodId, maxDepth, 30, includeTrivialAccessors);
        pushHistory();

        const nextEdges = [...edgesRef.current];
        for (const dto of response.edges) {
          const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
            isAsyncEvent: Boolean(dto.isAsyncEvent),
            isCrossService: Boolean(dto.isCrossService),
            isAsyncBoundary: Boolean(dto.isAsyncBoundary),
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
          onNotice(
            `Auto-expansão limitada a ${response.methods.length} nós para manter o canvas legível.`,
          );
        }
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Erro ao expandir fluxo');
      } finally {
        setExpandingNodeId((current) => (current === methodId ? null : current));
      }
    },
    [createFlowNode, onError, onNotice, pulseNodeHighlight],
  );

  expandTargetRef.current = (src, line, tgt, cid, isAsyncEvent, isCrossService, isAsyncBoundary) => {
    void handleExpandTarget(src, line, tgt, cid, isAsyncEvent, isCrossService, isAsyncBoundary);
  };
  expandMultipleRef.current = (src, line, tgts, cid, isAsyncEvent, isCrossService, isAsyncBoundary) => {
    void handleExpandMultipleTargets(src, line, tgts, cid, isAsyncEvent, isCrossService, isAsyncBoundary);
  };
  expandCallerRef.current = (tgt, caller) => {
    void handleExpandCaller(tgt, caller);
  };
  expandAllCallersRef.current = (tgt, callers) => {
    void handleExpandAllCallers(tgt, callers);
  };
  const handleTraceDataFlow = useCallback(
    async (methodId: string, symbol: string) => {
      onError(null);
      try {
        const openIds = nodesRef.current.map((n) => n.id);
        const result = await traceMethodDataFlow(methodId, symbol, openIds);
        const nextMap: Record<string, NodeDataFlowInfo> = {};
        for (const item of result.nodes) {
          nextMap[item.methodId] = {
            trackedSymbols: item.trackedSymbols,
            lines: item.lines,
          };
        }
        setDataFlowByNodeId(nextMap);
        setActiveDataFlowSummary({
          rootSymbol: result.rootSymbol,
          nodeCount: result.nodeCount,
          totalLineMatches: result.totalLineMatches,
        });
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Erro ao rastrear fluxo de dados');
      }
    },
    [onError],
  );

  const handleClearDataFlow = useCallback(() => {
    setDataFlowByNodeId({});
    setActiveDataFlowSummary(null);
  }, []);

  const handleAnalyzeImpact = useCallback(
    async (targetMethodId: string) => {
      onError(null);
      onNotice(null);
      setAnalyzingImpactNodeId(targetMethodId);
      try {
        const result = await analyzeMethodImpact(targetMethodId, 6, 40);
        pushHistory();

        const nextEdges = [...edgesRef.current];
        for (const dto of result.edges) {
          const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
            isAsyncEvent: Boolean(dto.isAsyncEvent),
            isCrossService: Boolean(dto.isCrossService),
            isAsyncBoundary: Boolean(dto.isAsyncBoundary),
          });
          if (!nextEdges.some((e) => e.id === edge.id)) {
            nextEdges.push(edge);
          }
        }

        const nextNodes = [...nodesRef.current];
        for (const detail of result.methods) {
          if (!nextNodes.some((n) => n.id === detail.id)) {
            nextNodes.push(createFlowNode(detail, computeRootNodePosition(nextNodes)));
          }
        }

        const laidOut = autoLayoutGraph(nextNodes, nextEdges);
        setNodes(laidOut);
        setEdges(nextEdges);
        setFitViewNonce((n) => n + 1);
        pulseNodeHighlight(targetMethodId);

        const targetDetail = result.methods.find((m) => m.id === targetMethodId);
        const targetLabel = targetDetail
          ? `${targetDetail.className}#${targetDetail.methodName}`
          : targetMethodId;
        const entryPointLabels = result.impactedEntryPoints.map(
          (ep) => ep.httpRoute ?? `${ep.className}#${ep.methodName}`,
        );

        setActiveImpactSummary({
          targetLabel,
          affectedCallerCount: result.affectedCallerCount,
          entryPointLabels,
          truncated: result.truncated,
        });
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Erro ao calcular Blast Radius');
      } finally {
        setAnalyzingImpactNodeId((current) => (current === targetMethodId ? null : current));
      }
    },
    [createFlowNode, onError, onNotice, pulseNodeHighlight],
  );

  const handleClearImpact = useCallback(() => {
    setActiveImpactSummary(null);
  }, []);

  autoExpandRef.current = (mid, depth, includeTrivialAccessors) => {
    void handleAutoExpand(mid, depth, includeTrivialAccessors);
  };
  analyzeImpactRef.current = (mid) => {
    void handleAnalyzeImpact(mid);
  };
  traceDataFlowRef.current = (mid, sym) => {
    void handleTraceDataFlow(mid, sym);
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
            isCrossService: Boolean(pe.isCrossService),
            isAsyncBoundary: Boolean(pe.isAsyncBoundary),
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

  const refreshOpenNodes = useCallback(async () => {
    const openIds = nodesRef.current.map((n) => n.id);
    if (openIds.length === 0) {
      return;
    }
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
  }, []);

  const handleOpenRootMethod = useCallback(
    async (method: MethodSummaryDto) => {
      onError(null);
      const existing = nodesRef.current.find((n) => n.id === method.id);
      if (existing) {
        pulseNodeHighlight(method.id);
        setFocusNodeId(method.id);
        return;
      }

      try {
        const detail = await getMethodDetail(method.id);
        pushHistory();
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
        onError(err instanceof Error ? err.message : 'Erro ao abrir método');
      }
    },
    [createFlowNode, onError, pulseNodeHighlight],
  );

  const handleOpenMethodById = useCallback(
    async (methodId: string, action: 'open' | 'expand' | 'impact' = 'open') => {
      onError(null);
      if (action === 'impact') {
        await handleAnalyzeImpact(methodId);
        return;
      }
      if (action === 'expand') {
        await handleAutoExpand(methodId, 2);
        return;
      }

      const existing = nodesRef.current.find((n) => n.id === methodId);
      if (existing) {
        pulseNodeHighlight(methodId);
        setFocusNodeId(methodId);
        return;
      }

      try {
        const detail = await getMethodDetail(methodId);
        pushHistory();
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
        onError(err instanceof Error ? err.message : 'Erro ao abrir método');
      }
    },
    [createFlowNode, handleAnalyzeImpact, handleAutoExpand, onError, pulseNodeHighlight],
  );

  const handleOpenArchitectureBridges = useCallback(
    async (bridges: ArchitectureBridgeDto[], replaceCanvas = false) => {
      if (bridges.length === 0) {
        return;
      }
      onError(null);
      onNotice(null);

      try {
        const uniqueIds = new Set<string>();
        for (const b of bridges) {
          uniqueIds.add(b.sourceMethodId);
          uniqueIds.add(b.targetMethodId);
        }

        const baseNodes = replaceCanvas ? [] : [...nodesRef.current];
        const baseEdges = replaceCanvas ? [] : [...edgesRef.current];

        const missingIds = [...uniqueIds].filter(
          (id) => !baseNodes.some((existing) => existing.id === id),
        );
        const fetchedDetails = await Promise.all(missingIds.map((id) => getMethodDetail(id)));

        for (const detail of fetchedDetails) {
          if (!baseNodes.some((n) => n.id === detail.id)) {
            baseNodes.push(createFlowNode(detail, computeRootNodePosition(baseNodes)));
          }
        }

        for (const b of bridges) {
          const isAsyncEvent = b.kind === 'EVENT';
          const isCrossService =
            b.kind === 'CROSS_SERVICE_HTTP' || b.kind === 'CROSS_SERVICE_BROKER';
          const edge = buildEdge(b.sourceMethodId, b.relativeLine, b.targetMethodId, {
            isAsyncEvent,
            isCrossService,
          });
          if (!baseEdges.some((e) => e.id === edge.id)) {
            baseEdges.push(edge);
          }
        }

        const laidOut = autoLayoutGraph(baseNodes, baseEdges);
        pushHistory();
        setNodes(laidOut);
        setEdges(baseEdges);
        if (replaceCanvas) {
          setNoteNodes([]);
          setCollapsedNodeIds(new Set());
          onActiveFlowCleared();
          setTraceInfoByNodeId({});
          setActiveTraceSummary(null);
        }
        setFitViewNonce((n) => n + 1);
        pulseNodeHighlight(bridges[0].targetMethodId);
        onNotice(
          bridges.length === 1
            ? `Ponte aberta no Canvas: ${bridges[0].sourceClassName}#${bridges[0].sourceMethodName} → ${bridges[0].targetClassName}#${bridges[0].targetMethodName}.`
            : `${bridges.length} pontes abertas no Canvas de Métodos.`,
        );
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Erro ao abrir pontes no Canvas');
      }
    },
    [createFlowNode, onActiveFlowCleared, onError, onNotice, pulseNodeHighlight],
  );

  const handleOpenAtLocation = useCallback(
    async (filePath: string, line: number) => {
      onError(null);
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
        onError(
          err instanceof Error
            ? err.message
            : `Nenhum método localizado em ${filePath}:${line}`,
        );
      }
    },
    [createFlowNode, onError, pulseNodeHighlight],
  );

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
        isCrossService: e.data?.isCrossService,
        isAsyncBoundary: e.data?.isAsyncBoundary,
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
      onError(null);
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
          isCrossService: Boolean(dto.isCrossService),
          isAsyncBoundary: Boolean(dto.isAsyncBoundary),
        });
        if (!baseEdges.some((e) => e.id === edge.id)) {
          baseEdges.push(edge);
        }
      }

      const laidOut = autoLayoutGraph(baseNodes, baseEdges);
      pushHistory();
      setNodes(laidOut);
      setEdges(baseEdges);
      if (replaceCanvas) {
        setNoteNodes([]);
        setCollapsedNodeIds(new Set());
        onActiveFlowCleared();
        setTraceInfoByNodeId({});
        setActiveTraceSummary(null);
      }
      setFitViewNonce((n) => n + 1);
      pulseNodeHighlight(result.toMethodId);
      onNotice(
        `${result.pathCount} caminho(s) encontrado(s) (${result.methods.length} métodos)${result.truncated ? ' — limitado aos mais curtos' : ''}.`,
      );
    },
    [createFlowNode, onActiveFlowCleared, onError, onNotice, pulseNodeHighlight],
  );

  const handleApplyGitDiff = useCallback(
    (result: GitDiffResponse, mode: 'graph-replace' | 'graph-merge' | 'overlay-only') => {
      onError(null);
      onNotice(null);

      const nextDiffMap: Record<string, NodeDiffInfo> = {};
      for (const item of result.changedMethods) {
        nextDiffMap[item.methodId] = {
          changeKind: item.changeKind,
          addedLineCount: item.addedLineCount,
          deletedLineCount: item.deletedLineCount,
          addedRelativeLines: item.addedRelativeLines,
          deletedHunks: item.deletedHunks ?? [],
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
      pushHistory();
      setNodes(laidOut);
      setEdges(baseEdges);
      if (replaceCanvas) {
        setNoteNodes([]);
        setCollapsedNodeIds(new Set());
        onActiveFlowCleared();
        setTraceInfoByNodeId({});
        setActiveTraceSummary(null);
      }
      setFitViewNonce((n) => n + 1);
    },
    [createFlowNode, onActiveFlowCleared, onError, onNotice],
  );

  const handleClearGitDiff = useCallback(() => {
    setDiffInfoByNodeId({});
    setActiveDiffSummary(null);
  }, []);

  const handleToggleInlineDiff = useCallback(() => {
    let nextShow = true;
    setActiveDiffSummary((prev) => {
      if (!prev) {
        return prev;
      }
      nextShow = prev.showInlineDiff === false;
      return { ...prev, showInlineDiff: nextShow };
    });
    setDiffInfoByNodeId((prev) => {
      const next: Record<string, NodeDiffInfo> = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = { ...v, showInlineDiff: nextShow };
      }
      return next;
    });
  }, []);

  const handleApplyFlowTimeMachine = useCallback(
    (result: FlowTimeMachineResponse, showInlineDiff = true) => {
      onError(null);
      onNotice(null);

      const nextDiffMap: Record<string, NodeDiffInfo> = {};
      const nextNodes: MethodFlowNode[] = [];
      for (const item of result.nodes) {
        if (!nextNodes.some((n) => n.id === item.method.id)) {
          nextNodes.push(createFlowNode(item.method, computeRootNodePosition(nextNodes)));
        }
        if (item.status === 'ADDED' || item.status === 'MODIFIED' || item.status === 'REMOVED') {
          nextDiffMap[item.methodId] = {
            changeKind: item.status,
            addedLineCount: item.addedLineCount,
            deletedLineCount: item.deletedLineCount,
            addedRelativeLines: item.addedRelativeLines,
            deletedHunks: item.deletedHunks ?? [],
            showInlineDiff,
          };
        }
      }

      const nextEdges: MethodFlowEdge[] = [];
      for (const dto of result.edges) {
        const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
          isAsyncEvent: Boolean(dto.isAsyncEvent),
          isCrossService: Boolean(dto.isCrossService),
          isAsyncBoundary: Boolean(dto.isAsyncBoundary),
          diffStatus: dto.status === 'ADDED' || dto.status === 'REMOVED' ? dto.status : undefined,
        });
        if (!nextEdges.some((e) => e.id === edge.id)) {
          nextEdges.push(edge);
        }
      }

      const laidOut = autoLayoutGraph(nextNodes, nextEdges);
      pushHistory();
      setNodes(laidOut);
      setEdges(nextEdges);
      setNoteNodes([]);
      setCollapsedNodeIds(new Set());
      onActiveFlowCleared();
      setTraceInfoByNodeId({});
      setActiveTraceSummary(null);
      setDiffInfoByNodeId(nextDiffMap);
      setActiveDiffSummary({
        mode: 'time-machine',
        baseRef: result.baseRef,
        targetRef: result.targetRef,
        currentBranch: result.targetRef,
        changedMethodCount:
          result.addedNodeCount + result.removedNodeCount + result.modifiedNodeCount,
        changedFileCount: result.nodes.length,
        addedNodeCount: result.addedNodeCount,
        removedNodeCount: result.removedNodeCount,
        modifiedNodeCount: result.modifiedNodeCount,
        showInlineDiff,
      });
      setFitViewNonce((n) => n + 1);
      pulseNodeHighlight(result.rootMethodId);
    },
    [createFlowNode, onActiveFlowCleared, onError, onNotice, pulseNodeHighlight, pushHistory],
  );

  const handleApplyTelemetry = useCallback(
    (
      result: TelemetryTraceResponse,
      mode: 'graph-replace' | 'graph-merge' | 'overlay-only',
    ) => {
      onError(null);
      onNotice(null);

      const nextTelemetryMap: Record<string, NodeTelemetryInfo> = {};
      for (const item of result.methods) {
        nextTelemetryMap[item.methodId] = {
          totalDurationMs: item.totalDurationMs,
          selfDurationMs: item.selfDurationMs,
          spanCount: item.spanCount,
          sharePercent: item.sharePercent,
          isBottleneck: item.isBottleneck,
          hasError: item.hasError,
        };
      }
      setTelemetryInfoByNodeId(nextTelemetryMap);

      const bottleneckEntry = result.bottleneckMethodId
        ? result.methods.find((m) => m.methodId === result.bottleneckMethodId)
        : undefined;
      const bottleneckLabel = bottleneckEntry
        ? `${bottleneckEntry.method.className}#${bottleneckEntry.method.methodName} (${Math.round(bottleneckEntry.selfDurationMs)}ms self)`
        : null;

      setActiveTelemetrySummary({
        format: result.format,
        totalDurationMs: result.totalTraceDurationMs,
        matchedSpans: result.matchedSpans,
        totalSpans: result.totalSpans,
        bottleneckLabel,
      });

      if (mode === 'overlay-only') {
        if (result.bottleneckMethodId) {
          pulseNodeHighlight(result.bottleneckMethodId);
        }
        return;
      }

      const replaceCanvas = mode === 'graph-replace';
      const baseNodes = replaceCanvas ? [] : [...nodesRef.current];
      const baseEdges = replaceCanvas ? [] : [...edgesRef.current];

      for (const item of result.methods) {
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
      pushHistory();
      setNodes(laidOut);
      setEdges(baseEdges);
      if (replaceCanvas) {
        setNoteNodes([]);
        setCollapsedNodeIds(new Set());
        onActiveFlowCleared();
        setTraceInfoByNodeId({});
        setActiveTraceSummary(null);
      }
      setFitViewNonce((n) => n + 1);
      if (result.bottleneckMethodId) {
        pulseNodeHighlight(result.bottleneckMethodId);
      }
    },
    [createFlowNode, onActiveFlowCleared, onError, onNotice, pulseNodeHighlight, pushHistory],
  );

  const handleClearTelemetry = useCallback(() => {
    setTelemetryInfoByNodeId({});
    setActiveTelemetrySummary(null);
  }, []);

  const handleApplyStacktrace = useCallback(
    (result: StacktraceResolveResponse, replaceCanvas: boolean) => {
      onError(null);
      onNotice(null);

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
      pushHistory();
      setNodes(laidOut);
      setEdges(baseEdges);
      if (replaceCanvas) {
        setCollapsedNodeIds(new Set());
        onActiveFlowCleared();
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
    [createFlowNode, onActiveFlowCleared, onError, onNotice, pulseNodeHighlight, traceInfoByNodeId],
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
              isCrossService: edge.data.isCrossService,
              isAsyncBoundary: edge.data.isAsyncBoundary,
            })
          : edge,
      ),
    );
  }, []);

  const handleAutoLayout = useCallback(() => {
    pushHistory();
    setNodes((prev) => autoLayoutGraph(prev, edgesRef.current));
    setFitViewNonce((n) => n + 1);
  }, [pushHistory]);

  const handleFitView = useCallback(() => {
    setFitViewNonce((n) => n + 1);
  }, []);

  const resetOverlays = useCallback(() => {
    setTraceInfoByNodeId({});
    setActiveTraceSummary(null);
    setDiffInfoByNodeId({});
    setActiveDiffSummary(null);
    setDataFlowByNodeId({});
    setActiveDataFlowSummary(null);
    setActiveImpactSummary(null);
    setSpotlightNodeId(null);
    setTelemetryInfoByNodeId({});
    setActiveTelemetrySummary(null);
  }, []);

  const handleClearCanvas = useCallback(() => {
    if (nodesRef.current.length > 0 || noteNodesRef.current.length > 0) {
      pushHistory();
    }
    setNodes([]);
    setNoteNodes([]);
    setEdges([]);
    setCollapsedNodeIds(new Set());
    setCollapsedGroupIds(new Set());
    setNoiseFilters(DEFAULT_CANVAS_NOISE_FILTERS);
    setGroupBy('none');
    setHighlightedNodeId(null);
    setHoveredNodeId(null);
    setHoveredCallLine(null);
    setFocusNodeId(null);
    onActiveFlowCleared();
    resetOverlays();
    onNotice(null);
  }, [onActiveFlowCleared, onNotice, pushHistory, resetOverlays]);

  // Global keyboard shortcuts: Undo/Redo (Ctrl+Z/Y), Spotlight (F / Esc), Connected Navigation (Alt+Left/Right)
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) {
        return false;
      }
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || target.isContentEditable;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (event.key === 'Escape' && spotlightNodeIdRef.current !== null) {
        setSpotlightNodeId(null);
        return;
      }

      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'f') {
        const candidateId =
          hoveredNodeIdRef.current ?? highlightedNodeIdRef.current ?? spotlightNodeIdRef.current;
        if (candidateId) {
          event.preventDefault();
          handleToggleSpotlight(candidateId);
        }
        return;
      }

      if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        const anchorId =
          highlightedNodeIdRef.current ??
          hoveredNodeIdRef.current ??
          spotlightNodeIdRef.current ??
          nodesRef.current[0]?.id;
        if (!anchorId) {
          return;
        }
        const nextId =
          event.key === 'ArrowRight'
            ? edgesRef.current.find((e) => e.source === anchorId && e.target !== anchorId)?.target
            : edgesRef.current.find((e) => e.target === anchorId && e.source !== anchorId)?.source;
        if (nextId) {
          event.preventDefault();
          pulseNodeHighlight(nextId);
          setFocusNodeId(nextId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleRedo, handleToggleSpotlight, handleUndo, pulseNodeHighlight]);

  const openNodeIds = useMemo(() => nodes.map((n) => n.id), [nodes]);
  const openNodeIdsKey = useMemo(() => openNodeIds.join('\n'), [openNodeIds]);

  useEffect(() => {
    if (!isDatabaseLensActive) {
      setDatabaseImpact(null);
      return;
    }
    if (openNodeIds.length === 0) {
      setDatabaseImpact({
        analyzedMethodCount: 0,
        tableCount: 0,
        tables: [],
        accessesByMethodId: {},
      });
      return;
    }
    let cancelled = false;
    void analyzeDatabaseImpact(openNodeIds)
      .then((res) => {
        if (!cancelled) {
          setDatabaseImpact(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : 'Erro ao analisar impacto em banco de dados');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isDatabaseLensActive, openNodeIdsKey, onError]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleDatabaseLens = useCallback(() => {
    setIsDatabaseLensActive((prev) => !prev);
  }, []);

  const handleClearDatabaseLens = useCallback(() => {
    setIsDatabaseLensActive(false);
    setDatabaseImpact(null);
  }, []);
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

  const spotlightChainIds = useMemo(
    () => (spotlightNodeId ? collectConnectedChainIds(spotlightNodeId, edges) : null),
    [spotlightNodeId, edges],
  );

  const activeSpotlightSummary = useMemo<ActiveSpotlightSummary | null>(() => {
    if (!spotlightNodeId || !spotlightChainIds) {
      return null;
    }
    const target = nodes.find((n) => n.id === spotlightNodeId);
    if (!target) {
      return null;
    }
    return {
      nodeLabel: `${target.data.method.className}#${target.data.method.methodName}`,
      chainCount: spotlightChainIds.size,
      totalNodes: nodes.length,
    };
  }, [spotlightNodeId, spotlightChainIds, nodes]);

  const decoratedNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          isHighlighted: node.id === highlightedNodeId,
          isSpotlighted: node.id === spotlightNodeId,
          isDimmed: spotlightChainIds !== null && !spotlightChainIds.has(node.id),
          isCollapsed: collapsedNodeIds.has(node.id),
          hasChildNodes: nodeIdsWithChildren.has(node.id),
          expandedTargetIds: openNodeIds,
          loadingCallId,
          loadingCallerId,
          isExpandingSubgraph: expandingNodeId === node.id,
          isAnalyzingImpact: analyzingImpactNodeId === node.id,
          idePreference,
          traceInfo: traceInfoByNodeId[node.id] ?? null,
          diffInfo: diffInfoByNodeId[node.id] ?? null,
          dataFlowInfo: dataFlowByNodeId[node.id] ?? null,
          telemetryInfo: telemetryInfoByNodeId[node.id] ?? null,
          dbAccesses: isDatabaseLensActive
            ? databaseImpact?.accessesByMethodId[node.id] ?? []
            : [],
          extraSourceHandleLines: extraHandleLinesByNode.get(node.id) ?? [],
        },
      })),
    [
      nodes,
      highlightedNodeId,
      spotlightNodeId,
      spotlightChainIds,
      collapsedNodeIds,
      nodeIdsWithChildren,
      openNodeIds,
      loadingCallId,
      loadingCallerId,
      expandingNodeId,
      analyzingImpactNodeId,
      idePreference,
      traceInfoByNodeId,
      diffInfoByNodeId,
      dataFlowByNodeId,
      telemetryInfoByNodeId,
      isDatabaseLensActive,
      databaseImpact,
      extraHandleLinesByNode,
    ],
  );

  const projectedCanvas = useMemo(
    () =>
      projectCanvasGraph({
        methodNodes: decoratedNodes,
        edges,
        groupBy,
        collapsedGroupIds,
        noiseFilters,
        spotlightNodeId,
        onToggleGroupCollapse: handleToggleGroupCollapse,
      }),
    [
      decoratedNodes,
      edges,
      groupBy,
      collapsedGroupIds,
      noiseFilters,
      spotlightNodeId,
      handleToggleGroupCollapse,
    ],
  );

  const allCanvasNodes = useMemo<CanvasFlowNode[]>(
    () => [...projectedCanvas.groupNodes, ...projectedCanvas.visibleMethodNodes, ...noteNodes],
    [projectedCanvas.groupNodes, projectedCanvas.visibleMethodNodes, noteNodes],
  );

  const decoratedEdges = useMemo(
    () =>
      decorateEdgesForHover(
        projectedCanvas.projectedEdges,
        hoveredNodeId,
        hoveredCallLine,
        projectedCanvas.effectiveSpotlightIds,
      ),
    [
      projectedCanvas.projectedEdges,
      projectedCanvas.effectiveSpotlightIds,
      hoveredNodeId,
      hoveredCallLine,
    ],
  );

  return {
    nodes,
    noteNodes,
    edges,
    groupBy,
    collapsedNodeIds,
    collapsedGroupIds,
    noiseFilters,
    hiddenByFilterCount: projectedCanvas.hiddenByFilterCount,
    collapsedMethodCount: projectedCanvas.collapsedMethodCount,
    focusNodeId,
    setFocusNodeId,
    highlightedNodeId,
    fitViewNonce,
    canUndo,
    canRedo,
    activeTraceSummary,
    activeDiffSummary,
    activeDataFlowSummary,
    activeImpactSummary,
    activeSpotlightSummary,
    activeTelemetrySummary,
    isDatabaseLensActive,
    databaseImpact,
    decoratedNodes,
    allCanvasNodes,
    decoratedEdges,
    nodesRef,
    isHydratingCanvasRef,
    onNodesChange,
    onEdgesChange,
    handleUndo,
    handleRedo,
    handleClearSpotlight,
    handleAddNote,
    handleCycleGroupBy,
    handleSetGroupBy,
    handleToggleGroupCollapse,
    handleExpandAllGroups,
    handleToggleNoiseFilter,
    handleResetNoiseFilters,
    handleCloseNode,
    handleOpenRootMethod,
    handleOpenMethodById,
    handleOpenArchitectureBridges,
    handleOpenAtLocation,
    handleFocusOpenNode,
    handleApplyPaths,
    handleApplyGitDiff,
    handleApplyFlowTimeMachine,
    handleToggleInlineDiff,
    handleClearGitDiff,
    handleApplyTelemetry,
    handleClearTelemetry,
    handleApplyStacktrace,
    handleClearTraceHighlight,
    handleTraceDataFlow,
    handleClearDataFlow,
    handleAnalyzeImpact,
    handleClearImpact,
    handleToggleDatabaseLens,
    handleClearDatabaseLens,
    handleAutoLayout,
    handleFitView,
    handleClearCanvas,
    resetOverlays,
    restoreCanvasSnapshot,
    refreshOpenNodes,
    buildCurrentSnapshot,
  };
}

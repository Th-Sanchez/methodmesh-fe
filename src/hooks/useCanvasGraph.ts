import { useCallback, useMemo, useRef, useState } from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  type NodeChange,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import {
  analyzeMethodImpact,
  expandMethodGraph,
  getMethodDetail,
  locateMethod,
  traceMethodDataFlow,
} from '../api/client';
import { buildEdge, decorateEdgesForHover, findCallerCallMatches } from '../canvas/edges';
import { buildGroupBackdropNodes } from '../canvas/grouping';
import {
  autoLayoutGraph,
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
  NodeTraceInfo,
  NoteFlowNode,
} from '../canvas/types';
import type {
  ActiveDataFlowSummary,
  ActiveDiffSummary,
  ActiveImpactSummary,
  ActiveTraceSummary,
} from '../components/StatusBanners';
import type {
  GitDiffResponse,
  MethodDetailResponse,
  MethodPathsResponse,
  MethodSummaryDto,
  StacktraceResolveResponse,
} from '../types/api';
import type { CanvasSnapshot, GroupByMode, NoteTone, PersistedNote } from '../utils/canvasStorage';
import type { IdePreference } from '../utils/ideLinks';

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

  const nodesRef = useRef<MethodFlowNode[]>(nodes);
  nodesRef.current = nodes;

  const noteNodesRef = useRef<NoteFlowNode[]>(noteNodes);
  noteNodesRef.current = noteNodes;

  const edgesRef = useRef<MethodFlowEdge[]>(edges);
  edgesRef.current = edges;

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
        extraSourceHandleLines: [],
        onExpandTarget: (src, line, tgt, cid, isAsyncEvent) =>
          expandTargetRef.current(src, line, tgt, cid, isAsyncEvent),
        onExpandMultipleTargets: (src, line, tgts, cid, isAsyncEvent) =>
          expandMultipleRef.current(src, line, tgts, cid, isAsyncEvent),
        onExpandCaller: (tgt, caller) => expandCallerRef.current(tgt, caller),
        onExpandAllCallers: (tgt, callers) => expandAllCallersRef.current(tgt, callers),
        onAnalyzeImpact: (mid) => analyzeImpactRef.current(mid),
        onAutoExpand: (mid, depth) => autoExpandRef.current(mid, depth),
        onInspectType,
        onTraceDataFlow: (mid, sym) => traceDataFlowRef.current(mid, sym),
        onOpenInIde,
        onToggleCollapse: handleToggleCollapse,
        onCloseNode: handleCloseNode,
        onCloseSubtree: handleCloseSubtree,
        onHoverNode: setHoveredNodeId,
        onHoverCallLine: handleHoverCallLine,
      },
    }),
    [onInspectType, onOpenInIde, handleToggleCollapse, handleCloseNode, handleCloseSubtree, handleHoverCallLine],
  );

  const handleExpandTarget = useCallback(
    async (
      sourceMethodId: string,
      relativeLine: number,
      targetMethodId: string,
      callId: string,
      isAsyncEvent = false,
    ) => {
      onError(null);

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
    async (methodId: string, maxDepth: number) => {
      onError(null);
      onNotice(null);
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

        const nextEdges = [...edgesRef.current];
        for (const dto of result.edges) {
          const edge = buildEdge(dto.sourceMethodId, dto.relativeLine, dto.targetMethodId, {
            isAsyncEvent: Boolean(dto.isAsyncEvent),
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

  autoExpandRef.current = (mid, depth) => {
    void handleAutoExpand(mid, depth);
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
            })
          : edge,
      ),
    );
  }, []);

  const handleAutoLayout = useCallback(() => {
    setNodes((prev) => autoLayoutGraph(prev, edgesRef.current));
    setFitViewNonce((n) => n + 1);
  }, []);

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
    onActiveFlowCleared();
    resetOverlays();
    onNotice(null);
  }, [onActiveFlowCleared, onNotice, resetOverlays]);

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
          isAnalyzingImpact: analyzingImpactNodeId === node.id,
          idePreference,
          traceInfo: traceInfoByNodeId[node.id] ?? null,
          diffInfo: diffInfoByNodeId[node.id] ?? null,
          dataFlowInfo: dataFlowByNodeId[node.id] ?? null,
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
      analyzingImpactNodeId,
      idePreference,
      traceInfoByNodeId,
      diffInfoByNodeId,
      dataFlowByNodeId,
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

  const decoratedEdges = useMemo(
    () => decorateEdgesForHover(edges, hoveredNodeId, hoveredCallLine),
    [edges, hoveredNodeId, hoveredCallLine],
  );

  return {
    nodes,
    noteNodes,
    edges,
    groupBy,
    collapsedNodeIds,
    focusNodeId,
    setFocusNodeId,
    highlightedNodeId,
    fitViewNonce,
    activeTraceSummary,
    activeDiffSummary,
    activeDataFlowSummary,
    activeImpactSummary,
    decoratedNodes,
    allCanvasNodes,
    decoratedEdges,
    nodesRef,
    isHydratingCanvasRef,
    onNodesChange,
    onEdgesChange,
    handleAddNote,
    handleCycleGroupBy,
    handleCloseNode,
    handleOpenRootMethod,
    handleOpenAtLocation,
    handleFocusOpenNode,
    handleApplyPaths,
    handleApplyGitDiff,
    handleClearGitDiff,
    handleApplyStacktrace,
    handleClearTraceHighlight,
    handleTraceDataFlow,
    handleClearDataFlow,
    handleAnalyzeImpact,
    handleClearImpact,
    handleAutoLayout,
    handleFitView,
    handleClearCanvas,
    resetOverlays,
    restoreCanvasSnapshot,
    refreshOpenNodes,
    buildCurrentSnapshot,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchHealth,
  getProjectEventsUrl,
  getProjectStatus,
  loadProject,
  reloadProject,
  searchMethods,
} from '../api/client';
import type { MethodFlowEdge, MethodFlowNode, NoteFlowNode } from '../canvas/types';
import type {
  MethodSummaryDto,
  ProjectReloadEventDto,
  ProjectStatusResponse,
} from '../types/api';
import {
  type CanvasSnapshot,
  type GroupByMode,
  type SavedFlow,
  deleteSavedFlow,
  loadAutoSavedCanvas,
  loadSavedFlows,
  saveAutoSavedCanvas,
  upsertSavedFlow,
} from '../utils/canvasStorage';
import { getRecentProjects, saveRecentProject } from '../utils/recentProjects';

declare global {
  interface Window {
    __methodMeshIdeOpenFile?: (filePath: string, line: number) => void;
    __methodMeshOpenAt?: (filePath: string, line: number) => void;
  }
}

interface UseProjectWorkspaceOptions {
  nodes: MethodFlowNode[];
  noteNodes: NoteFlowNode[];
  edges: MethodFlowEdge[];
  collapsedNodeIds: Set<string>;
  groupBy: GroupByMode;
  nodesRef: React.RefObject<MethodFlowNode[]>;
  isHydratingCanvasRef: React.RefObject<boolean>;
  activeFlowId: string | null;
  setActiveFlowId: React.Dispatch<React.SetStateAction<string | null>>;
  setBannerError: (message: string | null) => void;
  setBannerNotice: (message: string | null) => void;
  restoreCanvasSnapshot: (snapshot: CanvasSnapshot | null) => Promise<void>;
  refreshOpenNodes: () => Promise<void>;
  buildCurrentSnapshot: () => CanvasSnapshot;
  resetOverlays: () => void;
  openAtLocation: (filePath: string, line: number) => Promise<void>;
  onToggleSearchShortcut: () => void;
}

export function useProjectWorkspace({
  nodes,
  noteNodes,
  edges,
  collapsedNodeIds,
  groupBy,
  nodesRef,
  isHydratingCanvasRef,
  activeFlowId,
  setActiveFlowId,
  setBannerError,
  setBannerNotice,
  restoreCanvasSnapshot,
  refreshOpenNodes,
  buildCurrentSnapshot,
  resetOverlays,
  openAtLocation,
  onToggleSearchShortcut,
}: UseProjectWorkspaceOptions) {
  const [apiOnline, setApiOnline] = useState(false);
  const [projectStatus, setProjectStatus] = useState<ProjectStatusResponse | null>(null);
  const [entryPoints, setEntryPoints] = useState<MethodSummaryDto[]>([]);
  const [projectPathInput, setProjectPathInput] = useState('');
  const [recentProjects, setRecentProjects] = useState<string[]>(() => getRecentProjects());
  const [savedFlows, setSavedFlows] = useState<SavedFlow[]>([]);

  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoadingProject, setIsLoadingProject] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);

  const projectStatusRef = useRef<ProjectStatusResponse | null>(projectStatus);
  projectStatusRef.current = projectStatus;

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
            await openAtLocation(openFile, parsedLine);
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
  }, [openAtLocation, restoreCanvasSnapshot, setBannerError]);

  useEffect(() => {
    void hydrateFromBackend();
  }, [hydrateFromBackend]);

  // Bidirectional JCEF IDE bridge: allow IntelliJ to open any file:line on the canvas
  useEffect(() => {
    window.__methodMeshOpenAt = (filePath: string, line: number) => {
      void openAtLocation(filePath, line);
    };
    return () => {
      delete window.__methodMeshOpenAt;
    };
  }, [openAtLocation]);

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
          const payload = JSON.parse(
            (rawEvent as MessageEvent<string>).data,
          ) as ProjectReloadEventDto;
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
          await refreshOpenNodes();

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
  }, [apiOnline, projectStatus?.loaded, projectStatus?.projectPath, refreshOpenNodes, setBannerNotice]);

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
  }, [nodes, noteNodes, edges, collapsedNodeIds, groupBy, projectStatus, isInitializing, isHydratingCanvasRef]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (!projectStatus?.loaded) {
          return;
        }
        event.preventDefault();
        onToggleSearchShortcut();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [projectStatus?.loaded, onToggleSearchShortcut]);

  const handleLoadProject = useCallback(
    async (path: string) => {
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
        resetOverlays();

        const autoSaved = loadAutoSavedCanvas(result.projectPath);
        if (autoSaved && (autoSaved.nodes.length > 0 || (autoSaved.notes?.length ?? 0) > 0)) {
          await restoreCanvasSnapshot(autoSaved);
        } else {
          await restoreCanvasSnapshot(null);
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao carregar projeto');
      } finally {
        setIsLoadingProject(false);
      }
    },
    [resetOverlays, restoreCanvasSnapshot, setActiveFlowId, setBannerError, setBannerNotice],
  );

  const handleReloadProject = useCallback(async () => {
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
      await refreshOpenNodes();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Erro ao recarregar índice');
    } finally {
      setIsReloading(false);
    }
  }, [refreshOpenNodes, setBannerError, setBannerNotice]);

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
    [activeFlowId, buildCurrentSnapshot, nodesRef, setActiveFlowId, setBannerNotice],
  );

  const handleLoadFlow = useCallback(
    async (flow: SavedFlow) => {
      setBannerError(null);
      setBannerNotice(null);
      setActiveFlowId(flow.id);
      await restoreCanvasSnapshot(flow.snapshot);
    },
    [restoreCanvasSnapshot, setActiveFlowId, setBannerError, setBannerNotice],
  );

  const handleDeleteFlow = useCallback(
    (flowId: string) => {
      const projectPath = projectStatusRef.current?.projectPath;
      if (!projectPath) {
        return;
      }
      const nextFlows = deleteSavedFlow(projectPath, flowId);
      setSavedFlows(nextFlows);
      setActiveFlowId((current) => (current === flowId ? null : current));
    },
    [setActiveFlowId],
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
    [restoreCanvasSnapshot, setActiveFlowId, setBannerError, setBannerNotice],
  );

  return {
    apiOnline,
    projectStatus,
    projectStatusRef,
    entryPoints,
    projectPathInput,
    setProjectPathInput,
    recentProjects,
    savedFlows,
    isInitializing,
    isLoadingProject,
    isReloading,
    isLiveConnected,
    hydrateFromBackend,
    handleLoadProject,
    handleReloadProject,
    handleSaveFlow,
    handleLoadFlow,
    handleDeleteFlow,
    handleImportSnapshot,
  };
}

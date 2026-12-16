import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteRepoFlow,
  fetchHealth,
  getProjectEventsUrl,
  getProjectStatus,
  getRepoFlow,
  initProjectConfig,
  listRepoFlows,
  loadProject,
  reloadProject,
  saveRepoFlow,
  searchMethods,
  setDemoMode,
} from '../api/client';
import type { MethodFlowEdge, MethodFlowNode, NoteFlowNode } from '../canvas/types';
import type {
  MethodSummaryDto,
  ProjectLoadResponse,
  ProjectReloadEventDto,
  ProjectStatusResponse,
  RepoFlowSummaryDto,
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
import { buildShareableFlowJson, parseShareableFlowJson } from '../utils/exportFlow';
import {
  type MeshProfile,
  deleteMeshProfile,
  getMeshProfiles,
  upsertMeshProfile,
} from '../utils/meshProfiles';
import { getRecentProjects, saveRecentProject } from '../utils/recentProjects';

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  return (
    normalized === '' ||
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '[::1]'
  );
}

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
  const [meshProfiles, setMeshProfiles] = useState<MeshProfile[]>(() => getMeshProfiles());
  const [savedFlows, setSavedFlows] = useState<SavedFlow[]>([]);
  const [repoFlows, setRepoFlows] = useState<RepoFlowSummaryDto[]>([]);

  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoadingProject, setIsLoadingProject] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isDemoActive, setIsDemoActive] = useState(false);

  const projectStatusRef = useRef<ProjectStatusResponse | null>(projectStatus);
  projectStatusRef.current = projectStatus;

  const handleEnterDemoMode = useCallback(async () => {
    setIsInitializing(true);
    setBannerError(null);
    try {
      setDemoMode(true);
      setIsDemoActive(true);
      setApiOnline(true);
      const demo = await import('../demo/demoRuntime');
      const status = demo.getDemoStatus();
      const loadRes = demo.getDemoLoadResponse();
      setProjectStatus(status);
      setProjectPathInput(status.projectPath ?? '');
      setEntryPoints(loadRes.entryPoints);
      setSavedFlows(loadSavedFlows(demo.DEMO_PROJECT_PATH));
      setRepoFlows([]);
      setActiveFlowId(null);
      resetOverlays();
      await restoreCanvasSnapshot(demo.getDemoInitialSnapshot());
      setBannerNotice(
        'Modo Demo Estático ativo (Zero-Install): explore o Cross-Service Mesh Java + Kotlin, Blast Radius, Data Flow, Diff e Telemetria sem backend local.',
      );
    } finally {
      setIsInitializing(false);
    }
  }, [resetOverlays, restoreCanvasSnapshot, setActiveFlowId, setBannerError, setBannerNotice]);

  const hydrateFromBackend = useCallback(async () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('demo') === 'true') {
      await handleEnterDemoMode();
      return;
    }

    setDemoMode(false);
    setIsDemoActive(false);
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
        const [epResponse, loadedRepoFlows] = await Promise.all([
          searchMethods({ onlyEntryPoints: true, limit: 150 }),
          listRepoFlows().catch(() => [] as RepoFlowSummaryDto[]),
        ]);
        setEntryPoints(epResponse.methods);
        setRepoFlows(loadedRepoFlows);

        const autoSaved = loadAutoSavedCanvas(status.projectPath);
        if (autoSaved && autoSaved.nodes.length > 0) {
          await restoreCanvasSnapshot(autoSaved);
        }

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
        setRepoFlows([]);
      }
    } catch (err) {
      const demoParam = urlParams.get('demo');
      if (demoParam !== 'false' && !isLocalHostname(window.location.hostname)) {
        await handleEnterDemoMode();
        return;
      }
      setApiOnline(false);
      setBannerError(
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar ao methodmesh-api em http://localhost:8080',
      );
    } finally {
      setIsInitializing(false);
    }
  }, [handleEnterDemoMode, openAtLocation, restoreCanvasSnapshot, setBannerError]);

  const handleExitDemoMode = useCallback(() => {
    setDemoMode(false);
    setIsDemoActive(false);
    setBannerNotice(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('demo')) {
      url.searchParams.delete('demo');
      window.history.replaceState({}, '', url.toString());
    }
    void hydrateFromBackend();
  }, [hydrateFromBackend, setBannerNotice]);

  useEffect(() => {
    void hydrateFromBackend();
  }, [hydrateFromBackend]);

  // Bidirectional IDE bridge: IntelliJ JCEF (window.__methodMeshOpenAt) & VS Code Webview (postMessage)
  useEffect(() => {
    window.__methodMeshOpenAt = (filePath: string, line: number) => {
      void openAtLocation(filePath, line);
    };
    const handlePostMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; filePath?: string; line?: number } | null;
      if (
        payload &&
        payload.type === 'methodmesh:openAt' &&
        typeof payload.filePath === 'string' &&
        typeof payload.line === 'number'
      ) {
        void openAtLocation(payload.filePath, payload.line);
      }
    };
    window.addEventListener('message', handlePostMessage);
    return () => {
      delete window.__methodMeshOpenAt;
      window.removeEventListener('message', handlePostMessage);
    };
  }, [openAtLocation]);

  // Live reload via backend File Watcher SSE stream
  useEffect(() => {
    if (!apiOnline || !projectStatus?.loaded || isDemoActive) {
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
            const modeTag = payload.incremental ? ' (incremental)' : '';
            setBannerNotice(`Live reload${modeTag}: ${fileLabel} atualizado no índice.`);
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
  }, [apiOnline, isDemoActive, projectStatus?.loaded, projectStatus?.projectPath, refreshOpenNodes, setBannerNotice]);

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
          isCrossService: e.data?.isCrossService,
          isAsyncBoundary: e.data?.isAsyncBoundary,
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
    async (path: string, additionalProjectPaths?: string[]) => {
      setDemoMode(false);
      setIsDemoActive(false);
      setIsLoadingProject(true);
      setBannerError(null);
      setBannerNotice(null);
      try {
        const result = await loadProject(path, undefined, additionalProjectPaths);
        setApiOnline(true);
        setProjectStatus({
          loaded: true,
          projectName: result.projectName,
          projectPath: result.projectPath,
          sourceRoots: result.sourceRoots,
          indexedAt: result.indexedAt,
          stats: result.stats,
          includeTests: Boolean(result.includeTests),
          additionalProjectPaths: result.additionalProjectPaths ?? [],
          configLoaded: Boolean(result.configLoaded),
          configPath: result.configPath ?? null,
          configWarnings: result.configWarnings ?? [],
          loadedFromCache: Boolean(result.loadedFromCache),
          indexDurationMs: result.indexDurationMs ?? 0,
        });
        setEntryPoints(result.entryPoints);
        setProjectPathInput(result.projectPath);
        setRecentProjects(saveRecentProject(result.projectPath));
        setSavedFlows(loadSavedFlows(result.projectPath));
        setRepoFlows(await listRepoFlows().catch(() => [] as RepoFlowSummaryDto[]));
        setActiveFlowId(null);
        resetOverlays();

        if (result.configWarnings && result.configWarnings.length > 0) {
          setBannerNotice(`Aviso em .methodmesh/config.json: ${result.configWarnings[0]}`);
        } else if (result.loadedFromCache) {
          setBannerNotice(
            `Restaurado do cache em disco em ${result.indexDurationMs ?? 0}ms (${result.stats.methodCount} métodos).`,
          );
        }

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

  const handleReloadProject = useCallback(
    async (includeTestsOverride?: boolean) => {
      setIsReloading(true);
      setBannerError(null);
      setBannerNotice(null);
      try {
        const result = await reloadProject(includeTestsOverride);
        setProjectStatus({
          loaded: true,
          projectName: result.projectName,
          projectPath: result.projectPath,
          sourceRoots: result.sourceRoots,
          indexedAt: result.indexedAt,
          stats: result.stats,
          includeTests: Boolean(result.includeTests),
          additionalProjectPaths: result.additionalProjectPaths ?? [],
          configLoaded: Boolean(result.configLoaded),
          configPath: result.configPath ?? null,
          configWarnings: result.configWarnings ?? [],
          loadedFromCache: Boolean(result.loadedFromCache),
          indexDurationMs: result.indexDurationMs ?? 0,
        });
        setEntryPoints(result.entryPoints);
        setRepoFlows(await listRepoFlows().catch(() => [] as RepoFlowSummaryDto[]));
        await refreshOpenNodes();
        if (result.configWarnings && result.configWarnings.length > 0) {
          setBannerNotice(`Aviso em .methodmesh/config.json: ${result.configWarnings[0]}`);
        } else if (includeTestsOverride !== undefined) {
          setBannerNotice(
            includeTestsOverride
              ? `Fontes de teste (src/test/java) incluídos no índice (${result.stats.methodCount} métodos).`
              : `Fontes de teste removidos do índice (${result.stats.methodCount} métodos).`,
          );
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao recarregar índice');
      } finally {
        setIsReloading(false);
      }
    },
    [refreshOpenNodes, setBannerError, setBannerNotice],
  );

  const handleToggleIncludeTests = useCallback(() => {
    const nextIncludeTests = !Boolean(projectStatusRef.current?.includeTests);
    void handleReloadProject(nextIncludeTests);
  }, [handleReloadProject]);

  const handleSaveRepoFlow = useCallback(
    async (name: string) => {
      const projectName = projectStatusRef.current?.projectName ?? 'methodmesh';
      if (nodesRef.current.length === 0) {
        return;
      }
      setBannerError(null);
      try {
        const snapshot = buildCurrentSnapshot();
        const json = buildShareableFlowJson(projectName, snapshot);
        const saved = await saveRepoFlow(name, json);
        const updatedList = await listRepoFlows();
        setRepoFlows(updatedList);
        setActiveFlowId(`repo:${saved.id}`);
        setBannerNotice(`Fluxo versionado salvo em ${saved.relativePath}.`);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao salvar fluxo no repositório');
      }
    },
    [buildCurrentSnapshot, nodesRef, setActiveFlowId, setBannerError, setBannerNotice],
  );

  const handleLoadRepoFlow = useCallback(
    async (flow: RepoFlowSummaryDto) => {
      setBannerError(null);
      setBannerNotice(null);
      try {
        const detail = await getRepoFlow(flow.id);
        const { snapshot } = parseShareableFlowJson(detail.content);
        setActiveFlowId(`repo:${flow.id}`);
        await restoreCanvasSnapshot(snapshot);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao abrir fluxo do repositório');
      }
    },
    [restoreCanvasSnapshot, setActiveFlowId, setBannerError, setBannerNotice],
  );

  const handleDeleteRepoFlow = useCallback(
    async (flowId: string) => {
      setBannerError(null);
      try {
        await deleteRepoFlow(flowId);
        setRepoFlows((prev) => prev.filter((f) => f.id !== flowId));
        setActiveFlowId((current) => (current === `repo:${flowId}` ? null : current));
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Erro ao remover fluxo do repositório');
      }
    },
    [setActiveFlowId, setBannerError],
  );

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

  const handleSaveMeshProfile = useCallback(
    (input: {
      id?: string | null;
      name: string;
      projectPath: string;
      additionalProjectPaths: string[];
    }) => {
      const { profiles, saved } = upsertMeshProfile(input);
      setMeshProfiles(profiles);
      setBannerNotice(
        `Perfil Mesh "${saved.name}" salvo (${1 + saved.additionalProjectPaths.length} ${
          saved.additionalProjectPaths.length === 0 ? 'serviço' : 'serviços'
        }).`,
      );
      return saved;
    },
    [setBannerNotice],
  );

  const handleDeleteMeshProfile = useCallback(
    (profileId: string) => {
      const next = deleteMeshProfile(profileId);
      setMeshProfiles(next);
    },
    [],
  );

  const handleInitProjectConfig = useCallback(async () => {
    setBannerError(null);
    try {
      const res = await initProjectConfig();
      const status = await getProjectStatus();
      setProjectStatus(status);
      setBannerNotice(
        res.created
          ? `Arquivo criado em ${res.configPath}. Edite e clique em Recarregar para aplicar.`
          : `Arquivo já existe em ${res.configPath}.`,
      );
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao criar .methodmesh/config.json',
      );
    }
  }, [setBannerError, setBannerNotice]);

  const handleApplyReloadedProject = useCallback(
    async (result: ProjectLoadResponse) => {
      setProjectStatus({
        loaded: true,
        projectName: result.projectName,
        projectPath: result.projectPath,
        sourceRoots: result.sourceRoots,
        indexedAt: result.indexedAt,
        stats: result.stats,
        includeTests: Boolean(result.includeTests),
        additionalProjectPaths: result.additionalProjectPaths ?? [],
        configLoaded: Boolean(result.configLoaded),
        configPath: result.configPath ?? null,
        configWarnings: result.configWarnings ?? [],
        loadedFromCache: Boolean(result.loadedFromCache),
        indexDurationMs: result.indexDurationMs ?? 0,
      });
      setEntryPoints(result.entryPoints);
      setRepoFlows(await listRepoFlows().catch(() => [] as RepoFlowSummaryDto[]));
      await refreshOpenNodes();
      setBannerNotice(
        `Configuração salva e projeto reindexado (${result.stats.methodCount} métodos, ${result.stats.entryPointCount} entry points).`,
      );
    },
    [refreshOpenNodes, setBannerNotice],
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
    meshProfiles,
    savedFlows,
    repoFlows,
    isInitializing,
    isLoadingProject,
    isReloading,
    isLiveConnected,
    isDemoActive,
    hydrateFromBackend,
    handleEnterDemoMode,
    handleExitDemoMode,
    handleLoadProject,
    handleReloadProject,
    handleToggleIncludeTests,
    handleInitProjectConfig,
    handleApplyReloadedProject,
    handleSaveMeshProfile,
    handleDeleteMeshProfile,
    handleSaveFlow,
    handleLoadFlow,
    handleDeleteFlow,
    handleSaveRepoFlow,
    handleLoadRepoFlow,
    handleDeleteRepoFlow,
    handleImportSnapshot,
  };
}

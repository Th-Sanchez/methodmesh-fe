import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { Loader2 } from 'lucide-react';
import { SpatialCanvas } from './canvas/SpatialCanvas';
import { EntryPointsPanel } from './components/EntryPointsPanel';
import { LeftSidebar } from './components/LeftSidebar';
import { StatusBanners } from './components/StatusBanners';
import { TopBar } from './components/TopBar';
import { useCanvasGraph } from './hooks/useCanvasGraph';
import { useProjectWorkspace } from './hooks/useProjectWorkspace';
import {
  type IdePreference,
  buildIdeFileUrl,
  getIdePreference,
  saveIdePreference,
} from './utils/ideLinks';

const MethodSearchModal = lazy(() =>
  import('./components/MethodSearchModal').then((m) => ({ default: m.MethodSearchModal })),
);
const StacktraceModal = lazy(() =>
  import('./components/StacktraceModal').then((m) => ({ default: m.StacktraceModal })),
);
const PathFinderModal = lazy(() =>
  import('./components/PathFinderModal').then((m) => ({ default: m.PathFinderModal })),
);
const GitDiffModal = lazy(() =>
  import('./components/GitDiffModal').then((m) => ({ default: m.GitDiffModal })),
);
const ExportFlowModal = lazy(() =>
  import('./components/ExportFlowModal').then((m) => ({ default: m.ExportFlowModal })),
);
const AiAssistantModal = lazy(() =>
  import('./components/AiAssistantModal').then((m) => ({ default: m.AiAssistantModal })),
);
const TypeInspectorModal = lazy(() =>
  import('./components/TypeInspectorModal').then((m) => ({ default: m.TypeInspectorModal })),
);
const TelemetryModal = lazy(() =>
  import('./components/TelemetryModal').then((m) => ({ default: m.TelemetryModal })),
);
const DiagnosticsModal = lazy(() =>
  import('./components/DiagnosticsModal').then((m) => ({ default: m.DiagnosticsModal })),
);
const ArchitectureMapModal = lazy(() =>
  import('./components/ArchitectureMapModal').then((m) => ({ default: m.ArchitectureMapModal })),
);

export function App() {
  const [idePreference, setIdePreference] = useState<IdePreference>(() => getIdePreference());
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isStacktraceOpen, setIsStacktraceOpen] = useState(false);
  const [isPathFinderOpen, setIsPathFinderOpen] = useState(false);
  const [isGitDiffOpen, setIsGitDiffOpen] = useState(false);
  const [isTelemetryOpen, setIsTelemetryOpen] = useState(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const [isArchitectureMapOpen, setIsArchitectureMapOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [inspectedTypeFqn, setInspectedTypeFqn] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null);

  const idePreferenceRef = useRef<IdePreference>(idePreference);
  idePreferenceRef.current = idePreference;

  const projectPathRef = useRef<string | null>(null);

  const handleOpenInIde = useCallback((filePath: string, line: number) => {
    if (typeof window.__methodMeshIdeOpenFile === 'function') {
      window.__methodMeshIdeOpenFile(filePath, line);
      return;
    }
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'methodmesh:openFile', filePath, line }, '*');
      return;
    }
    const projectPath = projectPathRef.current;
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

  const clearActiveFlowId = useCallback(() => setActiveFlowId(null), []);

  const canvas = useCanvasGraph({
    idePreference,
    onInspectType: setInspectedTypeFqn,
    onOpenInIde: handleOpenInIde,
    onError: setBannerError,
    onNotice: setBannerNotice,
    onActiveFlowCleared: clearActiveFlowId,
  });

  const handleToggleSearchShortcut = useCallback(() => {
    setIsStacktraceOpen(false);
    setIsSearchOpen((prev) => !prev);
  }, []);

  const workspace = useProjectWorkspace({
    nodes: canvas.nodes,
    noteNodes: canvas.noteNodes,
    edges: canvas.edges,
    collapsedNodeIds: canvas.collapsedNodeIds,
    groupBy: canvas.groupBy,
    nodesRef: canvas.nodesRef,
    isHydratingCanvasRef: canvas.isHydratingCanvasRef,
    activeFlowId,
    setActiveFlowId,
    setBannerError,
    setBannerNotice,
    restoreCanvasSnapshot: canvas.restoreCanvasSnapshot,
    refreshOpenNodes: canvas.refreshOpenNodes,
    buildCurrentSnapshot: canvas.buildCurrentSnapshot,
    resetOverlays: canvas.resetOverlays,
    openAtLocation: canvas.handleOpenAtLocation,
    onToggleSearchShortcut: handleToggleSearchShortcut,
  });

  projectPathRef.current = workspace.projectStatus?.projectPath ?? null;

  const currentSnapshotForExport = useMemo(
    () => canvas.buildCurrentSnapshot(),
    [canvas.buildCurrentSnapshot, canvas.nodes, canvas.noteNodes, canvas.edges, isExportOpen],
  );

  const isLoaded = Boolean(workspace.projectStatus?.loaded);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#08090A] text-[#F7F8F8]">
      <TopBar
        projectStatus={workspace.projectStatus}
        projectPathInput={workspace.projectPathInput}
        onProjectPathChange={workspace.setProjectPathInput}
        recentProjects={workspace.recentProjects}
        meshProfiles={workspace.meshProfiles}
        onSaveMeshProfile={workspace.handleSaveMeshProfile}
        onDeleteMeshProfile={workspace.handleDeleteMeshProfile}
        isLoadingProject={workspace.isLoadingProject}
        isReloading={workspace.isReloading}
        apiOnline={workspace.apiOnline}
        isLiveConnected={workspace.isLiveConnected}
        isDemoActive={workspace.isDemoActive}
        hasCanvasNodes={canvas.decoratedNodes.length > 0 || canvas.noteNodes.length > 0}
        isSidebarOpen={isSidebarOpen}
        groupBy={canvas.groupBy}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        onLoadProject={(path, additional) => void workspace.handleLoadProject(path, additional)}
        onExitDemo={workspace.handleExitDemoMode}
        onReloadProject={() => void workspace.handleReloadProject()}
        onToggleIncludeTests={workspace.handleToggleIncludeTests}
        onOpenDiagnostics={() => setIsDiagnosticsOpen(true)}
        onOpenArchitectureMap={() => setIsArchitectureMapOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenStacktrace={() => setIsStacktraceOpen(true)}
        onOpenPathFinder={() => setIsPathFinderOpen(true)}
        onOpenGitDiff={() => setIsGitDiffOpen(true)}
        onOpenTelemetry={() => setIsTelemetryOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onOpenAi={() => setIsAiOpen(true)}
        hasActiveGitDiff={canvas.activeDiffSummary !== null}
        hasActiveTelemetry={canvas.activeTelemetrySummary !== null}
        isDatabaseLensActive={canvas.isDatabaseLensActive}
        databaseTableCount={canvas.databaseImpact?.tableCount ?? 0}
        onToggleDatabaseLens={canvas.handleToggleDatabaseLens}
        onAddNote={canvas.handleAddNote}
        onCycleGroupBy={canvas.handleCycleGroupBy}
        onAutoLayout={canvas.handleAutoLayout}
        onFitView={canvas.handleFitView}
        onClearCanvas={canvas.handleClearCanvas}
        canUndo={canvas.canUndo}
        canRedo={canvas.canRedo}
        onUndo={canvas.handleUndo}
        onRedo={canvas.handleRedo}
      />

      <StatusBanners
        apiOnline={workspace.apiOnline}
        bannerError={bannerError}
        bannerNotice={bannerNotice}
        activeTraceSummary={canvas.activeTraceSummary}
        activeDiffSummary={canvas.activeDiffSummary}
        activeDataFlowSummary={canvas.activeDataFlowSummary}
        activeImpactSummary={canvas.activeImpactSummary}
        activeSpotlightSummary={canvas.activeSpotlightSummary}
        activeTelemetrySummary={canvas.activeTelemetrySummary}
        activeDatabaseImpact={canvas.isDatabaseLensActive ? canvas.databaseImpact : null}
        onRetryConnect={() => void workspace.hydrateFromBackend()}
        onEnterDemo={() => void workspace.handleEnterDemoMode()}
        onDismissError={() => setBannerError(null)}
        onDismissNotice={() => setBannerNotice(null)}
        onClearTraceHighlight={canvas.handleClearTraceHighlight}
        onClearGitDiff={canvas.handleClearGitDiff}
        onClearDataFlow={canvas.handleClearDataFlow}
        onClearImpact={canvas.handleClearImpact}
        onClearSpotlight={canvas.handleClearSpotlight}
        onClearTelemetry={canvas.handleClearTelemetry}
        onClearDatabaseLens={canvas.handleClearDatabaseLens}
        onFocusMethodNode={canvas.handleFocusOpenNode}
      />

      <div className="flex-1 flex min-h-0 relative">
        {isLoaded && isSidebarOpen && (
          <LeftSidebar
            entryPoints={workspace.entryPoints}
            openNodes={canvas.decoratedNodes}
            activeNodeId={canvas.highlightedNodeId}
            savedFlows={workspace.savedFlows}
            repoFlows={workspace.repoFlows}
            activeFlowId={activeFlowId}
            idePreference={idePreference}
            onSelectEntryPoint={(method) => void canvas.handleOpenRootMethod(method)}
            onFocusOpenNode={canvas.handleFocusOpenNode}
            onCloseOpenNode={canvas.handleCloseNode}
            onSaveFlow={workspace.handleSaveFlow}
            onLoadFlow={(flow) => void workspace.handleLoadFlow(flow)}
            onDeleteFlow={workspace.handleDeleteFlow}
            onSaveRepoFlow={(name) => void workspace.handleSaveRepoFlow(name)}
            onLoadRepoFlow={(flow) => void workspace.handleLoadRepoFlow(flow)}
            onDeleteRepoFlow={(flowId) => void workspace.handleDeleteRepoFlow(flowId)}
            onToggleIdePreference={handleToggleIdePreference}
          />
        )}

        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {workspace.isInitializing ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5E6AD2]" />
              Conectando ao methodmesh-api...
            </div>
          ) : canvas.decoratedNodes.length > 0 || canvas.noteNodes.length > 0 ? (
            <ReactFlowProvider>
              <SpatialCanvas
                nodes={canvas.allCanvasNodes}
                edges={canvas.decoratedEdges}
                focusNodeId={canvas.focusNodeId}
                fitViewNonce={canvas.fitViewNonce}
                onFocusHandled={() => canvas.setFocusNodeId(null)}
                onNodesChange={canvas.onNodesChange}
                onEdgesChange={canvas.onEdgesChange}
              />
            </ReactFlowProvider>
          ) : (
            <EntryPointsPanel
              projectStatus={workspace.projectStatus}
              entryPoints={workspace.entryPoints}
              projectPathInput={workspace.projectPathInput}
              recentProjects={workspace.recentProjects}
              meshProfiles={workspace.meshProfiles}
              isLoadingProject={workspace.isLoadingProject}
              onProjectPathChange={workspace.setProjectPathInput}
              onLoadProject={(path) => void workspace.handleLoadProject(path)}
              onLoadMeshProfile={(profile) =>
                void workspace.handleLoadProject(
                  profile.projectPath,
                  profile.additionalProjectPaths.length > 0
                    ? profile.additionalProjectPaths
                    : undefined,
                )
              }
              onEnterDemo={() => void workspace.handleEnterDemoMode()}
              onSelectMethod={(method) => void canvas.handleOpenRootMethod(method)}
              onOpenSearch={() => setIsSearchOpen(true)}
            />
          )}
        </main>
      </div>

      <Suspense fallback={null}>
        {isSearchOpen && (
          <MethodSearchModal
            isOpen={isSearchOpen}
            entryPointCount={
              workspace.projectStatus?.stats?.entryPointCount ?? workspace.entryPoints.length
            }
            onClose={() => setIsSearchOpen(false)}
            onSelectMethod={(method) => void canvas.handleOpenRootMethod(method)}
          />
        )}

        {isStacktraceOpen && (
          <StacktraceModal
            isOpen={isStacktraceOpen}
            hasExistingNodes={canvas.decoratedNodes.length > 0}
            onClose={() => setIsStacktraceOpen(false)}
            onApplyStacktrace={canvas.handleApplyStacktrace}
          />
        )}

        {isPathFinderOpen && (
          <PathFinderModal
            isOpen={isPathFinderOpen}
            hasExistingNodes={canvas.decoratedNodes.length > 0}
            onClose={() => setIsPathFinderOpen(false)}
            onApplyPaths={canvas.handleApplyPaths}
          />
        )}

        {isGitDiffOpen && (
          <GitDiffModal
            isOpen={isGitDiffOpen}
            hasExistingNodes={canvas.decoratedNodes.length > 0}
            onClose={() => setIsGitDiffOpen(false)}
            onApplyDiff={canvas.handleApplyGitDiff}
          />
        )}

        {isTelemetryOpen && (
          <TelemetryModal
            isOpen={isTelemetryOpen}
            hasExistingNodes={canvas.decoratedNodes.length > 0}
            onClose={() => setIsTelemetryOpen(false)}
            onApplyTelemetry={canvas.handleApplyTelemetry}
          />
        )}

        {isDiagnosticsOpen && (
          <DiagnosticsModal
            isOpen={isDiagnosticsOpen}
            onClose={() => setIsDiagnosticsOpen(false)}
            onOpenMethod={(methodId, action) => void canvas.handleOpenMethodById(methodId, action)}
          />
        )}

        {isArchitectureMapOpen && (
          <ArchitectureMapModal
            isOpen={isArchitectureMapOpen}
            hasExistingNodes={canvas.decoratedNodes.length > 0}
            onClose={() => setIsArchitectureMapOpen(false)}
            onOpenBridges={(bridges, replaceCanvas) =>
              void canvas.handleOpenArchitectureBridges(bridges, replaceCanvas)
            }
            onOpenEntryPoint={(method) => void canvas.handleOpenRootMethod(method)}
          />
        )}

        {isExportOpen && (
          <ExportFlowModal
            isOpen={isExportOpen}
            projectName={workspace.projectStatus?.projectName ?? 'methodmesh'}
            methodNodes={canvas.decoratedNodes}
            allCanvasNodes={canvas.allCanvasNodes}
            edges={canvas.decoratedEdges}
            snapshot={currentSnapshotForExport}
            onClose={() => setIsExportOpen(false)}
            onImportSnapshot={(snap, name) => void workspace.handleImportSnapshot(snap, name)}
          />
        )}

        {isAiOpen && (
          <AiAssistantModal
            isOpen={isAiOpen}
            openMethodIds={canvas.decoratedNodes.map((n) => n.id)}
            hasActiveDiff={canvas.activeDiffSummary !== null}
            activeTraceHeader={canvas.activeTraceSummary?.exceptionHeader ?? null}
            onClose={() => setIsAiOpen(false)}
          />
        )}

        {inspectedTypeFqn && (
          <TypeInspectorModal
            typeFqn={inspectedTypeFqn}
            idePreference={idePreference}
            onClose={() => setInspectedTypeFqn(null)}
            onSelectType={(fqn) => setInspectedTypeFqn(fqn)}
            onOpenMethodOnCanvas={(method) => void canvas.handleOpenRootMethod(method)}
            onOpenInIde={handleOpenInIde}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;

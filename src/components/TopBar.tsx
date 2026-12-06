import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Boxes,
  Bug,
  ChevronDown,
  Download,
  FlaskConical,
  FolderOpen,
  GitCompare,
  History,
  LayoutGrid,
  Loader2,
  Maximize2,
  PanelLeft,
  Redo2,
  RefreshCw,
  Route,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { ProjectStatusResponse } from '../types/api';
import type { GroupByMode } from '../utils/canvasStorage';

interface TopBarProps {
  projectStatus: ProjectStatusResponse | null;
  projectPathInput: string;
  onProjectPathChange: (value: string) => void;
  recentProjects: string[];
  isLoadingProject: boolean;
  isReloading: boolean;
  apiOnline: boolean;
  isLiveConnected: boolean;
  isDemoActive: boolean;
  hasCanvasNodes: boolean;
  isSidebarOpen: boolean;
  groupBy: GroupByMode;
  onToggleSidebar: () => void;
  onLoadProject: (path: string, additionalProjectPaths?: string[]) => void;
  onExitDemo: () => void;
  onReloadProject: () => void;
  onToggleIncludeTests: () => void;
  onOpenSearch: () => void;
  onOpenStacktrace: () => void;
  onOpenPathFinder: () => void;
  onOpenGitDiff: () => void;
  onOpenTelemetry: () => void;
  onOpenExport: () => void;
  onOpenAi: () => void;
  hasActiveGitDiff: boolean;
  hasActiveTelemetry: boolean;
  onAddNote: () => void;
  onCycleGroupBy: () => void;
  onAutoLayout: () => void;
  onFitView: () => void;
  onClearCanvas: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export function TopBar({
  projectStatus,
  projectPathInput,
  onProjectPathChange,
  recentProjects,
  isLoadingProject,
  isReloading,
  apiOnline,
  isLiveConnected,
  isDemoActive,
  hasCanvasNodes,
  isSidebarOpen,
  groupBy,
  onToggleSidebar,
  onLoadProject,
  onExitDemo,
  onReloadProject,
  onToggleIncludeTests,
  onOpenSearch,
  onOpenStacktrace,
  onOpenPathFinder,
  onOpenGitDiff,
  onOpenTelemetry,
  onOpenExport,
  onOpenAi,
  hasActiveGitDiff,
  hasActiveTelemetry,
  onAddNote,
  onCycleGroupBy,
  onAutoLayout,
  onFitView,
  onClearCanvas,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: TopBarProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [additionalPathsText, setAdditionalPathsText] = useState('');
  const switcherRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (switcherOpen && projectStatus?.additionalProjectPaths) {
      setAdditionalPathsText(projectStatus.additionalProjectPaths.join('\n'));
    }
  }, [switcherOpen, projectStatus?.additionalProjectPaths]);

  useEffect(() => {
    if (!switcherOpen) {
      return;
    }
    window.setTimeout(() => inputRef.current?.focus(), 10);
    const handleOutside = (event: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [switcherOpen]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!projectPathInput.trim() || isLoadingProject) {
      return;
    }
    const additionalPaths = additionalPathsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    setSwitcherOpen(false);
    onLoadProject(projectPathInput.trim(), additionalPaths.length > 0 ? additionalPaths : undefined);
  };

  const isLoaded = Boolean(projectStatus?.loaded);

  return (
    <header className="h-11 shrink-0 border-b border-white/[0.07] bg-[#0C0D0F] px-3 flex items-center justify-between gap-3 z-30 select-none">
      {/* Left: Brand + Workspace Switcher Pill */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pr-1">
          <svg
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            className="text-[#F7F8F8] shrink-0"
            aria-hidden="true"
          >
            <circle cx="3.5" cy="4" r="1.75" stroke="currentColor" strokeWidth="1.35" />
            <circle cx="12.5" cy="4" r="1.75" stroke="currentColor" strokeWidth="1.35" />
            <circle cx="12.5" cy="12" r="1.75" stroke="currentColor" strokeWidth="1.35" />
            <path
              d="M5.25 4H10.75M4.75 5.25L11.25 10.75"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
          <span className="text-[13px] font-semibold tracking-[-0.015em] text-[#F7F8F8]">
            MethodMesh
          </span>
        </div>

        <span className="h-4 w-px bg-white/[0.08]" />

        {/* Compact Workspace Selector Pill */}
        <div ref={switcherRef} className="relative">
          <div className="flex items-center rounded-md border border-white/[0.08] bg-[#141518] hover:border-white/[0.14] transition h-7">
            <button
              type="button"
              onClick={() => setSwitcherOpen((prev) => !prev)}
              className="flex items-center gap-2 px-2.5 h-full text-[12px] text-[#E3E4E8] cursor-pointer"
            >
              <span
                title={
                  !apiOnline
                    ? 'API offline'
                    : isLiveConnected
                      ? 'File watcher ativo (live reload)'
                      : isLoaded
                        ? 'Projeto carregado'
                        : 'Nenhum projeto carregado'
                }
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: !apiOnline
                    ? '#E5484D'
                    : isLiveConnected && isLoaded
                      ? '#46A758'
                      : isLoaded
                        ? '#5E6AD2'
                        : '#52555E',
                }}
              />
              {isLoadingProject ? (
                <span className="inline-flex items-center gap-1.5 text-[#8A8F98]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Indexando...
                </span>
              ) : isLoaded && projectStatus ? (
                <>
                  <span className="font-medium text-[#F7F8F8] max-w-[160px] truncate">
                    {projectStatus.projectName}
                  </span>
                  {projectStatus.stats && (
                    <>
                      <span className="text-[#52555E]">·</span>
                      <span className="font-mono text-[11px] text-[#8A8F98] tabular-nums hidden sm:inline">
                        {projectStatus.stats.methodCount.toLocaleString('en-US')} methods
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-[#8A8F98]">Abrir projeto...</span>
              )}
              <ChevronDown className="h-3 w-3 text-[#6E727B]" />
            </button>

            {isLoaded && (
              <button
                type="button"
                onClick={onReloadProject}
                disabled={isReloading}
                title="Reindexar projeto do disco"
                className="h-full border-l border-white/[0.07] px-2 text-[#6E727B] hover:text-[#F7F8F8] hover:bg-white/[0.04] transition disabled:opacity-40 cursor-pointer rounded-r-md"
              >
                <RefreshCw className={`h-3 w-3 ${isReloading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          {/* Workspace Switcher Popover */}
          {switcherOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-[460px] max-w-[90vw] rounded-lg border border-white/[0.1] bg-[#141518] shadow-[0_20px_56px_rgba(0,0,0,0.75)] overflow-hidden z-50">
              <form onSubmit={handleSubmit} className="p-3 border-b border-white/[0.07]">
                <label className="block text-[11px] font-medium text-[#8A8F98] mb-1.5">
                  Caminho do projeto Java local
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <FolderOpen className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#5C6066]" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={projectPathInput}
                      onChange={(e) => onProjectPathChange(e.target.value)}
                      placeholder="C:\Users\...\meu-projeto-java"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0C0D0F] pl-8 pr-2.5 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoadingProject || !projectPathInput.trim()}
                    className="h-8 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    Carregar
                  </button>
                </div>

                <div className="mt-2.5">
                  <label className="block text-[10.5px] font-medium text-[#6E727B] mb-1">
                    Serviços adicionais (opcional · Cross-Service Mesh — 1 caminho por linha)
                  </label>
                  <textarea
                    rows={2}
                    value={additionalPathsText}
                    onChange={(e) => setAdditionalPathsText(e.target.value)}
                    placeholder="C:\Users\...\billing-service"
                    className="w-full rounded-md border border-white/[0.08] bg-[#0C0D0F] px-2.5 py-1.5 font-mono text-[11px] text-[#C8CBD0] placeholder:text-[#464952] focus:border-[#2DD4BF] focus:outline-none resize-y"
                  />
                </div>
              </form>

              {recentProjects.length > 0 && (
                <div className="py-1.5">
                  <div className="px-3 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                    Projetos recentes
                  </div>
                  <ul className="max-h-52 overflow-y-auto">
                    {recentProjects.map((path) => {
                      const isCurrent =
                        projectStatus?.projectPath?.toLowerCase() === path.toLowerCase();
                      return (
                        <li key={path}>
                          <button
                            type="button"
                            onClick={() => {
                              onProjectPathChange(path);
                              setSwitcherOpen(false);
                              onLoadProject(path);
                            }}
                            className="w-full px-3 py-1.5 text-left hover:bg-white/[0.04] transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <History className="h-3 w-3 shrink-0 text-[#5C6066]" />
                              <span className="font-mono text-[11.5px] text-[#C8CBD0] truncate">
                                {path}
                              </span>
                            </div>
                            {isCurrent && (
                              <span className="h-1.5 w-1.5 rounded-full bg-[#5E6AD2] shrink-0" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {isDemoActive && (
          <button
            type="button"
            onClick={onExitDemo}
            title="Sair do Modo Demo estático e voltar para o backend local"
            className="h-7 inline-flex items-center gap-1.5 rounded-md border border-[#2DD4BF]/35 bg-[#2DD4BF]/10 px-2.5 text-[11.5px] font-medium text-[#5EEAD4] hover:bg-[#2DD4BF]/20 transition cursor-pointer shrink-0"
          >
            <span>Demo</span>
            <span className="text-[#2DD4BF]/60">·</span>
            <span>Sair</span>
          </button>
        )}
      </div>

      {/* Right: Quiet Monochrome Canvas Controls + Search Trigger */}
      <div className="flex items-center gap-1 shrink-0">
        {isLoaded && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={isSidebarOpen ? 'Ocultar barra lateral' : 'Mostrar barra lateral'}
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition cursor-pointer ${
              isSidebarOpen
                ? 'bg-white/[0.06] text-[#F7F8F8]'
                : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05]'
            }`}
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </button>
        )}

        {(canUndo || canRedo) && (
          <>
            <span className="mx-1 h-4 w-px bg-white/[0.08]" />
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Desfazer (Ctrl+Z)"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Refazer (Ctrl+Shift+Z)"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {hasCanvasNodes && (
          <>
            <span className="mx-1 h-4 w-px bg-white/[0.08]" />

            <button
              type="button"
              onClick={onCycleGroupBy}
              title={`Agrupamento visual: ${
                groupBy === 'none' ? 'Desligado' : groupBy === 'module' ? 'Por Módulo' : 'Por Pacote'
              } (clique para alternar)`}
              className={`h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] transition cursor-pointer ${
                groupBy !== 'none'
                  ? 'bg-[#5E6AD2]/15 text-[#A8AEF9] border border-[#5E6AD2]/35'
                  : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05]'
              }`}
            >
              <Boxes className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">
                {groupBy === 'none'
                  ? 'Agrupar'
                  : groupBy === 'module'
                    ? 'Módulos'
                    : 'Pacotes'}
              </span>
            </button>

            <button
              type="button"
              onClick={onAddNote}
              title="Adicionar nota (sticky note) ao canvas"
              className="h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <StickyNote className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Nota</span>
            </button>

            <button
              type="button"
              onClick={onAutoLayout}
              title="Organizar nós da esquerda para a direita"
              className="h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Organizar</span>
            </button>

            <button
              type="button"
              onClick={onFitView}
              title="Enquadrar todos os nós"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onClearCanvas}
              title="Limpar canvas"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {isLoaded && (
          <>
            <span className="mx-1 h-4 w-px bg-white/[0.08]" />
            <button
              type="button"
              onClick={onToggleIncludeTests}
              disabled={isReloading}
              title={
                projectStatus?.includeTests
                  ? 'Fontes de teste (src/test/java) ativos — clique para desativar'
                  : 'Incluir src/test/java na indexação para ver testes que exercitam métodos'
              }
              className={`h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] transition cursor-pointer disabled:opacity-45 ${
                projectStatus?.includeTests
                  ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/35'
                  : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05]'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Tests</span>
            </button>

            <button
              type="button"
              onClick={onOpenGitDiff}
              title="Modo PR / Git Diff Espacial: visualizar métodos adicionados ou alterados"
              className={`h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] transition cursor-pointer ${
                hasActiveGitDiff
                  ? 'bg-[#E5A93B]/15 text-[#EBC275] border border-[#E5A93B]/35'
                  : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05]'
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Diff</span>
            </button>

            <button
              type="button"
              onClick={onOpenPathFinder}
              title="Path Finder: encontrar caminhos de chamada entre A e B"
              className="h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <Route className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">A→B</span>
            </button>

            <button
              type="button"
              onClick={onOpenStacktrace}
              title="Colar stacktrace Java e montar o grafo de execução"
              className="h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <Bug className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Trace</span>
            </button>

            <button
              type="button"
              onClick={onOpenTelemetry}
              title="Overlay de Performance: importar trace OpenTelemetry / Jaeger / Zipkin"
              className={`h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] transition cursor-pointer ${
                hasActiveTelemetry
                  ? 'bg-[#46A758]/15 text-[#7AD08A] border border-[#46A758]/35'
                  : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Perf</span>
            </button>

            <button
              type="button"
              onClick={onOpenAi}
              title="Assistente IA: explicar fluxo, revisar PR diff ou diagnosticar stacktrace"
              className="h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] text-[#A8AEF9] hover:text-[#F7F8F8] hover:bg-[#5E6AD2]/15 transition cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">IA</span>
            </button>

            <button
              type="button"
              onClick={onOpenExport}
              title="Exportar (PNG, SVG, Mermaid, JSON) ou importar .methodmesh.json"
              className="h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[12px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Exportar</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              className="h-7 inline-flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#141518] px-2.5 text-[12px] text-[#8A8F98] hover:text-[#F7F8F8] hover:border-white/[0.15] transition cursor-pointer"
            >
              <Search className="h-3 w-3 text-[#6E727B]" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="rounded border border-white/[0.08] bg-white/[0.04] px-1 py-0.2 font-mono text-[10px] text-[#8A8F98]">
                Ctrl K
              </kbd>
            </button>
          </>
        )}
      </div>
    </header>
  );
}

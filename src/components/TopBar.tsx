import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  History,
  Loader2,
  Network,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { ProjectStatusResponse } from '../types/api';

interface TopBarProps {
  projectStatus: ProjectStatusResponse | null;
  projectPathInput: string;
  onProjectPathChange: (value: string) => void;
  recentProjects: string[];
  isLoadingProject: boolean;
  isReloading: boolean;
  apiOnline: boolean;
  onLoadProject: (path: string) => void;
  onReloadProject: () => void;
  onOpenSearch: () => void;
}

export function TopBar({
  projectStatus,
  projectPathInput,
  onProjectPathChange,
  recentProjects,
  isLoadingProject,
  isReloading,
  apiOnline,
  onLoadProject,
  onReloadProject,
  onOpenSearch,
}: TopBarProps) {
  const [showRecent, setShowRecent] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowRecent(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!projectPathInput.trim() || isLoadingProject) {
      return;
    }
    setShowRecent(false);
    onLoadProject(projectPathInput.trim());
  };

  const isLoaded = Boolean(projectStatus?.loaded);

  return (
    <header className="h-14 shrink-0 border-b border-slate-800 bg-slate-900/95 px-4 flex items-center gap-4 z-30">
      {/* Brand */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
          <Network className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-slate-100">MethodMesh</span>
            <span
              title={apiOnline ? 'methodmesh-api online' : 'methodmesh-api inacessível'}
              className={`h-2 w-2 rounded-full ${apiOnline ? 'bg-emerald-400' : 'bg-rose-500'}`}
            />
          </div>
          <span className="text-[11px] text-slate-400 block">Java Spatial Explorer</span>
        </div>
      </div>

      {/* Project Loader Form */}
      <div ref={dropdownRef} className="relative flex-1 max-w-2xl">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <FolderOpen className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={projectPathInput}
              onChange={(e) => onProjectPathChange(e.target.value)}
              onFocus={() => {
                if (recentProjects.length > 0) {
                  setShowRecent(true);
                }
              }}
              placeholder="Caminho absoluto do projeto Java (ex: C:\Users\...\meu-projeto)"
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/90 py-1.5 pl-9 pr-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {recentProjects.length > 0 && (
              <button
                type="button"
                title="Projetos recentes"
                onClick={() => setShowRecent((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
              >
                <History className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoadingProject || !projectPathInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            {isLoadingProject ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Indexando...
              </>
            ) : (
              'Carregar'
            )}
          </button>
        </form>

        {showRecent && recentProjects.length > 0 && (
          <div className="absolute left-0 right-24 top-full mt-1.5 rounded-lg border border-slate-700/90 bg-slate-900 shadow-2xl overflow-hidden z-50">
            <div className="border-b border-slate-800 px-3 py-1.5 text-[11px] font-medium text-slate-400">
              Projetos recentes
            </div>
            <ul className="max-h-56 overflow-y-auto py-1">
              {recentProjects.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => {
                      onProjectPathChange(path);
                      setShowRecent(false);
                      onLoadProject(path);
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 truncate cursor-pointer"
                  >
                    <History className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span className="truncate font-mono">{path}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Loaded Project Stats + Actions */}
      <div className="ml-auto flex items-center gap-2.5 shrink-0">
        {isLoaded && projectStatus?.stats && (
          <>
            <div className="hidden xl:flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] text-slate-300">
              <span className="font-semibold text-indigo-300">{projectStatus.projectName}</span>
              <span className="text-slate-600">·</span>
              <span>{projectStatus.stats.typeCount} tipos</span>
              <span className="text-slate-600">·</span>
              <span>{projectStatus.stats.methodCount} métodos</span>
            </div>

            <button
              type="button"
              onClick={onReloadProject}
              disabled={isReloading}
              title="Reindexar projeto do disco"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs text-slate-200 transition hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isReloading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Recarregar</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 transition hover:border-indigo-500/60 hover:bg-slate-700/80 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span>Buscar método...</span>
              <kbd className="rounded border border-slate-600 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                Ctrl+K
              </kbd>
            </button>
          </>
        )}
      </div>
    </header>
  );
}

import { type FormEvent } from 'react';
import { ArrowRight, FolderOpen, History, Layers, Loader2, Play, Search } from 'lucide-react';
import type { MethodSummaryDto, ProjectStatusResponse } from '../types/api';
import { type MeshProfile, getMeshProfileServiceCount } from '../utils/meshProfiles';
import { getTypeRoleMeta } from '../utils/typeBadges';

interface EntryPointsPanelProps {
  projectStatus: ProjectStatusResponse | null;
  entryPoints: MethodSummaryDto[];
  projectPathInput: string;
  recentProjects: string[];
  meshProfiles: MeshProfile[];
  isLoadingProject: boolean;
  onProjectPathChange: (value: string) => void;
  onLoadProject: (path: string) => void;
  onLoadMeshProfile: (profile: MeshProfile) => void;
  onEnterDemo: () => void;
  onSelectMethod: (method: MethodSummaryDto) => void;
  onOpenSearch: () => void;
}

export function EntryPointsPanel({
  projectStatus,
  entryPoints,
  projectPathInput,
  recentProjects,
  meshProfiles,
  isLoadingProject,
  onProjectPathChange,
  onLoadProject,
  onLoadMeshProfile,
  onEnterDemo,
  onSelectMethod,
  onOpenSearch,
}: EntryPointsPanelProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!projectPathInput.trim() || isLoadingProject) {
      return;
    }
    onLoadProject(projectPathInput.trim());
  };

  if (!projectStatus?.loaded) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-[#08090A]">
        <div className="w-full max-w-[520px] rounded-xl border border-white/[0.08] bg-[#101114] shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden">
          <div className="p-6">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="h-7 w-7 rounded-md border border-white/[0.08] bg-[#16171B] flex items-center justify-center text-[#F7F8F8]">
                <FolderOpen className="h-3.5 w-3.5" />
              </div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#F7F8F8]">
                Abrir projeto Java
              </h2>
            </div>

            <p className="text-[12.5px] leading-relaxed text-[#8A8F98]">
              Informe o caminho absoluto de um projeto Java local (Maven, Gradle ou multi-módulo)
              para indexar métodos, controllers e implementações.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                value={projectPathInput}
                onChange={(e) => onProjectPathChange(e.target.value)}
                placeholder="C:\Users\...\meu-projeto-java"
                autoFocus
                className="flex-1 h-9 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-3 font-mono text-[12px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoadingProject || !projectPathInput.trim()}
                className="h-9 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer shrink-0"
              >
                {isLoadingProject ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Indexando
                  </>
                ) : (
                  'Carregar'
                )}
              </button>
            </form>

            <div className="mt-4 pt-3.5 border-t border-white/[0.06] flex items-center justify-between gap-3">
              <span className="text-[11.5px] text-[#6E727B]">
                Sem projeto local agora? Experimente o playground estático.
              </span>
              <button
                type="button"
                onClick={onEnterDemo}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-md border border-[#2DD4BF]/35 bg-[#2DD4BF]/10 px-2.5 py-1.5 text-[11.5px] font-medium text-[#5EEAD4] hover:bg-[#2DD4BF]/20 transition cursor-pointer"
              >
                <Play className="h-3 w-3" />
                Abrir Demo Interativa
              </button>
            </div>
          </div>

          {meshProfiles.length > 0 && (
            <div className="border-t border-white/[0.06] bg-[#0C0D0F] py-2">
              <div className="px-4 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                Perfis de Mesh salvos
              </div>
              <ul>
                {meshProfiles.map((profile) => {
                  const count = getMeshProfileServiceCount(profile);
                  return (
                    <li key={profile.id}>
                      <button
                        type="button"
                        onClick={() => onLoadMeshProfile(profile)}
                        className="w-full px-4 py-2 text-left hover:bg-white/[0.04] transition flex items-center justify-between gap-3 cursor-pointer group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Layers className="h-3.5 w-3.5 shrink-0 text-[#2DD4BF]" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[12px] font-medium text-[#E3E4E8] group-hover:text-[#F7F8F8] truncate">
                                {profile.name}
                              </span>
                              <span className="rounded bg-[#2DD4BF]/12 px-1.5 py-0.5 font-mono text-[10px] text-[#5EEAD4] shrink-0">
                                {count} {count === 1 ? 'serviço' : 'serviços'}
                              </span>
                            </div>
                            <span className="block font-mono text-[10.5px] text-[#6E727B] truncate">
                              {profile.projectPath}
                            </span>
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#52555E] opacity-0 group-hover:opacity-100 transition" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {recentProjects.length > 0 && (
            <div className="border-t border-white/[0.06] bg-[#0C0D0F] py-2">
              <div className="px-4 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                Projetos recentes
              </div>
              <ul>
                {recentProjects.map((path) => (
                  <li key={path}>
                    <button
                      type="button"
                      onClick={() => {
                        onProjectPathChange(path);
                        onLoadProject(path);
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-white/[0.04] transition flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <History className="h-3.5 w-3.5 shrink-0 text-[#52555E]" />
                        <span className="font-mono text-[12px] text-[#B4B8C2] group-hover:text-[#F7F8F8] truncate">
                          {path}
                        </span>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#52555E] opacity-0 group-hover:opacity-100 transition" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#08090A] px-8 py-7">
      <div className="mx-auto max-w-5xl">
        {/* Linear-style quiet header row with single-line hairline stats */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-2 text-[13px]">
            <span className="font-semibold text-[#F7F8F8]">{projectStatus.projectName}</span>
            <span className="text-[#52555E]">/</span>
            <span className="text-[#8A8F98]">Entry Points</span>
          </div>

          {projectStatus.stats && (
            <div className="flex items-center gap-2.5 font-mono text-[11.5px] text-[#6E727B] tabular-nums">
              <span>{projectStatus.stats.fileCount} files</span>
              <span className="text-[#3A3D45]">·</span>
              <span>{projectStatus.stats.typeCount} types</span>
              <span className="text-[#3A3D45]">·</span>
              <span>{projectStatus.stats.methodCount.toLocaleString('en-US')} methods</span>
              <span className="text-[#3A3D45]">·</span>
              <span className="text-[#B4B8C2]">{projectStatus.stats.entryPointCount} entry points</span>
            </div>
          )}
        </div>

        {/* Clean 40px table rows */}
        <div className="mt-4">
          {entryPoints.length === 0 ? (
            <div className="rounded-lg border border-white/[0.07] bg-[#101114] p-8 text-center">
              <p className="text-[12.5px] text-[#8A8F98]">
                Nenhum controller ou método <code className="font-mono text-[#E3E4E8]">main</code>{' '}
                detectado automaticamente.
              </p>
              <button
                type="button"
                onClick={onOpenSearch}
                className="mt-3 inline-flex items-center gap-2 rounded-md border border-white/[0.1] bg-[#16171B] px-3 py-1.5 text-[12px] text-[#E3E4E8] hover:bg-white/[0.06] transition cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 text-[#8A8F98]" />
                Pesquisar qualquer método (Ctrl K)
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-white/[0.07] bg-[#101114] overflow-hidden divide-y divide-white/[0.05]">
              {entryPoints.map((ep) => {
                const role = getTypeRoleMeta(ep.typeKind, ep.typeAnnotations);
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => onSelectMethod(ep)}
                    className="group w-full h-10 px-4 text-left hover:bg-white/[0.03] transition flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: role.dotColor }}
                      />

                      {ep.httpRoute ? (
                        <span className="rounded border border-white/[0.07] bg-[#16171B] px-1.5 py-0.5 font-mono text-[11px] text-[#A1A6B0] shrink-0">
                          {ep.httpRoute}
                        </span>
                      ) : (
                        <span className="rounded border border-white/[0.07] bg-[#16171B] px-1.5 py-0.5 font-mono text-[11px] text-[#6E727B] shrink-0">
                          main
                        </span>
                      )}

                      <span className="font-mono text-[12px] text-[#F7F8F8] truncate">
                        {ep.className}
                        <span className="text-[#5C6066]">#</span>
                        <span className="text-[#C8CBD0] group-hover:text-[#F7F8F8]">{ep.signature}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden lg:inline font-mono text-[11px] text-[#5C6066] truncate max-w-[300px]">
                        {ep.filePath}:{ep.startLine}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#52555E] opacity-0 group-hover:opacity-100 group-hover:text-[#F7F8F8] transition" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

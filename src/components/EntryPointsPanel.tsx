import { ArrowRight, Code2, FolderSearch, Search, Sparkles } from 'lucide-react';
import type { MethodSummaryDto, ProjectStatusResponse } from '../types/api';
import { getTypeRoleBadge } from '../utils/typeBadges';

interface EntryPointsPanelProps {
  projectStatus: ProjectStatusResponse | null;
  entryPoints: MethodSummaryDto[];
  onSelectMethod: (method: MethodSummaryDto) => void;
  onOpenSearch: () => void;
}

export function EntryPointsPanel({
  projectStatus,
  entryPoints,
  onSelectMethod,
  onOpenSearch,
}: EntryPointsPanelProps) {
  if (!projectStatus?.loaded) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="max-w-md text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 text-indigo-400">
            <FolderSearch className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-100">
            Carregue um projeto Java para começar
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Informe o caminho absoluto de um projeto Java (Maven, Gradle ou multi-módulo) na barra
            superior. O <code className="text-slate-300">methodmesh-api</code> indexará os métodos,
            controllers e implementações localmente.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-8">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-indigo-300 font-medium">
              <Code2 className="h-4 w-4" />
              Projeto indexado
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-100">
              {projectStatus.projectName}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-400">{projectStatus.projectPath}</p>
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            Pesquisar qualquer método (Ctrl+K)
          </button>
        </div>

        {/* Stats strip */}
        {projectStatus.stats && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Arquivos Java" value={projectStatus.stats.fileCount} />
            <StatCard label="Classes / Interfaces" value={projectStatus.stats.typeCount} />
            <StatCard label="Métodos indexados" value={projectStatus.stats.methodCount} />
            <StatCard label="Pontos de entrada" value={projectStatus.stats.entryPointCount} />
          </div>
        )}

        {/* Entry Points List */}
        <div className="mt-7">
          <div className="flex items-center justify-between mb-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              Pontos de Entrada Detectados
            </h3>
            <span className="text-xs text-slate-500">Clique para abrir como nó raiz</span>
          </div>

          {entryPoints.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/50 p-6 text-center text-xs text-slate-400">
              Nenhum controller ou método <code className="text-slate-300">main</code> detectado
              automaticamente. Use <kbd className="rounded border border-slate-700 px-1.5 py-0.5">Ctrl+K</kbd>{' '}
              para escolher qualquer método do projeto.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {entryPoints.map((ep) => {
                const badge = getTypeRoleBadge(ep.typeKind, ep.typeAnnotations);
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => onSelectMethod(ep)}
                    className="group rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-indigo-500/50 hover:bg-slate-900 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {ep.httpRoute && (
                          <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 truncate">
                            {ep.httpRoute}
                          </span>
                        )}
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-indigo-400" />
                    </div>
                    <p className="mt-2 font-mono text-xs font-semibold text-slate-100 truncate">
                      {ep.className}
                      <span className="text-slate-500">#</span>
                      <span className="text-indigo-300">{ep.signature}</span>
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 truncate">
                      {ep.filePath}:{ep.startLine}
                    </p>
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

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
      <div className="text-lg font-semibold text-slate-100">{value}</div>
      <div className="text-[11px] text-slate-400">{label}</div>
    </div>
  );
}

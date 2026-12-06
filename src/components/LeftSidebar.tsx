import { type FormEvent, useMemo, useState } from 'react';
import { Bookmark, Check, Filter, GitBranch, Layers, Plus, Sparkles, X } from 'lucide-react';
import type { MethodFlowNode } from '../canvas/types';
import type { MethodSummaryDto, RepoFlowSummaryDto } from '../types/api';
import type { SavedFlow } from '../utils/canvasStorage';
import type { IdePreference } from '../utils/ideLinks';
import { getEntryPointTag, getTypeRoleMeta } from '../utils/typeBadges';

interface LeftSidebarProps {
  entryPoints: MethodSummaryDto[];
  openNodes: MethodFlowNode[];
  activeNodeId: string | null;
  savedFlows: SavedFlow[];
  repoFlows: RepoFlowSummaryDto[];
  activeFlowId: string | null;
  idePreference: IdePreference;
  onSelectEntryPoint: (method: MethodSummaryDto) => void;
  onFocusOpenNode: (methodId: string) => void;
  onCloseOpenNode: (methodId: string) => void;
  onSaveFlow: (name: string) => void;
  onLoadFlow: (flow: SavedFlow) => void;
  onDeleteFlow: (flowId: string) => void;
  onSaveRepoFlow: (name: string) => void;
  onLoadRepoFlow: (flow: RepoFlowSummaryDto) => void;
  onDeleteRepoFlow: (flowId: string) => void;
  onToggleIdePreference: () => void;
}

export function LeftSidebar({
  entryPoints,
  openNodes,
  activeNodeId,
  savedFlows,
  repoFlows,
  activeFlowId,
  idePreference,
  onSelectEntryPoint,
  onFocusOpenNode,
  onCloseOpenNode,
  onSaveFlow,
  onLoadFlow,
  onDeleteFlow,
  onSaveRepoFlow,
  onLoadRepoFlow,
  onDeleteRepoFlow,
  onToggleIdePreference,
}: LeftSidebarProps) {
  const [filterText, setFilterText] = useState('');
  const [isNamingFlow, setIsNamingFlow] = useState(false);
  const [flowNameInput, setFlowNameInput] = useState('');
  const [saveTarget, setSaveTarget] = useState<'local' | 'repo'>('local');

  const openIdSet = useMemo(() => new Set(openNodes.map((n) => n.id)), [openNodes]);

  const filteredEntryPoints = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) {
      return entryPoints;
    }
    return entryPoints.filter((ep) => {
      const hay =
        `${ep.className} ${ep.methodName} ${ep.httpRoute ?? ''} ${ep.packageName}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entryPoints, filterText]);

  const handleFlowSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = flowNameInput.trim();
    if (!trimmed) {
      return;
    }
    if (saveTarget === 'repo') {
      onSaveRepoFlow(trimmed);
    } else {
      onSaveFlow(trimmed);
    }
    setFlowNameInput('');
    setIsNamingFlow(false);
  };

  const openSavePrompt = () => {
    const isRepoActive = activeFlowId?.startsWith('repo:');
    const activeRepo = isRepoActive
      ? repoFlows.find((f) => `repo:${f.id}` === activeFlowId)
      : undefined;
    const activeFlow = savedFlows.find((f) => f.id === activeFlowId);
    const defaultName =
      activeRepo?.name ??
      activeFlow?.name ??
      (openNodes[0] ? `${openNodes[0].data.method.className}#${openNodes[0].data.method.methodName}` : '');
    setSaveTarget(isRepoActive ? 'repo' : 'local');
    setFlowNameInput(defaultName);
    setIsNamingFlow(true);
  };

  const totalFlowCount = repoFlows.length + savedFlows.length;

  return (
    <aside className="w-60 shrink-0 border-r border-white/[0.07] bg-[#0C0D0F] flex flex-col min-h-0 select-none">
      {/* Filter input */}
      <div className="p-2.5 border-b border-white/[0.06]">
        <div className="relative">
          <Filter className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-[#5C6066]" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter entry points..."
            className="w-full h-7 rounded-md border border-white/[0.07] bg-[#121316] pl-7 pr-6 text-[12px] text-[#E3E4E8] placeholder:text-[#52555E] focus:border-white/[0.16] focus:outline-none"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#5C6066] hover:text-[#E3E4E8] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-5">
        {/* Saved Flows Section (Repo .methodmesh/flows + Local) */}
        {(totalFlowCount > 0 || openNodes.length > 0) && (
          <div>
            <div className="px-2 mb-1.5 flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.06em] text-[#6E727B]">
              <span className="inline-flex items-center gap-1.5">
                <Bookmark className="h-3 w-3 text-[#5C6066]" />
                Saved Flows
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono tabular-nums text-[#52555E]">{totalFlowCount}</span>
                {openNodes.length > 0 && !isNamingFlow && (
                  <button
                    type="button"
                    title="Salvar canvas atual como fluxo"
                    onClick={openSavePrompt}
                    className="rounded p-0.5 text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {isNamingFlow && (
              <form onSubmit={handleFlowSubmit} className="mb-2 px-1 space-y-1.5">
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={flowNameInput}
                    onChange={(e) => setFlowNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setIsNamingFlow(false);
                      }
                    }}
                    placeholder="Nome do fluxo..."
                    className="flex-1 min-w-0 h-7 rounded border border-[#5E6AD2]/60 bg-[#121316] px-2 text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    title="Salvar"
                    className="h-7 w-7 shrink-0 inline-flex items-center justify-center rounded bg-[#5E6AD2] text-white hover:bg-[#6E7BF2] transition cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Cancelar"
                    onClick={() => setIsNamingFlow(false)}
                    className="h-7 w-6 shrink-0 inline-flex items-center justify-center rounded text-[#6E727B] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1 rounded bg-[#121316] p-0.5 border border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setSaveTarget('local')}
                    className={`rounded py-0.5 text-[10.5px] font-medium transition cursor-pointer ${
                      saveTarget === 'local'
                        ? 'bg-white/[0.09] text-[#F7F8F8]'
                        : 'text-[#6E727B] hover:text-[#B4B8C2]'
                    }`}
                  >
                    Local
                  </button>
                  <button
                    type="button"
                    title="Salvar em .methodmesh/flows/ (versionável no Git)"
                    onClick={() => setSaveTarget('repo')}
                    className={`rounded py-0.5 text-[10.5px] font-medium inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                      saveTarget === 'repo'
                        ? 'bg-[#46A758]/20 text-[#7AD08A]'
                        : 'text-[#6E727B] hover:text-[#B4B8C2]'
                    }`}
                  >
                    <GitBranch className="h-2.5 w-2.5" />
                    Repo
                  </button>
                </div>
              </form>
            )}

            {totalFlowCount === 0 ? (
              !isNamingFlow && (
                <button
                  type="button"
                  onClick={openSavePrompt}
                  className="w-full rounded-md border border-dashed border-white/[0.08] px-2.5 py-1.5 text-left text-[11px] text-[#6E727B] hover:border-white/[0.16] hover:text-[#B4B8C2] transition cursor-pointer"
                >
                  + Salvar canvas atual...
                </button>
              )
            ) : (
              <ul className="space-y-0.5">
                {repoFlows.map((flow) => {
                  const isCurrent = activeFlowId === `repo:${flow.id}`;
                  return (
                    <li key={`repo:${flow.id}`} className="group flex items-center">
                      <button
                        type="button"
                        title={`${flow.name} (${flow.relativePath} · ${flow.nodeCount} nós)`}
                        onClick={() => onLoadRepoFlow(flow)}
                        className={`flex-1 min-w-0 h-[30px] rounded-md px-2 text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                          isCurrent
                            ? 'bg-white/[0.08] text-[#F7F8F8]'
                            : 'text-[#B4B8C2] hover:bg-white/[0.04] hover:text-[#F7F8F8]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <GitBranch
                            className="h-3 w-3 shrink-0"
                            style={{ color: isCurrent ? '#7AD08A' : '#46A758' }}
                          />
                          <span className="truncate text-[12px] font-medium">{flow.name}</span>
                        </span>
                        <span className="font-mono text-[10px] text-[#52555E] tabular-nums shrink-0">
                          {flow.nodeCount}
                        </span>
                      </button>
                      <button
                        type="button"
                        title={`Remover ${flow.relativePath}`}
                        onClick={() => onDeleteRepoFlow(flow.id)}
                        className="opacity-0 group-hover:opacity-100 rounded p-1 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  );
                })}
                {savedFlows.map((flow) => {
                  const isCurrent = flow.id === activeFlowId;
                  return (
                    <li key={flow.id} className="group flex items-center">
                      <button
                        type="button"
                        title={`${flow.name} (local · ${flow.snapshot.nodes.length} nós)`}
                        onClick={() => onLoadFlow(flow)}
                        className={`flex-1 min-w-0 h-[30px] rounded-md px-2 text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                          isCurrent
                            ? 'bg-white/[0.08] text-[#F7F8F8]'
                            : 'text-[#B4B8C2] hover:bg-white/[0.04] hover:text-[#F7F8F8]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: isCurrent ? '#5E6AD2' : '#52555E' }}
                          />
                          <span className="truncate text-[12px] font-medium">{flow.name}</span>
                        </span>
                        <span className="font-mono text-[10px] text-[#52555E] tabular-nums shrink-0">
                          {flow.snapshot.nodes.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        title="Remover fluxo salvo"
                        onClick={() => onDeleteFlow(flow.id)}
                        className="opacity-0 group-hover:opacity-100 rounded p-1 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Entry Points Section */}
        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.06em] text-[#6E727B]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-[#5C6066]" />
              Entry Points
            </span>
            <span className="font-mono tabular-nums text-[#52555E]">
              {filteredEntryPoints.length}
            </span>
          </div>

          {filteredEntryPoints.length === 0 ? (
            <p className="px-2 py-2 text-[11px] text-[#52555E]">
              Nenhum ponto de entrada encontrado.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filteredEntryPoints.map((ep) => {
                const role = getTypeRoleMeta(ep.typeKind, ep.typeAnnotations);
                const epTag = getEntryPointTag(ep.entryPointKind, ep.httpRoute);
                const isOpen = openIdSet.has(ep.id);
                const isActive = activeNodeId === ep.id;

                return (
                  <li key={ep.id}>
                    <button
                      type="button"
                      title={ep.httpRoute ? `${ep.httpRoute} — ${ep.id}` : ep.id}
                      onClick={() => onSelectEntryPoint(ep)}
                      className={`w-full h-[30px] rounded-md px-2 text-left transition flex items-center gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-white/[0.08] text-[#F7F8F8]'
                          : isOpen
                            ? 'bg-white/[0.03] text-[#E3E4E8] hover:bg-white/[0.06]'
                            : 'text-[#8A8F98] hover:bg-white/[0.04] hover:text-[#E3E4E8]'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: role.dotColor }}
                      />
                      {epTag && (
                        <span
                          className="font-mono text-[10px] w-9 shrink-0"
                          style={{ color: epTag.color }}
                        >
                          {epTag.label}
                        </span>
                      )}
                      <span className="truncate text-[12px] font-medium">
                        {ep.className}
                        <span className="text-[#52555E]">#</span>
                        {ep.methodName}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Open on Canvas Section */}
        {openNodes.length > 0 && (
          <div>
            <div className="px-2 mb-1.5 flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.06em] text-[#6E727B]">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3 w-3 text-[#5C6066]" />
                Open on Canvas
              </span>
              <span className="font-mono tabular-nums text-[#52555E]">{openNodes.length}</span>
            </div>

            <ul className="space-y-0.5">
              {openNodes.map((node) => {
                const method = node.data.method;
                const role = getTypeRoleMeta(method.typeKind, method.typeAnnotations);
                const isActive = activeNodeId === node.id;

                return (
                  <li key={node.id} className="group flex items-center">
                    <button
                      type="button"
                      title={method.id}
                      onClick={() => onFocusOpenNode(node.id)}
                      className={`flex-1 min-w-0 h-[30px] rounded-md px-2 text-left transition flex items-center gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-white/[0.08] text-[#F7F8F8]'
                          : 'text-[#B4B8C2] hover:bg-white/[0.04] hover:text-[#F7F8F8]'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: role.dotColor }}
                      />
                      <span className="truncate text-[12px]">
                        {method.className}
                        <span className="text-[#52555E]">#</span>
                        {method.methodName}
                      </span>
                    </button>
                    <button
                      type="button"
                      title="Fechar nó"
                      onClick={() => onCloseOpenNode(node.id)}
                      className="opacity-0 group-hover:opacity-100 rounded p-1 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Subtle Footer with IDE Link Preference Toggle */}
      <div className="h-8 shrink-0 border-t border-white/[0.06] px-3 flex items-center justify-between font-mono text-[10.5px] text-[#52555E]">
        <button
          type="button"
          title="Alternar IDE padrão para abrir arquivos (IntelliJ IDEA / VS Code)"
          onClick={onToggleIdePreference}
          className="hover:text-[#B4B8C2] transition cursor-pointer"
        >
          IDE: <span className="text-[#8A8F98]">{idePreference === 'vscode' ? 'VS Code' : 'IntelliJ'}</span>
        </button>
        <span>v2.3</span>
      </div>
    </aside>
  );
}

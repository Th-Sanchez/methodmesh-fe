import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { AlertCircle, GitCompare, History, Loader2, RefreshCw, X } from 'lucide-react';
import { compareFlowTimeMachine, getGitDiff, getGitRefs } from '../api/client';
import type { MethodFlowNode } from '../canvas/types';
import type {
  FlowTimeMachineResponse,
  GitDiffResponse,
  GitRefsResponse,
  MethodSummaryDto,
} from '../types/api';
import { getTypeRoleMeta, shortenPackage } from '../utils/typeBadges';

interface GitDiffModalProps {
  isOpen: boolean;
  hasExistingNodes: boolean;
  entryPoints?: MethodSummaryDto[];
  openNodes?: MethodFlowNode[];
  onClose: () => void;
  onApplyDiff: (result: GitDiffResponse, mode: 'graph-replace' | 'graph-merge' | 'overlay-only') => void;
  onApplyFlowTimeMachine?: (result: FlowTimeMachineResponse, showInlineDiff: boolean) => void;
}

type DiffModalTab = 'pr-diff' | 'time-machine';

export function GitDiffModal({
  isOpen,
  hasExistingNodes,
  entryPoints = [],
  openNodes = [],
  onClose,
  onApplyDiff,
  onApplyFlowTimeMachine,
}: GitDiffModalProps) {
  const [activeTab, setActiveTab] = useState<DiffModalTab>('pr-diff');
  const [refs, setRefs] = useState<GitRefsResponse | null>(null);
  const [baseRefInput, setBaseRefInput] = useState('HEAD');
  const [diffResult, setDiffResult] = useState<GitDiffResponse | null>(null);
  const [replaceCanvas, setReplaceCanvas] = useState(true);
  const [isLoadingRefs, setIsLoadingRefs] = useState(false);
  const [isLoadingDiff, setIsLoadingDiff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Flow Time Machine state
  const [selectedRootMethodId, setSelectedRootMethodId] = useState('');
  const [tmBaseRef, setTmBaseRef] = useState('HEAD~1');
  const [tmTargetRef, setTmTargetRef] = useState('WORKTREE');
  const [tmDepth, setTmDepth] = useState(4);
  const [tmShowInlineDiff, setTmShowInlineDiff] = useState(true);
  const [tmResult, setTmResult] = useState<FlowTimeMachineResponse | null>(null);
  const [isLoadingTm, setIsLoadingTm] = useState(false);
  const [tmError, setTmError] = useState<string | null>(null);

  const rootMethodOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: Array<{ id: string; label: string }> = [];
    for (const n of openNodes) {
      if (!seen.has(n.id)) {
        seen.add(n.id);
        options.push({
          id: n.id,
          label: `[Aberto] ${n.data.method.className}#${n.data.method.signature}`,
        });
      }
    }
    for (const ep of entryPoints) {
      if (!seen.has(ep.id)) {
        seen.add(ep.id);
        options.push({
          id: ep.id,
          label: `${ep.httpRoute ? `[${ep.httpRoute}] ` : `[${ep.entryPointKind}] `}${ep.className}#${ep.signature}`,
        });
      }
    }
    return options;
  }, [openNodes, entryPoints]);

  useEffect(() => {
    if (isOpen && !selectedRootMethodId && rootMethodOptions.length > 0) {
      setSelectedRootMethodId(rootMethodOptions[0].id);
    }
  }, [isOpen, rootMethodOptions, selectedRootMethodId]);

  const loadDiff = async (ref: string) => {
    setIsLoadingDiff(true);
    setError(null);
    try {
      const res = await getGitDiff(ref);
      setDiffResult(res);
    } catch (err) {
      setDiffResult(null);
      setError(err instanceof Error ? err.message : 'Erro ao calcular Git diff');
    } finally {
      setIsLoadingDiff(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let cancelled = false;
    setIsLoadingRefs(true);
    setError(null);
    setTmError(null);

    void getGitRefs()
      .then((res) => {
        if (cancelled) {
          return;
        }
        setRefs(res);
        if (!res.isGitRepository) {
          setDiffResult(null);
          setError('O projeto carregado não está dentro de um repositório Git.');
          return;
        }
        const defaultRef =
          res.suggestedRefs.find(
            (r) =>
              (r === 'main' || r === 'master' || r === 'origin/main' || r === 'origin/master') &&
              r !== res.currentBranch,
          ) ?? 'HEAD';
        setBaseRefInput(defaultRef);
        setTmBaseRef(res.suggestedRefs.find((r) => r !== 'HEAD') ?? 'HEAD~1');
        void loadDiff(defaultRef);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao consultar branches Git');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingRefs(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleCompareSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!baseRefInput.trim() || isLoadingDiff) {
      return;
    }
    void loadDiff(baseRefInput.trim());
  };

  const handleCompareTimeMachine = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRootMethodId.trim() || !tmBaseRef.trim() || isLoadingTm) {
      return;
    }
    setIsLoadingTm(true);
    setTmError(null);
    try {
      const res = await compareFlowTimeMachine(
        selectedRootMethodId.trim(),
        tmBaseRef.trim(),
        tmTargetRef.trim() || 'WORKTREE',
        tmDepth,
      );
      setTmResult(res);
    } catch (err) {
      setTmResult(null);
      setTmError(
        err instanceof Error ? err.message : 'Erro ao comparar estrutura do fluxo entre refs Git',
      );
    } finally {
      setIsLoadingTm(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/72 backdrop-blur-[2px] pt-[7vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[740px] rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <GitCompare className="h-4 w-4 text-[#E5A93B] shrink-0" />
            <h2 className="text-[13px] font-medium text-[#F7F8F8] truncate">
              Git Diff Espacial & Flow Time Machine
            </h2>
            {refs?.currentBranch && (
              <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10.5px] text-[#A1A6B0] shrink-0">
                {refs.currentBranch}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-md border border-white/[0.08] bg-[#0B0C0E] p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('pr-diff')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer ${
                  activeTab === 'pr-diff'
                    ? 'bg-[#5E6AD2]/25 text-[#F7F8F8]'
                    : 'text-[#8A8F98] hover:text-[#E3E4E8]'
                }`}
              >
                PR Diff
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('time-machine')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer ${
                  activeTab === 'time-machine'
                    ? 'bg-[#E5A93B]/20 text-[#EBC275]'
                    : 'text-[#8A8F98] hover:text-[#E3E4E8]'
                }`}
              >
                <History className="h-3 w-3" />
                Time Machine
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {activeTab === 'pr-diff' ? (
          <>
            {/* Body PR Diff */}
            <div className="p-4 space-y-3">
              <form onSubmit={handleCompareSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={baseRefInput}
                  onChange={(e) => setBaseRefInput(e.target.value)}
                  placeholder="Base ref (ex.: HEAD, main, origin/main, HEAD~1)"
                  className="flex-1 h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-3 font-mono text-[12px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isLoadingDiff || !baseRefInput.trim()}
                  className="h-8 inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-white/[0.05] px-3 text-[12px] font-medium text-[#E3E4E8] hover:bg-white/[0.09] transition disabled:opacity-45 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingDiff ? 'animate-spin' : ''}`} />
                  <span>Comparar</span>
                </button>
              </form>

              {refs?.isGitRepository && refs.suggestedRefs.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] text-[#5C6066] mr-1">Refs:</span>
                  {refs.suggestedRefs.slice(0, 8).map((ref) => (
                    <button
                      key={ref}
                      type="button"
                      onClick={() => {
                        setBaseRefInput(ref);
                        void loadDiff(ref);
                      }}
                      className={`rounded border px-2 py-0.5 font-mono text-[10.5px] transition cursor-pointer ${
                        baseRefInput === ref
                          ? 'border-[#5E6AD2]/60 bg-[#5E6AD2]/15 text-[#E3E4E8]'
                          : 'border-white/[0.08] bg-white/[0.02] text-[#8A8F98] hover:text-[#E3E4E8] hover:border-white/[0.14]'
                      }`}
                    >
                      {ref === 'HEAD' ? 'HEAD (working tree)' : ref}
                    </button>
                  ))}
                </div>
              )}

              {(isLoadingRefs || isLoadingDiff) && (
                <div className="py-10 flex items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#5E6AD2]" />
                  Analisando diferenças Git nos métodos Java...
                </div>
              )}

              {!isLoadingRefs && !isLoadingDiff && error && (
                <div className="flex items-center gap-2 rounded-md border border-[#E5484D]/30 bg-[#1B1113] px-3 py-2 text-[12px] text-[#F2B8B5]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
                  <span>{error}</span>
                </div>
              )}

              {!isLoadingRefs && !isLoadingDiff && diffResult && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11.5px] text-[#8A8F98]">
                    <span>
                      Base <code className="font-mono text-[#E3E4E8]">{diffResult.baseRef}</code> ·{' '}
                      {diffResult.changedFileCount} arquivo(s) Java ·{' '}
                      <strong className="text-[#F7F8F8] font-medium">
                        {diffResult.changedMethodCount} método(s) alterado(s)
                      </strong>
                    </span>
                  </div>

                  {diffResult.changedMethodCount === 0 ? (
                    <div className="rounded-lg border border-white/[0.07] bg-[#0B0C0E] py-8 text-center text-[12px] text-[#6E727B]">
                      Nenhum método Java alterado em relação a{' '}
                      <code className="font-mono text-[#A1A6B0]">{diffResult.baseRef}</code>.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto rounded-lg border border-white/[0.07] bg-[#0B0C0E] divide-y divide-white/[0.04]">
                      {diffResult.changedMethods.map((item) => {
                        const role = getTypeRoleMeta(
                          item.method.typeKind,
                          item.method.typeAnnotations,
                        );
                        const isAdded = item.changeKind === 'ADDED';
                        return (
                          <div
                            key={item.methodId}
                            className="px-3 py-2 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-1.5 w-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: role.dotColor }}
                              />
                              <span className="font-mono text-[11.5px] text-[#E3E4E8] truncate">
                                {item.method.className}
                                <span className="text-[#5C6066]">#</span>
                                {item.method.signature}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-[10px] text-[#5C6066] hidden sm:inline">
                                {shortenPackage(item.method.packageName)}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                                  isAdded
                                    ? 'border-[#46A758]/40 bg-[#46A758]/15 text-[#7AD08A]'
                                    : 'border-[#E5A93B]/40 bg-[#E5A93B]/15 text-[#EBC275]'
                                }`}
                              >
                                {isAdded
                                  ? `ADDED +${item.addedLineCount}`
                                  : `MOD +${item.addedLineCount} -${item.deletedLineCount}`}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer PR Diff */}
            <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-[#0E0F12] px-4 py-2.5">
              {hasExistingNodes ? (
                <label className="inline-flex items-center gap-2 text-[12px] text-[#8A8F98] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={replaceCanvas}
                    onChange={(e) => setReplaceCanvas(e.target.checked)}
                    className="accent-[#5E6AD2] rounded cursor-pointer"
                  />
                  Substituir nós atuais
                </label>
              ) : (
                <span className="font-mono text-[11px] text-[#52555E]">
                  Destaca linhas adicionadas inline
                </span>
              )}

              <div className="flex items-center gap-2">
                {hasExistingNodes && diffResult && diffResult.changedMethodCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyDiff(diffResult, 'overlay-only');
                      onClose();
                    }}
                    className="h-7 rounded-md border border-white/[0.1] bg-white/[0.04] px-3 text-[12px] text-[#E3E4E8] hover:bg-white/[0.08] transition cursor-pointer"
                  >
                    Só overlay
                  </button>
                )}
                <button
                  type="button"
                  disabled={!diffResult || diffResult.changedMethodCount === 0}
                  onClick={() => {
                    if (!diffResult) {
                      return;
                    }
                    onApplyDiff(diffResult, replaceCanvas ? 'graph-replace' : 'graph-merge');
                    onClose();
                  }}
                  className="h-7 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
                >
                  Abrir alterados no canvas
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Body Flow Time Machine */}
            <div className="p-4 space-y-3">
              <form onSubmit={(e) => void handleCompareTimeMachine(e)} className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#A1A6B0] mb-1">
                    Método raiz do fluxo
                  </label>
                  {rootMethodOptions.length > 0 && (
                    <select
                      value={
                        rootMethodOptions.some((o) => o.id === selectedRootMethodId)
                          ? selectedRootMethodId
                          : '__custom__'
                      }
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') {
                          setSelectedRootMethodId(e.target.value);
                        }
                      }}
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2.5 font-mono text-[11.5px] text-[#F7F8F8] focus:border-[#5E6AD2] focus:outline-none mb-1.5"
                    >
                      {rootMethodOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                      <option value="__custom__">Outro método (digitar ID abaixo)...</option>
                    </select>
                  )}
                  <input
                    type="text"
                    value={selectedRootMethodId}
                    onChange={(e) => setSelectedRootMethodId(e.target.value)}
                    placeholder="com.acme.orders.OrderController#create(OrderRequest)"
                    className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-3 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-7 gap-2 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-[#A1A6B0] mb-1">
                      Ref Base (antes)
                    </label>
                    <input
                      type="text"
                      value={tmBaseRef}
                      onChange={(e) => setTmBaseRef(e.target.value)}
                      placeholder="v1.0, HEAD~1, main"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-3 font-mono text-[12px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-[#A1A6B0] mb-1">
                      Ref Alvo (depois)
                    </label>
                    <input
                      type="text"
                      value={tmTargetRef}
                      onChange={(e) => setTmTargetRef(e.target.value)}
                      placeholder="WORKTREE ou HEAD"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-3 font-mono text-[12px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-medium text-[#A1A6B0] mb-1">
                      Prof.
                    </label>
                    <select
                      value={tmDepth}
                      onChange={(e) => setTmDepth(Number(e.target.value))}
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2 font-mono text-[12px] text-[#F7F8F8] focus:border-[#5E6AD2] focus:outline-none"
                    >
                      {[2, 3, 4, 5, 6].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  {refs?.isGitRepository && refs.suggestedRefs.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                      <span className="text-[10.5px] text-[#5C6066] mr-1">Base rápida:</span>
                      {refs.suggestedRefs.slice(0, 6).map((ref) => (
                        <button
                          key={ref}
                          type="button"
                          onClick={() => setTmBaseRef(ref)}
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition cursor-pointer ${
                            tmBaseRef === ref
                              ? 'border-[#E5A93B]/60 bg-[#E5A93B]/15 text-[#EBC275]'
                              : 'border-white/[0.08] bg-white/[0.02] text-[#8A8F98] hover:text-[#E3E4E8]'
                          }`}
                        >
                          {ref}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span />
                  )}

                  <button
                    type="submit"
                    disabled={isLoadingTm || !selectedRootMethodId.trim() || !tmBaseRef.trim()}
                    className="h-8 shrink-0 inline-flex items-center gap-1.5 rounded-md border border-[#E5A93B]/35 bg-[#E5A93B]/15 px-3 text-[12px] font-medium text-[#EBC275] hover:bg-[#E5A93B]/25 transition disabled:opacity-45 cursor-pointer"
                  >
                    <History className={`h-3.5 w-3.5 ${isLoadingTm ? 'animate-spin' : ''}`} />
                    Comparar Fluxo
                  </button>
                </div>
              </form>

              {isLoadingTm && (
                <div className="py-8 flex items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E5A93B]" />
                  Indexando snapshot histórico e calculando diff estrutural do fluxo...
                </div>
              )}

              {!isLoadingTm && tmError && (
                <div className="flex items-center gap-2 rounded-md border border-[#E5484D]/30 bg-[#1B1113] px-3 py-2 text-[12px] text-[#F2B8B5]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
                  <span>{tmError}</span>
                </div>
              )}

              {!isLoadingTm && tmResult && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="rounded border border-[#46A758]/35 bg-[#46A758]/10 px-2 py-0.5 text-[#7AD08A]">
                      +{tmResult.addedNodeCount} nós
                    </span>
                    <span className="rounded border border-[#E5484D]/35 bg-[#E5484D]/10 px-2 py-0.5 text-[#F2B8B5]">
                      -{tmResult.removedNodeCount} removidos
                    </span>
                    <span className="rounded border border-[#E5A93B]/35 bg-[#E5A93B]/10 px-2 py-0.5 text-[#EBC275]">
                      ~{tmResult.modifiedNodeCount} modificados
                    </span>
                    <span className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[#8A8F98]">
                      ={tmResult.unchangedNodeCount} inalterados
                    </span>
                    <span className="text-[#6E727B]">
                      · arestas: +{tmResult.addedEdgeCount} / -{tmResult.removedEdgeCount}
                    </span>
                  </div>

                  <div className="max-h-52 overflow-y-auto rounded-lg border border-white/[0.07] bg-[#0B0C0E] divide-y divide-white/[0.04]">
                    {tmResult.nodes.map((node) => {
                      const badgeCls =
                        node.status === 'ADDED'
                          ? 'border-[#46A758]/40 bg-[#46A758]/15 text-[#7AD08A]'
                          : node.status === 'REMOVED'
                            ? 'border-[#E5484D]/45 bg-[#E5484D]/15 text-[#F2B8B5]'
                            : node.status === 'MODIFIED'
                              ? 'border-[#E5A93B]/40 bg-[#E5A93B]/15 text-[#EBC275]'
                              : 'border-white/[0.08] bg-white/[0.03] text-[#8A8F98]';
                      return (
                        <div
                          key={`${node.status}-${node.methodId}`}
                          className="px-3 py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="font-mono text-[11.5px] text-[#E3E4E8] truncate">
                            {node.method.className}
                            <span className="text-[#5C6066]">#</span>
                            {node.method.signature}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${badgeCls}`}
                          >
                            {node.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Time Machine */}
            <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-[#0E0F12] px-4 py-2.5">
              <label className="inline-flex items-center gap-2 text-[12px] text-[#8A8F98] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={tmShowInlineDiff}
                  onChange={(e) => setTmShowInlineDiff(e.target.checked)}
                  className="accent-[#E5A93B] rounded cursor-pointer"
                />
                Exibir diff inline de código nos nós
              </label>

              <button
                type="button"
                disabled={!tmResult || tmResult.nodes.length === 0 || !onApplyFlowTimeMachine}
                onClick={() => {
                  if (!tmResult || !onApplyFlowTimeMachine) {
                    return;
                  }
                  onApplyFlowTimeMachine(tmResult, tmShowInlineDiff);
                  onClose();
                }}
                className="h-7 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
              >
                Abrir Time Machine no Canvas
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

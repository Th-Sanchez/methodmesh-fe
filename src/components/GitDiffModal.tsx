import { type FormEvent, useEffect, useState } from 'react';
import { AlertCircle, GitCompare, Loader2, RefreshCw, X } from 'lucide-react';
import { getGitDiff, getGitRefs } from '../api/client';
import type { GitDiffResponse, GitRefsResponse } from '../types/api';
import { getTypeRoleMeta, shortenPackage } from '../utils/typeBadges';

interface GitDiffModalProps {
  isOpen: boolean;
  hasExistingNodes: boolean;
  onClose: () => void;
  onApplyDiff: (result: GitDiffResponse, mode: 'graph-replace' | 'graph-merge' | 'overlay-only') => void;
}

export function GitDiffModal({
  isOpen,
  hasExistingNodes,
  onClose,
  onApplyDiff,
}: GitDiffModalProps) {
  const [refs, setRefs] = useState<GitRefsResponse | null>(null);
  const [baseRefInput, setBaseRefInput] = useState('HEAD');
  const [diffResult, setDiffResult] = useState<GitDiffResponse | null>(null);
  const [replaceCanvas, setReplaceCanvas] = useState(true);
  const [isLoadingRefs, setIsLoadingRefs] = useState(false);
  const [isLoadingDiff, setIsLoadingDiff] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/72 backdrop-blur-[2px] pt-[9vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[700px] rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-[#E5A93B]" />
            <h2 className="text-[13px] font-medium text-[#F7F8F8]">
              Modo PR / Git Diff Espacial
            </h2>
            {refs?.currentBranch && (
              <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10.5px] text-[#A1A6B0]">
                {refs.currentBranch}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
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
                    const role = getTypeRoleMeta(item.method.typeKind, item.method.typeAnnotations);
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

        {/* Footer */}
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
      </div>
    </div>
  );
}

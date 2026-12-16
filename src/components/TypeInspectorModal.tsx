import { useEffect, useState } from 'react';
import type { ThemedToken } from 'shiki/core';
import { AlertCircle, ArrowUpRight, ExternalLink, Loader2, X } from 'lucide-react';
import { getTypeDetail } from '../api/client';
import type { MethodSummaryDto, TypeDetailResponse } from '../types/api';
import type { IdePreference } from '../utils/ideLinks';
import { tokenizeSource } from '../utils/shikiHighlighter';
import { useTheme } from '../utils/ThemeContext';
import { getTypeRoleMeta } from '../utils/typeBadges';

interface TypeInspectorModalProps {
  typeFqn: string | null;
  idePreference: IdePreference;
  onClose: () => void;
  onSelectType: (fqn: string) => void;
  onOpenMethodOnCanvas: (method: MethodSummaryDto) => void;
  onOpenInIde: (filePath: string, line: number) => void;
}

export function TypeInspectorModal({
  typeFqn,
  idePreference,
  onClose,
  onSelectType,
  onOpenMethodOnCanvas,
  onOpenInIde,
}: TypeInspectorModalProps) {
  const { resolvedTheme } = useTheme();
  const [detail, setDetail] = useState<TypeDetailResponse | null>(null);
  const [tokensByLine, setTokensByLine] = useState<ThemedToken[][] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!typeFqn) {
      setDetail(null);
      setTokensByLine(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setTokensByLine(null);

    void getTypeDetail(typeFqn)
      .then(async (res) => {
        if (cancelled) {
          return;
        }
        setDetail(res);
        if (res.sourceCode) {
          const tokens = await tokenizeSource(res.sourceCode, res.filePath, resolvedTheme);
          if (!cancelled) {
            setTokensByLine(tokens);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar definição do tipo');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [typeFqn, resolvedTheme]);

  useEffect(() => {
    if (!typeFqn) {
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
  }, [typeFqn, onClose]);

  if (!typeFqn) {
    return null;
  }

  const role = detail ? getTypeRoleMeta(detail.kind, detail.annotations) : null;
  const rawLines = detail?.sourceCode ? detail.sourceCode.split('\n') : [];
  const ideLabel = idePreference === 'vscode' ? 'VS Code' : 'IntelliJ IDEA';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/68 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[700px] h-full border-l border-white/[0.1] bg-[#101114] shadow-[-24px_0_80px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 border-b border-white/[0.07] bg-[#141519] px-4 py-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {role && (
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: role.dotColor }}
                />
              )}
              <span className="font-mono text-[14px] font-medium text-[#F7F8F8] truncate">
                {detail?.simpleName ?? typeFqn}
              </span>
              {detail && (
                <span className="rounded border border-white/[0.09] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.04em] text-[#8A8F98]">
                  {detail.kind}
                </span>
              )}
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-[#6E727B] truncate">
              {detail ? `${detail.fqn} · L${detail.startLine}–${detail.endLine}` : typeFqn}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {detail && (
              <button
                type="button"
                title={`Abrir no ${ideLabel}`}
                onClick={() => onOpenInIde(detail.filePath, detail.startLine)}
                className="h-7 inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 text-[11.5px] text-[#B4B8C2] hover:text-[#F7F8F8] hover:border-white/[0.15] transition cursor-pointer"
              >
                <ExternalLink className="h-3 w-3" />
                <span>{ideLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-[12px] text-[#8A8F98]">
              <Loader2 className="h-4 w-4 animate-spin text-[#5E6AD2]" />
              Carregando definição...
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#E5484D]/30 bg-[#1B1113] p-3 text-[12px] text-[#F2B8B5]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#E5484D]" />
              <span>{error}</span>
            </div>
          ) : detail ? (
            <>
              {/* Metadata: annotations / hierarchy */}
              {(detail.annotations.length > 0 || detail.superClass || detail.interfaces.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                  {detail.annotations.map((ann) => (
                    <span
                      key={ann}
                      className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[#A1A6B0]"
                    >
                      @{ann}
                    </span>
                  ))}
                  {detail.superClass && (
                    <span className="text-[#6E727B]">
                      extends <span className="text-[#C8CBD0]">{detail.superClass}</span>
                    </span>
                  )}
                  {detail.interfaces.length > 0 && (
                    <span className="text-[#6E727B]">
                      implements{' '}
                      <span className="text-[#C8CBD0]">{detail.interfaces.join(', ')}</span>
                    </span>
                  )}
                </div>
              )}

              {/* Fields */}
              {detail.fields.length > 0 && (
                <div className="rounded-lg border border-white/[0.07] bg-[#0D0E11] overflow-hidden">
                  <div className="border-b border-white/[0.06] bg-[#131418] px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#6E727B]">
                    Campos ({detail.fields.length})
                  </div>
                  <div className="divide-y divide-white/[0.04] font-mono text-[11.5px]">
                    {detail.fields.map((field) => (
                      <div
                        key={field.name}
                        className="px-3 py-1.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          {field.modifiers.length > 0 && (
                            <span className="text-[#52555E] shrink-0">
                              {field.modifiers.join(' ')}
                            </span>
                          )}
                          {field.isProjectType && field.typeFqn ? (
                            <button
                              type="button"
                              onClick={() => onSelectType(field.typeFqn!)}
                              className="text-[#8B90F7] underline decoration-[#5E6AD2]/50 underline-offset-2 hover:decoration-[#8B90F7] cursor-pointer shrink-0"
                            >
                              {field.typeName}
                            </button>
                          ) : (
                            <span className="text-[#A1A6B0] shrink-0">{field.typeName}</span>
                          )}
                          <span className="text-[#E3E4E8] truncate">{field.name}</span>
                        </div>
                        {field.annotations.length > 0 && (
                          <span className="text-[10px] text-[#5C6066] shrink-0">
                            {field.annotations.map((a) => `@${a}`).join(' ')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Methods */}
              {detail.methods.length > 0 && (
                <div className="rounded-lg border border-white/[0.07] bg-[#0D0E11] overflow-hidden">
                  <div className="border-b border-white/[0.06] bg-[#131418] px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#6E727B]">
                    Métodos ({detail.methods.length}) — clique para abrir no canvas
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-white/[0.04]">
                    {detail.methods.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onOpenMethodOnCanvas(m);
                          onClose();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-white/[0.04] transition flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-mono text-[11.5px] text-[#E3E4E8] truncate">
                          {m.signature}
                          <span className="text-[#5C6066]"> : {m.returnType}</span>
                        </span>
                        <ArrowUpRight className="h-3 w-3 text-[#5C6066] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Source Code */}
              <div className="rounded-lg border border-white/[0.07] bg-[#0D0E11] overflow-hidden">
                <div className="border-b border-white/[0.06] bg-[#131418] px-3 py-1.5 flex items-center justify-between text-[10.5px] font-mono text-[#6E727B]">
                  <span className="truncate">{detail.filePath}</span>
                  <span className="shrink-0 tabular-nums">{rawLines.length} lines</span>
                </div>
                <div className="py-2 font-mono text-[12px] leading-[21px] overflow-x-auto select-text">
                  {rawLines.map((line, idx) => {
                    const tokens = tokensByLine?.[idx];
                    return (
                      <div key={idx} className="flex items-start px-2 hover:bg-white/[0.02]">
                        <span className="w-9 shrink-0 select-none pr-3 text-right text-[11px] text-[#464952] tabular-nums">
                          {detail.startLine + idx}
                        </span>
                        <div className="flex-1 whitespace-pre">
                          {!tokens || tokens.length === 0 ? (
                            <span className="text-[#C8CBD0]">{line || '\u00A0'}</span>
                          ) : (
                            tokens.map((tok, tIdx) => (
                              <span key={tIdx} style={{ color: tok.color }}>
                                {tok.content}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

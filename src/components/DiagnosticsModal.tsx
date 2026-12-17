import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  GitBranch,
  HeartPulse,
  Info,
  Loader2,
  Radar,
  RefreshCw,
  Repeat,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { getProjectDiagnostics } from '../api/client';
import type { MethodDiagnosticDto, ProjectDiagnosticsResponse } from '../types/api';

interface DiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenMethod: (methodId: string, action?: 'open' | 'expand' | 'impact') => void;
  onDiagnosticsLoaded?: (response: ProjectDiagnosticsResponse) => void;
}

type SeverityFilter = 'ALL' | 'WARNING' | 'INFO';

const KNOWN_CODES: Array<{ code: string; label: string }> = [
  { code: 'HTTP_INSIDE_TRANSACTION', label: 'HTTP em @Transactional' },
  { code: 'SPRING_TX_SELF_INVOCATION', label: 'Self-invocation @Transactional' },
  { code: 'REPO_CALL_IN_LOOP', label: 'Repository em Loop (N+1)' },
  { code: 'TRANSITIVE_REPO_IN_LOOP', label: 'N+1 Transitivo em Loop' },
  { code: 'REQUIRES_NEW_IN_LOOP', label: 'REQUIRES_NEW em Loop' },
  { code: 'HTTP_CALL_WITHOUT_RESILIENCE', label: 'HTTP sem @CircuitBreaker/@Retry' },
  { code: 'JPA_EAGER_COLLECTION', label: 'Coleção JPA EAGER' },
  { code: 'TX_MISSING_READ_ONLY', label: '@Transactional sem readOnly' },
  { code: 'TX_CONTEXT_LOST_IN_ASYNC', label: '@Transactional perdido em Async' },
  { code: 'PACKAGE_CYCLE', label: 'Ciclo de Pacotes' },
  { code: 'SENSITIVE_DATA_IN_LOG', label: 'Dado sensível / PII em log' },
  { code: 'SECURITY_CONTEXT_LOST_IN_ASYNC', label: 'SecurityContext perdido em Async' },
  { code: 'ENDPOINT_WITHOUT_AUTH', label: 'Endpoint sem anotação de Auth' },
  { code: 'CUSTOM_ARCH_RULE', label: 'Regra Arquitetural Customizada' },
];

const SECURITY_CODES = new Set([
  'SENSITIVE_DATA_IN_LOG',
  'SECURITY_CONTEXT_LOST_IN_ASYNC',
  'ENDPOINT_WITHOUT_AUTH',
]);

export function DiagnosticsModal({
  isOpen,
  onClose,
  onOpenMethod,
  onDiagnosticsLoaded,
}: DiagnosticsModalProps) {
  const [data, setData] = useState<ProjectDiagnosticsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('ALL');
  const [codeFilter, setCodeFilter] = useState<string>('ALL');
  const [onlySecurity, setOnlySecurity] = useState(false);
  const [query, setQuery] = useState('');

  const loadDiagnostics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await getProjectDiagnostics();
      setData(response);
      onDiagnosticsLoaded?.(response);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível carregar diagnósticos arquiteturais.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [onDiagnosticsLoaded]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    void loadDiagnostics();
  }, [isOpen, loadDiagnostics]);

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

  const codeOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of data?.diagnostics ?? []) {
      counts.set(item.code, (counts.get(item.code) ?? 0) + 1);
    }
    const knownCodes = new Set(KNOWN_CODES.map((c) => c.code));
    const extras = [...counts.keys()]
      .filter((code) => !knownCodes.has(code))
      .sort()
      .map((code) => ({ code, label: code }));

    return [...KNOWN_CODES, ...extras].map((opt) => ({
      ...opt,
      count: counts.get(opt.code) ?? 0,
    }));
  }, [data]);

  const securityCount = useMemo(() => {
    if (!data) {
      return 0;
    }
    return data.diagnostics.filter((item) => SECURITY_CODES.has(item.code)).length;
  }, [data]);

  const filteredDiagnostics = useMemo<MethodDiagnosticDto[]>(() => {
    if (!data) {
      return [];
    }
    const normalizedQuery = query.trim().toLowerCase();
    return data.diagnostics.filter((item) => {
      if (onlySecurity && !SECURITY_CODES.has(item.code)) {
        return false;
      }
      if (severityFilter !== 'ALL' && item.severity !== severityFilter) {
        return false;
      }
      if (codeFilter !== 'ALL' && item.code !== codeFilter) {
        return false;
      }
      if (normalizedQuery) {
        const hay =
          `${item.code} ${item.title} ${item.detail} ${item.className} ${item.methodName} ${item.methodId}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });
  }, [data, onlySecurity, severityFilter, codeFilter, query]);

  if (!isOpen) {
    return null;
  }

  const handleAction = (methodId: string, action: 'open' | 'expand' | 'impact') => {
    onOpenMethod(methodId, action);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-[2px] pt-[6vh] px-4 pb-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[820px] max-h-[86vh] flex flex-col rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_28px_80px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.07] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-md border border-[#E5A93B]/30 bg-[#E5A93B]/10 flex items-center justify-center text-[#EBC275] shrink-0">
              <HeartPulse className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[13.5px] font-semibold text-[#F7F8F8] tracking-[-0.01em]">
                Saúde Arquitetural do Projeto
              </h2>
              <p className="text-[11px] text-[#8A8F98] truncate">
                Armadilhas Spring (@Transactional, N+1, HTTP síncrono), ciclos de pacotes e Segurança &amp; LGPD
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadDiagnostics()}
              disabled={isLoading}
              title="Recarregar diagnósticos"
              className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17181C] text-[11.5px] text-[#8A8F98] hover:text-[#F7F8F8] hover:border-white/[0.14] transition disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#6E727B] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Summary & Filters Bar */}
        {data && (
          <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0F1013] space-y-2.5 shrink-0">
            {/* Severity Filter Pills + Search */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSeverityFilter('ALL')}
                  className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium transition cursor-pointer inline-flex items-center gap-1.5 ${
                    severityFilter === 'ALL'
                      ? 'bg-white/[0.1] text-[#F7F8F8] border border-white/[0.15]'
                      : 'text-[#8A8F98] hover:text-[#F7F8F8] border border-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  <span>Todos</span>
                  <span className="font-mono text-[10.5px] opacity-80">{data.totalCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSeverityFilter('WARNING')}
                  className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium transition cursor-pointer inline-flex items-center gap-1.5 ${
                    severityFilter === 'WARNING'
                      ? 'bg-[#E5A93B]/20 text-[#F2CB7F] border border-[#E5A93B]/45'
                      : 'text-[#EBC275]/80 hover:text-[#F2CB7F] border border-transparent hover:bg-[#E5A93B]/10'
                  }`}
                >
                  <AlertTriangle className="h-3 w-3" />
                  <span>WARNING</span>
                  <span className="font-mono text-[10.5px] opacity-85">{data.warningCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSeverityFilter('INFO')}
                  className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium transition cursor-pointer inline-flex items-center gap-1.5 ${
                    severityFilter === 'INFO'
                      ? 'bg-[#5E6AD2]/20 text-[#B4BAFA] border border-[#5E6AD2]/45'
                      : 'text-[#9BA2F2]/80 hover:text-[#B4BAFA] border border-transparent hover:bg-[#5E6AD2]/10'
                  }`}
                >
                  <Info className="h-3 w-3" />
                  <span>INFO</span>
                  <span className="font-mono text-[10.5px] opacity-85">{data.infoCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOnlySecurity((prev) => !prev)}
                  title="Filtrar apenas diagnósticos de Segurança e LGPD"
                  className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium transition cursor-pointer inline-flex items-center gap-1.5 ${
                    onlySecurity
                      ? 'bg-[#EF4444]/20 text-[#FCA5A5] border border-[#EF4444]/45'
                      : 'text-[#FDA4AF]/80 hover:text-[#FCA5A5] border border-transparent hover:bg-[#EF4444]/10'
                  }`}
                >
                  <ShieldAlert className="h-3 w-3" />
                  <span>Somente Segurança</span>
                  <span className="font-mono text-[10.5px] opacity-85">{securityCount}</span>
                </button>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-[#5C6066]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar classe ou método..."
                  className="w-full h-7 rounded-md border border-white/[0.08] bg-[#0B0C0E] pl-7 pr-2.5 text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                />
              </div>
            </div>

            {/* Code Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCodeFilter('ALL')}
                className={`px-2 py-1 rounded text-[10.5px] font-mono transition cursor-pointer ${
                  codeFilter === 'ALL'
                    ? 'bg-white/[0.1] text-[#F7F8F8] border border-white/[0.14]'
                    : 'text-[#8A8F98] hover:text-[#E3E4E8] border border-white/[0.06] bg-[#141518]'
                }`}
              >
                Todos os códigos
              </button>
              {codeOptions.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setCodeFilter((prev) => (prev === opt.code ? 'ALL' : opt.code))}
                  title={opt.label}
                  className={`px-2 py-1 rounded text-[10.5px] font-mono transition cursor-pointer inline-flex items-center gap-1.5 ${
                    codeFilter === opt.code
                      ? 'bg-[#5E6AD2]/20 text-[#B4BAFA] border border-[#5E6AD2]/45'
                      : opt.count > 0
                        ? 'text-[#C8CBD0] hover:text-[#F7F8F8] border border-white/[0.07] bg-[#141518]'
                        : 'text-[#5C6066] border border-white/[0.04] bg-[#111215]'
                  }`}
                >
                  <span>{opt.code}</span>
                  <span className="text-[10px] opacity-75">({opt.count})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-[#E5484D]/35 bg-[#E5484D]/10 px-3 py-2.5 text-[12px] text-[#FCA5A5]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {isLoading && !data ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
              <Loader2 className="h-5 w-5 animate-spin text-[#5E6AD2]" />
              <span>Analisando saúde arquitetural do projeto...</span>
            </div>
          ) : data ? (
            <>
              {/* Dedicated Package Cycles Section */}
              {data.packageCycles.length > 0 && (
                <section className="rounded-lg border border-[#5E6AD2]/30 bg-[#5E6AD2]/[0.07] p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <Repeat className="h-3.5 w-3.5 text-[#A8AEF9]" />
                      <h3 className="text-[12px] font-semibold text-[#E3E4E8]">
                        Ciclos de Pacotes Detectados ({data.packageCycles.length})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSeverityFilter('ALL');
                        setCodeFilter('PACKAGE_CYCLE');
                      }}
                      className="text-[11px] text-[#A8AEF9] hover:text-[#F7F8F8] transition cursor-pointer"
                    >
                      Filtrar métodos afetados
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {data.packageCycles.map((cycle, idx) => (
                      <div
                        key={cycle.join('::') || idx}
                        className="rounded-md border border-white/[0.07] bg-[#0C0D0F]/80 px-2.5 py-1.5 font-mono text-[11px] text-[#C8CBD0] flex flex-wrap items-center gap-1.5"
                      >
                        {cycle.map((pkg, pkgIdx) => (
                          <span key={pkg} className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCodeFilter('PACKAGE_CYCLE');
                                setSeverityFilter('ALL');
                                setQuery(pkg);
                              }}
                              title={`Filtrar alertas envolvendo ${pkg}`}
                              className="hover:text-[#A8AEF9] hover:underline cursor-pointer"
                            >
                              {pkg}
                            </button>
                            {pkgIdx < cycle.length - 1 && (
                              <span className="text-[#5E6AD2] font-sans">↔</span>
                            )}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Top Coupling & Complexity Hotspots */}
              {data.hotspots && data.hotspots.length > 0 && (
                <section className="rounded-lg border border-[#E5A93B]/25 bg-[#E5A93B]/[0.05] p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 text-[#EBC275]" />
                      <h3 className="text-[12px] font-semibold text-[#E3E4E8]">
                        Top Hotspots &amp; Acoplamento ({data.hotspots.length})
                      </h3>
                    </div>
                    <span className="text-[10.5px] font-mono text-[#8A8F98]">
                      CC = Complexidade · Fan-In↓ / Fan-Out↑
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {data.hotspots.map((hotspot) => (
                      <div
                        key={hotspot.methodId}
                        className="rounded-md border border-white/[0.07] bg-[#0C0D0F]/80 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-mono text-[11px] font-medium text-[#E3E4E8] truncate">
                            {hotspot.className}
                            <span className="text-[#5C6066]">#</span>
                            {hotspot.signature}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#EBC275] tabular-nums">
                            CC {hotspot.cyclomaticComplexity}
                          </span>
                          <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#B4B8C2] tabular-nums">
                            {hotspot.fanIn}↓ / {hotspot.fanOut}↑
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onOpenMethod(hotspot.methodId, 'open');
                              onClose();
                            }}
                            className="h-6 inline-flex items-center gap-1 rounded border border-[#5E6AD2]/40 bg-[#5E6AD2]/15 px-2 text-[10.5px] font-medium text-[#A8AEF9] hover:bg-[#5E6AD2]/25 transition cursor-pointer"
                          >
                            <ArrowUpRight className="h-3 w-3" />
                            <span>Abrir</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Empty state */}
              {data.totalCount === 0 ? (
                <div className="py-12 rounded-lg border border-[#46A758]/25 bg-[#46A758]/[0.06] flex flex-col items-center justify-center text-center px-6">
                  <CheckCircle2 className="h-7 w-7 text-[#46A758] mb-2" />
                  <p className="text-[13px] font-medium text-[#F7F8F8]">
                    Nenhum alerta arquitetural detectado!
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#8A8F98] max-w-md">
                    Não encontramos chamadas HTTP dentro de <code className="font-mono">@Transactional</code>,
                    self-invocations de proxy Spring, repositórios dentro de loops ou ciclos de pacotes.
                  </p>
                </div>
              ) : filteredDiagnostics.length === 0 ? (
                <div className="py-10 rounded-lg border border-white/[0.07] bg-[#0F1013] text-center">
                  <p className="text-[12px] text-[#8A8F98]">
                    Nenhum alerta corresponde aos filtros atuais.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSeverityFilter('ALL');
                      setCodeFilter('ALL');
                      setQuery('');
                    }}
                    className="mt-2 text-[11.5px] text-[#A8AEF9] hover:text-[#F7F8F8] transition cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                </div>
              ) : (
                <ul className="space-y-2">
                  {filteredDiagnostics.map((item, idx) => {
                    const isWarning = item.severity === 'WARNING';
                    return (
                      <li
                        key={`${item.methodId}::${item.code}::${item.relativeLine ?? idx}`}
                        className="rounded-lg border border-white/[0.07] bg-[#16171B] hover:border-white/[0.13] transition p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                  isWarning
                                    ? 'bg-[#E5A93B]/20 text-[#F2CB7F] border border-[#E5A93B]/35'
                                    : 'bg-[#5E6AD2]/20 text-[#B4BAFA] border border-[#5E6AD2]/35'
                                }`}
                              >
                                {isWarning ? (
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                ) : (
                                  <Info className="h-2.5 w-2.5" />
                                )}
                                {item.severity}
                              </span>
                              <span className="font-mono text-[10.5px] text-[#8A8F98] bg-white/[0.04] border border-white/[0.06] rounded px-1.5 py-0.5">
                                {item.code}
                              </span>
                              <span className="text-[12.5px] font-medium text-[#F7F8F8]">
                                {item.title}
                              </span>
                            </div>

                            <div className="mt-1.5 font-mono text-[11px] text-[#A8AEF9] truncate">
                              {item.className}#{item.methodName}
                              {item.relativeLine ? (
                                <span className="text-[#6E727B]"> :L{item.relativeLine}</span>
                              ) : null}
                            </div>

                            <p className="mt-1 text-[11.5px] leading-relaxed text-[#A0A5B1]">
                              {item.detail}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleAction(item.methodId, 'open')}
                              className="h-7 inline-flex items-center gap-1 rounded-md bg-[#5E6AD2] px-2.5 text-[11px] font-medium text-white hover:bg-[#6E7BF2] transition cursor-pointer"
                            >
                              <ArrowUpRight className="h-3 w-3" />
                              <span>Abrir no Canvas</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAction(item.methodId, 'expand')}
                              title="Abrir no Canvas e expandir chamadas ao redor (profundidade 2)"
                              className="h-7 inline-flex items-center gap-1 rounded-md border border-white/[0.09] bg-[#101114] px-2 text-[11px] text-[#C8CBD0] hover:text-[#F7F8F8] hover:border-white/[0.16] transition cursor-pointer"
                            >
                              <GitBranch className="h-3 w-3 text-[#2DD4BF]" />
                              <span className="hidden sm:inline">Expandir</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAction(item.methodId, 'impact')}
                              title="Executar Blast Radius para ver entry points que atingem este alerta"
                              className="h-7 inline-flex items-center gap-1 rounded-md border border-white/[0.09] bg-[#101114] px-2 text-[11px] text-[#C8CBD0] hover:text-[#F7F8F8] hover:border-white/[0.16] transition cursor-pointer"
                            >
                              <Radar className="h-3 w-3 text-[#EBC275]" />
                              <span className="hidden sm:inline">Blast Radius</span>
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

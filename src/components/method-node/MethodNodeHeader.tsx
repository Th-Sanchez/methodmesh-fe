import { type FormEvent, type RefObject, useMemo, useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  AlertTriangle,
  ArrowLeft,
  Braces,
  ChevronsRight,
  Crosshair,
  Database,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  Radar,
  Scissors,
  Waypoints,
  X,
} from 'lucide-react';
import type {
  NodeDataFlowInfo,
  NodeDiffInfo,
  NodeTelemetryInfo,
  NodeTraceInfo,
} from '../../canvas/types';
import type { MethodDetailResponse, TableAccessDto } from '../../types/api';
import type { IdePreference } from '../../utils/ideLinks';
import { getEffectBadgeClasses, getTypeRoleMeta, shortenPackage } from '../../utils/typeBadges';

function extractMethodParamNames(method: MethodDetailResponse): string[] {
  const isKotlin = method.filePath.toLowerCase().endsWith('.kt');
  const lines = method.sourceCode.split('\n');
  let header = '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('@') && !trimmed.includes(`${method.methodName}(`) && !trimmed.includes('fun ')) {
      continue;
    }
    header += `${line} `;
    if (line.includes('{') || line.includes(';') || (isKotlin && line.includes('='))) {
      break;
    }
  }
  const idx = header.indexOf(`${method.methodName}(`);
  const open = idx >= 0 ? header.indexOf('(', idx) : header.indexOf('(');
  if (open < 0) return [];
  let depth = 0;
  let inside = '';
  for (let i = open; i < header.length; i++) {
    if (header[i] === '(') depth++;
    else if (header[i] === ')') {
      depth--;
      if (depth === 0) {
        inside = header.slice(open + 1, i);
        break;
      }
    }
  }
  if (!inside.trim()) return [];
  const params: string[] = [];
  let pDepth = 0;
  let aDepth = 0;
  let start = 0;
  const parts: string[] = [];
  for (let i = 0; i < inside.length; i++) {
    const ch = inside[i];
    if (ch === '(') pDepth++;
    else if (ch === ')') pDepth = Math.max(0, pDepth - 1);
    else if (ch === '<') aDepth++;
    else if (ch === '>') aDepth = Math.max(0, aDepth - 1);
    else if (ch === ',' && pDepth === 0 && aDepth === 0) {
      parts.push(inside.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(inside.slice(start));

  for (const raw of parts) {
    const cleaned = raw.trim().replace(/^@\w+(?:\([^)]*\))?\s*/g, '').trim();
    if (!cleaned) continue;
    if (isKotlin) {
      const colon = cleaned.indexOf(':');
      if (colon > 0) {
        const left = cleaned.slice(0, colon).trim().split(/\s+/);
        const name = left[left.length - 1];
        if (name) params.push(name);
      }
    } else {
      const tokens = cleaned.split(/\s+/);
      if (tokens.length >= 2) {
        const name = tokens[tokens.length - 1].replace(/\[\]$/, '');
        if (name) params.push(name);
      }
    }
  }
  return params;
}

interface MethodNodeHeaderProps {
  method: MethodDetailResponse;
  isCollapsed: boolean;
  isSpotlighted: boolean;
  hasChildNodes: boolean;
  hasOutgoingProjectCalls: boolean;
  hasClassContext: boolean;
  expandedSet: Set<string>;
  allSourceHandleLines: number[];
  loadingCallerId: string | null;
  isExpandingSubgraph: boolean;
  isAnalyzingImpact: boolean;
  idePreference: IdePreference;
  traceInfo: NodeTraceInfo | null;
  diffInfo: NodeDiffInfo | null;
  dataFlowInfo: NodeDataFlowInfo | null;
  telemetryInfo: NodeTelemetryInfo | null;
  dbAccesses?: TableAccessDto[];
  callersOpen: boolean;
  expandMenuOpen: boolean;
  dataFlowOpen: boolean;
  diagnosticsOpen: boolean;
  contextOpen: boolean;
  callersRef: RefObject<HTMLDivElement | null>;
  expandMenuRef: RefObject<HTMLDivElement | null>;
  dataFlowRef: RefObject<HTMLDivElement | null>;
  diagnosticsRef: RefObject<HTMLDivElement | null>;
  onToggleCallers: () => void;
  onCloseCallers: () => void;
  onToggleExpandMenu: () => void;
  onCloseExpandMenu: () => void;
  onToggleDataFlow: () => void;
  onCloseDataFlow: () => void;
  onToggleDiagnostics: () => void;
  onCloseDiagnostics: () => void;
  onToggleContext: () => void;
  onExpandCaller: (targetMethodId: string, callerMethodId: string) => void;
  onExpandAllCallers: (targetMethodId: string, callerMethodIds: string[]) => void;
  onAnalyzeImpact: (targetMethodId: string) => void;
  onAutoExpand: (methodId: string, maxDepth: number, includeTrivialAccessors?: boolean) => void;
  onInspectType: (typeFqn: string) => void;
  onTraceDataFlow: (methodId: string, symbol: string) => void;
  onOpenInIde: (filePath: string, line: number) => void;
  onToggleCollapse: (methodId: string) => void;
  onToggleSpotlight: (methodId: string) => void;
  onCloseNode: (methodId: string) => void;
  onCloseSubtree: (methodId: string) => void;
}

const AUTO_EXPAND_OPTIONS = [
  { label: '+1 nível', depth: 1, hint: 'diretos' },
  { label: '+2 níveis', depth: 2, hint: 'padrão' },
  { label: 'Cadeia completa', depth: 6, hint: 'até 30 nós' },
];

export function MethodNodeHeader({
  method,
  isCollapsed,
  isSpotlighted,
  hasChildNodes,
  hasOutgoingProjectCalls,
  hasClassContext,
  expandedSet,
  allSourceHandleLines,
  loadingCallerId,
  isExpandingSubgraph,
  isAnalyzingImpact,
  idePreference,
  traceInfo,
  diffInfo,
  dataFlowInfo,
  telemetryInfo,
  dbAccesses,
  callersOpen,
  expandMenuOpen,
  dataFlowOpen,
  diagnosticsOpen,
  contextOpen,
  callersRef,
  expandMenuRef,
  dataFlowRef,
  diagnosticsRef,
  onToggleCallers,
  onCloseCallers,
  onToggleExpandMenu,
  onCloseExpandMenu,
  onToggleDataFlow,
  onCloseDataFlow,
  onToggleDiagnostics,
  onCloseDiagnostics,
  onToggleContext,
  onExpandCaller,
  onExpandAllCallers,
  onAnalyzeImpact,
  onAutoExpand,
  onInspectType,
  onTraceDataFlow,
  onOpenInIde,
  onToggleCollapse,
  onToggleSpotlight,
  onCloseNode,
  onCloseSubtree,
}: MethodNodeHeaderProps) {
  const incomingCallers = method.incomingCallers ?? [];
  const aopAdvices = method.aopAdvices ?? [];
  const effectBadges = method.effectBadges ?? [];
  const diagnostics = method.diagnostics ?? [];
  const [aopOpen, setAopOpen] = useState(false);
  const uniqueDbBadges = useMemo(() => {
    const map = new Map<string, TableAccessDto>();
    for (const acc of dbAccesses ?? []) {
      const key = `${acc.operation}::${acc.tableName}`;
      if (!map.has(key)) {
        map.set(key, acc);
      }
    }
    return [...map.values()];
  }, [dbAccesses]);
  const hasWarningDiagnostic = diagnostics.some((d) => d.severity === 'WARNING');
  const [customSymbol, setCustomSymbol] = useState('');
  const [includeTrivialAccessors, setIncludeTrivialAccessors] = useState(false);
  const paramNames = useMemo(() => extractMethodParamNames(method), [method]);
  const fieldNames = useMemo(() => (method.classFields ?? []).map((f) => f.name).slice(0, 8), [method.classFields]);
  const role = getTypeRoleMeta(method.typeKind, method.typeAnnotations);

  const handleCustomFlowSubmit = (e: FormEvent) => {
    e.preventDefault();
    const sym = customSymbol.trim();
    if (!sym) return;
    onTraceDataFlow(method.id, sym);
    setCustomSymbol('');
    onCloseDataFlow();
  };
  const subtitle = method.httpRoute
    ? `${method.httpRoute} · L${method.startLine}–${method.endLine}`
    : `${method.declaringTypeFqn} · L${method.startLine}–${method.endLine}`;
  const ideLabel = idePreference === 'vscode' ? 'VS Code' : 'IntelliJ IDEA';
  const targetIdeLine = traceInfo?.fileLine ?? method.startLine;

  const formatDurationMs = (ms: number): string => {
    if (ms >= 1000) {
      return `${(ms / 1000).toFixed(2)}s`;
    }
    if (ms >= 10) {
      return `${Math.round(ms)}ms`;
    }
    return `${ms.toFixed(1)}ms`;
  };

  const telemetryTone = telemetryInfo
    ? telemetryInfo.isBottleneck || telemetryInfo.hasError || telemetryInfo.sharePercent >= 45
      ? {
          pill: 'border-[#E5484D]/45 bg-[#E5484D]/15 text-[#F2B8B5]',
          bar: '#E5484D',
        }
      : telemetryInfo.sharePercent >= 15
        ? {
            pill: 'border-[#E5A93B]/45 bg-[#E5A93B]/15 text-[#EBC275]',
            bar: '#E5A93B',
          }
        : {
            pill: 'border-[#46A758]/40 bg-[#46A758]/15 text-[#7AD08A]',
            bar: '#46A758',
          }
    : null;

  return (
    <div
      className={`relative bg-[#141519] px-3.5 py-2.5 flex items-start justify-between gap-4 ${
        isCollapsed ? 'rounded-lg' : 'rounded-t-lg border-b border-white/[0.06]'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="header"
        className={`!h-2 !w-2 !-left-[5px] !border !border-[#141519] ${
          traceInfo ? '!bg-[#E5484D]' : '!bg-[#5E6AD2]'
        }`}
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            title={role.label}
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{ backgroundColor: role.dotColor }}
          />
          <span className="font-mono text-[12.5px] font-medium text-[#F7F8F8] tracking-[-0.01em] truncate max-w-[540px]">
            {method.className}
            <span className="text-[#5C6066]">#</span>
            <span>{method.signature}</span>
          </span>
          {method.isReadOnly && (
            <span
              title={
                method.externalArtifact
                  ? `Dependência externa somente leitura (${method.externalArtifact})`
                  : 'Dependência externa somente leitura'
              }
              className="shrink-0 rounded border border-white/[0.16] bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.04em] text-[#B4B8C2]"
            >
              LIB · read-only
            </span>
          )}
          {traceInfo?.isOriginFrame && (
            <span
              title={traceInfo.exceptionHeader ?? 'Origem da exceção na stacktrace'}
              className="shrink-0 rounded border border-[#E5484D]/40 bg-[#E5484D]/15 px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.04em] text-[#F2B8B5]"
            >
              origin
            </span>
          )}
          {diffInfo && (
            <span
              title={
                diffInfo.changeKind === 'ADDED'
                  ? `Método adicionado (+${diffInfo.addedLineCount} linhas)`
                  : diffInfo.changeKind === 'REMOVED'
                    ? `Método removido na ref comparada (-${diffInfo.deletedLineCount} linhas · somente leitura)`
                    : `Método modificado (+${diffInfo.addedLineCount} / -${diffInfo.deletedLineCount})`
              }
              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium tabular-nums ${
                diffInfo.changeKind === 'ADDED'
                  ? 'border-[#46A758]/40 bg-[#46A758]/15 text-[#7AD08A]'
                  : diffInfo.changeKind === 'REMOVED'
                    ? 'border-[#E5484D]/45 bg-[#E5484D]/15 text-[#F2B8B5]'
                    : 'border-[#E5A93B]/40 bg-[#E5A93B]/15 text-[#EBC275]'
              }`}
            >
              {diffInfo.changeKind === 'ADDED'
                ? `ADDED +${diffInfo.addedLineCount}`
                : diffInfo.changeKind === 'REMOVED'
                  ? `REMOVED -${diffInfo.deletedLineCount}`
                  : `MOD +${diffInfo.addedLineCount} -${diffInfo.deletedLineCount}`}
            </span>
          )}
          {telemetryInfo && telemetryTone && (
            <span
              title={`Total: ${formatDurationMs(telemetryInfo.totalDurationMs)} · Self: ${formatDurationMs(telemetryInfo.selfDurationMs)} · ${telemetryInfo.spanCount} span(s) · ${Math.round(telemetryInfo.sharePercent)}% do trace${telemetryInfo.isBottleneck ? ' · GARGALO' : ''}${telemetryInfo.hasError ? ' · ERRO' : ''}`}
              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium tabular-nums ${telemetryTone.pill}`}
            >
              {formatDurationMs(telemetryInfo.totalDurationMs)} ·{' '}
              {Math.round(telemetryInfo.sharePercent)}%
              {telemetryInfo.isBottleneck ? ' · HOT' : ''}
              {telemetryInfo.hasError ? ' · ERR' : ''}
            </span>
          )}
          {((method.cyclomaticComplexity ?? 1) >= 5 ||
            (method.fanIn ?? 0) >= 3 ||
            (method.fanOut ?? 0) >= 4) && (
            <span
              title={`Métricas de acoplamento & complexidade: Complexidade Ciclomática = ${method.cyclomaticComplexity ?? 1}, Fan-In = ${method.fanIn ?? 0} chamadores, Fan-Out = ${method.fanOut ?? 0} alvos`}
              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium tabular-nums ${
                (method.cyclomaticComplexity ?? 1) >= 10 || (method.fanOut ?? 0) >= 8
                  ? 'border-[#E5A93B]/45 bg-[#E5A93B]/15 text-[#EBC275]'
                  : 'border-white/[0.1] bg-white/[0.04] text-[#8A8F98]'
              }`}
            >
              CC {method.cyclomaticComplexity ?? 1} · {method.fanIn ?? 0}↓/{method.fanOut ?? 0}↑
            </span>
          )}
        </div>

        <p
          className="mt-0.5 pl-3.5 font-mono text-[11px] text-[#6E727B] truncate max-w-[560px] tabular-nums"
          title={method.filePath}
        >
          {subtitle}
        </p>

        {(effectBadges.length > 0 || uniqueDbBadges.length > 0) && (
          <div className="mt-1.5 pl-3.5 flex flex-wrap items-center gap-1">
            {effectBadges.map((badge) => (
              <span
                key={badge}
                className={`rounded border px-1.5 py-0.2 font-mono text-[9.5px] leading-[15px] ${getEffectBadgeClasses(badge)}`}
              >
                {badge}
              </span>
            ))}
            {uniqueDbBadges.map((acc) => {
              const isWrite = acc.operation === 'WRITE';
              return (
                <span
                  key={`${acc.operation}::${acc.tableName}`}
                  title={`${acc.operation} na tabela "${acc.tableName}" (${acc.entityName}) via ${acc.repositoryClassName}#${acc.repositoryMethodName}`}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.2 font-mono text-[9.5px] leading-[15px] ${
                    isWrite
                      ? 'border-[#FB923C]/40 bg-[#FB923C]/12 text-[#FDBA74]'
                      : 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#7DD3FC]'
                  }`}
                >
                  <Database className="h-2.5 w-2.5 shrink-0" />
                  <span>
                    {acc.operation} {acc.tableName}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Quiet Monochrome Header Actions */}
      <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
        {/* Spring AOP Intercepting Advices (@Aspect) */}
        {aopAdvices.length > 0 && (
          <div className="relative">
            <button
              type="button"
              title={`${aopAdvices.length} interceptador(es) @Aspect — clique para abrir o advice no canvas`}
              onClick={(e) => {
                e.stopPropagation();
                setAopOpen((prev) => !prev);
              }}
              className={`nodrag mr-1 h-6 inline-flex items-center gap-1 rounded border px-1.5 font-mono text-[10px] tabular-nums transition cursor-pointer ${
                aopOpen
                  ? 'border-[#A855F7]/65 bg-[#A855F7]/20 text-[#D8B4FE]'
                  : 'border-[#A855F7]/35 bg-[#A855F7]/10 text-[#D8B4FE] hover:border-[#A855F7]/60'
              }`}
            >
              <span>@AOP</span>
              <span>({aopAdvices.length})</span>
            </button>

            {aopOpen && (
              <div className="nodrag nowheel absolute right-0 top-full z-50 mt-1.5 w-72 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.78)] overflow-hidden font-sans">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5">
                  <span className="text-[11px] font-medium text-[#D8B4FE]">
                    Interceptadores @Aspect ({aopAdvices.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setAopOpen(false)}
                    className="rounded p-0.5 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto py-1">
                  {aopAdvices.map((advice) => {
                    const alreadyOpen = expandedSet.has(advice.id);
                    return (
                      <button
                        key={advice.id}
                        type="button"
                        title={advice.id}
                        onClick={() => {
                          onExpandCaller(method.id, advice.id);
                          setAopOpen(false);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-white/[0.05] transition flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-[#A855F7]" />
                          <span className="font-mono text-[11.5px] text-[#E3E4E8] truncate">
                            {advice.className}
                            <span className="text-[#5C6066]">#</span>
                            {advice.methodName}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#5C6066] shrink-0">
                          {alreadyOpen ? 'open' : shortenPackage(advice.packageName)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Spring / Architecture Diagnostics Trigger */}
        {diagnostics.length > 0 && (
          <div ref={diagnosticsRef} className="relative">
            <button
              type="button"
              title={`${diagnostics.length} alerta(s) arquiteturais / Spring — clique para ver detalhes`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleDiagnostics();
              }}
              className={`nodrag mr-1 h-6 inline-flex items-center gap-1 rounded border px-1.5 font-mono text-[10.5px] tabular-nums transition cursor-pointer ${
                hasWarningDiagnostic
                  ? diagnosticsOpen
                    ? 'border-[#E5A93B]/70 bg-[#E5A93B]/20 text-[#F5D28A]'
                    : 'border-[#E5A93B]/40 bg-[#E5A93B]/10 text-[#EBC275] hover:border-[#E5A93B]/65'
                  : diagnosticsOpen
                    ? 'border-[#5E6AD2]/60 bg-[#5E6AD2]/20 text-[#C4C8FA]'
                    : 'border-[#5E6AD2]/35 bg-[#5E6AD2]/10 text-[#A8AEF9] hover:border-[#5E6AD2]/60'
              }`}
            >
              <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
              <span>{diagnostics.length}</span>
            </button>

            {diagnosticsOpen && (
              <div className="nodrag nowheel absolute right-0 top-full z-50 mt-1.5 w-80 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.8)] overflow-hidden font-sans">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5">
                  <span className="text-[11px] font-medium text-[#EBC275]">
                    Alertas Arquiteturais ({diagnostics.length})
                  </span>
                  <button
                    type="button"
                    onClick={onCloseDiagnostics}
                    className="rounded p-0.5 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
                  {diagnostics.map((diag, idx) => (
                    <div key={`${diag.code}-${diag.relativeLine ?? idx}-${idx}`} className="px-3 py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11.5px] font-medium ${
                            diag.severity === 'WARNING' ? 'text-[#EBC275]' : 'text-[#A8AEF9]'
                          }`}
                        >
                          {diag.title}
                        </span>
                        {diag.relativeLine && (
                          <span className="font-mono text-[10px] text-[#6E727B] shrink-0 tabular-nums">
                            L{method.startLine + diag.relativeLine - 1}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-[#9A9FA9]">{diag.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {incomingCallers.length > 0 && (
          <button
            type="button"
            disabled={isAnalyzingImpact}
            title="Blast Radius — traçar todos os Entry Points e chamadores reversos que chegam neste método"
            onClick={(e) => {
              e.stopPropagation();
              onAnalyzeImpact(method.id);
            }}
            className="nodrag rounded p-1 text-[#6E727B] hover:bg-[#D08770]/15 hover:text-[#F0B49E] transition cursor-pointer disabled:opacity-50"
          >
            {isAnalyzingImpact ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D08770]" />
            ) : (
              <Radar className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {incomingCallers.length > 0 && (
          <div ref={callersRef} className="relative">
            <button
              type="button"
              title={`${incomingCallers.length} chamador(es) — clique para expandir quem chama este método`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCallers();
              }}
              className={`nodrag mr-1 h-6 inline-flex items-center gap-1 rounded border px-1.5 font-mono text-[10.5px] tabular-nums transition cursor-pointer ${
                callersOpen
                  ? 'border-[#5E6AD2]/60 bg-[#5E6AD2]/15 text-[#E3E4E8]'
                  : 'border-white/[0.08] bg-white/[0.03] text-[#8A8F98] hover:border-white/[0.15] hover:text-[#F7F8F8]'
              }`}
            >
              {loadingCallerId === method.id ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin text-[#8B90F7]" />
              ) : (
                <ArrowLeft className="h-2.5 w-2.5" />
              )}
              <span>{incomingCallers.length}</span>
            </button>

            {callersOpen && (
              <div className="nodrag nowheel absolute right-0 top-full z-50 mt-1.5 w-72 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.78)] overflow-hidden font-sans">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5">
                  <span className="text-[11px] font-medium text-[#8A8F98]">
                    Quem chama ({incomingCallers.length})
                  </span>
                  <button
                    type="button"
                    onClick={onCloseCallers}
                    className="rounded p-0.5 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto py-1">
                  {incomingCallers.map((caller) => {
                    const callerRole = getTypeRoleMeta(caller.typeKind, caller.typeAnnotations);
                    const alreadyOpen = expandedSet.has(caller.id);
                    return (
                      <button
                        key={caller.id}
                        type="button"
                        title={caller.id}
                        onClick={() => {
                          onExpandCaller(method.id, caller.id);
                          onCloseCallers();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-white/[0.05] transition flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: alreadyOpen ? '#5E6AD2' : callerRole.dotColor,
                            }}
                          />
                          <span className="font-mono text-[11.5px] text-[#E3E4E8] truncate">
                            {caller.className}
                            <span className="text-[#5C6066]">#</span>
                            {caller.methodName}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#5C6066] shrink-0">
                          {alreadyOpen ? 'open' : shortenPackage(caller.packageName)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {incomingCallers.length > 1 && (
                  <div className="border-t border-white/[0.07] p-1.5 bg-[#121316]">
                    <button
                      type="button"
                      onClick={() => {
                        onExpandAllCallers(
                          method.id,
                          incomingCallers.map((c) => c.id),
                        );
                        onCloseCallers();
                      }}
                      className="w-full rounded-md bg-white/[0.06] hover:bg-white/[0.1] py-1 text-[11.5px] font-medium text-[#E3E4E8] transition cursor-pointer"
                    >
                      Abrir todos ({incomingCallers.length})
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {hasOutgoingProjectCalls && (
          <div ref={expandMenuRef} className="relative">
            <button
              type="button"
              title="Auto-expandir fluxo a partir deste método"
              disabled={isExpandingSubgraph}
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpandMenu();
              }}
              className={`nodrag rounded p-1 transition cursor-pointer disabled:opacity-50 ${
                expandMenuOpen
                  ? 'bg-white/[0.08] text-[#F7F8F8]'
                  : 'text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8]'
              }`}
            >
              {isExpandingSubgraph ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B90F7]" />
              ) : (
                <ChevronsRight className="h-3.5 w-3.5" />
              )}
            </button>

            {expandMenuOpen && (
              <div className="nodrag nowheel absolute right-0 top-full z-50 mt-1.5 w-56 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.78)] overflow-hidden py-1 font-sans">
                <div className="px-3 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                  Auto-expandir fluxo
                </div>
                {AUTO_EXPAND_OPTIONS.map((opt) => (
                  <button
                    key={opt.depth}
                    type="button"
                    onClick={() => {
                      onCloseExpandMenu();
                      onAutoExpand(method.id, opt.depth, includeTrivialAccessors);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-white/[0.05] transition flex items-center justify-between text-[12px] text-[#E3E4E8] cursor-pointer"
                  >
                    <span>{opt.label}</span>
                    <span className="font-mono text-[10px] text-[#5C6066]">{opt.hint}</span>
                  </button>
                ))}
                <label className="mt-1 border-t border-white/[0.07] px-3 py-1.5 flex items-center gap-2 text-[11px] text-[#8A8F98] hover:text-[#E3E4E8] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeTrivialAccessors}
                    onChange={(e) => setIncludeTrivialAccessors(e.target.checked)}
                    className="accent-[#5E6AD2] rounded cursor-pointer"
                  />
                  Incluir getters/setters padrão
                </label>
              </div>
            )}
          </div>
        )}

        {/* Data Flow Symbol Picker */}
        <div ref={dataFlowRef} className="relative">
          <button
            type="button"
            title="Rastrear Fluxo de Dados (Data Flow) de um parâmetro ou variável"
            onClick={(e) => {
              e.stopPropagation();
              onToggleDataFlow();
            }}
            className={`nodrag rounded p-1 transition cursor-pointer ${
              dataFlowOpen || dataFlowInfo
                ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                : 'text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8]'
            }`}
          >
            <Waypoints className="h-3.5 w-3.5" />
          </button>

          {dataFlowOpen && (
            <div className="nodrag nowheel absolute right-0 top-full z-50 mt-1.5 w-60 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.78)] overflow-hidden font-sans">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5">
                <span className="text-[11px] font-medium text-[#8A8F98]">
                  Data Flow (rastrear símbolo)
                </span>
                <button
                  type="button"
                  onClick={onCloseDataFlow}
                  className="rounded p-0.5 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>

              <div className="p-2.5 space-y-2">
                {paramNames.length > 0 && (
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066] mb-1">
                      Parâmetros
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {paramNames.map((param) => (
                        <button
                          key={param}
                          type="button"
                          onClick={() => {
                            onTraceDataFlow(method.id, param);
                            onCloseDataFlow();
                          }}
                          className="rounded border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2 py-0.5 font-mono text-[11px] text-[#7DD3FC] hover:bg-[#38BDF8]/20 transition cursor-pointer"
                        >
                          {param}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {fieldNames.length > 0 && (
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066] mb-1">
                      Campos da classe
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {fieldNames.map((field) => (
                        <button
                          key={field}
                          type="button"
                          onClick={() => {
                            onTraceDataFlow(method.id, field);
                            onCloseDataFlow();
                          }}
                          className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-[#C8CBD0] hover:border-[#38BDF8]/40 hover:text-[#7DD3FC] transition cursor-pointer"
                        >
                          {field}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleCustomFlowSubmit} className="flex items-center gap-1 pt-1 border-t border-white/[0.06]">
                  <input
                    type="text"
                    value={customSymbol}
                    onChange={(e) => setCustomSymbol(e.target.value)}
                    placeholder="Variável local..."
                    className="flex-1 min-w-0 h-6 rounded border border-white/[0.09] bg-[#0D0E11] px-2 font-mono text-[11px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#38BDF8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!customSymbol.trim()}
                    className="h-6 rounded bg-[#38BDF8]/20 px-2 text-[10.5px] font-medium text-[#7DD3FC] hover:bg-[#38BDF8]/30 disabled:opacity-40 transition cursor-pointer"
                  >
                    Ir
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          title={
            hasClassContext
              ? 'Contexto da classe (campos e tipos referenciados)'
              : `Inspecionar tipo ${method.className}`
          }
          onClick={(e) => {
            e.stopPropagation();
            if (hasClassContext) {
              onToggleContext();
            } else {
              onInspectType(method.declaringTypeFqn);
            }
          }}
          className={`nodrag rounded p-1 transition cursor-pointer ${
            contextOpen
              ? 'bg-white/[0.08] text-[#F7F8F8]'
              : 'text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8]'
          }`}
        >
          <Braces className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title={
            isSpotlighted
              ? 'Sair do Spotlight (tecla F ou Esc)'
              : 'Spotlight — focar apenas a cadeia ancestral e descendente deste nó (tecla F)'
          }
          onClick={(e) => {
            e.stopPropagation();
            onToggleSpotlight(method.id);
          }}
          className={`nodrag rounded p-1 transition cursor-pointer ${
            isSpotlighted
              ? 'bg-[#5E6AD2]/20 text-[#A8AEF9]'
              : 'text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8]'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title={`Abrir no ${ideLabel} (${method.filePath}:${targetIdeLine})`}
          onClick={(e) => {
            e.stopPropagation();
            onOpenInIde(method.filePath, targetIdeLine);
          }}
          className="nodrag rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title={isCollapsed ? 'Expandir código' : 'Colapsar código'}
          onClick={() => onToggleCollapse(method.id)}
          className="nodrag rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          {isCollapsed ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
        </button>

        {hasChildNodes && (
          <button
            type="button"
            title="Fechar subárvore (descendentes deste nó)"
            onClick={() => onCloseSubtree(method.id)}
            className="nodrag rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            <Scissors className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          title="Fechar nó"
          onClick={() => onCloseNode(method.id)}
          className="nodrag rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Keep outgoing source handles attached to header right edge when collapsed */}
      {isCollapsed &&
        allSourceHandleLines.map((relativeLine) => (
          <Handle
            key={relativeLine}
            type="source"
            position={Position.Right}
            id={`line-${relativeLine}`}
            style={{ top: '50%' }}
            className={`!h-2 !w-2 !-right-[5px] !border !border-[#141519] ${
              traceInfo ? '!bg-[#E5484D]' : '!bg-[#5E6AD2]'
            }`}
          />
        ))}

      {/* Subtle proportional latency heat bar */}
      {telemetryInfo && telemetryTone && (
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] bg-white/[0.04] overflow-hidden rounded-b">
          <div
            className="h-full transition-[width]"
            style={{
              width: `${Math.min(100, Math.max(4, telemetryInfo.sharePercent))}%`,
              backgroundColor: telemetryTone.bar,
            }}
          />
        </div>
      )}
    </div>
  );
}

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';
import type { ThemedToken } from 'shiki/core';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Layers,
  Loader2,
  Scissors,
  X,
} from 'lucide-react';
import type { MethodFlowNode } from '../canvas/types';
import type { OutgoingCallDto } from '../types/api';
import { buildLineSegments } from '../utils/lineSegments';
import { tokenizeJavaSource } from '../utils/shikiHighlighter';
import { getTypeRoleBadge } from '../utils/typeBadges';

function getCallTooltip(call: OutgoingCallDto): string {
  const first = call.resolvedTargets[0];
  switch (call.resolutionKind) {
    case 'INTERFACE_SINGLE_IMPL':
      return first
        ? `Interface → Implementação: ${first.className} (${first.packageName})`
        : `Abrir ${call.methodName}`;
    case 'INTERFACE_MULTI_IMPL':
      return `Interface com ${call.resolvedTargets.length} implementações — clique para escolher`;
    case 'INTERFACE_NO_IMPL':
      return first
        ? `Interface sem implementação concreta (ex: Spring Data) — abrir ${first.className}`
        : `Abrir interface ${call.methodName}`;
    default:
      return first ? `Abrir ${first.className}#${call.methodName}` : `Abrir ${call.methodName}`;
  }
}

function MethodNodeComponent({ id, data, selected }: NodeProps<MethodFlowNode>) {
  const {
    method,
    isHighlighted,
    isCollapsed,
    hasChildNodes,
    expandedTargetIds,
    loadingCallId,
    onExpandTarget,
    onExpandMultipleTargets,
    onToggleCollapse,
    onCloseNode,
    onCloseSubtree,
    onHoverNode,
    onHoverCallLine,
  } = data;

  const updateNodeInternals = useUpdateNodeInternals();
  const [tokensByLine, setTokensByLine] = useState<ThemedToken[][] | null>(null);
  const [activeMultiCall, setActiveMultiCall] = useState<OutgoingCallDto | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const rawLines = useMemo(() => method.sourceCode.split('\n'), [method.sourceCode]);
  const expandedSet = useMemo(() => new Set(expandedTargetIds), [expandedTargetIds]);

  const projectCallsByLine = useMemo(() => {
    const map = new Map<number, OutgoingCallDto[]>();
    for (const call of method.outgoingCalls) {
      if (!call.isProjectCode || call.resolvedTargets.length === 0) {
        continue;
      }
      const existing = map.get(call.relativeLine);
      if (existing) {
        existing.push(call);
      } else {
        map.set(call.relativeLine, [call]);
      }
    }
    return map;
  }, [method.outgoingCalls]);

  const linesWithProjectCalls = useMemo(
    () => [...projectCallsByLine.keys()].sort((a, b) => a - b),
    [projectCallsByLine],
  );

  useEffect(() => {
    let cancelled = false;
    void tokenizeJavaSource(method.sourceCode).then((tokens) => {
      if (!cancelled) {
        setTokensByLine(tokens);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [method.sourceCode]);

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, tokensByLine, isCollapsed, method.sourceCode, updateNodeInternals]);

  useEffect(() => {
    if (!activeMultiCall) {
      return;
    }
    const handleOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setActiveMultiCall(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeMultiCall]);

  const badge = getTypeRoleBadge(method.typeKind, method.typeAnnotations);
  const totalProjectCalls = useMemo(
    () => method.outgoingCalls.filter((c) => c.isProjectCode && c.resolvedTargets.length > 0).length,
    [method.outgoingCalls],
  );

  const handleCallClick = (call: OutgoingCallDto) => {
    if (call.resolutionKind === 'INTERFACE_MULTI_IMPL' && call.resolvedTargets.length > 1) {
      setActiveMultiCall((prev) => (prev?.callId === call.callId ? null : call));
      return;
    }
    const target = call.resolvedTargets[0];
    if (!target) {
      return;
    }
    setActiveMultiCall(null);
    onExpandTarget(method.id, call.relativeLine, target.methodId, call.callId);
  };

  return (
    <div
      onMouseEnter={() => onHoverNode(method.id)}
      onMouseLeave={() => {
        onHoverNode(null);
        onHoverCallLine(method.id, null);
      }}
      className={`relative w-max min-w-[440px] max-w-[820px] rounded-xl border bg-[#0d1117] shadow-2xl transition-shadow ${
        isHighlighted
          ? 'border-indigo-400 ring-2 ring-indigo-500/60 shadow-indigo-500/25'
          : selected
            ? 'border-indigo-500/80 shadow-indigo-950/40'
            : 'border-slate-700/90 hover:border-slate-600'
      }`}
    >
      {/* Header (with incoming target handle on the left) */}
      <div
        className={`relative border-slate-800 bg-slate-900/95 px-3.5 py-2.5 flex items-start justify-between gap-3 ${
          isCollapsed ? 'rounded-xl' : 'rounded-t-xl border-b'
        }`}
      >
        <Handle
          type="target"
          position={Position.Left}
          id="header"
          className="!h-3 !w-3 !-left-[7px] !border-2 !border-slate-900 !bg-indigo-400"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${badge.className}`}
            >
              {badge.label}
            </span>
            <span className="font-mono text-xs font-semibold text-slate-100">
              {method.className}
              <span className="text-slate-500">#</span>
              <span className="text-indigo-300">{method.signature}</span>
            </span>
            {method.httpRoute && (
              <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                {method.httpRoute}
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400 font-mono">
            <span className="truncate max-w-[500px]" title={method.filePath}>
              {method.filePath}
            </span>
            <span className="text-slate-600">·</span>
            <span className="shrink-0">
              L{method.startLine}–{method.endLine}
            </span>
            {totalProjectCalls > 0 && (
              <>
                <span className="text-slate-600">·</span>
                <span className="shrink-0 text-indigo-300/90">
                  {totalProjectCalls} {totalProjectCalls === 1 ? 'chamada' : 'chamadas'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title={isCollapsed ? 'Expandir código' : 'Colapsar código'}
            onClick={() => onToggleCollapse(method.id)}
            className="nodrag rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            {isCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>

          {hasChildNodes && (
            <button
              type="button"
              title="Fechar subárvore (descendentes deste nó)"
              onClick={() => onCloseSubtree(method.id)}
              className="nodrag rounded-md p-1 text-slate-400 transition hover:bg-amber-500/15 hover:text-amber-300 cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            title="Fechar nó"
            onClick={() => onCloseNode(method.id)}
            className="nodrag rounded-md p-1 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* When collapsed, keep all outgoing source handles anchored to the header's right edge so edges stay attached */}
        {isCollapsed &&
          linesWithProjectCalls.map((relativeLine) => (
            <Handle
              key={relativeLine}
              type="source"
              position={Position.Right}
              id={`line-${relativeLine}`}
              style={{ top: '50%' }}
              className="!h-2.5 !w-2.5 !-right-[6px] !border-2 !border-slate-900 !bg-indigo-400"
            />
          ))}
      </div>

      {/* Collapsed compact footer hint */}
      {isCollapsed ? (
        <button
          type="button"
          onClick={() => onToggleCollapse(method.id)}
          className="nodrag w-full rounded-b-xl border-t border-slate-800/80 bg-[#0d1117] px-3.5 py-1.5 text-left text-[11px] text-slate-400 hover:text-slate-200 transition cursor-pointer"
        >
          {rawLines.length} linhas ocultas — clique para expandir
        </button>
      ) : (
        /* Code Body — rendered line-by-line with exact source Handles on lines that have outgoing project calls */
        <div className="py-2 font-mono text-[12px] leading-[22px] select-text">
          {rawLines.map((rawLine, lineIdx) => {
            const relativeLine = lineIdx + 1;
            const fileLineNumber = method.startLine + lineIdx;
            const lineCalls = projectCallsByLine.get(relativeLine) ?? [];
            const hasProjectCalls = lineCalls.length > 0;
            const lineTokens = tokensByLine?.[lineIdx] ?? null;
            const segments = buildLineSegments(lineTokens, rawLine, lineCalls);

            const hasExpandedCallOnLine = lineCalls.some((call) =>
              call.resolvedTargets.some((t) => expandedSet.has(t.methodId)),
            );
            const isPickerOnThisLine = activeMultiCall?.relativeLine === relativeLine;

            return (
              <div
                key={relativeLine}
                onMouseEnter={() => {
                  if (hasProjectCalls) {
                    onHoverCallLine(method.id, relativeLine);
                  }
                }}
                onMouseLeave={() => {
                  if (hasProjectCalls) {
                    onHoverCallLine(method.id, null);
                  }
                }}
                className={`relative flex items-start pr-5 transition-colors ${
                  hasProjectCalls ? 'hover:bg-indigo-500/8' : 'hover:bg-slate-800/30'
                }`}
              >
                {/* Line number gutter */}
                <span className="w-11 shrink-0 select-none pr-3 text-right text-[11px] text-slate-600">
                  {fileLineNumber}
                </span>

                {/* Syntax highlighted code line with clickable call buttons */}
                <div className="flex-1 whitespace-pre-wrap break-words pr-2">
                  {segments.length === 0 ? (
                    '\u00A0'
                  ) : (
                    segments.map((seg, segIdx) => {
                      if (!seg.call) {
                        return (
                          <span key={segIdx} style={{ color: seg.color }}>
                            {seg.text}
                          </span>
                        );
                      }

                      const call = seg.call;
                      const isExpanded = call.resolvedTargets.some((t) =>
                        expandedSet.has(t.methodId),
                      );
                      const isLoadingThis = loadingCallId === `${method.id}::${call.callId}`;
                      const isMulti =
                        call.resolutionKind === 'INTERFACE_MULTI_IMPL' &&
                        call.resolvedTargets.length > 1;

                      return (
                        <button
                          key={segIdx}
                          type="button"
                          title={getCallTooltip(call)}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCallClick(call);
                          }}
                          className={`nodrag inline-flex items-center gap-0.5 rounded px-0.5 -mx-0.5 transition cursor-pointer underline decoration-dotted underline-offset-3 ${
                            isExpanded
                              ? 'bg-emerald-500/18 decoration-emerald-400/80 hover:bg-emerald-500/28'
                              : isMulti
                                ? 'bg-amber-500/15 decoration-amber-400/80 hover:bg-amber-500/25'
                                : 'bg-indigo-500/15 decoration-indigo-400/80 hover:bg-indigo-500/30'
                          }`}
                          style={{ color: seg.color }}
                        >
                          <span>{seg.text}</span>
                          {isLoadingThis ? (
                            <Loader2 className="h-2.5 w-2.5 animate-spin text-indigo-300 shrink-0" />
                          ) : isMulti ? (
                            <GitBranch className="h-2.5 w-2.5 text-amber-300 shrink-0" />
                          ) : (
                            <ArrowUpRight
                              className={`h-2.5 w-2.5 shrink-0 ${
                                isExpanded ? 'text-emerald-300' : 'text-indigo-300'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Exact per-line source handle on the right edge */}
                {hasProjectCalls && (
                  <Handle
                    type="source"
                    position={Position.Right}
                    id={`line-${relativeLine}`}
                    style={{ top: '50%' }}
                    className={`!h-2.5 !w-2.5 !-right-[6px] !border-2 !border-[#0d1117] transition-colors ${
                      hasExpandedCallOnLine ? '!bg-emerald-400' : '!bg-indigo-400'
                    }`}
                  />
                )}

                {/* Multi-implementation picker popover anchored to this line */}
                {isPickerOnThisLine && activeMultiCall && (
                  <div
                    ref={pickerRef}
                    className="nodrag nowheel absolute right-3 top-full z-50 mt-1 w-72 rounded-lg border border-amber-500/40 bg-slate-900 shadow-2xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-3 py-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                        <Layers className="h-3.5 w-3.5" />
                        <span>Escolher implementação ({activeMultiCall.resolvedTargets.length})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveMultiCall(null)}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/70">
                      {activeMultiCall.resolvedTargets.map((target) => {
                        const alreadyOpen = expandedSet.has(target.methodId);
                        return (
                          <button
                            key={target.methodId}
                            type="button"
                            onClick={() => {
                              onExpandTarget(
                                method.id,
                                activeMultiCall.relativeLine,
                                target.methodId,
                                activeMultiCall.callId,
                              );
                              setActiveMultiCall(null);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-slate-800/80 transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-medium text-slate-100 truncate">
                                {target.className}
                              </p>
                              <p className="font-mono text-[10px] text-slate-400 truncate">
                                {target.packageName}
                              </p>
                            </div>
                            {alreadyOpen && (
                              <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                aberta
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="border-t border-slate-800 bg-slate-950/60 p-2">
                      <button
                        type="button"
                        onClick={() => {
                          onExpandMultipleTargets(
                            method.id,
                            activeMultiCall.relativeLine,
                            activeMultiCall.resolvedTargets.map((t) => t.methodId),
                            activeMultiCall.callId,
                          );
                          setActiveMultiCall(null);
                        }}
                        className="w-full rounded-md bg-amber-500/20 border border-amber-500/30 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30 transition cursor-pointer"
                      >
                        Abrir todas ({activeMultiCall.resolvedTargets.length})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const MethodNode = memo(MethodNodeComponent);

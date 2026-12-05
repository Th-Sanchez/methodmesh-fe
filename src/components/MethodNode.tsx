import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';
import type { ThemedToken } from 'shiki/core';
import {
  ArrowLeft,
  Braces,
  ChevronsRight,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  Scissors,
  X,
} from 'lucide-react';
import type { MethodFlowNode } from '../canvas/types';
import type { OutgoingCallDto } from '../types/api';
import { buildLineSegments } from '../utils/lineSegments';
import { tokenizeJavaSource } from '../utils/shikiHighlighter';
import { getEffectBadgeClasses, getTypeRoleMeta, shortenPackage } from '../utils/typeBadges';

function getCallTooltip(call: OutgoingCallDto): string {
  const first = call.resolvedTargets[0];
  switch (call.resolutionKind) {
    case 'EVENT_LISTENER':
      if (call.resolvedTargets.length > 1) {
        return `${call.resolvedTargets.length} listeners de evento — clique para escolher`;
      }
      return first
        ? `Evento → ${first.className} (${first.packageName})`
        : `Abrir listener de evento`;
    case 'INTERFACE_SINGLE_IMPL':
      return first
        ? `Interface → ${first.className} (${first.packageName})`
        : `Abrir ${call.methodName}`;
    case 'INTERFACE_MULTI_IMPL':
      return `${call.resolvedTargets.length} implementações — clique para escolher`;
    case 'INTERFACE_NO_IMPL':
      return first
        ? `Interface (${first.className}) — abrir definição`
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
    loadingCallerId,
    isExpandingSubgraph,
    idePreference,
    traceInfo,
    diffInfo,
    extraSourceHandleLines,
    onExpandTarget,
    onExpandMultipleTargets,
    onExpandCaller,
    onExpandAllCallers,
    onAutoExpand,
    onInspectType,
    onOpenInIde,
    onToggleCollapse,
    onCloseNode,
    onCloseSubtree,
    onHoverNode,
    onHoverCallLine,
  } = data;

  const updateNodeInternals = useUpdateNodeInternals();
  const [tokensByLine, setTokensByLine] = useState<ThemedToken[][] | null>(null);
  const [activeMultiCall, setActiveMultiCall] = useState<OutgoingCallDto | null>(null);
  const [callersOpen, setCallersOpen] = useState(false);
  const [expandMenuOpen, setExpandMenuOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);

  const pickerRef = useRef<HTMLDivElement>(null);
  const callersRef = useRef<HTMLDivElement>(null);
  const expandMenuRef = useRef<HTMLDivElement>(null);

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

  const allSourceHandleLineSet = useMemo(() => {
    const set = new Set<number>(projectCallsByLine.keys());
    for (const line of extraSourceHandleLines ?? []) {
      if (line >= 1 && line <= rawLines.length) {
        set.add(line);
      }
    }
    return set;
  }, [projectCallsByLine, extraSourceHandleLines, rawLines.length]);

  const allSourceHandleLines = useMemo(
    () => [...allSourceHandleLineSet].sort((a, b) => a - b),
    [allSourceHandleLineSet],
  );

  const hasOutgoingProjectCalls = projectCallsByLine.size > 0;
  const incomingCallers = method.incomingCallers ?? [];
  const effectBadges = method.effectBadges ?? [];
  const classFields = method.classFields ?? [];
  const referencedTypes = method.referencedTypes ?? [];
  const hasClassContext = classFields.length > 0 || referencedTypes.length > 0;
  const addedDiffLineSet = useMemo(
    () => new Set(diffInfo?.addedRelativeLines ?? []),
    [diffInfo],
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
  }, [
    id,
    tokensByLine,
    isCollapsed,
    contextOpen,
    method.sourceCode,
    allSourceHandleLines,
    updateNodeInternals,
  ]);

  useEffect(() => {
    if (!activeMultiCall && !callersOpen && !expandMenuOpen) {
      return;
    }
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (activeMultiCall && pickerRef.current && !pickerRef.current.contains(target)) {
        setActiveMultiCall(null);
      }
      if (callersOpen && callersRef.current && !callersRef.current.contains(target)) {
        setCallersOpen(false);
      }
      if (expandMenuOpen && expandMenuRef.current && !expandMenuRef.current.contains(target)) {
        setExpandMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeMultiCall, callersOpen, expandMenuOpen]);

  const role = getTypeRoleMeta(method.typeKind, method.typeAnnotations);
  const subtitle = method.httpRoute
    ? `${method.httpRoute} · L${method.startLine}–${method.endLine}`
    : `${method.declaringTypeFqn} · L${method.startLine}–${method.endLine}`;

  const ideLabel = idePreference === 'vscode' ? 'VS Code' : 'IntelliJ IDEA';
  const targetIdeLine = traceInfo?.fileLine ?? method.startLine;

  const handleCallClick = (call: OutgoingCallDto) => {
    const isAsyncEvent = call.resolutionKind === 'EVENT_LISTENER';
    if (
      (call.resolutionKind === 'INTERFACE_MULTI_IMPL' || isAsyncEvent) &&
      call.resolvedTargets.length > 1
    ) {
      setActiveMultiCall((prev) => (prev?.callId === call.callId ? null : call));
      return;
    }
    const target = call.resolvedTargets[0];
    if (!target) {
      return;
    }
    setActiveMultiCall(null);
    onExpandTarget(method.id, call.relativeLine, target.methodId, call.callId, isAsyncEvent);
  };

  const borderClass = traceInfo?.isOriginFrame
    ? 'border-[#E5484D]/75 shadow-[0_0_0_1px_rgba(229,72,77,0.35),0_16px_44px_rgba(0,0,0,0.72)]'
    : isHighlighted
      ? 'border-[#5E6AD2]/85 shadow-[0_0_0_1px_rgba(94,106,210,0.45),0_16px_44px_rgba(0,0,0,0.72)]'
      : traceInfo
        ? 'border-[#E5484D]/35 shadow-[0_14px_36px_rgba(0,0,0,0.62)]'
        : diffInfo
          ? diffInfo.changeKind === 'ADDED'
            ? 'border-[#46A758]/55 shadow-[0_14px_36px_rgba(0,0,0,0.62)]'
            : 'border-[#E5A93B]/55 shadow-[0_14px_36px_rgba(0,0,0,0.62)]'
          : selected
            ? 'border-white/[0.18] shadow-[0_16px_44px_rgba(0,0,0,0.7)]'
            : 'border-white/[0.08] hover:border-white/[0.14] shadow-[0_14px_36px_rgba(0,0,0,0.58)]';

  return (
    <div
      onMouseEnter={() => onHoverNode(method.id)}
      onMouseLeave={() => {
        onHoverNode(null);
        onHoverCallLine(method.id, null);
      }}
      className={`relative w-max min-w-[420px] max-w-[780px] rounded-lg border bg-[#101114] transition-colors ${borderClass}`}
    >
      {/* Header (with incoming target handle on the left) */}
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
                    : `Método modificado (+${diffInfo.addedLineCount} / -${diffInfo.deletedLineCount})`
                }
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium tabular-nums ${
                  diffInfo.changeKind === 'ADDED'
                    ? 'border-[#46A758]/40 bg-[#46A758]/15 text-[#7AD08A]'
                    : 'border-[#E5A93B]/40 bg-[#E5A93B]/15 text-[#EBC275]'
                }`}
              >
                {diffInfo.changeKind === 'ADDED'
                  ? `ADDED +${diffInfo.addedLineCount}`
                  : `MOD +${diffInfo.addedLineCount} -${diffInfo.deletedLineCount}`}
              </span>
            )}
          </div>

          <p
            className="mt-0.5 pl-3.5 font-mono text-[11px] text-[#6E727B] truncate max-w-[560px] tabular-nums"
            title={method.filePath}
          >
            {subtitle}
          </p>

          {effectBadges.length > 0 && (
            <div className="mt-1.5 pl-3.5 flex flex-wrap items-center gap-1">
              {effectBadges.map((badge) => (
                <span
                  key={badge}
                  className={`rounded border px-1.5 py-0.2 font-mono text-[9.5px] leading-[15px] ${getEffectBadgeClasses(badge)}`}
                >
                  {badge}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Quiet Monochrome Header Actions */}
        <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
          {/* Incoming Callers Trigger */}
          {incomingCallers.length > 0 && (
            <div ref={callersRef} className="relative">
              <button
                type="button"
                title={`${incomingCallers.length} chamador(es) — clique para expandir quem chama este método`}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandMenuOpen(false);
                  setCallersOpen((prev) => !prev);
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
                      onClick={() => setCallersOpen(false)}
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
                            setCallersOpen(false);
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
                          setCallersOpen(false);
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

          {/* Auto-Expand Subgraph Menu */}
          {hasOutgoingProjectCalls && (
            <div ref={expandMenuRef} className="relative">
              <button
                type="button"
                title="Auto-expandir fluxo a partir deste método"
                disabled={isExpandingSubgraph}
                onClick={(e) => {
                  e.stopPropagation();
                  setCallersOpen(false);
                  setExpandMenuOpen((prev) => !prev);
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
                <div className="nodrag nowheel absolute right-0 top-full z-50 mt-1.5 w-48 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.78)] overflow-hidden py-1 font-sans">
                  <div className="px-3 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                    Auto-expandir fluxo
                  </div>
                  {[
                    { label: '+1 nível', depth: 1, hint: 'diretos' },
                    { label: '+2 níveis', depth: 2, hint: 'padrão' },
                    { label: 'Cadeia completa', depth: 6, hint: 'até 30 nós' },
                  ].map((opt) => (
                    <button
                      key={opt.depth}
                      type="button"
                      onClick={() => {
                        setExpandMenuOpen(false);
                        onAutoExpand(method.id, opt.depth);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-white/[0.05] transition flex items-center justify-between text-[12px] text-[#E3E4E8] cursor-pointer"
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[10px] text-[#5C6066]">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Class Context & Referenced Types Drawer Toggle */}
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
                setContextOpen((prev) => !prev);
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

          {/* Open in IDE */}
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
      </div>

      {/* Collapsible Class Context Panel (Fields & Referenced Project Types) */}
      {!isCollapsed && contextOpen && hasClassContext && (
        <div className="nodrag nowheel border-b border-white/[0.06] bg-[#111216] px-3.5 py-2.5 space-y-2.5 text-[11.5px]">
          {classFields.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                  Campos de {method.className} ({classFields.length})
                </span>
                <button
                  type="button"
                  onClick={() => onInspectType(method.declaringTypeFqn)}
                  className="font-mono text-[10px] text-[#8B90F7] hover:underline cursor-pointer"
                >
                  Ver classe completa
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-0.5 font-mono text-[11px]">
                {classFields.map((field) => (
                  <div
                    key={field.name}
                    className="flex items-center gap-1.5 text-[#8A8F98] truncate"
                  >
                    {field.modifiers.length > 0 && (
                      <span className="text-[#52555E] shrink-0">
                        {field.modifiers.join(' ')}
                      </span>
                    )}
                    {field.isProjectType && field.typeFqn ? (
                      <button
                        type="button"
                        onClick={() => onInspectType(field.typeFqn!)}
                        title={`Inspecionar ${field.typeFqn}`}
                        className="text-[#8B90F7] underline decoration-[#5E6AD2]/50 underline-offset-2 hover:decoration-[#8B90F7] cursor-pointer shrink-0"
                      >
                        {field.typeName}
                      </button>
                    ) : (
                      <span className="text-[#A1A6B0] shrink-0">{field.typeName}</span>
                    )}
                    <span className="text-[#E3E4E8] truncate">{field.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {referencedTypes.length > 0 && (
            <div>
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066] mb-1">
                Tipos do projeto ({referencedTypes.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {referencedTypes.map((refType) => {
                  const typeRole = getTypeRoleMeta(refType.kind, refType.annotations);
                  return (
                    <button
                      key={refType.fqn}
                      type="button"
                      title={`Inspecionar ${refType.fqn}`}
                      onClick={() => onInspectType(refType.fqn)}
                      className="inline-flex items-center gap-1.5 rounded border border-white/[0.08] bg-[#16171B] px-2 py-0.5 font-mono text-[10.5px] text-[#D0D4DC] hover:border-[#5E6AD2]/60 hover:text-[#F7F8F8] transition cursor-pointer"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: typeRole.dotColor }}
                      />
                      <span>{refType.simpleName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Body */}
      {isCollapsed ? (
        <button
          type="button"
          onClick={() => onToggleCollapse(method.id)}
          className="nodrag w-full rounded-b-lg border-t border-white/[0.05] bg-[#0D0E11] px-3.5 py-1.5 text-left font-mono text-[11px] text-[#5C6066] hover:text-[#A1A6B0] transition cursor-pointer"
        >
          {rawLines.length} lines collapsed — click to expand
        </button>
      ) : (
        <div className="rounded-b-lg bg-[#0D0E11] py-2 font-mono text-[12px] leading-[22px] select-text">
          {rawLines.map((rawLine, lineIdx) => {
            const relativeLine = lineIdx + 1;
            const fileLineNumber = method.startLine + lineIdx;
            const lineCalls = projectCallsByLine.get(relativeLine) ?? [];
            const hasProjectCalls = lineCalls.length > 0;
            const hasSourceHandle = allSourceHandleLineSet.has(relativeLine);
            const lineTokens = tokensByLine?.[lineIdx] ?? null;
            const segments = buildLineSegments(lineTokens, rawLine, lineCalls);

            const hasExpandedCallOnLine = lineCalls.some((call) =>
              call.resolvedTargets.some((t) => expandedSet.has(t.methodId)),
            );
            const isPickerOnThisLine = activeMultiCall?.relativeLine === relativeLine;
            const isTraceLine = traceInfo?.relativeLine === relativeLine;
            const isDiffAddedLine = addedDiffLineSet.has(relativeLine);

            return (
              <div
                key={relativeLine}
                onMouseEnter={() => {
                  if (hasSourceHandle) {
                    onHoverCallLine(method.id, relativeLine);
                  }
                }}
                onMouseLeave={() => {
                  if (hasSourceHandle) {
                    onHoverCallLine(method.id, null);
                  }
                }}
                className={`relative flex items-start pr-5 transition-colors ${
                  isTraceLine
                    ? traceInfo?.isOriginFrame
                      ? 'bg-[#E5484D]/[0.16] shadow-[inset_2px_0_0_#E5484D]'
                      : 'bg-[#E5484D]/[0.09] shadow-[inset_2px_0_0_rgba(229,72,77,0.65)]'
                    : isDiffAddedLine
                      ? 'bg-[#46A758]/[0.1] shadow-[inset_2px_0_0_#46A758]'
                      : hasExpandedCallOnLine
                        ? 'bg-[#5E6AD2]/[0.07] hover:bg-[#5E6AD2]/[0.11]'
                        : hasProjectCalls
                          ? 'hover:bg-white/[0.03]'
                          : 'hover:bg-white/[0.015]'
                }`}
              >
                {/* Line number gutter */}
                <span
                  className={`w-11 shrink-0 select-none pr-3 text-right text-[11px] tabular-nums ${
                    isTraceLine
                      ? 'text-[#F2B8B5] font-medium'
                      : isDiffAddedLine
                        ? 'text-[#7AD08A] font-medium'
                        : 'text-[#464952]'
                  }`}
                >
                  {isDiffAddedLine ? `+${fileLineNumber}` : fileLineNumber}
                </span>

                {/* Syntax highlighted code line with quiet Linear clickable calls */}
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
                      const isEvent = call.resolutionKind === 'EVENT_LISTENER';

                      return (
                        <button
                          key={segIdx}
                          type="button"
                          title={getCallTooltip(call)}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCallClick(call);
                          }}
                          className={`nodrag inline-flex items-center gap-1 rounded-[3px] px-0.5 -mx-0.5 transition cursor-pointer underline underline-offset-[3px] ${
                            isEvent
                              ? isExpanded
                                ? 'decoration-dashed decoration-[#9D7CD8] bg-[#9D7CD8]/15 hover:bg-[#9D7CD8]/25'
                                : 'decoration-dashed decoration-[#9D7CD8]/75 hover:decoration-[#9D7CD8] hover:bg-white/[0.06]'
                              : isExpanded
                                ? 'decoration-[#5E6AD2] bg-[#5E6AD2]/15 hover:bg-[#5E6AD2]/25'
                                : isMulti
                                  ? 'decoration-[#E5A93B]/65 hover:decoration-[#E5A93B] hover:bg-white/[0.06]'
                                  : 'decoration-white/25 hover:decoration-[#5E6AD2] hover:bg-white/[0.06]'
                          }`}
                          style={{ color: seg.color }}
                        >
                          <span>{seg.text}</span>
                          {isLoadingThis && (
                            <Loader2 className="h-2.5 w-2.5 animate-spin text-[#8B90F7] shrink-0" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Exact per-line source handle dot on the right edge */}
                {hasSourceHandle && (
                  <Handle
                    type="source"
                    position={Position.Right}
                    id={`line-${relativeLine}`}
                    style={{ top: '50%' }}
                    className={`!h-2 !w-2 !-right-[5px] !border !border-[#0D0E11] transition-colors ${
                      isTraceLine
                        ? '!bg-[#E5484D]'
                        : hasExpandedCallOnLine
                          ? '!bg-[#5E6AD2]'
                          : '!bg-[#4A4D56]'
                    }`}
                  />
                )}

                {/* Linear-style Monochrome Multi-Implementation Popover */}
                {isPickerOnThisLine && activeMultiCall && (
                  <div
                    ref={pickerRef}
                    className="nodrag nowheel absolute left-10 top-full z-50 mt-1 w-64 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.78)] overflow-hidden font-sans"
                  >
                    <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5">
                      <span className="text-[11px] font-medium text-[#8A8F98]">
                        {activeMultiCall.resolvedTargets.length}{' '}
                        {activeMultiCall.resolutionKind === 'EVENT_LISTENER'
                          ? 'Event Listeners'
                          : 'Implementations'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveMultiCall(null)}
                        className="rounded p-0.5 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="max-h-52 overflow-y-auto py-1">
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
                                activeMultiCall.resolutionKind === 'EVENT_LISTENER',
                              );
                              setActiveMultiCall(null);
                            }}
                            className="w-full px-3 py-1.5 text-left hover:bg-white/[0.05] transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-1.5 w-1.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: alreadyOpen ? '#5E6AD2' : '#8A8F98',
                                }}
                              />
                              <span className="font-mono text-[11.5px] text-[#E3E4E8] truncate">
                                {target.className}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-[#5C6066] shrink-0">
                              {alreadyOpen ? 'open' : shortenPackage(target.packageName)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="border-t border-white/[0.07] p-1.5 bg-[#121316]">
                      <button
                        type="button"
                        onClick={() => {
                          onExpandMultipleTargets(
                            method.id,
                            activeMultiCall.relativeLine,
                            activeMultiCall.resolvedTargets.map((t) => t.methodId),
                            activeMultiCall.callId,
                            activeMultiCall.resolutionKind === 'EVENT_LISTENER',
                          );
                          setActiveMultiCall(null);
                        }}
                        className="w-full rounded-md bg-white/[0.06] hover:bg-white/[0.1] py-1 text-[11.5px] font-medium text-[#E3E4E8] transition cursor-pointer"
                      >
                        Open all ({activeMultiCall.resolvedTargets.length})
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

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import type { ThemedToken } from 'shiki/core';
import type { MethodFlowNode } from '../canvas/types';
import type { OutgoingCallDto } from '../types/api';
import { tokenizeSource } from '../utils/shikiHighlighter';
import { useTheme } from '../utils/ThemeContext';
import { ClassContextPanel } from './method-node/ClassContextPanel';
import { MethodCodeBody } from './method-node/MethodCodeBody';
import { MethodNodeHeader } from './method-node/MethodNodeHeader';

const JDK_EXTERNAL_PREFIXES = [
  'java.',
  'javax.',
  'jakarta.',
  'sun.',
  'com.sun.',
  'jdk.',
  'kotlin.',
  'org.w3c.',
  'org.xml.',
];

function isInspectableExternalCall(call: OutgoingCallDto): boolean {
  if (call.isProjectCode || call.resolutionKind !== 'EXTERNAL' || !call.targetMethodId) {
    return false;
  }
  const fqn = call.targetMethodId.split('#')[0] ?? '';
  if (!fqn.includes('.')) {
    return false;
  }
  return !JDK_EXTERNAL_PREFIXES.some((prefix) => fqn.startsWith(prefix));
}

function MethodNodeComponent({ id, data, selected }: NodeProps<MethodFlowNode>) {
  const { resolvedTheme } = useTheme();
  const {
    method,
    isHighlighted,
    isSpotlighted,
    isDimmed,
    isCollapsed,
    hasChildNodes,
    expandedTargetIds,
    loadingCallId,
    loadingCallerId,
    isExpandingSubgraph,
    isAnalyzingImpact,
    idePreference,
    traceInfo,
    diffInfo,
    dataFlowInfo,
    telemetryInfo,
    dbAccesses,
    extraSourceHandleLines,
    onExpandTarget,
    onExpandMultipleTargets,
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
    onHoverNode,
    onHoverCallLine,
  } = data;

  const updateNodeInternals = useUpdateNodeInternals();
  const [tokensByLine, setTokensByLine] = useState<ThemedToken[][] | null>(null);
  const [activeMultiCall, setActiveMultiCall] = useState<OutgoingCallDto | null>(null);
  const [callersOpen, setCallersOpen] = useState(false);
  const [expandMenuOpen, setExpandMenuOpen] = useState(false);
  const [dataFlowOpen, setDataFlowOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);

  const pickerRef = useRef<HTMLDivElement>(null);
  const callersRef = useRef<HTMLDivElement>(null);
  const expandMenuRef = useRef<HTMLDivElement>(null);
  const dataFlowRef = useRef<HTMLDivElement>(null);
  const diagnosticsRef = useRef<HTMLDivElement>(null);

  const rawLines = useMemo(() => method.sourceCode.split('\n'), [method.sourceCode]);
  const expandedSet = useMemo(() => new Set(expandedTargetIds), [expandedTargetIds]);

  const projectCallsByLine = useMemo(() => {
    const map = new Map<number, OutgoingCallDto[]>();
    for (const call of method.outgoingCalls) {
      const isClickableProject = call.isProjectCode && call.resolvedTargets.length > 0;
      const isClickableExternal = isInspectableExternalCall(call);
      if (!isClickableProject && !isClickableExternal) {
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

  const hasOutgoingProjectCalls = useMemo(
    () => method.outgoingCalls.some((call) => call.isProjectCode && call.resolvedTargets.length > 0),
    [method.outgoingCalls],
  );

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

  const classFields = method.classFields ?? [];
  const referencedTypes = method.referencedTypes ?? [];
  const hasClassContext = classFields.length > 0 || referencedTypes.length > 0;
  const showInlineDiff = diffInfo ? diffInfo.showInlineDiff !== false : false;
  const addedDiffLineSet = useMemo(
    () => (showInlineDiff ? new Set(diffInfo?.addedRelativeLines ?? []) : new Set<number>()),
    [diffInfo, showInlineDiff],
  );

  useEffect(() => {
    let cancelled = false;
    void tokenizeSource(method.sourceCode, method.filePath, resolvedTheme).then((tokens) => {
      if (!cancelled) {
        setTokensByLine(tokens);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [method.sourceCode, method.filePath, resolvedTheme]);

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
    if (!activeMultiCall && !callersOpen && !expandMenuOpen && !dataFlowOpen && !diagnosticsOpen) {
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
      if (dataFlowOpen && dataFlowRef.current && !dataFlowRef.current.contains(target)) {
        setDataFlowOpen(false);
      }
      if (diagnosticsOpen && diagnosticsRef.current && !diagnosticsRef.current.contains(target)) {
        setDiagnosticsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeMultiCall, callersOpen, expandMenuOpen, dataFlowOpen, diagnosticsOpen]);

  const handleCallClick = (call: OutgoingCallDto) => {
    const isAsyncEvent = call.resolutionKind === 'EVENT_LISTENER';
    const isCrossService = call.resolutionKind === 'CROSS_SERVICE';
    const isAsyncBoundary = Boolean(call.crossesThreadBoundary) && !isAsyncEvent;
    if (
      (call.resolutionKind === 'INTERFACE_MULTI_IMPL' || isAsyncEvent || isCrossService) &&
      call.resolvedTargets.length > 1
    ) {
      setActiveMultiCall((prev) => (prev?.callId === call.callId ? null : call));
      return;
    }
    const target = call.resolvedTargets[0];
    const targetMethodId = target?.methodId ?? (isInspectableExternalCall(call) ? call.targetMethodId : null);
    if (!targetMethodId) {
      return;
    }
    setActiveMultiCall(null);
    onExpandTarget(
      method.id,
      call.relativeLine,
      targetMethodId,
      call.callId,
      isAsyncEvent,
      isCrossService,
      isAsyncBoundary,
    );
  };

  const borderClass = traceInfo?.isOriginFrame
    ? 'border-[#E5484D]/75 shadow-[0_0_0_1px_rgba(229,72,77,0.35),0_16px_44px_rgba(0,0,0,0.72)]'
    : telemetryInfo?.isBottleneck || telemetryInfo?.hasError
      ? 'border-[#E5484D]/70 shadow-[0_0_0_1px_rgba(229,72,77,0.3),0_16px_44px_rgba(0,0,0,0.72)]'
      : isHighlighted
        ? 'border-[#5E6AD2]/85 shadow-[0_0_0_1px_rgba(94,106,210,0.45),0_16px_44px_rgba(0,0,0,0.72)]'
        : traceInfo
          ? 'border-[#E5484D]/35 shadow-[0_14px_36px_rgba(0,0,0,0.62)]'
          : telemetryInfo && telemetryInfo.sharePercent >= 25
            ? 'border-[#E5A93B]/55 shadow-[0_14px_36px_rgba(0,0,0,0.62)]'
            : diffInfo
              ? diffInfo.changeKind === 'ADDED'
                ? 'border-[#46A758]/55 shadow-[0_14px_36px_rgba(0,0,0,0.62)]'
                : diffInfo.changeKind === 'REMOVED'
                  ? 'border-dashed border-[#E5484D]/70 opacity-80 shadow-[0_14px_36px_rgba(0,0,0,0.62)]'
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
      className={`relative w-max min-w-[420px] max-w-[780px] rounded-lg border bg-[#101114] transition-[opacity,border-color,box-shadow] ${borderClass} ${
        isDimmed ? 'opacity-25 hover:opacity-85' : 'opacity-100'
      }`}
    >
      <MethodNodeHeader
        method={method}
        isCollapsed={isCollapsed}
        isSpotlighted={isSpotlighted}
        hasChildNodes={hasChildNodes}
        hasOutgoingProjectCalls={hasOutgoingProjectCalls}
        hasClassContext={hasClassContext}
        expandedSet={expandedSet}
        allSourceHandleLines={allSourceHandleLines}
        loadingCallerId={loadingCallerId}
        isExpandingSubgraph={isExpandingSubgraph}
        isAnalyzingImpact={isAnalyzingImpact}
        idePreference={idePreference}
        traceInfo={traceInfo}
        diffInfo={diffInfo}
        dataFlowInfo={dataFlowInfo}
        telemetryInfo={telemetryInfo}
        dbAccesses={dbAccesses}
        callersOpen={callersOpen}
        expandMenuOpen={expandMenuOpen}
        dataFlowOpen={dataFlowOpen}
        diagnosticsOpen={diagnosticsOpen}
        contextOpen={contextOpen}
        callersRef={callersRef}
        expandMenuRef={expandMenuRef}
        dataFlowRef={dataFlowRef}
        diagnosticsRef={diagnosticsRef}
        onToggleCallers={() => {
          setExpandMenuOpen(false);
          setDataFlowOpen(false);
          setDiagnosticsOpen(false);
          setCallersOpen((prev) => !prev);
        }}
        onCloseCallers={() => setCallersOpen(false)}
        onToggleExpandMenu={() => {
          setCallersOpen(false);
          setDataFlowOpen(false);
          setDiagnosticsOpen(false);
          setExpandMenuOpen((prev) => !prev);
        }}
        onCloseExpandMenu={() => setExpandMenuOpen(false)}
        onToggleDataFlow={() => {
          setCallersOpen(false);
          setExpandMenuOpen(false);
          setDiagnosticsOpen(false);
          setDataFlowOpen((prev) => !prev);
        }}
        onCloseDataFlow={() => setDataFlowOpen(false)}
        onToggleDiagnostics={() => {
          setCallersOpen(false);
          setExpandMenuOpen(false);
          setDataFlowOpen(false);
          setDiagnosticsOpen((prev) => !prev);
        }}
        onCloseDiagnostics={() => setDiagnosticsOpen(false)}
        onToggleContext={() => setContextOpen((prev) => !prev)}
        onExpandCaller={onExpandCaller}
        onExpandAllCallers={onExpandAllCallers}
        onAnalyzeImpact={onAnalyzeImpact}
        onAutoExpand={onAutoExpand}
        onInspectType={onInspectType}
        onTraceDataFlow={onTraceDataFlow}
        onOpenInIde={onOpenInIde}
        onToggleCollapse={onToggleCollapse}
        onToggleSpotlight={onToggleSpotlight}
        onCloseNode={onCloseNode}
        onCloseSubtree={onCloseSubtree}
      />

      {!isCollapsed && contextOpen && hasClassContext && (
        <ClassContextPanel
          className={method.className}
          declaringTypeFqn={method.declaringTypeFqn}
          classFields={classFields}
          referencedTypes={referencedTypes}
          onInspectType={onInspectType}
        />
      )}

      {isCollapsed ? (
        <button
          type="button"
          onClick={() => onToggleCollapse(method.id)}
          className="nodrag w-full rounded-b-lg border-t border-white/[0.05] bg-[#0D0E11] px-3.5 py-1.5 text-left font-mono text-[11px] text-[#5C6066] hover:text-[#A1A6B0] transition cursor-pointer"
        >
          {rawLines.length} lines collapsed — click to expand
        </button>
      ) : (
        <MethodCodeBody
          method={method}
          rawLines={rawLines}
          tokensByLine={tokensByLine}
          projectCallsByLine={projectCallsByLine}
          allSourceHandleLineSet={allSourceHandleLineSet}
          expandedSet={expandedSet}
          addedDiffLineSet={addedDiffLineSet}
          deletedDiffHunks={showInlineDiff ? (diffInfo?.deletedHunks ?? []) : []}
          loadingCallId={loadingCallId}
          traceInfo={traceInfo}
          dataFlowInfo={dataFlowInfo}
          activeMultiCall={activeMultiCall}
          pickerRef={pickerRef}
          onCallClick={handleCallClick}
          onCloseMultiPicker={() => setActiveMultiCall(null)}
          onExpandTarget={onExpandTarget}
          onExpandMultipleTargets={onExpandMultipleTargets}
          onHoverCallLine={onHoverCallLine}
        />
      )}
    </div>
  );
}

export const MethodNode = memo(MethodNodeComponent);

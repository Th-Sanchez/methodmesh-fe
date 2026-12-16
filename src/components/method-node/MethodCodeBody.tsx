import { Fragment, type RefObject } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { ThemedToken } from 'shiki/core';
import { Loader2 } from 'lucide-react';
import type { NodeDataFlowInfo, NodeTraceInfo } from '../../canvas/types';
import type {
  DataFlowLineDto,
  DataFlowRole,
  DeletedDiffHunkDto,
  MethodDetailResponse,
  OutgoingCallDto,
} from '../../types/api';
import { buildLineSegments } from '../../utils/lineSegments';
import { MultiTargetPopover } from './MultiTargetPopover';

function getDataFlowRoleShort(role: DataFlowRole): string {
  switch (role) {
    case 'DECLARED':
      return 'DECL';
    case 'WRITTEN':
      return 'WRITE';
    case 'TRANSFORMED':
      return 'XFORM';
    case 'PASSED':
      return 'PASS';
    case 'RETURNED':
      return 'RET';
    default:
      return 'READ';
  }
}

function getCallTooltip(call: OutgoingCallDto): string {
  const first = call.resolvedTargets[0];
  let base: string;
  switch (call.resolutionKind) {
    case 'EXTERNAL':
      base = call.targetMethodId
        ? `Dependência externa (somente leitura) — clique para inspecionar ${call.targetMethodId}`
        : `Dependência externa: ${call.methodName}`;
      break;
    case 'CROSS_SERVICE':
      if (call.resolvedTargets.length > 1) {
        base = `Cross-Service Mesh (${call.resolvedTargets.length} destinos) — clique para escolher`;
      } else {
        base = first
          ? `Cross-Service Mesh → ${first.className} (${first.packageName})`
          : `Abrir destino cross-service`;
      }
      break;
    case 'EVENT_LISTENER':
      if (call.resolvedTargets.length > 1) {
        base = `${call.resolvedTargets.length} listeners de evento — clique para escolher`;
      } else {
        base = first
          ? `Evento → ${first.className} (${first.packageName})`
          : `Abrir listener de evento`;
      }
      break;
    case 'INTERFACE_SINGLE_IMPL':
      base = first
        ? `Interface → ${first.className} (${first.packageName})`
        : `Abrir ${call.methodName}`;
      break;
    case 'INTERFACE_MULTI_IMPL':
      base = `${call.resolvedTargets.length} implementações — clique para escolher`;
      break;
    case 'INTERFACE_NO_IMPL':
      base = first
        ? `Interface (${first.className}) — abrir definição`
        : `Abrir interface ${call.methodName}`;
      break;
    default:
      base = first ? `Abrir ${first.className}#${call.methodName}` : `Abrir ${call.methodName}`;
      break;
  }
  return call.crossesThreadBoundary && call.resolutionKind !== 'EVENT_LISTENER'
    ? `${base} · ASYNC`
    : base;
}

interface MethodCodeBodyProps {
  method: MethodDetailResponse;
  rawLines: string[];
  tokensByLine: ThemedToken[][] | null;
  projectCallsByLine: Map<number, OutgoingCallDto[]>;
  allSourceHandleLineSet: Set<number>;
  expandedSet: Set<string>;
  addedDiffLineSet: Set<number>;
  deletedDiffHunks: DeletedDiffHunkDto[];
  loadingCallId: string | null;
  traceInfo: NodeTraceInfo | null;
  dataFlowInfo: NodeDataFlowInfo | null;
  activeMultiCall: OutgoingCallDto | null;
  pickerRef: RefObject<HTMLDivElement | null>;
  onCallClick: (call: OutgoingCallDto) => void;
  onCloseMultiPicker: () => void;
  onExpandTarget: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodId: string,
    callId: string,
    isAsyncEvent?: boolean,
    isCrossService?: boolean,
    isAsyncBoundary?: boolean,
  ) => void;
  onExpandMultipleTargets: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodIds: string[],
    callId: string,
    isAsyncEvent?: boolean,
    isCrossService?: boolean,
    isAsyncBoundary?: boolean,
  ) => void;
  onHoverCallLine: (sourceMethodId: string, relativeLine: number | null) => void;
}

export function MethodCodeBody({
  method,
  rawLines,
  tokensByLine,
  projectCallsByLine,
  allSourceHandleLineSet,
  expandedSet,
  addedDiffLineSet,
  deletedDiffHunks,
  loadingCallId,
  traceInfo,
  dataFlowInfo,
  activeMultiCall,
  pickerRef,
  onCallClick,
  onCloseMultiPicker,
  onExpandTarget,
  onExpandMultipleTargets,
  onHoverCallLine,
}: MethodCodeBodyProps) {
  const dataFlowLineMap = new Map<number, DataFlowLineDto>();
  for (const item of dataFlowInfo?.lines ?? []) {
    dataFlowLineMap.set(item.relativeLine, item);
  }
  const diagnosticByLine = new Map<number, { title: string; detail: string; severity: string }>();
  for (const diag of method.diagnostics ?? []) {
    if (diag.relativeLine && !diagnosticByLine.has(diag.relativeLine)) {
      diagnosticByLine.set(diag.relativeLine, diag);
    }
  }
  const deletedAfterLineMap = new Map<number, string[]>();
  for (const hunk of deletedDiffHunks) {
    const existing = deletedAfterLineMap.get(hunk.afterRelativeLine);
    if (existing) {
      existing.push(...hunk.lines);
    } else {
      deletedAfterLineMap.set(hunk.afterRelativeLine, [...hunk.lines]);
    }
  }

  const renderDeletedBlock = (afterLine: number) => {
    const removed = deletedAfterLineMap.get(afterLine);
    if (!removed || removed.length === 0) {
      return null;
    }
    return removed.map((deletedText, idx) => (
      <div
        key={`del-${afterLine}-${idx}`}
        className="relative flex items-start pr-5 bg-[#E5484D]/[0.11] shadow-[inset_2px_0_0_rgba(229,72,77,0.75)] select-text"
      >
        <span className="w-11 shrink-0 select-none pr-3 text-right text-[11px] tabular-nums text-[#F2B8B5]/80 font-medium">
          -
        </span>
        <div className="flex-1 whitespace-pre-wrap break-words pr-2 text-[#F2B8B5]/80 line-through decoration-[#E5484D]/35">
          {deletedText.length > 0 ? deletedText : '\u00A0'}
        </div>
      </div>
    ));
  };

  return (
    <div className="rounded-b-lg bg-[#0D0E11] py-2 font-mono text-[12px] leading-[22px] select-text">
      {renderDeletedBlock(0)}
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
        const dataFlowLine = dataFlowLineMap.get(relativeLine) ?? null;
        const diagOnLine = diagnosticByLine.get(relativeLine) ?? null;

        return (
          <Fragment key={relativeLine}>
            <div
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
                : dataFlowLine
                  ? 'bg-[#38BDF8]/[0.11] shadow-[inset_2px_0_0_#38BDF8]'
                  : isDiffAddedLine
                    ? 'bg-[#46A758]/[0.1] shadow-[inset_2px_0_0_#46A758]'
                    : diagOnLine
                      ? 'bg-[#E5A93B]/[0.07] shadow-[inset_2px_0_0_rgba(229,169,59,0.75)]'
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
                  : dataFlowLine
                    ? 'text-[#7DD3FC] font-medium'
                    : isDiffAddedLine
                      ? 'text-[#7AD08A] font-medium'
                      : 'text-[#464952]'
              }`}
            >
              {isDiffAddedLine ? `+${fileLineNumber}` : fileLineNumber}
            </span>

            {/* Syntax highlighted code line with quiet Linear clickable calls */}
            <div className="flex-1 whitespace-pre-wrap break-words pr-2">
              {segments.length === 0
                ? '\u00A0'
                : segments.map((seg, segIdx) => {
                    if (!seg.call) {
                      return (
                        <span key={segIdx} style={{ color: seg.color }}>
                          {seg.text}
                        </span>
                      );
                    }

                    const call = seg.call;
                    const isExternalLib = !call.isProjectCode && call.resolutionKind === 'EXTERNAL';
                    const isExpanded =
                      call.resolvedTargets.some((t) => expandedSet.has(t.methodId)) ||
                      (isExternalLib && Boolean(call.targetMethodId && expandedSet.has(call.targetMethodId)));
                    const isLoadingThis = loadingCallId === `${method.id}::${call.callId}`;
                    const isMulti =
                      call.resolutionKind === 'INTERFACE_MULTI_IMPL' &&
                      call.resolvedTargets.length > 1;
                    const isEvent = call.resolutionKind === 'EVENT_LISTENER';
                    const isCrossService = call.resolutionKind === 'CROSS_SERVICE';
                    const isAsyncBoundary = Boolean(call.crossesThreadBoundary) && !isEvent;

                    return (
                      <button
                        key={segIdx}
                        type="button"
                        title={getCallTooltip(call)}
                        onClick={(e) => {
                          e.stopPropagation();
                          onCallClick(call);
                        }}
                        className={`nodrag inline-flex items-center gap-1 rounded-[3px] px-0.5 -mx-0.5 transition cursor-pointer underline underline-offset-[3px] ${
                          isExternalLib
                            ? isExpanded
                              ? 'decoration-dotted decoration-[#9A9FA9] bg-white/[0.08] hover:bg-white/[0.12]'
                              : 'decoration-dotted decoration-[#6E727B]/75 hover:decoration-[#B4B8C2] hover:bg-white/[0.05]'
                            : isCrossService
                              ? isExpanded
                                ? 'decoration-dashed decoration-[#2DD4BF] bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/25'
                                : 'decoration-dashed decoration-[#2DD4BF]/80 hover:decoration-[#2DD4BF] hover:bg-[#2DD4BF]/10'
                              : isEvent
                                ? isExpanded
                                  ? 'decoration-dashed decoration-[#9D7CD8] bg-[#9D7CD8]/15 hover:bg-[#9D7CD8]/25'
                                  : 'decoration-dashed decoration-[#9D7CD8]/75 hover:decoration-[#9D7CD8] hover:bg-white/[0.06]'
                                : isAsyncBoundary
                                  ? isExpanded
                                    ? 'decoration-dashed decoration-[#FB923C] bg-[#FB923C]/15 hover:bg-[#FB923C]/25'
                                    : 'decoration-dashed decoration-[#FB923C]/80 hover:decoration-[#FB923C] hover:bg-[#FB923C]/10'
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
                  })}
            </div>

            {diagOnLine && !dataFlowLine && (
              <span
                title={`${diagOnLine.title}: ${diagOnLine.detail}`}
                className="shrink-0 mr-1 mt-0.5 rounded border border-[#E5A93B]/35 bg-[#E5A93B]/15 px-1 font-mono text-[9px] leading-[15px] text-[#EBC275] select-none"
              >
                WARN
              </span>
            )}

            {dataFlowLine && (
              <span
                title={`Data Flow: ${dataFlowLine.symbol} (${dataFlowLine.role})`}
                className="shrink-0 mr-1 mt-0.5 rounded border border-[#38BDF8]/35 bg-[#38BDF8]/15 px-1 font-mono text-[9px] leading-[15px] text-[#7DD3FC] select-none"
              >
                {getDataFlowRoleShort(dataFlowLine.role)}
              </span>
            )}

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

              {isPickerOnThisLine && activeMultiCall && (
                <MultiTargetPopover
                  pickerRef={pickerRef}
                  methodId={method.id}
                  call={activeMultiCall}
                  expandedSet={expandedSet}
                  onClose={onCloseMultiPicker}
                  onExpandTarget={onExpandTarget}
                  onExpandMultipleTargets={onExpandMultipleTargets}
                />
              )}
            </div>
            {renderDeletedBlock(relativeLine)}
          </Fragment>
        );
      })}
    </div>
  );
}

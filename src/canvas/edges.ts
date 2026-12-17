import { MarkerType } from '@xyflow/react';
import type { MethodDetailResponse } from '../types/api';
import type { MethodFlowEdge } from './types';

export interface EdgeBuildOptions {
  isStacktrace?: boolean;
  isAsyncEvent?: boolean;
  isCrossService?: boolean;
  isAsyncBoundary?: boolean;
  diffStatus?: 'ADDED' | 'REMOVED' | 'UNCHANGED';
}

export function buildEdge(
  sourceMethodId: string,
  relativeLine: number,
  targetMethodId: string,
  options: EdgeBuildOptions = {},
): MethodFlowEdge {
  const {
    isStacktrace = false,
    isAsyncEvent = false,
    isCrossService = false,
    isAsyncBoundary = false,
    diffStatus,
  } = options;
  const edgeId = `${sourceMethodId}::line-${relativeLine}::${targetMethodId}`;
  const isDiffAdded = diffStatus === 'ADDED';
  const isDiffRemoved = diffStatus === 'REMOVED';
  const defaultColor = isStacktrace
    ? '#A83B40'
    : isDiffRemoved
      ? '#E5484D'
      : isDiffAdded
        ? '#46A758'
        : isCrossService
          ? '#2DD4BF'
          : isAsyncEvent
            ? '#8867C6'
            : isAsyncBoundary
              ? '#FB923C'
              : '#3A3D45';
  const markerColor = isStacktrace
    ? '#C9474D'
    : isDiffRemoved
      ? '#F2B8B5'
      : isDiffAdded
        ? '#7AD08A'
        : isCrossService
          ? '#5EEAD4'
          : isAsyncEvent
            ? '#9D7CD8'
            : isAsyncBoundary
              ? '#FDBA74'
              : '#4A4D56';

  const hasCustomLabel =
    isDiffRemoved || isDiffAdded || isCrossService || (!isStacktrace && !isAsyncEvent && isAsyncBoundary);
  const edgeLabel = isDiffRemoved
    ? 'DEL'
    : isDiffAdded
      ? 'NEW'
      : isCrossService
        ? 'mesh'
        : !isStacktrace && !isAsyncEvent && isAsyncBoundary
          ? 'ASYNC'
          : undefined;

  return {
    id: edgeId,
    source: sourceMethodId,
    sourceHandle: `line-${relativeLine}`,
    target: targetMethodId,
    targetHandle: 'header',
    type: 'default',
    label: edgeLabel,
    labelStyle: isDiffRemoved
      ? { fill: '#F2B8B5', fontSize: 9.5, fontFamily: 'monospace', fontWeight: 600 }
      : isDiffAdded
        ? { fill: '#7AD08A', fontSize: 9.5, fontFamily: 'monospace', fontWeight: 600 }
        : isCrossService
          ? { fill: '#5EEAD4', fontSize: 10, fontFamily: 'monospace', fontWeight: 600 }
          : hasCustomLabel
            ? { fill: '#FDBA74', fontSize: 9.5, fontFamily: 'monospace', fontWeight: 600 }
            : undefined,
    labelBgStyle: isDiffRemoved
      ? { fill: '#261113', fillOpacity: 0.92, stroke: 'rgba(229, 72, 77, 0.45)' }
      : isDiffAdded
        ? { fill: '#0D1F12', fillOpacity: 0.92, stroke: 'rgba(70, 167, 88, 0.45)' }
        : isCrossService
          ? { fill: '#0C1618', fillOpacity: 0.9, stroke: 'rgba(45, 212, 191, 0.35)' }
          : hasCustomLabel
            ? { fill: '#231710', fillOpacity: 0.92, stroke: 'rgba(251, 146, 60, 0.4)' }
            : undefined,
    labelBgPadding: hasCustomLabel ? [4, 2] : undefined,
    labelBgBorderRadius: hasCustomLabel ? 3 : undefined,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: markerColor,
      width: 15,
      height: 15,
    },
    style: {
      stroke: defaultColor,
      strokeWidth: isStacktrace || isCrossService || isAsyncBoundary || isDiffAdded || isDiffRemoved ? 1.8 : 1.5,
      strokeDasharray:
        isDiffRemoved
          ? '5 4'
          : isCrossService
            ? '7 4'
            : isAsyncEvent
              ? '5 4'
              : isAsyncBoundary
                ? '6 4'
                : undefined,
    },
    data: {
      relativeLine,
      isStacktrace,
      isAsyncEvent,
      isCrossService,
      isAsyncBoundary,
      diffStatus,
    },
  };
}

export function findCallerCallMatches(
  caller: MethodDetailResponse,
  targetMethodId: string,
): Array<{ relativeLine: number; isAsyncEvent: boolean; isCrossService: boolean; isAsyncBoundary: boolean }> {
  const byLine = new Map<
    number,
    { isAsyncEvent: boolean; isCrossService: boolean; isAsyncBoundary: boolean }
  >();
  for (const call of caller.outgoingCalls) {
    if (!call.isProjectCode) {
      continue;
    }
    const matchesTarget =
      call.targetMethodId === targetMethodId ||
      call.resolvedTargets.some((t) => t.methodId === targetMethodId);
    if (matchesTarget) {
      const isEvent = call.resolutionKind === 'EVENT_LISTENER';
      const isCross = call.resolutionKind === 'CROSS_SERVICE';
      const isBoundary = Boolean(call.crossesThreadBoundary) && !isEvent;
      const prev = byLine.get(call.relativeLine);
      byLine.set(call.relativeLine, {
        isAsyncEvent: (prev?.isAsyncEvent ?? false) || isEvent,
        isCrossService: (prev?.isCrossService ?? false) || isCross,
        isAsyncBoundary: (prev?.isAsyncBoundary ?? false) || isBoundary,
      });
    }
  }
  if (byLine.size === 0) {
    return [{ relativeLine: 1, isAsyncEvent: false, isCrossService: false, isAsyncBoundary: false }];
  }
  return [...byLine.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([relativeLine, flags]) => ({
      relativeLine,
      isAsyncEvent: flags.isAsyncEvent,
      isCrossService: flags.isCrossService,
      isAsyncBoundary: flags.isAsyncBoundary,
    }));
}

export function decorateEdgesForHover(
  edges: MethodFlowEdge[],
  hoveredNodeId: string | null,
  hoveredCallLine: { sourceId: string; relativeLine: number } | null,
  spotlightChainIds: Set<string> | null = null,
): MethodFlowEdge[] {
  if (hoveredCallLine === null && hoveredNodeId === null && spotlightChainIds === null) {
    return edges;
  }

  return edges.map((edge) => {
    const inSpotlight =
      spotlightChainIds === null ||
      (spotlightChainIds.has(edge.source) && spotlightChainIds.has(edge.target));

    const matchesCallLine =
      hoveredCallLine !== null &&
      edge.source === hoveredCallLine.sourceId &&
      edge.sourceHandle === `line-${hoveredCallLine.relativeLine}`;

    const matchesNode =
      hoveredCallLine === null &&
      hoveredNodeId !== null &&
      (edge.source === hoveredNodeId || edge.target === hoveredNodeId);

    const hasHover = hoveredCallLine !== null || hoveredNodeId !== null;
    const isActive = (matchesCallLine || matchesNode) && inSpotlight;
    const activeColor = edge.data?.isStacktrace
      ? '#E5484D'
      : edge.data?.isCrossService
        ? '#2DD4BF'
        : edge.data?.isAsyncEvent
          ? '#9D7CD8'
          : edge.data?.isAsyncBoundary
            ? '#FB923C'
            : '#5E6AD2';

    if (!inSpotlight) {
      return {
        ...edge,
        animated: false,
        zIndex: 0,
        style: {
          ...edge.style,
          stroke: '#26282F',
          strokeWidth: 1,
          opacity: 0.14,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#26282F',
          width: 12,
          height: 12,
        },
      };
    }

    if (!hasHover) {
      return edge;
    }

    const strokeColor = isActive ? activeColor : '#26282F';

    return {
      ...edge,
      animated: isActive,
      zIndex: isActive ? 20 : 0,
      style: {
        ...edge.style,
        stroke: strokeColor,
        strokeWidth: isActive ? 2 : 1.25,
        opacity: isActive ? 1 : 0.4,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: strokeColor,
        width: isActive ? 17 : 14,
        height: isActive ? 17 : 14,
      },
    };
  });
}

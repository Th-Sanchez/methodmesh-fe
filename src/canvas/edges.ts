import { MarkerType } from '@xyflow/react';
import type { MethodDetailResponse } from '../types/api';
import type { MethodFlowEdge } from './types';

export interface EdgeBuildOptions {
  isStacktrace?: boolean;
  isAsyncEvent?: boolean;
  isCrossService?: boolean;
}

export function buildEdge(
  sourceMethodId: string,
  relativeLine: number,
  targetMethodId: string,
  options: EdgeBuildOptions = {},
): MethodFlowEdge {
  const { isStacktrace = false, isAsyncEvent = false, isCrossService = false } = options;
  const edgeId = `${sourceMethodId}::line-${relativeLine}::${targetMethodId}`;
  const defaultColor = isStacktrace
    ? '#A83B40'
    : isCrossService
      ? '#2DD4BF'
      : isAsyncEvent
        ? '#8867C6'
        : '#3A3D45';
  const markerColor = isStacktrace
    ? '#C9474D'
    : isCrossService
      ? '#5EEAD4'
      : isAsyncEvent
        ? '#9D7CD8'
        : '#4A4D56';

  return {
    id: edgeId,
    source: sourceMethodId,
    sourceHandle: `line-${relativeLine}`,
    target: targetMethodId,
    targetHandle: 'header',
    type: 'default',
    label: isCrossService ? 'mesh' : undefined,
    labelStyle: isCrossService
      ? { fill: '#5EEAD4', fontSize: 10, fontFamily: 'monospace', fontWeight: 600 }
      : undefined,
    labelBgStyle: isCrossService
      ? { fill: '#0C1618', fillOpacity: 0.9, stroke: 'rgba(45, 212, 191, 0.35)' }
      : undefined,
    labelBgPadding: isCrossService ? [4, 2] : undefined,
    labelBgBorderRadius: isCrossService ? 3 : undefined,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: markerColor,
      width: 15,
      height: 15,
    },
    style: {
      stroke: defaultColor,
      strokeWidth: isStacktrace || isCrossService ? 1.75 : 1.5,
      strokeDasharray: isCrossService ? '7 4' : isAsyncEvent ? '5 4' : undefined,
    },
    data: {
      relativeLine,
      isStacktrace,
      isAsyncEvent,
      isCrossService,
    },
  };
}

export function findCallerCallMatches(
  caller: MethodDetailResponse,
  targetMethodId: string,
): Array<{ relativeLine: number; isAsyncEvent: boolean; isCrossService: boolean }> {
  const byLine = new Map<number, { isAsyncEvent: boolean; isCrossService: boolean }>();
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
      const prev = byLine.get(call.relativeLine);
      byLine.set(call.relativeLine, {
        isAsyncEvent: (prev?.isAsyncEvent ?? false) || isEvent,
        isCrossService: (prev?.isCrossService ?? false) || isCross,
      });
    }
  }
  if (byLine.size === 0) {
    return [{ relativeLine: 1, isAsyncEvent: false, isCrossService: false }];
  }
  return [...byLine.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([relativeLine, flags]) => ({
      relativeLine,
      isAsyncEvent: flags.isAsyncEvent,
      isCrossService: flags.isCrossService,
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

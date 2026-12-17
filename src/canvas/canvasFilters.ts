import { MarkerType } from '@xyflow/react';
import type { GroupByMode } from '../utils/canvasStorage';
import { buildGroupBackdropNodes, extractGroupKey, findCommonPackagePrefix } from './grouping';
import { collectConnectedChainIds } from './layout';
import type { GroupFlowNode, MethodFlowEdge, MethodFlowNode } from './types';

export interface CanvasNoiseFilters {
  hideExternalLibs: boolean;
  hideDtosAndMappers: boolean;
  hideTrivialGetters: boolean;
}

export const DEFAULT_CANVAS_NOISE_FILTERS: CanvasNoiseFilters = {
  hideExternalLibs: false,
  hideDtosAndMappers: false,
  hideTrivialGetters: false,
};

const DTO_CLASS_NAME_REGEX = /(?:Dto|DTO|Request|Response|Vo|VO|Mapper|MapperImpl)$/;
const TRIVIAL_NAME_REGEX = /^(?:get|is|set)[A-Z]|^(?:toString|equals|hashCode)$/;
const DTO_PACKAGE_SEGMENTS = new Set(['dto', 'dtos', 'mapper', 'mappers', 'vo']);

export function isDtoOrMapperNode(node: MethodFlowNode): boolean {
  const m = node.data.method;
  if (m.isEntryPoint) {
    return false;
  }
  if (
    m.typeAnnotations.includes('RestController') ||
    m.typeAnnotations.includes('Controller') ||
    m.typeAnnotations.includes('Service') ||
    m.typeAnnotations.includes('Repository')
  ) {
    return false;
  }
  if (m.typeAnnotations.includes('Mapper') || m.effectBadges.includes('@Mapper')) {
    return true;
  }
  if (m.typeKind === 'RECORD') {
    return true;
  }
  if (DTO_CLASS_NAME_REGEX.test(m.className)) {
    return true;
  }
  if (m.packageName) {
    const segments = m.packageName.toLowerCase().split('.');
    if (segments.some((seg) => DTO_PACKAGE_SEGMENTS.has(seg))) {
      return true;
    }
  }
  return false;
}

export function isTrivialGetterOrUtilityNode(node: MethodFlowNode): boolean {
  const m = node.data.method;
  if (m.isEntryPoint) {
    return false;
  }
  if (m.isTrivialAccessor) {
    return true;
  }
  const lineCount = Math.max(1, m.endLine - m.startLine + 1);
  return m.outgoingCalls.length === 0 && lineCount <= 5 && TRIVIAL_NAME_REGEX.test(m.methodName);
}

export function isNodeHiddenByNoiseFilters(
  node: MethodFlowNode,
  filters: CanvasNoiseFilters,
): boolean {
  if (filters.hideExternalLibs && Boolean(node.data.method.isReadOnly || node.data.method.externalArtifact)) {
    return true;
  }
  if (filters.hideDtosAndMappers && isDtoOrMapperNode(node)) {
    return true;
  }
  if (filters.hideTrivialGetters && isTrivialGetterOrUtilityNode(node)) {
    return true;
  }
  return false;
}

export interface ProjectCanvasGraphInput {
  methodNodes: MethodFlowNode[];
  edges: MethodFlowEdge[];
  groupBy: GroupByMode;
  collapsedGroupIds: Set<string>;
  noiseFilters: CanvasNoiseFilters;
  spotlightNodeId: string | null;
  onToggleGroupCollapse?: (groupId: string) => void;
}

export interface ProjectedCanvasGraph {
  visibleMethodNodes: MethodFlowNode[];
  groupNodes: GroupFlowNode[];
  projectedEdges: MethodFlowEdge[];
  effectiveSpotlightIds: Set<string> | null;
  hiddenByFilterCount: number;
  collapsedMethodCount: number;
}

export function projectCanvasGraph({
  methodNodes,
  edges,
  groupBy,
  collapsedGroupIds,
  noiseFilters,
  spotlightNodeId,
  onToggleGroupCollapse,
}: ProjectCanvasGraphInput): ProjectedCanvasGraph {
  const rawSpotlightIds = spotlightNodeId ? collectConnectedChainIds(spotlightNodeId, edges) : null;

  const noiseHiddenIds = new Set<string>();
  const remainingAfterNoise: MethodFlowNode[] = [];
  for (const node of methodNodes) {
    const keepForSpotlight = spotlightNodeId !== null && node.id === spotlightNodeId;
    if (!keepForSpotlight && isNodeHiddenByNoiseFilters(node, noiseFilters)) {
      noiseHiddenIds.add(node.id);
    } else {
      remainingAfterNoise.push(node);
    }
  }

  // Group membership & collapsed group lookup
  const commonPrefix = groupBy === 'module' ? findCommonPackagePrefix(remainingAfterNoise) : '';
  const collapsedMemberToGroupId = new Map<string, string>();
  const spotlightGroupIds = rawSpotlightIds ? new Set<string>() : null;

  if (groupBy !== 'none') {
    for (const node of remainingAfterNoise) {
      const label = extractGroupKey(node, groupBy, commonPrefix);
      const groupId = `__group__::${groupBy}::${label}`;
      if (collapsedGroupIds.has(groupId)) {
        collapsedMemberToGroupId.set(node.id, groupId);
      }
      if (spotlightGroupIds && rawSpotlightIds?.has(node.id)) {
        spotlightGroupIds.add(groupId);
      }
    }
  }

  const visibleMethodNodes = remainingAfterNoise.filter(
    (n) => !collapsedMemberToGroupId.has(n.id),
  );

  const groupNodes = buildGroupBackdropNodes(remainingAfterNoise, groupBy, {
    collapsedGroupIds,
    onToggleCollapse: onToggleGroupCollapse,
    spotlightGroupIds,
  });

  // 1. Bridge across noise-hidden nodes (e.g. Service -> Mapper -> Domain -> Repository)
  const visibleOrCollapsedIds = new Set(remainingAfterNoise.map((n) => n.id));
  const afterNoiseEdges: MethodFlowEdge[] = [];
  const directPairs = new Set<string>();

  for (const edge of edges) {
    if (!noiseHiddenIds.has(edge.source) && !noiseHiddenIds.has(edge.target)) {
      afterNoiseEdges.push(edge);
      directPairs.add(`${edge.source}::${edge.target}`);
    }
  }

  if (noiseHiddenIds.size > 0) {
    const hiddenOutgoing = new Map<string, string[]>();
    for (const edge of edges) {
      if (noiseHiddenIds.has(edge.source)) {
        const list = hiddenOutgoing.get(edge.source);
        if (list) list.push(edge.target);
        else hiddenOutgoing.set(edge.source, [edge.target]);
      }
    }

    for (const edge of edges) {
      if (!visibleOrCollapsedIds.has(edge.source) || !noiseHiddenIds.has(edge.target)) {
        continue;
      }
      // BFS across hidden nodes (max 4 hops) to find surviving visible descendants
      const visitedHidden = new Set<string>([edge.target]);
      const queue: Array<{ id: string; depth: number }> = [{ id: edge.target, depth: 1 }];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const nextId of hiddenOutgoing.get(curr.id) ?? []) {
          if (visibleOrCollapsedIds.has(nextId) && nextId !== edge.source) {
            const pairKey = `${edge.source}::${nextId}`;
            if (!directPairs.has(pairKey)) {
              directPairs.add(pairKey);
              afterNoiseEdges.push({
                id: `__bridge__::${edge.source}::${edge.data?.relativeLine ?? 1}::${nextId}`,
                source: edge.source,
                sourceHandle: edge.sourceHandle,
                target: nextId,
                targetHandle: 'header',
                type: 'default',
                label: 'filtrado',
                labelStyle: {
                  fill: '#8A8F98',
                  fontSize: 9.5,
                  fontFamily: 'monospace',
                },
                labelBgStyle: {
                  fill: '#14161A',
                  fillOpacity: 0.9,
                  stroke: 'rgba(138, 143, 152, 0.3)',
                },
                labelBgPadding: [4, 2],
                labelBgBorderRadius: 3,
                markerEnd: {
                  type: MarkerType.ArrowClosed,
                  color: '#6E727B',
                  width: 14,
                  height: 14,
                },
                style: {
                  stroke: '#6E727B',
                  strokeWidth: 1.35,
                  strokeDasharray: '4 4',
                },
                data: {
                  relativeLine: edge.data?.relativeLine ?? 1,
                  callExpression: 'via nó filtrado',
                  isAsyncEvent: edge.data?.isAsyncEvent,
                  isCrossService: edge.data?.isCrossService,
                  isAsyncBoundary: edge.data?.isAsyncBoundary,
                },
              });
            }
          } else if (noiseHiddenIds.has(nextId) && !visitedHidden.has(nextId) && curr.depth < 4) {
            visitedHidden.add(nextId);
            queue.push({ id: nextId, depth: curr.depth + 1 });
          }
        }
      }
    }
  }

  // 2. Redirect external edges into/out of collapsed group cards
  const projectedEdges: MethodFlowEdge[] = [];
  const seenCollapsedEdgeKeys = new Set<string>();

  for (const edge of afterNoiseEdges) {
    const mappedSource = collapsedMemberToGroupId.get(edge.source) ?? edge.source;
    const mappedTarget = collapsedMemberToGroupId.get(edge.target) ?? edge.target;
    if (mappedSource === mappedTarget) {
      // Internal edge inside a collapsed group
      continue;
    }

    const sourceRedirected = mappedSource !== edge.source;
    const targetRedirected = mappedTarget !== edge.target;
    if (!sourceRedirected && !targetRedirected) {
      projectedEdges.push(edge);
      continue;
    }

    const sourceHandle = sourceRedirected ? 'group-source' : edge.sourceHandle;
    const targetHandle = targetRedirected ? 'group-target' : edge.targetHandle;
    const dedupKey = `${mappedSource}::${sourceHandle ?? ''}::${mappedTarget}::${targetHandle ?? ''}`;
    if (seenCollapsedEdgeKeys.has(dedupKey)) {
      continue;
    }
    seenCollapsedEdgeKeys.add(dedupKey);

    projectedEdges.push({
      ...edge,
      id: `__collapsed__::${dedupKey}`,
      source: mappedSource,
      sourceHandle,
      target: mappedTarget,
      targetHandle,
    });
  }

  let effectiveSpotlightIds: Set<string> | null = rawSpotlightIds;
  if (rawSpotlightIds && spotlightGroupIds && spotlightGroupIds.size > 0) {
    effectiveSpotlightIds = new Set(rawSpotlightIds);
    for (const gid of spotlightGroupIds) {
      if (collapsedGroupIds.has(gid)) {
        effectiveSpotlightIds.add(gid);
      }
    }
  }

  return {
    visibleMethodNodes,
    groupNodes,
    projectedEdges,
    effectiveSpotlightIds,
    hiddenByFilterCount: noiseHiddenIds.size,
    collapsedMethodCount: collapsedMemberToGroupId.size,
  };
}

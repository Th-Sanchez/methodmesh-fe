import { describe, expect, it } from 'vitest';
import type { MethodDetailResponse } from '../types/api';
import {
  DEFAULT_CANVAS_NOISE_FILTERS,
  projectCanvasGraph,
} from './canvasFilters';
import { buildEdge } from './edges';
import type { MethodFlowNode } from './types';

function makeMethodNode(
  id: string,
  overrides: Partial<MethodDetailResponse> = {},
  x = 0,
  y = 0,
): MethodFlowNode {
  const method: MethodDetailResponse = {
    id,
    declaringTypeFqn: `com.acme.orders.${overrides.className ?? 'OrderService'}`,
    className: overrides.className ?? 'OrderService',
    packageName: overrides.packageName ?? 'com.acme.orders.service',
    methodName: overrides.methodName ?? 'execute',
    signature: 'execute()',
    returnType: 'void',
    isConstructor: false,
    isEntryPoint: false,
    entryPointKind: 'NONE',
    httpRoute: null,
    typeKind: 'CLASS',
    typeAnnotations: [],
    annotations: [],
    effectBadges: [],
    filePath: overrides.filePath ?? 'orders/src/main/java/com/acme/orders/OrderService.java',
    startLine: 1,
    endLine: 6,
    sourceCode: 'void execute() {\n  run();\n}',
    outgoingCalls: [],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
    ...overrides,
  };

  return {
    id,
    type: 'methodNode',
    position: { x, y },
    measured: { width: 480, height: 150 },
    data: {
      method,
      isHighlighted: false,
      isSpotlighted: false,
      isDimmed: false,
      isCollapsed: false,
      hasChildNodes: false,
      expandedTargetIds: [],
      loadingCallId: null,
      loadingCallerId: null,
      isExpandingSubgraph: false,
      isAnalyzingImpact: false,
      idePreference: 'idea',
      traceInfo: null,
      diffInfo: null,
      dataFlowInfo: null,
      telemetryInfo: null,
      extraSourceHandleLines: [],
      onExpandTarget: () => {},
      onExpandMultipleTargets: () => {},
      onExpandCaller: () => {},
      onExpandAllCallers: () => {},
      onAnalyzeImpact: () => {},
      onAutoExpand: () => {},
      onInspectType: () => {},
      onTraceDataFlow: () => {},
      onOpenInIde: () => {},
      onToggleCollapse: () => {},
      onToggleSpotlight: () => {},
      onCloseNode: () => {},
      onCloseSubtree: () => {},
      onHoverNode: () => {},
      onHoverCallLine: () => {},
    },
  };
}

describe('projectCanvasGraph (PEL-41 Spotlight, Group Collapse & Noise Filters)', () => {
  it('computes Spotlight ancestor+descendant chain and keeps unrelated nodes dimmed', () => {
    const controller = makeMethodNode('ctrl', {
      className: 'OrderController',
      packageName: 'com.acme.orders.web',
      isEntryPoint: true,
      entryPointKind: 'HTTP',
    });
    const service = makeMethodNode('svc', {
      className: 'OrderService',
      packageName: 'com.acme.orders.service',
    });
    const repo = makeMethodNode('repo', {
      className: 'OrderRepository',
      packageName: 'com.acme.orders.repo',
    });
    const unrelated = makeMethodNode('other', {
      className: 'HealthService',
      packageName: 'com.acme.health',
    });

    const edges = [buildEdge('ctrl', 2, 'svc'), buildEdge('svc', 3, 'repo')];

    const projected = projectCanvasGraph({
      methodNodes: [controller, service, repo, unrelated],
      edges,
      groupBy: 'none',
      collapsedGroupIds: new Set(),
      noiseFilters: DEFAULT_CANVAS_NOISE_FILTERS,
      spotlightNodeId: 'svc',
    });

    expect(projected.effectiveSpotlightIds).toEqual(new Set(['ctrl', 'svc', 'repo']));
    expect(projected.effectiveSpotlightIds?.has('other')).toBe(false);
    expect(projected.visibleMethodNodes).toHaveLength(4);
  });

  it('collapses a group into a summary card, keeps external edges connected, and restores cleanly on expand', () => {
    const ctrl = makeMethodNode(
      'ctrl',
      {
        className: 'OrderController',
        packageName: 'com.acme.api.web',
        filePath: 'api/src/main/java/com/acme/api/OrderController.java',
      },
      0,
      0,
    );
    const svc1 = makeMethodNode(
      'svc1',
      {
        className: 'BillingService',
        packageName: 'com.acme.billing.core',
        filePath: 'billing/src/main/java/com/acme/billing/BillingService.java',
      },
      600,
      0,
    );
    const svc2 = makeMethodNode(
      'svc2',
      {
        className: 'TaxService',
        packageName: 'com.acme.billing.core',
        filePath: 'billing/src/main/java/com/acme/billing/TaxService.java',
      },
      600,
      240,
    );
    const repo = makeMethodNode(
      'repo',
      {
        className: 'BillingRepository',
        packageName: 'com.acme.storage.jpa',
        filePath: 'storage/src/main/java/com/acme/storage/BillingRepository.java',
      },
      1200,
      0,
    );

    const edges = [
      buildEdge('ctrl', 2, 'svc1'),
      buildEdge('svc1', 3, 'svc2'), // internal inside billing group
      buildEdge('svc2', 4, 'repo'),
    ];

    const billingGroupId = '__group__::module::billing';
    const collapsed = projectCanvasGraph({
      methodNodes: [ctrl, svc1, svc2, repo],
      edges,
      groupBy: 'module',
      collapsedGroupIds: new Set([billingGroupId]),
      noiseFilters: DEFAULT_CANVAS_NOISE_FILTERS,
      spotlightNodeId: 'svc1',
    });

    expect(collapsed.collapsedMethodCount).toBe(2);
    expect(collapsed.visibleMethodNodes.map((n) => n.id)).toEqual(['ctrl', 'repo']);

    const billingCard = collapsed.groupNodes.find((g) => g.id === billingGroupId);
    expect(billingCard?.data.isCollapsed).toBe(true);
    expect(billingCard?.data.hiddenCount).toBe(2);
    expect(collapsed.effectiveSpotlightIds?.has(billingGroupId)).toBe(true);

    // Internal edge svc1 -> svc2 is hidden; incoming & outgoing edges redirect to billing group card
    expect(collapsed.projectedEdges).toHaveLength(2);
    expect(collapsed.projectedEdges[0]).toMatchObject({
      source: 'ctrl',
      target: billingGroupId,
      targetHandle: 'group-target',
    });
    expect(collapsed.projectedEdges[1]).toMatchObject({
      source: billingGroupId,
      sourceHandle: 'group-source',
      target: 'repo',
    });

    // Expanding restores every method node and original edges
    const expanded = projectCanvasGraph({
      methodNodes: [ctrl, svc1, svc2, repo],
      edges,
      groupBy: 'module',
      collapsedGroupIds: new Set(),
      noiseFilters: DEFAULT_CANVAS_NOISE_FILTERS,
      spotlightNodeId: null,
    });
    expect(expanded.visibleMethodNodes).toHaveLength(4);
    expect(expanded.projectedEdges).toHaveLength(3);
  });

  it('hides external libs, DTO/mappers, and trivial getters non-destructively with pass-through bridge edges', () => {
    const svc = makeMethodNode('svc', {
      className: 'OrderService',
      typeAnnotations: ['Service'],
    });
    const mapper = makeMethodNode('mapper', {
      className: 'OrderMapper',
      typeAnnotations: ['Mapper'],
      effectBadges: ['@Mapper'],
    });
    const repo = makeMethodNode('repo', {
      className: 'OrderRepository',
      typeAnnotations: ['Repository'],
    });
    const getter = makeMethodNode('getter', {
      className: 'OrderEntity',
      methodName: 'getTotal',
      isTrivialAccessor: true,
      startLine: 10,
      endLine: 12,
    });
    const extLib = makeMethodNode('ext', {
      className: 'RestClientSupport',
      isReadOnly: true,
      externalArtifact: 'com.acme:http-lib:1.0.0',
    });

    const edges = [
      buildEdge('svc', 2, 'mapper'),
      buildEdge('mapper', 4, 'repo'),
      buildEdge('svc', 5, 'getter'),
      buildEdge('svc', 6, 'ext'),
    ];

    const filtered = projectCanvasGraph({
      methodNodes: [svc, mapper, repo, getter, extLib],
      edges,
      groupBy: 'none',
      collapsedGroupIds: new Set(),
      noiseFilters: {
        hideExternalLibs: true,
        hideDtosAndMappers: true,
        hideTrivialGetters: true,
      },
      spotlightNodeId: null,
    });

    expect(filtered.hiddenByFilterCount).toBe(3);
    expect(filtered.visibleMethodNodes.map((n) => n.id)).toEqual(['svc', 'repo']);
    expect(filtered.projectedEdges).toHaveLength(1);
    expect(filtered.projectedEdges[0]).toMatchObject({
      source: 'svc',
      target: 'repo',
      label: 'filtrado',
    });
  });
});

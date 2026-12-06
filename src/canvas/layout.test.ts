import { describe, expect, it } from 'vitest';
import {
  autoLayoutGraph,
  collectConnectedChainIds,
  collectExclusiveDescendantIds,
  computeCallerNodePosition,
  computeChildNodePosition,
  computeRootNodePosition,
  estimateNodeDimensions,
} from './layout';
import type { MethodFlowEdge, MethodFlowNode } from './types';
import type { MethodDetailResponse } from '../types/api';

function makeMethod(
  id: string,
  overrides: Partial<MethodDetailResponse> = {},
): MethodDetailResponse {
  return {
    id,
    declaringTypeFqn: 'com.acme.OrderService',
    className: 'OrderService',
    packageName: 'com.acme',
    methodName: 'process',
    signature: 'process(String)',
    returnType: 'void',
    isConstructor: false,
    isEntryPoint: false,
    entryPointKind: 'NONE',
    httpRoute: null,
    typeKind: 'CLASS',
    typeAnnotations: [],
    annotations: [],
    effectBadges: [],
    filePath: 'src/main/java/com/acme/OrderService.java',
    startLine: 10,
    endLine: 14,
    sourceCode: 'public void process(String id) {\n  repo.save(id);\n}',
    outgoingCalls: [],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
    ...overrides,
  };
}

function makeNode(
  id: string,
  x: number,
  y: number,
  overrides: Partial<MethodDetailResponse> = {},
  isCollapsed = false,
): MethodFlowNode {
  const method = makeMethod(id, overrides);
  return {
    id,
    type: 'methodNode',
    position: { x, y },
    data: {
      method,
      isHighlighted: false,
      isSpotlighted: false,
      isDimmed: false,
      isCollapsed,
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

function makeEdge(source: string, target: string, relativeLine = 2): MethodFlowEdge {
  return {
    id: `${source}->${relativeLine}->${target}`,
    source,
    target,
    sourceHandle: `line-${relativeLine}`,
    targetHandle: 'header',
    data: { relativeLine },
  };
}

describe('layout', () => {
  it('estimates compact height when collapsed and clamps width within bounds', () => {
    const method = makeMethod('a', {
      sourceCode: 'a\n'.repeat(10) + 'x'.repeat(200),
    });
    const expanded = estimateNodeDimensions(method, false);
    const collapsed = estimateNodeDimensions(method, true);

    expect(expanded.width).toBe(820);
    expect(collapsed.height).toBe(98);
    expect(expanded.height).toBeGreaterThan(collapsed.height);
  });

  it('positions first root at (80, 80) and stacks subsequent roots below existing nodes', () => {
    expect(computeRootNodePosition([])).toEqual({ x: 80, y: 80 });

    const first = makeNode('m1', 80, 80);
    const nextPos = computeRootNodePosition([first]);
    expect(nextPos.x).toBe(80);
    expect(nextPos.y).toBeGreaterThan(80 + estimateNodeDimensions(first.data.method).height);
  });

  it('positions child node to the right of parent and avoids vertical overlap', () => {
    const parent = makeNode('p', 80, 80);
    const targetMethod = makeMethod('c1');
    const firstChildPos = computeChildNodePosition(parent, 2, targetMethod, [parent]);

    expect(firstChildPos.x).toBeGreaterThan(parent.position.x + 460);

    const existingChild = makeNode('c1', firstChildPos.x, firstChildPos.y);
    const secondChildPos = computeChildNodePosition(
      parent,
      2,
      makeMethod('c2'),
      [parent, existingChild],
    );

    expect(secondChildPos.x).toBe(firstChildPos.x);
    expect(secondChildPos.y).toBeGreaterThan(
      existingChild.position.y + estimateNodeDimensions(existingChild.data.method).height,
    );
  });

  it('positions caller node to the left of target node', () => {
    const target = makeNode('t', 800, 100);
    const callerMethod = makeMethod('caller');
    const pos = computeCallerNodePosition(target, callerMethod, [target]);

    expect(pos.x + estimateNodeDimensions(callerMethod).width).toBeLessThan(target.position.x);
    expect(pos.y).toBe(100);
  });

  it('auto-layouts DAG left-to-right by depth and handles cycles safely', () => {
    const a = makeNode('A', 900, 300);
    const b = makeNode('B', 100, 100);
    const c = makeNode('C', 50, 50);
    const edges = [makeEdge('A', 'B'), makeEdge('B', 'C'), makeEdge('C', 'B')];

    const laidOut = autoLayoutGraph([a, b, c], edges);
    const byId = new Map(laidOut.map((n) => [n.id, n]));

    expect(byId.get('A')!.position.x).toBe(80);
    expect(byId.get('B')!.position.x).toBeGreaterThan(byId.get('A')!.position.x);
    expect(byId.get('C')!.position.x).toBeGreaterThan(byId.get('B')!.position.x);
  });

  it('collects only exclusive descendants and keeps shared nodes with external parents', () => {
    // A -> B -> D
    // A -> C -> E
    // X -> C (C is shared with external root X, so C and E must survive)
    const edges = [
      makeEdge('A', 'B'),
      makeEdge('B', 'D'),
      makeEdge('A', 'C'),
      makeEdge('C', 'E'),
      makeEdge('X', 'C'),
    ];

    const exclusive = collectExclusiveDescendantIds('A', edges);
    expect([...exclusive].sort()).toEqual(['B', 'D']);
  });

  it('collects transitive ancestors and descendants for Spotlight chain excluding disconnected branches', () => {
    // R -> A -> B -> C, and disconnected X -> Y
    const edges = [
      makeEdge('R', 'A'),
      makeEdge('A', 'B'),
      makeEdge('B', 'C'),
      makeEdge('X', 'Y'),
    ];
    const chain = collectConnectedChainIds('B', edges);
    expect([...chain].sort()).toEqual(['A', 'B', 'C', 'R']);
  });
});

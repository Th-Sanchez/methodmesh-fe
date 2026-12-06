import { describe, expect, it } from 'vitest';
import { buildGroupBackdropNodes } from './grouping';
import type { MethodFlowNode } from './types';
import type { MethodDetailResponse } from '../types/api';

function makeNode(
  id: string,
  x: number,
  y: number,
  packageName: string,
  filePath: string,
): MethodFlowNode {
  const method: MethodDetailResponse = {
    id,
    declaringTypeFqn: `${packageName}.Demo`,
    className: 'Demo',
    packageName,
    methodName: 'run',
    signature: 'run()',
    returnType: 'void',
    isConstructor: false,
    isEntryPoint: false,
    entryPointKind: 'NONE',
    httpRoute: null,
    typeKind: 'CLASS',
    typeAnnotations: [],
    annotations: [],
    effectBadges: [],
    filePath,
    startLine: 1,
    endLine: 3,
    sourceCode: 'void run() {\n  ok();\n}',
    outgoingCalls: [],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
  };

  return {
    id,
    type: 'methodNode',
    position: { x, y },
    measured: { width: 500, height: 150 },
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

describe('buildGroupBackdropNodes', () => {
  it('returns empty array when mode is none or no nodes exist', () => {
    const node = makeNode('1', 0, 0, 'com.acme.orders', 'src/main/java/com/acme/orders/A.java');
    expect(buildGroupBackdropNodes([node], 'none')).toEqual([]);
    expect(buildGroupBackdropNodes([], 'module')).toEqual([]);
  });

  it('groups multi-module nodes by directory before /src/ and computes padded bounding boxes', () => {
    const n1 = makeNode('1', 100, 100, 'com.acme.api.web', 'module-api/src/main/java/A.java');
    const n2 = makeNode('2', 700, 100, 'com.acme.core.svc', 'module-core/src/main/java/B.java');

    const groups = buildGroupBackdropNodes([n1, n2], 'module');
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.data.label)).toEqual(['module-api', 'module-core']);

    const apiGroup = groups[0];
    expect(apiGroup.position).toEqual({ x: 100 - 28, y: 100 - 46 });
    expect(apiGroup.data.width).toBe(500 + 56);
    expect(apiGroup.data.height).toBe(150 + 46 + 26);
    expect(apiGroup.data.count).toBe(1);
  });

  it('groups Spring Modulith single-root nodes by feature package segment', () => {
    const n1 = makeNode('1', 0, 0, 'com.acme.orders.service', 'src/main/java/com/acme/orders/S.java');
    const n2 = makeNode('2', 600, 0, 'com.acme.orders.repo', 'src/main/java/com/acme/orders/R.java');
    const n3 = makeNode('3', 1200, 0, 'com.acme.billing.api', 'src/main/java/com/acme/billing/C.java');

    const groups = buildGroupBackdropNodes([n1, n2, n3], 'module');
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.data.label === 'orders')?.data.count).toBe(2);
    expect(groups.find((g) => g.data.label === 'billing')?.data.count).toBe(1);
  });

  it('groups by exact package name in package mode', () => {
    const n1 = makeNode('1', 0, 0, 'com.acme.orders.service', 'src/main/java/A.java');
    const n2 = makeNode('2', 0, 200, 'com.acme.orders.repo', 'src/main/java/B.java');

    const groups = buildGroupBackdropNodes([n1, n2], 'package');
    expect(groups.map((g) => g.data.label)).toEqual([
      'com.acme.orders.service',
      'com.acme.orders.repo',
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildShareableFlowJson,
  generateMermaidFlowchart,
  generateMermaidSequence,
  parseShareableFlowJson,
} from './exportFlow';
import type { MethodFlowEdge, MethodFlowNode } from '../canvas/types';
import type { MethodDetailResponse } from '../types/api';

function makeNode(
  id: string,
  x: number,
  className: string,
  packageName: string,
  signature: string,
  startLine: number,
  httpRoute: string | null = null,
): MethodFlowNode {
  const method: MethodDetailResponse = {
    id,
    declaringTypeFqn: `${packageName}.${className}`,
    className,
    packageName,
    methodName: signature.split('(')[0],
    signature,
    returnType: 'void',
    isConstructor: false,
    isEntryPoint: Boolean(httpRoute),
    entryPointKind: httpRoute ? 'HTTP' : 'NONE',
    httpRoute,
    typeKind: 'CLASS',
    typeAnnotations: [],
    annotations: [],
    effectBadges: [],
    filePath: `src/main/java/${className}.java`,
    startLine,
    endLine: startLine + 5,
    sourceCode: 'void m() {}',
    outgoingCalls: [],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
  };

  return {
    id,
    type: 'methodNode',
    position: { x, y: 80 },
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

describe('exportFlow', () => {
  const controller = makeNode(
    'c',
    80,
    'OrderController',
    'com.acme.web',
    'create(Req)',
    20,
    'POST /orders',
  );
  const service = makeNode('s', 600, 'OrderService', 'com.acme.service', 'create(Req)', 40);
  const listener = makeNode(
    'l',
    1100,
    'AuditListener',
    'com.acme.audit',
    'onCreated(OrderEvent)',
    15,
  );

  const edges: MethodFlowEdge[] = [
    {
      id: 'e1',
      source: 'c',
      target: 's',
      data: { relativeLine: 3, isAsyncEvent: false },
    },
    {
      id: 'e2',
      source: 's',
      target: 'l',
      data: { relativeLine: 5, isAsyncEvent: true },
    },
  ];

  it('generates Mermaid flowchart with package subgraphs, HTTP routes, absolute lines, and dashed async events', () => {
    const diagram = generateMermaidFlowchart([controller, service, listener], edges);

    expect(diagram).toContain('flowchart LR');
    expect(diagram).toContain('subgraph G0["com.acme.web"]');
    expect(diagram).toContain('M0["OrderController#create(Req) (POST /orders)"]');
    expect(diagram).toContain('M0 -->|"L22"| M1');
    expect(diagram).toContain('M1 -.->|"event L44"| M2');
  });

  it('generates Mermaid sequence diagram distinguishing sync calls and async events', () => {
    const seq = generateMermaidSequence([controller, service, listener], edges);

    expect(seq).toContain('sequenceDiagram');
    expect(seq).toContain('participant OrderController as OrderController');
    expect(seq).toContain('OrderController->>OrderService: create(Req) (L22)');
    expect(seq).toContain('OrderService--)AuditListener: «event» onCreated(OrderEvent) (L44)');
  });

  it('round-trips shareable .methodmesh.json snapshots and rejects invalid payloads', () => {
    const json = buildShareableFlowJson('demo-app', {
      nodes: [{ id: 'c', position: { x: 80, y: 80 } }],
      edges: [{ source: 'c', relativeLine: 3, target: 's' }],
      collapsedNodeIds: ['s'],
      notes: [{ id: 'n1', text: 'Note', tone: 'indigo', position: { x: 10, y: 20 } }],
      groupBy: 'module',
      updatedAt: '2026-12-06T00:00:00.000Z',
    });

    const parsed = parseShareableFlowJson(json);
    expect(parsed.projectName).toBe('demo-app');
    expect(parsed.snapshot.nodes).toHaveLength(1);
    expect(parsed.snapshot.edges).toHaveLength(1);
    expect(parsed.snapshot.collapsedNodeIds).toEqual(['s']);
    expect(parsed.snapshot.notes).toHaveLength(1);
    expect(parsed.snapshot.groupBy).toBe('module');

    expect(() => parseShareableFlowJson('{"foo":"bar"}')).toThrow(/JSON inválido/i);
  });
});

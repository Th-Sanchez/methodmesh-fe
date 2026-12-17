import { describe, expect, it } from 'vitest';
import { buildEdge, decorateEdgesForHover, findCallerCallMatches } from './edges';
import type { MethodDetailResponse } from '../types/api';

function makeCaller(outgoingCalls: MethodDetailResponse['outgoingCalls']): MethodDetailResponse {
  return {
    id: 'com.acme.A#run()',
    declaringTypeFqn: 'com.acme.A',
    className: 'A',
    packageName: 'com.acme',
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
    filePath: 'src/main/java/com/acme/A.java',
    startLine: 1,
    endLine: 10,
    sourceCode: 'void run() {}',
    outgoingCalls,
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
  };
}

describe('canvas/edges', () => {
  it('builds dashed async event edges and highlighted stacktrace edges', () => {
    const sync = buildEdge('A', 3, 'B');
    expect(sync.id).toBe('A::line-3::B');
    expect(sync.sourceHandle).toBe('line-3');
    expect(sync.style?.strokeDasharray).toBeUndefined();

    const asyncEdge = buildEdge('A', 5, 'C', { isAsyncEvent: true });
    expect(asyncEdge.style?.strokeDasharray).toBe('5 4');
    expect(asyncEdge.data?.isAsyncEvent).toBe(true);

    const traceEdge = buildEdge('A', 7, 'D', { isStacktrace: true });
    expect(traceEdge.style?.stroke).toBe('#A83B40');
    expect(traceEdge.data?.isStacktrace).toBe(true);

    const meshEdge = buildEdge('A', 9, 'E', { isCrossService: true });
    expect(meshEdge.style?.stroke).toBe('#2DD4BF');
    expect(meshEdge.style?.strokeDasharray).toBe('7 4');
    expect(meshEdge.label).toBe('mesh');
    expect(meshEdge.data?.isCrossService).toBe(true);

    const asyncBoundaryEdge = buildEdge('A', 11, 'F', { isAsyncBoundary: true });
    expect(asyncBoundaryEdge.style?.stroke).toBe('#FB923C');
    expect(asyncBoundaryEdge.style?.strokeDasharray).toBe('6 4');
    expect(asyncBoundaryEdge.label).toBe('ASYNC');
    expect(asyncBoundaryEdge.data?.isAsyncBoundary).toBe(true);

    const addedFlowEdge = buildEdge('A', 12, 'G', { diffStatus: 'ADDED' });
    expect(addedFlowEdge.style?.stroke).toBe('#46A758');
    expect(addedFlowEdge.label).toBe('NEW');

    const removedFlowEdge = buildEdge('A', 13, 'H', { diffStatus: 'REMOVED' });
    expect(removedFlowEdge.style?.stroke).toBe('#E5484D');
    expect(removedFlowEdge.style?.strokeDasharray).toBe('5 4');
    expect(removedFlowEdge.label).toBe('DEL');
  });

  it('matches caller outgoing calls by direct target or resolved implementation and falls back to line 1', () => {
    const caller = makeCaller([
      {
        callId: 'c1',
        relativeLine: 6,
        startColumn: 5,
        endColumn: 12,
        methodName: 'publish',
        expression: 'pub.publish(e)',
        targetMethodId: null,
        resolvedTargets: [{ methodId: 'com.acme.L#on(E)', className: 'L', packageName: 'com.acme' }],
        resolutionKind: 'EVENT_LISTENER',
        isProjectCode: true,
      },
      {
        callId: 'c2',
        relativeLine: 2,
        startColumn: 5,
        endColumn: 10,
        methodName: 'on',
        expression: 'l.on(e)',
        targetMethodId: 'com.acme.L#on(E)',
        resolvedTargets: [],
        resolutionKind: 'DIRECT',
        isProjectCode: true,
      },
    ]);

    expect(findCallerCallMatches(caller, 'com.acme.L#on(E)')).toEqual([
      { relativeLine: 2, isAsyncEvent: false, isCrossService: false, isAsyncBoundary: false },
      { relativeLine: 6, isAsyncEvent: true, isCrossService: false, isAsyncBoundary: false },
    ]);
    expect(findCallerCallMatches(caller, 'com.acme.Other#x()')).toEqual([
      { relativeLine: 1, isAsyncEvent: false, isCrossService: false, isAsyncBoundary: false },
    ]);
  });

  it('prioritizes call-line hover over node hover when decorating edges', () => {
    const e1 = buildEdge('A', 2, 'B');
    const e2 = buildEdge('A', 5, 'C', { isAsyncEvent: true });

    expect(decorateEdgesForHover([e1, e2], null, null)).toEqual([e1, e2]);

    const lineDecorated = decorateEdgesForHover([e1, e2], 'A', { sourceId: 'A', relativeLine: 5 });
    expect(lineDecorated[0].animated).toBe(false);
    expect(lineDecorated[0].style?.opacity).toBe(0.4);
    expect(lineDecorated[1].animated).toBe(true);
    expect(lineDecorated[1].style?.stroke).toBe('#9D7CD8');
  });
});

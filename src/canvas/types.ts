import type { Edge, Node } from '@xyflow/react';
import type { MethodDetailResponse } from '../types/api';
import type { IdePreference } from '../utils/ideLinks';

export interface NodeTraceInfo {
  relativeLine: number | null;
  fileLine: number | null;
  isOriginFrame: boolean;
  exceptionHeader: string | null;
}

export interface MethodNodeData extends Record<string, unknown> {
  method: MethodDetailResponse;
  isHighlighted: boolean;
  isCollapsed: boolean;
  hasChildNodes: boolean;
  expandedTargetIds: string[];
  loadingCallId: string | null;
  loadingCallerId: string | null;
  isExpandingSubgraph: boolean;
  idePreference: IdePreference;
  traceInfo: NodeTraceInfo | null;
  extraSourceHandleLines: number[];
  onExpandTarget: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodId: string,
    callId: string,
    isAsyncEvent?: boolean,
  ) => void;
  onExpandMultipleTargets: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodIds: string[],
    callId: string,
    isAsyncEvent?: boolean,
  ) => void;
  onExpandCaller: (targetMethodId: string, callerMethodId: string) => void;
  onExpandAllCallers: (targetMethodId: string, callerMethodIds: string[]) => void;
  onAutoExpand: (methodId: string, maxDepth: number) => void;
  onInspectType: (typeFqn: string) => void;
  onOpenInIde: (filePath: string, line: number) => void;
  onToggleCollapse: (methodId: string) => void;
  onCloseNode: (methodId: string) => void;
  onCloseSubtree: (methodId: string) => void;
  onHoverNode: (methodId: string | null) => void;
  onHoverCallLine: (sourceMethodId: string, relativeLine: number | null) => void;
}

export type MethodFlowNode = Node<MethodNodeData, 'methodNode'>;

export interface CallEdgeData extends Record<string, unknown> {
  relativeLine: number;
  callExpression?: string;
  isStacktrace?: boolean;
  isAsyncEvent?: boolean;
}

export type MethodFlowEdge = Edge<CallEdgeData>;

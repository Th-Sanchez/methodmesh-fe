import type { Edge, Node } from '@xyflow/react';
import type { MethodDetailResponse } from '../types/api';

export interface MethodNodeData extends Record<string, unknown> {
  method: MethodDetailResponse;
  isHighlighted: boolean;
  isCollapsed: boolean;
  hasChildNodes: boolean;
  expandedTargetIds: string[];
  loadingCallId: string | null;
  onExpandTarget: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodId: string,
    callId: string,
  ) => void;
  onExpandMultipleTargets: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodIds: string[],
    callId: string,
  ) => void;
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
}

export type MethodFlowEdge = Edge<CallEdgeData>;

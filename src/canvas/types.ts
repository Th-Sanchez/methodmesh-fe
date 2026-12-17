import type { Edge, Node } from '@xyflow/react';
import type {
  DataFlowLineDto,
  DeletedDiffHunkDto,
  MethodDetailResponse,
  TableAccessDto,
} from '../types/api';
import type { NoteTone } from '../utils/canvasStorage';
import type { IdePreference } from '../utils/ideLinks';

export interface NodeTraceInfo {
  relativeLine: number | null;
  fileLine: number | null;
  isOriginFrame: boolean;
  exceptionHeader: string | null;
}

export interface NodeDiffInfo {
  changeKind: 'ADDED' | 'MODIFIED' | 'REMOVED';
  addedLineCount: number;
  deletedLineCount: number;
  addedRelativeLines: number[];
  deletedHunks: DeletedDiffHunkDto[];
  showInlineDiff?: boolean;
}

export interface NodeDataFlowInfo {
  trackedSymbols: string[];
  lines: DataFlowLineDto[];
}

export interface NodeTelemetryInfo {
  totalDurationMs: number;
  selfDurationMs: number;
  spanCount: number;
  sharePercent: number;
  isBottleneck: boolean;
  hasError: boolean;
}

export interface MethodNodeData extends Record<string, unknown> {
  method: MethodDetailResponse;
  isHighlighted: boolean;
  isSpotlighted: boolean;
  isDimmed: boolean;
  isCollapsed: boolean;
  hasChildNodes: boolean;
  expandedTargetIds: string[];
  loadingCallId: string | null;
  loadingCallerId: string | null;
  isExpandingSubgraph: boolean;
  isAnalyzingImpact: boolean;
  idePreference: IdePreference;
  traceInfo: NodeTraceInfo | null;
  diffInfo: NodeDiffInfo | null;
  dataFlowInfo: NodeDataFlowInfo | null;
  telemetryInfo: NodeTelemetryInfo | null;
  dbAccesses?: TableAccessDto[];
  extraSourceHandleLines: number[];
  onExpandTarget: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodId: string,
    callId: string,
    isAsyncEvent?: boolean,
    isCrossService?: boolean,
    isAsyncBoundary?: boolean,
  ) => void;
  onExpandMultipleTargets: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodIds: string[],
    callId: string,
    isAsyncEvent?: boolean,
    isCrossService?: boolean,
    isAsyncBoundary?: boolean,
  ) => void;
  onExpandCaller: (targetMethodId: string, callerMethodId: string) => void;
  onExpandAllCallers: (targetMethodId: string, callerMethodIds: string[]) => void;
  onAnalyzeImpact: (targetMethodId: string) => void;
  onAutoExpand: (methodId: string, maxDepth: number, includeTrivialAccessors?: boolean) => void;
  onInspectType: (typeFqn: string) => void;
  onTraceDataFlow: (methodId: string, symbol: string) => void;
  onOpenInIde: (filePath: string, line: number) => void;
  onToggleCollapse: (methodId: string) => void;
  onToggleSpotlight: (methodId: string) => void;
  onCloseNode: (methodId: string) => void;
  onCloseSubtree: (methodId: string) => void;
  onHoverNode: (methodId: string | null) => void;
  onHoverCallLine: (sourceMethodId: string, relativeLine: number | null) => void;
}

export type MethodFlowNode = Node<MethodNodeData, 'methodNode'>;

export interface NoteNodeData extends Record<string, unknown> {
  text: string;
  tone: NoteTone;
  onChangeText: (id: string, text: string) => void;
  onCycleTone: (id: string) => void;
  onDelete: (id: string) => void;
}

export type NoteFlowNode = Node<NoteNodeData, 'noteNode'>;

export interface GroupNodeData extends Record<string, unknown> {
  label: string;
  kind: 'module' | 'package';
  count: number;
  width: number;
  height: number;
  accentColor: string;
  isCollapsed?: boolean;
  hiddenCount?: number;
  isDimmed?: boolean;
  onToggleCollapse?: (groupId: string) => void;
}

export type GroupFlowNode = Node<GroupNodeData, 'groupBackdrop'>;

export type CanvasFlowNode = MethodFlowNode | NoteFlowNode | GroupFlowNode;

export interface CallEdgeData extends Record<string, unknown> {
  relativeLine: number;
  callExpression?: string;
  isStacktrace?: boolean;
  isAsyncEvent?: boolean;
  isCrossService?: boolean;
  isAsyncBoundary?: boolean;
  diffStatus?: 'ADDED' | 'REMOVED' | 'UNCHANGED';
}

export type MethodFlowEdge = Edge<CallEdgeData>;

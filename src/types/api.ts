export type TypeKind = 'CLASS' | 'INTERFACE' | 'RECORD' | 'ENUM' | 'ANNOTATION';

export type EntryPointKind =
  | 'HTTP'
  | 'MAIN'
  | 'EVENT'
  | 'SCHEDULED'
  | 'KAFKA'
  | 'RABBIT'
  | 'SQS'
  | 'GRAPHQL'
  | 'GRPC'
  | 'TEST'
  | 'NONE';

export type ResolutionKind =
  | 'DIRECT'
  | 'INTERFACE_SINGLE_IMPL'
  | 'INTERFACE_MULTI_IMPL'
  | 'INTERFACE_NO_IMPL'
  | 'EVENT_LISTENER'
  | 'CROSS_SERVICE'
  | 'EXTERNAL'
  | 'UNRESOLVED';

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
}

export interface ProjectStatsDto {
  fileCount: number;
  typeCount: number;
  methodCount: number;
  entryPointCount: number;
  warningCount: number;
  diagnosticWarningCount?: number;
}

export interface MethodSummaryDto {
  id: string;
  className: string;
  packageName: string;
  methodName: string;
  signature: string;
  returnType: string;
  isConstructor: boolean;
  isEntryPoint: boolean;
  entryPointKind: EntryPointKind;
  httpRoute: string | null;
  typeKind: TypeKind;
  typeAnnotations: string[];
  effectBadges: string[];
  filePath: string;
  startLine: number;
  endLine: number;
  isTrivialAccessor?: boolean;
  isReadOnly?: boolean;
  externalArtifact?: string | null;
}

export interface ProjectLoadResponse {
  projectName: string;
  projectPath: string;
  sourceRoots: string[];
  indexedAt: string;
  stats: ProjectStatsDto;
  entryPoints: MethodSummaryDto[];
  warnings: string[];
  includeTests?: boolean;
  additionalProjectPaths?: string[];
  configLoaded?: boolean;
  configPath?: string | null;
  configWarnings?: string[];
  loadedFromCache?: boolean;
  indexDurationMs?: number;
}

export interface ProjectStatusResponse {
  loaded: boolean;
  projectName: string | null;
  projectPath: string | null;
  sourceRoots: string[];
  indexedAt: string | null;
  stats: ProjectStatsDto | null;
  includeTests?: boolean;
  additionalProjectPaths?: string[];
  configLoaded?: boolean;
  configPath?: string | null;
  configWarnings?: string[];
  loadedFromCache?: boolean;
  indexDurationMs?: number;
}

export interface InitConfigResponse {
  created: boolean;
  configPath: string;
  content: string;
}

export interface ForbidCallRule {
  from: string;
  to: string;
  message?: string | null;
}

export interface ForbidModuleDependencyRule {
  from: string;
  to: string;
  message?: string | null;
}

export interface RequireAnnotationRule {
  package: string;
  annotation: string;
  onPublicMethods: boolean;
  message?: string | null;
}

export interface ArchitectureRulesConfig {
  forbidCall: ForbidCallRule[];
  forbidModuleDependency: ForbidModuleDependencyRule[];
  requireAnnotation: RequireAnnotationRule[];
}

export interface ProjectConfigDto {
  configFileFound: boolean;
  configPath: string | null;
  additionalProjectPaths: string[];
  excludeDirs: string[];
  customHttpAnnotations: Record<string, string>;
  customApiClientPrefixes: string[];
  dependencyPackages: string[];
  connectionFactoryMethods: string[];
  publicRoutes: string[];
  includeTests: boolean;
  decompileBinaryJars: boolean;
  warnings: string[];
  architectureRules?: ArchitectureRulesConfig;
}

export interface SaveProjectConfigResponse {
  configPath: string;
  config: ProjectConfigDto;
  reloadedProject: ProjectLoadResponse;
}

export interface IdeOpenResponse {
  opened: boolean;
  method: string;
  resolvedPath: string | null;
  message: string;
}

export interface MethodSearchResponse {
  totalMatches: number;
  methods: MethodSummaryDto[];
}

export interface ResolvedTargetDto {
  methodId: string;
  className: string;
  packageName: string;
}

export interface OutgoingCallDto {
  callId: string;
  relativeLine: number;
  startColumn: number;
  endColumn: number;
  methodName: string;
  expression: string;
  targetMethodId: string | null;
  resolvedTargets: ResolvedTargetDto[];
  resolutionKind: ResolutionKind;
  isProjectCode: boolean;
  crossesThreadBoundary?: boolean;
}

export interface ClassFieldDto {
  name: string;
  typeName: string;
  typeFqn: string | null;
  modifiers: string[];
  annotations: string[];
  isProjectType: boolean;
}

export interface TypeSummaryDto {
  fqn: string;
  simpleName: string;
  packageName: string;
  kind: TypeKind;
  annotations: string[];
  filePath: string;
  startLine: number;
  endLine: number;
  isTrivialAccessor?: boolean;
  isReadOnly?: boolean;
  externalArtifact?: string | null;
}

export interface TypeDetailResponse {
  fqn: string;
  simpleName: string;
  packageName: string;
  kind: TypeKind;
  isAbstract: boolean;
  filePath: string;
  startLine: number;
  endLine: number;
  annotations: string[];
  superClass: string | null;
  interfaces: string[];
  fields: ClassFieldDto[];
  methods: MethodSummaryDto[];
  sourceCode: string;
}

export interface ProjectReloadEventDto {
  projectName: string;
  projectPath: string;
  indexedAt: string;
  stats: ProjectStatsDto;
  changedFiles: string[];
  incremental?: boolean;
  reindexedFileCount?: number;
}

export interface RepoFlowSummaryDto {
  id: string;
  name: string;
  fileName: string;
  relativePath: string;
  nodeCount: number;
  edgeCount: number;
  updatedAt: string | null;
}

export interface RepoFlowDetailDto extends RepoFlowSummaryDto {
  content: string;
}

export type DataFlowRole =
  | 'DECLARED'
  | 'READ'
  | 'WRITTEN'
  | 'TRANSFORMED'
  | 'PASSED'
  | 'RETURNED';

export interface DataFlowLineDto {
  relativeLine: number;
  role: DataFlowRole;
  symbol: string;
}

export interface MethodDataFlowDto {
  methodId: string;
  trackedSymbols: string[];
  lines: DataFlowLineDto[];
}

export interface DataFlowResponse {
  rootMethodId: string;
  rootSymbol: string;
  nodeCount: number;
  totalLineMatches: number;
  nodes: MethodDataFlowDto[];
}

export type AiAnalyzeMode = 'FLOW_SUMMARY' | 'PR_DIFF' | 'STACKTRACE' | 'CUSTOM';

export interface AiAnalyzeRequest {
  mode: AiAnalyzeMode;
  methodIds: string[];
  question?: string;
  extraContext?: string;
  apiUrl?: string;
  apiKey?: string;
  model?: string;
}

export interface AiAnalyzeResponse {
  mode: string;
  provider: string;
  model: string;
  markdown: string;
  usedExternalLlm: boolean;
}

export interface MethodDetailResponse {
  id: string;
  declaringTypeFqn: string;
  className: string;
  packageName: string;
  methodName: string;
  signature: string;
  returnType: string;
  isConstructor: boolean;
  isEntryPoint: boolean;
  entryPointKind: EntryPointKind;
  httpRoute: string | null;
  typeKind: TypeKind;
  typeAnnotations: string[];
  annotations: string[];
  effectBadges: string[];
  filePath: string;
  startLine: number;
  endLine: number;
  sourceCode: string;
  outgoingCalls: OutgoingCallDto[];
  incomingCallers: MethodSummaryDto[];
  classFields: ClassFieldDto[];
  referencedTypes: TypeSummaryDto[];
  diagnostics?: MethodDiagnosticDto[];
  isTrivialAccessor?: boolean;
  isReadOnly?: boolean;
  externalArtifact?: string | null;
  aopAdvices?: MethodSummaryDto[];
  fanIn?: number;
  fanOut?: number;
  cyclomaticComplexity?: number;
}

export interface MethodDiagnosticDto {
  code: string;
  severity: 'WARNING' | 'INFO';
  title: string;
  detail: string;
  relativeLine: number | null;
  methodId: string;
  className: string;
  methodName: string;
}

export interface MethodHotspotDto {
  methodId: string;
  className: string;
  methodName: string;
  signature: string;
  filePath: string;
  startLine: number;
  fanIn: number;
  fanOut: number;
  cyclomaticComplexity: number;
  hotspotScore: number;
}

export interface ProjectDiagnosticsResponse {
  totalCount: number;
  warningCount: number;
  infoCount: number;
  packageCycles: string[][];
  diagnostics: MethodDiagnosticDto[];
  hotspots?: MethodHotspotDto[];
}

export interface MethodImpactResponse {
  targetMethodId: string;
  maxDepth: number;
  truncated: boolean;
  affectedCallerCount: number;
  impactedEntryPoints: MethodSummaryDto[];
  methods: MethodDetailResponse[];
  edges: ExpandedEdgeDto[];
}

export interface ApiErrorResponse {
  status: number;
  error: string;
  message: string;
  timestamp: string;
}

export interface ExpandedEdgeDto {
  sourceMethodId: string;
  relativeLine: number;
  targetMethodId: string;
  isAsyncEvent?: boolean;
  isCrossService?: boolean;
  isAsyncBoundary?: boolean;
}

export interface MethodExpandResponse {
  rootMethodId: string;
  maxDepth: number;
  truncated: boolean;
  methods: MethodDetailResponse[];
  edges: ExpandedEdgeDto[];
}

export interface StacktraceFrameDto {
  frameIndex: number;
  rawLine: string;
  className: string;
  methodName: string;
  fileName: string;
  fileLine: number | null;
  matched: boolean;
  isOriginFrame: boolean;
  relativeLine: number | null;
  method: MethodDetailResponse | null;
}

export interface StacktraceResolveResponse {
  exceptionHeader: string | null;
  totalFrames: number;
  matchedCount: number;
  frames: StacktraceFrameDto[];
  edges: ExpandedEdgeDto[];
}

export interface MethodPathsResponse {
  fromMethodId: string;
  toMethodId: string;
  found: boolean;
  pathCount: number;
  truncated: boolean;
  paths: string[][];
  methods: MethodDetailResponse[];
  edges: ExpandedEdgeDto[];
}

export interface GitRefsResponse {
  isGitRepository: boolean;
  currentBranch: string | null;
  suggestedRefs: string[];
}

export interface DeletedDiffHunkDto {
  afterRelativeLine: number;
  lines: string[];
}

export interface MethodDiffDto {
  methodId: string;
  changeKind: 'ADDED' | 'MODIFIED';
  addedLineCount: number;
  deletedLineCount: number;
  addedRelativeLines: number[];
  deletedHunks?: DeletedDiffHunkDto[];
  method: MethodDetailResponse;
}

export interface GitDiffResponse {
  baseRef: string;
  currentBranch: string | null;
  changedFileCount: number;
  changedMethodCount: number;
  changedMethods: MethodDiffDto[];
  edges: ExpandedEdgeDto[];
}

export type FlowCompareNodeStatus = 'ADDED' | 'REMOVED' | 'MODIFIED' | 'UNCHANGED';
export type FlowCompareEdgeStatus = 'ADDED' | 'REMOVED' | 'UNCHANGED';

export interface FlowCompareNodeDto {
  methodId: string;
  status: FlowCompareNodeStatus;
  method: MethodDetailResponse;
  addedLineCount: number;
  deletedLineCount: number;
  addedRelativeLines: number[];
  deletedHunks: DeletedDiffHunkDto[];
}

export interface FlowCompareEdgeDto {
  sourceMethodId: string;
  relativeLine: number;
  targetMethodId: string;
  status: FlowCompareEdgeStatus;
  isAsyncEvent: boolean;
  isCrossService: boolean;
  isAsyncBoundary: boolean;
}

export interface FlowTimeMachineResponse {
  rootMethodId: string;
  baseRef: string;
  targetRef: string;
  maxDepth: number;
  addedNodeCount: number;
  removedNodeCount: number;
  modifiedNodeCount: number;
  unchangedNodeCount: number;
  addedEdgeCount: number;
  removedEdgeCount: number;
  nodes: FlowCompareNodeDto[];
  edges: FlowCompareEdgeDto[];
}

export interface MethodTelemetryDto {
  methodId: string;
  totalDurationMs: number;
  selfDurationMs: number;
  spanCount: number;
  sharePercent: number;
  isBottleneck: boolean;
  hasError: boolean;
  method: MethodDetailResponse;
}

export interface TelemetryTraceResponse {
  format: string;
  totalTraceDurationMs: number;
  totalSpans: number;
  matchedSpans: number;
  bottleneckMethodId: string | null;
  methods: MethodTelemetryDto[];
  edges: ExpandedEdgeDto[];
}

export type TelemetryProviderId = 'jaeger' | 'tempo' | 'datadog';

export interface TelemetryProviderInfoDto {
  id: TelemetryProviderId;
  label: string;
  envConfigured: boolean;
  defaultBaseUrl: string;
  requiresApiKey: boolean;
  requiresAppKey: boolean;
  supportsOrgId: boolean;
  notes: string;
}

export interface TelemetryProvidersStatusResponse {
  providers: TelemetryProviderInfoDto[];
}

export interface LiveTraceFetchRequest {
  provider: TelemetryProviderId;
  traceId: string;
  baseUrl?: string;
  authToken?: string;
  orgId?: string;
  apiKey?: string;
  appKey?: string;
}

export type ArchitectureGroupBy = 'service' | 'module' | 'package';

export type ArchitectureBridgeKind =
  | 'DIRECT'
  | 'EVENT'
  | 'CROSS_SERVICE_HTTP'
  | 'CROSS_SERVICE_BROKER';

export interface ArchitectureGroupNodeDto {
  id: string;
  label: string;
  kind: ArchitectureGroupBy;
  typeCount: number;
  methodCount: number;
  entryPointCount: number;
  warningCount: number;
  topEntryPoints: MethodSummaryDto[];
}

export interface ArchitectureBridgeDto {
  sourceMethodId: string;
  sourceClassName: string;
  sourceMethodName: string;
  relativeLine: number;
  targetMethodId: string;
  targetClassName: string;
  targetMethodName: string;
  kind: ArchitectureBridgeKind;
  detail: string | null;
}

export interface ArchitectureGroupEdgeDto {
  id: string;
  sourceGroupId: string;
  targetGroupId: string;
  totalCount: number;
  directCallCount: number;
  eventCount: number;
  crossServiceHttpCount: number;
  crossServiceBrokerCount: number;
  bridges: ArchitectureBridgeDto[];
}

export interface ArchitectureMapResponse {
  groupBy: ArchitectureGroupBy;
  totalGroups: number;
  totalEdges: number;
  totalBridges: number;
  nodes: ArchitectureGroupNodeDto[];
  edges: ArchitectureGroupEdgeDto[];
}

export type TableAccessOperation = 'READ' | 'WRITE';

export interface TableAccessDto {
  tableName: string;
  entityName: string;
  entityFqn: string | null;
  operation: TableAccessOperation;
  repositoryClassName: string;
  repositoryMethodName: string;
  methodId: string;
  className: string;
  methodName: string;
  relativeLine: number | null;
}

export interface TableImpactSummaryDto {
  tableName: string;
  entityName: string;
  entityFqn: string | null;
  operations: TableAccessOperation[];
  readCount: number;
  writeCount: number;
  methodIds: string[];
}

export interface DatabaseImpactResponse {
  analyzedMethodCount: number;
  tableCount: number;
  tables: TableImpactSummaryDto[];
  accessesByMethodId: Record<string, TableAccessDto[]>;
}

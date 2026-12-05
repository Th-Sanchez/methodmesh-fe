export type TypeKind = 'CLASS' | 'INTERFACE' | 'RECORD' | 'ENUM' | 'ANNOTATION';

export type ResolutionKind =
  | 'DIRECT'
  | 'INTERFACE_SINGLE_IMPL'
  | 'INTERFACE_MULTI_IMPL'
  | 'INTERFACE_NO_IMPL'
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
  httpRoute: string | null;
  typeKind: TypeKind;
  typeAnnotations: string[];
  filePath: string;
  startLine: number;
  endLine: number;
}

export interface ProjectLoadResponse {
  projectName: string;
  projectPath: string;
  sourceRoots: string[];
  indexedAt: string;
  stats: ProjectStatsDto;
  entryPoints: MethodSummaryDto[];
  warnings: string[];
}

export interface ProjectStatusResponse {
  loaded: boolean;
  projectName: string | null;
  projectPath: string | null;
  sourceRoots: string[];
  indexedAt: string | null;
  stats: ProjectStatsDto | null;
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
  httpRoute: string | null;
  typeKind: TypeKind;
  typeAnnotations: string[];
  annotations: string[];
  filePath: string;
  startLine: number;
  endLine: number;
  sourceCode: string;
  outgoingCalls: OutgoingCallDto[];
  incomingCallers: MethodSummaryDto[];
}

export interface ApiErrorResponse {
  status: number;
  error: string;
  message: string;
  timestamp: string;
}

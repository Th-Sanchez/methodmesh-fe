import type {
  AiAnalyzeRequest,
  AiAnalyzeResponse,
  ApiErrorResponse,
  ArchitectureGroupBy,
  ArchitectureMapResponse,
  DatabaseImpactResponse,
  DataFlowResponse,
  FlowTimeMachineResponse,
  GitDiffResponse,
  GitRefsResponse,
  HealthResponse,
  IdeOpenResponse,
  InitConfigResponse,
  LiveTraceFetchRequest,
  MethodDetailResponse,
  MethodExpandResponse,
  MethodImpactResponse,
  MethodPathsResponse,
  MethodSearchResponse,
  ProjectConfigDto,
  ProjectDiagnosticsResponse,
  ProjectLoadResponse,
  ProjectStatusResponse,
  RepoFlowDetailDto,
  RepoFlowSummaryDto,
  SaveProjectConfigResponse,
  StacktraceResolveResponse,
  TelemetryProvidersStatusResponse,
  TelemetryTraceResponse,
  TypeDetailResponse,
} from '../types/api';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

let demoModeEnabled = false;

export function isDemoMode(): boolean {
  return demoModeEnabled;
}

export function setDemoMode(enabled: boolean): void {
  demoModeEnabled = enabled;
}

function loadDemoRuntime() {
  return import('../demo/demoRuntime');
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Falha de rede';
    throw new ApiError(0, 'NETWORK_ERROR', `Não foi possível conectar ao methodmesh-api (${detail})`);
  }

  if (!response.ok) {
    let errorBody: Partial<ApiErrorResponse> | null = null;
    try {
      errorBody = (await response.json()) as Partial<ApiErrorResponse>;
    } catch {
      // Ignore non-JSON error responses
    }
    throw new ApiError(
      response.status,
      errorBody?.error ?? `HTTP_${response.status}`,
      errorBody?.message ?? `Erro HTTP ${response.status} ao chamar ${path}`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function fetchHealth(): Promise<HealthResponse> {
  if (demoModeEnabled) {
    return { status: 'UP', service: 'methodmesh-demo', timestamp: new Date().toISOString() };
  }
  return requestJson<HealthResponse>('/api/health');
}

export async function getProjectStatus(): Promise<ProjectStatusResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoStatus();
  }
  return requestJson<ProjectStatusResponse>('/api/project/status');
}

export async function loadProject(
  projectPath: string,
  includeTests?: boolean,
  additionalProjectPaths?: string[],
): Promise<ProjectLoadResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoLoadResponse();
  }
  const body: Record<string, unknown> = { projectPath };
  if (includeTests !== undefined) {
    body.includeTests = includeTests;
  }
  if (additionalProjectPaths && additionalProjectPaths.length > 0) {
    body.additionalProjectPaths = additionalProjectPaths;
  }
  return requestJson<ProjectLoadResponse>('/api/project/load', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function reloadProject(includeTests?: boolean): Promise<ProjectLoadResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoLoadResponse();
  }
  const qs =
    includeTests === undefined ? '' : `?includeTests=${includeTests ? 'true' : 'false'}`;
  return requestJson<ProjectLoadResponse>(`/api/project/reload${qs}`, {
    method: 'POST',
  });
}

export async function initProjectConfig(): Promise<InitConfigResponse> {
  if (demoModeEnabled) {
    return {
      created: false,
      configPath: '.methodmesh/config.json',
      content: '{}',
    };
  }
  return requestJson<InitConfigResponse>('/api/project/config/init', {
    method: 'POST',
  });
}

export async function getProjectConfig(): Promise<ProjectConfigDto> {
  if (demoModeEnabled) {
    return {
      configFileFound: false,
      configPath: null,
      additionalProjectPaths: [],
      excludeDirs: ['generated', 'target', 'build'],
      customHttpAnnotations: {},
      customApiClientPrefixes: [],
      dependencyPackages: [],
      connectionFactoryMethods: [],
      publicRoutes: ['/health', '/actuator/**'],
      includeTests: false,
      decompileBinaryJars: true,
      warnings: [],
    };
  }
  return requestJson<ProjectConfigDto>('/api/project/config');
}

export async function saveProjectConfig(
  config: Partial<ProjectConfigDto>,
): Promise<SaveProjectConfigResponse> {
  if (demoModeEnabled) {
    throw new ApiError(400, 'DEMO_MODE', 'Edição de .methodmesh/config.json indisponível no Modo Demo.');
  }
  return requestJson<SaveProjectConfigResponse>('/api/project/config', {
    method: 'PUT',
    body: JSON.stringify(config),
  });
}

export async function openFileInIdeApi(
  ide: 'idea' | 'vscode',
  filePath: string,
  line: number,
): Promise<IdeOpenResponse> {
  if (demoModeEnabled) {
    return {
      opened: false,
      method: 'demo',
      resolvedPath: null,
      message: 'Modo Demo: abertura local na IDE indisponível sem backend.',
    };
  }
  return requestJson<IdeOpenResponse>('/api/project/ide/open', {
    method: 'POST',
    body: JSON.stringify({ ide, filePath, line: Math.max(1, line) }),
  });
}

export interface SearchMethodsParams {
  q?: string;
  onlyEntryPoints?: boolean;
  limit?: number;
}

export async function searchMethods(
  params: SearchMethodsParams = {},
): Promise<MethodSearchResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).searchDemoMethods(
      params.q,
      Boolean(params.onlyEntryPoints),
      params.limit,
    );
  }
  const searchParams = new URLSearchParams();
  if (params.q && params.q.trim().length > 0) {
    searchParams.set('q', params.q.trim());
  }
  if (params.onlyEntryPoints) {
    searchParams.set('onlyEntryPoints', 'true');
  }
  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit));
  }
  const qs = searchParams.toString();
  return requestJson<MethodSearchResponse>(`/api/project/methods${qs ? `?${qs}` : ''}`);
}

export async function getMethodDetail(methodId: string): Promise<MethodDetailResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoMethodDetail(methodId);
  }
  const searchParams = new URLSearchParams({ id: methodId });
  return requestJson<MethodDetailResponse>(`/api/methods?${searchParams.toString()}`);
}

export function locateMethod(filePath: string, line: number): Promise<MethodDetailResponse> {
  const searchParams = new URLSearchParams({
    filePath,
    line: String(Math.max(1, line)),
  });
  return requestJson<MethodDetailResponse>(`/api/methods/locate?${searchParams.toString()}`);
}

export async function expandMethodGraph(
  methodId: string,
  maxDepth = 2,
  maxNodes = 30,
  includeTrivialAccessors = false,
): Promise<MethodExpandResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).expandDemoMethodGraph(methodId, maxDepth, maxNodes);
  }
  const searchParams = new URLSearchParams({
    id: methodId,
    maxDepth: String(maxDepth),
    maxNodes: String(maxNodes),
  });
  if (includeTrivialAccessors) {
    searchParams.set('includeTrivialAccessors', 'true');
  }
  return requestJson<MethodExpandResponse>(`/api/methods/expand?${searchParams.toString()}`);
}

export async function resolveStacktrace(stacktrace: string): Promise<StacktraceResolveResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).resolveDemoStacktrace();
  }
  return requestJson<StacktraceResolveResponse>('/api/project/stacktrace', {
    method: 'POST',
    body: JSON.stringify({ stacktrace }),
  });
}

export async function getTypeDetail(fqn: string): Promise<TypeDetailResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoTypeDetail(fqn);
  }
  const searchParams = new URLSearchParams({ fqn });
  return requestJson<TypeDetailResponse>(`/api/types?${searchParams.toString()}`);
}

export function getProjectEventsUrl(): string {
  return `${API_BASE_URL}/api/project/events`;
}

export async function findMethodPaths(
  fromMethodId: string,
  toMethodId: string,
  maxDepth = 8,
  maxPaths = 5,
): Promise<MethodPathsResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).findDemoMethodPaths(fromMethodId, toMethodId, maxDepth);
  }
  const searchParams = new URLSearchParams({
    from: fromMethodId,
    to: toMethodId,
    maxDepth: String(maxDepth),
    maxPaths: String(maxPaths),
  });
  return requestJson<MethodPathsResponse>(`/api/methods/paths?${searchParams.toString()}`);
}

export async function getGitRefs(): Promise<GitRefsResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoGitRefs();
  }
  return requestJson<GitRefsResponse>('/api/project/git/refs');
}

export async function getGitDiff(baseRef?: string): Promise<GitDiffResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoGitDiff(baseRef);
  }
  const searchParams = new URLSearchParams();
  if (baseRef && baseRef.trim().length > 0) {
    searchParams.set('base', baseRef.trim());
  }
  const qs = searchParams.toString();
  return requestJson<GitDiffResponse>(`/api/project/git/diff${qs ? `?${qs}` : ''}`);
}

export async function compareFlowTimeMachine(
  rootMethodId: string,
  baseRef: string,
  targetRef = 'WORKTREE',
  maxDepth = 4,
): Promise<FlowTimeMachineResponse> {
  if (demoModeEnabled) {
    throw new Error('Flow Time Machine requer projeto Git local conectado ao methodmesh-api.');
  }
  const searchParams = new URLSearchParams({
    rootMethodId,
    base: baseRef.trim(),
    target: targetRef.trim() || 'WORKTREE',
    maxDepth: String(maxDepth),
  });
  return requestJson<FlowTimeMachineResponse>(`/api/project/git/flow-diff?${searchParams.toString()}`);
}

export async function listRepoFlows(): Promise<RepoFlowSummaryDto[]> {
  if (demoModeEnabled) {
    return [];
  }
  return requestJson<RepoFlowSummaryDto[]>('/api/project/flows');
}

export function getRepoFlow(flowId: string): Promise<RepoFlowDetailDto> {
  return requestJson<RepoFlowDetailDto>(`/api/project/flows/${encodeURIComponent(flowId)}`);
}

export function saveRepoFlow(name: string, content: string): Promise<RepoFlowDetailDto> {
  return requestJson<RepoFlowDetailDto>('/api/project/flows', {
    method: 'POST',
    body: JSON.stringify({ name, content }),
  });
}

export function deleteRepoFlow(flowId: string): Promise<void> {
  return requestJson<void>(`/api/project/flows/${encodeURIComponent(flowId)}`, {
    method: 'DELETE',
  });
}

export async function traceMethodDataFlow(
  methodId: string,
  symbol: string,
  canvasMethodIds: string[],
): Promise<DataFlowResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).traceDemoDataFlow(methodId, symbol, canvasMethodIds);
  }
  return requestJson<DataFlowResponse>('/api/methods/dataflow', {
    method: 'POST',
    body: JSON.stringify({ methodId, symbol, canvasMethodIds }),
  });
}

export async function analyzeCanvasWithAi(request: AiAnalyzeRequest): Promise<AiAnalyzeResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).analyzeDemoWithAi(request);
  }
  return requestJson<AiAnalyzeResponse>('/api/ai/analyze', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export async function analyzeMethodImpact(
  methodId: string,
  maxDepth = 6,
  maxNodes = 40,
): Promise<MethodImpactResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).analyzeDemoImpact(methodId, maxDepth, maxNodes);
  }
  const searchParams = new URLSearchParams({
    id: methodId,
    maxDepth: String(maxDepth),
    maxNodes: String(maxNodes),
  });
  return requestJson<MethodImpactResponse>(`/api/methods/impact?${searchParams.toString()}`);
}

export async function getProjectDiagnostics(): Promise<ProjectDiagnosticsResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoDiagnostics();
  }
  return requestJson<ProjectDiagnosticsResponse>('/api/project/diagnostics');
}

export async function getArchitectureMap(
  groupBy?: ArchitectureGroupBy,
): Promise<ArchitectureMapResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).getDemoArchitectureMap(groupBy);
  }
  const qs = groupBy ? `?groupBy=${encodeURIComponent(groupBy)}` : '';
  return requestJson<ArchitectureMapResponse>(`/api/project/architecture/map${qs}`);
}

export async function analyzeDatabaseImpact(
  methodIds: string[],
  rootMethodId?: string,
): Promise<DatabaseImpactResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).analyzeDemoDatabaseImpact(methodIds);
  }
  return requestJson<DatabaseImpactResponse>('/api/methods/database-impact', {
    method: 'POST',
    body: JSON.stringify({ methodIds, rootMethodId }),
  });
}

export async function analyzeTelemetryTrace(rawJson: string): Promise<TelemetryTraceResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).analyzeDemoTelemetryTrace();
  }
  return requestJson<TelemetryTraceResponse>('/api/project/telemetry/trace', {
    method: 'POST',
    body: JSON.stringify({ rawJson }),
  });
}

export async function getTelemetryProviders(): Promise<TelemetryProvidersStatusResponse> {
  if (demoModeEnabled) {
    return {
      providers: [
        {
          id: 'jaeger',
          label: 'Jaeger Query API',
          envConfigured: false,
          defaultBaseUrl: '',
          requiresApiKey: false,
          requiresAppKey: false,
          supportsOrgId: false,
          notes: 'Modo demo offline: cole JSON ou simule trace.',
        },
        {
          id: 'tempo',
          label: 'Grafana Tempo',
          envConfigured: false,
          defaultBaseUrl: '',
          requiresApiKey: false,
          requiresAppKey: false,
          supportsOrgId: true,
          notes: 'Modo demo offline.',
        },
        {
          id: 'datadog',
          label: 'Datadog APM',
          envConfigured: false,
          defaultBaseUrl: 'https://api.datadoghq.com',
          requiresApiKey: true,
          requiresAppKey: true,
          supportsOrgId: false,
          notes: 'Modo demo offline.',
        },
      ],
    };
  }
  return requestJson<TelemetryProvidersStatusResponse>('/api/project/telemetry/providers');
}

export async function fetchLiveTelemetryTrace(
  request: LiveTraceFetchRequest,
): Promise<TelemetryTraceResponse> {
  if (demoModeEnabled) {
    return (await loadDemoRuntime()).analyzeDemoTelemetryTrace();
  }
  return requestJson<TelemetryTraceResponse>('/api/project/telemetry/live', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

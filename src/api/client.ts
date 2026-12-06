import type {
  AiAnalyzeRequest,
  AiAnalyzeResponse,
  ApiErrorResponse,
  DataFlowResponse,
  GitDiffResponse,
  GitRefsResponse,
  HealthResponse,
  MethodDetailResponse,
  MethodExpandResponse,
  MethodImpactResponse,
  MethodPathsResponse,
  MethodSearchResponse,
  ProjectDiagnosticsResponse,
  ProjectLoadResponse,
  ProjectStatusResponse,
  RepoFlowDetailDto,
  RepoFlowSummaryDto,
  StacktraceResolveResponse,
  TelemetryTraceResponse,
  TypeDetailResponse,
} from '../types/api';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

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

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health');
}

export function getProjectStatus(): Promise<ProjectStatusResponse> {
  return requestJson<ProjectStatusResponse>('/api/project/status');
}

export function loadProject(
  projectPath: string,
  includeTests?: boolean,
): Promise<ProjectLoadResponse> {
  return requestJson<ProjectLoadResponse>('/api/project/load', {
    method: 'POST',
    body: JSON.stringify(
      includeTests === undefined ? { projectPath } : { projectPath, includeTests },
    ),
  });
}

export function reloadProject(includeTests?: boolean): Promise<ProjectLoadResponse> {
  const qs =
    includeTests === undefined ? '' : `?includeTests=${includeTests ? 'true' : 'false'}`;
  return requestJson<ProjectLoadResponse>(`/api/project/reload${qs}`, {
    method: 'POST',
  });
}

export interface SearchMethodsParams {
  q?: string;
  onlyEntryPoints?: boolean;
  limit?: number;
}

export function searchMethods(params: SearchMethodsParams = {}): Promise<MethodSearchResponse> {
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

export function getMethodDetail(methodId: string): Promise<MethodDetailResponse> {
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

export function expandMethodGraph(
  methodId: string,
  maxDepth = 2,
  maxNodes = 30,
): Promise<MethodExpandResponse> {
  const searchParams = new URLSearchParams({
    id: methodId,
    maxDepth: String(maxDepth),
    maxNodes: String(maxNodes),
  });
  return requestJson<MethodExpandResponse>(`/api/methods/expand?${searchParams.toString()}`);
}

export function resolveStacktrace(stacktrace: string): Promise<StacktraceResolveResponse> {
  return requestJson<StacktraceResolveResponse>('/api/project/stacktrace', {
    method: 'POST',
    body: JSON.stringify({ stacktrace }),
  });
}

export function getTypeDetail(fqn: string): Promise<TypeDetailResponse> {
  const searchParams = new URLSearchParams({ fqn });
  return requestJson<TypeDetailResponse>(`/api/types?${searchParams.toString()}`);
}

export function getProjectEventsUrl(): string {
  return `${API_BASE_URL}/api/project/events`;
}

export function findMethodPaths(
  fromMethodId: string,
  toMethodId: string,
  maxDepth = 8,
  maxPaths = 5,
): Promise<MethodPathsResponse> {
  const searchParams = new URLSearchParams({
    from: fromMethodId,
    to: toMethodId,
    maxDepth: String(maxDepth),
    maxPaths: String(maxPaths),
  });
  return requestJson<MethodPathsResponse>(`/api/methods/paths?${searchParams.toString()}`);
}

export function getGitRefs(): Promise<GitRefsResponse> {
  return requestJson<GitRefsResponse>('/api/project/git/refs');
}

export function getGitDiff(baseRef?: string): Promise<GitDiffResponse> {
  const searchParams = new URLSearchParams();
  if (baseRef && baseRef.trim().length > 0) {
    searchParams.set('base', baseRef.trim());
  }
  const qs = searchParams.toString();
  return requestJson<GitDiffResponse>(`/api/project/git/diff${qs ? `?${qs}` : ''}`);
}

export function listRepoFlows(): Promise<RepoFlowSummaryDto[]> {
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

export function traceMethodDataFlow(
  methodId: string,
  symbol: string,
  canvasMethodIds: string[],
): Promise<DataFlowResponse> {
  return requestJson<DataFlowResponse>('/api/methods/dataflow', {
    method: 'POST',
    body: JSON.stringify({ methodId, symbol, canvasMethodIds }),
  });
}

export function analyzeCanvasWithAi(request: AiAnalyzeRequest): Promise<AiAnalyzeResponse> {
  return requestJson<AiAnalyzeResponse>('/api/ai/analyze', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function analyzeMethodImpact(
  methodId: string,
  maxDepth = 6,
  maxNodes = 40,
): Promise<MethodImpactResponse> {
  const searchParams = new URLSearchParams({
    id: methodId,
    maxDepth: String(maxDepth),
    maxNodes: String(maxNodes),
  });
  return requestJson<MethodImpactResponse>(`/api/methods/impact?${searchParams.toString()}`);
}

export function getProjectDiagnostics(): Promise<ProjectDiagnosticsResponse> {
  return requestJson<ProjectDiagnosticsResponse>('/api/project/diagnostics');
}

export function analyzeTelemetryTrace(rawJson: string): Promise<TelemetryTraceResponse> {
  return requestJson<TelemetryTraceResponse>('/api/project/telemetry/trace', {
    method: 'POST',
    body: JSON.stringify({ rawJson }),
  });
}

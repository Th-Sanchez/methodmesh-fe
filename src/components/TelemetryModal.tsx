import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  Radio,
  Sparkles,
  X,
} from 'lucide-react';
import {
  analyzeTelemetryTrace,
  fetchLiveTelemetryTrace,
  getTelemetryProviders,
} from '../api/client';
import type {
  TelemetryProviderId,
  TelemetryProviderInfoDto,
  TelemetryTraceResponse,
} from '../types/api';

export type TelemetryApplyMode = 'graph-replace' | 'graph-merge' | 'overlay-only';
type TelemetryTab = 'live' | 'import';

const PROVIDER_URL_STORAGE_PREFIX = 'methodmesh.telemetry.baseUrl.';
const TEMPO_ORG_STORAGE_KEY = 'methodmesh.telemetry.tempoOrgId';

const DEFAULT_PROVIDERS: TelemetryProviderInfoDto[] = [
  {
    id: 'jaeger',
    label: 'Jaeger Query API',
    envConfigured: false,
    defaultBaseUrl: '',
    requiresApiKey: false,
    requiresAppKey: false,
    supportsOrgId: false,
    notes: 'GET /api/traces/{traceId} (env: METHODMESH_JAEGER_URL, METHODMESH_JAEGER_TOKEN)',
  },
  {
    id: 'tempo',
    label: 'Grafana Tempo',
    envConfigured: false,
    defaultBaseUrl: '',
    requiresApiKey: false,
    requiresAppKey: false,
    supportsOrgId: true,
    notes: 'GET /api/traces/{traceId} com Bearer e X-Scope-OrgID opcional',
  },
  {
    id: 'datadog',
    label: 'Datadog APM',
    envConfigured: false,
    defaultBaseUrl: 'https://api.datadoghq.com',
    requiresApiKey: true,
    requiresAppKey: true,
    supportsOrgId: false,
    notes: 'POST /api/v2/spans/events/search (env: DD_API_KEY, DD_APP_KEY)',
  },
];

function readSavedUrl(provider: TelemetryProviderId, fallbackUrl: string): string {
  try {
    return window.localStorage.getItem(PROVIDER_URL_STORAGE_PREFIX + provider) ?? fallbackUrl;
  } catch {
    return fallbackUrl;
  }
}

function readSavedTempoOrgId(): string {
  try {
    return window.localStorage.getItem(TEMPO_ORG_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

interface TelemetryModalProps {
  isOpen: boolean;
  hasExistingNodes: boolean;
  onClose: () => void;
  onApplyTelemetry: (result: TelemetryTraceResponse, mode: TelemetryApplyMode) => void;
}

const SAMPLE_OTLP_TRACE = JSON.stringify(
  {
    resourceSpans: [
      {
        scopeSpans: [
          {
            spans: [
              {
                spanId: 'span-1',
                name: 'OrderController.createOrder',
                startTimeUnixNano: '1700000000000000000',
                endTimeUnixNano: '1700000000480000000',
                attributes: [
                  { key: 'code.namespace', value: { stringValue: 'OrderController' } },
                  { key: 'code.function', value: { stringValue: 'createOrder' } },
                ],
              },
              {
                spanId: 'span-2',
                parentSpanId: 'span-1',
                name: 'OrderService.process',
                startTimeUnixNano: '1700000000010000000',
                endTimeUnixNano: '1700000000460000000',
                attributes: [
                  { key: 'code.namespace', value: { stringValue: 'OrderService' } },
                  { key: 'code.function', value: { stringValue: 'process' } },
                ],
              },
              {
                spanId: 'span-3',
                parentSpanId: 'span-2',
                name: 'PaymentGateway.charge',
                startTimeUnixNano: '1700000000050000000',
                endTimeUnixNano: '1700000000420000000',
                attributes: [
                  { key: 'code.namespace', value: { stringValue: 'PaymentGateway' } },
                  { key: 'code.function', value: { stringValue: 'charge' } },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  null,
  2,
);

export function TelemetryModal({
  isOpen,
  hasExistingNodes,
  onClose,
  onApplyTelemetry,
}: TelemetryModalProps) {
  const [activeTab, setActiveTab] = useState<TelemetryTab>('live');
  const [rawJson, setRawJson] = useState('');
  const [providers, setProviders] = useState<TelemetryProviderInfoDto[]>(DEFAULT_PROVIDERS);
  const [provider, setProvider] = useState<TelemetryProviderId>('jaeger');
  const [traceId, setTraceId] = useState('');
  const [baseUrl, setBaseUrl] = useState(() => readSavedUrl('jaeger', ''));
  const [authToken, setAuthToken] = useState('');
  const [orgId, setOrgId] = useState(() => readSavedTempoOrgId());
  const [apiKey, setApiKey] = useState('');
  const [appKey, setAppKey] = useState('');
  const [mode, setMode] = useState<TelemetryApplyMode>('graph-replace');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const traceIdInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedProviderInfo =
    providers.find((item) => item.id === provider) ?? DEFAULT_PROVIDERS[0];

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    if (!hasExistingNodes && mode === 'overlay-only') {
      setMode('graph-replace');
    }

    let cancelled = false;
    void getTelemetryProviders()
      .then((res) => {
        if (cancelled || !res.providers?.length) {
          return;
        }
        setProviders(res.providers);
        const firstConfigured = res.providers.find((item) => item.envConfigured);
        if (firstConfigured) {
          setProvider(firstConfigured.id);
          setBaseUrl(readSavedUrl(firstConfigured.id, firstConfigured.defaultBaseUrl));
        } else {
          const currentMeta = res.providers.find((item) => item.id === provider);
          if (currentMeta) {
            setBaseUrl((prev) =>
              prev || readSavedUrl(currentMeta.id, currentMeta.defaultBaseUrl),
            );
          }
        }
      })
      .catch(() => {
        // Offline/test fallback keeps default provider list usable
      });

    window.setTimeout(() => {
      if (activeTab === 'live') {
        traceIdInputRef.current?.focus();
      } else {
        textareaRef.current?.focus();
      }
    }, 15);

    return () => {
      cancelled = true;
    };
  }, [isOpen, hasExistingNodes, mode]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJson(reader.result);
        setError(null);
      }
    };
    reader.onerror = () => {
      setError('Não foi possível ler o arquivo JSON selecionado.');
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleSelectProvider = (nextProvider: TelemetryProviderId) => {
    setProvider(nextProvider);
    setError(null);
    const info = providers.find((item) => item.id === nextProvider);
    setBaseUrl(readSavedUrl(nextProvider, info?.defaultBaseUrl ?? ''));
  };

  const canSubmit =
    activeTab === 'live'
      ? traceId.trim().length > 0 &&
        (baseUrl.trim().length > 0 || selectedProviderInfo.envConfigured)
      : rawJson.trim().length > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || isAnalyzing) {
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    try {
      let result: TelemetryTraceResponse;
      if (activeTab === 'live') {
        try {
          if (baseUrl.trim()) {
            window.localStorage.setItem(PROVIDER_URL_STORAGE_PREFIX + provider, baseUrl.trim());
          }
          if (provider === 'tempo') {
            window.localStorage.setItem(TEMPO_ORG_STORAGE_KEY, orgId.trim());
          }
        } catch {
          // Ignore storage unavailability
        }
        result = await fetchLiveTelemetryTrace({
          provider,
          traceId: traceId.trim(),
          baseUrl: baseUrl.trim() || undefined,
          authToken: authToken.trim() || undefined,
          orgId: orgId.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          appKey: appKey.trim() || undefined,
        });
      } else {
        result = await analyzeTelemetryTrace(rawJson.trim());
      }

      if (result.matchedSpans === 0 || result.methods.length === 0) {
        setError(
          `Nenhum dos ${result.totalSpans} spans (${result.format}) correspondeu a métodos do projeto carregado. Verifique se os nomes contêm Class.method, code.namespace + code.function ou http.route.`,
        );
        return;
      }
      onApplyTelemetry(result, mode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar trace de telemetria');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/72 backdrop-blur-[2px] pt-[9vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[700px] rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#46A758]" />
            <h2 className="text-[13px] font-medium text-[#F7F8F8]">
              Overlay de Performance (OpenTelemetry / Jaeger / Tempo / Datadog)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1 border-b border-white/[0.07] bg-[#0E0F12] px-4 pt-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('live');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activeTab === 'live'
                ? 'border-[#5E6AD2] text-[#F7F8F8] bg-white/[0.04]'
                : 'border-transparent text-[#8A8F98] hover:text-[#C8CBD0]'
            }`}
          >
            <Radio className="h-3.5 w-3.5 text-[#46A758]" />
            Buscar por Trace ID
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('import');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activeTab === 'import'
                ? 'border-[#5E6AD2] text-[#F7F8F8] bg-white/[0.04]'
                : 'border-transparent text-[#8A8F98] hover:text-[#C8CBD0]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" />
            Importar JSON
          </button>
        </div>

        {/* Body */}
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="p-4 space-y-3">
            {activeTab === 'live' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {providers.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectProvider(item.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          provider === item.id
                            ? 'border-[#5E6AD2]/60 bg-[#5E6AD2]/15 text-[#F7F8F8]'
                            : 'border-white/[0.08] bg-white/[0.02] text-[#8A8F98] hover:text-[#F7F8F8] hover:border-white/[0.14]'
                        }`}
                      >
                        <span>{item.label}</span>
                        {item.envConfigured && (
                          <CheckCircle2
                            className="h-3 w-3 text-[#46A758]"
                            aria-label="Variáveis de ambiente detectadas"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[10.5px] text-[#6E727B]">
                    Tokens ficam apenas em memória nesta sessão
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[#8A8F98] mb-1">
                      Trace ID
                    </label>
                    <input
                      ref={traceIdInputRef}
                      type="text"
                      value={traceId}
                      onChange={(e) => {
                        setTraceId(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="ex.: 4bf92f3577b34da6a3ce929d0e0e4736"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2.5 font-mono text-[12px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#8A8F98] mb-1">
                      URL base do provedor
                    </label>
                    <input
                      type="url"
                      value={baseUrl}
                      onChange={(e) => {
                        setBaseUrl(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={
                        provider === 'jaeger'
                          ? 'http://localhost:16686'
                          : provider === 'tempo'
                            ? 'http://localhost:3200'
                            : 'https://api.datadoghq.com'
                      }
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2.5 font-mono text-[12px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>
                </div>

                {provider === 'datadog' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[#8A8F98] mb-1">
                        DD-API-KEY {selectedProviderInfo.envConfigured ? '(env ativo, opcional)' : ''}
                      </label>
                      <input
                        type="password"
                        autoComplete="off"
                        value={apiKey}
                        onChange={(e) => {
                          setApiKey(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={
                          selectedProviderInfo.envConfigured
                            ? 'Usando DD_API_KEY do ambiente'
                            : 'Informe a API Key do Datadog'
                        }
                        className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2.5 font-mono text-[12px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#8A8F98] mb-1">
                        DD-APPLICATION-KEY{' '}
                        {selectedProviderInfo.envConfigured ? '(env ativo, opcional)' : ''}
                      </label>
                      <input
                        type="password"
                        autoComplete="off"
                        value={appKey}
                        onChange={(e) => {
                          setAppKey(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={
                          selectedProviderInfo.envConfigured
                            ? 'Usando DD_APP_KEY do ambiente'
                            : 'Informe a Application Key do Datadog'
                        }
                        className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2.5 font-mono text-[12px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    className={`grid grid-cols-1 ${
                      selectedProviderInfo.supportsOrgId ? 'sm:grid-cols-2' : ''
                    } gap-2.5`}
                  >
                    <div>
                      <label className="block text-[11px] font-medium text-[#8A8F98] mb-1">
                        Bearer Token (opcional)
                      </label>
                      <input
                        type="password"
                        autoComplete="off"
                        value={authToken}
                        onChange={(e) => setAuthToken(e.target.value)}
                        placeholder="Usar env var ou deixar vazio se interno"
                        className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2.5 font-mono text-[12px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none"
                      />
                    </div>
                    {selectedProviderInfo.supportsOrgId && (
                      <div>
                        <label className="block text-[11px] font-medium text-[#8A8F98] mb-1">
                          X-Scope-OrgID (Tempo multi-tenant, opcional)
                        </label>
                        <input
                          type="text"
                          value={orgId}
                          onChange={(e) => setOrgId(e.target.value)}
                          placeholder="ex.: tenant-acme"
                          className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0B0C0E] px-2.5 font-mono text-[12px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                <p className="font-mono text-[10.5px] text-[#6E727B]">
                  {selectedProviderInfo.notes}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                    Cole um trace exportado em JSON (
                    <code className="font-mono text-[#C8CBD0]">OTLP</code>,{' '}
                    <code className="font-mono text-[#C8CBD0]">Jaeger</code>,{' '}
                    <code className="font-mono text-[#C8CBD0]">Zipkin</code>,{' '}
                    <code className="font-mono text-[#C8CBD0]">Datadog</code> ou{' '}
                    <code className="font-mono text-[#C8CBD0]">{'{ "spans": [...] }'}</code>). Os
                    spans são correlacionados por{' '}
                    <code className="font-mono text-[#C8CBD0]">code.namespace</code>/
                    <code className="font-mono text-[#C8CBD0]">code.function</code>,{' '}
                    <code className="font-mono text-[#C8CBD0]">Classe.metodo</code> ou rota HTTP.
                  </p>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.03] px-2.5 text-[11.5px] text-[#C8CBD0] hover:bg-white/[0.07] hover:text-[#F7F8F8] transition cursor-pointer"
                    >
                      <FileUp className="h-3.5 w-3.5" />
                      Importar .json
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRawJson(SAMPLE_OTLP_TRACE);
                        setError(null);
                      }}
                      title="Preencher com um exemplo de trace OTLP"
                      className="h-7 inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.02] px-2 text-[11px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      Exemplo
                    </button>
                  </div>
                </div>

                <textarea
                  ref={textareaRef}
                  rows={10}
                  value={rawJson}
                  onChange={(e) => {
                    setRawJson(e.target.value);
                    if (error) {
                      setError(null);
                    }
                  }}
                  placeholder={`{\n  "resourceSpans": [ ... ]\n}  // ou Jaeger { "data": [{ "spans": [...] }] }, Zipkin [...], Datadog v2`}
                  className="w-full rounded-lg border border-white/[0.09] bg-[#0B0C0E] p-3 font-mono text-[11.5px] leading-[18px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none resize-y"
                />
              </>
            )}

            {hasExistingNodes && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] font-medium text-[#8A8F98]">Modo de aplicação:</span>
                {(
                  [
                    { id: 'graph-replace', label: 'Substituir canvas pelo trace' },
                    { id: 'graph-merge', label: 'Mesclar ao canvas' },
                    { id: 'overlay-only', label: 'Somente overlay nos nós abertos' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMode(option.id)}
                    className={`rounded-md border px-2.5 py-1 text-[11.5px] transition cursor-pointer ${
                      mode === option.id
                        ? 'border-[#5E6AD2]/60 bg-[#5E6AD2]/15 text-[#E3E4E8]'
                        : 'border-white/[0.08] bg-white/[0.02] text-[#8A8F98] hover:text-[#F7F8F8] hover:border-white/[0.14]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-md border border-[#E5484D]/30 bg-[#1B1113] px-3 py-2 text-[12px] text-[#F2B8B5]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D] mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-[#0E0F12] px-4 py-2.5">
            <span className="font-mono text-[11px] text-[#52555E]">
              Heat map: verde &lt;15% · âmbar 15–45% · vermelho ≥45% / gargalo
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-7 rounded-md px-3 text-[12px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isAnalyzing || !canSubmit}
                className="h-7 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
              >
                {isAnalyzing && <Loader2 className="h-3 w-3 animate-spin" />}
                {activeTab === 'live' ? 'Buscar & aplicar trace' : 'Aplicar telemetria'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

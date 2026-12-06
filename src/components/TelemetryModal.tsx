import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { Activity, AlertCircle, FileUp, Loader2, Sparkles, X } from 'lucide-react';
import { analyzeTelemetryTrace } from '../api/client';
import type { TelemetryTraceResponse } from '../types/api';

export type TelemetryApplyMode = 'graph-replace' | 'graph-merge' | 'overlay-only';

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
  const [rawJson, setRawJson] = useState('');
  const [mode, setMode] = useState<TelemetryApplyMode>('graph-replace');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    if (!hasExistingNodes && mode === 'overlay-only') {
      setMode('graph-replace');
    }
    window.setTimeout(() => textareaRef.current?.focus(), 15);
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = rawJson.trim();
    if (!trimmed || isAnalyzing) {
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await analyzeTelemetryTrace(trimmed);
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
              Overlay de Performance (OpenTelemetry / Jaeger / Zipkin)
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

        {/* Body */}
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                Cole um trace exportado em JSON (<code className="font-mono text-[#C8CBD0]">OTLP</code>,{' '}
                <code className="font-mono text-[#C8CBD0]">Jaeger</code>,{' '}
                <code className="font-mono text-[#C8CBD0]">Zipkin</code> ou{' '}
                <code className="font-mono text-[#C8CBD0]">{'{ "spans": [...] }'}</code>). Os spans
                são correlacionados por <code className="font-mono text-[#C8CBD0]">code.namespace</code>/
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
              rows={11}
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder={`{\n  "resourceSpans": [ ... ]\n}  // ou formato Jaeger { "data": [{ "spans": [...] }] } ou Zipkin [...]`}
              className="w-full rounded-lg border border-white/[0.09] bg-[#0B0C0E] p-3 font-mono text-[11.5px] leading-[18px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none resize-y"
            />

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
                disabled={isAnalyzing || !rawJson.trim()}
                className="h-7 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
              >
                {isAnalyzing && <Loader2 className="h-3 w-3 animate-spin" />}
                Aplicar telemetria
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

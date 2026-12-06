import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { analyzeCanvasWithAi } from '../api/client';
import type { AiAnalyzeMode, AiAnalyzeResponse } from '../types/api';

interface AiConfig {
  apiUrl: string;
  apiKey: string;
  model: string;
}

const AI_CONFIG_KEY = 'methodmesh.ai.config.v1';

function loadAiConfig(): AiConfig {
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiConfig>;
      return {
        apiUrl: typeof parsed.apiUrl === 'string' ? parsed.apiUrl : '',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        model: typeof parsed.model === 'string' ? parsed.model : 'gpt-4o-mini',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { apiUrl: '', apiKey: '', model: 'gpt-4o-mini' };
}

function saveAiConfig(cfg: AiConfig): void {
  try {
    window.localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors
  }
}

interface AiAssistantModalProps {
  isOpen: boolean;
  openMethodIds: string[];
  hasActiveDiff: boolean;
  activeTraceHeader: string | null;
  onClose: () => void;
}

const MODE_OPTIONS: Array<{ id: AiAnalyzeMode; label: string; description: string }> = [
  { id: 'FLOW_SUMMARY', label: 'Explicar Fluxo', description: 'Arquitetura e efeitos colaterais' },
  { id: 'PR_DIFF', label: 'Revisar PR / Diff', description: 'Impacto e chamadores afetados' },
  { id: 'STACKTRACE', label: 'Diagnosticar Trace', description: 'Causa-raiz provável na cadeia' },
  { id: 'CUSTOM', label: 'Pergunta Livre', description: 'Pergunte sobre os nós abertos' },
];

export function AiAssistantModal({
  isOpen,
  openMethodIds,
  hasActiveDiff,
  activeTraceHeader,
  onClose,
}: AiAssistantModalProps) {
  const [mode, setMode] = useState<AiAnalyzeMode>('FLOW_SUMMARY');
  const [question, setQuestion] = useState('');
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig());
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiAnalyzeResponse | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (activeTraceHeader) {
      setMode('STACKTRACE');
    } else if (hasActiveDiff) {
      setMode('PR_DIFF');
    } else {
      setMode('FLOW_SUMMARY');
    }
    setError(null);
  }, [isOpen, hasActiveDiff, activeTraceHeader]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const hasExternalConfig = Boolean(config.apiUrl.trim() || config.apiKey.trim());

  const handleRun = async () => {
    setIsLoading(true);
    setError(null);
    saveAiConfig(config);
    try {
      const response = await analyzeCanvasWithAi({
        mode,
        methodIds: openMethodIds,
        question: question.trim() || undefined,
        extraContext: activeTraceHeader ?? undefined,
        apiUrl: config.apiUrl.trim() || undefined,
        apiKey: config.apiKey.trim() || undefined,
        model: config.model.trim() || undefined,
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar análise de IA');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-[2px] pt-[7vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_24px_72px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[82vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#8B90F7]" />
            <h2 className="text-[13px] font-semibold text-[#F7F8F8]">Assistente IA no Canvas</h2>
            <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#8A8F98] tabular-nums">
              {openMethodIds.length} nós
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              title="Configurar provedor LLM (OpenAI / Ollama / OpenRouter)"
              className={`h-7 inline-flex items-center gap-1.5 rounded-md px-2 text-[11px] transition cursor-pointer ${
                showSettings || hasExternalConfig
                  ? 'bg-[#5E6AD2]/15 text-[#A8AEF9] border border-[#5E6AD2]/35'
                  : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.05]'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>{hasExternalConfig ? 'LLM externo' : 'Modo local'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#6E727B] hover:text-[#F7F8F8] hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto flex-1">
          {/* Mode selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                  mode === opt.id
                    ? 'border-[#5E6AD2]/60 bg-[#5E6AD2]/15 text-[#F7F8F8]'
                    : 'border-white/[0.07] bg-[#16171B] text-[#8A8F98] hover:border-white/[0.14] hover:text-[#E3E4E8]'
                }`}
              >
                <div className="text-[11.5px] font-medium">{opt.label}</div>
                <div className="text-[10px] text-[#6E727B] mt-0.5 truncate">{opt.description}</div>
              </button>
            ))}
          </div>

          {mode === 'CUSTOM' && (
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ex.: Onde está a fronteira transacional e o que acontece se o pagamento falhar?"
              className="w-full h-9 rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 text-[12px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
            />
          )}

          {/* Optional BYOK LLM Settings */}
          {showSettings && (
            <div className="rounded-lg border border-white/[0.08] bg-[#0E0F12] p-3 space-y-2.5">
              <div className="text-[11px] font-medium text-[#B4B8C2]">
                Provedor LLM OpenAI-compatible (Opcional — salvo apenas no localStorage)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-[#6E727B] mb-1">
                    API Base URL (vazio = OpenAI ou local)
                  </label>
                  <input
                    type="text"
                    value={config.apiUrl}
                    onChange={(e) => setConfig({ ...config, apiUrl: e.target.value })}
                    placeholder="http://localhost:11434/v1 (Ollama)"
                    className="w-full h-8 rounded border border-white/[0.08] bg-[#141518] px-2.5 font-mono text-[11px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#6E727B] mb-1">Modelo</label>
                  <input
                    type="text"
                    value={config.model}
                    onChange={(e) => setConfig({ ...config, model: e.target.value })}
                    placeholder="gpt-4o-mini / qwen2.5-coder"
                    className="w-full h-8 rounded border border-white/[0.08] bg-[#141518] px-2.5 font-mono text-[11px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-[#6E727B] mb-1">
                  API Key (opcional para Ollama local)
                </label>
                <input
                  type="password"
                  value={config.apiKey}
                  onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="w-full h-8 rounded border border-white/[0.08] bg-[#141518] px-2.5 font-mono text-[11px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Action button */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#6E727B]">
              {hasExternalConfig
                ? `Usará ${config.model || 'gpt-4o-mini'} via endpoint configurado.`
                : 'Sem chave configurada: gera síntese arquitetural estática instantânea.'}
            </span>
            <button
              type="button"
              disabled={isLoading || openMethodIds.length === 0}
              onClick={() => void handleRun()}
              className="h-8 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3.5 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{isLoading ? 'Analisando...' : 'Analisar Canvas'}</span>
            </button>
          </div>

          {error && (
            <div className="rounded-md border border-[#E5484D]/30 bg-[#1B1113] px-3 py-2 text-[12px] text-[#F2B8B5] flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-lg border border-white/[0.08] bg-[#0C0D0F] overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-1.5 bg-[#141518]">
                <span className="font-mono text-[10.5px] text-[#8A8F98]">
                  {result.usedExternalLlm ? `LLM · ${result.model}` : 'Análise Estática Local'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3 text-[#46A758]" /> : <Copy className="h-3 w-3" />}
                  <span>{copied ? 'Copiado' : 'Copiar MD'}</span>
                </button>
              </div>
              <pre className="p-3.5 whitespace-pre-wrap break-words font-sans text-[12.5px] leading-relaxed text-[#E3E4E8]">
                {result.markdown}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

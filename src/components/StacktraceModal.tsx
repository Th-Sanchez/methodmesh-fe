import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, Bug, Loader2, X } from 'lucide-react';
import { resolveStacktrace } from '../api/client';
import type { StacktraceResolveResponse } from '../types/api';

interface StacktraceModalProps {
  isOpen: boolean;
  hasExistingNodes: boolean;
  onClose: () => void;
  onApplyStacktrace: (result: StacktraceResolveResponse, replaceCanvas: boolean) => void;
}

export function StacktraceModal({
  isOpen,
  hasExistingNodes,
  onClose,
  onApplyStacktrace,
}: StacktraceModalProps) {
  const [rawText, setRawText] = useState('');
  const [replaceCanvas, setReplaceCanvas] = useState(true);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    window.setTimeout(() => textareaRef.current?.focus(), 15);
  }, [isOpen]);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = rawText.trim();
    if (!trimmed || isResolving) {
      return;
    }

    setIsResolving(true);
    setError(null);
    try {
      const result = await resolveStacktrace(trimmed);
      if (result.matchedCount === 0) {
        setError(
          `Nenhum dos ${result.totalFrames} frames corresponde a classes do projeto carregado.`,
        );
        return;
      }
      onApplyStacktrace(result, replaceCanvas);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar stacktrace');
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/72 backdrop-blur-[2px] pt-[10vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[660px] rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-[#E5484D]" />
            <h2 className="text-[13px] font-medium text-[#F7F8F8]">
              Stacktrace → Grafo de Execução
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

        {/* Form */}
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="p-4 space-y-3">
            <p className="text-[12px] text-[#8A8F98] leading-relaxed">
              Cole uma stacktrace Java (incluindo blocos <code className="font-mono text-[#C8CBD0]">Caused by:</code> ou proxies Spring). O MethodMesh mapeia os frames do seu projeto, conecta a pilha da esquerda para a direita e destaca a linha exata da exceção.
            </p>

            <textarea
              ref={textareaRef}
              rows={10}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder={`java.lang.IllegalStateException: Order cannot be cancelled\n    at com.empresa.order.OrderServiceImpl.cancel(OrderServiceImpl.java:42)\n    at com.empresa.order.OrderController.cancelOrder(OrderController.java:28)`}
              className="w-full rounded-lg border border-white/[0.09] bg-[#0B0C0E] p-3 font-mono text-[11.5px] leading-[19px] text-[#E3E4E8] placeholder:text-[#464952] focus:border-[#5E6AD2] focus:outline-none resize-y"
            />

            {error && (
              <div className="flex items-center gap-2 rounded-md border border-[#E5484D]/30 bg-[#1B1113] px-3 py-2 text-[12px] text-[#F2B8B5]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-[#0E0F12] px-4 py-2.5">
            {hasExistingNodes ? (
              <label className="inline-flex items-center gap-2 text-[12px] text-[#8A8F98] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replaceCanvas}
                  onChange={(e) => setReplaceCanvas(e.target.checked)}
                  className="accent-[#5E6AD2] rounded cursor-pointer"
                />
                Substituir nós atuais do canvas
              </label>
            ) : (
              <span className="font-mono text-[11px] text-[#52555E]">Esc para fechar</span>
            )}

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
                disabled={isResolving || !rawText.trim()}
                className="h-7 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
              >
                {isResolving && <Loader2 className="h-3 w-3 animate-spin" />}
                Montar grafo
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

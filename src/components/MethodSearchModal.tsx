import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Loader2, Search, Sparkles, X } from 'lucide-react';
import { searchMethods } from '../api/client';
import type { MethodSummaryDto } from '../types/api';
import { getTypeRoleBadge } from '../utils/typeBadges';

interface MethodSearchModalProps {
  isOpen: boolean;
  entryPointCount: number;
  onClose: () => void;
  onSelectMethod: (method: MethodSummaryDto) => void;
}

export function MethodSearchModal({
  isOpen,
  entryPointCount,
  onClose,
  onSelectMethod,
}: MethodSearchModalProps) {
  const [query, setQuery] = useState('');
  const [onlyEntryPoints, setOnlyEntryPoints] = useState(false);
  const [results, setResults] = useState<MethodSummaryDto[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 10);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await searchMethods({
          q: query,
          onlyEntryPoints,
          limit: 60,
        });
        if (!cancelled) {
          setResults(data.methods);
          setTotalMatches(data.totalMatches);
          setSelectedIndex(0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao buscar métodos');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, query, onlyEntryPoints]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((prev) =>
          results.length === 0 ? 0 : (prev - 1 + results.length) % results.length,
        );
      } else if (event.key === 'Enter' && results[selectedIndex]) {
        event.preventDefault();
        onSelectMethod(results[selectedIndex]);
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, results, selectedIndex, onClose, onSelectMethod]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/75 backdrop-blur-xs pt-20 px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-700/90 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por classe, método, pacote ou rota HTTP (ex: AuthController login)..."
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          {isLoading && <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />}
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/40 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyEntryPoints(false)}
              className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                !onlyEntryPoints
                  ? 'bg-indigo-600/25 text-indigo-200 border border-indigo-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Todos os métodos
            </button>
            <button
              type="button"
              onClick={() => setOnlyEntryPoints(true)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                onlyEntryPoints
                  ? 'bg-emerald-600/20 text-emerald-200 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Pontos de entrada ({entryPointCount})
            </button>
          </div>
          <span className="text-[11px] text-slate-500">
            {totalMatches} {totalMatches === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>

        {/* Results */}
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/60">
          {error && (
            <div className="p-4 text-xs text-rose-300 bg-rose-500/10">{error}</div>
          )}

          {!error && !isLoading && results.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-400">
              Nenhum método encontrado para o filtro atual.
            </div>
          )}

          {results.map((method, idx) => {
            const badge = getTypeRoleBadge(method.typeKind, method.typeAnnotations);
            const isSelected = idx === selectedIndex;

            return (
              <button
                key={method.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => {
                  onSelectMethod(method);
                  onClose();
                }}
                className={`w-full px-4 py-2.5 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected ? 'bg-indigo-500/15' : 'hover:bg-slate-800/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-100 truncate">
                      {method.className}
                      <span className="text-slate-500">#</span>
                      <span className="text-indigo-300">{method.signature}</span>
                    </span>
                    {method.httpRoute && (
                      <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                        {method.httpRoute}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400 truncate">
                    <span className="truncate font-mono">{method.packageName || '(default package)'}</span>
                    <span className="text-slate-600">·</span>
                    <span className="shrink-0">
                      L{method.startLine}–{method.endLine}
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-4 py-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span>↑↓ navegar</span>
            <span>Enter abrir no canvas</span>
            <span>Esc fechar</span>
          </div>
          {totalMatches > results.length && (
            <span>Exibindo primeiros {results.length} de {totalMatches}</span>
          )}
        </div>
      </div>
    </div>
  );
}

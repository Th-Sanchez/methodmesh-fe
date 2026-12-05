import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, Route, Search, X } from 'lucide-react';
import { findMethodPaths, searchMethods } from '../api/client';
import type { MethodPathsResponse, MethodSummaryDto } from '../types/api';
import { getTypeRoleMeta, shortenPackage } from '../utils/typeBadges';

interface PathFinderModalProps {
  isOpen: boolean;
  hasExistingNodes: boolean;
  onClose: () => void;
  onApplyPaths: (result: MethodPathsResponse, replaceCanvas: boolean) => void;
}

interface MethodPickerColumnProps {
  label: string;
  placeholder: string;
  preferEntryPoints: boolean;
  selected: MethodSummaryDto | null;
  onSelect: (method: MethodSummaryDto) => void;
}

function MethodPickerColumn({
  label,
  placeholder,
  preferEntryPoints,
  selected,
  onSelect,
}: MethodPickerColumnProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MethodSummaryDto[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await searchMethods({
          q: query,
          onlyEntryPoints: preferEntryPoints && query.trim().length === 0,
          limit: 35,
        });
        if (!cancelled) {
          setResults(res.methods);
        }
      } catch {
        if (!cancelled) {
          setResults([]);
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
  }, [query, preferEntryPoints]);

  return (
    <div className="flex flex-col min-w-0">
      <label className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#6E727B] mb-1.5">
        {label}
      </label>

      {selected && (
        <div className="mb-2 rounded-md border border-[#5E6AD2]/45 bg-[#5E6AD2]/10 px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[11.5px] text-[#F7F8F8] truncate">
              {selected.className}
              <span className="text-[#5C6066]">#</span>
              {selected.methodName}
            </div>
            <div className="font-mono text-[10px] text-[#8A8F98] truncate">
              {selected.httpRoute ?? shortenPackage(selected.packageName)}
            </div>
          </div>
          <span className="h-1.5 w-1.5 rounded-full bg-[#5E6AD2] shrink-0" />
        </div>
      )}

      <div className="relative mb-1.5">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-[#5C6066]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full h-8 rounded-md border border-white/[0.08] bg-[#0B0C0E] pl-7 pr-6 text-[12px] text-[#E3E4E8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
        />
        {isLoading && (
          <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 animate-spin text-[#6E727B]" />
        )}
      </div>

      <div className="h-52 overflow-y-auto rounded-md border border-white/[0.07] bg-[#0B0C0E] divide-y divide-white/[0.04]">
        {results.length === 0 ? (
          <div className="py-8 text-center text-[11.5px] text-[#52555E]">
            Nenhum método encontrado.
          </div>
        ) : (
          results.map((m) => {
            const role = getTypeRoleMeta(m.typeKind, m.typeAnnotations);
            const isPicked = selected?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelect(m)}
                className={`w-full px-2.5 py-1.5 text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                  isPicked ? 'bg-[#5E6AD2]/15 text-[#F7F8F8]' : 'hover:bg-white/[0.04] text-[#C8CBD0]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: role.dotColor }}
                  />
                  <span className="font-mono text-[11.5px] truncate">
                    {m.className}
                    <span className="text-[#52555E]">#</span>
                    {m.methodName}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#52555E] shrink-0">
                  {shortenPackage(m.packageName)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function PathFinderModal({
  isOpen,
  hasExistingNodes,
  onClose,
  onApplyPaths,
}: PathFinderModalProps) {
  const [fromMethod, setFromMethod] = useState<MethodSummaryDto | null>(null);
  const [toMethod, setToMethod] = useState<MethodSummaryDto | null>(null);
  const [replaceCanvas, setReplaceCanvas] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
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

  const handleFind = async () => {
    if (!fromMethod || !toMethod || isSearching) {
      return;
    }
    setIsSearching(true);
    setError(null);
    try {
      const res = await findMethodPaths(fromMethod.id, toMethod.id, 8, 5);
      if (!res.found) {
        setError(
          `Nenhum caminho encontrado de ${fromMethod.className}#${fromMethod.methodName} até ${toMethod.className}#${toMethod.methodName} (até 8 níveis).`,
        );
        return;
      }
      onApplyPaths(res, replaceCanvas);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar caminhos');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/72 backdrop-blur-[2px] pt-[8vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[780px] rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <Route className="h-4 w-4 text-[#5E6AD2]" />
            <h2 className="text-[13px] font-medium text-[#F7F8F8]">
              Path Finder — Caminho de A até B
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

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-start">
            <MethodPickerColumn
              label="Origem (A)"
              placeholder="Buscar Controller, Service, Listener..."
              preferEntryPoints={true}
              selected={fromMethod}
              onSelect={(m) => {
                setFromMethod(m);
                setError(null);
              }}
            />

            <div className="hidden md:flex items-center justify-center pt-16 text-[#52555E]">
              <ArrowRight className="h-4 w-4" />
            </div>

            <MethodPickerColumn
              label="Destino (B)"
              placeholder="Buscar Service, Repository, Helper..."
              preferEntryPoints={false}
              selected={toMethod}
              onSelect={(m) => {
                setToMethod(m);
                setError(null);
              }}
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-md border border-[#E5484D]/30 bg-[#1B1113] px-3 py-2 text-[12px] text-[#F2B8B5]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
              <span>{error}</span>
            </div>
          )}
        </div>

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
            <span className="font-mono text-[11px] text-[#52555E]">
              Encontra até 5 caminhos mais curtos
            </span>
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
              type="button"
              disabled={!fromMethod || !toMethod || isSearching}
              onClick={() => void handleFind()}
              className="h-7 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
            >
              {isSearching && <Loader2 className="h-3 w-3 animate-spin" />}
              Traçar caminho
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

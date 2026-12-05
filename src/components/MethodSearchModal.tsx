import { useEffect, useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { searchMethods } from '../api/client';
import type { MethodSummaryDto } from '../types/api';
import { getEntryPointTag, getTypeRoleMeta, shortenPackage } from '../utils/typeBadges';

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
    }, 100);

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-[2px] pt-[13vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[580px] rounded-xl border border-white/[0.1] bg-[#141518] shadow-[0_24px_64px_rgba(0,0,0,0.78)] overflow-hidden">
        {/* Search Input Row */}
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 h-12">
          <Search className="h-4 w-4 shrink-0 text-[#6E727B]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a class, method, or route..."
            className="flex-1 bg-transparent text-[13px] text-[#F7F8F8] placeholder:text-[#5C6066] focus:outline-none"
          />
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8A8F98]" />}
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-white/[0.08] bg-[#1C1D22] px-1.5 py-0.5 font-mono text-[10px] text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Minimal Flat Segmented Tabs */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2 text-[12px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setOnlyEntryPoints(false)}
              className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                !onlyEntryPoints
                  ? 'bg-[#22242A] text-[#F7F8F8]'
                  : 'text-[#8A8F98] hover:text-[#E3E4E8]'
              }`}
            >
              All methods
            </button>
            <button
              type="button"
              onClick={() => setOnlyEntryPoints(true)}
              className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                onlyEntryPoints
                  ? 'bg-[#22242A] text-[#F7F8F8]'
                  : 'text-[#8A8F98] hover:text-[#E3E4E8]'
              }`}
            >
              Entry points ({entryPointCount})
            </button>
          </div>
          <span className="font-mono text-[11px] text-[#5C6066] tabular-nums pr-1">
            {totalMatches}
          </span>
        </div>

        {/* Compact 38px Result Rows */}
        <div className="max-h-[340px] overflow-y-auto py-1">
          {error && (
            <div className="mx-3 my-2 rounded-md border border-[#E5484D]/30 bg-[#E5484D]/10 px-3 py-2 text-[12px] text-[#F8B4B4]">
              {error}
            </div>
          )}

          {!error && !isLoading && results.length === 0 && (
            <div className="py-10 text-center text-[12px] text-[#6E727B]">
              Nenhum método encontrado.
            </div>
          )}

          {results.map((method, idx) => {
            const role = getTypeRoleMeta(method.typeKind, method.typeAnnotations);
            const epTag = !method.httpRoute
              ? getEntryPointTag(method.entryPointKind, null)
              : null;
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
                className={`w-full h-[38px] px-4 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: role.dotColor }}
                  />
                  <span className="font-mono text-[12px] text-[#F7F8F8] truncate">
                    {method.className}
                    <span className="text-[#5C6066]">#</span>
                    <span className="text-[#C8CBD0]">{method.signature}</span>
                  </span>
                  {method.httpRoute ? (
                    <span className="rounded border border-white/[0.07] bg-[#1C1D22] px-1.5 py-0.5 font-mono text-[10.5px] text-[#A1A6B0] shrink-0">
                      {method.httpRoute}
                    </span>
                  ) : epTag ? (
                    <span
                      className="rounded border border-white/[0.07] bg-[#1C1D22] px-1.5 py-0.5 font-mono text-[10px] shrink-0"
                      style={{ color: epTag.color }}
                    >
                      {epTag.label}
                    </span>
                  ) : null}
                </div>

                <span className="font-mono text-[11px] text-[#5C6066] shrink-0 tabular-nums">
                  {shortenPackage(method.packageName)} · L{method.startLine}–{method.endLine}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quiet 32px Keyboard Shortcut Footer */}
        <div className="h-8 border-t border-white/[0.07] bg-[#101114] px-4 flex items-center justify-between font-mono text-[10.5px] text-[#5C6066]">
          <div className="flex items-center gap-4">
            <span>↑↓ Navigate</span>
            <span>↵ Open on canvas</span>
          </div>
          <span>Ctrl K Toggle</span>
        </div>
      </div>
    </div>
  );
}

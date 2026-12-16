import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Database,
  GitBranch,
  Layers,
  Loader2,
  Search,
  Zap,
} from 'lucide-react';
import { searchMethods } from '../api/client';
import type { MethodSummaryDto } from '../types/api';
import {
  filterPaletteActions,
  filterPaletteFlows,
  filterPaletteTables,
  parsePaletteQuery,
  type PaletteActionItem,
  type PaletteFlowItem,
  type PaletteTab,
  type PaletteTableItem,
} from '../utils/commandPalette';
import { getEntryPointTag, getTypeRoleMeta, shortenPackage } from '../utils/typeBadges';

interface MethodSearchModalProps {
  isOpen: boolean;
  entryPointCount: number;
  actions?: PaletteActionItem[];
  flowsAndProfiles?: PaletteFlowItem[];
  databaseTables?: PaletteTableItem[];
  onClose: () => void;
  onSelectMethod: (method: MethodSummaryDto) => void;
}

type SelectablePaletteEntry =
  | { key: string; kind: 'action'; item: PaletteActionItem }
  | { key: string; kind: 'flow'; item: PaletteFlowItem }
  | { key: string; kind: 'table'; item: PaletteTableItem }
  | { key: string; kind: 'method'; item: MethodSummaryDto };

export function MethodSearchModal({
  isOpen,
  entryPointCount,
  actions = [],
  flowsAndProfiles = [],
  databaseTables = [],
  onClose,
  onSelectMethod,
}: MethodSearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<PaletteTab>('all');
  const [methods, setMethods] = useState<MethodSummaryDto[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);

  const parsedQuery = useMemo(() => parsePaletteQuery(query), [query]);

  const effectiveTab: PaletteTab = useMemo(() => {
    if (parsedQuery.mode === 'actions') return 'actions';
    if (parsedQuery.mode === 'flows') return 'flows';
    if (parsedQuery.mode === 'tables') return 'tables';
    return activeTab;
  }, [parsedQuery.mode, activeTab]);

  const shouldQueryBackendMethods =
    effectiveTab === 'all' || effectiveTab === 'methods' || effectiveTab === 'entryPoints';

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 10);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !shouldQueryBackendMethods) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await searchMethods({
          q: parsedQuery.cleanQuery,
          onlyEntryPoints: effectiveTab === 'entryPoints',
          limit: effectiveTab === 'all' ? 40 : 60,
        });
        if (!cancelled) {
          setMethods(data.methods);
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
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, shouldQueryBackendMethods, parsedQuery.cleanQuery, effectiveTab]);

  const matchedActions = useMemo(
    () => filterPaletteActions(actions, parsedQuery.cleanQuery),
    [actions, parsedQuery.cleanQuery],
  );

  const matchedFlows = useMemo(
    () => filterPaletteFlows(flowsAndProfiles, parsedQuery.cleanQuery),
    [flowsAndProfiles, parsedQuery.cleanQuery],
  );

  const matchedTables = useMemo(
    () => filterPaletteTables(databaseTables, parsedQuery.cleanQuery),
    [databaseTables, parsedQuery.cleanQuery],
  );

  const visibleActions = useMemo(() => {
    if (effectiveTab === 'actions') return matchedActions;
    if (effectiveTab !== 'all' || parsedQuery.mode === 'routes') return [];
    return parsedQuery.cleanQuery ? matchedActions.slice(0, 6) : matchedActions.slice(0, 5);
  }, [effectiveTab, parsedQuery.mode, parsedQuery.cleanQuery, matchedActions]);

  const visibleFlows = useMemo(() => {
    if (effectiveTab === 'flows') return matchedFlows;
    if (effectiveTab !== 'all' || parsedQuery.mode === 'routes') return [];
    return matchedFlows.slice(0, 4);
  }, [effectiveTab, parsedQuery.mode, matchedFlows]);

  const visibleTables = useMemo(() => {
    if (effectiveTab === 'tables') return matchedTables;
    if (effectiveTab !== 'all' || parsedQuery.mode === 'routes') return [];
    return parsedQuery.cleanQuery ? matchedTables.slice(0, 4) : [];
  }, [effectiveTab, parsedQuery.mode, parsedQuery.cleanQuery, matchedTables]);

  const visibleMethods = useMemo(() => {
    if (!shouldQueryBackendMethods) return [];
    if (effectiveTab === 'all' && !parsedQuery.cleanQuery) {
      return methods.slice(0, 20);
    }
    return methods;
  }, [shouldQueryBackendMethods, effectiveTab, parsedQuery.cleanQuery, methods]);

  const selectableItems = useMemo<SelectablePaletteEntry[]>(() => {
    const items: SelectablePaletteEntry[] = [];
    for (const a of visibleActions) {
      items.push({ key: `action:${a.id}`, kind: 'action', item: a });
    }
    for (const f of visibleFlows) {
      items.push({ key: `flow:${f.id}`, kind: 'flow', item: f });
    }
    for (const t of visibleTables) {
      items.push({ key: `table:${t.tableName}`, kind: 'table', item: t });
    }
    for (const m of visibleMethods) {
      items.push({ key: `method:${m.id}`, kind: 'method', item: m });
    }
    return items;
  }, [visibleActions, visibleFlows, visibleTables, visibleMethods]);

  const indexByKey = useMemo(() => {
    const map = new Map<string, number>();
    selectableItems.forEach((entry, idx) => map.set(entry.key, idx));
    return map;
  }, [selectableItems]);

  useEffect(() => {
    if (selectedIndex >= selectableItems.length && selectableItems.length > 0) {
      setSelectedIndex(0);
    }
  }, [selectedIndex, selectableItems.length]);

  useEffect(() => {
    if (!isOpen) return;
    const activeBtn = listContainerRef.current?.querySelector<HTMLElement>(
      `[data-palette-index="${selectedIndex}"]`,
    );
    activeBtn?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, selectedIndex]);

  const runEntry = (entry: SelectablePaletteEntry) => {
    if (entry.kind === 'method') {
      onSelectMethod(entry.item);
    } else {
      entry.item.onRun();
    }
    onClose();
  };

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
        setSelectedIndex((prev) =>
          selectableItems.length === 0 ? 0 : (prev + 1) % selectableItems.length,
        );
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((prev) =>
          selectableItems.length === 0
            ? 0
            : (prev - 1 + selectableItems.length) % selectableItems.length,
        );
      } else if (event.key === 'Enter' && selectableItems[selectedIndex]) {
        event.preventDefault();
        runEntry(selectableItems[selectedIndex]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectableItems, selectedIndex, onClose, onSelectMethod]);

  if (!isOpen) {
    return null;
  }

  const tabs: { id: PaletteTab; label: string }[] = [
    { id: 'all', label: 'Tudo' },
    { id: 'methods', label: 'Métodos' },
    { id: 'entryPoints', label: `Entry points (${entryPointCount})` },
    { id: 'actions', label: 'Ações' },
    { id: 'flows', label: 'Fluxos & Perfis' },
  ];
  if (databaseTables.length > 0 || parsedQuery.mode === 'tables') {
    tabs.push({ id: 'tables', label: `Tabelas (${databaseTables.length})` });
  }

  const countLabel =
    effectiveTab === 'actions'
      ? `${matchedActions.length}`
      : effectiveTab === 'flows'
        ? `${matchedFlows.length}`
        : effectiveTab === 'tables'
          ? `${matchedTables.length}`
          : `${totalMatches}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-[2px] pt-[10vh] px-3 sm:px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[640px] rounded-xl border border-white/[0.1] bg-[#141518] shadow-[0_24px_64px_rgba(0,0,0,0.78)] overflow-hidden">
        {/* Search Input Row */}
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 h-12">
          <Search className="h-4 w-4 shrink-0 text-[#6E727B]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar métodos, rotas (/api), > ações, @ fluxos ou # tabelas..."
            className="flex-1 min-w-0 bg-transparent text-[13px] text-[#F7F8F8] placeholder:text-[#5C6066] focus:outline-none"
          />
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8A8F98] shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-white/[0.08] bg-[#1C1D22] px-1.5 py-0.5 font-mono text-[10px] text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer shrink-0"
          >
            ESC
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-3 py-2 text-[11.5px] overflow-x-auto">
          <div className="flex items-center gap-1 shrink-0">
            {tabs.map((tab) => {
              const active = effectiveTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (
                      parsedQuery.mode === 'actions' ||
                      parsedQuery.mode === 'flows' ||
                      parsedQuery.mode === 'tables'
                    ) {
                      setQuery(parsedQuery.cleanQuery);
                    }
                    setActiveTab(tab.id);
                    setSelectedIndex(0);
                  }}
                  className={`rounded-md px-2 py-1 font-medium transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#22242A] text-[#F7F8F8]'
                      : 'text-[#8A8F98] hover:text-[#E3E4E8]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[11px] text-[#5C6066] tabular-nums pr-1 shrink-0">
            {countLabel}
          </span>
        </div>

        {/* Unified Multi-Section Results */}
        <div ref={listContainerRef} className="max-h-[380px] overflow-y-auto py-1">
          {error && shouldQueryBackendMethods && (
            <div className="mx-3 my-2 rounded-md border border-[#E5484D]/30 bg-[#E5484D]/10 px-3 py-2 text-[12px] text-[#F8B4B4]">
              {error}
            </div>
          )}

          {!isLoading && selectableItems.length === 0 && (
            <div className="py-10 text-center text-[12px] text-[#6E727B]">
              Nenhum resultado encontrado.
            </div>
          )}

          {/* Actions Section */}
          {visibleActions.length > 0 && (
            <div>
              <div className="px-4 pt-1.5 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                Ações rápidas
              </div>
              {visibleActions.map((action) => {
                const idx = indexByKey.get(`action:${action.id}`) ?? -1;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={action.id}
                    type="button"
                    data-palette-index={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => {
                      action.onRun();
                      onClose();
                    }}
                    className={`w-full min-h-[36px] px-4 py-1 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <Zap className="h-3.5 w-3.5 shrink-0 text-[#5E6AD2]" />
                      <span className="text-[12.5px] font-medium text-[#F7F8F8] truncate">
                        {action.label}
                      </span>
                      {action.badge && (
                        <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#A8AEF9] shrink-0">
                          {action.badge}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10.5px] text-[#6E727B] shrink-0">
                      {action.shortcut ?? action.group}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Saved Flows & Mesh Profiles Section */}
          {visibleFlows.length > 0 && (
            <div>
              <div className="px-4 pt-2 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                Fluxos & Perfis Mesh
              </div>
              {visibleFlows.map((flow) => {
                const idx = indexByKey.get(`flow:${flow.id}`) ?? -1;
                const isSelected = idx === selectedIndex;
                const Icon =
                  flow.kind === 'mesh-profile'
                    ? Layers
                    : flow.kind === 'repo-flow'
                      ? GitBranch
                      : Bookmark;
                return (
                  <button
                    key={flow.id}
                    type="button"
                    data-palette-index={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => {
                      flow.onRun();
                      onClose();
                    }}
                    className={`w-full min-h-[36px] px-4 py-1 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#2DD4BF]" />
                      <span className="text-[12.5px] font-medium text-[#F7F8F8] truncate">
                        {flow.label}
                      </span>
                      <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#5EEAD4] shrink-0">
                        {flow.badge}
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] text-[#6E727B] truncate max-w-[180px] shrink-0">
                      {flow.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* JPA / SQL Tables Section */}
          {visibleTables.length > 0 && (
            <div>
              <div className="px-4 pt-2 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                Tabelas JPA / SQL no fluxo
              </div>
              {visibleTables.map((table) => {
                const idx = indexByKey.get(`table:${table.tableName}`) ?? -1;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={table.tableName}
                    type="button"
                    data-palette-index={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => {
                      table.onRun();
                      onClose();
                    }}
                    className={`w-full min-h-[36px] px-4 py-1 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <Database className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                      <span className="font-mono text-[12px] font-medium text-[#F7F8F8] truncate">
                        {table.tableName}
                      </span>
                      {table.entityName && (
                        <span className="font-mono text-[11px] text-[#8A8F98] truncate">
                          ({table.entityName})
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10.5px] text-[#6EE7B7] shrink-0">
                      {table.operations.join(' · ')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Indexed Methods & HTTP Routes Section */}
          {visibleMethods.length > 0 && (
            <div>
              {(visibleActions.length > 0 ||
                visibleFlows.length > 0 ||
                visibleTables.length > 0) && (
                <div className="px-4 pt-2 pb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
                  Métodos & Rotas HTTP
                </div>
              )}
              {visibleMethods.map((method) => {
                const idx = indexByKey.get(`method:${method.id}`) ?? -1;
                const role = getTypeRoleMeta(method.typeKind, method.typeAnnotations);
                const epTag = !method.httpRoute
                  ? getEntryPointTag(method.entryPointKind, null)
                  : null;
                const isSelected = idx === selectedIndex;

                return (
                  <button
                    key={method.id}
                    type="button"
                    data-palette-index={idx}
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

                    <span className="font-mono text-[11px] text-[#5C6066] shrink-0 tabular-nums hidden sm:inline">
                      {shortenPackage(method.packageName)} · L{method.startLine}–{method.endLine}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Keyboard Shortcut Footer */}
        <div className="h-8 border-t border-white/[0.07] bg-[#101114] px-4 flex items-center justify-between font-mono text-[10.5px] text-[#5C6066] gap-2 overflow-hidden">
          <div className="flex items-center gap-3 truncate">
            <span>↑↓ Navegar</span>
            <span>↵ Executar</span>
            <span className="hidden sm:inline">&gt; Ações</span>
            <span className="hidden sm:inline">@ Fluxos</span>
            <span className="hidden sm:inline"># Tabelas</span>
          </div>
          <span className="shrink-0">Ctrl K</span>
        </div>
      </div>
    </div>
  );
}

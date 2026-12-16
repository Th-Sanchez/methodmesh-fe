export type PaletteTab = 'all' | 'methods' | 'entryPoints' | 'actions' | 'flows' | 'tables';

export interface PaletteActionItem {
  id: string;
  label: string;
  description?: string;
  keywords?: string[];
  group: 'Ferramentas' | 'Canvas' | 'Projeto';
  shortcut?: string;
  badge?: string;
  active?: boolean;
  disabled?: boolean;
  onRun: () => void;
}

export interface PaletteFlowItem {
  id: string;
  kind: 'repo-flow' | 'local-flow' | 'mesh-profile';
  label: string;
  subtitle: string;
  badge: string;
  onRun: () => void;
}

export interface PaletteTableItem {
  tableName: string;
  operations: ('READ' | 'WRITE')[];
  methodIds: string[];
  entityName?: string | null;
  onRun: () => void;
}

export interface ParsedPaletteQuery {
  mode: 'all' | 'actions' | 'flows' | 'tables' | 'routes';
  cleanQuery: string;
}

export function parsePaletteQuery(raw: string): ParsedPaletteQuery {
  const trimmed = raw.trim();
  if (trimmed.startsWith('>')) {
    return { mode: 'actions', cleanQuery: trimmed.slice(1).trim() };
  }
  if (trimmed.startsWith('@')) {
    return { mode: 'flows', cleanQuery: trimmed.slice(1).trim() };
  }
  if (trimmed.startsWith('#')) {
    return { mode: 'tables', cleanQuery: trimmed.slice(1).trim() };
  }
  if (trimmed.startsWith('/')) {
    return { mode: 'routes', cleanQuery: trimmed };
  }
  return { mode: 'all', cleanQuery: trimmed };
}

export function matchesPaletteTokens(searchable: string, query: string): boolean {
  const clean = query.trim().toLowerCase();
  if (!clean) {
    return true;
  }
  const tokens = clean.split(/\s+/).filter(Boolean);
  const hay = searchable.toLowerCase();
  return tokens.every((token) => hay.includes(token));
}

export function filterPaletteActions(
  actions: PaletteActionItem[],
  query: string,
): PaletteActionItem[] {
  return actions.filter((action) => {
    if (action.disabled) {
      return false;
    }
    const searchable = [
      action.label,
      action.description ?? '',
      action.group,
      action.badge ?? '',
      ...(action.keywords ?? []),
    ].join(' ');
    return matchesPaletteTokens(searchable, query);
  });
}

export function filterPaletteFlows(
  flows: PaletteFlowItem[],
  query: string,
): PaletteFlowItem[] {
  return flows.filter((flow) => {
    const searchable = `${flow.label} ${flow.subtitle} ${flow.badge} ${flow.kind}`;
    return matchesPaletteTokens(searchable, query);
  });
}

export function filterPaletteTables(
  tables: PaletteTableItem[],
  query: string,
): PaletteTableItem[] {
  return tables.filter((table) => {
    const searchable = `${table.tableName} ${table.entityName ?? ''} ${table.operations.join(' ')}`;
    return matchesPaletteTokens(searchable, query);
  });
}

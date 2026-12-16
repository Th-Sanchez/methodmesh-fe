export type NoteTone = 'neutral' | 'indigo' | 'amber';
export type GroupByMode = 'none' | 'module' | 'package';

export interface PersistedNode {
  id: string;
  position: { x: number; y: number };
}

export interface PersistedEdge {
  source: string;
  relativeLine: number;
  target: string;
  isStacktrace?: boolean;
  isAsyncEvent?: boolean;
  isCrossService?: boolean;
  isAsyncBoundary?: boolean;
}

export interface PersistedNote {
  id: string;
  text: string;
  tone: NoteTone;
  position: { x: number; y: number };
}

export interface CanvasSnapshot {
  nodes: PersistedNode[];
  edges: PersistedEdge[];
  collapsedNodeIds: string[];
  notes?: PersistedNote[];
  groupBy?: GroupByMode;
  updatedAt: string;
}

export interface SavedFlow {
  id: string;
  name: string;
  snapshot: CanvasSnapshot;
  createdAt: string;
  updatedAt: string;
}

const AUTOSAVE_PREFIX = 'methodmesh.canvas.autosave.v1::';
const FLOWS_PREFIX = 'methodmesh.canvas.flows.v1::';

function normalizeProjectKey(projectPath: string): string {
  return projectPath.trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

export function loadAutoSavedCanvas(projectPath: string): CanvasSnapshot | null {
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_PREFIX + normalizeProjectKey(projectPath));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CanvasSnapshot>;
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return null;
    }
    return {
      nodes: parsed.nodes,
      edges: parsed.edges,
      collapsedNodeIds: Array.isArray(parsed.collapsedNodeIds) ? parsed.collapsedNodeIds : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      groupBy:
        parsed.groupBy === 'module' || parsed.groupBy === 'package' ? parsed.groupBy : 'none',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveAutoSavedCanvas(projectPath: string, snapshot: CanvasSnapshot): void {
  try {
    const key = AUTOSAVE_PREFIX + normalizeProjectKey(projectPath);
    if (snapshot.nodes.length === 0 && (snapshot.notes?.length ?? 0) === 0) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedFlows(projectPath: string): SavedFlow[] {
  try {
    const raw = window.localStorage.getItem(FLOWS_PREFIX + normalizeProjectKey(projectPath));
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed as SavedFlow[];
  } catch {
    return [];
  }
}

function writeSavedFlows(projectPath: string, flows: SavedFlow[]): void {
  try {
    window.localStorage.setItem(
      FLOWS_PREFIX + normalizeProjectKey(projectPath),
      JSON.stringify(flows),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertSavedFlow(
  projectPath: string,
  name: string,
  snapshot: CanvasSnapshot,
  existingId?: string | null,
): { flows: SavedFlow[]; saved: SavedFlow } {
  const trimmedName = name.trim();
  const now = new Date().toISOString();
  const current = loadSavedFlows(projectPath);

  const matchById = existingId ? current.find((f) => f.id === existingId) : undefined;
  const matchByName =
    !matchById
      ? current.find((f) => f.name.toLowerCase() === trimmedName.toLowerCase())
      : undefined;
  const target = matchById ?? matchByName;

  let saved: SavedFlow;
  let next: SavedFlow[];

  if (target) {
    saved = {
      ...target,
      name: trimmedName,
      snapshot,
      updatedAt: now,
    };
    next = [saved, ...current.filter((f) => f.id !== target.id)];
  } else {
    const id = `flow-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    saved = {
      id,
      name: trimmedName,
      snapshot,
      createdAt: now,
      updatedAt: now,
    };
    next = [saved, ...current];
  }

  writeSavedFlows(projectPath, next);
  return { flows: next, saved };
}

export function deleteSavedFlow(projectPath: string, flowId: string): SavedFlow[] {
  const next = loadSavedFlows(projectPath).filter((f) => f.id !== flowId);
  writeSavedFlows(projectPath, next);
  return next;
}

export interface MeshProfile {
  id: string;
  name: string;
  projectPath: string;
  additionalProjectPaths: string[];
  updatedAt: string;
}

const STORAGE_KEY = 'methodmesh.meshProfiles.v1';
const MAX_PROFILES = 20;

function normalizePath(path: string): string {
  return path.trim().replace(/[\\/]+$/, '');
}

function normalizePathKey(path: string): string {
  return normalizePath(path).replace(/\\/g, '/').toLowerCase();
}

export function normalizeAdditionalPaths(paths: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of paths) {
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    const key = normalizePathKey(trimmed);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

export function getMeshProfiles(): MeshProfile[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is MeshProfile =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.projectPath === 'string' &&
        Array.isArray(item.additionalProjectPaths),
    );
  } catch {
    return [];
  }
}

function persistMeshProfiles(profiles: MeshProfile[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertMeshProfile(input: {
  id?: string | null;
  name: string;
  projectPath: string;
  additionalProjectPaths: string[];
}): { profiles: MeshProfile[]; saved: MeshProfile } {
  const trimmedName = input.name.trim();
  const trimmedPrimary = input.projectPath.trim();
  const primaryKey = normalizePathKey(trimmedPrimary);
  const additional = normalizeAdditionalPaths(input.additionalProjectPaths).filter(
    (p) => normalizePathKey(p) !== primaryKey,
  );

  const existing = getMeshProfiles();
  const now = new Date().toISOString();
  const targetId =
    input.id && existing.some((p) => p.id === input.id)
      ? input.id
      : `mesh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const saved: MeshProfile = {
    id: targetId,
    name: trimmedName || trimmedPrimary.split(/[\\/]/).pop() || 'Workspace Mesh',
    projectPath: trimmedPrimary,
    additionalProjectPaths: additional,
    updatedAt: now,
  };

  const next = [saved, ...existing.filter((p) => p.id !== targetId)].slice(0, MAX_PROFILES);
  persistMeshProfiles(next);
  return { profiles: next, saved };
}

export function deleteMeshProfile(id: string): MeshProfile[] {
  const next = getMeshProfiles().filter((p) => p.id !== id);
  persistMeshProfiles(next);
  return next;
}

export function findMatchingMeshProfile(
  profiles: MeshProfile[],
  projectPath: string | null | undefined,
  additionalProjectPaths: string[] | null | undefined,
): MeshProfile | null {
  if (!projectPath) {
    return null;
  }
  const targetPrimary = normalizePathKey(projectPath);
  const targetExtras = [...(additionalProjectPaths ?? [])]
    .map(normalizePathKey)
    .filter((k) => k.length > 0 && k !== targetPrimary)
    .sort();

  for (const profile of profiles) {
    if (normalizePathKey(profile.projectPath) !== targetPrimary) {
      continue;
    }
    const profileExtras = profile.additionalProjectPaths
      .map(normalizePathKey)
      .filter((k) => k.length > 0 && k !== targetPrimary)
      .sort();
    if (
      profileExtras.length === targetExtras.length &&
      profileExtras.every((val, idx) => val === targetExtras[idx])
    ) {
      return profile;
    }
  }
  return null;
}

export function getMeshProfileServiceCount(profile: Pick<MeshProfile, 'additionalProjectPaths'>): number {
  return 1 + profile.additionalProjectPaths.length;
}

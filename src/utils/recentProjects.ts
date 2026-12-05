const STORAGE_KEY = 'methodmesh.recentProjects.v1';
const MAX_RECENT_PROJECTS = 6;

export function getRecentProjects(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  } catch {
    return [];
  }
}

export function saveRecentProject(projectPath: string): string[] {
  const normalized = projectPath.trim();
  if (!normalized) {
    return getRecentProjects();
  }
  const existing = getRecentProjects().filter((item) => item.toLowerCase() !== normalized.toLowerCase());
  const next = [normalized, ...existing].slice(0, MAX_RECENT_PROJECTS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

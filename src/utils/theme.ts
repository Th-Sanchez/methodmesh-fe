export type ThemePreference = 'dark' | 'light' | 'auto';
export type ResolvedTheme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'methodmesh.theme';

declare global {
  interface Window {
    __methodMeshIdeTheme?: ResolvedTheme;
    __methodMeshSetTheme?: (theme: ResolvedTheme) => void;
  }
}

export function normalizeResolvedTheme(raw: unknown): ResolvedTheme | null {
  if (raw === 'light' || raw === 'dark') {
    return raw;
  }
  return null;
}

export function getUrlThemeOverride(search: string = typeof window !== 'undefined' ? window.location.search : ''): ResolvedTheme | null {
  try {
    const params = new URLSearchParams(search);
    return normalizeResolvedTheme(params.get('theme'));
  } catch {
    return null;
  }
}

export function getStoredThemePreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'auto') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }

  // When embedded inside an IDE (query ?theme=... or __methodMeshIdeTheme), default to auto-sync
  if (
    typeof window !== 'undefined' &&
    (getUrlThemeOverride(window.location.search) !== null || window.__methodMeshIdeTheme !== undefined)
  ) {
    return 'auto';
  }
  return 'dark';
}

export function saveThemePreference(pref: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Ignore storage access errors
  }
}

export function resolveTheme(
  preference: ThemePreference,
  ideTheme: ResolvedTheme | null | undefined,
  osPrefersDark: boolean,
  urlTheme?: ResolvedTheme | null,
): ResolvedTheme {
  if (preference === 'dark' || preference === 'light') {
    return preference;
  }
  if (ideTheme === 'light' || ideTheme === 'dark') {
    return ideTheme;
  }
  if (urlTheme === 'light' || urlTheme === 'dark') {
    return urlTheme;
  }
  return osPrefersDark ? 'dark' : 'light';
}

export function applyDocumentTheme(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.style.colorScheme = resolved;
}

export function cycleThemePreference(current: ThemePreference): ThemePreference {
  if (current === 'dark') {
    return 'light';
  }
  if (current === 'light') {
    return 'auto';
  }
  return 'dark';
}

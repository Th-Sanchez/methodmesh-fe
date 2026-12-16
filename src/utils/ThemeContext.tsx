import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  applyDocumentTheme,
  cycleThemePreference,
  getStoredThemePreference,
  getUrlThemeOverride,
  normalizeResolvedTheme,
  resolveTheme,
  saveThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from './theme';

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (pref: ThemePreference) => void;
  cyclePreference: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'dark',
  resolvedTheme: 'dark',
  setPreference: () => undefined,
  cyclePreference: () => undefined,
});

function readOsPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => getStoredThemePreference());
  const [ideTheme, setIdeTheme] = useState<ResolvedTheme | null>(() => {
    if (typeof window !== 'undefined') {
      return normalizeResolvedTheme(window.__methodMeshIdeTheme) ?? getUrlThemeOverride();
    }
    return null;
  });
  const [osPrefersDark, setOsPrefersDark] = useState<boolean>(() => readOsPrefersDark());

  const resolvedTheme = useMemo(
    () => resolveTheme(preference, ideTheme, osPrefersDark, getUrlThemeOverride()),
    [preference, ideTheme, osPrefersDark],
  );

  useEffect(() => {
    applyDocumentTheme(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setOsPrefersDark(event.matches);
    };
    mediaQuery?.addEventListener('change', handleMediaChange);

    // IntelliJ JCEF live theme bridge
    window.__methodMeshSetTheme = (nextTheme: ResolvedTheme) => {
      const normalized = normalizeResolvedTheme(nextTheme);
      if (normalized) {
        window.__methodMeshIdeTheme = normalized;
        setIdeTheme(normalized);
      }
    };

    // VS Code Webview live theme bridge
    const handleMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; theme?: unknown } | null;
      if (payload && payload.type === 'methodmesh:theme') {
        const normalized = normalizeResolvedTheme(payload.theme);
        if (normalized) {
          window.__methodMeshIdeTheme = normalized;
          setIdeTheme(normalized);
        }
      }
    };
    window.addEventListener('message', handleMessage);

    return () => {
      mediaQuery?.removeEventListener('change', handleMediaChange);
      delete window.__methodMeshSetTheme;
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    saveThemePreference(next);
  }, []);

  const cyclePreference = useCallback(() => {
    setPreferenceState((prev) => {
      const next = cycleThemePreference(prev);
      saveThemePreference(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ preference, resolvedTheme, setPreference, cyclePreference }),
    [preference, resolvedTheme, setPreference, cyclePreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

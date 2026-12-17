import { createHighlighterCore, type HighlighterCore, type ThemedToken } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import githubDarkDefault from '@shikijs/themes/github-dark-default';
import githubLightDefault from '@shikijs/themes/github-light-default';

const DARK_THEME_NAME = 'github-dark-default';
const LIGHT_THEME_NAME = 'github-light-default';

export type SupportedSourceLang = 'java' | 'kotlin' | 'typescript' | 'tsx';
export type ShikiThemeMode = 'dark' | 'light';

let highlighterPromise: Promise<HighlighterCore> | null = null;
const loadedLangs = new Set<SupportedSourceLang>();
const tokenCache = new Map<string, ThemedToken[][]>();

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [githubDarkDefault, githubLightDefault],
      langs: [],
      engine: createJavaScriptRegexEngine(),
    });
  }
  return highlighterPromise;
}

async function ensureLanguageLoaded(
  highlighter: HighlighterCore,
  lang: SupportedSourceLang,
): Promise<void> {
  if (loadedLangs.has(lang)) {
    return;
  }
  if (lang === 'kotlin') {
    const mod = await import('@shikijs/langs/kotlin');
    await highlighter.loadLanguage(mod.default);
  } else if (lang === 'tsx') {
    const mod = await import('@shikijs/langs/tsx');
    await highlighter.loadLanguage(mod.default);
  } else if (lang === 'typescript') {
    const mod = await import('@shikijs/langs/typescript');
    await highlighter.loadLanguage(mod.default);
  } else {
    const mod = await import('@shikijs/langs/java');
    await highlighter.loadLanguage(mod.default);
  }
  loadedLangs.add(lang);
}

export function detectSourceLanguage(filePath?: string | null): SupportedSourceLang {
  const lower = filePath ? filePath.toLowerCase() : '';
  if (lower.endsWith('.kt')) {
    return 'kotlin';
  }
  if (lower.endsWith('.tsx') || lower.endsWith('.jsx')) {
    return 'tsx';
  }
  if (
    lower.endsWith('.ts') ||
    lower.endsWith('.mts') ||
    lower.endsWith('.cts') ||
    lower.endsWith('.js') ||
    lower.endsWith('.mjs')
  ) {
    return 'typescript';
  }
  return 'java';
}

export async function tokenizeSource(
  sourceCode: string,
  filePath?: string | null,
  themeMode: ShikiThemeMode = 'dark',
): Promise<ThemedToken[][]> {
  const lang = detectSourceLanguage(filePath);
  const shikiTheme = themeMode === 'light' ? LIGHT_THEME_NAME : DARK_THEME_NAME;
  const cacheKey = `${themeMode}::${lang}::${sourceCode}`;
  const cached = tokenCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const highlighter = await getHighlighter();
  await ensureLanguageLoaded(highlighter, lang);
  const { tokens } = highlighter.codeToTokens(sourceCode, {
    lang,
    theme: shikiTheme,
  });

  if (tokenCache.size > 400) {
    tokenCache.clear();
  }
  tokenCache.set(cacheKey, tokens);
  return tokens;
}

export function tokenizeJavaSource(
  sourceCode: string,
  themeMode: ShikiThemeMode = 'dark',
): Promise<ThemedToken[][]> {
  return tokenizeSource(sourceCode, 'File.java', themeMode);
}

import { createHighlighterCore, type HighlighterCore, type ThemedToken } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import javaLang from '@shikijs/langs/java';
import kotlinLang from '@shikijs/langs/kotlin';
import githubDarkDefault from '@shikijs/themes/github-dark-default';

const THEME_NAME = 'github-dark-default';

export type SupportedSourceLang = 'java' | 'kotlin';

let highlighterPromise: Promise<HighlighterCore> | null = null;
const tokenCache = new Map<string, ThemedToken[][]>();

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [githubDarkDefault],
      langs: [javaLang, kotlinLang],
      engine: createJavaScriptRegexEngine(),
    });
  }
  return highlighterPromise;
}

export function detectSourceLanguage(filePath?: string | null): SupportedSourceLang {
  if (filePath && filePath.toLowerCase().endsWith('.kt')) {
    return 'kotlin';
  }
  return 'java';
}

export async function tokenizeSource(
  sourceCode: string,
  filePath?: string | null,
): Promise<ThemedToken[][]> {
  const lang = detectSourceLanguage(filePath);
  const cacheKey = `${lang}::${sourceCode}`;
  const cached = tokenCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const highlighter = await getHighlighter();
  const { tokens } = highlighter.codeToTokens(sourceCode, {
    lang,
    theme: THEME_NAME,
  });

  if (tokenCache.size > 400) {
    tokenCache.clear();
  }
  tokenCache.set(cacheKey, tokens);
  return tokens;
}

export function tokenizeJavaSource(sourceCode: string): Promise<ThemedToken[][]> {
  return tokenizeSource(sourceCode, 'File.java');
}

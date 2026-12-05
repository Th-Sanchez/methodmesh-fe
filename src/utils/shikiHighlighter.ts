import { createHighlighterCore, type HighlighterCore, type ThemedToken } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import javaLang from '@shikijs/langs/java';
import githubDarkDefault from '@shikijs/themes/github-dark-default';

const THEME_NAME = 'github-dark-default';
const LANG_NAME = 'java';

let highlighterPromise: Promise<HighlighterCore> | null = null;
const tokenCache = new Map<string, ThemedToken[][]>();

function getJavaHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [githubDarkDefault],
      langs: [javaLang],
      engine: createJavaScriptRegexEngine(),
    });
  }
  return highlighterPromise;
}

export async function tokenizeJavaSource(sourceCode: string): Promise<ThemedToken[][]> {
  const cached = tokenCache.get(sourceCode);
  if (cached) {
    return cached;
  }

  const highlighter = await getJavaHighlighter();
  const { tokens } = highlighter.codeToTokens(sourceCode, {
    lang: LANG_NAME,
    theme: THEME_NAME,
  });

  if (tokenCache.size > 400) {
    tokenCache.clear();
  }
  tokenCache.set(sourceCode, tokens);
  return tokens;
}

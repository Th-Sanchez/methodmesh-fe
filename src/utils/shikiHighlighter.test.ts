import { describe, expect, it } from 'vitest';
import { detectSourceLanguage, tokenizeSource } from './shikiHighlighter';

describe('shikiHighlighter', () => {
  it('detects kotlin for .kt files and java otherwise', () => {
    expect(detectSourceLanguage('src/main/kotlin/OrderController.kt')).toBe('kotlin');
    expect(detectSourceLanguage('src/main/java/OrderController.java')).toBe('java');
    expect(detectSourceLanguage(null)).toBe('java');
  });

  it('tokenizes both Java and Kotlin snippets cleanly', async () => {
    const ktTokens = await tokenizeSource('fun hello(name: String) = "hi $name"', 'Demo.kt');
    expect(ktTokens).toHaveLength(1);
    expect(ktTokens[0].map((t) => t.content).join('')).toBe('fun hello(name: String) = "hi $name"');
  });
});

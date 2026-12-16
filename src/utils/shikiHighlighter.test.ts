import { describe, expect, it } from 'vitest';
import { detectSourceLanguage, tokenizeSource } from './shikiHighlighter';

describe('shikiHighlighter', () => {
  it('detects kotlin for .kt files and java otherwise', () => {
    expect(detectSourceLanguage('src/main/kotlin/OrderController.kt')).toBe('kotlin');
    expect(detectSourceLanguage('src/main/java/OrderController.java')).toBe('java');
    expect(detectSourceLanguage(null)).toBe('java');
  });

  it('tokenizes both Java and Kotlin snippets in dark and light themes cleanly', async () => {
    const ktTokens = await tokenizeSource('fun hello(name: String) = "hi $name"', 'Demo.kt', 'dark');
    expect(ktTokens).toHaveLength(1);
    expect(ktTokens[0].map((t) => t.content).join('')).toBe('fun hello(name: String) = "hi $name"');

    const javaDark = await tokenizeSource('public class Demo {}', 'Demo.java', 'dark');
    const javaLight = await tokenizeSource('public class Demo {}', 'Demo.java', 'light');
    expect(javaLight).toHaveLength(1);
    expect(javaDark[0].map((t) => t.color)).not.toEqual(javaLight[0].map((t) => t.color));
  });
});

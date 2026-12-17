import { describe, expect, it } from 'vitest';
import { detectSourceLanguage, tokenizeSource } from './shikiHighlighter';

describe('shikiHighlighter', () => {
  it('detects kotlin, typescript, tsx, and java files', () => {
    expect(detectSourceLanguage('src/main/kotlin/OrderController.kt')).toBe('kotlin');
    expect(detectSourceLanguage('src/bff/orders.controller.ts')).toBe('typescript');
    expect(detectSourceLanguage('src/web/CheckoutPage.tsx')).toBe('tsx');
    expect(detectSourceLanguage('src/main/java/OrderController.java')).toBe('java');
    expect(detectSourceLanguage(null)).toBe('java');
  });

  it('tokenizes Java, Kotlin, TypeScript, and TSX snippets in dark and light themes cleanly', async () => {
    const ktTokens = await tokenizeSource('fun hello(name: String) = "hi $name"', 'Demo.kt', 'dark');
    expect(ktTokens).toHaveLength(1);
    expect(ktTokens[0].map((t) => t.content).join('')).toBe('fun hello(name: String) = "hi $name"');

    const tsTokens = await tokenizeSource('export const fetchOrder = (id: string) => fetch(id);', 'orders.ts', 'dark');
    expect(tsTokens).toHaveLength(1);
    expect(tsTokens[0].map((t) => t.content).join('')).toContain('fetchOrder');

    const tsxTokens = await tokenizeSource('export function Btn() { return <button>Ok</button>; }', 'Btn.tsx', 'light');
    expect(tsxTokens).toHaveLength(1);

    const javaDark = await tokenizeSource('public class Demo {}', 'Demo.java', 'dark');
    const javaLight = await tokenizeSource('public class Demo {}', 'Demo.java', 'light');
    expect(javaLight).toHaveLength(1);
    expect(javaDark[0].map((t) => t.color)).not.toEqual(javaLight[0].map((t) => t.color));
  });
});

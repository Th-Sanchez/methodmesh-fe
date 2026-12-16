import { describe, expect, it } from 'vitest';
import { cycleThemePreference, getUrlThemeOverride, resolveTheme } from './theme';

describe('theme utilities', () => {
  it('resolves explicit preferences directly', () => {
    expect(resolveTheme('dark', 'light', false, 'light')).toBe('dark');
    expect(resolveTheme('light', 'dark', true, 'dark')).toBe('light');
  });

  it('resolves auto preference from IDE theme, then URL override, then OS preference', () => {
    expect(resolveTheme('auto', 'light', true, 'dark')).toBe('light');
    expect(resolveTheme('auto', null, true, 'light')).toBe('light');
    expect(resolveTheme('auto', null, true, null)).toBe('dark');
    expect(resolveTheme('auto', null, false, null)).toBe('light');
  });

  it('cycles dark -> light -> auto -> dark and parses URL theme override', () => {
    expect(cycleThemePreference('dark')).toBe('light');
    expect(cycleThemePreference('light')).toBe('auto');
    expect(cycleThemePreference('auto')).toBe('dark');
    expect(getUrlThemeOverride('?openFile=A.java&theme=light')).toBe('light');
    expect(getUrlThemeOverride('?theme=invalid')).toBeNull();
  });
});

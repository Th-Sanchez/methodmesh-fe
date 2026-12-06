import { describe, expect, it } from 'vitest';
import { buildIdeFileUrl } from './ideLinks';

describe('buildIdeFileUrl', () => {
  it('builds IntelliJ idea:// URL normalizing Windows backslashes and clamping line >= 1', () => {
    const url = buildIdeFileUrl(
      'idea',
      'C:\\Users\\dev\\my-app\\',
      'src\\main\\java\\App.java',
      0,
    );
    expect(url).toBe(
      `idea://open?file=${encodeURIComponent('C:/Users/dev/my-app/src/main/java/App.java')}&line=1`,
    );
  });

  it('builds VS Code vscode:// URL with leading slash for Windows paths and no duplicate slash for POSIX paths', () => {
    const winUrl = buildIdeFileUrl(
      'vscode',
      'C:\\repo\\app',
      'src/main/java/Main.java',
      42,
    );
    expect(winUrl).toBe('vscode://file/C:/repo/app/src/main/java/Main.java:42');

    const unixUrl = buildIdeFileUrl(
      'vscode',
      '/home/dev/app/',
      '/src/main/java/Main.java',
      12,
    );
    expect(unixUrl).toBe('vscode://file/home/dev/app/src/main/java/Main.java:12');
  });
});

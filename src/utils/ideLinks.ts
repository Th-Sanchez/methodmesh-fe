export type IdePreference = 'idea' | 'vscode';

const IDE_PREFERENCE_KEY = 'methodmesh.idePreference';

export function getIdePreference(): IdePreference {
  try {
    const saved = window.localStorage.getItem(IDE_PREFERENCE_KEY);
    if (saved === 'vscode' || saved === 'idea') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'idea';
}

export function saveIdePreference(ide: IdePreference): void {
  try {
    window.localStorage.setItem(IDE_PREFERENCE_KEY, ide);
  } catch {
    // Ignore storage errors
  }
}

export function buildIdeFileUrl(
  ide: IdePreference,
  projectPath: string,
  relativeFilePath: string,
  line: number,
): string {
  const normalizedBase = projectPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const normalizedRel = relativeFilePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const fullPath = `${normalizedBase}/${normalizedRel}`;
  const safeLine = Math.max(1, line);

  if (ide === 'vscode') {
    const pathPrefix = fullPath.startsWith('/') ? '' : '/';
    return `vscode://file${pathPrefix}${encodeURI(fullPath)}:${safeLine}`;
  }

  return `idea://open?file=${encodeURIComponent(fullPath)}&line=${safeLine}`;
}

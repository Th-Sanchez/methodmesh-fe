import type { TypeKind } from '../types/api';

export interface TypeRoleMeta {
  label: string;
  dotColor: string;
  minimapColor: string;
}

export function getTypeRoleMeta(typeKind: TypeKind, typeAnnotations: string[]): TypeRoleMeta {
  if (typeAnnotations.includes('RestController') || typeAnnotations.includes('Controller')) {
    return {
      label: 'Controller',
      dotColor: '#46A758',
      minimapColor: '#46A758',
    };
  }
  if (typeAnnotations.includes('Service')) {
    return {
      label: 'Service',
      dotColor: '#5E6AD2',
      minimapColor: '#5E6AD2',
    };
  }
  if (typeAnnotations.includes('Repository') || typeKind === 'INTERFACE') {
    return {
      label: typeAnnotations.includes('Repository') ? 'Repository' : 'Interface',
      dotColor: '#E5A93B',
      minimapColor: '#E5A93B',
    };
  }
  if (typeAnnotations.includes('Component')) {
    return {
      label: 'Component',
      dotColor: '#8B90F7',
      minimapColor: '#8B90F7',
    };
  }
  if (typeKind === 'RECORD') {
    return {
      label: 'Record',
      dotColor: '#8A8F98',
      minimapColor: '#6E727B',
    };
  }
  if (typeKind === 'ENUM') {
    return {
      label: 'Enum',
      dotColor: '#D08770',
      minimapColor: '#D08770',
    };
  }
  return {
    label: 'Class',
    dotColor: '#8A8F98',
    minimapColor: '#52555E',
  };
}

export function splitHttpRoute(httpRoute: string | null): { verb: string; path: string } | null {
  if (!httpRoute) {
    return null;
  }
  const idx = httpRoute.indexOf(' ');
  if (idx === -1) {
    return { verb: 'REQ', path: httpRoute };
  }
  const verb = httpRoute.slice(0, idx).toUpperCase();
  const path = httpRoute.slice(idx + 1).trim();
  return { verb: verb === 'DELETE' ? 'DEL' : verb, path };
}

export function shortenPackage(packageName: string): string {
  if (!packageName) {
    return '(default)';
  }
  const parts = packageName.split('.');
  if (parts.length <= 2) {
    return packageName;
  }
  return parts.slice(-2).join('.');
}

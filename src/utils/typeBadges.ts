import type { TypeKind } from '../types/api';

export interface TypeRoleBadge {
  label: string;
  className: string;
}

export function getTypeRoleBadge(typeKind: TypeKind, typeAnnotations: string[]): TypeRoleBadge {
  if (typeAnnotations.includes('RestController') || typeAnnotations.includes('Controller')) {
    return {
      label: 'Controller',
      className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    };
  }
  if (typeAnnotations.includes('Service')) {
    return {
      label: 'Service',
      className: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    };
  }
  if (typeAnnotations.includes('Repository')) {
    return {
      label: 'Repository',
      className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    };
  }
  if (typeAnnotations.includes('Component')) {
    return {
      label: 'Component',
      className: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    };
  }
  if (typeKind === 'INTERFACE') {
    return {
      label: 'Interface',
      className: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    };
  }
  if (typeKind === 'RECORD') {
    return {
      label: 'Record',
      className: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    };
  }
  if (typeKind === 'ENUM') {
    return {
      label: 'Enum',
      className: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    };
  }
  return {
    label: 'Class',
    className: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
  };
}

import type { EntryPointKind, TypeKind } from '../types/api';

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
  if (typeAnnotations.includes('FeignClient')) {
    return {
      label: 'Feign Client',
      dotColor: '#D08770',
      minimapColor: '#D08770',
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

export function getEntryPointTag(
  kind: EntryPointKind | undefined,
  httpRoute: string | null,
): { label: string; color: string } | null {
  const route = splitHttpRoute(httpRoute);
  if (route) {
    return { label: route.verb, color: '#6E727B' };
  }
  switch (kind) {
    case 'EVENT':
      return { label: 'EVT', color: '#9D7CD8' };
    case 'SCHEDULED':
      return { label: 'CRON', color: '#E5A93B' };
    case 'KAFKA':
      return { label: 'KFK', color: '#46A758' };
    case 'RABBIT':
      return { label: 'AMQP', color: '#D08770' };
    case 'SQS':
      return { label: 'SQS', color: '#F59E0B' };
    case 'GRAPHQL':
      return { label: 'GQL', color: '#E10098' };
    case 'GRPC':
      return { label: 'gRPC', color: '#06B6D4' };
    case 'MAIN':
      return { label: 'MAIN', color: '#5E6AD2' };
    case 'TEST':
      return { label: 'TEST', color: '#38BDF8' };
    default:
      return null;
  }
}

export function getEffectBadgeClasses(badge: string): string {
  if (badge.startsWith('@Transactional')) {
    return 'border-[#5E6AD2]/35 bg-[#5E6AD2]/10 text-[#A8AEF9]';
  }
  if (badge === '@Async' || badge.includes('EventListener') || badge === '@ModuleListener') {
    return 'border-[#9D7CD8]/35 bg-[#9D7CD8]/10 text-[#C4AEF2]';
  }
  if (badge === '@Query' || badge.startsWith('@Query(') || badge === '@Modifying') {
    return 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#7DD3FC]';
  }
  if (badge.startsWith('@FeignClient') || badge === '@HttpExchange' || badge.startsWith('HTTP:')) {
    return 'border-[#D08770]/40 bg-[#D08770]/12 text-[#F0B49E]';
  }
  if (badge === '@AOP') {
    return 'border-[#A855F7]/35 bg-[#A855F7]/15 text-[#D8B4FE]';
  }
  if (badge === '@Mapper') {
    return 'border-[#2DD4BF]/35 bg-[#2DD4BF]/12 text-[#5EEAD4]';
  }
  if (badge === '@SqsListener') {
    return 'border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#FBBF24]';
  }
  if (
    badge === '@QueryMapping' ||
    badge === '@MutationMapping' ||
    badge === '@SchemaMapping' ||
    badge === '@SubscriptionMapping'
  ) {
    return 'border-[#E10098]/35 bg-[#E10098]/12 text-[#F472B6]';
  }
  if (badge === '@gRPC') {
    return 'border-[#06B6D4]/35 bg-[#06B6D4]/12 text-[#22D3EE]';
  }
  if (
    badge === 'TypeScript' ||
    badge === 'TSX' ||
    badge === 'NestJS' ||
    badge === 'Express' ||
    badge === 'Fastify'
  ) {
    return 'border-[#3178C6]/40 bg-[#3178C6]/15 text-[#60A5FA]';
  }
  if (
    badge.startsWith('@PreAuthorize') ||
    badge.startsWith('@PostAuthorize') ||
    badge === '@Secured' ||
    badge === '@RolesAllowed' ||
    badge === '@PermitAll' ||
    badge === '@DenyAll'
  ) {
    return 'border-[#E5A93B]/35 bg-[#E5A93B]/10 text-[#EBC275]';
  }
  if (badge.startsWith('@Cache') || badge === '@Retryable' || badge === '@Test') {
    return 'border-[#46A758]/35 bg-[#46A758]/10 text-[#7AD08A]';
  }
  return 'border-white/[0.1] bg-white/[0.04] text-[#A1A6B0]';
}

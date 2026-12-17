import type { GroupByMode } from '../utils/canvasStorage';
import { estimateNodeDimensions } from './layout';
import type { GroupFlowNode, MethodFlowNode } from './types';

const GROUP_ACCENTS = [
  '#5E6AD2',
  '#46A758',
  '#E5A93B',
  '#9D7CD8',
  '#38BDF8',
  '#D08770',
];

function extractModuleName(node: MethodFlowNode, commonPackagePrefix: string): string {
  const normalizedPath = node.data.method.filePath.replace(/\\/g, '/');
  const srcIdx = normalizedPath.indexOf('/src/');
  if (srcIdx > 0) {
    return normalizedPath.slice(0, srcIdx);
  }

  const pkg = node.data.method.packageName || '';
  if (!pkg) {
    return 'root';
  }
  if (commonPackagePrefix && pkg.startsWith(commonPackagePrefix + '.')) {
    const rest = pkg.slice(commonPackagePrefix.length + 1);
    const firstSeg = rest.split('.')[0];
    if (firstSeg) {
      return firstSeg;
    }
  }
  const parts = pkg.split('.');
  return parts.length >= 3 ? parts[2] : parts[parts.length - 1];
}

export function findCommonPackagePrefix(nodes: MethodFlowNode[]): string {
  const pkgs = nodes
    .map((n) => n.data.method.packageName)
    .filter((p) => Boolean(p))
    .map((p) => p.split('.'));
  if (pkgs.length === 0) {
    return '';
  }
  const first = pkgs[0];
  let prefixLen = first.length;
  for (let i = 1; i < pkgs.length; i++) {
    const curr = pkgs[i];
    prefixLen = Math.min(prefixLen, curr.length);
    for (let j = 0; j < prefixLen; j++) {
      if (curr[j] !== first[j]) {
        prefixLen = j;
        break;
      }
    }
  }
  // Keep at most 2-3 segments so modulith top-level feature package becomes the module name
  if (prefixLen >= 2 && pkgs.every((p) => p.length > prefixLen)) {
    return first.slice(0, prefixLen).join('.');
  }
  if (first.length >= 3) {
    return first.slice(0, 2).join('.');
  }
  return '';
}

export function extractGroupKey(
  node: MethodFlowNode,
  groupBy: GroupByMode,
  commonPrefix: string,
): string {
  return groupBy === 'module'
    ? extractModuleName(node, commonPrefix)
    : node.data.method.packageName || '(default)';
}

export interface BuildGroupBackdropOptions {
  collapsedGroupIds?: Set<string>;
  onToggleCollapse?: (groupId: string) => void;
  spotlightGroupIds?: Set<string> | null;
}

export function buildGroupBackdropNodes(
  methodNodes: MethodFlowNode[],
  groupBy: GroupByMode,
  options: BuildGroupBackdropOptions = {},
): GroupFlowNode[] {
  if (groupBy === 'none' || methodNodes.length === 0) {
    return [];
  }

  const { collapsedGroupIds, onToggleCollapse, spotlightGroupIds } = options;
  const commonPrefix = groupBy === 'module' ? findCommonPackagePrefix(methodNodes) : '';
  const groups = new Map<string, MethodFlowNode[]>();

  for (const node of methodNodes) {
    const key = extractGroupKey(node, groupBy, commonPrefix);
    const list = groups.get(key);
    if (list) {
      list.push(node);
    } else {
      groups.set(key, [node]);
    }
  }

  const PAD_X = 28;
  const PAD_TOP = 46;
  const PAD_BOTTOM = 26;
  const COLLAPSED_WIDTH = 284;
  const COLLAPSED_HEIGHT = 82;

  const result: GroupFlowNode[] = [];
  let idx = 0;

  for (const [label, members] of groups.entries()) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const member of members) {
      const fallback = estimateNodeDimensions(member.data.method, member.data.isCollapsed);
      const w = member.measured?.width ?? fallback.width;
      const h = member.measured?.height ?? fallback.height;
      minX = Math.min(minX, member.position.x);
      minY = Math.min(minY, member.position.y);
      maxX = Math.max(maxX, member.position.x + w);
      maxY = Math.max(maxY, member.position.y + h);
    }

    const groupId = `__group__::${groupBy}::${label}`;
    const isCollapsed = Boolean(collapsedGroupIds?.has(groupId));
    const isDimmed = Boolean(spotlightGroupIds && !spotlightGroupIds.has(groupId));

    const width = isCollapsed ? COLLAPSED_WIDTH : Math.round(maxX - minX + PAD_X * 2);
    const height = isCollapsed ? COLLAPSED_HEIGHT : Math.round(maxY - minY + PAD_TOP + PAD_BOTTOM);
    const posX = isCollapsed ? Math.round(minX) : Math.round(minX - PAD_X);
    const posY = isCollapsed ? Math.round(minY) : Math.round(minY - PAD_TOP);

    result.push({
      id: groupId,
      type: 'groupBackdrop',
      position: { x: posX, y: posY },
      draggable: false,
      selectable: isCollapsed,
      connectable: false,
      focusable: isCollapsed,
      zIndex: isCollapsed ? 5 : -10,
      style: {
        width,
        height,
        pointerEvents: isCollapsed ? 'auto' : 'none',
      },
      data: {
        label,
        kind: groupBy,
        count: members.length,
        width,
        height,
        accentColor: GROUP_ACCENTS[idx % GROUP_ACCENTS.length],
        isCollapsed,
        hiddenCount: isCollapsed ? members.length : 0,
        isDimmed,
        onToggleCollapse,
      },
    });
    idx++;
  }

  return result;
}

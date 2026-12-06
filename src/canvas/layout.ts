import type { MethodDetailResponse } from '../types/api';
import type { MethodFlowEdge, MethodFlowNode } from './types';

const HORIZONTAL_GAP = 110;
const VERTICAL_GAP = 36;
const COLLISION_PADDING = 20;
const HEADER_HEIGHT = 68;
const COLLAPSED_HEIGHT = 98;
const LINE_HEIGHT = 22;
const BODY_PADDING = 20;

export interface BoxDimensions {
  width: number;
  height: number;
}

export function estimateNodeDimensions(
  method: MethodDetailResponse,
  isCollapsed = false,
): BoxDimensions {
  const lines = method.sourceCode.split('\n');
  const maxChars = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const headerChars = method.className.length + method.signature.length + 22;
  const effectiveChars = isCollapsed ? headerChars : Math.max(maxChars, headerChars);

  const width = Math.min(820, Math.max(460, Math.round(effectiveChars * 7.6 + 84)));
  const height = isCollapsed
    ? COLLAPSED_HEIGHT
    : HEADER_HEIGHT + lines.length * LINE_HEIGHT + BODY_PADDING;
  return { width, height };
}

function getNodeBox(node: MethodFlowNode): { x: number; y: number; width: number; height: number } {
  const fallback = estimateNodeDimensions(node.data.method, node.data.isCollapsed);
  const width = node.measured?.width ?? fallback.width;
  const height = node.measured?.height ?? fallback.height;
  return {
    x: node.position.x,
    y: node.position.y,
    width,
    height,
  };
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return !(
    a.x + a.width + COLLISION_PADDING <= b.x ||
    b.x + b.width + COLLISION_PADDING <= a.x ||
    a.y + a.height + COLLISION_PADDING <= b.y ||
    b.y + b.height + COLLISION_PADDING <= a.y
  );
}

export function computeRootNodePosition(existingNodes: MethodFlowNode[]): { x: number; y: number } {
  if (existingNodes.length === 0) {
    return { x: 80, y: 80 };
  }

  let maxBottom = 80;
  for (const node of existingNodes) {
    const box = getNodeBox(node);
    maxBottom = Math.max(maxBottom, box.y + box.height);
  }
  return { x: 80, y: maxBottom + VERTICAL_GAP + 24 };
}

export function computeChildNodePosition(
  parentNode: MethodFlowNode,
  relativeLine: number,
  targetMethod: MethodDetailResponse,
  existingNodes: MethodFlowNode[],
): { x: number; y: number } {
  const parentBox = getNodeBox(parentNode);
  const childSize = estimateNodeDimensions(targetMethod, false);

  const x = Math.round(parentBox.x + parentBox.width + HORIZONTAL_GAP);
  let y = Math.round(parentBox.y + Math.max(0, relativeLine - 1) * 14);

  const existingBoxes = existingNodes.map(getNodeBox);

  for (let guard = 0; guard < 100; guard++) {
    const candidate = { x, y, width: childSize.width, height: childSize.height };
    const collider = existingBoxes.find((box) => overlaps(candidate, box));
    if (!collider) {
      break;
    }
    y = Math.round(collider.y + collider.height + VERTICAL_GAP);
  }

  return { x, y };
}

export function computeCallerNodePosition(
  targetNode: MethodFlowNode,
  callerMethod: MethodDetailResponse,
  existingNodes: MethodFlowNode[],
): { x: number; y: number } {
  const targetBox = getNodeBox(targetNode);
  const callerSize = estimateNodeDimensions(callerMethod, false);

  const x = Math.round(targetBox.x - HORIZONTAL_GAP - callerSize.width);
  let y = Math.round(targetBox.y);

  const existingBoxes = existingNodes.map(getNodeBox);

  for (let guard = 0; guard < 100; guard++) {
    const candidate = { x, y, width: callerSize.width, height: callerSize.height };
    const collider = existingBoxes.find((box) => overlaps(candidate, box));
    if (!collider) {
      break;
    }
    y = Math.round(collider.y + collider.height + VERTICAL_GAP);
  }

  return { x, y };
}

/**
 * Computes a clean left-to-right layered layout based on call depth,
 * safely handling disconnected roots and cyclic graphs.
 */
export function autoLayoutGraph(
  nodes: MethodFlowNode[],
  edges: MethodFlowEdge[],
): MethodFlowNode[] {
  if (nodes.length === 0) {
    return nodes;
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const outgoing = new Map<string, string[]>();
  const incomingCount = new Map<string, number>();

  for (const node of nodes) {
    outgoing.set(node.id, []);
    incomingCount.set(node.id, 0);
  }

  for (const edge of edges) {
    if (edge.source === edge.target) {
      continue;
    }
    if (nodeMap.has(edge.source) && nodeMap.has(edge.target)) {
      outgoing.get(edge.source)!.push(edge.target);
      incomingCount.set(edge.target, (incomingCount.get(edge.target) ?? 0) + 1);
    }
  }

  const layerByNode = new Map<string, number>();
  const roots = nodes
    .filter((n) => (incomingCount.get(n.id) ?? 0) === 0)
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);

  const queue: string[] = [];
  if (roots.length > 0) {
    for (const root of roots) {
      layerByNode.set(root.id, 0);
      queue.push(root.id);
    }
  } else {
    // All nodes are part of a cycle: pick the leftmost node as layer 0
    const leftmost = [...nodes].sort((a, b) => a.position.x - b.position.x)[0];
    layerByNode.set(leftmost.id, 0);
    queue.push(leftmost.id);
  }

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const currentLayer = layerByNode.get(currentId) ?? 0;
    for (const nextId of outgoing.get(currentId) ?? []) {
      if (!layerByNode.has(nextId)) {
        layerByNode.set(nextId, currentLayer + 1);
        queue.push(nextId);
      }
    }
  }

  // Handle any disconnected cyclic component not yet assigned
  for (const node of nodes) {
    if (!layerByNode.has(node.id)) {
      layerByNode.set(node.id, 0);
    }
  }

  // Group nodes by layer
  const layers = new Map<number, MethodFlowNode[]>();
  for (const node of nodes) {
    const layer = layerByNode.get(node.id) ?? 0;
    const list = layers.get(layer) ?? [];
    list.push(node);
    layers.set(layer, list);
  }

  const sortedLayerIndices = [...layers.keys()].sort((a, b) => a - b);
  const nextPositions = new Map<string, { x: number; y: number }>();

  let currentX = 80;
  for (const layerIdx of sortedLayerIndices) {
    const layerNodes = layers.get(layerIdx)!;
    // Order nodes in this layer by their parent's Y (or their current Y) to minimize edge crossings
    layerNodes.sort((a, b) => a.position.y - b.position.y);

    let currentY = 80;
    let maxColWidth = 460;

    for (const node of layerNodes) {
      const box = getNodeBox(node);
      nextPositions.set(node.id, { x: Math.round(currentX), y: Math.round(currentY) });
      currentY += box.height + VERTICAL_GAP;
      maxColWidth = Math.max(maxColWidth, box.width);
    }

    currentX += maxColWidth + HORIZONTAL_GAP;
  }

  return nodes.map((node) => ({
    ...node,
    position: nextPositions.get(node.id) ?? node.position,
  }));
}

/**
 * Collects the IDs of all descendants exclusively reachable from rootMethodId's
 * outgoing edges (leaving shared nodes that still have an external parent intact).
 */
export function collectExclusiveDescendantIds(
  rootMethodId: string,
  edges: MethodFlowEdge[],
): Set<string> {
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();

  for (const edge of edges) {
    if (edge.source === edge.target) {
      continue;
    }
    if (!outgoing.has(edge.source)) {
      outgoing.set(edge.source, new Set());
    }
    outgoing.get(edge.source)!.add(edge.target);

    if (!incoming.has(edge.target)) {
      incoming.set(edge.target, new Set());
    }
    incoming.get(edge.target)!.add(edge.source);
  }

  const reachable = new Set<string>();
  const queue = [...(outgoing.get(rootMethodId) ?? [])];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === rootMethodId || reachable.has(current)) {
      continue;
    }
    reachable.add(current);
    for (const next of outgoing.get(current) ?? []) {
      if (!reachable.has(next)) {
        queue.push(next);
      }
    }
  }

  // Iteratively prune any reachable node that has a surviving parent outside {rootMethodId} U reachable
  const toRemove = new Set(reachable);
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of [...toRemove]) {
      const parents = incoming.get(id) ?? new Set();
      const hasExternalParent = [...parents].some(
        (parent) => parent !== rootMethodId && !toRemove.has(parent),
      );
      if (hasExternalParent) {
        toRemove.delete(id);
        changed = true;
      }
    }
  }

  return toRemove;
}

/**
 * Collects focusNodeId plus all its transitive ancestors and descendants
 * across the given edges (safe on cyclic graphs) for Spotlight / Focus mode.
 */
export function collectConnectedChainIds(
  focusNodeId: string,
  edges: MethodFlowEdge[],
): Set<string> {
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();

  for (const edge of edges) {
    if (edge.source === edge.target) {
      continue;
    }
    const outList = outgoing.get(edge.source);
    if (outList) outList.push(edge.target);
    else outgoing.set(edge.source, [edge.target]);

    const inList = incoming.get(edge.target);
    if (inList) inList.push(edge.source);
    else incoming.set(edge.target, [edge.source]);
  }

  const connected = new Set<string>([focusNodeId]);

  const downQueue = [focusNodeId];
  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    for (const next of outgoing.get(cur) ?? []) {
      if (!connected.has(next)) {
        connected.add(next);
        downQueue.push(next);
      }
    }
  }

  const upQueue = [focusNodeId];
  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    for (const prev of incoming.get(cur) ?? []) {
      if (!connected.has(prev)) {
        connected.add(prev);
        upQueue.push(prev);
      }
    }
  }

  return connected;
}

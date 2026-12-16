import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';
import type { MethodFlowEdge, MethodFlowNode } from '../canvas/types';
import type { CanvasSnapshot } from './canvasStorage';

function escapeMermaidLabel(text: string): string {
  return text.replace(/"/g, "'").replace(/\r?\n/g, ' ');
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_]/g, '_');
}

export function generateMermaidFlowchart(
  nodes: MethodFlowNode[],
  edges: MethodFlowEdge[],
): string {
  if (nodes.length === 0) {
    return 'flowchart LR\n';
  }

  const orderedNodes = [...nodes].sort(
    (a, b) => a.position.x - b.position.x || a.position.y - b.position.y,
  );
  const idToAlias = new Map<string, string>();
  const byPackage = new Map<string, MethodFlowNode[]>();

  orderedNodes.forEach((node, idx) => {
    idToAlias.set(node.id, `M${idx}`);
    const pkg = node.data.method.packageName || 'default';
    const list = byPackage.get(pkg);
    if (list) {
      list.push(node);
    } else {
      byPackage.set(pkg, [node]);
    }
  });

  const lines: string[] = ['flowchart LR'];

  let groupIdx = 0;
  for (const [pkg, pkgNodes] of byPackage.entries()) {
    lines.push(`  subgraph G${groupIdx}["${escapeMermaidLabel(pkg)}"]`);
    for (const node of pkgNodes) {
      const alias = idToAlias.get(node.id)!;
      const m = node.data.method;
      const routeSuffix = m.httpRoute ? ` (${m.httpRoute})` : '';
      const label = escapeMermaidLabel(`${m.className}#${m.signature}${routeSuffix}`);
      lines.push(`    ${alias}["${label}"]`);
    }
    lines.push('  end');
    groupIdx++;
  }

  for (const edge of edges) {
    const src = idToAlias.get(edge.source);
    const tgt = idToAlias.get(edge.target);
    if (!src || !tgt) {
      continue;
    }
    const sourceNode = orderedNodes.find((n) => n.id === edge.source);
    const absLine =
      sourceNode && edge.data?.relativeLine
        ? sourceNode.data.method.startLine + edge.data.relativeLine - 1
        : null;
    const lineTag = absLine ? `L${absLine}` : '';

    if (edge.data?.isAsyncEvent) {
      const label = lineTag ? `event ${lineTag}` : 'event';
      lines.push(`  ${src} -.->|"${label}"| ${tgt}`);
    } else if (edge.data?.isAsyncBoundary) {
      const label = lineTag ? `async ${lineTag}` : 'async';
      lines.push(`  ${src} -.->|"${label}"| ${tgt}`);
    } else if (lineTag) {
      lines.push(`  ${src} -->|"${lineTag}"| ${tgt}`);
    } else {
      lines.push(`  ${src} --> ${tgt}`);
    }
  }

  return lines.join('\n') + '\n';
}

export function generateMermaidSequence(
  nodes: MethodFlowNode[],
  edges: MethodFlowEdge[],
): string {
  if (nodes.length === 0) {
    return 'sequenceDiagram\n';
  }

  const orderedNodes = [...nodes].sort(
    (a, b) => a.position.x - b.position.x || a.position.y - b.position.y,
  );
  const nodeMap = new Map(orderedNodes.map((n) => [n.id, n]));

  const participants = new Map<string, string>();
  for (const node of orderedNodes) {
    const className = node.data.method.className;
    if (!participants.has(className)) {
      participants.set(className, sanitizeId(className));
    }
  }

  const lines: string[] = ['sequenceDiagram'];
  for (const [className, alias] of participants.entries()) {
    lines.push(`  participant ${alias} as ${escapeMermaidLabel(className)}`);
  }

  // Order edges by source X position, then relativeLine
  const orderedEdges = [...edges].sort((a, b) => {
    const na = nodeMap.get(a.source);
    const nb = nodeMap.get(b.source);
    const dx = (na?.position.x ?? 0) - (nb?.position.x ?? 0);
    if (dx !== 0) {
      return dx;
    }
    return (a.data?.relativeLine ?? 0) - (b.data?.relativeLine ?? 0);
  });

  for (const edge of orderedEdges) {
    const srcNode = nodeMap.get(edge.source);
    const tgtNode = nodeMap.get(edge.target);
    if (!srcNode || !tgtNode) {
      continue;
    }
    const srcAlias = participants.get(srcNode.data.method.className)!;
    const tgtAlias = participants.get(tgtNode.data.method.className)!;
    const absLine = edge.data?.relativeLine
      ? srcNode.data.method.startLine + edge.data.relativeLine - 1
      : null;
    const lineTag = absLine ? ` (L${absLine})` : '';
    const isAsync = Boolean(edge.data?.isAsyncEvent || edge.data?.isAsyncBoundary);
    const arrow = isAsync ? '--)' : '->>';
    const prefix = edge.data?.isAsyncEvent
      ? '«event» '
      : edge.data?.isAsyncBoundary
        ? '«async» '
        : '';
    const msg = escapeMermaidLabel(`${prefix}${tgtNode.data.method.signature}${lineTag}`);
    lines.push(`  ${srcAlias}${arrow}${tgtAlias}: ${msg}`);
  }

  return lines.join('\n') + '\n';
}

export interface ShareableFlowFile {
  version: 1;
  tool: 'MethodMesh';
  projectName: string;
  exportedAt: string;
  snapshot: CanvasSnapshot;
}

export function buildShareableFlowJson(projectName: string, snapshot: CanvasSnapshot): string {
  const payload: ShareableFlowFile = {
    version: 1,
    tool: 'MethodMesh',
    projectName,
    exportedAt: new Date().toISOString(),
    snapshot,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseShareableFlowJson(raw: string): {
  projectName: string | null;
  snapshot: CanvasSnapshot;
} {
  const parsed = JSON.parse(raw) as Partial<ShareableFlowFile> & Partial<CanvasSnapshot>;
  const snap = parsed.snapshot ?? parsed;
  if (!snap || !Array.isArray(snap.nodes) || !Array.isArray(snap.edges)) {
    throw new Error('Arquivo JSON inválido: esperado formato .methodmesh.json com nodes e edges.');
  }
  return {
    projectName: typeof parsed.projectName === 'string' ? parsed.projectName : null,
    snapshot: {
      nodes: snap.nodes,
      edges: snap.edges,
      collapsedNodeIds: Array.isArray(snap.collapsedNodeIds) ? snap.collapsedNodeIds : [],
      notes: Array.isArray(snap.notes) ? snap.notes : [],
      groupBy: snap.groupBy === 'module' || snap.groupBy === 'package' ? snap.groupBy : 'none',
      updatedAt: typeof snap.updatedAt === 'string' ? snap.updatedAt : new Date().toISOString(),
    },
  };
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function exportCanvasImage(
  format: 'png' | 'svg',
  allNodes: Node[],
  filenameBase: string,
): Promise<void> {
  const viewportEl = document.querySelector<HTMLElement>('.react-flow__viewport');
  if (!viewportEl || allNodes.length === 0) {
    throw new Error('Nenhum nó visível no canvas para exportar.');
  }

  const bounds = getNodesBounds(allNodes);
  const padding = 80;
  const imageWidth = Math.max(960, Math.min(4800, Math.ceil(bounds.width + padding * 2)));
  const imageHeight = Math.max(600, Math.min(3600, Math.ceil(bounds.height + padding * 2)));

  const viewport = getViewportForBounds(bounds, imageWidth, imageHeight, 0.25, 1.25, 0.12);

  const isLight = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
  const options = {
    backgroundColor: isLight ? '#F4F5F7' : '#08090A',
    width: imageWidth,
    height: imageHeight,
    pixelRatio: format === 'png' ? 2 : 1,
    style: {
      width: `${imageWidth}px`,
      height: `${imageHeight}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
  };

  const dataUrl =
    format === 'png' ? await toPng(viewportEl, options) : await toSvg(viewportEl, options);

  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = `${filenameBase}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

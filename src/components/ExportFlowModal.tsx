import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileCode2,
  FileJson,
  Image as ImageIcon,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { CanvasFlowNode, MethodFlowEdge, MethodFlowNode } from '../canvas/types';
import type { CanvasSnapshot } from '../utils/canvasStorage';
import {
  buildShareableFlowJson,
  downloadTextFile,
  exportCanvasImage,
  generateMermaidFlowchart,
  generateMermaidSequence,
  parseShareableFlowJson,
} from '../utils/exportFlow';

type ExportTab = 'image' | 'mermaid' | 'json';
type MermaidKind = 'flowchart' | 'sequence';

interface ExportFlowModalProps {
  isOpen: boolean;
  projectName: string;
  methodNodes: MethodFlowNode[];
  allCanvasNodes: CanvasFlowNode[];
  edges: MethodFlowEdge[];
  snapshot: CanvasSnapshot;
  onClose: () => void;
  onImportSnapshot: (snapshot: CanvasSnapshot, importedProjectName: string | null) => void;
}

export function ExportFlowModal({
  isOpen,
  projectName,
  methodNodes,
  allCanvasNodes,
  edges,
  snapshot,
  onClose,
  onImportSnapshot,
}: ExportFlowModalProps) {
  const [tab, setTab] = useState<ExportTab>('mermaid');
  const [mermaidKind, setMermaidKind] = useState<MermaidKind>('flowchart');
  const [copied, setCopied] = useState(false);
  const [isExportingImage, setIsExportingImage] = useState<'png' | 'svg' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    setCopied(false);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const mermaidCode = useMemo(() => {
    if (!isOpen) {
      return '';
    }
    return mermaidKind === 'flowchart'
      ? generateMermaidFlowchart(methodNodes, edges)
      : generateMermaidSequence(methodNodes, edges);
  }, [isOpen, mermaidKind, methodNodes, edges]);

  const jsonContent = useMemo(() => {
    if (!isOpen) {
      return '';
    }
    return buildShareableFlowJson(projectName, snapshot);
  }, [isOpen, projectName, snapshot]);

  if (!isOpen) {
    return null;
  }

  const safeBase = (projectName || 'methodmesh-flow').replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase();
  const hasNodes = methodNodes.length > 0;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Não foi possível copiar para a área de transferência.');
    }
  };

  const handleImageExport = async (format: 'png' | 'svg') => {
    setError(null);
    setIsExportingImage(format);
    try {
      await exportCanvasImage(format, allCanvasNodes, `${safeBase}-flow`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Erro ao exportar ${format.toUpperCase()}`);
    } finally {
      setIsExportingImage(null);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    setError(null);
    try {
      const raw = await file.text();
      const parsed = parseShareableFlowJson(raw);
      onImportSnapshot(parsed.snapshot, parsed.projectName);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao importar arquivo JSON');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/72 backdrop-blur-[2px] pt-[10vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[660px] rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-[#5E6AD2]" />
            <h2 className="text-[13px] font-medium text-[#F7F8F8]">
              Exportar / Importar Fluxo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-white/[0.06] bg-[#0E0F12] px-4 py-2">
          {(
            [
              { id: 'mermaid', label: 'Mermaid', icon: FileCode2 },
              { id: 'image', label: 'PNG / SVG', icon: ImageIcon },
              { id: 'json', label: '.methodmesh.json', icon: FileJson },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError(null);
              }}
              className={`h-7 inline-flex items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition cursor-pointer ${
                tab === id
                  ? 'bg-[#22242A] text-[#F7F8F8]'
                  : 'text-[#8A8F98] hover:text-[#E3E4E8]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {tab === 'mermaid' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-md border border-white/[0.08] bg-[#0B0C0E] p-0.5">
                  <button
                    type="button"
                    onClick={() => setMermaidKind('flowchart')}
                    className={`rounded px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      mermaidKind === 'flowchart'
                        ? 'bg-[#22242A] text-[#F7F8F8]'
                        : 'text-[#8A8F98] hover:text-[#E3E4E8]'
                    }`}
                  >
                    Flowchart LR
                  </button>
                  <button
                    type="button"
                    onClick={() => setMermaidKind('sequence')}
                    className={`rounded px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      mermaidKind === 'sequence'
                        ? 'bg-[#22242A] text-[#F7F8F8]'
                        : 'text-[#8A8F98] hover:text-[#E3E4E8]'
                    }`}
                  >
                    Sequence Diagram
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!hasNodes}
                    onClick={() => void handleCopy(mermaidCode)}
                    className="h-7 inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.04] px-2.5 text-[11.5px] text-[#E3E4E8] hover:bg-white/[0.08] transition disabled:opacity-40 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#46A758]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? 'Copiado' : 'Copiar'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasNodes}
                    onClick={() =>
                      downloadTextFile(
                        `${safeBase}-${mermaidKind}.mmd`,
                        mermaidCode,
                        'text/markdown;charset=utf-8',
                      )
                    }
                    className="h-7 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar .mmd</span>
                  </button>
                </div>
              </div>

              <pre className="max-h-72 overflow-auto rounded-lg border border-white/[0.08] bg-[#0B0C0E] p-3 font-mono text-[11.5px] leading-[19px] text-[#C8CBD0] select-text">
                {hasNodes ? mermaidCode : '// Abra pelo menos um método no canvas para gerar Mermaid.'}
              </pre>
            </>
          )}

          {tab === 'image' && (
            <div className="space-y-3">
              <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                Captura o grafo atual (incluindo blocos de código, setas, notas e agrupamentos) em fundo escuro <code className="font-mono text-[#C8CBD0]">#08090A</code> pronto para PRs, RFCs ou documentação.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!hasNodes || isExportingImage !== null}
                  onClick={() => void handleImageExport('png')}
                  className="rounded-lg border border-white/[0.09] bg-[#16171B] p-4 text-left hover:border-[#5E6AD2]/60 hover:bg-[#191B22] transition disabled:opacity-40 cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[13px] font-medium text-[#F7F8F8]">PNG Alta Resolução</span>
                    {isExportingImage === 'png' ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#5E6AD2]" />
                    ) : (
                      <Download className="h-4 w-4 text-[#8A8F98]" />
                    )}
                  </div>
                  <p className="text-[11.5px] text-[#6E727B]">
                    Raster 2x ideal para colar direto no Slack, Notion ou Pull Requests.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!hasNodes || isExportingImage !== null}
                  onClick={() => void handleImageExport('svg')}
                  className="rounded-lg border border-white/[0.09] bg-[#16171B] p-4 text-left hover:border-[#5E6AD2]/60 hover:bg-[#191B22] transition disabled:opacity-40 cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[13px] font-medium text-[#F7F8F8]">SVG Vetorial</span>
                    {isExportingImage === 'svg' ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#5E6AD2]" />
                    ) : (
                      <Download className="h-4 w-4 text-[#8A8F98]" />
                    )}
                  </div>
                  <p className="text-[11.5px] text-[#6E727B]">
                    Escalável sem perda de nitidez para arquitetura e wikis técnicas.
                  </p>
                </button>
              </div>
            </div>
          )}

          {tab === 'json' && (
            <div className="space-y-3">
              <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                Exporte a investigação atual (nós, posições, setas, notas e agrupamento) como <code className="font-mono text-[#C8CBD0]">.methodmesh.json</code> para versionar ou compartilhar com outro dev do time.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!hasNodes}
                  onClick={() =>
                    downloadTextFile(
                      `${safeBase}.methodmesh.json`,
                      jsonContent,
                      'application/json;charset=utf-8',
                    )
                  }
                  className="h-8 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-40 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar .methodmesh.json</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-white/[0.04] px-3 text-[12px] font-medium text-[#E3E4E8] hover:bg-white/[0.08] transition cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Importar .methodmesh.json</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.methodmesh.json,application/json"
                  onChange={(e) => void handleImportFile(e)}
                  className="hidden"
                />
              </div>

              <pre className="max-h-56 overflow-auto rounded-lg border border-white/[0.08] bg-[#0B0C0E] p-3 font-mono text-[11px] leading-[18px] text-[#8A8F98] select-text">
                {jsonContent}
              </pre>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-md border border-[#E5484D]/30 bg-[#1B1113] px-3 py-2 text-[12px] text-[#F2B8B5]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

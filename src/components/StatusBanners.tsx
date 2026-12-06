import { Activity, AlertCircle, Bug, Crosshair, GitCompare, Radar, Waypoints, X } from 'lucide-react';

export interface ActiveTraceSummary {
  exceptionHeader: string | null;
  matchedCount: number;
  totalFrames: number;
}

export interface ActiveDiffSummary {
  baseRef: string;
  currentBranch: string | null;
  changedMethodCount: number;
  changedFileCount: number;
}

export interface ActiveDataFlowSummary {
  rootSymbol: string;
  nodeCount: number;
  totalLineMatches: number;
}

export interface ActiveImpactSummary {
  targetLabel: string;
  affectedCallerCount: number;
  entryPointLabels: string[];
  truncated: boolean;
}

export interface ActiveSpotlightSummary {
  nodeLabel: string;
  chainCount: number;
  totalNodes: number;
}

export interface ActiveTelemetrySummary {
  format: string;
  totalDurationMs: number;
  matchedSpans: number;
  totalSpans: number;
  bottleneckLabel: string | null;
}

interface StatusBannersProps {
  apiOnline: boolean;
  bannerError: string | null;
  bannerNotice: string | null;
  activeTraceSummary: ActiveTraceSummary | null;
  activeDiffSummary: ActiveDiffSummary | null;
  activeDataFlowSummary: ActiveDataFlowSummary | null;
  activeImpactSummary: ActiveImpactSummary | null;
  activeSpotlightSummary: ActiveSpotlightSummary | null;
  activeTelemetrySummary: ActiveTelemetrySummary | null;
  onRetryConnect: () => void;
  onEnterDemo: () => void;
  onDismissError: () => void;
  onDismissNotice: () => void;
  onClearTraceHighlight: () => void;
  onClearGitDiff: () => void;
  onClearDataFlow: () => void;
  onClearImpact: () => void;
  onClearSpotlight: () => void;
  onClearTelemetry: () => void;
}

export function StatusBanners({
  apiOnline,
  bannerError,
  bannerNotice,
  activeTraceSummary,
  activeDiffSummary,
  activeDataFlowSummary,
  activeImpactSummary,
  activeSpotlightSummary,
  activeTelemetrySummary,
  onRetryConnect,
  onEnterDemo,
  onDismissError,
  onDismissNotice,
  onClearTraceHighlight,
  onClearGitDiff,
  onClearDataFlow,
  onClearImpact,
  onClearSpotlight,
  onClearTelemetry,
}: StatusBannersProps) {
  if (bannerError) {
    return (
      <div className="shrink-0 border-b border-[#E5484D]/25 bg-[#1B1113] px-4 py-1.5 text-[12px] text-[#F2B8B5] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
          <span className="truncate">{bannerError}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!apiOnline && (
            <>
              <button
                type="button"
                onClick={onEnterDemo}
                className="rounded border border-[#2DD4BF]/40 bg-[#2DD4BF]/15 px-2 py-0.5 text-[11px] font-medium text-[#5EEAD4] hover:bg-[#2DD4BF]/25 cursor-pointer"
              >
                Abrir Demo (Zero-Install)
              </button>
              <button
                type="button"
                onClick={onRetryConnect}
                className="rounded border border-white/[0.1] bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#F7F8F8] hover:bg-white/[0.1] cursor-pointer"
              >
                Tentar novamente
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onDismissError}
            className="rounded p-0.5 text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (activeTraceSummary) {
    return (
      <div className="shrink-0 border-b border-[#E5484D]/25 bg-[#161012] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Bug className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
          <span className="font-mono text-[11.5px] text-[#F2B8B5] truncate">
            {activeTraceSummary.exceptionHeader ?? 'Stacktrace ativa'}
          </span>
          <span className="text-[#5C6066]">·</span>
          <span className="font-mono text-[11px] text-[#8A8F98] shrink-0 tabular-nums">
            {activeTraceSummary.matchedCount}/{activeTraceSummary.totalFrames} frames do projeto
          </span>
        </div>
        <button
          type="button"
          onClick={onClearTraceHighlight}
          className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          Limpar destaque
        </button>
      </div>
    );
  }

  if (activeDiffSummary) {
    return (
      <div className="shrink-0 border-b border-[#E5A93B]/25 bg-[#17140E] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <GitCompare className="h-3.5 w-3.5 shrink-0 text-[#E5A93B]" />
          <span className="font-mono text-[11.5px] text-[#EBC275] truncate">
            PR / Diff vs {activeDiffSummary.baseRef}
            {activeDiffSummary.currentBranch ? ` (${activeDiffSummary.currentBranch})` : ''}
          </span>
          <span className="text-[#5C6066]">·</span>
          <span className="font-mono text-[11px] text-[#8A8F98] shrink-0 tabular-nums">
            {activeDiffSummary.changedMethodCount} métodos em {activeDiffSummary.changedFileCount} arquivos
          </span>
        </div>
        <button
          type="button"
          onClick={onClearGitDiff}
          className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          Limpar diff
        </button>
      </div>
    );
  }

  if (activeDataFlowSummary) {
    return (
      <div className="shrink-0 border-b border-[#38BDF8]/25 bg-[#0E151B] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Waypoints className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
          <span className="font-mono text-[11.5px] text-[#7DD3FC] truncate">
            Data Flow: {activeDataFlowSummary.rootSymbol}
          </span>
          <span className="text-[#5C6066]">·</span>
          <span className="font-mono text-[11px] text-[#8A8F98] shrink-0 tabular-nums">
            {activeDataFlowSummary.nodeCount} nós · {activeDataFlowSummary.totalLineMatches} linhas
          </span>
        </div>
        <button
          type="button"
          onClick={onClearDataFlow}
          className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          Limpar fluxo de dados
        </button>
      </div>
    );
  }

  if (activeImpactSummary) {
    const preview =
      activeImpactSummary.entryPointLabels.length > 0
        ? activeImpactSummary.entryPointLabels.slice(0, 3).join(', ') +
          (activeImpactSummary.entryPointLabels.length > 3
            ? ` +${activeImpactSummary.entryPointLabels.length - 3}`
            : '')
        : 'nenhum entry point direto';
    return (
      <div className="shrink-0 border-b border-[#D08770]/30 bg-[#1A1210] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Radar className="h-3.5 w-3.5 shrink-0 text-[#D08770]" />
          <span className="font-mono text-[11.5px] text-[#F0B49E] shrink-0">
            Blast Radius: {activeImpactSummary.targetLabel}
          </span>
          <span className="text-[#5C6066]">·</span>
          <span className="font-mono text-[11px] text-[#8A8F98] truncate">
            {activeImpactSummary.entryPointLabels.length} entry point(s) ({preview}) ·{' '}
            {activeImpactSummary.affectedCallerCount} chamadores
            {activeImpactSummary.truncated ? ' (truncado)' : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={onClearImpact}
          className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          Fechar resumo
        </button>
      </div>
    );
  }

  if (activeTelemetrySummary) {
    const formattedTotal =
      activeTelemetrySummary.totalDurationMs >= 1000
        ? `${(activeTelemetrySummary.totalDurationMs / 1000).toFixed(2)}s`
        : `${Math.round(activeTelemetrySummary.totalDurationMs)}ms`;
    return (
      <div className="shrink-0 border-b border-[#46A758]/30 bg-[#0F1712] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="h-3.5 w-3.5 shrink-0 text-[#46A758]" />
          <span className="font-mono text-[11.5px] text-[#7AD08A] shrink-0">
            Telemetry ({activeTelemetrySummary.format}): {formattedTotal}
          </span>
          <span className="text-[#5C6066]">·</span>
          <span className="font-mono text-[11px] text-[#8A8F98] truncate tabular-nums">
            {activeTelemetrySummary.matchedSpans}/{activeTelemetrySummary.totalSpans} spans mapeados
            {activeTelemetrySummary.bottleneckLabel
              ? ` · Gargalo: ${activeTelemetrySummary.bottleneckLabel}`
              : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={onClearTelemetry}
          className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          Limpar telemetria
        </button>
      </div>
    );
  }

  if (activeSpotlightSummary) {
    return (
      <div className="shrink-0 border-b border-[#5E6AD2]/30 bg-[#10121C] px-4 py-1.5 text-[12px] text-[#E3E4E8] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Crosshair className="h-3.5 w-3.5 shrink-0 text-[#8B90F7]" />
          <span className="font-mono text-[11.5px] text-[#C4C8FA] truncate">
            Spotlight: {activeSpotlightSummary.nodeLabel}
          </span>
          <span className="text-[#5C6066]">·</span>
          <span className="font-mono text-[11px] text-[#8A8F98] shrink-0 tabular-nums">
            {activeSpotlightSummary.chainCount}/{activeSpotlightSummary.totalNodes} nós na cadeia · Esc para sair
          </span>
        </div>
        <button
          type="button"
          onClick={onClearSpotlight}
          className="shrink-0 rounded border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#B4B8C2] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
        >
          Sair do Spotlight
        </button>
      </div>
    );
  }

  if (bannerNotice) {
    return (
      <div className="shrink-0 border-b border-[#5E6AD2]/25 bg-[#11131C] px-4 py-1.5 text-[12px] text-[#C8CBD0] flex items-center justify-between gap-3 z-20">
        <span className="truncate">{bannerNotice}</span>
        <button
          type="button"
          onClick={onDismissNotice}
          className="rounded p-0.5 text-[#8A8F98] hover:text-[#F7F8F8] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return null;
}

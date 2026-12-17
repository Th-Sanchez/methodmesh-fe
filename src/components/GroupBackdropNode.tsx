import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import type { GroupFlowNode } from '../canvas/types';

function GroupBackdropNodeComponent({ id, data }: NodeProps<GroupFlowNode>) {
  const {
    label,
    kind,
    count,
    width,
    height,
    accentColor,
    isCollapsed,
    hiddenCount,
    isDimmed,
    onToggleCollapse,
  } = data;

  if (isCollapsed) {
    const hiddenTotal = hiddenCount ?? count;
    return (
      <div
        style={{
          width,
          height,
          borderColor: `${accentColor}66`,
        }}
        className={`relative rounded-xl border bg-[#101114] px-3.5 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] flex flex-col justify-between transition-opacity duration-150 ${
          isDimmed ? 'opacity-25' : 'opacity-100'
        }`}
      >
        <Handle
          type="target"
          position={Position.Left}
          id="group-target"
          className="!h-2.5 !w-2.5 !border-2 !border-[#101114] !bg-[#5E6AD2]"
        />
        <Handle
          type="source"
          position={Position.Right}
          id="group-source"
          className="!h-2.5 !w-2.5 !border-2 !border-[#101114] !bg-[#5E6AD2]"
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: accentColor }}
            />
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#6E727B] shrink-0">
              {kind === 'module' ? 'mod' : 'pkg'}
            </span>
            <span
              className="font-mono text-[11.5px] font-semibold text-[#F7F8F8] truncate"
              title={label}
            >
              {label}
            </span>
          </div>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={() => onToggleCollapse(id)}
              title="Expandir camada"
              className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-[#D0D4DC] hover:bg-white/[0.1] transition cursor-pointer shrink-0"
            >
              <ChevronDown className="h-3 w-3" />
              Expandir
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[#8A8F98]">
          <Layers className="h-3 w-3 shrink-0" style={{ color: accentColor }} />
          <span className="tabular-nums">
            {hiddenTotal} {hiddenTotal === 1 ? 'método oculto' : 'métodos ocultos'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width,
        height,
        borderColor: `${accentColor}38`,
        backgroundColor: `${accentColor}08`,
      }}
      className="pointer-events-none rounded-xl border border-dashed relative"
    >
      <div className="pointer-events-auto absolute left-3.5 top-2.5 inline-flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#101114]/90 px-2.5 py-0.5">
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: accentColor }}
        />
        <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#6E727B]">
          {kind === 'module' ? 'mod' : 'pkg'}
        </span>
        <span className="font-mono text-[11px] font-medium text-[#D0D4DC]">{label}</span>
        <span className="font-mono text-[10px] text-[#52555E] tabular-nums">{count}</span>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={() => onToggleCollapse(id)}
            title="Recolher camada"
            className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded text-[#6E727B] hover:bg-white/[0.08] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            <ChevronUp className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}

export const GroupBackdropNode = memo(GroupBackdropNodeComponent);

import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { GroupFlowNode } from '../canvas/types';

function GroupBackdropNodeComponent({ data }: NodeProps<GroupFlowNode>) {
  const { label, kind, count, width, height, accentColor } = data;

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
      <div className="absolute left-3.5 top-2.5 inline-flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#101114]/90 px-2.5 py-0.5">
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: accentColor }}
        />
        <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#6E727B]">
          {kind === 'module' ? 'mod' : 'pkg'}
        </span>
        <span className="font-mono text-[11px] font-medium text-[#D0D4DC]">{label}</span>
        <span className="font-mono text-[10px] text-[#52555E] tabular-nums">{count}</span>
      </div>
    </div>
  );
}

export const GroupBackdropNode = memo(GroupBackdropNodeComponent);

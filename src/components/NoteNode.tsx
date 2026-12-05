import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Palette, StickyNote, X } from 'lucide-react';
import type { NoteFlowNode } from '../canvas/types';
import type { NoteTone } from '../utils/canvasStorage';

const TONE_STYLES: Record<
  NoteTone,
  { container: string; header: string; dot: string }
> = {
  neutral: {
    container: 'border-white/[0.11] bg-[#15161A]',
    header: 'border-white/[0.07] bg-[#1A1B20]',
    dot: '#8A8F98',
  },
  indigo: {
    container: 'border-[#5E6AD2]/35 bg-[#121422]',
    header: 'border-[#5E6AD2]/20 bg-[#171A2E]',
    dot: '#5E6AD2',
  },
  amber: {
    container: 'border-[#E5A93B]/35 bg-[#1B1710]',
    header: 'border-[#E5A93B]/20 bg-[#231D13]',
    dot: '#E5A93B',
  },
};

function NoteNodeComponent({ id, data, selected }: NodeProps<NoteFlowNode>) {
  const { text, tone, onChangeText, onCycleTone, onDelete } = data;
  const style = TONE_STYLES[tone] ?? TONE_STYLES.neutral;

  return (
    <div
      className={`w-[260px] rounded-lg border shadow-[0_12px_32px_rgba(0,0,0,0.58)] overflow-hidden transition-colors ${
        style.container
      } ${selected ? 'ring-1 ring-white/25' : ''}`}
    >
      <div
        className={`flex items-center justify-between gap-2 border-b px-2.5 py-1.5 select-none ${style.header}`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#A1A6B0]">
          <span
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{ backgroundColor: style.dot }}
          />
          <StickyNote className="h-3 w-3 text-[#6E727B]" />
          <span>Nota</span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Alternar cor da nota"
            onClick={(e) => {
              e.stopPropagation();
              onCycleTone(id);
            }}
            className="nodrag rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            <Palette className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Excluir nota"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(id);
            }}
            className="nodrag rounded p-1 text-[#6E727B] hover:bg-white/[0.06] hover:text-[#F7F8F8] transition cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      <textarea
        value={text}
        onChange={(e) => onChangeText(id, e.target.value)}
        placeholder="Anote observações sobre este fluxo..."
        rows={4}
        className="nodrag nowheel w-full bg-transparent px-3 py-2 text-[12px] leading-[18px] text-[#E3E4E8] placeholder:text-[#52555E] focus:outline-none resize-y min-h-[84px]"
      />
    </div>
  );
}

export const NoteNode = memo(NoteNodeComponent);

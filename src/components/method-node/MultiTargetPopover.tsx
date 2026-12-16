import type { RefObject } from 'react';
import { X } from 'lucide-react';
import type { OutgoingCallDto } from '../../types/api';
import { shortenPackage } from '../../utils/typeBadges';

interface MultiTargetPopoverProps {
  pickerRef: RefObject<HTMLDivElement | null>;
  methodId: string;
  call: OutgoingCallDto;
  expandedSet: Set<string>;
  onClose: () => void;
  onExpandTarget: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodId: string,
    callId: string,
    isAsyncEvent?: boolean,
    isCrossService?: boolean,
    isAsyncBoundary?: boolean,
  ) => void;
  onExpandMultipleTargets: (
    sourceMethodId: string,
    relativeLine: number,
    targetMethodIds: string[],
    callId: string,
    isAsyncEvent?: boolean,
    isCrossService?: boolean,
    isAsyncBoundary?: boolean,
  ) => void;
}

export function MultiTargetPopover({
  pickerRef,
  methodId,
  call,
  expandedSet,
  onClose,
  onExpandTarget,
  onExpandMultipleTargets,
}: MultiTargetPopoverProps) {
  const isEvent = call.resolutionKind === 'EVENT_LISTENER';
  const isCrossService = call.resolutionKind === 'CROSS_SERVICE';
  const isAsyncBoundary = Boolean(call.crossesThreadBoundary) && !isEvent;

  return (
    <div
      ref={pickerRef}
      className="nodrag nowheel absolute left-10 top-full z-50 mt-1 w-64 rounded-lg border border-white/[0.1] bg-[#16171B] shadow-[0_18px_48px_rgba(0,0,0,0.78)] overflow-hidden font-sans"
    >
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5">
        <span className="text-[11px] font-medium text-[#8A8F98]">
          {call.resolvedTargets.length}{' '}
          {isCrossService
            ? 'Cross-Service Targets'
            : isEvent
              ? 'Event Listeners'
              : 'Implementations'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-[#5C6066] hover:text-[#F7F8F8] hover:bg-white/[0.06] cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="max-h-52 overflow-y-auto py-1">
        {call.resolvedTargets.map((target) => {
          const alreadyOpen = expandedSet.has(target.methodId);
          return (
            <button
              key={target.methodId}
              type="button"
              onClick={() => {
                onExpandTarget(
                  methodId,
                  call.relativeLine,
                  target.methodId,
                  call.callId,
                  isEvent,
                  isCrossService,
                  isAsyncBoundary,
                );
                onClose();
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-white/[0.05] transition flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: alreadyOpen ? '#5E6AD2' : '#8A8F98',
                  }}
                />
                <span className="font-mono text-[11.5px] text-[#E3E4E8] truncate">
                  {target.className}
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#5C6066] shrink-0">
                {alreadyOpen ? 'open' : shortenPackage(target.packageName)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="border-t border-white/[0.07] p-1.5 bg-[#121316]">
        <button
          type="button"
          onClick={() => {
            onExpandMultipleTargets(
              methodId,
              call.relativeLine,
              call.resolvedTargets.map((t) => t.methodId),
              call.callId,
              isEvent,
              isCrossService,
              isAsyncBoundary,
            );
            onClose();
          }}
          className="w-full rounded-md bg-white/[0.06] hover:bg-white/[0.1] py-1 text-[11.5px] font-medium text-[#E3E4E8] transition cursor-pointer"
        >
          Open all ({call.resolvedTargets.length})
        </button>
      </div>
    </div>
  );
}

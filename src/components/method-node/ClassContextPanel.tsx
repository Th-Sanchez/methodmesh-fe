import type { ClassFieldDto, TypeSummaryDto } from '../../types/api';
import { getTypeRoleMeta } from '../../utils/typeBadges';

interface ClassContextPanelProps {
  className: string;
  declaringTypeFqn: string;
  classFields: ClassFieldDto[];
  referencedTypes: TypeSummaryDto[];
  onInspectType: (typeFqn: string) => void;
}

export function ClassContextPanel({
  className,
  declaringTypeFqn,
  classFields,
  referencedTypes,
  onInspectType,
}: ClassContextPanelProps) {
  return (
    <div className="nodrag nowheel border-b border-white/[0.06] bg-[#111216] px-3.5 py-2.5 space-y-2.5 text-[11.5px]">
      {classFields.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066]">
              Campos de {className} ({classFields.length})
            </span>
            <button
              type="button"
              onClick={() => onInspectType(declaringTypeFqn)}
              className="font-mono text-[10px] text-[#8B90F7] hover:underline cursor-pointer"
            >
              Ver classe completa
            </button>
          </div>
          <div className="max-h-28 overflow-y-auto space-y-0.5 font-mono text-[11px]">
            {classFields.map((field) => (
              <div
                key={field.name}
                className="flex items-center gap-1.5 text-[#8A8F98] truncate"
              >
                {field.modifiers.length > 0 && (
                  <span className="text-[#52555E] shrink-0">
                    {field.modifiers.join(' ')}
                  </span>
                )}
                {field.isProjectType && field.typeFqn ? (
                  <button
                    type="button"
                    onClick={() => onInspectType(field.typeFqn!)}
                    title={`Inspecionar ${field.typeFqn}`}
                    className="text-[#8B90F7] underline decoration-[#5E6AD2]/50 underline-offset-2 hover:decoration-[#8B90F7] cursor-pointer shrink-0"
                  >
                    {field.typeName}
                  </button>
                ) : (
                  <span className="text-[#A1A6B0] shrink-0">{field.typeName}</span>
                )}
                <span className="text-[#E3E4E8] truncate">{field.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {referencedTypes.length > 0 && (
        <div>
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#5C6066] mb-1">
            Tipos do projeto ({referencedTypes.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {referencedTypes.map((refType) => {
              const typeRole = getTypeRoleMeta(refType.kind, refType.annotations);
              return (
                <button
                  key={refType.fqn}
                  type="button"
                  title={`Inspecionar ${refType.fqn}`}
                  onClick={() => onInspectType(refType.fqn)}
                  className="inline-flex items-center gap-1.5 rounded border border-white/[0.08] bg-[#16171B] px-2 py-0.5 font-mono text-[10.5px] text-[#D0D4DC] hover:border-[#5E6AD2]/60 hover:text-[#F7F8F8] transition cursor-pointer"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: typeRole.dotColor }}
                  />
                  <span>{refType.simpleName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

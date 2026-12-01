import { Tag } from "lucide-react";
import { cn } from "cn";
import { STATUS_COLOR_CLASSES } from "@/components/tasks/status-badge";
import type { StatusColor } from "@/lib/tasks";

/**
 * Etiqueta (D25): mesma paleta dos status, em forma de etiqueta (canto reto e ícone) para não ser
 * confundida com o selo de status. O nome aparece sempre; a arquivada leva borda tracejada e o aviso.
 */
export function LabelChip({
  name,
  color,
  archived = false,
  className,
}: {
  name: string;
  color: StatusColor;
  archived?: boolean;
  className?: string;
}) {
  return (
    <span
      data-color={color}
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1 rounded-md border px-2 text-xs font-medium",
        STATUS_COLOR_CLASSES[color],
        archived && "border-dashed",
        className,
      )}
    >
      <Tag className="size-3 shrink-0 opacity-70" aria-hidden />
      <span className="truncate">{name}</span>
      {archived ? (
        <span className="text-muted-foreground font-normal">(arquivada)</span>
      ) : null}
    </span>
  );
}

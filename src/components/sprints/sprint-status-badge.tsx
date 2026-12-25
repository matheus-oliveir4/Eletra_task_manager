import { AlarmClock } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { SPRINT_STATUS_LABELS, type SprintStatus } from "@/lib/sprints";

/** Cada estado usa tokens do design system; o nome aparece sempre (a cor só reforça, WCAG 1.4.1). */
const STATUS_CLASSES: Record<SprintStatus, string> = {
  PLANNED: "bg-muted text-foreground border-border",
  ACTIVE: "bg-info/10 text-info border-info/30",
  CLOSED: "bg-success/10 text-success border-success/30",
  CANCELED: "bg-destructive/10 text-destructive border-destructive/30",
};

/** Estado da sprint; "Vencida" (calculada: Em andamento depois do término) é um selo à parte. */
export function SprintStatusBadge({
  status,
  overdue = false,
  className,
}: {
  status: SprintStatus;
  overdue?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-flex flex-wrap items-center gap-1.5", className)}
    >
      <span
        data-status={status}
        className={cn(
          "inline-flex h-6 max-w-full items-center rounded-full border px-2.5 text-xs font-medium",
          STATUS_CLASSES[status],
        )}
      >
        {SPRINT_STATUS_LABELS[status]}
      </span>
      {overdue ? (
        <Badge
          variant="outline"
          className="bg-destructive/10 text-destructive border-destructive/40"
        >
          <AlarmClock className="size-3.5" aria-hidden />
          Vencida
        </Badge>
      ) : null}
    </span>
  );
}

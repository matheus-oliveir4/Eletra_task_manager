import { AlarmClock, OctagonAlert } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { formatTaskNumber } from "@/lib/tasks";

/** Número legível da tarefa (D2), em fonte monoespaçada para alinhar nas listas. */
export function TaskNumber({
  number,
  className,
}: {
  number: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "text-muted-foreground font-mono text-xs font-medium tracking-tight tabular-nums",
        className,
      )}
    >
      {formatTaskNumber(number)}
    </span>
  );
}

/** D12: atraso calculado; ícone e texto, a cor só reforça (WCAG 1.4.1). */
export function OverdueBadge() {
  return (
    <Badge
      variant="outline"
      className="bg-destructive/10 text-destructive border-destructive/40"
    >
      <AlarmClock className="size-3.5" aria-hidden />
      Atrasada
    </Badge>
  );
}

export function BlockedBadge() {
  return (
    <Badge
      variant="outline"
      className="bg-warning/20 text-foreground border-warning/50"
    >
      <OctagonAlert className="size-3.5" aria-hidden />
      Bloqueada
    </Badge>
  );
}

/** Atrasada e bloqueada juntas, quando houver. */
export function TaskFlags({
  overdue,
  blocked,
}: {
  overdue: boolean;
  blocked: boolean;
}) {
  if (!overdue && !blocked) return null;
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {overdue ? <OverdueBadge /> : null}
      {blocked ? <BlockedBadge /> : null}
    </span>
  );
}

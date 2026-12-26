import {
  AlarmClock,
  CalendarClock,
  CalendarX,
  Hourglass,
  PlusCircle,
  OctagonAlert,
  Zap,
} from "lucide-react";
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

/** R7: terminou depois do vencimento. Aviso, não alarme: já não há o que correr. */
export function CompletedLateBadge() {
  return (
    <Badge
      variant="outline"
      className="bg-warning/20 text-foreground border-warning/50"
    >
      <CalendarClock className="size-3.5" aria-hidden />
      Concluída com atraso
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

/** D23: alguma predecessora ainda não terminou. Neutro: é espera, não problema. */
export function WaitingBadge() {
  return (
    <Badge variant="outline" className="bg-muted text-foreground">
      <Hourglass className="size-3.5" aria-hidden />
      Aguardando
    </Badge>
  );
}

/** Página da sprint: a tarefa vence depois do último dia da sprint. */
export function DueAfterSprintBadge() {
  return (
    <Badge
      variant="outline"
      className="bg-warning/20 text-foreground border-warning/50"
    >
      <CalendarX className="size-3.5" aria-hidden />
      Vence depois do fim da sprint
    </Badge>
  );
}

/** Página da sprint: a tarefa entrou depois do início, fora da linha de base. */
export function AddedLateBadge() {
  return (
    <Badge variant="outline" className="bg-muted text-foreground">
      <PlusCircle className="size-3.5" aria-hidden />
      Adicionada depois
    </Badge>
  );
}

/** Atrasada (ou concluída com atraso), bloqueada e aguardando juntas, quando houver; avisos da sprint também. */
export function TaskFlags({
  overdue,
  completedLate = false,
  blocked,
  waiting = false,
  dueAfterSprintEnd = false,
  addedAfterStart = false,
}: {
  overdue: boolean;
  completedLate?: boolean;
  blocked: boolean;
  waiting?: boolean;
  dueAfterSprintEnd?: boolean;
  addedAfterStart?: boolean;
}) {
  if (
    !overdue &&
    !completedLate &&
    !blocked &&
    !waiting &&
    !dueAfterSprintEnd &&
    !addedAfterStart
  )
    return null;
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {overdue ? <OverdueBadge /> : null}
      {completedLate ? <CompletedLateBadge /> : null}
      {blocked ? <BlockedBadge /> : null}
      {waiting ? <WaitingBadge /> : null}
      {dueAfterSprintEnd ? <DueAfterSprintBadge /> : null}
      {addedAfterStart ? <AddedLateBadge /> : null}
    </span>
  );
}

/** A sprint em que a tarefa está. Nome visível; o ícone só reforça (WCAG 1.4.1). */
export function SprintBadge({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      data-sprint=""
      title={`Sprint: ${name}`}
      aria-label={`Sprint: ${name}`}
      className={cn("bg-muted text-foreground max-w-40", className)}
    >
      <Zap className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{name}</span>
    </Badge>
  );
}

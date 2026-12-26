import { minutesToHours } from "@/lib/tasks";

/** "X de Y concluídas" com a barra de progresso (a barra é só reforço visual). */
export function SprintProgress({
  done,
  total,
}: {
  done: number;
  total: number;
}) {
  return (
    <div className="grid min-w-32 gap-1">
      <span className="text-sm tabular-nums">
        {done} de {total} concluídas
      </span>
      <span
        aria-hidden
        className="bg-muted block h-1.5 overflow-hidden rounded-full"
      >
        <span
          className="bg-primary block h-full"
          style={{ width: total ? `${Math.round((done / total) * 100)}%` : 0 }}
        />
      </span>
    </div>
  );
}

/** Soma das estimativas em horas; null = nenhuma tarefa tem estimativa. */
export function SprintEstimate({
  minutes,
  emptyLabel = "—",
}: {
  minutes: number | null;
  emptyLabel?: string;
}) {
  return minutes === null ? (
    <span className="text-muted-foreground">{emptyLabel}</span>
  ) : (
    <span className="tabular-nums">{minutesToHours(minutes)} h</span>
  );
}

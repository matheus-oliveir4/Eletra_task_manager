import {
  SprintEstimate,
  SprintProgress,
} from "@/components/sprints/sprint-progress";

/**
 * Indicadores do ciclo (critério 14): concluídas sobre o total e a soma das estimativas, que diz "sem dados"
 * quando nenhuma tarefa tem estimativa, em vez de mostrar zero.
 */
export function SprintIndicators({
  counts,
  estimateMinutes,
  addedAfterStart,
}: {
  counts: { total: number; done: number };
  estimateMinutes: number | null;
  /** Quantas tarefas entraram depois do início (só Em andamento). */
  addedAfterStart: number;
}) {
  return (
    <div
      role="group"
      aria-label="Indicadores da sprint"
      className="flex flex-wrap items-end gap-x-8 gap-y-3 text-sm"
    >
      <SprintProgress done={counts.done} total={counts.total} />
      <p className="grid gap-1">
        <span className="text-muted-foreground">Estimativa</span>
        <SprintEstimate minutes={estimateMinutes} emptyLabel="sem dados" />
      </p>
      {addedAfterStart > 0 ? (
        <p className="text-muted-foreground">
          {addedAfterStart === 1
            ? "1 adicionada depois do início"
            : `${addedAfterStart} adicionadas depois do início`}
        </p>
      ) : null}
    </div>
  );
}

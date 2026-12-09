import { Plus } from "lucide-react";
import { TaskCard } from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import {
  STATUS_CATEGORY_LABELS,
  formatTaskNumber,
  minutesToHours,
  type ProgressSummary,
  type StatusCategory,
} from "@/lib/tasks";
import type { TaskRow } from "@/server/tasks/queries";

const ORDER: StatusCategory[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "DONE",
  "CANCELED",
];

/** D13: andamento consolidado de todos os descendentes; a principal nunca conclui sozinha. */
function Progress({ progress }: { progress: ProgressSummary }) {
  const countable = progress.total - progress.byCategory.CANCELED;
  const percent =
    countable > 0
      ? Math.round((progress.byCategory.DONE / countable) * 100)
      : 0;
  return (
    <div className="bg-muted/30 grid gap-3 rounded-lg border p-4">
      <div className="grid gap-1.5">
        <p className="text-sm">
          <span className="font-semibold tabular-nums">
            {progress.byCategory.DONE} de {countable}
          </span>{" "}
          concluídas ({percent}%)
          {progress.byCategory.CANCELED > 0
            ? `, mais ${progress.byCategory.CANCELED} cancelada${progress.byCategory.CANCELED === 1 ? "" : "s"}`
            : ""}
        </p>
        <div
          role="progressbar"
          aria-label="Andamento das subtarefas"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${progress.byCategory.DONE} de ${countable} concluídas`}
          className="bg-muted h-2 overflow-hidden rounded-full"
        >
          <div
            className="bg-success h-full rounded-full motion-safe:transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        {ORDER.map((category) => (
          <div key={category} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">
              {STATUS_CATEGORY_LABELS[category]}
            </dt>
            <dd className="font-medium tabular-nums">
              {progress.byCategory[category]}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">Atrasadas</dt>
          <dd
            className={
              progress.overdue > 0
                ? "text-destructive font-medium tabular-nums"
                : "font-medium tabular-nums"
            }
          >
            {progress.overdue}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">Bloqueadas</dt>
          <dd className="font-medium tabular-nums">{progress.blocked}</dd>
        </div>
        {progress.estimateTotalMinutes > 0 ? (
          <div className="col-span-full flex justify-between gap-2">
            <dt className="text-muted-foreground">Esforço estimado</dt>
            <dd className="font-medium tabular-nums">
              {minutesToHours(progress.estimateDoneMinutes)} h de{" "}
              {minutesToHours(progress.estimateTotalMinutes)} h concluídas
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

export function SubtaskSection({
  projectId,
  number,
  subtasks,
  progress,
  canCreate,
}: {
  projectId: string;
  number: number;
  subtasks: TaskRow[];
  progress: ProgressSummary;
  canCreate: boolean;
}) {
  return (
    <section aria-labelledby="tarefa-subtarefas" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="tarefa-subtarefas"
          className="font-display text-lg font-semibold"
        >
          Subtarefas
        </h2>
        {canCreate ? (
          <Button asChild variant="outline" size="sm">
            {/* Link comum: a rota interceptada do painel (`[numero]`) capturaria `nova` na navegação suave. */}
            <a href={`/projetos/${projectId}/tarefas/nova?pai=${number}`}>
              <Plus className="size-4" aria-hidden />
              Nova subtarefa
            </a>
          </Button>
        ) : null}
      </div>
      {subtasks.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nenhuma subtarefa.
          {canCreate
            ? " Divida o trabalho em partes com responsável e prazo próprios."
            : ""}
        </p>
      ) : (
        <>
          <Progress progress={progress} />
          <ul
            className="grid gap-3"
            aria-label={`Subtarefas de ${formatTaskNumber(number)}`}
          >
            {subtasks.map((row) => (
              <TaskCard key={row.id} row={row} projectId={projectId} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

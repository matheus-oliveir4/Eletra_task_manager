import type { ReactNode } from "react";
import { ProjectTabs } from "@/components/projects/project-tabs";
import { SprintStatusBadge } from "@/components/sprints/sprint-status-badge";
import { BackLink } from "@/components/tasks/back-link";
import { formatSprintPeriod } from "@/lib/sprints";
import type { SprintDetails } from "@/server/sprints/queries";

/**
 * Cabeçalho da página da sprint (L2): voltar, nome, estado, seções do projeto e ações numa linha só; objetivo,
 * período e resumo do ciclo ficam recolhidos logo abaixo, para a lista de tarefas subir na tela.
 */
export function SprintHeader({
  projectId,
  sprint,
  actions,
  now = new Date(),
}: {
  projectId: string;
  sprint: SprintDetails;
  actions?: ReactNode;
  /** Referência para decidir se o ano aparece no período. */
  now?: Date;
}) {
  return (
    <header className="grid min-w-0 gap-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <BackLink
            href={`/projetos/${projectId}/sprints`}
            label="Todas as sprints"
          />
          <span className="text-muted-foreground" aria-hidden>
            /
          </span>
          <h1
            className="font-display max-w-full truncate text-xl font-semibold"
            title={sprint.name}
          >
            {sprint.name}
          </h1>
          <SprintStatusBadge status={sprint.status} overdue={sprint.overdue} />
          <ProjectTabs projectId={projectId} current="sprints" />
        </div>
        {actions}
      </div>
      <details className="bg-card rounded-lg border">
        <summary className="focus-visible:ring-ring/50 cursor-pointer rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-3">
          Objetivo e período
        </summary>
        <dl className="grid gap-3 border-t px-3 py-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
          <dt className="text-muted-foreground">Objetivo</dt>
          <dd className="break-words">
            {sprint.goal ?? (
              <span className="text-muted-foreground">
                Sem objetivo definido.
              </span>
            )}
          </dd>
          <dt className="text-muted-foreground">Período</dt>
          <dd className="tabular-nums">
            {formatSprintPeriod(
              sprint.startsAt,
              sprint.endsAt,
              sprint.timeZone,
              now,
            )}
          </dd>
          <dt className="text-muted-foreground">Responsável</dt>
          <dd>{sprint.owner.name}</dd>
          {sprint.summary ? (
            <>
              <dt className="text-muted-foreground">Resumo do ciclo</dt>
              <dd className="break-words whitespace-pre-line">
                {sprint.summary}
              </dd>
            </>
          ) : null}
        </dl>
      </details>
    </header>
  );
}

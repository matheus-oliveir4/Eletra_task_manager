import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { ProjectTabs } from "@/components/projects/project-tabs";
import { BackLink } from "@/components/tasks/back-link";
import { TaskListView } from "@/components/tasks/task-list-view";
import { Button } from "@/components/ui/button";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { listTasks } from "@/server/tasks/queries";
import { projectTitle } from "../project-title";

// D19: o acesso e as tarefas são lidos a cada requisição; nada desta página vai para cache.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return projectTitle((await params).id, (name) => `Tarefas — ${name}`);
}

export default async function TasksPage({ params, searchParams }: Props) {
  const actor = await requireUser();
  const projectId = routeIdOrNotFound((await params).id);
  const filters = parseTaskListFilters(await searchParams);
  const result = await orNotFound(listTasks(actor, projectId, filters));
  const canCreate =
    result.canCreate && !filters.archived && result.lists.length > 0;
  // D31: lote só nas tarefas ativas (a lista de arquivadas é só leitura).
  const canBatch = result.canBatch && !filters.archived;

  const basePath = `/projetos/${projectId}/tarefas`;

  return (
    <PageContainer
      variant="trabalho"
      className="grid grid-cols-[minmax(0,1fr)] gap-3"
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <BackLink
            href={`/projetos/${projectId}`}
            label={result.project.name}
          />
          <span className="text-muted-foreground" aria-hidden>
            /
          </span>
          <h1 className="font-display text-xl font-semibold">Tarefas</h1>
          <ProjectTabs projectId={projectId} current="tarefas" />
          {result.project.archived ? (
            <p className="text-muted-foreground text-sm">
              Projeto arquivado: as tarefas são só leitura.
            </p>
          ) : null}
        </div>
        {canCreate ? (
          <Button asChild>
            {/* Link comum: a rota interceptada do painel (`[numero]`) capturaria `nova` na navegação suave. */}
            <a href={`${basePath}/nova`}>
              <Plus className="size-4" aria-hidden />
              Nova tarefa
            </a>
          </Button>
        ) : null}
      </header>
      <TaskListView
        projectId={projectId}
        basePath={basePath}
        filters={filters}
        result={result}
        timeZone={actor.organization.timezone}
        canCreate={canCreate}
        canBatch={canBatch}
      />
    </PageContainer>
  );
}

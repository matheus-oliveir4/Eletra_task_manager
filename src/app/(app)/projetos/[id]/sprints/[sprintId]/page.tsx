import { Zap } from "lucide-react";
import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { EmptyState } from "@/components/feedback/empty-state";
import { NewSprintDialog } from "@/components/sprints/new-sprint-dialog";
import { SprintActionsMenu } from "@/components/sprints/sprint-actions-menu";
import { SprintHeader } from "@/components/sprints/sprint-header";
import { SprintIndicators } from "@/components/sprints/sprint-indicators";
import { prepareSprintGroups } from "@/components/sprints/sprint-rows";
import { TaskListView } from "@/components/tasks/task-list-view";
import { todayInTimeZone } from "@/lib/tasks";
import { idSchema } from "@/lib/validation/common";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { requireUser } from "@/server/auth/session";
import { DomainError } from "@/server/errors";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getSprintPage } from "@/server/sprints/queries";
import { listProjectMembers, listTasks } from "@/server/tasks/queries";

// O acesso, a sprint e as tarefas são lidos a cada requisição; nada desta página vai para cache.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string; sprintId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const NOT_FOUND_TITLE = "Sprint não encontrada";

/** O nome da sprint só aparece depois da checagem de acesso; sem acesso o título é genérico. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, sprintId } = await params;
  const ids = [idSchema.safeParse(id), idSchema.safeParse(sprintId)];
  if (!ids[0]!.success || !ids[1]!.success) return { title: NOT_FOUND_TITLE };
  try {
    const page = await getSprintPage(
      await requireUser(),
      ids[0]!.data,
      ids[1]!.data,
    );
    return { title: `${page.sprint.name} — ${page.project.name}` };
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND")
      return { title: NOT_FOUND_TITLE };
    throw error;
  }
}

export default async function SprintPageRoute({ params, searchParams }: Props) {
  const actor = await requireUser();
  const route = await params;
  const projectId = routeIdOrNotFound(route.id);
  const sprintId = routeIdOrNotFound(route.sprintId);
  const query = await searchParams;
  // A sprint vem da rota: `sprint` na URL é ignorado e agrupar por sprint não faz sentido aqui.
  const filters = parseTaskListFilters({
    ...query,
    sprint: undefined,
    agrupar: query.agrupar === "sprint" ? undefined : query.agrupar,
  });
  const [page, result, members] = await orNotFound(
    Promise.all([
      getSprintPage(actor, projectId, sprintId),
      listTasks(actor, projectId, { ...filters, sprint: sprintId }),
      listProjectMembers(actor, projectId),
    ]),
  );
  const { sprint } = page;
  const open = sprint.status === "PLANNED" || sprint.status === "ACTIVE";
  // Encerrada, cancelada ou projeto arquivado: tudo só leitura (sem edição na célula, mover, lote ou criação).
  const readOnly = !open || page.project.archived;
  const groups = prepareSprintGroups(result.groups, {
    endsOn: todayInTimeZone(sprint.timeZone, sprint.endsAt),
    addedAfterStart: page.addedAfterStart,
    warnDue: open,
    readOnly,
  });
  const empty = (
    <EmptyState
      icon={Zap}
      title="Nenhuma tarefa nesta sprint"
      description={
        open && page.can.plan && !readOnly
          ? "Inclua tarefas pelo Backlog: marque as tarefas e use Adicionar à sprint."
          : "Nenhuma tarefa participou deste ciclo."
      }
    />
  );
  return (
    <PageContainer
      variant="trabalho"
      className="grid grid-cols-[minmax(0,1fr)] gap-3"
    >
      <SprintHeader
        projectId={projectId}
        sprint={sprint}
        actions={
          <div className="flex items-center gap-2">
            <SprintActionsMenu
              projectId={projectId}
              sprint={sprint}
              members={members}
              canManage={page.can.manage && !page.project.archived}
            />
            {page.can.create ? (
              <NewSprintDialog
                projectId={projectId}
                members={members}
                defaultOwnerId={actor.id}
                timeZone={actor.organization.timezone}
                variant="outline"
              />
            ) : null}
          </div>
        }
      />
      {page.project.archived ? (
        <p className="text-muted-foreground text-sm">
          Projeto arquivado: a sprint e as tarefas são só leitura.
        </p>
      ) : null}
      <SprintIndicators
        counts={page.counts}
        estimateMinutes={page.estimateMinutes}
        addedAfterStart={page.addedAfterStart.length}
      />
      <TaskListView
        projectId={projectId}
        basePath={`/projetos/${projectId}/sprints/${sprintId}`}
        filters={filters}
        result={{ ...result, groups }}
        timeZone={actor.organization.timezone}
        // Criar tarefa aqui a deixaria fora da sprint: a criação fica na página de Tarefas.
        canCreate={false}
        canBatch={result.canBatch && !readOnly}
        showSprint={false}
        emptyState={empty}
      />
    </PageContainer>
  );
}

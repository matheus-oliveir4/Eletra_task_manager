import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/app-shell/page-container";
import { BackLink } from "@/components/tasks/back-link";
import { BatchSelection } from "@/components/tasks/batch-selection";
import { DensityProvider } from "@/components/tasks/density-scope";
import { FilterChips } from "@/components/tasks/filter-chips";
import { TaskToolbar } from "@/components/tasks/task-toolbar";
import { TaskTable } from "@/components/tasks/task-table";
import { Button } from "@/components/ui/button";
import { filterChips } from "@/lib/task-filter-chips";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getUiPrefs } from "@/server/ui-prefs";
import { TASK_LIST_LIMIT, listTasks } from "@/server/tasks/queries";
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
  const { densidade } = await getUiPrefs();
  const filtered = Boolean(
    filters.q ||
    filters.listId ||
    filters.assignee ||
    filters.statusId ||
    filters.priority ||
    filters.dueFrom ||
    filters.dueTo ||
    filters.blocked ||
    filters.waiting ||
    filters.overdue ||
    filters.labelIds?.length ||
    filters.fieldFilters?.length,
  );
  const canCreate =
    result.canCreate && !filters.archived && result.lists.length > 0;
  // D31: lote só nas tarefas ativas (a lista de arquivadas é só leitura).
  const canBatch = result.canBatch && !filters.archived;

  const basePath = `/projetos/${projectId}/tarefas`;
  const view = filters.view;
  const { chips, clearHref, count } = filterChips(
    filters,
    {
      lists: result.lists,
      statuses: result.statuses,
      members: result.members,
      labels: result.labels,
      fields: result.filterFields,
    },
    { basePath, view },
  );

  return (
    <DensityProvider initial={densidade}>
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
            {result.project.archived ? (
              <p className="text-muted-foreground text-sm">
                Projeto arquivado: as tarefas são só leitura.
              </p>
            ) : null}
          </div>
          {canCreate ? (
            <Button asChild>
              <Link href={`${basePath}/nova`}>
                <Plus className="size-4" aria-hidden />
                Nova tarefa
              </Link>
            </Button>
          ) : null}
        </header>
        <TaskToolbar
          basePath={basePath}
          filters={filters}
          view={view}
          activeCount={count}
          lists={result.lists}
          statuses={result.statuses}
          members={result.members}
          labels={result.labels}
          fields={result.filterFields}
        />
        <FilterChips chips={chips} clearHref={clearHref} />
        {result.truncated ? (
          <p className="text-muted-foreground text-sm" role="note">
            Mostrando as {TASK_LIST_LIMIT} primeiras tarefas. Refine os filtros
            para ver as demais.
          </p>
        ) : null}
        <BatchSelection
          projectId={projectId}
          enabled={canBatch}
          options={{
            statuses: result.statuses,
            lists: result.lists,
            members: result.members,
            labels: result.labels,
          }}
          timeZone={actor.organization.timezone}
        >
          <TaskTable
            projectId={projectId}
            groups={result.groups}
            filtered={filtered}
            archived={filters.archived}
            canCreate={canCreate}
            selectable={canBatch}
            groupBy={filters.groupBy}
            lists={result.lists}
            defaultListId={filters.listId}
          />
        </BatchSelection>
      </PageContainer>
    </DensityProvider>
  );
}

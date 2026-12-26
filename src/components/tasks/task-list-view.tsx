import type { ReactNode } from "react";
import { FilterChips } from "@/components/tasks/filter-chips";
import { BatchSelection } from "@/components/tasks/batch-selection";
import { TaskBoard } from "@/components/tasks/task-board";
import { TaskOrderRegistrar } from "@/components/tasks/task-order";
import { TaskTable } from "@/components/tasks/task-table";
import { TaskToolbar } from "@/components/tasks/task-toolbar";
import { boardColumns } from "@/lib/task-board";
import { filterChips } from "@/lib/task-filter-chips";
import type { TaskListFilters } from "@/lib/validation/tasks";
import { TASK_LIST_LIMIT, type TaskListResult } from "@/server/tasks/queries";

/**
 * Barra de ferramentas, chips, lista ou quadro de uma consulta de tarefas, comum à página de Tarefas e à
 * página da sprint. Quem chama decide o que a pessoa pode (`canCreate`, `canBatch`) e se o filtro de sprint
 * faz sentido (`showSprint`: não faz na página da sprint, que já é uma sprint).
 */
export function TaskListView({
  projectId,
  basePath,
  filters,
  result,
  timeZone,
  canCreate,
  canBatch,
  showSprint = true,
  emptyState,
}: {
  projectId: string;
  basePath: string;
  filters: TaskListFilters;
  result: TaskListResult;
  timeZone: string;
  canCreate: boolean;
  canBatch: boolean;
  showSprint?: boolean;
  /** Estado vazio próprio (sem filtro nem arquivadas), no lugar do "Nenhuma tarefa ainda". */
  emptyState?: ReactNode;
}) {
  const filtered = Boolean(
    filters.q ||
    filters.listId ||
    filters.assignee ||
    filters.statusId ||
    filters.sprint ||
    filters.priority ||
    filters.dueFrom ||
    filters.dueTo ||
    filters.blocked ||
    filters.waiting ||
    filters.overdue ||
    filters.labelIds?.length ||
    filters.fieldFilters?.length,
  );
  const view = filters.view;
  // Quadro só com tarefas: sem nenhuma, vale o estado vazio da lista (com a criação completa).
  const board = view === "quadro" && result.groups.length > 0;
  const { chips, clearHref, count } = filterChips(
    filters,
    {
      lists: result.lists,
      statuses: result.statuses,
      members: result.members,
      sprints: result.sprints,
      labels: result.labels,
      fields: result.filterFields,
    },
    { basePath, view },
  );
  return (
    <>
      <TaskToolbar
        basePath={basePath}
        filters={filters}
        view={view}
        activeCount={count}
        lists={result.lists}
        statuses={result.statuses}
        members={result.members}
        sprints={result.sprints}
        showSprint={showSprint}
        labels={result.labels}
        fields={result.filterFields}
      />
      <TaskOrderRegistrar
        numbers={result.groups.flatMap((group) =>
          group.rows.map((row) => row.number),
        )}
      />
      <FilterChips chips={chips} clearHref={clearHref} />
      {result.truncated ? (
        <p className="text-muted-foreground text-sm" role="note">
          Mostrando as {TASK_LIST_LIMIT} primeiras tarefas. Refine os filtros
          para ver as demais.
        </p>
      ) : null}
      {board ? (
        <TaskBoard
          projectId={projectId}
          columns={boardColumns(
            result.groups,
            result.statuses,
            filters.groupBy,
          )}
          statuses={result.statuses}
          // Mover é andamento (Editar); por lista não há mover (D-L3).
          movable={canBatch && filters.groupBy === "status"}
          footerCreate={canCreate && filters.groupBy === "list"}
        />
      ) : (
        <BatchSelection
          projectId={projectId}
          enabled={canBatch}
          options={{
            statuses: result.statuses,
            lists: result.lists,
            members: result.members,
            labels: result.labels,
          }}
          timeZone={timeZone}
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
            statuses={result.statuses}
            members={result.members}
            labels={result.labels}
            columns={result.columns}
            sums={result.sums}
            canConfigureFields={result.canConfigureFields}
            emptyState={emptyState}
          />
        </BatchSelection>
      )}
    </>
  );
}

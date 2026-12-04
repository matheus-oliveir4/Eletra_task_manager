import { Archive, ListTodo, SearchX } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { SelectGroupCheckbox } from "@/components/tasks/batch-selection";
import { TaskCard, TaskTableRows } from "@/components/tasks/task-row";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TaskGroup } from "@/server/tasks/queries";

type Props = {
  projectId: string;
  groups: TaskGroup[];
  filtered: boolean;
  archived: boolean;
  canCreate: boolean;
  /** D31: caixas de seleção para o lote (dentro de `BatchSelection`). */
  selectable?: boolean;
};

function Empty({
  filtered,
  archived,
  canCreate,
}: Omit<Props, "groups" | "projectId" | "selectable">) {
  if (filtered)
    return (
      <EmptyState
        icon={SearchX}
        title="Nenhuma tarefa encontrada"
        description="Tente outro termo ou limpe os filtros."
      />
    );
  if (archived)
    return (
      <EmptyState
        icon={Archive}
        title="Nenhuma tarefa arquivada"
        description="Tarefas arquivadas aparecem aqui e podem ser restauradas por quem edita o projeto."
      />
    );
  return (
    <EmptyState
      icon={ListTodo}
      title="Nenhuma tarefa ainda"
      description={
        canCreate
          ? "Tarefas e subtarefas do projeto, com responsável, prazo e status. Crie a primeira com a criação rápida acima ou com o botão Nova tarefa."
          : "Tarefas e subtarefas do projeto, com responsável, prazo e status. Quando alguém criar tarefas neste projeto, elas aparecem aqui."
      }
    />
  );
}

const countLabel = (count: number) =>
  count === 1 ? "1 tarefa" : `${count} tarefas`;

/** Tarefas principais agrupadas (por lista ou status): tabela no desktop, cartões no celular. */
export function TaskTable({
  projectId,
  groups,
  selectable = false,
  ...empty
}: Props) {
  if (groups.length === 0) return <Empty {...empty} />;
  return (
    <div className="grid gap-8">
      {groups.map((group) => {
        const headingId = `grupo-${group.key}`;
        return (
          <section
            key={group.key}
            aria-labelledby={headingId}
            className="grid gap-3"
          >
            <div className="flex items-center gap-3">
              {selectable ? (
                <SelectGroupCheckbox rows={group.rows} label={group.label} />
              ) : null}
              <h2
                id={headingId}
                tabIndex={-1}
                className="font-display focus-visible:ring-ring/50 flex items-baseline gap-2 rounded-sm text-lg font-semibold outline-none focus-visible:ring-3"
              >
                {group.label}
                <span className="text-muted-foreground text-sm font-normal">
                  {countLabel(group.rows.length)}
                </span>
              </h2>
            </div>
            <div className="hidden rounded-lg border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    {selectable ? (
                      <TableHead className="w-10">
                        <span className="sr-only">Seleção</span>
                      </TableHead>
                    ) : null}
                    <TableHead>Tarefa</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead>Prioridade</TableHead>
                    <TableHead>Vencimento</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {group.rows.map((row) => (
                    <TaskTableRows
                      key={row.id}
                      row={row}
                      projectId={projectId}
                      selectable={selectable}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="grid gap-3 md:hidden" aria-label={group.label}>
              {group.rows.map((row) => (
                <TaskCard
                  key={row.id}
                  row={row}
                  projectId={projectId}
                  selectable={selectable}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

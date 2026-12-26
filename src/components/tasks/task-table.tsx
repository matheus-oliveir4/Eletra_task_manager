import { Archive, ListTodo, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { DensityScope } from "@/components/tasks/density-scope";
import { ListEditingProvider } from "@/components/tasks/list-editing";
import { QuickCreate } from "@/components/tasks/quick-create";
import { TaskGroupSection } from "@/components/tasks/task-group";
import type { TaskGroupBy } from "@/lib/validation/tasks";
import type { ListColumn } from "@/server/tasks/list-columns";
import type { LabelChip, TaskGroup } from "@/server/tasks/queries";

type Props = {
  projectId: string;
  groups: TaskGroup[];
  filtered: boolean;
  archived: boolean;
  canCreate: boolean;
  /** D31: caixas de seleção para o lote (dentro de `BatchSelection`). */
  selectable?: boolean;
  /** Agrupamento atual: o rodapé de criação só existe por lista (a action não recebe status). */
  groupBy?: TaskGroupBy;
  /** Listas ativas e a do filtro, para a criação rápida completa do estado vazio. */
  lists?: { id: string; name: string }[];
  /** Opções da edição na célula. */
  statuses?: { id: string; name: string }[];
  members?: { id: string; name: string }[];
  labels?: LabelChip[];
  /** Campos personalizados ativos: uma coluna cada, e a soma por grupo (`sums[group.key][fieldId]`). */
  columns?: ListColumn[];
  sums?: Record<string, Record<string, string>>;
  /** R4: "+" no cabeçalho para criar coluna (Administrar o projeto). */
  canConfigureFields?: boolean;
  /** Troca o estado vazio "Nenhuma tarefa ainda" (sem filtro nem arquivadas), ex.: na página da sprint. */
  emptyState?: ReactNode;
};

function Empty({
  projectId,
  filtered,
  archived,
  canCreate,
  lists = [],
  emptyState,
}: Pick<
  Props,
  "projectId" | "filtered" | "archived" | "canCreate" | "lists" | "emptyState"
>) {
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
  if (emptyState) return emptyState;
  return (
    <div className="grid gap-4">
      <EmptyState
        icon={ListTodo}
        title="Nenhuma tarefa ainda"
        description={
          canCreate
            ? "Tarefas e subtarefas do projeto, com responsável, prazo e status. Crie a primeira com o campo abaixo ou com o botão Nova tarefa."
            : "Tarefas e subtarefas do projeto, com responsável, prazo e status. Quando alguém criar tarefas neste projeto, elas aparecem aqui."
        }
      />
      {canCreate ? <QuickCreate projectId={projectId} lists={lists} /> : null}
    </div>
  );
}

/** Tarefas principais agrupadas (por lista ou status): tabela no desktop, cartões no celular. */
export function TaskTable({
  projectId,
  groups,
  selectable = false,
  groupBy = "list",
  statuses = [],
  members = [],
  labels = [],
  columns = [],
  sums = {},
  canConfigureFields = false,
  ...empty
}: Props) {
  if (groups.length === 0) return <Empty projectId={projectId} {...empty} />;
  const footerCreate = empty.canCreate && !empty.archived && groupBy === "list";
  return (
    <ListEditingProvider statuses={statuses} members={members} labels={labels}>
      <DensityScope className="grid grid-cols-[minmax(0,1fr)] gap-6">
        {groups.map((group) => (
          <TaskGroupSection
            key={group.key}
            projectId={projectId}
            group={group}
            selectable={selectable}
            footerCreate={footerCreate}
            columns={columns}
            sums={sums[group.key] ?? {}}
            canConfigureFields={canConfigureFields}
          />
        ))}
      </DensityScope>
    </ListEditingProvider>
  );
}

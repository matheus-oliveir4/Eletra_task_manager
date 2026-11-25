import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { controlClassName } from "@/components/ui/control-styles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROJECT_PRIORITIES, PROJECT_PRIORITY_LABELS } from "@/lib/projects";
import type { TaskListFilters } from "@/lib/validation/tasks";

type Option = { id: string; name: string };

const assigneeValue = (assignee: string | undefined) =>
  assignee === "me" ? "eu" : assignee === "none" ? "nenhum" : (assignee ?? "");

function Select({
  id,
  label,
  name,
  value,
  children,
}: {
  id: string;
  label: string;
  name: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        name={name}
        defaultValue={value}
        className={controlClassName}
      >
        {children}
      </select>
    </div>
  );
}

function Check({
  id,
  name,
  checked,
  label,
}: {
  id: string;
  name: string;
  checked: boolean;
  label: string;
}) {
  return (
    <label
      htmlFor={id}
      className="flex h-9 items-center gap-2 text-sm font-medium"
    >
      <input
        id={id}
        type="checkbox"
        name={name}
        value="1"
        defaultChecked={checked}
        className="accent-primary size-4"
      />
      {label}
    </label>
  );
}

/** Filtros por GET: funcionam sem JS e o endereço pode ser compartilhado. */
export function TaskFilters({
  filters,
  lists,
  statuses,
  members,
}: {
  filters: TaskListFilters;
  lists: Option[];
  statuses: Option[];
  members: Option[];
}) {
  return (
    <form
      method="get"
      role="search"
      aria-label="Filtrar tarefas"
      className="bg-muted/30 grid gap-4 rounded-lg border p-4"
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="filtro-tarefas-q">Buscar</Label>
          <Input
            id="filtro-tarefas-q"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={filters.q}
            placeholder="Título, descrição ou número (T-12)"
          />
        </div>
        <Select
          id="filtro-tarefas-agrupar"
          label="Agrupar por"
          name="agrupar"
          value={filters.groupBy === "status" ? "status" : "lista"}
        >
          <option value="lista">Lista</option>
          <option value="status">Status</option>
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Select
          id="filtro-tarefas-lista"
          label="Lista"
          name="lista"
          value={filters.listId ?? ""}
        >
          <option value="">Todas</option>
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
        </Select>
        <Select
          id="filtro-tarefas-resp"
          label="Responsável"
          name="resp"
          value={assigneeValue(filters.assignee)}
        >
          <option value="">Todos</option>
          <option value="eu">Eu</option>
          <option value="nenhum">Sem responsável</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </Select>
        <Select
          id="filtro-tarefas-status"
          label="Status"
          name="status"
          value={filters.statusId ?? ""}
        >
          <option value="">Todos</option>
          {statuses.map((status) => (
            <option key={status.id} value={status.id}>
              {status.name}
            </option>
          ))}
        </Select>
        <Select
          id="filtro-tarefas-prioridade"
          label="Prioridade"
          name="prioridade"
          value={filters.priority ?? ""}
        >
          <option value="">Todas</option>
          {PROJECT_PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PROJECT_PRIORITY_LABELS[priority]}
            </option>
          ))}
        </Select>
        <div className="grid gap-1.5">
          <Label htmlFor="filtro-tarefas-de">Vence a partir de</Label>
          <Input
            id="filtro-tarefas-de"
            name="de"
            type="date"
            defaultValue={filters.dueFrom}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="filtro-tarefas-ate">Vence até</Label>
          <Input
            id="filtro-tarefas-ate"
            name="ate"
            type="date"
            defaultValue={filters.dueTo}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Check
          id="filtro-tarefas-atrasadas"
          name="atrasadas"
          checked={filters.overdue}
          label="Atrasadas"
        />
        <Check
          id="filtro-tarefas-bloqueadas"
          name="bloqueadas"
          checked={filters.blocked}
          label="Bloqueadas"
        />
        <Check
          id="filtro-tarefas-arquivadas"
          name="arquivadas"
          checked={filters.archived}
          label="Somente arquivadas"
        />
        <Button type="submit" variant="secondary" className="sm:ml-auto">
          <Search className="size-4" aria-hidden />
          Filtrar
        </Button>
      </div>
    </form>
  );
}

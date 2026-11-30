import { Search } from "lucide-react";
import { SelectField } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROJECT_PRIORITIES, PROJECT_PRIORITY_LABELS } from "@/lib/projects";
import type { TaskListFilters } from "@/lib/validation/tasks";

type Option = { id: string; name: string };

const assigneeValue = (assignee: string | undefined) =>
  assignee === "me" ? "eu" : assignee === "none" ? "nenhum" : (assignee ?? "");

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
      <Checkbox id={id} name={name} value="1" defaultChecked={checked} />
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
        <SelectField
          id="filtro-tarefas-agrupar"
          label="Agrupar por"
          name="agrupar"
          defaultValue={filters.groupBy === "status" ? "status" : "lista"}
          options={[
            { value: "lista", label: "Lista" },
            { value: "status", label: "Status" },
          ]}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <SelectField
          id="filtro-tarefas-lista"
          label="Lista"
          name="lista"
          defaultValue={filters.listId ?? ""}
          options={[
            { value: "", label: "Todas" },
            ...lists.map((list) => ({ value: list.id, label: list.name })),
          ]}
        />
        <SelectField
          id="filtro-tarefas-resp"
          label="Responsável"
          name="resp"
          defaultValue={assigneeValue(filters.assignee)}
          options={[
            { value: "", label: "Todos" },
            { value: "eu", label: "Eu" },
            { value: "nenhum", label: "Sem responsável" },
            ...members.map((member) => ({
              value: member.id,
              label: member.name,
            })),
          ]}
        />
        <SelectField
          id="filtro-tarefas-status"
          label="Status"
          name="status"
          defaultValue={filters.statusId ?? ""}
          options={[
            { value: "", label: "Todos" },
            ...statuses.map((status) => ({
              value: status.id,
              label: status.name,
            })),
          ]}
        />
        <SelectField
          id="filtro-tarefas-prioridade"
          label="Prioridade"
          name="prioridade"
          defaultValue={filters.priority ?? ""}
          options={[
            { value: "", label: "Todas" },
            ...PROJECT_PRIORITIES.map((priority) => ({
              value: priority,
              label: PROJECT_PRIORITY_LABELS[priority],
            })),
          ]}
        />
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

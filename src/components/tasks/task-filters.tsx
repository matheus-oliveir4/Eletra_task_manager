import { Search } from "lucide-react";
import { SelectField } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { LabelChip } from "@/components/tasks/label-chip";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROJECT_PRIORITIES, PROJECT_PRIORITY_LABELS } from "@/lib/projects";
import type { TaskListFilters } from "@/lib/validation/tasks";
import type {
  FilterField,
  LabelChip as LabelOption,
} from "@/server/tasks/queries";

type Option = { id: string; name: string };

const assigneeValue = (assignee: string | undefined) =>
  assignee === "me" ? "eu" : assignee === "none" ? "nenhum" : (assignee ?? "");

function Check({
  id,
  name,
  checked,
  label,
  value = "1",
}: {
  id: string;
  name: string;
  checked: boolean;
  label: string;
  value?: string;
}) {
  return (
    <label
      htmlFor={id}
      className="flex h-9 items-center gap-2 text-sm font-medium"
    >
      <Checkbox id={id} name={name} value={value} defaultChecked={checked} />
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
  labels = [],
  fields = [],
}: {
  filters: TaskListFilters;
  lists: Option[];
  statuses: Option[];
  members: Option[];
  /** Etiquetas ativas (D25). */
  labels?: LabelOption[];
  /** Campos ativos de seleção e caixa de seleção (R3). */
  fields?: FilterField[];
}) {
  const fieldValue = (fieldId: string) =>
    filters.fieldFilters?.find((filter) => filter.fieldId === fieldId)?.value ??
    "";
  const selects = fields.filter((field) => field.type !== "CHECKBOX");
  const checks = fields.filter((field) => field.type === "CHECKBOX");
  const labelIds = new Set(filters.labelIds ?? []);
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
        {selects.map((field) => (
          <SelectField
            key={field.id}
            id={`filtro-tarefas-campo-${field.id}`}
            label={field.name}
            name={`campo.${field.id}`}
            defaultValue={fieldValue(field.id)}
            options={[
              { value: "", label: "Todas" },
              ...field.options.map((option) => ({
                value: option.id,
                label: option.label,
              })),
            ]}
          />
        ))}
      </div>
      {labels.length > 0 ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Etiquetas</legend>
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {labels.map((label) => {
              const id = `filtro-tarefas-etiqueta-${label.id}`;
              return (
                <li key={label.id}>
                  <label
                    htmlFor={id}
                    className="flex min-h-9 cursor-pointer items-center gap-2"
                  >
                    <Checkbox
                      id={id}
                      name="etiqueta"
                      value={label.id}
                      defaultChecked={labelIds.has(label.id)}
                    />
                    <LabelChip name={label.name} color={label.color} />
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="text-muted-foreground text-sm">
            Mostra as tarefas com qualquer das etiquetas marcadas.
          </p>
        </fieldset>
      ) : null}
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
          id="filtro-tarefas-aguardando"
          name="aguardando"
          checked={filters.waiting}
          label="Aguardando dependência"
        />
        <Check
          id="filtro-tarefas-arquivadas"
          name="arquivadas"
          checked={filters.archived}
          label="Somente arquivadas"
        />
        {checks.map((field) => (
          <Check
            key={field.id}
            id={`filtro-tarefas-campo-${field.id}`}
            name={`campo.${field.id}`}
            value="true"
            checked={fieldValue(field.id) === "true"}
            label={field.name}
          />
        ))}
        <Button type="submit" variant="secondary" className="sm:ml-auto">
          <Search className="size-4" aria-hidden />
          Filtrar
        </Button>
      </div>
    </form>
  );
}

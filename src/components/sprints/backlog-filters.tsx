import { Search } from "lucide-react";
import { SelectField } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import {
  BACKLOG_FLAG_LABELS,
  assigneeToParam,
  flagToParam,
  type BacklogFilterValues,
} from "@/lib/backlog-filter-chips";
import { PROJECT_PRIORITIES, PROJECT_PRIORITY_LABELS } from "@/lib/projects";

const FLAGS = ["noAssignee", "noEstimate", "noDescription"] as const;

/** Filtros do backlog por GET (o endereço pode ser compartilhado); vai dentro do popover da barra. */
export function BacklogFilters({
  filters,
  members,
}: {
  filters: BacklogFilterValues;
  members: Array<{ id: string; name: string }>;
}) {
  return (
    <form
      method="get"
      role="search"
      aria-label="Filtrar o backlog"
      className="@container grid gap-4"
    >
      <div className="grid gap-3 @md:grid-cols-3">
        <SelectField
          id="filtro-backlog-resp"
          label="Responsável"
          name="resp"
          defaultValue={assigneeToParam(filters.assigneeId)}
          options={[
            { value: "", label: "Todos" },
            { value: "nenhum", label: "Sem responsável" },
            ...members.map((member) => ({
              value: member.id,
              label: member.name,
            })),
          ]}
        />
        <SelectField
          id="filtro-backlog-prioridade"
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
        <SelectField
          id="filtro-backlog-marcador"
          label="Marcador"
          name="marcador"
          defaultValue={flagToParam(filters.flag)}
          options={[
            { value: "", label: "Todos" },
            ...FLAGS.map((flag) => ({
              value: flagToParam(flag),
              label: BACKLOG_FLAG_LABELS[flag],
            })),
          ]}
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="secondary">
          <Search className="size-4" aria-hidden />
          Filtrar
        </Button>
      </div>
    </form>
  );
}

import { Search } from "lucide-react";
import { SelectField } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS } from "@/lib/projects";
import type { ProjectListFilters } from "@/lib/validation/projects";

/** Filtros da lista por GET: funcionam sem JS e o endereço pode ser compartilhado. */
export function ProjectsFilters({
  filters,
  spaces,
}: {
  filters: ProjectListFilters;
  /** Só espaços com algum projeto visível (D11). */
  spaces: { id: string; name: string }[];
}) {
  return (
    <form
      method="get"
      role="search"
      aria-label="Filtrar projetos"
      className="grid gap-3 sm:grid-cols-2 lg:flex lg:items-end"
    >
      <div className="grid min-w-0 gap-1.5 lg:min-w-56 lg:flex-1">
        <Label htmlFor="filtro-projetos-q">Buscar por nome</Label>
        <Input
          id="filtro-projetos-q"
          name="q"
          defaultValue={filters.q}
          type="search"
          maxLength={100}
        />
      </div>
      <SelectField
        id="filtro-projetos-espaco"
        label="Espaço"
        name="espaco"
        defaultValue={filters.spaceId ?? ""}
        options={[
          { value: "", label: "Todos" },
          ...spaces.map((space) => ({
            value: space.id,
            label: space.name,
          })),
        ]}
      />
      <SelectField
        id="filtro-projetos-situacao"
        label="Situação"
        name="situacao"
        defaultValue={filters.status ?? ""}
        options={[
          { value: "", label: "Todas" },
          ...PROJECT_STATUSES.map((value) => ({
            value: value,
            label: PROJECT_STATUS_LABELS[value],
          })),
        ]}
      />
      <label
        htmlFor="filtro-projetos-arquivados"
        className="flex h-9 items-center gap-2 text-sm font-medium"
      >
        <Checkbox
          id="filtro-projetos-arquivados"
          name="arquivados"
          value="1"
          defaultChecked={filters.archived}
        />
        Somente arquivados
      </label>
      <Button type="submit" variant="secondary">
        <Search className="size-4" aria-hidden />
        Filtrar
      </Button>
    </form>
  );
}

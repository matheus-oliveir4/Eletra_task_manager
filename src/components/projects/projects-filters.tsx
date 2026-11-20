import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { controlClassName } from "@/components/ui/control-styles";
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
      <div className="grid gap-1.5">
        <Label htmlFor="filtro-projetos-espaco">Espaço</Label>
        <select
          id="filtro-projetos-espaco"
          name="espaco"
          defaultValue={filters.spaceId ?? ""}
          className={controlClassName}
        >
          <option value="">Todos</option>
          {spaces.map((space) => (
            <option key={space.id} value={space.id}>
              {space.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="filtro-projetos-situacao">Situação</Label>
        <select
          id="filtro-projetos-situacao"
          name="situacao"
          defaultValue={filters.status ?? ""}
          className={controlClassName}
        >
          <option value="">Todas</option>
          {PROJECT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {PROJECT_STATUS_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      <label
        htmlFor="filtro-projetos-arquivados"
        className="flex h-9 items-center gap-2 text-sm font-medium"
      >
        <input
          id="filtro-projetos-arquivados"
          type="checkbox"
          name="arquivados"
          value="1"
          defaultChecked={filters.archived}
          className="accent-primary size-4"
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

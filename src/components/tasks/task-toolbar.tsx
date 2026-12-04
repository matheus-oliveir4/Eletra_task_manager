import { Search } from "lucide-react";
import Link from "next/link";
import { DensityToggle } from "@/components/tasks/density-toggle";
import { FilterPopover } from "@/components/tasks/filter-popover";
import { GroupBySelect } from "@/components/tasks/group-by-select";
import { TaskFilters } from "@/components/tasks/task-filters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  groupByHref,
  listTabHref,
  searchFormFields,
} from "@/lib/task-filter-chips";
import type { TaskListFilters } from "@/lib/validation/tasks";

/**
 * Barra de ferramentas da lista (L3), numa linha que quebra no celular: aba Lista, busca, Filtro (popover)
 * agrupamento e densidade. Cada envio mantém os outros parâmetros da URL.
 */
export function TaskToolbar({
  basePath,
  filters,
  view,
  activeCount,
  ...options
}: {
  basePath: string;
  filters: TaskListFilters;
  /** Valor atual de `visao`, se houver. */
  view?: string;
  /** Filtros ativos no popover (sem a busca). */
  activeCount: number;
} & Omit<Parameters<typeof TaskFilters>[0], "filters" | "view">) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <nav aria-label="Visualização">
        <Link
          href={listTabHref(basePath, filters)}
          aria-current="page"
          className="bg-muted text-foreground focus-visible:ring-ring/50 inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-3"
        >
          Lista
        </Link>
      </nav>
      <form
        method="get"
        role="search"
        aria-label="Buscar tarefas"
        className="flex min-w-0 grow basis-56 items-center gap-1 sm:max-w-md"
      >
        {searchFormFields(filters, view).map(([name, value], index) => (
          <input
            key={`${name}-${index}`}
            type="hidden"
            name={name}
            value={value}
          />
        ))}
        <Input
          name="q"
          type="search"
          aria-label="Buscar tarefas"
          maxLength={100}
          defaultValue={filters.q}
          placeholder="Título, descrição ou número (T-12)"
        />
        <Button type="submit" variant="outline" size="icon" aria-label="Buscar">
          <Search aria-hidden />
        </Button>
      </form>
      <FilterPopover activeCount={activeCount}>
        <TaskFilters filters={filters} view={view} {...options} />
      </FilterPopover>
      <div className="flex items-center gap-3 sm:ml-auto">
        <GroupBySelect
          value={filters.groupBy}
          hrefs={{
            list: groupByHref(basePath, filters, view, "list"),
            status: groupByHref(basePath, filters, view, "status"),
          }}
        />
        <DensityToggle />
      </div>
    </div>
  );
}

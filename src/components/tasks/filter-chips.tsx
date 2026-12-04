import { X } from "lucide-react";
import Link from "next/link";
import type { FilterChip } from "@/lib/task-filter-chips";

/** Filtros ativos como chips removíveis (links GET), com "Limpar filtros". Sem filtros, nada. */
export function FilterChips({
  chips,
  clearHref,
}: {
  chips: FilterChip[];
  clearHref: string;
}) {
  if (chips.length === 0) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
      <ul
        aria-label="Filtros ativos"
        className="flex max-w-full min-w-0 flex-wrap gap-1.5"
      >
        {chips.map((chip) => (
          <li key={chip.key} className="max-w-full min-w-0">
            <Link
              href={chip.href}
              aria-label={`Remover filtro ${chip.label}`}
              title={chip.label}
              className="bg-secondary text-secondary-foreground hover:bg-secondary/80 focus-visible:ring-ring/50 inline-flex h-6 max-w-full items-center gap-1 rounded-full pr-1.5 pl-2.5 text-xs font-medium outline-none focus-visible:ring-3"
            >
              <span className="truncate">{chip.label}</span>
              <X className="size-3 shrink-0" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={clearHref}
        className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
      >
        Limpar filtros
      </Link>
    </div>
  );
}

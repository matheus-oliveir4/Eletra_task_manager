import { formatDateOnly } from "@/lib/dates";
import { PROJECT_PRIORITY_LABELS } from "@/lib/projects";
import {
  assigneeToParam,
  type TaskGroupBy,
  type TaskListFilters,
} from "@/lib/validation/tasks";

type Option = { id: string; name: string };

/** Nomes reais das opções, para os rótulos dos chips. */
export type FilterLookups = {
  lists: Option[];
  statuses: Option[];
  members: Option[];
  /** Sprints Planejadas e Em andamento do projeto (o filtro "Sprint"). */
  sprints: Option[];
  labels: Option[];
  fields: Array<{
    id: string;
    name: string;
    type: string;
    options: Array<{ id: string; label: string }>;
  }>;
};

export type FilterChip = {
  key: string;
  /** Rótulo completo, também usado no nome acessível ("Status: Em andamento"). */
  label: string;
  /** Endereço da lista sem este filtro (e com todos os outros parâmetros). */
  href: string;
};

type Entry = {
  name: string;
  value: string;
  /** Preenchido nos filtros (e na busca): vira chip. */
  label?: string;
  /** Filtro do popover (a busca fica fora do contador). */
  popover?: boolean;
  /** Estado da tela (agrupar, visao), mantido ao limpar. */
  keep?: boolean;
};

const NOT_FOUND = "não encontrado";

/** Parâmetros atuais da lista, na ordem do formulário, cada filtro com o rótulo do seu chip. */
function entriesOf(
  filters: TaskListFilters,
  lookups: FilterLookups,
  view: string | undefined,
): Entry[] {
  const out: Entry[] = [];
  const filter = (name: string, value: string, label: string) =>
    out.push({ name, value, label, popover: true });
  const nameOf = (list: Option[], id: string, missing: string) =>
    list.find((item) => item.id === id)?.name ?? missing;

  if (filters.q)
    out.push({ name: "q", value: filters.q, label: `Busca: ${filters.q}` });
  // No quadro o padrão é status: lista precisa ser explícita; fora dele, só status vai ao endereço.
  if (filters.groupBy !== "list" || (view === "quadro" && filters.groupBy))
    out.push({ name: "agrupar", value: filters.groupBy, keep: true });
  if (view) out.push({ name: "visao", value: view, keep: true });
  if (filters.listId)
    filter(
      "lista",
      filters.listId,
      `Lista: ${nameOf(lookups.lists, filters.listId, "não encontrada")}`,
    );
  if (filters.assignee) {
    const who =
      filters.assignee === "me"
        ? "Eu"
        : filters.assignee === "none"
          ? "Sem responsável"
          : nameOf(lookups.members, filters.assignee, NOT_FOUND);
    filter("resp", assigneeToParam(filters.assignee), `Responsável: ${who}`);
  }
  if (filters.statusId)
    filter(
      "status",
      filters.statusId,
      `Status: ${nameOf(lookups.statuses, filters.statusId, NOT_FOUND)}`,
    );
  if (filters.sprint)
    filter(
      "sprint",
      filters.sprint,
      `Sprint: ${
        filters.sprint === "backlog"
          ? "Backlog"
          : nameOf(lookups.sprints, filters.sprint, "não encontrada")
      }`,
    );
  if (filters.priority)
    filter(
      "prioridade",
      filters.priority,
      `Prioridade: ${PROJECT_PRIORITY_LABELS[filters.priority]}`,
    );
  if (filters.dueFrom)
    filter(
      "de",
      filters.dueFrom,
      `Vence a partir de: ${formatDateOnly(filters.dueFrom)}`,
    );
  if (filters.dueTo)
    filter("ate", filters.dueTo, `Vence até: ${formatDateOnly(filters.dueTo)}`);
  if (filters.overdue) filter("atrasadas", "1", "Atrasadas");
  if (filters.blocked) filter("bloqueadas", "1", "Bloqueadas");
  if (filters.waiting) filter("aguardando", "1", "Aguardando dependência");
  if (filters.archived) filter("arquivadas", "1", "Somente arquivadas");
  for (const id of filters.labelIds ?? [])
    filter(
      "etiqueta",
      id,
      `Etiqueta: ${nameOf(lookups.labels, id, "não encontrada")}`,
    );
  for (const { fieldId, value } of filters.fieldFilters ?? []) {
    const field = lookups.fields.find((item) => item.id === fieldId);
    const label = !field
      ? "Campo: não encontrado"
      : field.type === "CHECKBOX"
        ? `${field.name}: Sim`
        : `${field.name}: ${
            field.options.find((option) => option.id === value)?.label ??
            "opção não encontrada"
          }`;
    filter(`campo.${fieldId}`, value, label);
  }
  return out;
}

function hrefOf(basePath: string, entries: Entry[]) {
  const query = new URLSearchParams(
    entries.map(({ name, value }) => [name, value]),
  ).toString();
  return query ? `${basePath}?${query}` : basePath;
}

/**
 * Chips dos filtros ativos (e da busca), o endereço de "Limpar filtros" (mantém agrupar e visao) e o
 * número de filtros do popover. Puro: os nomes vêm de `lookups`.
 */
export function filterChips(
  filters: TaskListFilters,
  lookups: FilterLookups,
  { basePath, view }: { basePath: string; view?: string },
): { chips: FilterChip[]; clearHref: string; count: number } {
  const entries = entriesOf(filters, lookups, view);
  const chips = entries.flatMap((entry, index) =>
    entry.label
      ? [
          {
            key: `${entry.name}:${entry.value}`,
            label: entry.label,
            href: hrefOf(
              basePath,
              entries.filter((_, other) => other !== index),
            ),
          },
        ]
      : [],
  );
  return {
    chips,
    clearHref: hrefOf(
      basePath,
      entries.filter((entry) => entry.keep),
    ),
    count: entries.filter((entry) => entry.popover).length,
  };
}

const EMPTY_LOOKUPS: FilterLookups = {
  lists: [],
  statuses: [],
  members: [],
  sprints: [],
  labels: [],
  fields: [],
};

const pairsOf = (entries: Entry[]): Array<[string, string]> =>
  entries.map(({ name, value }) => [name, value]);

/** Campos ocultos do formulário de busca da barra: tudo que a URL tem, menos o `q`. */
export function searchFormFields(
  filters: TaskListFilters,
  view: string | undefined,
) {
  return pairsOf(
    entriesOf(filters, EMPTY_LOOKUPS, view).filter(
      (entry) => entry.name !== "q",
    ),
  );
}

/** Campos ocultos do formulário de filtros (no popover): busca, agrupamento e visão atuais. */
export function filtersFormFields(
  filters: TaskListFilters,
  view: string | undefined,
) {
  return pairsOf(
    entriesOf(filters, EMPTY_LOOKUPS, view).filter(
      (entry) => entry.name === "q" || entry.keep,
    ),
  );
}

/** Endereço da lista com outro agrupamento e os demais parâmetros mantidos. */
export function groupByHref(
  basePath: string,
  filters: TaskListFilters,
  view: string | undefined,
  groupBy: TaskGroupBy,
) {
  return hrefOf(
    basePath,
    entriesOf({ ...filters, groupBy }, EMPTY_LOOKUPS, view),
  );
}

/** Aba Lista: a lista com a busca, os filtros e o agrupamento atuais, sem a visão (`visao`). */
export function listTabHref(basePath: string, filters: TaskListFilters) {
  return hrefOf(basePath, entriesOf(filters, EMPTY_LOOKUPS, undefined));
}

/** Aba Quadro: busca e filtros atuais, agrupado por status (o padrão do quadro). */
export function boardTabHref(basePath: string, filters: TaskListFilters) {
  return hrefOf(
    basePath,
    entriesOf({ ...filters, groupBy: "status" }, EMPTY_LOOKUPS, "quadro"),
  );
}

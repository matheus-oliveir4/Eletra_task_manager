import { z } from "zod";
import {
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABELS,
  type ProjectPriority,
} from "@/lib/projects";
import type { BacklogFlags } from "@/lib/sprints";
import { idSchema } from "@/lib/validation/common";

type Member = { id: string; name: string };
type Flag = keyof BacklogFlags;

export type BacklogFilterValues = {
  /** Id da pessoa ou "none" (sem responsável). */
  assigneeId?: string;
  priority?: ProjectPriority;
  flag?: Flag;
};

export type BacklogChip = { key: string; label: string; href: string };

/** Parâmetro `marcador` da URL ↔ marca do backlog. */
const FLAG_PARAMS: Record<string, Flag> = {
  "sem-responsavel": "noAssignee",
  "sem-estimativa": "noEstimate",
  "sem-descricao": "noDescription",
};

export const BACKLOG_FLAG_LABELS: Record<Flag, string> = {
  noAssignee: "Sem responsável",
  noEstimate: "Sem estimativa",
  noDescription: "Sem descrição",
};

const FLAG_TO_PARAM = Object.fromEntries(
  Object.entries(FLAG_PARAMS).map(([param, flag]) => [flag, param]),
) as Record<Flag, string>;

export const flagToParam = (flag: Flag | undefined) =>
  flag ? FLAG_TO_PARAM[flag] : "";

/** Search params podem trazer arrays ou valores inválidos: cada filtro falha isoladamente. */
export function parseBacklogFilters(
  input: Record<string, unknown>,
): BacklogFilterValues {
  const assignee =
    input.resp === "nenhum" ? "none" : idSchema.safeParse(input.resp).data;
  const priority = z.enum(PROJECT_PRIORITIES).safeParse(input.prioridade);
  const flag =
    typeof input.marcador === "string" &&
    Object.hasOwn(FLAG_PARAMS, input.marcador)
      ? FLAG_PARAMS[input.marcador]
      : undefined;
  return {
    ...(assignee ? { assigneeId: assignee } : {}),
    ...(priority.success ? { priority: priority.data } : {}),
    ...(flag ? { flag } : {}),
  };
}

export const assigneeToParam = (assigneeId: string | undefined) =>
  assigneeId === "none" ? "nenhum" : (assigneeId ?? "");

const hrefOf = (basePath: string, entries: Array<[string, string]>) => {
  const query = new URLSearchParams(entries).toString();
  return query ? `${basePath}?${query}` : basePath;
};

/** Chips dos filtros ativos, o endereço de "Limpar filtros" e o número de filtros. */
export function backlogChips(
  filters: BacklogFilterValues,
  members: Member[],
  basePath: string,
): { chips: BacklogChip[]; clearHref: string; count: number } {
  const entries: Array<{ name: string; value: string; label: string }> = [];
  if (filters.assigneeId) {
    const who =
      filters.assigneeId === "none"
        ? "Sem responsável"
        : (members.find((member) => member.id === filters.assigneeId)?.name ??
          "não encontrado");
    entries.push({
      name: "resp",
      value: assigneeToParam(filters.assigneeId),
      label: `Responsável: ${who}`,
    });
  }
  if (filters.priority)
    entries.push({
      name: "prioridade",
      value: filters.priority,
      label: `Prioridade: ${PROJECT_PRIORITY_LABELS[filters.priority]}`,
    });
  if (filters.flag)
    entries.push({
      name: "marcador",
      value: flagToParam(filters.flag),
      label: `Marcador: ${BACKLOG_FLAG_LABELS[filters.flag]}`,
    });
  return {
    chips: entries.map((entry, index) => ({
      key: `${entry.name}:${entry.value}`,
      label: entry.label,
      href: hrefOf(
        basePath,
        entries
          .filter((_, other) => other !== index)
          .map(({ name, value }) => [name, value]),
      ),
    })),
    clearHref: basePath,
    count: entries.length,
  };
}

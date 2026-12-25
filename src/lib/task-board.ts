import type { TaskGroupBy } from "@/lib/validation/tasks";

/** Coluna do quadro: um status do fluxo (com o status) ou uma lista (sem status). */
export type BoardColumn<Row, Status extends { id: string }> = {
  key: string;
  label: string;
  status: Status | null;
  rows: Row[];
};

/**
 * Colunas do quadro (L7). Por status: uma por status, na ordem do fluxo, inclusive as vazias (para soltar nelas).
 * Por lista: os grupos como vieram da consulta, sem status (não há arrastar entre listas, D-L3).
 */
export function boardColumns<Row, Status extends { id: string; name: string }>(
  groups: Array<{ key: string; label: string; rows: Row[] }>,
  statuses: Status[],
  groupBy: TaskGroupBy,
): BoardColumn<Row, Status>[] {
  if (groupBy !== "status")
    return groups.map((group) => ({ ...group, status: null }));
  return statuses.map((status) => ({
    key: status.id,
    label: status.name,
    status,
    rows: groups.find((group) => group.key === status.id)?.rows ?? [],
  }));
}

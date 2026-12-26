import type { TaskGroup, TaskRow } from "@/server/tasks/queries";

const NO_ACTIONS: TaskRow["can"] = {
  progress: false,
  update: false,
  labels: false,
  fields: false,
};

/**
 * Ajusta as linhas da lista para a página da sprint, sem alterar a entrada: marca a tarefa aberta que vence
 * depois do último dia da sprint (`warnDue`: só enquanto a sprint está aberta), marca as incluídas depois do
 * início, tira o selo da sprint (a página já é dela) e, em sprint encerrada ou cancelada (`readOnly`), tira
 * toda permissão de edição.
 */
export function prepareSprintGroups(
  groups: TaskGroup[],
  options: {
    /** Último dia da sprint, "AAAA-MM-DD" no fuso da organização. */
    endsOn: string;
    addedAfterStart: string[];
    warnDue: boolean;
    readOnly: boolean;
  },
): TaskGroup[] {
  const added = new Set(options.addedAfterStart);
  const adjust = (row: TaskRow): TaskRow => ({
    ...row,
    // Todas as linhas são desta sprint: o selo com o nome dela só repetiria o título da página.
    sprint: null,
    can: options.readOnly ? NO_ACTIONS : row.can,
    dueAfterSprintEnd:
      options.warnDue &&
      row.dueDate !== null &&
      row.dueDate > options.endsOn &&
      row.status.category !== "DONE" &&
      row.status.category !== "CANCELED",
    addedAfterStart: added.has(row.id),
    subtasks: row.subtasks.map(adjust),
  });
  return groups.map((group) => ({ ...group, rows: group.rows.map(adjust) }));
}

import "server-only";
import { dateToDateOnly } from "@/lib/dates";

/** Campos auditáveis do status. */
export function statusSnapshot(status: {
  name: string;
  color: string;
  category: string;
  position: number;
}) {
  return {
    name: status.name,
    color: status.color,
    category: status.category,
    position: status.position,
  };
}

/** Campos auditáveis da lista. */
export function listSnapshot(list: {
  name: string;
  position: number;
  archivedAt: Date | null;
}) {
  return {
    name: list.name,
    position: list.position,
    archived: Boolean(list.archivedAt),
  };
}

/** Campos auditáveis da tarefa (D16). Datas como AAAA-MM-DD; nomes de status e lista para a linha do tempo. */
export function taskSnapshot(
  task: {
    number: number;
    title: string;
    description: string | null;
    type: string;
    acceptanceCriteria: string | null;
    priority: string;
    statusId: string;
    listId: string | null;
    parentId: string | null;
    assigneeId: string | null;
    startDate: Date | null;
    dueDate: Date | null;
    estimateMinutes: number | null;
    blockedReason: string | null;
    blockedOwnerId: string | null;
    archivedAt: Date | null;
  },
  names: { statusName: string; listName: string | null },
  collaboratorIds: string[] = [],
) {
  return {
    number: task.number,
    title: task.title,
    description: task.description,
    type: task.type,
    acceptanceCriteria: task.acceptanceCriteria,
    priority: task.priority,
    statusId: task.statusId,
    statusName: names.statusName,
    listId: task.listId,
    listName: names.listName,
    parentId: task.parentId,
    assigneeId: task.assigneeId,
    collaboratorIds: [...collaboratorIds].sort(),
    startDate: dateToDateOnly(task.startDate),
    dueDate: dateToDateOnly(task.dueDate),
    estimateMinutes: task.estimateMinutes,
    blockedReason: task.blockedReason,
    blockedOwnerId: task.blockedOwnerId,
    archived: Boolean(task.archivedAt),
  };
}

export type TaskSnapshot = ReturnType<typeof taskSnapshot>;

/** Só as chaves que mudaram entre dois instantâneos (antes e depois), para a auditoria de edição. */
export function changedFields<T extends Record<string, unknown>>(
  before: T,
  after: T,
): { before: Partial<T>; after: Partial<T> } | null {
  const changedBefore: Partial<T> = {};
  const changedAfter: Partial<T> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    changedBefore[key] = before[key];
    changedAfter[key] = after[key];
  }
  return Object.keys(changedAfter).length > 0
    ? { before: changedBefore, after: changedAfter }
    : null;
}

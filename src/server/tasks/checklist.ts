import "server-only";
import { MAX_TASK_DEPTH } from "@/lib/tasks";
import type {
  ChecklistItemInput,
  ChecklistItemVersionInput,
  ReorderChecklistInput,
  ToggleChecklistItemInput,
  UpdateChecklistItemInput,
} from "@/lib/validation/tasks";
import type { Prisma } from "@/generated/prisma/client";
import {
  conflictError,
  recordAudit,
  type AuditEntry,
} from "@/server/audit/audit";
import { type Actor } from "@/server/authz/policy";
import { visibleTasksWhere } from "@/server/authz/task-access";
import { db } from "@/server/db";
import {
  LAST_LEVEL_MESSAGE,
  insertTask,
  refOf,
  writableTask,
  type TaskRef,
} from "@/server/tasks/mutations";
import {
  TASK_ARCHIVED_MESSAGE,
  invalidState,
  notFound,
} from "@/server/tasks/shared";

/** O título da tarefa vai até 200 caracteres; o item, até 500 (D14 converte o texto em título). */
const MAX_TITLE_LENGTH = 200;
const TITLE_TOO_LONG_MESSAGE =
  "O título de uma tarefa tem no máximo 200 caracteres. Encurte o item antes de transformá-lo.";

type ItemAction = "task.checklist" | "task.progress" | "task.convertItem";

/**
 * Item de uma tarefa visível, com a tarefa editável para a ação e a versão do item conferida. Sem
 * acesso à tarefa, o item responde como inexistente; o conflito informa a última mudança da tarefa
 * (D17: a checklist é auditada na tarefa).
 */
async function writableItem(
  actor: Actor,
  itemId: string,
  version: number,
  action: ItemAction,
) {
  const item = await db.checklistItem.findFirst({
    where: { id: itemId, task: visibleTasksWhere(actor) },
  });
  if (!item) throw notFound();
  const access = await writableTask(actor, item.taskId, action);
  if (item.version !== version)
    throw await conflictError(db, "task", item.taskId);
  return { item, access };
}

/** A tarefa pode ter sido arquivada entre a leitura e a transação. */
async function assertTaskActive(tx: Prisma.TransactionClient, taskId: string) {
  const active = await tx.task.count({
    where: { id: taskId, archivedAt: null },
  });
  if (active === 0) throw invalidState(TASK_ARCHIVED_MESSAGE);
}

const itemSnapshot = (item: { id: string; text: string; done: boolean }) => ({
  itemId: item.id,
  text: item.text,
  done: item.done,
});

function audit(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: string,
  taskId: string,
  change: Pick<AuditEntry, "before" | "after">,
) {
  return recordAudit(tx, {
    organizationId: actor.organizationId,
    actorId: actor.id,
    action,
    entityType: "task",
    entityId: taskId,
    ...change,
  });
}

/** Grava o item com conferência de versão (D17); zero linhas é conflito. */
async function writeItem(
  tx: Prisma.TransactionClient,
  item: { id: string; taskId: string; version: number },
  data: Prisma.ChecklistItemUpdateManyMutationInput,
) {
  const result = await tx.checklistItem.updateMany({
    where: { id: item.id, version: item.version },
    data: { ...data, version: { increment: 1 } },
  });
  if (result.count === 0) throw await conflictError(tx, "task", item.taskId);
}

export async function addChecklistItem(
  actor: Actor,
  input: ChecklistItemInput,
): Promise<TaskRef> {
  const { task } = await writableTask(actor, input.taskId, "task.checklist");
  await db.$transaction(async (tx) => {
    await assertTaskActive(tx, task.id);
    const last = await tx.checklistItem.aggregate({
      where: { taskId: task.id },
      _max: { position: true },
    });
    const item = await tx.checklistItem.create({
      data: {
        organizationId: task.organizationId,
        taskId: task.id,
        text: input.text,
        position: (last._max.position ?? -1) + 1,
        createdById: actor.id,
      },
    });
    await audit(tx, actor, "task.checklist.add", task.id, {
      after: { itemId: item.id, text: item.text },
    });
  });
  return refOf(task);
}

export async function updateChecklistItem(
  actor: Actor,
  input: UpdateChecklistItemInput,
): Promise<TaskRef> {
  const { item, access } = await writableItem(
    actor,
    input.itemId,
    input.version,
    "task.checklist",
  );
  if (input.text === item.text) return refOf(access.task);
  await db.$transaction(async (tx) => {
    await assertTaskActive(tx, item.taskId);
    await writeItem(tx, item, { text: input.text });
    await audit(tx, actor, "task.checklist.update", item.taskId, {
      before: { itemId: item.id, text: item.text },
      after: { itemId: item.id, text: input.text },
    });
  });
  return refOf(access.task);
}

/** Marcar e desmarcar é andamento: quem está envolvido também pode (D3). */
export async function toggleChecklistItem(
  actor: Actor,
  input: ToggleChecklistItemInput,
): Promise<TaskRef> {
  const { item, access } = await writableItem(
    actor,
    input.itemId,
    input.version,
    "task.progress",
  );
  if (input.done === item.done) return refOf(access.task);
  await db.$transaction(async (tx) => {
    await assertTaskActive(tx, item.taskId);
    await writeItem(tx, item, { done: input.done });
    await audit(tx, actor, "task.checklist.toggle", item.taskId, {
      before: itemSnapshot(item),
      after: itemSnapshot({ ...item, done: input.done }),
    });
  });
  return refOf(access.task);
}

/** Apaga o item se a versão ainda for a conferida; senão, conflito (D17). */
async function deleteItem(
  tx: Prisma.TransactionClient,
  item: { id: string; taskId: string; version: number },
) {
  const result = await tx.checklistItem.deleteMany({
    where: { id: item.id, version: item.version },
  });
  if (result.count === 0) throw await conflictError(tx, "task", item.taskId);
}

export async function removeChecklistItem(
  actor: Actor,
  input: ChecklistItemVersionInput,
): Promise<TaskRef> {
  const { item, access } = await writableItem(
    actor,
    input.itemId,
    input.version,
    "task.checklist",
  );
  await db.$transaction(async (tx) => {
    await assertTaskActive(tx, item.taskId);
    await deleteItem(tx, item);
    await audit(tx, actor, "task.checklist.remove", item.taskId, {
      before: itemSnapshot(item),
    });
  });
  return refOf(access.task);
}

/**
 * D10: confere a ordem esperada e regrava as posições. A linha da tarefa é travada na transação para
 * duas reordenações simultâneas não passarem ambas pela conferência (a segunda recebe o conflito).
 * A reordenação não muda a versão dos itens: quem edita o texto de um item não recebe conflito.
 */
export async function reorderChecklist(
  actor: Actor,
  input: ReorderChecklistInput,
): Promise<TaskRef> {
  const { task } = await writableTask(actor, input.taskId, "task.checklist");
  await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ archivedAt: Date | null }[]>`
      SELECT "archivedAt" FROM "task" WHERE "id" = ${task.id} FOR UPDATE`;
    if (locked[0]?.archivedAt !== null)
      throw invalidState(TASK_ARCHIVED_MESSAGE);
    const current = (
      await tx.checklistItem.findMany({
        where: { taskId: task.id },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true },
      })
    ).map((row) => row.id);
    if (current.join(",") !== input.expected.join(","))
      throw await conflictError(tx, "task", task.id);
    for (const [position, id] of input.order.entries())
      await tx.checklistItem.update({ where: { id }, data: { position } });
    await audit(tx, actor, "task.checklist.reorder", task.id, {
      before: { order: current },
      after: { order: input.order },
    });
  });
  return refOf(task);
}

/**
 * D14: o item vira subtarefa da tarefa dele (com o texto como título) e sai da checklist, na mesma
 * transação. A principal registra a conversão com o número novo; a subtarefa, a origem.
 */
export async function convertChecklistItem(
  actor: Actor,
  input: ChecklistItemVersionInput,
): Promise<TaskRef> {
  const { item, access } = await writableItem(
    actor,
    input.itemId,
    input.version,
    "task.convertItem",
  );
  const { task, project } = access;
  if (task.depth >= MAX_TASK_DEPTH) throw invalidState(LAST_LEVEL_MESSAGE);
  if (item.text.length > MAX_TITLE_LENGTH)
    throw invalidState(TITLE_TOO_LONG_MESSAGE);

  const subtask = await db.$transaction(async (tx) => {
    await assertTaskActive(tx, task.id);
    await deleteItem(tx, item);
    const created = await insertTask(tx, actor, {
      project,
      parent: { id: task.id, depth: task.depth },
      list: null,
      fields: {
        title: item.text,
        description: null,
        type: "ACTIVITY",
        acceptanceCriteria: null,
        priority: "MEDIUM",
        startDate: null,
        dueDate: null,
        estimate: null,
      },
      assigneeId: null,
      origin: { fromChecklistOf: task.number },
    });
    await audit(tx, actor, "task.checklist.convert", task.id, {
      before: itemSnapshot(item),
      after: { subtaskId: created.id, subtaskNumber: created.number },
    });
    return created;
  });
  return { projectId: task.projectId, number: subtask.number };
}

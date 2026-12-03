import "server-only";
import { dateToDateOnly } from "@/lib/dates";
import type { DuplicateTaskInput } from "@/lib/validation/task-extras";
import { TASK_TITLE_MAX } from "@/lib/validation/tasks";
import type { Actor } from "@/server/authz/policy";
import {
  lockProjectRow,
  projectMembersWhere,
} from "@/server/authz/project-access";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import {
  insertTask,
  lockActiveList,
  lockParent,
  refOf,
  writableTask,
  type TaskRef,
} from "@/server/tasks/mutations";
import {
  PROJECT_ARCHIVED_MESSAGE,
  TASK_ARCHIVED_MESSAGE,
  invalidState,
  notFound,
} from "@/server/tasks/shared";

const COPY_SUFFIX = " (cópia)";
const PARENT_ARCHIVED_MESSAGE =
  "A tarefa principal está arquivada. Restaure-a para duplicar a subtarefa.";

/** Título da cópia: o original com " (cópia)", encurtado para caber no limite do título. */
export function copyTitle(title: string): string {
  return (
    title.slice(0, TASK_TITLE_MAX - COPY_SUFFIX.length).trimEnd() + COPY_SUFFIX
  );
}

/**
 * Trava a tarefa e os descendentes ativos (FOR SHARE) em ordem de nível e id, como o arquivamento:
 * arquivar a original espera a cópia terminar. Devolve os ids na ordem de cópia.
 */
async function lockSubtree(
  tx: Prisma.TransactionClient,
  taskId: string,
  includeSubtasks: boolean,
): Promise<string[]> {
  const rows = includeSubtasks
    ? await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "task"
        WHERE "archivedAt" IS NULL
          AND ("id" = ${taskId}
            OR "parentId" = ${taskId}
            OR "parentId" IN (
              SELECT "id" FROM "task"
              WHERE "parentId" = ${taskId} AND "archivedAt" IS NULL))
        ORDER BY "depth", "number"
        FOR SHARE`
    : await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "task"
        WHERE "id" = ${taskId} AND "archivedAt" IS NULL
        FOR SHARE`;
  if (rows[0]?.id !== taskId) throw invalidState(TASK_ARCHIVED_MESSAGE);
  return rows.map((row) => row.id);
}

type Contents = Awaited<ReturnType<typeof loadContents>>;

/**
 * Etiquetas ativas, valores de campos ativos (só com opções não arquivadas; seleção sem opção restante
 * não vai) e checklist, por tarefa. Consultas em sequência: dentro da transação, o `include` do Prisma
 * dispara as consultas das relações em paralelo na mesma conexão.
 */
async function loadContents(tx: Prisma.TransactionClient, ids: string[]) {
  const labels = await tx.taskLabelAssignment.findMany({
    where: { taskId: { in: ids }, label: { archivedAt: null } },
    select: { taskId: true, labelId: true },
  });
  const values = await tx.taskFieldValue.findMany({
    where: { taskId: { in: ids }, field: { active: true } },
  });
  const activeOptions = new Set(
    (
      await tx.customFieldOption.findMany({
        where: {
          fieldId: { in: values.map((value) => value.fieldId) },
          archivedAt: null,
        },
        select: { id: true },
      })
    ).map((option) => option.id),
  );
  const items = await tx.checklistItem.findMany({
    where: { taskId: { in: ids } },
    orderBy: { position: "asc" },
    select: { taskId: true, text: true, position: true },
  });
  return {
    labels,
    values: values.flatMap((value) => {
      const optionIds = value.optionIds.filter((id) => activeOptions.has(id));
      if (value.optionIds.length > 0 && optionIds.length === 0) return [];
      return [
        {
          taskId: value.taskId,
          fieldId: value.fieldId,
          textValue: value.textValue,
          numberValue: value.numberValue,
          dateValue: value.dateValue,
          booleanValue: value.booleanValue,
          optionIds,
        },
      ];
    }),
    items,
  };
}

/**
 * D30: copia a tarefa (e, se pedido, a subárvore ativa) com título " (cópia)" só na raiz, campos,
 * responsável com acesso atual (D4), etiquetas ativas, valores de campos ativos e checklist desmarcada.
 * Nunca copia histórico, dependências, colaboradores, bloqueio, arquivamento nem horas. As cópias nascem
 * no primeiro status não iniciado (insertTask) e a raiz fica sob a mesma principal, no mesmo nível.
 */
export async function duplicateTask(
  actor: Actor,
  input: DuplicateTaskInput,
): Promise<TaskRef> {
  const { task, project } = await writableTask(
    actor,
    input.taskId,
    "task.duplicate",
  );

  const copy = await db.$transaction(async (tx) => {
    // Mesma ordem de travas da criação: projeto → principal → tarefa → lista.
    const locked = await lockProjectRow(tx, project.id, "share");
    if (!locked) throw notFound();
    if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    const parent = task.parentId ? await lockParent(tx, task.parentId) : null;
    if (parent?.archivedAt) throw invalidState(PARENT_ARCHIVED_MESSAGE);
    const ids = await lockSubtree(tx, task.id, input.includeSubtasks);
    const sources = await tx.task.findMany({ where: { id: { in: ids } } });
    // A lista vem da original já travada: lida antes da trava, poderia ser a de antes de uma mudança.
    const listId = sources.find((source) => source.id === task.id)?.listId;
    if (listId) await lockActiveList(tx, listId);
    const list = listId
      ? await tx.taskList.findUniqueOrThrow({
          where: { id: listId },
          select: { id: true, name: true },
        })
      : null;
    const contents = await loadContents(tx, ids);
    const byId = new Map(sources.map((source) => [source.id, source]));
    const assigneeIds = [
      ...new Set(sources.flatMap((source) => source.assigneeId ?? [])),
    ];
    const members = new Set(
      (
        await tx.user.findMany({
          where: {
            AND: [{ id: { in: assigneeIds } }, projectMembersWhere(project)],
          },
          select: { id: true },
        })
      ).map((user) => user.id),
    );

    const copies = new Map<string, { id: string; number: number }>();
    for (const id of ids) {
      const source = byId.get(id);
      if (!source) throw notFound();
      const isRoot = id === task.id;
      // A raiz fica sob a mesma principal; os descendentes, sob a cópia da sua principal (a consulta
      // da subárvore só traz descendentes com a principal ativa, então ela já foi copiada).
      const parentId = isRoot
        ? source.parentId
        : copies.get(source.parentId ?? "")?.id;
      if (!isRoot && !parentId) throw notFound();
      const created = await insertTask(tx, actor, {
        project,
        parent: parentId ? { id: parentId, depth: source.depth - 1 } : null,
        list: isRoot ? list : null,
        fields: {
          title: isRoot ? copyTitle(source.title) : source.title,
          description: source.description,
          type: source.type,
          acceptanceCriteria: source.acceptanceCriteria,
          priority: source.priority,
          startDate: dateToDateOnly(source.startDate),
          dueDate: dateToDateOnly(source.dueDate),
          estimate: source.estimateMinutes,
        },
        assigneeId:
          source.assigneeId && members.has(source.assigneeId)
            ? source.assigneeId
            : null,
        origin: { duplicatedFrom: source.number },
      });
      copies.set(id, created);
      await copyContents(tx, actor, contents, source, created.id);
    }
    const root = copies.get(task.id);
    if (!root) throw notFound();
    return root;
  });
  return refOf({ projectId: project.id, number: copy.number });
}

async function copyContents(
  tx: Prisma.TransactionClient,
  actor: Actor,
  contents: Contents,
  source: { id: string; organizationId: string },
  taskId: string,
) {
  const base = { organizationId: source.organizationId, taskId };
  const of = <T extends { taskId: string }>(rows: T[]) =>
    rows.filter((row) => row.taskId === source.id);
  const labels = of(contents.labels);
  if (labels.length > 0)
    await tx.taskLabelAssignment.createMany({
      data: labels.map((row) => ({
        ...base,
        labelId: row.labelId,
        addedById: actor.id,
      })),
    });
  const values = of(contents.values);
  if (values.length > 0)
    await tx.taskFieldValue.createMany({
      // `base` por último: troca o taskId da original pelo da cópia.
      data: values.map((value) => ({
        ...value,
        ...base,
        updatedById: actor.id,
      })),
    });
  const items = of(contents.items);
  if (items.length > 0)
    await tx.checklistItem.createMany({
      data: items.map((item) => ({
        ...base,
        text: item.text,
        done: false,
        position: item.position,
        createdById: actor.id,
      })),
    });
}

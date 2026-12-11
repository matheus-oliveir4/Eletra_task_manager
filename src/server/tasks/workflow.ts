import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { nameKey } from "@/lib/projects";
import {
  DEFAULT_LIST_NAME,
  DEFAULT_STATUSES,
  completionChange,
  type StatusCategory,
  type StatusColor,
} from "@/lib/tasks";
import type {
  CreateListInput,
  CreateStatusInput,
  ListVersionInput,
  RemoveStatusInput,
  ReorderInput,
  UpdateListInput,
  UpdateStatusInput,
} from "@/lib/validation/workflow";
import { MAX_ORDERED_ITEMS } from "@/lib/validation/workflow";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import {
  getProjectAccess,
  lockProjectRow,
} from "@/server/authz/project-access";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";
import {
  PROJECT_ARCHIVED_MESSAGE,
  invalidState,
  isUniqueViolation,
  notFound,
} from "@/server/tasks/shared";
import { listSnapshot, statusSnapshot } from "@/server/tasks/snapshot";

type WorkflowClient = Pick<Prisma.TransactionClient, "taskStatus" | "taskList">;

const NEEDS_NOT_STARTED =
  "O projeto precisa de pelo menos um status não iniciado.";
const NEEDS_ACTIVE_LIST = "O projeto precisa de pelo menos uma lista ativa.";
const STATUS_LIMIT_MESSAGE = `O projeto chegou ao limite de ${MAX_ORDERED_ITEMS} status.`;
const LIST_LIMIT_MESSAGE = `O projeto chegou ao limite de ${MAX_ORDERED_ITEMS} listas.`;

/** Ordem estável: posição e, no empate, id (a tela e a conferência da reordenação usam a mesma). */
export const byPosition = [
  { position: "asc" as const },
  { id: "asc" as const },
];

/**
 * Trava o projeto na transação (FOR NO KEY UPDATE): duas configurações simultâneas do mesmo projeto
 * rodam uma depois da outra, e as regras D6, D9 e D10 conferidas na transação valem também na corrida.
 */
export async function lockConfigurable(
  tx: Prisma.TransactionClient,
  projectId: string,
) {
  const project = await lockProjectRow(tx, projectId, "update");
  if (!project) throw notFound();
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
}

const duplicateStatus = () =>
  new DomainError(
    "DUPLICATE",
    "Já existe um status com este nome neste projeto.",
    {
      field: "name",
    },
  );
const duplicateList = () =>
  new DomainError(
    "DUPLICATE",
    "Já existe uma lista com este nome neste projeto.",
    {
      field: "name",
    },
  );

/** Status e lista padrão de um projeto novo (D18). Chamado na transação que cria o projeto. */
export async function createWorkflowDefaults(
  client: WorkflowClient,
  project: { id: string; organizationId: string; createdById: string },
): Promise<void> {
  await client.taskStatus.createMany({
    data: DEFAULT_STATUSES.map((status, position) => ({
      organizationId: project.organizationId,
      projectId: project.id,
      name: status.name,
      nameKey: nameKey(status.name),
      color: status.color,
      category: status.category,
      position,
    })),
  });
  await client.taskList.create({
    data: {
      organizationId: project.organizationId,
      projectId: project.id,
      name: DEFAULT_LIST_NAME,
      nameKey: nameKey(DEFAULT_LIST_NAME),
      position: 0,
      createdById: project.createdById,
    },
  });
}

export type WorkflowStatus = {
  id: string;
  name: string;
  color: StatusColor;
  category: StatusCategory;
  position: number;
  version: number;
  /** Todas as tarefas no status, inclusive subtarefas e arquivadas (são movidas na remoção, D7). */
  taskCount: number;
};

export type WorkflowList = {
  id: string;
  name: string;
  position: number;
  version: number;
  archived: boolean;
  /** Tarefas principais ativas: impedem arquivar a lista (D9). */
  activeTaskCount: number;
};

/** Status e listas (inclusive arquivadas) em ordem, para quem vê o projeto. */
export async function listWorkflow(
  actor: Actor,
  projectId: string,
): Promise<{ statuses: WorkflowStatus[]; lists: WorkflowList[] }> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  authorize(actor, "project.view", {
    permission,
    archived: Boolean(project.archivedAt),
  });
  const [statuses, lists] = await Promise.all([
    db.taskStatus.findMany({
      where: { projectId: project.id },
      orderBy: byPosition,
      include: { _count: { select: { tasks: true } } },
    }),
    db.taskList.findMany({
      where: { projectId: project.id },
      orderBy: byPosition,
      include: {
        _count: { select: { tasks: { where: { archivedAt: null } } } },
      },
    }),
  ]);
  return {
    statuses: statuses.map((status) => ({
      id: status.id,
      name: status.name,
      color: status.color,
      category: status.category,
      position: status.position,
      version: status.version,
      taskCount: status._count.tasks,
    })),
    lists: lists.map((list) => ({
      id: list.id,
      name: list.name,
      position: list.position,
      version: list.version,
      archived: Boolean(list.archivedAt),
      activeTaskCount: list._count.tasks,
    })),
  };
}

/** Projeto ativo em que o ator configura status, listas, etiquetas e campos (Administrar). */
export async function configurableProject(actor: Actor, projectId: string) {
  const { project, permission } = await getProjectAccess(actor, projectId);
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "project.configureTasks", { permission, archived: false });
  return project;
}

async function findStatus(
  projectId: string,
  statusId: string,
  client: Pick<Prisma.TransactionClient, "taskStatus"> = db,
) {
  const status = await client.taskStatus.findFirst({
    where: { id: statusId, projectId },
  });
  if (!status) throw notFound();
  return status;
}

async function findList(projectId: string, listId: string) {
  const list = await db.taskList.findFirst({
    where: { id: listId, projectId },
  });
  if (!list) throw notFound();
  return list;
}

async function assertStatusNameFree(
  projectId: string,
  key: string,
  exceptId?: string,
) {
  const taken = await db.taskStatus.findFirst({
    where: {
      projectId,
      nameKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateStatus();
}

async function assertListNameFree(
  projectId: string,
  key: string,
  exceptId?: string,
) {
  const taken = await db.taskList.findFirst({
    where: {
      projectId,
      nameKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateList();
}

const notStartedCount = (client: WorkflowClient, projectId: string) =>
  client.taskStatus.count({ where: { projectId, category: "NOT_STARTED" } });

export async function createStatus(
  actor: Actor,
  input: CreateStatusInput,
): Promise<{ id: string }> {
  const project = await configurableProject(actor, input.projectId);
  const key = nameKey(input.name);
  await assertStatusNameFree(project.id, key);
  try {
    return await db.$transaction(async (tx) => {
      await lockConfigurable(tx, project.id);
      const last = await tx.taskStatus.aggregate({
        where: { projectId: project.id },
        _max: { position: true },
        _count: true,
      });
      if (last._count >= MAX_ORDERED_ITEMS)
        throw invalidState(STATUS_LIMIT_MESSAGE);
      const status = await tx.taskStatus.create({
        data: {
          organizationId: project.organizationId,
          projectId: project.id,
          name: input.name,
          nameKey: key,
          color: input.color,
          category: input.category,
          position: (last._max.position ?? -1) + 1,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "taskStatus.create",
        entityType: "taskStatus",
        entityId: status.id,
        after: { projectId: project.id, ...statusSnapshot(status) },
      });
      return { id: status.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateStatus();
    throw error;
  }
}

/**
 * R7: a categoria do status mudou nas configurações. SQL direto porque a tarefa não foi editada (versão e
 * `updatedAt` ficam). Ao virar concluído, vale a data em que cada uma entrou no status, a mesma regra da migration.
 */
async function applyCompletion(
  tx: Prisma.TransactionClient,
  statusId: string,
  change: Date | null | undefined,
): Promise<void> {
  if (change === undefined) return;
  if (change === null) {
    await tx.$executeRaw`UPDATE "task" SET "completedAt" = NULL WHERE "statusId" = ${statusId}`;
    return;
  }
  await tx.$executeRaw`
    UPDATE "task" t
    SET "completedAt" = COALESCE(
      (
        SELECT max(a."createdAt")
        FROM "audit_log" a
        WHERE a."entityType" = 'task'
          AND a."entityId" = t."id"
          AND a."action" = 'task.status'
          AND a."after" ->> 'statusId' = t."statusId"
      ),
      t."createdAt"
    )
    WHERE t."statusId" = ${statusId}`;
}

export async function updateStatus(
  actor: Actor,
  input: UpdateStatusInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const status = await findStatus(project.id, input.statusId);
  if (input.version !== status.version)
    throw await conflictError(db, "taskStatus", status.id);
  const key = nameKey(input.name);
  await assertStatusNameFree(project.id, key, status.id);
  try {
    await db.$transaction(async (tx) => {
      await lockConfigurable(tx, project.id);
      const result = await tx.taskStatus.updateMany({
        where: { id: status.id, version: input.version },
        data: {
          name: input.name,
          nameKey: key,
          color: input.color,
          category: input.category,
          version: { increment: 1 },
        },
      });
      if (result.count === 0)
        throw await conflictError(tx, "taskStatus", status.id);
      // Conferido depois da escrita, com o projeto travado: vale também na corrida (D6).
      if ((await notStartedCount(tx, project.id)) === 0)
        throw invalidState(NEEDS_NOT_STARTED);
      await applyCompletion(
        tx,
        status.id,
        completionChange(status.category, input.category),
      );
      const updated = await tx.taskStatus.findUniqueOrThrow({
        where: { id: status.id },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "taskStatus.update",
        entityType: "taskStatus",
        entityId: status.id,
        before: statusSnapshot(status),
        after: statusSnapshot(updated),
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateStatus();
    throw error;
  }
}

/** D7: move as tarefas (inclusive arquivadas) para o destino, audita cada uma e apaga o status. */
export async function removeStatus(
  actor: Actor,
  input: RemoveStatusInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, project.id);
    // Lidos com o projeto travado: ninguém remove o status ou o destino no meio.
    const status = await findStatus(project.id, input.statusId, tx);
    const target = await findStatus(project.id, input.targetStatusId, tx);
    // Os ids vêm da própria escrita: uma tarefa que entre no status agora também é auditada.
    const tasks = await tx.task.updateManyAndReturn({
      where: { statusId: status.id },
      data: {
        statusId: target.id,
        version: { increment: 1 },
        completedAt: completionChange(status.category, target.category),
      },
      select: { id: true },
    });
    for (const task of tasks)
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "task.status",
        entityType: "task",
        entityId: task.id,
        before: { statusId: status.id, statusName: status.name },
        after: { statusId: target.id, statusName: target.name },
      });
    await tx.taskStatus.delete({ where: { id: status.id } });
    if ((await notStartedCount(tx, project.id)) === 0)
      throw invalidState(NEEDS_NOT_STARTED);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "taskStatus.remove",
      entityType: "taskStatus",
      entityId: status.id,
      before: { projectId: project.id, ...statusSnapshot(status) },
      after: { movedTo: target.name, movedTasks: tasks.length },
    });
  });
}

type OrderKind = "taskStatus" | "taskList";

/** D10: confere a ordem esperada e regrava as posições na mesma transação. */
async function reorder(actor: Actor, input: ReorderInput, kind: OrderKind) {
  const project = await configurableProject(actor, input.projectId);
  const entityType =
    kind === "taskStatus" ? "taskStatusOrder" : "taskListOrder";
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, project.id);
    const where = { projectId: project.id };
    const orderBy = byPosition;
    const current =
      kind === "taskStatus"
        ? await tx.taskStatus.findMany({ where, orderBy, select: { id: true } })
        : await tx.taskList.findMany({ where, orderBy, select: { id: true } });
    const currentIds = current.map((row) => row.id);
    if (currentIds.join(",") !== input.expected.join(","))
      throw await conflictError(tx, entityType, project.id);
    for (const [position, id] of input.order.entries()) {
      if (kind === "taskStatus")
        await tx.taskStatus.update({ where: { id }, data: { position } });
      else await tx.taskList.update({ where: { id }, data: { position } });
    }
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: `${kind}.reorder`,
      entityType,
      entityId: project.id,
      before: { order: currentIds },
      after: { order: input.order },
    });
  });
}

export const reorderStatuses = (actor: Actor, input: ReorderInput) =>
  reorder(actor, input, "taskStatus");

export const reorderLists = (actor: Actor, input: ReorderInput) =>
  reorder(actor, input, "taskList");

export async function createList(
  actor: Actor,
  input: CreateListInput,
): Promise<{ id: string }> {
  const project = await configurableProject(actor, input.projectId);
  const key = nameKey(input.name);
  await assertListNameFree(project.id, key);
  try {
    return await db.$transaction(async (tx) => {
      await lockConfigurable(tx, project.id);
      const last = await tx.taskList.aggregate({
        where: { projectId: project.id },
        _max: { position: true },
        _count: true,
      });
      if (last._count >= MAX_ORDERED_ITEMS)
        throw invalidState(LIST_LIMIT_MESSAGE);
      const list = await tx.taskList.create({
        data: {
          organizationId: project.organizationId,
          projectId: project.id,
          name: input.name,
          nameKey: key,
          position: (last._max.position ?? -1) + 1,
          createdById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "taskList.create",
        entityType: "taskList",
        entityId: list.id,
        after: { projectId: project.id, ...listSnapshot(list) },
      });
      return { id: list.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateList();
    throw error;
  }
}

/**
 * Escreve a lista com conferência de versão e audita antes e depois. `check` roda depois da escrita,
 * com o projeto travado e a linha da lista atualizada: quem cria ou move tarefa para a lista trava a
 * lista (FOR SHARE) e espera, ou já gravou e aparece na contagem (D9).
 */
async function writeList(
  actor: Actor,
  list: Awaited<ReturnType<typeof findList>>,
  version: number,
  action: "taskList.update" | "taskList.archive" | "taskList.restore",
  data: Prisma.TaskListUncheckedUpdateManyInput,
  check?: (tx: Prisma.TransactionClient) => Promise<void>,
) {
  if (version !== list.version)
    throw await conflictError(db, "taskList", list.id);
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, list.projectId);
    const result = await tx.taskList.updateMany({
      where: { id: list.id, version },
      data: { ...data, version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "taskList", list.id);
    if (check) await check(tx);
    const updated = await tx.taskList.findUniqueOrThrow({
      where: { id: list.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action,
      entityType: "taskList",
      entityId: list.id,
      before: listSnapshot(list),
      after: listSnapshot(updated),
    });
  });
}

export async function updateList(
  actor: Actor,
  input: UpdateListInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const list = await findList(project.id, input.listId);
  const key = nameKey(input.name);
  await assertListNameFree(project.id, key, list.id);
  try {
    await writeList(actor, list, input.version, "taskList.update", {
      name: input.name,
      nameKey: key,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateList();
    throw error;
  }
}

/** D9: só sem tarefas principais ativas e se restar outra lista ativa. */
export async function archiveList(
  actor: Actor,
  input: ListVersionInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const list = await findList(project.id, input.listId);
  if (list.archivedAt) throw invalidState("Esta lista já está arquivada.");
  await writeList(
    actor,
    list,
    input.version,
    "taskList.archive",
    { archivedAt: new Date(), archivedById: actor.id },
    async (tx) => {
      const others = await tx.taskList.count({
        where: {
          projectId: project.id,
          archivedAt: null,
          id: { not: list.id },
        },
      });
      if (others === 0) throw invalidState(NEEDS_ACTIVE_LIST);
      const active = await tx.task.count({
        where: { listId: list.id, archivedAt: null },
      });
      if (active > 0)
        throw invalidState(
          `A lista tem ${active} ${active === 1 ? "tarefa ativa" : "tarefas ativas"}. Mova ou arquive as tarefas antes.`,
        );
    },
  );
}

export async function restoreList(
  actor: Actor,
  input: ListVersionInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const list = await findList(project.id, input.listId);
  if (!list.archivedAt) throw invalidState("Esta lista não está arquivada.");
  await writeList(actor, list, input.version, "taskList.restore", {
    archivedAt: null,
    archivedById: null,
  });
}

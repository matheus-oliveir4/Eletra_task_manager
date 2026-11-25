import "server-only";
import { dateOnlyToDate } from "@/lib/dates";
import { MAX_TASK_DEPTH } from "@/lib/tasks";
import type {
  AssignInput,
  CollaboratorInput,
  CreateTaskInput,
  QuickCreateInput,
  StatusChangeInput,
  UpdateTaskInput,
} from "@/lib/validation/tasks";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import {
  getProjectAccess,
  projectMembersWhere,
} from "@/server/authz/project-access";
import {
  getTaskAccess,
  getTaskAccessById,
  type TaskAccess,
} from "@/server/authz/task-access";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/server/errors";
import {
  NO_PROJECT_ACCESS_MESSAGE,
  PROJECT_ARCHIVED_MESSAGE,
  TASK_ARCHIVED_MESSAGE,
  invalidState,
  isUniqueViolation,
  notFound,
} from "@/server/tasks/shared";
import { changedFields, taskSnapshot } from "@/server/tasks/snapshot";

export const LAST_LEVEL_MESSAGE =
  "Esta tarefa já está no último nível de subtarefas.";
const PARENT_ARCHIVED_MESSAGE =
  "A tarefa principal está arquivada. Restaure-a para criar subtarefas.";
const LIST_INVALID_MESSAGE = "Escolha uma lista ativa deste projeto.";

/** Projeto e número da tarefa alterada, para a action revalidar as páginas. */
export type TaskRef = { projectId: string; number: number };

export const refOf = (task: TaskRef): TaskRef => ({
  projectId: task.projectId,
  number: task.number,
});

type ProjectRef = { id: string; organizationId: string; managerId: string };

/** D4: responsável ou colaborador precisa ser usuário ativo com acesso ao projeto, conferido agora. */
async function assertProjectMember(
  project: ProjectRef,
  userId: string,
  field: string,
) {
  const member = await db.user.findFirst({
    where: { AND: [{ id: userId }, projectMembersWhere(project)] },
    select: { id: true },
  });
  if (!member)
    throw new DomainError("INVALID_STATE", NO_PROJECT_ACCESS_MESSAGE, {
      field,
    });
}

/** Tarefa em projeto ativo e ela mesma ativa; senão, a explicação de por que é só leitura. */
function assertWritable(access: TaskAccess) {
  if (access.project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  if (access.task.archivedAt) throw invalidState(TASK_ARCHIVED_MESSAGE);
}

const listName = async (listId: string | null) =>
  listId
    ? ((
        await db.taskList.findUnique({
          where: { id: listId },
          select: { name: true },
        })
      )?.name ?? null)
    : null;

/**
 * Trava a lista ativa (FOR SHARE) até o fim da transação: arquivar a lista espera esta escrita e, em
 * seguida, encontra a tarefa na contagem (D9). Lista arquivada agora é recusada.
 */
async function lockActiveList(tx: Prisma.TransactionClient, listId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "task_list" WHERE "id" = ${listId} AND "archivedAt" IS NULL FOR SHARE`;
  if (rows.length === 0)
    throw new DomainError("INVALID_STATE", LIST_INVALID_MESSAGE, {
      field: "listId",
    });
}

/** Lista ativa do projeto; a lista atual de uma tarefa é aceita mesmo se nada mudar. */
async function activeListOf(projectId: string, listId: string | null) {
  const list = listId
    ? await db.taskList.findFirst({
        where: { id: listId, projectId, archivedAt: null },
        select: { id: true, name: true },
      })
    : null;
  if (!list)
    throw new DomainError("INVALID_STATE", LIST_INVALID_MESSAGE, {
      field: "listId",
    });
  return list;
}

type TaskFields = Pick<
  CreateTaskInput,
  | "title"
  | "description"
  | "type"
  | "acceptanceCriteria"
  | "priority"
  | "startDate"
  | "dueDate"
  | "estimate"
>;

function fieldData(input: TaskFields) {
  return {
    title: input.title,
    description: input.description,
    type: input.type,
    acceptanceCriteria: input.acceptanceCriteria,
    priority: input.priority,
    startDate: dateOnlyToDate(input.startDate),
    dueDate: dateOnlyToDate(input.dueDate),
    estimateMinutes: input.estimate,
  };
}

/**
 * Cria tarefa principal (com lista) ou subtarefa (com `parentNumber`, sem lista, D5). O número vem de
 * `organization.taskSeq` na mesma transação (D2); o status é o primeiro não iniciado (D6).
 */
export async function createTask(
  actor: Actor,
  input: CreateTaskInput,
): Promise<{ id: string; number: number }> {
  let project: ProjectRef & { archivedAt: Date | null };
  let parent: { id: string; depth: number } | null = null;
  let list: { id: string; name: string } | null = null;

  if (input.parentNumber === null) {
    const access = await getProjectAccess(actor, input.projectId);
    project = access.project;
    if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    authorize(actor, "task.create", {
      permission: access.permission,
      archived: false,
      taskArchived: false,
      involved: false,
    });
    list = await activeListOf(project.id, input.listId);
  } else {
    const access = await getTaskAccess(
      actor,
      input.projectId,
      input.parentNumber,
    );
    project = access.project;
    if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    if (access.task.archivedAt) throw invalidState(PARENT_ARCHIVED_MESSAGE);
    authorize(actor, "task.create", { ...access.target, involved: false });
    if (access.task.depth >= MAX_TASK_DEPTH)
      throw invalidState(LAST_LEVEL_MESSAGE);
    parent = { id: access.task.id, depth: access.task.depth };
  }
  if (input.assigneeId)
    await assertProjectMember(project, input.assigneeId, "assigneeId");

  return db.$transaction(async (tx) => {
    // Conferidos de novo na transação: a principal ou a lista podem ter sido arquivadas agora.
    if (parent) {
      const active = await tx.task.count({
        where: { id: parent.id, archivedAt: null },
      });
      if (active === 0) throw invalidState(PARENT_ARCHIVED_MESSAGE);
    }
    if (list) await lockActiveList(tx, list.id);
    return insertTask(tx, actor, {
      project,
      parent,
      list,
      fields: input,
      assigneeId: input.assigneeId,
    });
  });
}

/**
 * Grava a tarefa dentro da transação de quem chama, já autorizada: número de `organization.taskSeq`
 * (D2), primeiro status não iniciado (D6) e auditoria `task.create`. `origin` entra no `after` da
 * auditoria (ex.: a conversão de item de checklist, D14).
 */
export async function insertTask(
  tx: Prisma.TransactionClient,
  actor: Actor,
  options: {
    project: { id: string; organizationId: string };
    parent: { id: string; depth: number } | null;
    list: { id: string; name: string } | null;
    fields: TaskFields;
    assigneeId: string | null;
    origin?: Record<string, unknown>;
  },
): Promise<{ id: string; number: number }> {
  const { project, parent, list } = options;
  const status = await tx.taskStatus.findFirst({
    where: { projectId: project.id, category: "NOT_STARTED" },
    orderBy: { position: "asc" },
  });
  if (!status)
    throw invalidState(
      "O projeto precisa de pelo menos um status não iniciado.",
    );
  const { taskSeq } = await tx.organization.update({
    where: { id: project.organizationId },
    data: { taskSeq: { increment: 1 } },
    select: { taskSeq: true },
  });
  const task = await tx.task.create({
    data: {
      ...fieldData(options.fields),
      organizationId: project.organizationId,
      projectId: project.id,
      number: taskSeq,
      parentId: parent?.id ?? null,
      depth: parent ? parent.depth + 1 : 0,
      listId: list?.id ?? null,
      statusId: status.id,
      assigneeId: options.assigneeId,
      createdById: actor.id,
    },
  });
  await recordAudit(tx, {
    organizationId: actor.organizationId,
    actorId: actor.id,
    action: "task.create",
    entityType: "task",
    entityId: task.id,
    after: {
      projectId: project.id,
      ...taskSnapshot(task, {
        statusName: status.name,
        listName: list?.name ?? null,
      }),
      ...options.origin,
    },
  });
  return { id: task.id, number: task.number };
}

/** Criação rápida na lista: só título e lista; o resto fica no padrão. */
export function quickCreateTask(
  actor: Actor,
  input: QuickCreateInput,
): Promise<{ id: string; number: number }> {
  return createTask(actor, {
    projectId: input.projectId,
    listId: input.listId,
    parentNumber: null,
    title: input.title,
    description: null,
    type: "ACTIVITY",
    acceptanceCriteria: null,
    priority: "MEDIUM",
    startDate: null,
    dueDate: null,
    estimate: null,
    assigneeId: null,
  });
}

/** Tarefa editável pelo ator para a ação, já com a versão conferida (R5 de projetos, AC-20). */
export async function writableTask(
  actor: Actor,
  taskId: string,
  action:
    "task.update" | "task.progress" | "task.checklist" | "task.convertItem",
  version?: number,
) {
  const access = await getTaskAccessById(actor, taskId);
  assertWritable(access);
  authorize(actor, action, access.target);
  if (version !== undefined && version !== access.task.version)
    throw await conflictError(db, "task", access.task.id);
  return access;
}

export async function updateTask(
  actor: Actor,
  input: UpdateTaskInput,
): Promise<TaskRef> {
  const access = await writableTask(
    actor,
    input.taskId,
    "task.update",
    input.version,
  );
  const { task } = access;
  // D5: só a principal tem lista; a subtarefa ignora o campo.
  const list =
    task.parentId === null
      ? input.listId === task.listId
        ? { id: task.listId, name: await listName(task.listId) }
        : await activeListOf(task.projectId, input.listId)
      : { id: null, name: null };
  const data = { ...fieldData(input), listId: list.id };
  const names = { statusName: task.status.name, listName: list.name };
  const currentListName =
    list.id === task.listId ? list.name : await listName(task.listId);
  const before = taskSnapshot(task, {
    statusName: task.status.name,
    listName: currentListName,
  });
  const changes = changedFields(
    before,
    taskSnapshot({ ...task, ...data }, names),
  );
  if (!changes) return refOf(task);

  await db.$transaction(async (tx) => {
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt: null },
      data: { ...data, version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    if (list.id && list.id !== task.listId) await lockActiveList(tx, list.id);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.update",
      entityType: "task",
      entityId: task.id,
      before: changes.before,
      after: changes.after,
    });
  });
  return refOf(task);
}

/** D4: o novo responsável precisa ter acesso; se colaborava, sai da lista de colaboradores. */
export async function assignTask(
  actor: Actor,
  input: AssignInput,
): Promise<TaskRef> {
  const { task, project } = await writableTask(
    actor,
    input.taskId,
    "task.update",
    input.version,
  );
  if (input.assigneeId === task.assigneeId) return refOf(task);
  if (input.assigneeId)
    await assertProjectMember(project, input.assigneeId, "assigneeId");

  await db.$transaction(async (tx) => {
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt: null },
      data: { assigneeId: input.assigneeId, version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    const removed = input.assigneeId
      ? await tx.taskCollaborator.deleteMany({
          where: { taskId: task.id, userId: input.assigneeId },
        })
      : { count: 0 };
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.assign",
      entityType: "task",
      entityId: task.id,
      before: { assigneeId: task.assigneeId },
      after: {
        assigneeId: input.assigneeId,
        ...(removed.count > 0 ? { leftCollaborators: true } : {}),
      },
    });
  });
  return refOf(task);
}

const duplicateCollaborator = (message: string) =>
  new DomainError("DUPLICATE", message, { field: "userId" });

const ALREADY_ASSIGNEE = "Esta pessoa já é a responsável pela tarefa.";
const ALREADY_COLLABORATOR = "Esta pessoa já colabora nesta tarefa.";

export async function addCollaborator(
  actor: Actor,
  input: CollaboratorInput,
): Promise<TaskRef> {
  const { task, project } = await writableTask(
    actor,
    input.taskId,
    "task.update",
  );
  if (input.userId === task.assigneeId)
    throw duplicateCollaborator(ALREADY_ASSIGNEE);
  await assertProjectMember(project, input.userId, "userId");
  try {
    await db.$transaction(async (tx) => {
      // A versão sobe para quem editar a tarefa ao mesmo tempo receber o conflito (D17); o update
      // também trava a tarefa, então a lista lida abaixo já inclui a de quem gravou antes.
      const updated = await tx.task.update({
        where: { id: task.id },
        data: { version: { increment: 1 } },
        select: { assigneeId: true, archivedAt: true },
      });
      if (updated.archivedAt) throw invalidState(TASK_ARCHIVED_MESSAGE);
      if (updated.assigneeId === input.userId)
        throw duplicateCollaborator(ALREADY_ASSIGNEE);
      const before = (
        await tx.taskCollaborator.findMany({
          where: { taskId: task.id },
          select: { userId: true },
        })
      ).map((row) => row.userId);
      if (before.includes(input.userId))
        throw duplicateCollaborator(ALREADY_COLLABORATOR);
      await tx.taskCollaborator.create({
        data: {
          organizationId: task.organizationId,
          taskId: task.id,
          userId: input.userId,
          addedById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "task.collaborators",
        entityType: "task",
        entityId: task.id,
        before: { collaboratorIds: [...before].sort() },
        after: { collaboratorIds: [...before, input.userId].sort() },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error))
      throw duplicateCollaborator(ALREADY_COLLABORATOR);
    throw error;
  }
  return refOf(task);
}

/** Remover não exige acesso atual da pessoa: quem perdeu o acesso também pode sair da tarefa (D4). */
export async function removeCollaborator(
  actor: Actor,
  input: CollaboratorInput,
): Promise<TaskRef> {
  const { task } = await writableTask(actor, input.taskId, "task.update");
  await db.$transaction(async (tx) => {
    const updated = await tx.task.update({
      where: { id: task.id },
      data: { version: { increment: 1 } },
      select: { archivedAt: true },
    });
    if (updated.archivedAt) throw invalidState(TASK_ARCHIVED_MESSAGE);
    const before = (
      await tx.taskCollaborator.findMany({
        where: { taskId: task.id },
        select: { userId: true },
      })
    ).map((row) => row.userId);
    const removed = await tx.taskCollaborator.deleteMany({
      where: { taskId: task.id, userId: input.userId },
    });
    if (removed.count === 0) throw notFound();
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.collaborators",
      entityType: "task",
      entityId: task.id,
      before: { collaboratorIds: [...before].sort() },
      after: {
        collaboratorIds: before.filter((id) => id !== input.userId).sort(),
      },
    });
  });
  return refOf(task);
}

/** Status do mesmo projeto; quem está envolvido também muda (task.progress, decisão 1). */
export async function changeTaskStatus(
  actor: Actor,
  input: StatusChangeInput,
): Promise<TaskRef> {
  const { task } = await writableTask(
    actor,
    input.taskId,
    "task.progress",
    input.version,
  );
  const status = await db.taskStatus.findFirst({
    where: { id: input.statusId, projectId: task.projectId },
    select: { id: true, name: true },
  });
  if (!status)
    throw new DomainError("INVALID_STATE", "Escolha um status deste projeto.", {
      field: "statusId",
    });
  if (status.id === task.statusId) return refOf(task);

  await db.$transaction(async (tx) => {
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt: null },
      data: { statusId: status.id, version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.status",
      entityType: "task",
      entityId: task.id,
      before: { statusId: task.statusId, statusName: task.status.name },
      after: { statusId: status.id, statusName: status.name },
    });
  });
  return refOf(task);
}

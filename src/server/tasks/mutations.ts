import "server-only";
import { dateOnlyToDate, dateToDateOnly } from "@/lib/dates";
import type { ProjectPriority } from "@/lib/projects";
import {
  MAX_TASK_DEPTH,
  completionChange,
  formatTaskNumber,
  isOpenCategory,
} from "@/lib/tasks";
import {
  DUE_BEFORE_START_MESSAGE,
  type ArchiveTaskInput,
  type AssignInput,
  type BlockInput,
  type CollaboratorInput,
  type CreateTaskInput,
  type QuickCreateInput,
  type StatusChangeInput,
  type UnblockInput,
  type UpdateTaskInput,
} from "@/lib/validation/tasks";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import {
  getProjectAccess,
  lockProjectRow,
  projectMembersWhere,
} from "@/server/authz/project-access";
import {
  getTaskAccess,
  getTaskAccessById,
  lockTask,
  type TaskAccess,
} from "@/server/authz/task-access";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/server/errors";
import {
  assertDependenciesAllow,
  dateImpact,
  type DateImpact,
} from "@/server/tasks/dependencies";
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
export async function assertProjectMember(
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
async function lockListIfActive(
  tx: Prisma.TransactionClient,
  listId: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "task_list" WHERE "id" = ${listId} AND "archivedAt" IS NULL FOR SHARE`;
  return rows.length > 0;
}

export async function lockActiveList(
  tx: Prisma.TransactionClient,
  listId: string,
) {
  if (!(await lockListIfActive(tx, listId)))
    throw new DomainError("INVALID_STATE", LIST_INVALID_MESSAGE, {
      field: "listId",
    });
}

/** Lista ativa do projeto; a lista atual de uma tarefa é aceita mesmo se nada mudar. */
export async function activeListOf(projectId: string, listId: string | null) {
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

export type TaskFields = Pick<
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
    // Projeto travado antes de tudo (mesma ordem da configuração): status e lista lidos abaixo não são
    // removidos nem arquivados no meio.
    const locked = await lockProjectRow(tx, project.id, "share");
    if (!locked) throw notFound();
    if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    // Conferidos de novo na transação, com a principal travada (FOR SHARE): arquivar a principal espera
    // esta criação e, em seguida, arquiva também a subtarefa nova (D15).
    if (parent && (await lockParent(tx, parent.id)).archivedAt)
      throw invalidState(PARENT_ARCHIVED_MESSAGE);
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
  // A tarefa nova nasce em aberto. Quem chama já travou a principal.
  if (parent) await assertParentsNotDone(tx, parent.id);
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
    | "task.update"
    | "task.progress"
    | "task.checklist"
    | "task.convertItem"
    | "task.archive"
    | "task.labels"
    | "task.fields"
    | "task.duplicate",
  version?: number,
) {
  const access = await getTaskAccessById(actor, taskId);
  assertWritable(access);
  authorize(actor, action, access.target);
  if (version !== undefined && version !== access.task.version)
    throw await conflictError(db, "task", access.task.id);
  return access;
}

/**
 * Sem mudança não grava. Vencimento novo depois do início de sucessoras pede confirmação (D24): sem
 * `confirmImpact`, devolve as afetadas e não grava nada.
 */
export async function updateTask(
  actor: Actor,
  input: UpdateTaskInput,
): Promise<TaskRef | DateImpact> {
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

  const impact = await db.$transaction(async (tx) => {
    await lockTask(tx, task.id);
    // Com o projeto travado, nenhuma dependência nova aparece até gravar.
    if (!input.confirmImpact) {
      const found = await dateImpact(tx, task, input.dueDate);
      if (found) return found;
    }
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
    return null;
  });
  return impact ?? refOf(task);
}

/**
 * Muda um campo só (edição no lugar e lote, D31), com os demais como estão na versão vista (a mesma
 * conferida por `writableTask`). Só o vencimento pode pedir a confirmação de D24.
 */
export async function patchTask(
  actor: Actor,
  input: {
    taskId: string;
    version: number;
    priority?: ProjectPriority;
    listId?: string;
    dueDate?: string | null;
    confirmImpact?: boolean;
  },
): Promise<TaskRef | DateImpact> {
  const { task } = await writableTask(
    actor,
    input.taskId,
    "task.update",
    input.version,
  );
  const startDate = dateToDateOnly(task.startDate);
  // O formulário completo confere a ordem das datas no Zod; aqui o início vem do banco.
  if (input.dueDate && startDate && input.dueDate < startDate)
    throw new DomainError("INVALID_STATE", DUE_BEFORE_START_MESSAGE, {
      field: "dueDate",
    });
  return updateTask(actor, {
    taskId: task.id,
    version: input.version,
    title: task.title,
    description: task.description,
    type: task.type,
    acceptanceCriteria: task.acceptanceCriteria,
    priority: input.priority ?? task.priority,
    startDate,
    dueDate:
      input.dueDate === undefined
        ? dateToDateOnly(task.dueDate)
        : input.dueDate,
    estimate: task.estimateMinutes,
    listId: input.listId ?? task.listId,
    confirmImpact: input.confirmImpact ?? false,
  });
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
    await lockTask(tx, task.id);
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
      await lockTask(tx, task.id);
      // A versão sobe para quem editar a tarefa ao mesmo tempo receber o conflito (D17); a tarefa
      // está travada, então a lista lida abaixo já inclui a de quem gravou antes.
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
    await lockTask(tx, task.id);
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
  if (input.statusId === task.statusId) return refOf(task);

  await db.$transaction(async (tx) => {
    // Mesma ordem de travas da restauração (projeto → principal → tarefa): concluir a principal espera
    // esta mudança, e vice-versa.
    if (task.parentId) {
      await lockProjectRow(tx, task.projectId, "share");
      await lockParent(tx, task.parentId);
    }
    // Lido com o projeto travado (lockTask): o status não é removido no meio (D7).
    await lockTask(tx, task.id);
    const status = await tx.taskStatus.findFirst({
      where: { id: input.statusId, projectId: task.projectId },
      select: { id: true, name: true, category: true },
    });
    if (!status)
      throw new DomainError(
        "INVALID_STATE",
        "Escolha um status deste projeto.",
        { field: "statusId" },
      );
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt: null },
      data: { statusId: status.id, version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    // A versão garante o mesmo status de antes, mas a categoria dele pode ter mudado nas configurações
    // até a trava: lida aqui, sob a trava do projeto. A recusa desfaz a escrita.
    const previous = await tx.taskStatus.findUniqueOrThrow({
      where: { id: task.statusId },
      select: { category: true },
    });
    await assertDependenciesAllow(
      tx,
      task.id,
      previous.category,
      status.category,
    );
    if (status.category === "DONE" && previous.category !== "DONE")
      await assertNoOpenSubtasks(tx, task.id, "statusId");
    if (
      task.parentId &&
      isOpenCategory(status.category) &&
      !isOpenCategory(previous.category)
    )
      await assertParentsNotDone(tx, task.parentId, "statusId");
    const completedAt = completionChange(previous.category, status.category);
    if (completedAt !== undefined)
      await tx.task.update({
        where: { id: task.id },
        data: { completedAt },
      });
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

const ALREADY_BLOCKED = "Esta tarefa já está bloqueada.";
const NOT_BLOCKED = "Esta tarefa não está bloqueada.";
const NOT_ARCHIVED = "Esta tarefa não está arquivada.";
const LIST_ARCHIVED_ON_RESTORE =
  "A lista desta tarefa está arquivada. Restaure a lista antes.";

/** D11: bloqueio separado do status; quem está envolvido também bloqueia (task.progress). */
export async function blockTask(
  actor: Actor,
  input: BlockInput,
): Promise<TaskRef> {
  const { task, project } = await writableTask(
    actor,
    input.taskId,
    "task.progress",
    input.version,
  );
  if (task.blockedAt) throw invalidState(ALREADY_BLOCKED);
  if (input.ownerId)
    await assertProjectMember(project, input.ownerId, "ownerId");

  await db.$transaction(async (tx) => {
    await lockTask(tx, task.id);
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, blockedAt: null },
      data: {
        blockedReason: input.reason,
        blockedOwnerId: input.ownerId,
        blockedAt: new Date(),
        blockedById: actor.id,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.block",
      entityType: "task",
      entityId: task.id,
      before: { blockedReason: null, blockedOwnerId: null },
      after: {
        blockedReason: input.reason,
        blockedOwnerId: input.ownerId,
      },
    });
  });
  return refOf(task);
}

/** D11: limpa o bloqueio; a resolução (quem, quando, observação) fica na auditoria. */
export async function unblockTask(
  actor: Actor,
  input: UnblockInput,
): Promise<TaskRef> {
  const { task } = await writableTask(
    actor,
    input.taskId,
    "task.progress",
    input.version,
  );
  if (!task.blockedAt) throw invalidState(NOT_BLOCKED);

  await db.$transaction(async (tx) => {
    await lockTask(tx, task.id);
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version },
      data: {
        blockedReason: null,
        blockedOwnerId: null,
        blockedAt: null,
        blockedById: null,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.unblock",
      entityType: "task",
      entityId: task.id,
      before: {
        blockedReason: task.blockedReason,
        blockedOwnerId: task.blockedOwnerId,
      },
      after: { blockedReason: null, blockedOwnerId: null, note: input.note },
    });
  });
  return refOf(task);
}

/** Trava a principal (FOR SHARE) para conferir que continua ativa até o fim da transação. */
export async function lockParent(
  tx: Prisma.TransactionClient,
  parentId: string,
) {
  const [parent] = await tx.$queryRaw<
    { number: number; archivedAt: Date | null }[]
  >`SELECT "number", "archivedAt" FROM "task" WHERE "id" = ${parentId} FOR SHARE`;
  if (!parent) throw notFound();
  return parent;
}

/*
 * D5: tarefa concluída não tem subtarefa em aberto. Não conclui com alguma abaixo dela e, concluída, não
 * recebe trabalho aberto de volta. Cancelada e arquivada não seguram.
 */

const listFormat = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** Descendentes da tarefa (subtarefas e sub-subtarefas, D1). */
const descendantsOf = (taskId: string): Prisma.TaskWhereInput => ({
  OR: [{ parentId: taskId }, { parent: { parentId: taskId } }],
});

/**
 * Trava os descendentes em ordem (nível e id) antes da cascata ou da conferência. Quem cria, reabre ou
 * restaura sob eles termina antes, e a consulta seguinte, com um instantâneo novo, já vê o resultado; a
 * ordem fixa evita deadlock entre duas escritas na mesma árvore.
 */
async function lockDescendants(tx: Prisma.TransactionClient, taskId: string) {
  await tx.$queryRaw`
    SELECT "id" FROM "task"
    WHERE "parentId" = ${taskId}
       OR "parentId" IN (SELECT "id" FROM "task" WHERE "parentId" = ${taskId})
    ORDER BY "depth", "id"
    FOR NO KEY UPDATE`;
}

/** Antes de concluir. Chamar com a tarefa já escrita na transação: quem trava a principal espera. */
async function assertNoOpenSubtasks(
  tx: Prisma.TransactionClient,
  taskId: string,
  field?: string,
): Promise<void> {
  await lockDescendants(tx, taskId);
  const rows = await tx.task.findMany({
    where: { AND: [descendantsOf(taskId), { archivedAt: null }] },
    select: { number: true, status: { select: { category: true } } },
    orderBy: { number: "asc" },
  });
  const open = rows.filter((row) => isOpenCategory(row.status.category));
  if (open.length === 0) return;
  const numbers = listFormat.format(
    open.map((row) => formatTaskNumber(row.number)),
  );
  const subject =
    open.length === 1 ? "Subtarefa em aberto" : "Subtarefas em aberto";
  throw new DomainError(
    "INVALID_STATE",
    `${subject}: ${numbers}. Conclua ou cancele antes.`,
    { field },
  );
}

/**
 * Antes de deixar algo em aberto sob `parentId` (criar, reabrir, restaurar). Chamar com a principal travada
 * na transação: concluí-la espera. A mensagem nomeia a concluída mais alta, que se reabre primeiro.
 */
async function assertParentsNotDone(
  tx: Prisma.TransactionClient,
  parentId: string,
  field?: string,
): Promise<void> {
  const select = {
    number: true,
    status: { select: { category: true } },
  } as const;
  const parent = await tx.task.findUnique({
    where: { id: parentId },
    select: { ...select, parent: { select } },
  });
  const done = [parent?.parent, parent].find(
    (task) => task?.status.category === "DONE",
  );
  if (done)
    throw new DomainError(
      "INVALID_STATE",
      `A tarefa principal ${formatTaskNumber(done.number)} está concluída. Reabra-a antes.`,
      { field },
    );
}

/**
 * D15: arquiva a tarefa e os descendentes ainda ativos com o mesmo instante, para a restauração trazer
 * de volta só esses. Cada um recebe a própria entrada na linha do tempo.
 */
export async function archiveTask(
  actor: Actor,
  input: ArchiveTaskInput,
): Promise<TaskRef> {
  const { task } = await writableTask(
    actor,
    input.taskId,
    "task.archive",
    input.version,
  );
  await db.$transaction(async (tx) => {
    await lockTask(tx, task.id);
    await lockDescendants(tx, task.id);
    const data = {
      archivedAt: new Date(),
      archivedById: actor.id,
      version: { increment: 1 },
    };
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt: null },
      data,
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    const descendants = await tx.task.updateManyAndReturn({
      where: { AND: [descendantsOf(task.id), { archivedAt: null }] },
      data,
      select: { id: true },
    });
    await auditCascade(tx, actor, "task.archive", task, descendants, true);
  });
  return refOf(task);
}

/**
 * D15: restaura a tarefa e os descendentes arquivados no mesmo instante (os arquivados antes continuam
 * arquivados). Subtarefa com principal arquivada e principal em lista arquivada são recusadas.
 */
export async function restoreTask(
  actor: Actor,
  input: ArchiveTaskInput,
): Promise<TaskRef> {
  const access = await getTaskAccessById(actor, input.taskId);
  const { task, project } = access;
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "task.restore", access.target);
  if (!task.archivedAt) throw invalidState(NOT_ARCHIVED);
  if (input.version !== task.version)
    throw await conflictError(db, "task", task.id);
  const archivedAt = task.archivedAt;

  await db.$transaction(async (tx) => {
    // Ordem das travas igual à do arquivamento: projeto → principal → tarefa → descendentes. Com a
    // principal travada, arquivá-la espera esta restauração e leva a subtarefa restaurada junto.
    await lockProjectRow(tx, project.id, "share");
    if (task.parentId) {
      const parent = await lockParent(tx, task.parentId);
      if (parent.archivedAt)
        throw invalidState(
          `Restaure antes a tarefa principal ${formatTaskNumber(parent.number)}.`,
        );
    }
    await lockTask(tx, task.id, { allowArchived: true });
    await lockDescendants(tx, task.id);
    // D9: nenhuma tarefa ativa em lista arquivada.
    if (task.listId && !(await lockListIfActive(tx, task.listId)))
      throw invalidState(LIST_ARCHIVED_ON_RESTORE);
    const data = {
      archivedAt: null,
      archivedById: null,
      version: { increment: 1 },
    };
    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt },
      data,
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    const descendants = await tx.task.updateManyAndReturn({
      where: { AND: [descendantsOf(task.id), { archivedAt }] },
      data,
      select: { id: true },
    });
    // Trabalho em aberto não volta para baixo de tarefa concluída; a recusa desfaz a restauração.
    if (task.parentId) {
      const restored = await tx.task.findMany({
        where: { id: { in: [task.id, ...descendants.map(({ id }) => id)] } },
        select: { status: { select: { category: true } } },
      });
      if (restored.some(({ status }) => isOpenCategory(status.category)))
        await assertParentsNotDone(tx, task.parentId);
    }
    await auditCascade(tx, actor, "task.restore", task, descendants, false);
  });
  return refOf(task);
}

async function auditCascade(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: "task.archive" | "task.restore",
  task: { id: string; number: number },
  descendants: { id: string }[],
  archived: boolean,
) {
  const entry = (entityId: string, after: Record<string, unknown>) =>
    recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action,
      entityType: "task",
      entityId,
      before: { archived: !archived },
      after: { archived, ...after },
    });
  await entry(task.id, { subtasks: descendants.length });
  for (const descendant of descendants)
    await entry(descendant.id, { withTaskNumber: task.number });
}

import "server-only";
import { localDateTimeToUtc } from "@/lib/dates";
import { nameKey } from "@/lib/projects";
import { moveInOrder } from "@/lib/sprints";
import type {
  CreateSprintInput,
  MoveTaskSprintInput,
  PlanTasksInput,
  ReorderBacklogInput,
  UpdateSprintInput,
} from "@/lib/validation/sprint";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import {
  getProjectAccess,
  lockProjectRow,
} from "@/server/authz/project-access";
import { lockTask, visibleTasksWhere } from "@/server/authz/task-access";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import {
  SPRINT_CLOSED_MESSAGE,
  SPRINT_NAME_TAKEN,
  SPRINT_PERIOD_INVALID,
  TASK_IN_OTHER_SPRINT,
  TASK_NOT_PLANNABLE,
  fieldError,
  loadSprint,
  lockSprint,
  type SprintRef,
} from "@/server/sprints/shared";
import { assertProjectMember } from "@/server/tasks/mutations";
import {
  PROJECT_ARCHIVED_MESSAGE,
  invalidState,
  isUniqueViolation,
  notFound,
} from "@/server/tasks/shared";

async function organizationZone(actor: Actor) {
  const org = await db.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });
  return org.timezone;
}

function period(input: { startsAt: string; endsAt: string }, timeZone: string) {
  const startsAt = localDateTimeToUtc(input.startsAt, timeZone);
  const endsAt = localDateTimeToUtc(input.endsAt, timeZone);
  if (endsAt <= startsAt) throw fieldError("endsAt", SPRINT_PERIOD_INVALID);
  return { startsAt, endsAt };
}

export async function createSprint(
  actor: Actor,
  input: CreateSprintInput,
): Promise<SprintRef> {
  const { project, permission } = await getProjectAccess(
    actor,
    input.projectId,
  );
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "sprint.create", {
    permission,
    archived: Boolean(project.archivedAt),
    isOwner: false,
  });
  await assertProjectMember(project, input.ownerId, "ownerId");
  const dates = period(input, await organizationZone(actor));
  try {
    return await db.$transaction(async (tx) => {
      const locked = await lockProjectRow(tx, project.id, "share");
      if (!locked) throw notFound();
      if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
      const sprint = await tx.sprint.create({
        data: {
          organizationId: actor.organizationId,
          projectId: project.id,
          name: input.name,
          nameKey: nameKey(input.name),
          goal: input.goal,
          description: input.description,
          ownerId: input.ownerId,
          createdById: actor.id,
          ...dates,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "sprint.create",
        entityType: "sprint",
        entityId: sprint.id,
        after: {
          name: sprint.name,
          ownerId: sprint.ownerId,
          startsAt: dates.startsAt.toISOString(),
          endsAt: dates.endsAt.toISOString(),
        },
      });
      return { id: sprint.id, projectId: project.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw fieldError("name", SPRINT_NAME_TAKEN);
    throw error;
  }
}

export async function updateSprint(
  actor: Actor,
  input: UpdateSprintInput,
): Promise<SprintRef> {
  const { sprint, project, target } = await loadSprint(actor, input.sprintId);
  if (target.archived) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "sprint.manage", target);
  if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
    throw invalidState(SPRINT_CLOSED_MESSAGE);
  if (input.ownerId !== sprint.ownerId)
    await assertProjectMember(project, input.ownerId, "ownerId");
  const dates = period(input, await organizationZone(actor));
  try {
    await db.$transaction(async (tx) => {
      await lockSprint(tx, sprint.id);
      const result = await tx.sprint.updateMany({
        where: {
          id: sprint.id,
          version: input.version,
          status: { in: ["PLANNED", "ACTIVE"] },
        },
        data: {
          name: input.name,
          nameKey: nameKey(input.name),
          goal: input.goal,
          description: input.description,
          ownerId: input.ownerId,
          ...dates,
          version: { increment: 1 },
        },
      });
      if (result.count === 0)
        throw await conflictError(tx, "sprint", sprint.id);
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "sprint.update",
        entityType: "sprint",
        entityId: sprint.id,
        before: {
          name: sprint.name,
          ownerId: sprint.ownerId,
          startsAt: sprint.startsAt.toISOString(),
          endsAt: sprint.endsAt.toISOString(),
        },
        after: {
          name: input.name,
          ownerId: input.ownerId,
          startsAt: dates.startsAt.toISOString(),
          endsAt: dates.endsAt.toISOString(),
        },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw fieldError("name", SPRINT_NAME_TAKEN);
    throw error;
  }
  return { id: sprint.id, projectId: project.id };
}

type SprintRow = { id: string; name: string; projectId: string };

/** Núcleo de "incluir", dentro da transação, com a sprint e as tarefas já travadas. */
async function includeTasks(
  tx: Prisma.TransactionClient,
  actor: Actor,
  sprint: SprintRow,
  taskIds: string[],
  whileActive: boolean,
) {
  // Em ordem de id (taskIds já está ordenado), como o resto das travas.
  for (const taskId of taskIds)
    await lockTask(tx, taskId, { allowArchived: true });
  const tasks = await tx.task.findMany({
    where: { id: { in: taskIds }, organizationId: actor.organizationId },
    select: {
      id: true,
      projectId: true,
      parentId: true,
      archivedAt: true,
      number: true,
      status: { select: { category: true } },
      sprintLinks: { where: { removedAt: null }, select: { id: true } },
    },
  });
  if (tasks.length !== taskIds.length) throw notFound();
  for (const task of tasks) {
    if (
      task.projectId !== sprint.projectId ||
      task.parentId !== null ||
      task.archivedAt ||
      task.status.category === "DONE" ||
      task.status.category === "CANCELED"
    )
      throw invalidState(TASK_NOT_PLANNABLE);
    if (task.sprintLinks.length > 0) throw invalidState(TASK_IN_OTHER_SPRINT);
  }
  await tx.sprintTask.createMany({
    data: taskIds.map((taskId) => ({
      organizationId: actor.organizationId,
      sprintId: sprint.id,
      taskId,
      addedById: actor.id,
    })),
  });
  await recordAudit(tx, {
    organizationId: actor.organizationId,
    actorId: actor.id,
    action: "sprint.plan",
    entityType: "sprint",
    entityId: sprint.id,
    after: {
      added: tasks.map((task) => task.number).sort((a, b) => a - b),
      whileActive,
    },
  });
  for (const task of tasks)
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.sprint",
      entityType: "task",
      entityId: task.id,
      after: {
        sprintId: sprint.id,
        sprintName: sprint.name,
        event: "added",
      },
    });
}

/** Incluir (R3): só tarefa principal aberta, do projeto da sprint e sem participação aberta. */
export async function addTasksToSprint(
  actor: Actor,
  input: PlanTasksInput,
): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  if (target.archived) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "sprint.plan", target);
  if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
    throw invalidState(SPRINT_CLOSED_MESSAGE);
  const taskIds = [...new Set(input.taskIds)].sort();
  // Tarefa que a pessoa não vê é "não encontrada", sem revelar que existe.
  const visible = await db.task.count({
    where: { AND: [{ id: { in: taskIds } }, visibleTasksWhere(actor)] },
  });
  if (visible !== taskIds.length) throw notFound();
  try {
    await db.$transaction(async (tx) => {
      await lockSprint(tx, sprint.id);
      const fresh = await tx.sprint.findUniqueOrThrow({
        where: { id: sprint.id },
        select: { status: true },
      });
      if (fresh.status === "CLOSED" || fresh.status === "CANCELED")
        throw invalidState(SPRINT_CLOSED_MESSAGE);
      await includeTasks(tx, actor, sprint, taskIds, fresh.status === "ACTIVE");
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw invalidState(TASK_IN_OTHER_SPRINT);
    throw error;
  }
  return { id: sprint.id, projectId: sprint.projectId };
}

/** Núcleo de "remover", dentro da transação, com a sprint e as tarefas já travadas. */
async function excludeTasks(
  tx: Prisma.TransactionClient,
  actor: Actor,
  sprint: SprintRow,
  taskIds: string[],
) {
  const result = await tx.sprintTask.updateMany({
    where: { sprintId: sprint.id, taskId: { in: taskIds }, removedAt: null },
    data: {
      removedAt: new Date(),
      removedById: actor.id,
      outcome: "RETURNED",
    },
  });
  if (result.count !== taskIds.length) throw notFound();
  await recordAudit(tx, {
    organizationId: actor.organizationId,
    actorId: actor.id,
    action: "sprint.unplan",
    entityType: "sprint",
    entityId: sprint.id,
    after: { removedTaskIds: taskIds },
  });
  for (const taskId of taskIds)
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.sprint",
      entityType: "task",
      entityId: taskId,
      after: {
        sprintId: sprint.id,
        sprintName: sprint.name,
        event: "removed",
      },
    });
}

/** Remover (R3): fecha a participação com RETURNED; a tarefa volta ao backlog na posição que tinha. */
export async function removeTasksFromSprint(
  actor: Actor,
  input: PlanTasksInput,
): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  if (target.archived) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "sprint.plan", target);
  if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
    throw invalidState(SPRINT_CLOSED_MESSAGE);
  const taskIds = [...new Set(input.taskIds)].sort();
  await db.$transaction(async (tx) => {
    await lockSprint(tx, sprint.id);
    const fresh = await tx.sprint.findUniqueOrThrow({
      where: { id: sprint.id },
      select: { status: true },
    });
    if (fresh.status === "CLOSED" || fresh.status === "CANCELED")
      throw invalidState(SPRINT_CLOSED_MESSAGE);
    for (const taskId of taskIds)
      await lockTask(tx, taskId, { allowArchived: true });
    await excludeTasks(tx, actor, sprint, taskIds);
  });
  return { id: sprint.id, projectId: sprint.projectId };
}

/**
 * Trocar a tarefa de uma sprint para outra (R3) numa transação só: ou ela sai de uma e entra na outra, ou nada
 * muda. Exige planejar nas duas; as duas travadas em ordem de id, como o resto.
 */
export async function moveTaskToSprint(
  actor: Actor,
  input: MoveTaskSprintInput,
): Promise<SprintRef> {
  const from = await loadSprint(actor, input.fromSprintId);
  const to = await loadSprint(actor, input.toSprintId);
  for (const { target } of [from, to]) {
    if (target.archived) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    authorize(actor, "sprint.plan", target);
  }
  for (const { sprint } of [from, to])
    if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
      throw invalidState(SPRINT_CLOSED_MESSAGE);
  const taskIds = [input.taskId];
  const visible = await db.task.count({
    where: { AND: [{ id: input.taskId }, visibleTasksWhere(actor)] },
  });
  if (visible !== 1) throw notFound();
  try {
    await db.$transaction(async (tx) => {
      const sprints = [from.sprint, to.sprint].sort((x, y) =>
        x.id < y.id ? -1 : 1,
      );
      for (const sprint of sprints) await lockSprint(tx, sprint.id);
      const fresh = await tx.sprint.findMany({
        where: { id: { in: sprints.map((sprint) => sprint.id) } },
        select: { id: true, status: true },
      });
      for (const row of fresh)
        if (row.status === "CLOSED" || row.status === "CANCELED")
          throw invalidState(SPRINT_CLOSED_MESSAGE);
      await excludeTasks(tx, actor, from.sprint, taskIds);
      await includeTasks(
        tx,
        actor,
        to.sprint,
        taskIds,
        fresh.find((row) => row.id === to.sprint.id)?.status === "ACTIVE",
      );
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw invalidState(TASK_IN_OTHER_SPRINT);
    throw error;
  }
  return { id: to.sprint.id, projectId: to.sprint.projectId };
}

/** Reordenar o backlog (R2): renumera tudo de 1 a n (a ordem exibida) e aplica o movimento. */
export async function reorderBacklog(
  actor: Actor,
  input: ReorderBacklogInput,
): Promise<{ projectId: string }> {
  const { project, permission } = await getProjectAccess(
    actor,
    input.projectId,
  );
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "sprint.plan", {
    permission,
    archived: Boolean(project.archivedAt),
    isOwner: false,
  });
  await db.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, project.id, "update");
    if (!locked) throw notFound();
    if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    const rows = await tx.task.findMany({
      where: {
        projectId: project.id,
        parentId: null,
        archivedAt: null,
        status: { category: { in: ["NOT_STARTED", "IN_PROGRESS"] } },
        sprintLinks: { none: { removedAt: null } },
      },
      orderBy: [
        { backlogPosition: { sort: "asc", nulls: "last" } },
        { number: "asc" },
      ],
      select: { id: true, backlogPosition: true },
    });
    const ids = rows.map((row) => row.id);
    if (!ids.includes(input.taskId)) throw notFound();
    const current = new Map(rows.map((row) => [row.id, row.backlogPosition]));
    for (const [index, id] of moveInOrder(
      ids,
      input.taskId,
      input.move,
    ).entries()) {
      const position = index + 1;
      if (current.get(id) !== position)
        await tx.task.updateMany({
          where: { id },
          data: { backlogPosition: position },
        });
    }
  });
  return { projectId: project.id };
}

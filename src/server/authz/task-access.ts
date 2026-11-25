import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Actor, TaskTarget } from "@/server/authz/policy";
import {
  getProjectAccess,
  visibleProjectsWhere,
} from "@/server/authz/project-access";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

/** Filtro das tarefas que o ator pode ver: as dos projetos visíveis (R5). */
export function visibleTasksWhere(actor: Actor): Prisma.TaskWhereInput {
  return {
    organizationId: actor.organizationId,
    project: visibleProjectsWhere(actor),
  };
}

/**
 * `collaborators` traz só a linha do próprio ator (para calcular `involved`), não a lista completa:
 * quem precisar dos colaboradores da tarefa consulta à parte.
 */
const include = (actorId: string) =>
  ({
    status: true,
    collaborators: { where: { userId: actorId }, select: { userId: true } },
  }) satisfies Prisma.TaskInclude;

type TaskRow = Prisma.TaskGetPayload<{ include: ReturnType<typeof include> }>;

async function withAccess(actor: Actor, task: TaskRow | null) {
  if (!task) throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  const { project, permission } = await getProjectAccess(actor, task.projectId);
  const involved =
    task.assigneeId === actor.id || task.collaborators.length > 0;
  const target: TaskTarget = {
    permission,
    archived: Boolean(project.archivedAt),
    taskArchived: Boolean(task.archivedAt),
    involved,
  };
  return { task, project, permission, involved, target };
}

/** Tarefa pelo número dentro do projeto da rota; número de outro projeto ou sem acesso: NOT_FOUND. */
export async function getTaskAccess(
  actor: Actor,
  projectId: string,
  number: number,
) {
  const task = await db.task.findFirst({
    where: { AND: [{ projectId, number }, visibleTasksWhere(actor)] },
    include: include(actor.id),
  });
  return withAccess(actor, task);
}

export async function getTaskAccessById(actor: Actor, taskId: string) {
  const task = await db.task.findFirst({
    where: { AND: [{ id: taskId }, visibleTasksWhere(actor)] },
    include: include(actor.id),
  });
  return withAccess(actor, task);
}

export type TaskAccess = Awaited<ReturnType<typeof getTaskAccessById>>;

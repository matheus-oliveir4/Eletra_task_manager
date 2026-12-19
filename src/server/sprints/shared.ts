import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  getProjectAccess,
  lockProjectRow,
} from "@/server/authz/project-access";
import type { Actor, SprintTarget } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";
import {
  PROJECT_ARCHIVED_MESSAGE,
  invalidState,
  notFound,
} from "@/server/tasks/shared";

export const SPRINT_CLOSED_MESSAGE =
  "Esta sprint já foi encerrada ou cancelada.";
export const TASK_IN_OTHER_SPRINT = "Esta tarefa já está em outra sprint.";
export const TASK_NOT_PLANNABLE =
  "Só tarefas principais abertas e sem sprint entram numa sprint.";
export const SPRINT_NAME_TAKEN =
  "Já existe uma sprint com este nome no projeto.";
export const SPRINT_PERIOD_INVALID = "O fim precisa ser depois do início.";

export const fieldError = (field: string, message: string) =>
  new DomainError("INVALID_STATE", message, { field });

export type SprintRef = { id: string; projectId: string };

/** Sprint da organização do ator, com a permissão dele no projeto. Sem acesso: NOT_FOUND. */
export async function loadSprint(actor: Actor, sprintId: string) {
  const sprint = await db.sprint.findFirst({
    where: { id: sprintId, organizationId: actor.organizationId },
  });
  if (!sprint) throw notFound();
  const { project, permission } = await getProjectAccess(
    actor,
    sprint.projectId,
  );
  const target: SprintTarget = {
    permission,
    archived: Boolean(project.archivedAt),
    isOwner: sprint.ownerId === actor.id,
  };
  return { sprint, project, target };
}

/**
 * Trava a sprint (FOR NO KEY UPDATE) até o fim da transação, depois de travar o projeto (FOR SHARE), na
 * mesma ordem de `lockTask`. Quem trava várias sprints ou tarefas faz em ordem de id.
 */
export async function lockSprint(
  tx: Prisma.TransactionClient,
  sprintId: string,
) {
  const [row] = await tx.$queryRaw<{ projectId: string }[]>`
    SELECT "projectId" FROM "sprint" WHERE "id" = ${sprintId}`;
  if (!row) throw notFound();
  const project = await lockProjectRow(tx, row.projectId, "share");
  if (!project) throw notFound();
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  await tx.$queryRaw`SELECT "id" FROM "sprint" WHERE "id" = ${sprintId} FOR NO KEY UPDATE`;
}

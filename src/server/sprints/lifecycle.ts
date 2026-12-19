import "server-only";
import { dateToDateOnly } from "@/lib/dates";
import { canTransition, type SprintOutcome } from "@/lib/sprints";
import { formatTaskNumber, todayInTimeZone } from "@/lib/tasks";
import type {
  CancelSprintInput,
  CloseSprintInput,
  StartSprintInput,
} from "@/lib/validation/sprint";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { lockTask } from "@/server/authz/task-access";
import { db } from "@/server/db";
import {
  SPRINT_CLOSED_MESSAGE,
  TASK_IN_OTHER_SPRINT,
  fieldError,
  loadSprint,
  lockSprint,
  type SprintRef,
} from "@/server/sprints/shared";
import {
  PROJECT_ARCHIVED_MESSAGE,
  invalidState,
  isUniqueViolation,
  notFound,
} from "@/server/tasks/shared";

type Decision = CloseSprintInput["decisions"][number];

/** R4: de Planejada para Em andamento, com a linha de base de cada participação aberta. */
export async function startSprint(
  actor: Actor,
  input: StartSprintInput,
): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  if (target.archived) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "sprint.manage", target);
  if (!canTransition(sprint.status, "ACTIVE"))
    throw invalidState("Só uma sprint planejada pode ser iniciada.");
  const { timezone } = await db.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });
  // Vencimento é uma data sem hora: compara com o dia do fim da sprint no fuso da organização.
  const lastDay = todayInTimeZone(timezone, sprint.endsAt);
  await db.$transaction(async (tx) => {
    await lockSprint(tx, sprint.id);
    const links = await tx.sprintTask.findMany({
      where: { sprintId: sprint.id, removedAt: null },
      select: {
        id: true,
        taskId: true,
        task: {
          select: { number: true, dueDate: true, estimateMinutes: true },
        },
      },
      orderBy: { taskId: "asc" },
    });
    for (const link of links)
      await lockTask(tx, link.taskId, { allowArchived: true });
    const late = links.filter((link) => {
      const due = dateToDateOnly(link.task.dueDate);
      return due !== null && due > lastDay;
    });
    if (late.length > 0 && !input.confirmLate)
      throw fieldError(
        "confirmLate",
        `${late.length} tarefa(s) vencem depois do fim da sprint: ${late
          .map((link) => formatTaskNumber(link.task.number))
          .join(", ")}. Confirme para iniciar assim mesmo.`,
      );
    const result = await tx.sprint.updateMany({
      where: { id: sprint.id, version: input.version, status: "PLANNED" },
      data: {
        status: "ACTIVE",
        startedAt: new Date(),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw await conflictError(tx, "sprint", sprint.id);
    for (const link of links)
      await tx.sprintTask.update({
        where: { id: link.id },
        data: {
          baselineSet: true,
          baselineEstimateMinutes: link.task.estimateMinutes,
        },
      });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "sprint.start",
      entityType: "sprint",
      entityId: sprint.id,
      after: {
        taskCount: links.length,
        baselineEstimateMinutes: links.reduce(
          (sum, link) => sum + (link.task.estimateMinutes ?? 0),
          0,
        ),
        lateTaskNumbers: late.map((link) => link.task.number),
        lateConfirmed: late.length > 0,
      },
    });
  });
  return { id: sprint.id, projectId: sprint.projectId };
}

const UNDECIDED_MESSAGE = (count: number) =>
  `${count} pendência(s) sem decisão. Atualize a tela e decida cada uma.`;
const BAD_DESTINATION_MESSAGE =
  "Transfira só para outra sprint planejada deste projeto.";

/**
 * Núcleo de encerrar e cancelar (R5). Relê as tarefas depois de travá-las: a categoria que vale é a de
 * agora, não a da tela. Concluída e Cancelada fecham sozinhas e a decisão que sobrar para elas é ignorada;
 * qualquer outra precisa de decisão, senão a transação inteira é desfeita.
 */
async function settleSprint(
  actor: Actor,
  input: {
    sprintId: string;
    version: number;
    summary: string | null;
    decisions: Decision[];
    to: "CLOSED" | "CANCELED";
  },
): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  if (target.archived) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "sprint.manage", target);
  if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
    throw invalidState(SPRINT_CLOSED_MESSAGE);
  if (!canTransition(sprint.status, input.to))
    throw invalidState("Só uma sprint em andamento pode ser encerrada.");
  const destinations = [
    ...new Set(
      input.decisions.flatMap((decision) =>
        decision.kind === "TRANSFER" ? [decision.sprintId] : [],
      ),
    ),
  ];
  try {
    await db.$transaction(async (tx) => {
      // Sempre em ordem de id, como o resto das travas.
      for (const id of [sprint.id, ...destinations].sort())
        await lockSprint(tx, id);
      const links = await tx.sprintTask.findMany({
        where: { sprintId: sprint.id, removedAt: null },
        select: { id: true, taskId: true },
        orderBy: { taskId: "asc" },
      });
      for (const link of links)
        await lockTask(tx, link.taskId, { allowArchived: true });
      const tasks = await tx.task.findMany({
        where: { id: { in: links.map((link) => link.taskId) } },
        select: { id: true, status: { select: { category: true } } },
      });
      const category = new Map(
        tasks.map((task) => [task.id, task.status.category]),
      );
      const inSprint = new Set(links.map((link) => link.taskId));
      for (const decision of input.decisions)
        if (!inSprint.has(decision.taskId)) throw notFound();
      const targets = await tx.sprint.findMany({
        where: { id: { in: destinations } },
        select: { id: true, name: true, projectId: true, status: true },
      });
      const destination = new Map(targets.map((item) => [item.id, item]));
      for (const decision of input.decisions) {
        if (decision.kind !== "TRANSFER") continue;
        const found = destination.get(decision.sprintId);
        if (
          !found ||
          found.projectId !== sprint.projectId ||
          found.status !== "PLANNED" ||
          found.id === sprint.id
        )
          throw invalidState(BAD_DESTINATION_MESSAGE);
      }
      const decisionOf = new Map(
        input.decisions.map((decision) => [decision.taskId, decision]),
      );
      const now = new Date();
      const counts = { COMPLETED: 0, CANCELED: 0, RETURNED: 0, TRANSFERRED: 0 };
      const events: Array<{
        taskId: string;
        event: string;
        toSprint?: { id: string; name: string };
      }> = [];
      let undecided = 0;
      for (const link of links) {
        const close = (outcome: SprintOutcome) =>
          tx.sprintTask.update({
            where: { id: link.id },
            data: { removedAt: now, removedById: actor.id, outcome },
          });
        const closedEvent = input.to === "CLOSED" ? "closed" : "canceled";
        const current = category.get(link.taskId);
        if (current === "DONE" || current === "CANCELED") {
          const outcome = current === "DONE" ? "COMPLETED" : "CANCELED";
          await close(outcome);
          counts[outcome] += 1;
          events.push({ taskId: link.taskId, event: closedEvent });
          continue;
        }
        const decision = decisionOf.get(link.taskId);
        if (!decision) {
          undecided += 1;
          continue;
        }
        if (decision.kind === "RETURN") {
          await close("RETURNED");
          counts.RETURNED += 1;
          events.push({ taskId: link.taskId, event: closedEvent });
          continue;
        }
        await close("TRANSFERRED");
        await tx.sprintTask.create({
          data: {
            organizationId: actor.organizationId,
            sprintId: decision.sprintId,
            taskId: link.taskId,
            addedById: actor.id,
          },
        });
        counts.TRANSFERRED += 1;
        const to = destination.get(decision.sprintId)!;
        events.push({
          taskId: link.taskId,
          event: "transferred",
          toSprint: { id: to.id, name: to.name },
        });
      }
      if (undecided > 0) throw invalidState(UNDECIDED_MESSAGE(undecided));
      const result = await tx.sprint.updateMany({
        where: { id: sprint.id, version: input.version, status: sprint.status },
        data: {
          status: input.to,
          summary: input.summary,
          version: { increment: 1 },
          ...(input.to === "CLOSED"
            ? { closedAt: now, closedById: actor.id }
            : { canceledAt: now, canceledById: actor.id }),
        },
      });
      if (result.count === 0)
        throw await conflictError(tx, "sprint", sprint.id);
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: input.to === "CLOSED" ? "sprint.close" : "sprint.cancel",
        entityType: "sprint",
        entityId: sprint.id,
        after: counts,
      });
      for (const { taskId, event, toSprint } of events)
        await recordAudit(tx, {
          organizationId: actor.organizationId,
          actorId: actor.id,
          action: "task.sprint",
          entityType: "task",
          entityId: taskId,
          after: {
            sprintId: sprint.id,
            sprintName: sprint.name,
            event,
            ...(toSprint
              ? { toSprintId: toSprint.id, toSprintName: toSprint.name }
              : {}),
          },
        });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw invalidState(TASK_IN_OTHER_SPRINT);
    throw error;
  }
  return { id: sprint.id, projectId: sprint.projectId };
}

export const closeSprint = (actor: Actor, input: CloseSprintInput) =>
  settleSprint(actor, { ...input, to: "CLOSED" });

export const cancelSprint = (actor: Actor, input: CancelSprintInput) =>
  settleSprint(actor, { ...input, to: "CANCELED" });

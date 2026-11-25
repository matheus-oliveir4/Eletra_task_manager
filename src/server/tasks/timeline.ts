import "server-only";
import { describeTaskChange, peopleIn } from "@/lib/task-timeline";
import { authorize, type Actor } from "@/server/authz/policy";
import { getTaskAccessById } from "@/server/authz/task-access";
import { db } from "@/server/db";

export const TIMELINE_LIMIT = 100;

export type TimelineEntry = {
  id: string;
  at: Date;
  actor: string | null;
  summary: string[];
};

type Snapshot = Record<string, unknown> | null;

const asSnapshot = (value: unknown): Snapshot =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** As 100 entradas mais recentes da auditoria da tarefa, com autor, quando e o que mudou (D16). */
export async function getTaskTimeline(
  actor: Actor,
  taskId: string,
): Promise<TimelineEntry[]> {
  const access = await getTaskAccessById(actor, taskId);
  authorize(actor, "task.view", access.target);
  const logs = await db.auditLog.findMany({
    where: {
      organizationId: actor.organizationId,
      entityType: "task",
      entityId: access.task.id,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: TIMELINE_LIMIT,
    select: {
      id: true,
      action: true,
      before: true,
      after: true,
      createdAt: true,
      actor: { select: { name: true } },
    },
  });
  const entries = logs.map((log) => ({
    log,
    before: asSnapshot(log.before),
    after: asSnapshot(log.after),
  }));
  const ids = [
    ...new Set(entries.flatMap(({ before, after }) => peopleIn(before, after))),
  ];
  const users =
    ids.length === 0
      ? []
      : await db.user.findMany({
          where: { organizationId: actor.organizationId, id: { in: ids } },
          select: { id: true, name: true },
        });
  const people = Object.fromEntries(users.map((user) => [user.id, user.name]));
  return entries.map(({ log, before, after }) => ({
    id: log.id,
    at: log.createdAt,
    actor: log.actor?.name ?? null,
    summary: describeTaskChange(log.action, before, after, people),
  }));
}

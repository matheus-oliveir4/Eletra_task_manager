import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ProjectPriority } from "@/lib/projects";
import {
  backlogFlags,
  isSprintOverdue,
  type BacklogFlags,
  type SprintStatus,
} from "@/lib/sprints";
import { authorize, can, type Actor } from "@/server/authz/policy";
import { getProjectAccess } from "@/server/authz/project-access";
import { visibleTasksWhere } from "@/server/authz/task-access";
import { db } from "@/server/db";

export type SprintRow = {
  id: string;
  name: string;
  status: SprintStatus;
  overdue: boolean;
  goal: string | null;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  owner: { id: string; name: string };
  /** Ciclo: participações abertas (ou, se fechada, as da conciliação); concluídas pela categoria ou pelo desfecho. */
  counts: { total: number; done: number };
  /** Soma das estimativas; null quando nenhuma tarefa tem estimativa ("sem dados"). */
  estimateMinutes: number | null;
  version: number;
  can: { manage: boolean; plan: boolean };
};

/** Sprint resumida, para marcar a tarefa e para os filtros e grupos da lista. */
export type SprintRef = { id: string; name: string; status: SprintStatus };

export type BacklogRow = {
  id: string;
  number: number;
  title: string;
  priority: ProjectPriority;
  assignee: { id: string; name: string } | null;
  estimateMinutes: number | null;
  position: number | null;
  flags: BacklogFlags;
};

export type BacklogFilters = {
  assigneeId?: string | "none";
  priority?: ProjectPriority;
  flag?: keyof BacklogFlags;
};

export async function listSprints(actor: Actor, projectId: string) {
  const { project, permission } = await getProjectAccess(actor, projectId);
  const archived = Boolean(project.archivedAt);
  authorize(actor, "sprint.view", { permission, archived, isOwner: false });
  const [org, sprints] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { timezone: true },
    }),
    db.sprint.findMany({
      where: { projectId: project.id, organizationId: actor.organizationId },
      orderBy: [{ startsAt: "desc" }, { id: "asc" }],
      include: {
        owner: { select: { id: true, name: true } },
        tasks: {
          where: { task: visibleTasksWhere(actor) },
          select: {
            removedAt: true,
            outcome: true,
            task: {
              select: {
                estimateMinutes: true,
                status: { select: { category: true } },
              },
            },
          },
        },
      },
    }),
  ]);
  const now = new Date();
  const rows: SprintRow[] = sprints.map((sprint) => {
    // Em aberto: as participações abertas. Encerrada ou Cancelada: as fechadas na conciliação (mesmo
    // instante de closedAt/canceledAt), sem as removidas antes no planejamento.
    const settledAt = sprint.closedAt ?? sprint.canceledAt;
    const cycle = sprint.tasks.filter((link) =>
      settledAt
        ? link.removedAt?.getTime() === settledAt.getTime()
        : link.removedAt === null,
    );
    const estimates = cycle
      .map((link) => link.task.estimateMinutes)
      .filter((value): value is number => value !== null);
    const target = {
      permission,
      archived,
      isOwner: sprint.ownerId === actor.id,
    };
    return {
      id: sprint.id,
      name: sprint.name,
      status: sprint.status,
      overdue: isSprintOverdue(sprint, now),
      goal: sprint.goal,
      startsAt: sprint.startsAt,
      endsAt: sprint.endsAt,
      timeZone: org.timezone,
      owner: sprint.owner,
      counts: {
        total: cycle.length,
        done: cycle.filter((link) =>
          settledAt
            ? link.outcome === "COMPLETED"
            : link.task.status.category === "DONE",
        ).length,
      },
      estimateMinutes: estimates.length
        ? estimates.reduce((sum, value) => sum + value, 0)
        : null,
      version: sprint.version,
      can: {
        manage: can(actor, "sprint.manage", target),
        plan: can(actor, "sprint.plan", target),
      },
    };
  });
  return {
    sprints: rows,
    can: {
      create: can(actor, "sprint.create", {
        permission,
        archived,
        isOwner: false,
      }),
    },
  };
}

/** R2: principais abertas, não arquivadas e sem participação aberta; ordem manual, depois pelo número. */
export const backlogWhere = (projectId: string): Prisma.TaskWhereInput => ({
  projectId,
  parentId: null,
  archivedAt: null,
  status: { category: { in: ["NOT_STARTED", "IN_PROGRESS"] } },
  sprintLinks: { none: { removedAt: null } },
});

export async function listBacklog(
  actor: Actor,
  projectId: string,
  filters: BacklogFilters = {},
) {
  const { project, permission } = await getProjectAccess(actor, projectId);
  const archived = Boolean(project.archivedAt);
  const target = { permission, archived, isOwner: false };
  authorize(actor, "sprint.view", target);
  const where: Prisma.TaskWhereInput = {
    AND: [
      backlogWhere(project.id),
      visibleTasksWhere(actor),
      filters.assigneeId === "none"
        ? { assigneeId: null }
        : filters.assigneeId
          ? { assigneeId: filters.assigneeId }
          : {},
      filters.priority ? { priority: filters.priority } : {},
    ],
  };
  const [tasks, sprints] = await Promise.all([
    db.task.findMany({
      where,
      orderBy: [
        { backlogPosition: { sort: "asc", nulls: "last" } },
        { number: "asc" },
      ],
      select: {
        id: true,
        number: true,
        title: true,
        priority: true,
        description: true,
        estimateMinutes: true,
        backlogPosition: true,
        assignee: { select: { id: true, name: true } },
      },
    }),
    db.sprint.findMany({
      where: {
        projectId: project.id,
        organizationId: actor.organizationId,
        status: { in: ["PLANNED", "ACTIVE"] },
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      select: { id: true, name: true, status: true },
    }),
  ]);
  const rows: BacklogRow[] = tasks
    .map((task) => ({
      id: task.id,
      number: task.number,
      title: task.title,
      priority: task.priority,
      assignee: task.assignee,
      estimateMinutes: task.estimateMinutes,
      position: task.backlogPosition,
      flags: backlogFlags({
        assigneeId: task.assignee?.id ?? null,
        estimateMinutes: task.estimateMinutes,
        description: task.description,
      }),
    }))
    .filter((row) => !filters.flag || row.flags[filters.flag]);
  return { rows, sprints, can: { plan: can(actor, "sprint.plan", target) } };
}

/**
 * Sprints Planejadas e Em andamento do projeto (as únicas com participações abertas), Em andamento
 * primeiro e depois pelo início. Só id, nome e estado; o acesso ao projeto já foi verificado por quem chama.
 */
export async function listPlannableSprints(
  projectId: string,
  organizationId: string,
): Promise<SprintRef[]> {
  const sprints = await db.sprint.findMany({
    where: {
      projectId,
      organizationId,
      status: { in: ["PLANNED", "ACTIVE"] },
    },
    select: { id: true, name: true, status: true, startsAt: true },
  });
  const rank = (status: SprintStatus) => (status === "ACTIVE" ? 0 : 1);
  return sprints
    .sort(
      (a, b) =>
        rank(a.status) - rank(b.status) ||
        a.startsAt.getTime() - b.startsAt.getTime() ||
        a.id.localeCompare(b.id),
    )
    .map(({ id, name, status }) => ({ id, name, status }));
}

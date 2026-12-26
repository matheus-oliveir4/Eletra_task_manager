import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ProjectPriority } from "@/lib/projects";
import {
  backlogFlags,
  isSprintOverdue,
  type BacklogFlags,
  type SprintOutcome,
  type SprintStatus,
} from "@/lib/sprints";
import { authorize, can, type Actor } from "@/server/authz/policy";
import { getProjectAccess } from "@/server/authz/project-access";
import { visibleTasksWhere } from "@/server/authz/task-access";
import { db } from "@/server/db";
import { notFound } from "@/server/tasks/shared";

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
export type SprintSummary = { id: string; name: string; status: SprintStatus };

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

/**
 * Participações que valem para os indicadores: as abertas (ou, se a sprint foi encerrada ou cancelada, as da
 * conciliação, fechadas no mesmo instante de `closedAt`/`canceledAt`), sem as removidas antes no planejamento.
 */
function cycleOf<T extends { removedAt: Date | null }>(
  sprint: { closedAt: Date | null; canceledAt: Date | null },
  links: T[],
) {
  const settledAt = sprint.closedAt ?? sprint.canceledAt;
  return {
    settledAt,
    cycle: links.filter((link) =>
      settledAt
        ? link.removedAt?.getTime() === settledAt.getTime()
        : link.removedAt === null,
    ),
  };
}

type CycleLink = {
  outcome: string | null;
  task: { estimateMinutes: number | null; status: { category: string } };
};

/** Concluídas/total e soma das estimativas (null = nenhuma tarefa tem estimativa: "sem dados"). */
function cycleIndicators(links: CycleLink[], settled: boolean) {
  const estimates = links
    .map((link) => link.task.estimateMinutes)
    .filter((value): value is number => value !== null);
  return {
    counts: {
      total: links.length,
      done: links.filter((link) =>
        settled
          ? link.outcome === "COMPLETED"
          : link.task.status.category === "DONE",
      ).length,
    },
    estimateMinutes: estimates.length
      ? estimates.reduce((sum, value) => sum + value, 0)
      : null,
  };
}

/** Participações da sprint nas tarefas que o ator pode ver. */
const visibleLinks = (actor: Actor) =>
  ({
    where: { task: visibleTasksWhere(actor) },
    select: {
      taskId: true,
      removedAt: true,
      outcome: true,
      baselineSet: true,
      task: {
        select: {
          estimateMinutes: true,
          status: { select: { category: true } },
        },
      },
    },
  }) satisfies Prisma.Sprint$tasksArgs;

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
        tasks: visibleLinks(actor),
      },
    }),
  ]);
  const now = new Date();
  const rows: SprintRow[] = sprints.map((sprint) => {
    const { settledAt, cycle } = cycleOf(sprint, sprint.tasks);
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
      ...cycleIndicators(cycle, Boolean(settledAt)),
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

export type SprintDetails = {
  id: string;
  name: string;
  status: SprintStatus;
  overdue: boolean;
  goal: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  owner: { id: string; name: string };
  summary: string | null;
  version: number;
};

export type SprintPage = {
  project: { id: string; name: string; archived: boolean };
  sprint: SprintDetails;
  counts: { total: number; done: number };
  estimateMinutes: number | null;
  /** Em andamento: tarefas incluídas depois do início (fora da linha de base). */
  addedAfterStart: string[];
  can: { manage: boolean; plan: boolean; create: boolean };
};

/** R6: dados da página de uma sprint do projeto; de outro projeto ou sem acesso, NOT_FOUND. */
export async function getSprintPage(
  actor: Actor,
  projectId: string,
  sprintId: string,
): Promise<SprintPage> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  const archived = Boolean(project.archivedAt);
  authorize(actor, "sprint.view", { permission, archived, isOwner: false });
  const [org, sprint] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { timezone: true },
    }),
    db.sprint.findFirst({
      where: {
        id: sprintId,
        projectId: project.id,
        organizationId: actor.organizationId,
      },
      include: {
        owner: { select: { id: true, name: true } },
        tasks: visibleLinks(actor),
      },
    }),
  ]);
  if (!sprint) throw notFound();
  const { settledAt, cycle } = cycleOf(sprint, sprint.tasks);
  const target = { permission, archived, isOwner: sprint.ownerId === actor.id };
  return {
    project: { id: project.id, name: project.name, archived },
    sprint: {
      id: sprint.id,
      name: sprint.name,
      status: sprint.status,
      overdue: isSprintOverdue(sprint, new Date()),
      goal: sprint.goal,
      description: sprint.description,
      startsAt: sprint.startsAt,
      endsAt: sprint.endsAt,
      timeZone: org.timezone,
      owner: sprint.owner,
      summary: sprint.summary,
      version: sprint.version,
    },
    ...cycleIndicators(cycle, Boolean(settledAt)),
    addedAfterStart:
      sprint.status === "ACTIVE"
        ? cycle.filter((link) => !link.baselineSet).map((link) => link.taskId)
        : [],
    can: {
      manage: can(actor, "sprint.manage", target),
      plan: can(actor, "sprint.plan", target),
      create: can(actor, "sprint.create", { ...target, isOwner: false }),
    },
  };
}

export type CloseSprintPage = {
  project: { id: string; name: string; archived: boolean };
  sprint: {
    id: string;
    name: string;
    status: SprintStatus;
    version: number;
    timeZone: string;
  };
  /** Concluídas e canceladas fecham sozinhas; bloqueadas são pendências que pedem atenção. */
  counts: {
    completed: number;
    canceled: number;
    blocked: number;
    pending: number;
  };
  /** Tarefas que ainda precisam de decisão (voltar ao backlog ou transferir). */
  pending: Array<{
    id: string;
    number: number;
    title: string;
    assignee: string | null;
    status: string;
    blocked: boolean;
  }>;
  /** Destinos possíveis da transferência: outras sprints Planejadas do projeto. */
  targets: SprintSummary[];
  can: { manage: boolean };
};

/** R5: dados da tela de encerrar ou cancelar a sprint; de outro projeto ou sem acesso, NOT_FOUND. */
export async function getCloseSprintPage(
  actor: Actor,
  projectId: string,
  sprintId: string,
): Promise<CloseSprintPage> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  const archived = Boolean(project.archivedAt);
  authorize(actor, "sprint.view", { permission, archived, isOwner: false });
  const [org, sprint, plannable] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { timezone: true },
    }),
    db.sprint.findFirst({
      where: {
        id: sprintId,
        projectId: project.id,
        organizationId: actor.organizationId,
      },
      include: {
        tasks: {
          where: { removedAt: null, task: visibleTasksWhere(actor) },
          orderBy: { task: { number: "asc" } },
          select: {
            task: {
              select: {
                id: true,
                number: true,
                title: true,
                blockedAt: true,
                assignee: { select: { name: true } },
                status: { select: { name: true, category: true } },
              },
            },
          },
        },
      },
    }),
    listPlannableSprints(project.id, actor.organizationId),
  ]);
  if (!sprint) throw notFound();
  const tasks = sprint.tasks.map((link) => link.task);
  const finished = (category: string) =>
    category === "DONE" || category === "CANCELED";
  const pending = tasks.filter((task) => !finished(task.status.category));
  const target = { permission, archived, isOwner: sprint.ownerId === actor.id };
  return {
    project: { id: project.id, name: project.name, archived },
    sprint: {
      id: sprint.id,
      name: sprint.name,
      status: sprint.status,
      version: sprint.version,
      timeZone: org.timezone,
    },
    counts: {
      completed: tasks.filter((task) => task.status.category === "DONE").length,
      canceled: tasks.filter((task) => task.status.category === "CANCELED")
        .length,
      blocked: pending.filter((task) => task.blockedAt !== null).length,
      pending: pending.length,
    },
    pending: pending.map((task) => ({
      id: task.id,
      number: task.number,
      title: task.title,
      assignee: task.assignee?.name ?? null,
      status: task.status.name,
      blocked: task.blockedAt !== null,
    })),
    targets: plannable.filter(
      (item) => item.status === "PLANNED" && item.id !== sprint.id,
    ),
    can: { manage: can(actor, "sprint.manage", target) },
  };
}

/**
 * Instante em que o ciclo da sprint foi conciliado (encerrada ou cancelada); null enquanto está aberta ou
 * se a sprint não é do projeto. Vale para o filtro da lista: as participações do ciclo fecham nesse instante.
 */
export async function sprintSettledAt(
  projectId: string,
  sprintId: string,
): Promise<Date | null> {
  const sprint = await db.sprint.findFirst({
    where: { id: sprintId, projectId },
    select: { closedAt: true, canceledAt: true },
  });
  return sprint ? (sprint.closedAt ?? sprint.canceledAt) : null;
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
): Promise<SprintSummary[]> {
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

export type TaskSprintInfo = {
  /** Só tarefa principal participa de sprint; subtarefa não mostra o campo. */
  applicable: boolean;
  /** Sprint da participação aberta; null = backlog. */
  current: SprintSummary | null;
  /** Participações já fechadas, da mais recente para a mais antiga, com o resultado. */
  history: Array<{
    id: string;
    sprintId: string;
    name: string;
    outcome: SprintOutcome;
    at: Date;
  }>;
  /** Para quem troca de sprint: Planejadas e Em andamento; vazia para quem não troca. */
  options: SprintSummary[];
  canChange: boolean;
};

/**
 * Sprint atual e histórico de uma tarefa para o detalhe. O acesso à tarefa já foi verificado por quem chama
 * (`getTaskDetail`); aqui só se lê a participação dela e, se `canChange`, as sprints de destino.
 */
export async function getTaskSprintInfo(input: {
  taskId: string;
  projectId: string;
  organizationId: string;
  applicable: boolean;
  canChange: boolean;
}): Promise<TaskSprintInfo> {
  if (!input.applicable)
    return {
      applicable: false,
      current: null,
      history: [],
      options: [],
      canChange: false,
    };
  const [links, options] = await Promise.all([
    db.sprintTask.findMany({
      where: { taskId: input.taskId, organizationId: input.organizationId },
      orderBy: [{ addedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        removedAt: true,
        outcome: true,
        sprint: { select: { id: true, name: true, status: true } },
      },
    }),
    input.canChange
      ? listPlannableSprints(input.projectId, input.organizationId)
      : [],
  ]);
  const open = links.find((link) => link.removedAt === null);
  return {
    applicable: true,
    current: open?.sprint ?? null,
    history: links
      .filter(
        (
          link,
        ): link is typeof link & { removedAt: Date; outcome: SprintOutcome } =>
          link.removedAt !== null && link.outcome !== null,
      )
      .sort((a, b) => b.removedAt.getTime() - a.removedAt.getTime())
      .map((link) => ({
        id: link.id,
        sprintId: link.sprint.id,
        name: link.sprint.name,
        outcome: link.outcome,
        at: link.removedAt,
      })),
    options,
    canChange: input.canChange,
  };
}

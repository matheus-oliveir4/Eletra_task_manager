import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { dateOnlyToDate, dateToDateOnly } from "@/lib/dates";
import type { ProjectPermission } from "@/lib/permission-levels";
import type { ProjectPriority } from "@/lib/projects";
import {
  MAX_TASK_DEPTH,
  isOverdue,
  parseTaskNumber,
  summarizeProgress,
  todayInTimeZone,
  type ProgressSummary,
  type StatusCategory,
  type StatusColor,
  type TaskType,
} from "@/lib/tasks";
import type { TaskGroupBy, TaskListFilters } from "@/lib/validation/tasks";
import { authorize, can, type Actor } from "@/server/authz/policy";
import {
  getProjectAccess,
  projectMembersWhere,
} from "@/server/authz/project-access";
import { getTaskAccess, visibleTasksWhere } from "@/server/authz/task-access";
import { db } from "@/server/db";

export const TASK_LIST_LIMIT = 200;

type Ref = { id: string; name: string };

export type TaskStatusRef = {
  id: string;
  name: string;
  color: StatusColor;
  category: StatusCategory;
};

export type TaskRow = {
  id: string;
  number: number;
  title: string;
  depth: number;
  status: TaskStatusRef;
  priority: ProjectPriority;
  assignee: Ref | null;
  dueDate: string | null;
  overdue: boolean;
  blocked: boolean;
  archived: boolean;
  subtasks: TaskRow[];
};

export type TaskGroup = { key: string; label: string; rows: TaskRow[] };

/** Pessoa com acesso ao projeto, para os seletores; sem matrícula, para expor o mínimo. */
export type ProjectMember = {
  id: string;
  name: string;
};

export type TaskListResult = {
  project: { id: string; name: string; archived: boolean };
  groups: TaskGroup[];
  total: number;
  truncated: boolean;
  members: ProjectMember[];
  statuses: TaskStatusRef[];
  /** Listas ativas, na ordem; destino da criação rápida e opções do filtro. */
  lists: Ref[];
  canCreate: boolean;
};

const statusSelect = {
  select: { id: true, name: true, color: true, category: true },
} as const;

const rowSelect = {
  id: true,
  number: true,
  title: true,
  depth: true,
  parentId: true,
  listId: true,
  priority: true,
  dueDate: true,
  blockedAt: true,
  archivedAt: true,
  status: statusSelect,
  assignee: { select: { id: true, name: true } },
} satisfies Prisma.TaskSelect;

type RowData = Prisma.TaskGetPayload<{ select: typeof rowSelect }>;

/** D10: vencimento (sem data por último) e depois número. */
const taskOrder: Prisma.TaskOrderByWithRelationInput[] = [
  { dueDate: { sort: "asc", nulls: "last" } },
  { number: "asc" },
];

async function organizationToday(actor: Actor): Promise<string> {
  const org = await db.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });
  return todayInTimeZone(org.timezone);
}

function toRow(task: RowData, today: string): TaskRow {
  const dueDate = dateToDateOnly(task.dueDate);
  return {
    id: task.id,
    number: task.number,
    title: task.title,
    depth: task.depth,
    status: task.status,
    priority: task.priority,
    assignee: task.assignee,
    dueDate,
    overdue: isOverdue(dueDate, task.status.category, today),
    blocked: Boolean(task.blockedAt),
    archived: Boolean(task.archivedAt),
    subtasks: [],
  };
}

const NOT_FINISHED: StatusCategory[] = ["NOT_STARTED", "IN_PROGRESS"];

function filterWhere(
  actor: Actor,
  filters: TaskListFilters,
  today: string,
): Prisma.TaskWhereInput[] {
  const where: Prisma.TaskWhereInput[] = [];
  if (filters.listId) where.push({ listId: filters.listId });
  if (filters.assignee === "me") where.push({ assigneeId: actor.id });
  else if (filters.assignee === "none") where.push({ assigneeId: null });
  else if (filters.assignee) where.push({ assigneeId: filters.assignee });
  if (filters.statusId) where.push({ statusId: filters.statusId });
  if (filters.priority) where.push({ priority: filters.priority });
  if (filters.dueFrom)
    where.push({ dueDate: { gte: dateOnlyToDate(filters.dueFrom) } });
  if (filters.dueTo)
    where.push({ dueDate: { lte: dateOnlyToDate(filters.dueTo) } });
  if (filters.blocked) where.push({ blockedAt: { not: null } });
  if (filters.overdue)
    where.push({
      dueDate: { lt: dateOnlyToDate(today) },
      status: { category: { in: NOT_FINISHED } },
    });
  // Remove curingas do LIKE, como em listUsers.
  const q = filters.q?.replace(/[%_\\]/g, "").trim();
  if (q) {
    const number = parseTaskNumber(q);
    where.push({
      OR: [
        ...(number ? [{ number }] : []),
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  return where;
}

/** Monta a árvore das subtarefas (até dois níveis) sob as principais. */
function attachSubtasks(
  roots: TaskRow[],
  descendants: RowData[],
  today: string,
): void {
  const byId = new Map<string, TaskRow>(roots.map((row) => [row.id, row]));
  const sorted = [...descendants].sort((a, b) => a.depth - b.depth);
  for (const task of sorted) {
    const parent = task.parentId ? byId.get(task.parentId) : undefined;
    if (!parent) continue;
    const row = toRow(task, today);
    parent.subtasks.push(row);
    byId.set(row.id, row);
  }
}

function groupRows(
  rows: Array<TaskRow & { listId: string | null }>,
  groupBy: TaskGroupBy,
  statuses: TaskStatusRef[],
  lists: Ref[],
): TaskGroup[] {
  const groups =
    groupBy === "status"
      ? statuses.map((status) => ({ key: status.id, label: status.name }))
      : lists.map((list) => ({ key: list.id, label: list.name }));
  return groups
    .map((group) => ({
      ...group,
      rows: rows.filter((row) =>
        groupBy === "status"
          ? row.status.id === group.key
          : row.listId === group.key,
      ),
    }))
    .filter((group) => group.rows.length > 0);
}

/** Pessoas que podem ser responsáveis ou colaboradoras (D4), para os seletores. */
export async function listProjectMembers(
  actor: Actor,
  projectId: string,
): Promise<ProjectMember[]> {
  const { project } = await getProjectAccess(actor, projectId);
  return membersOf(project);
}

async function membersOf(project: {
  id: string;
  organizationId: string;
  managerId: string;
}): Promise<ProjectMember[]> {
  const users = await db.user.findMany({
    where: projectMembersWhere(project),
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
  });
  return users;
}

/** Tarefas principais visíveis do projeto, com busca, filtros e subtarefas (R8, AC-06). */
export async function listTasks(
  actor: Actor,
  projectId: string,
  filters: TaskListFilters,
): Promise<TaskListResult> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  const archived = Boolean(project.archivedAt);
  authorize(actor, "task.view", {
    permission,
    archived,
    taskArchived: false,
    involved: false,
  });
  const today = await organizationToday(actor);
  const archivedWhere: Prisma.TaskWhereInput = filters.archived
    ? { archivedAt: { not: null } }
    : { archivedAt: null };

  const [roots, statuses, allLists, members] = await Promise.all([
    db.task.findMany({
      where: {
        AND: [
          visibleTasksWhere(actor),
          { projectId: project.id, parentId: null },
          archivedWhere,
          ...filterWhere(actor, filters, today),
        ],
      },
      orderBy: taskOrder,
      take: TASK_LIST_LIMIT + 1,
      select: rowSelect,
    }),
    db.taskStatus.findMany({
      where: { projectId: project.id },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      ...statusSelect,
    }),
    db.taskList.findMany({
      where: { projectId: project.id },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, name: true, archivedAt: true },
    }),
    membersOf(project),
  ]);

  const kept = roots.slice(0, TASK_LIST_LIMIT);
  const rootRows = kept.map((task) => ({
    ...toRow(task, today),
    listId: task.listId,
  }));
  const ids = kept.map((task) => task.id);
  const descendants =
    ids.length === 0
      ? []
      : await db.task.findMany({
          where: {
            AND: [
              visibleTasksWhere(actor),
              {
                projectId: project.id,
                OR: [
                  { parentId: { in: ids } },
                  { parent: { parentId: { in: ids } } },
                ],
              },
              archivedWhere,
            ],
          },
          orderBy: taskOrder,
          select: rowSelect,
        });
  attachSubtasks(rootRows, descendants, today);

  // Listas arquivadas aparecem como grupo só quando têm tarefas no resultado (ex.: filtro de arquivadas).
  const usedLists = new Set(rootRows.map((row) => row.listId));
  const lists = allLists
    .filter((list) => !list.archivedAt || usedLists.has(list.id))
    .map((list) => ({ id: list.id, name: list.name }));

  return {
    project: { id: project.id, name: project.name, archived },
    groups: groupRows(rootRows, filters.groupBy, statuses, lists),
    total: rootRows.length,
    truncated: roots.length > TASK_LIST_LIMIT,
    members,
    statuses,
    lists: allLists
      .filter((list) => !list.archivedAt)
      .map((list) => ({ id: list.id, name: list.name })),
    canCreate: can(actor, "task.create", {
      permission,
      archived,
      taskArchived: false,
      involved: false,
    }),
  };
}

export type TaskPerson = Ref & {
  matricula: string | null;
  /** D4: quem perdeu o acesso continua na tarefa, marcado como sem acesso. */
  hasAccess: boolean;
};

export type ChecklistEntry = {
  id: string;
  text: string;
  done: boolean;
  version: number;
};

export type TaskDetail = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  type: TaskType;
  acceptanceCriteria: string | null;
  priority: ProjectPriority;
  status: TaskStatusRef;
  list: (Ref & { archived: boolean }) | null;
  depth: number;
  startDate: string | null;
  dueDate: string | null;
  estimateMinutes: number | null;
  overdue: boolean;
  blocked: boolean;
  /** D11: motivo, quem resolve, quando e por quem foi aberto. */
  block: {
    reason: string;
    owner: TaskPerson | null;
    at: Date;
    by: string | null;
  } | null;
  archived: { at: Date; by: string | null } | null;
  version: number;
  createdBy: Ref;
  createdAt: Date;
  updatedAt: Date;
  assignee: TaskPerson | null;
  collaborators: TaskPerson[];
  /** Da principal mais alta até a mãe direta. */
  trail: Array<{ number: number; title: string }>;
  subtasks: TaskRow[];
  progress: ProgressSummary;
  /** Na ordem da checklist (posição e, no empate, id). */
  checklist: ChecklistEntry[];
  project: { id: string; name: string; archived: boolean };
  permission: ProjectPermission;
  statuses: TaskStatusRef[];
  /** Listas ativas, mais a atual se estiver arquivada. */
  lists: Ref[];
  /** Vazia para quem não atribui nem mexe no andamento. */
  members: ProjectMember[];
  can: {
    update: boolean;
    progress: boolean;
    createSubtask: boolean;
    /** Adicionar, editar, remover e reordenar itens; marcar é `progress`. */
    checklist: boolean;
    convertItem: boolean;
    archive: boolean;
    restore: boolean;
  };
};

/**
 * Detalhe da tarefa pelo número dentro do projeto da rota; sem acesso ou de outro projeto: NOT_FOUND.
 * As flags `can` servem só para a tela esconder controles; cada action volta a autorizar.
 */
export async function getTaskDetail(
  actor: Actor,
  projectId: string,
  number: number,
): Promise<TaskDetail> {
  const access = await getTaskAccess(actor, projectId, number);
  authorize(actor, "task.view", access.target);
  const { project, target, permission } = access;
  const today = await organizationToday(actor);

  const task = await db.task.findFirstOrThrow({
    where: { AND: [{ id: access.task.id }, visibleTasksWhere(actor)] },
    include: {
      status: statusSelect,
      list: { select: { id: true, name: true, archivedAt: true } },
      assignee: { select: { id: true, name: true, displayUsername: true } },
      createdBy: { select: { id: true, name: true } },
      archivedBy: { select: { name: true } },
      blockedBy: { select: { name: true } },
      blockedOwner: { select: { id: true, name: true, displayUsername: true } },
      collaborators: {
        orderBy: { createdAt: "asc" },
        select: {
          user: { select: { id: true, name: true, displayUsername: true } },
        },
      },
      parent: {
        select: {
          number: true,
          title: true,
          parent: { select: { number: true, title: true } },
        },
      },
      checklistItems: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, text: true, done: true, version: true },
      },
    },
  });

  // Sob a tarefa ativa, só subtarefas ativas; sob a arquivada, as que foram arquivadas com ela (D15).
  const archivedWhere: Prisma.TaskWhereInput = task.archivedAt
    ? {}
    : { archivedAt: null };
  const [descendants, statuses, lists, members] = await Promise.all([
    db.task.findMany({
      where: {
        AND: [
          visibleTasksWhere(actor),
          {
            OR: [{ parentId: task.id }, { parent: { parentId: task.id } }],
          },
          archivedWhere,
        ],
      },
      orderBy: taskOrder,
      select: { ...rowSelect, estimateMinutes: true },
    }),
    db.taskStatus.findMany({
      where: { projectId: project.id },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      ...statusSelect,
    }),
    db.taskList.findMany({
      where: {
        projectId: project.id,
        OR: [
          { archivedAt: null },
          ...(task.listId ? [{ id: task.listId }] : []),
        ],
      },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
    membersOf(project),
  ]);

  const memberIds = new Set(members.map((member) => member.id));
  const person = (user: {
    id: string;
    name: string;
    displayUsername: string | null;
  }): TaskPerson => ({
    id: user.id,
    name: user.name,
    matricula: user.displayUsername,
    hasAccess: memberIds.has(user.id),
  });

  const children = descendants
    .filter((row) => row.parentId === task.id)
    .map((row) => toRow(row, today));
  attachSubtasks(
    children,
    descendants.filter((row) => row.parentId !== task.id),
    today,
  );
  const progress = summarizeProgress(
    descendants.map((row) => {
      const dueDate = dateToDateOnly(row.dueDate);
      return {
        category: row.status.category,
        overdue: isOverdue(dueDate, row.status.category, today),
        blocked: Boolean(row.blockedAt),
        estimateMinutes: row.estimateMinutes,
      };
    }),
  );

  const trail = task.parent
    ? [
        ...(task.parent.parent ? [task.parent.parent] : []),
        { number: task.parent.number, title: task.parent.title },
      ]
    : [];
  const dueDate = dateToDateOnly(task.dueDate);
  return {
    id: task.id,
    number: task.number,
    title: task.title,
    description: task.description,
    type: task.type,
    acceptanceCriteria: task.acceptanceCriteria,
    priority: task.priority,
    status: task.status,
    list: task.list
      ? {
          id: task.list.id,
          name: task.list.name,
          archived: Boolean(task.list.archivedAt),
        }
      : null,
    depth: task.depth,
    startDate: dateToDateOnly(task.startDate),
    dueDate,
    estimateMinutes: task.estimateMinutes,
    overdue: isOverdue(dueDate, task.status.category, today),
    blocked: Boolean(task.blockedAt),
    block:
      task.blockedAt && task.blockedReason
        ? {
            reason: task.blockedReason,
            owner: task.blockedOwner ? person(task.blockedOwner) : null,
            at: task.blockedAt,
            by: task.blockedBy?.name ?? null,
          }
        : null,
    archived: task.archivedAt
      ? { at: task.archivedAt, by: task.archivedBy?.name ?? null }
      : null,
    version: task.version,
    createdBy: task.createdBy,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    assignee: task.assignee ? person(task.assignee) : null,
    collaborators: task.collaborators.map((row) => person(row.user)),
    trail,
    subtasks: children,
    progress,
    checklist: task.checklistItems,
    project: {
      id: project.id,
      name: project.name,
      archived: Boolean(project.archivedAt),
    },
    permission,
    statuses,
    lists,
    // Só quem atribui (Editar) ou indica quem resolve o bloqueio (andamento) recebe a lista de pessoas.
    members:
      can(actor, "task.update", target) || can(actor, "task.progress", target)
        ? members
        : [],
    can: {
      update: can(actor, "task.update", target),
      progress: can(actor, "task.progress", target),
      createSubtask:
        task.depth < MAX_TASK_DEPTH &&
        can(actor, "task.create", { ...target, involved: false }),
      checklist: can(actor, "task.checklist", target),
      convertItem:
        task.depth < MAX_TASK_DEPTH && can(actor, "task.convertItem", target),
      archive: can(actor, "task.archive", target),
      restore: can(actor, "task.restore", target),
    },
  };
}

export type ProjectTaskSummary = {
  total: number;
  byCategory: Record<StatusCategory, number>;
  overdue: number;
  blocked: number;
};

/** Contagens das tarefas ativas (principais e subtarefas) para o cartão da visão geral (AC-06). */
export async function projectTaskSummary(
  actor: Actor,
  projectId: string,
): Promise<ProjectTaskSummary> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  authorize(actor, "task.view", {
    permission,
    archived: Boolean(project.archivedAt),
    taskArchived: false,
    involved: false,
  });
  const today = await organizationToday(actor);
  const tasks = await db.task.findMany({
    where: {
      AND: [
        visibleTasksWhere(actor),
        { projectId: project.id, archivedAt: null },
      ],
    },
    select: {
      dueDate: true,
      blockedAt: true,
      status: { select: { category: true } },
    },
  });
  const summary = summarizeProgress(
    tasks.map((task) => ({
      category: task.status.category,
      overdue: isOverdue(
        dateToDateOnly(task.dueDate),
        task.status.category,
        today,
      ),
      blocked: Boolean(task.blockedAt),
      estimateMinutes: null,
    })),
  );
  return {
    total: summary.total,
    byCategory: summary.byCategory,
    overdue: summary.overdue,
    blocked: summary.blocked,
  };
}

export type TaskFormContext = {
  project: { id: string; name: string };
  /** Listas ativas; vazio para subtarefa (D5). */
  lists: Ref[];
  members: ProjectMember[];
  parent: { number: number; title: string } | null;
  /** null = pode criar; senão, a explicação para a tela. */
  blockedReason: "forbidden" | "lastLevel" | "archived" | null;
};

/** Dados do formulário de criação, de tarefa principal ou de subtarefa (`parentNumber`). */
export async function getTaskFormContext(
  actor: Actor,
  projectId: string,
  parentNumber: number | null,
): Promise<TaskFormContext> {
  if (parentNumber === null) {
    const { project, permission } = await getProjectAccess(actor, projectId);
    const archived = Boolean(project.archivedAt);
    const blockedReason = archived
      ? "archived"
      : can(actor, "task.create", {
            permission,
            archived,
            taskArchived: false,
            involved: false,
          })
        ? null
        : "forbidden";
    // Sem formulário (blockedReason), sem lista de pessoas: expor o mínimo.
    const [lists, members] = await Promise.all([
      db.taskList.findMany({
        where: { projectId: project.id, archivedAt: null },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, name: true },
      }),
      blockedReason ? [] : membersOf(project),
    ]);
    return {
      project: { id: project.id, name: project.name },
      lists,
      members,
      parent: null,
      blockedReason,
    };
  }
  const access = await getTaskAccess(actor, projectId, parentNumber);
  const { project, task } = access;
  const blockedReason =
    project.archivedAt || task.archivedAt
      ? "archived"
      : !can(actor, "task.create", { ...access.target, involved: false })
        ? "forbidden"
        : task.depth >= MAX_TASK_DEPTH
          ? "lastLevel"
          : null;
  return {
    project: { id: project.id, name: project.name },
    lists: [],
    members: blockedReason ? [] : await membersOf(project),
    parent: { number: task.number, title: task.title },
    blockedReason,
  };
}

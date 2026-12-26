import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { CustomFieldType, FieldValueData } from "@/lib/custom-fields";
import { dateOnlyToDate, dateToDateOnly } from "@/lib/dates";
import type { ProjectPermission } from "@/lib/permission-levels";
import type { ProjectPriority } from "@/lib/projects";
import { SEARCH_TASK_LIMIT, type SearchTask } from "@/lib/search";
import {
  MAX_DEPENDENCY_OPTIONS,
  isPendingPredecessor,
  type DependencyEffect,
} from "@/lib/task-dependencies";
import {
  MAX_TASK_DEPTH,
  isOverdue,
  parseTaskNumber,
  summarizeProgress,
  todayInTimeZone,
  isCompletedLate,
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
import { DomainError } from "@/server/errors";
import {
  getTaskSprintInfo,
  listPlannableSprints,
  sprintSettledAt,
  type SprintSummary,
  type TaskSprintInfo,
} from "@/server/sprints/queries";
import { storedFieldValue } from "@/server/tasks/fields";
import { groupSums, type ListColumn } from "@/server/tasks/list-columns";
import { byPosition } from "@/server/tasks/workflow";

export const TASK_LIST_LIMIT = 200;

type Ref = { id: string; name: string };

/** Etiqueta mostrada numa tarefa ou oferecida na escolha (D25). */
export type LabelChip = { id: string; name: string; color: StatusColor };

/** Campo de seleção ou caixa de seleção ativo, para os filtros da lista (R3). */
export type FilterField = {
  id: string;
  name: string;
  type: CustomFieldType;
  options: Array<{ id: string; label: string }>;
};

const FILTERABLE_TYPES: CustomFieldType[] = [
  "SINGLE_SELECT",
  "MULTI_SELECT",
  "CHECKBOX",
];

const labelChipSelect = {
  select: { id: true, name: true, color: true, position: true },
} as const;

/** Etiquetas da tarefa na ordem do projeto (posição e id). */
function sortedChips(
  labels: Array<LabelChip & { position: number }>,
): LabelChip[] {
  return [...labels]
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
    .map(({ id, name, color }) => ({ id, name, color }));
}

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
  /** A versão vista na tela, para o lote (D31, AC-20). */
  version: number;
  status: TaskStatusRef;
  priority: ProjectPriority;
  assignee: Ref | null;
  dueDate: string | null;
  overdue: boolean;
  /** R7: dia da conclusão no fuso da organização. */
  completedOn: string | null;
  completedLate: boolean;
  blocked: boolean;
  /** D23: com predecessora `BLOCKS` pendente (de qualquer efeito). */
  waiting: boolean;
  archived: boolean;
  /** Sprint em que a tarefa está (participação aberta); null = backlog. */
  sprint: SprintSummary | null;
  /** Só na página da sprint: vence depois do último dia dela. */
  dueAfterSprintEnd?: boolean;
  /** Só na página da sprint: entrou depois do início (fora da linha de base). */
  addedAfterStart?: boolean;
  labels: LabelChip[];
  /** Valores dos campos ativos do projeto, por campo (R3); campo sem valor não aparece. */
  values: Record<string, FieldValueData>;
  /** O que o ator pode mudar nesta linha (edição na célula): andamento, dados, etiquetas e campos. */
  can: { progress: boolean; update: boolean; labels: boolean; fields: boolean };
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
  /** R3: um campo ativo por coluna, na ordem de `position`. */
  columns: ListColumn[];
  /** R3: soma de cada coluna de número por grupo (`TaskGroup.key`), em texto exato. */
  sums: Record<string, Record<string, string>>;
  /** Listas ativas, na ordem; destino da criação rápida e opções do filtro. */
  lists: Ref[];
  /** Sprints Planejadas e Em andamento do projeto: opções do filtro e grupos "agrupar por sprint". */
  sprints: SprintSummary[];
  /** Etiquetas ativas, para o filtro (D25: arquivada some dos filtros). */
  labels: LabelChip[];
  filterFields: FilterField[];
  canCreate: boolean;
  /** D31: seleção e ações em lote (Editar, projeto ativo). */
  canBatch: boolean;
  /** R4: criar campo pelo "+" do cabeçalho; a mesma regra de Configurações (Administrar, projeto ativo). */
  canConfigureFields: boolean;
};

const statusSelect = {
  select: { id: true, name: true, color: true, category: true },
} as const;

const NOT_FINISHED: StatusCategory[] = ["NOT_STARTED", "IN_PROGRESS"];

/** D22 e D23: a predecessora `BLOCKS` ainda segura a tarefa (ativa, não concluída nem cancelada). */
const pendingWaitWhere = {
  kind: "BLOCKS",
  predecessor: {
    archivedAt: null,
    status: { category: { in: NOT_FINISHED } },
  },
} satisfies Prisma.TaskDependencyWhereInput;

/** Da linha dos colaboradores só vem a do próprio ator, para saber se está envolvido. */
const rowSelect = (actorId: string) =>
  ({
    id: true,
    number: true,
    title: true,
    depth: true,
    version: true,
    parentId: true,
    listId: true,
    priority: true,
    dueDate: true,
    completedAt: true,
    blockedAt: true,
    archivedAt: true,
    status: statusSelect,
    assignee: { select: { id: true, name: true } },
    labelAssignments: { select: { label: labelChipSelect } },
    // Só campos ativos: o inativo não tem coluna (R3).
    fieldValues: { where: { field: { active: true } } },
    predecessorLinks: {
      where: pendingWaitWhere,
      select: { id: true },
      take: 1,
    },
    collaborators: { where: { userId: actorId }, select: { userId: true } },
    sprintLinks: {
      where: { removedAt: null },
      select: { sprint: { select: { id: true, name: true, status: true } } },
      take: 1,
    },
  }) satisfies Prisma.TaskSelect;

type RowData = Prisma.TaskGetPayload<{
  select: ReturnType<typeof rowSelect>;
}>;

/** Quem está vendo a lista, para o `can` de cada linha. */
type RowViewer = {
  actor: Actor;
  permission: ProjectPermission | null;
  /** Projeto arquivado. */
  archived: boolean;
};

function rowCan(viewer: RowViewer, task: RowData): TaskRow["can"] {
  const target = {
    permission: viewer.permission,
    archived: viewer.archived,
    taskArchived: Boolean(task.archivedAt),
    involved:
      task.assignee?.id === viewer.actor.id || task.collaborators.length > 0,
  };
  return {
    progress: can(viewer.actor, "task.progress", target),
    update: can(viewer.actor, "task.update", target),
    labels: can(viewer.actor, "task.labels", target),
    fields: can(viewer.actor, "task.fields", target),
  };
}

/** D10: vencimento (sem data por último) e depois número. */
const taskOrder: Prisma.TaskOrderByWithRelationInput[] = [
  { dueDate: { sort: "asc", nulls: "last" } },
  { number: "asc" },
];

/** Hoje e o fuso da organização, para o atraso e o dia da conclusão. */
type Calendar = { today: string; timeZone: string };

async function organizationCalendar(actor: Actor): Promise<Calendar> {
  const org = await db.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });
  return {
    today: todayInTimeZone(org.timezone),
    timeZone: org.timezone,
  };
}

/** R7: o dia da conclusão e se ele passou do vencimento. */
function completion(
  completedAt: Date | null,
  dueDate: string | null,
  timeZone: string,
): { completedOn: string | null; completedLate: boolean } {
  const completedOn = completedAt
    ? todayInTimeZone(timeZone, completedAt)
    : null;
  return { completedOn, completedLate: isCompletedLate(completedOn, dueDate) };
}

function toRow(
  task: RowData,
  { today, timeZone }: Calendar,
  viewer: RowViewer,
): TaskRow {
  const dueDate = dateToDateOnly(task.dueDate);
  return {
    id: task.id,
    number: task.number,
    title: task.title,
    depth: task.depth,
    version: task.version,
    status: task.status,
    priority: task.priority,
    assignee: task.assignee,
    dueDate,
    overdue: isOverdue(dueDate, task.status.category, today),
    ...completion(task.completedAt, dueDate, timeZone),
    blocked: Boolean(task.blockedAt),
    waiting: task.predecessorLinks.length > 0,
    archived: Boolean(task.archivedAt),
    sprint: task.sprintLinks[0]?.sprint ?? null,
    labels: sortedChips(task.labelAssignments.map((row) => row.label)),
    values: rowValues(task),
    can: rowCan(viewer, task),
    subtasks: [],
  };
}

function rowValues(task: RowData): TaskRow["values"] {
  const values: TaskRow["values"] = {};
  for (const row of task.fieldValues) {
    const value = storedFieldValue(row);
    if (value) values[row.fieldId] = value;
  }
  return values;
}

function filterWhere(
  actor: Actor,
  projectId: string,
  filters: TaskListFilters,
  today: string,
  settledAt: Date | null,
): Prisma.TaskWhereInput[] {
  const where: Prisma.TaskWhereInput[] = [];
  if (filters.listId) where.push({ listId: filters.listId });
  if (filters.assignee === "me") where.push({ assigneeId: actor.id });
  else if (filters.assignee === "none") where.push({ assigneeId: null });
  else if (filters.assignee) where.push({ assigneeId: filters.assignee });
  if (filters.statusId) where.push({ statusId: filters.statusId });
  if (filters.sprint === "backlog")
    where.push({ sprintLinks: { none: { removedAt: null } } });
  else if (filters.sprint)
    // A sprint tem de ser do projeto da lista: id de outro projeto não traz nada. Sprint encerrada ou
    // cancelada: o ciclo conciliado (participações fechadas no instante da conciliação).
    where.push({
      sprintLinks: {
        some: {
          removedAt: settledAt,
          sprintId: filters.sprint,
          sprint: { projectId },
        },
      },
    });
  if (filters.priority) where.push({ priority: filters.priority });
  if (filters.dueFrom)
    where.push({ dueDate: { gte: dateOnlyToDate(filters.dueFrom) } });
  if (filters.dueTo)
    where.push({ dueDate: { lte: dateOnlyToDate(filters.dueTo) } });
  if (filters.blocked) where.push({ blockedAt: { not: null } });
  if (filters.waiting)
    where.push({ predecessorLinks: { some: pendingWaitWhere } });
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

/**
 * Filtros de etiqueta e de campo (R2, R3), só com etiquetas ativas e campos ativos do projeto; o resto
 * é ignorado, como os demais filtros inválidos.
 */
function extraFilterWhere(
  filters: TaskListFilters,
  labels: LabelChip[],
  fields: FilterField[],
): Prisma.TaskWhereInput[] {
  const where: Prisma.TaskWhereInput[] = [];
  const activeLabels = new Set(labels.map((label) => label.id));
  const labelIds = (filters.labelIds ?? []).filter((id) =>
    activeLabels.has(id),
  );
  if (labelIds.length > 0)
    where.push({ labelAssignments: { some: { labelId: { in: labelIds } } } });
  for (const { fieldId, value } of filters.fieldFilters ?? []) {
    const field = fields.find((item) => item.id === fieldId);
    if (!field) continue;
    if (field.type === "CHECKBOX") {
      if (value === "true")
        where.push({ fieldValues: { some: { fieldId, booleanValue: true } } });
    } else if (field.options.some((option) => option.id === value))
      where.push({
        fieldValues: { some: { fieldId, optionIds: { has: value } } },
      });
  }
  return where;
}

/** Etiquetas ativas e campos filtráveis do projeto. */
async function listFilterOptions(projectId: string) {
  const [labels, fields] = await Promise.all([
    db.taskLabel.findMany({
      where: { projectId, archivedAt: null },
      orderBy: byPosition,
      select: { id: true, name: true, color: true },
    }),
    db.customField.findMany({
      where: { projectId, active: true, type: { in: FILTERABLE_TYPES } },
      orderBy: byPosition,
      select: {
        id: true,
        name: true,
        type: true,
        fieldOptions: {
          where: { archivedAt: null },
          orderBy: byPosition,
          select: { id: true, label: true },
        },
      },
    }),
  ]);
  return {
    labels,
    fields: fields.map(({ fieldOptions, ...field }) => ({
      ...field,
      options: fieldOptions,
    })),
  };
}

/** R3: os campos ativos do projeto, na ordem, com as opções (as arquivadas só rotulam valores antigos). */
async function listColumns(projectId: string): Promise<ListColumn[]> {
  const fields = await db.customField.findMany({
    where: { projectId, active: true },
    orderBy: byPosition,
    select: {
      id: true,
      name: true,
      type: true,
      fieldOptions: {
        orderBy: byPosition,
        select: { id: true, label: true, archivedAt: true },
      },
    },
  });
  return fields.map(({ fieldOptions, ...field }) => ({
    ...field,
    options: fieldOptions.map((option) => ({
      id: option.id,
      label: option.label,
      archived: Boolean(option.archivedAt),
    })),
  }));
}

/** Monta a árvore das subtarefas (até dois níveis) sob as principais. */
function attachSubtasks(
  roots: TaskRow[],
  descendants: RowData[],
  calendar: Calendar,
  viewer: RowViewer,
): void {
  const byId = new Map<string, TaskRow>(roots.map((row) => [row.id, row]));
  const sorted = [...descendants].sort((a, b) => a.depth - b.depth);
  for (const task of sorted) {
    const parent = task.parentId ? byId.get(task.parentId) : undefined;
    if (!parent) continue;
    const row = toRow(task, calendar, viewer);
    parent.subtasks.push(row);
    byId.set(row.id, row);
  }
}

/** Chave do grupo das tarefas sem sprint (nenhum id de sprint colide com ela). */
export const NO_SPRINT_GROUP = "backlog";

function groupRows(
  rows: Array<TaskRow & { listId: string | null }>,
  groupBy: TaskGroupBy,
  statuses: TaskStatusRef[],
  lists: Ref[],
  sprints: SprintSummary[],
): TaskGroup[] {
  const groups =
    groupBy === "status"
      ? statuses.map((status) => ({ key: status.id, label: status.name }))
      : groupBy === "sprint"
        ? [
            ...sprints.map((sprint) => ({
              key: sprint.id,
              label: sprint.name,
            })),
            { key: NO_SPRINT_GROUP, label: "Backlog" },
          ]
        : lists.map((list) => ({ key: list.id, label: list.name }));
  const keyOf = (row: TaskRow & { listId: string | null }) =>
    groupBy === "status"
      ? row.status.id
      : groupBy === "sprint"
        ? (row.sprint?.id ?? NO_SPRINT_GROUP)
        : row.listId;
  return groups
    .map((group) => ({
      ...group,
      rows: rows.filter((row) => keyOf(row) === group.key),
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
  const [calendar, filterOptions, settledAt] = await Promise.all([
    organizationCalendar(actor),
    listFilterOptions(project.id),
    filters.sprint && filters.sprint !== NO_SPRINT_GROUP
      ? sprintSettledAt(project.id, filters.sprint)
      : null,
  ]);
  const archivedWhere: Prisma.TaskWhereInput = filters.archived
    ? { archivedAt: { not: null } }
    : { archivedAt: null };

  const [roots, statuses, allLists, members, columns, sprints] =
    await Promise.all([
      db.task.findMany({
        where: {
          AND: [
            visibleTasksWhere(actor),
            { projectId: project.id, parentId: null },
            archivedWhere,
            ...filterWhere(
              actor,
              project.id,
              filters,
              calendar.today,
              settledAt,
            ),
            ...extraFilterWhere(
              filters,
              filterOptions.labels,
              filterOptions.fields,
            ),
          ],
        },
        orderBy: taskOrder,
        take: TASK_LIST_LIMIT + 1,
        select: rowSelect(actor.id),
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
      listColumns(project.id),
      listPlannableSprints(project.id, actor.organizationId),
    ]);

  const viewer = { actor, permission, archived };
  const kept = roots.slice(0, TASK_LIST_LIMIT);
  const rootRows = kept.map((task) => ({
    ...toRow(task, calendar, viewer),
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
          select: rowSelect(actor.id),
        });
  attachSubtasks(rootRows, descendants, calendar, viewer);

  // Listas arquivadas aparecem como grupo só quando têm tarefas no resultado (ex.: filtro de arquivadas).
  const usedLists = new Set(rootRows.map((row) => row.listId));
  const lists = allLists
    .filter((list) => !list.archivedAt || usedLists.has(list.id))
    .map((list) => ({ id: list.id, name: list.name }));

  const groups = groupRows(rootRows, filters.groupBy, statuses, lists, sprints);
  return {
    project: { id: project.id, name: project.name, archived },
    groups,
    total: rootRows.length,
    truncated: roots.length > TASK_LIST_LIMIT,
    members,
    statuses,
    columns,
    sums: Object.fromEntries(
      groups.map((group) => [group.key, groupSums(group.rows, columns)]),
    ),
    lists: allLists
      .filter((list) => !list.archivedAt)
      .map((list) => ({ id: list.id, name: list.name })),
    sprints,
    labels: filterOptions.labels,
    filterFields: filterOptions.fields,
    canCreate: can(actor, "task.create", {
      permission,
      archived,
      taskArchived: false,
      involved: false,
    }),
    canBatch: can(actor, "task.batch", {
      permission,
      archived,
      taskArchived: false,
      involved: false,
    }),
    canConfigureFields: can(actor, "project.configureTasks", {
      permission,
      archived,
    }),
  };
}

/** Expor o mínimo (decisão da pessoa): só id e nome, sem matrícula, para todos que veem a tarefa. */
export type TaskPerson = Ref & {
  /** D4: quem perdeu o acesso continua na tarefa, marcado como sem acesso. */
  hasAccess: boolean;
};

/** Etiqueta da tarefa ou da escolha; a arquivada continua na tarefa (D25). */
export type TaskLabel = LabelChip & { archived: boolean };

/**
 * Campo na tarefa (D27, D28): ativos sempre; inativos só com valor, para leitura. `options` traz as
 * opções ativas e as arquivadas que o valor usa.
 */
export type TaskFieldEntry = {
  id: string;
  name: string;
  type: CustomFieldType;
  active: boolean;
  value: FieldValueData | null;
  options: Array<{ id: string; label: string; archived: boolean }>;
};

export type ChecklistEntry = {
  id: string;
  text: string;
  done: boolean;
  version: number;
};

/** Dependência vista do lado da tarefa do detalhe (D23). */
export type TaskDependencyEntry = {
  id: string;
  version: number;
  /** "waits": a outra é predecessora; "releases": a outra é sucessora. */
  relation: "waits" | "releases" | "related";
  effect: DependencyEffect | null;
  /** Só em "waits": a outra ainda segura esta (ativa, não concluída nem cancelada). */
  pending: boolean;
  /** Mostra o remover; a action volta a conferir. */
  removable: boolean;
  task: {
    id: string;
    number: number;
    title: string;
    status: TaskStatusRef;
    archived: boolean;
  };
};

/** Tarefa que pode ser ligada: ativa, do projeto, fora da família e ainda sem ligação. */
export type DependencyOption = { id: string; number: number; title: string };

const RELATION_ORDER: TaskDependencyEntry["relation"][] = [
  "waits",
  "releases",
  "related",
];

const dependencyEndSelect = {
  select: {
    id: true,
    number: true,
    title: true,
    archivedAt: true,
    status: statusSelect,
  },
} as const;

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
  completedOn: string | null;
  completedLate: boolean;
  blocked: boolean;
  /** D11: motivo, quem resolve, quando e por quem foi aberto. */
  block: {
    reason: string;
    owner: Ref | null;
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
  labels: TaskLabel[];
  /** Etiquetas ativas do projeto e as arquivadas já aplicadas; vazia para quem não aplica. */
  labelOptions: TaskLabel[];
  fields: TaskFieldEntry[];
  /** Aguarda, depois Libera e Relacionadas; em cada grupo, por número. */
  dependencies: TaskDependencyEntry[];
  /** Vazia para quem não liga tarefas. */
  dependencyOptions: DependencyOption[];
  /** Sprint atual, histórico e opções de troca (6a). */
  sprint: TaskSprintInfo;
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
    labels: boolean;
    fields: boolean;
    /** Adicionar dependência; remover segue `removable` de cada uma. */
    dependencies: boolean;
    duplicate: boolean;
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
  const calendar = await organizationCalendar(actor);

  const task = await db.task.findFirstOrThrow({
    where: { AND: [{ id: access.task.id }, visibleTasksWhere(actor)] },
    include: {
      status: statusSelect,
      list: { select: { id: true, name: true, archivedAt: true } },
      assignee: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      archivedBy: { select: { name: true } },
      blockedBy: { select: { name: true } },
      blockedOwner: { select: { id: true, name: true } },
      collaborators: {
        orderBy: { createdAt: "asc" },
        select: {
          user: { select: { id: true, name: true } },
        },
      },
      parent: {
        select: {
          number: true,
          title: true,
          parentId: true,
          parent: { select: { number: true, title: true } },
        },
      },
      checklistItems: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, text: true, done: true, version: true },
      },
      labelAssignments: {
        select: {
          label: {
            select: {
              id: true,
              name: true,
              color: true,
              position: true,
              archivedAt: true,
            },
          },
        },
      },
      fieldValues: true,
    },
  });

  // Sob a tarefa ativa, só subtarefas ativas; sob a arquivada, as que foram arquivadas com ela (D15).
  const archivedWhere: Prisma.TaskWhereInput = task.archivedAt
    ? {}
    : { archivedAt: null };
  const visible = visibleTasksWhere(actor);
  const [
    descendants,
    statuses,
    lists,
    members,
    projectLabels,
    projectFields,
    links,
  ] = await Promise.all([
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
      select: { ...rowSelect(actor.id), estimateMinutes: true },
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
    db.taskLabel.findMany({
      where: { projectId: project.id, archivedAt: null },
      orderBy: byPosition,
      select: { id: true, name: true, color: true },
    }),
    db.customField.findMany({
      where: { projectId: project.id },
      orderBy: byPosition,
      include: { fieldOptions: { orderBy: byPosition } },
    }),
    // D34: a outra ponta passa pelo escopo, como toda leitura de tarefa.
    db.taskDependency.findMany({
      where: {
        OR: [
          { successorId: task.id, predecessor: visible },
          { predecessorId: task.id, successor: visible },
        ],
      },
      select: {
        id: true,
        version: true,
        kind: true,
        effect: true,
        predecessorId: true,
        predecessor: dependencyEndSelect,
        successor: dependencyEndSelect,
      },
    }),
  ]);

  // Remover vale pela ponta ativa: com esta arquivada e a outra ativa, ainda dá para desfazer (removeDependency).
  const canRemoveLinks = can(actor, "task.dependencies", {
    ...target,
    taskArchived: false,
  });
  const dependencies: TaskDependencyEntry[] = links
    .map((link) => {
      const releases = link.predecessorId === task.id;
      const other = releases ? link.successor : link.predecessor;
      const relation: TaskDependencyEntry["relation"] =
        link.kind === "RELATED" ? "related" : releases ? "releases" : "waits";
      const archived = Boolean(other.archivedAt);
      return {
        id: link.id,
        version: link.version,
        relation,
        effect: link.effect,
        pending:
          relation === "waits" &&
          isPendingPredecessor({ archived, category: other.status.category }),
        removable: canRemoveLinks && !(task.archivedAt && archived),
        task: {
          id: other.id,
          number: other.number,
          title: other.title,
          status: other.status,
          archived,
        },
      };
    })
    .sort(
      (a, b) =>
        RELATION_ORDER.indexOf(a.relation) -
          RELATION_ORDER.indexOf(b.relation) || a.task.number - b.task.number,
    );

  const canLink = can(actor, "task.dependencies", target);
  // D21 e D20: fora a própria, a família (principal, principal da principal e descendentes) e as já ligadas.
  const excluded = [
    task.id,
    task.parentId,
    task.parent?.parentId,
    ...descendants.map((row) => row.id),
    ...dependencies.map((dep) => dep.task.id),
  ].filter((id): id is string => Boolean(id));
  const dependencyOptions = canLink
    ? (
        await db.task.findMany({
          where: {
            AND: [
              visible,
              {
                projectId: project.id,
                archivedAt: null,
                id: { notIn: excluded },
              },
            ],
          },
          orderBy: { number: "desc" },
          take: MAX_DEPENDENCY_OPTIONS,
          select: { id: true, number: true, title: true },
        })
      ).reverse()
    : [];

  // Trocar de sprint é planejar (Editar no projeto): só tarefa principal, ativa e ainda aberta.
  const sprintCategory = task.status.category;
  const sprint = await getTaskSprintInfo({
    taskId: task.id,
    projectId: project.id,
    organizationId: actor.organizationId,
    applicable: task.depth === 0,
    canChange:
      task.depth === 0 &&
      !task.archivedAt &&
      sprintCategory !== "DONE" &&
      sprintCategory !== "CANCELED" &&
      can(actor, "sprint.plan", {
        permission,
        archived: Boolean(project.archivedAt),
        isOwner: false,
      }),
  });

  const memberIds = new Set(members.map((member) => member.id));
  const person = (user: Ref): TaskPerson => ({
    id: user.id,
    name: user.name,
    hasAccess: memberIds.has(user.id),
  });

  const viewer = { actor, permission, archived: Boolean(project.archivedAt) };
  const children = descendants
    .filter((row) => row.parentId === task.id)
    .map((row) => toRow(row, calendar, viewer));
  attachSubtasks(
    children,
    descendants.filter((row) => row.parentId !== task.id),
    calendar,
    viewer,
  );
  const progress = summarizeProgress(
    descendants.map((row) => {
      const dueDate = dateToDateOnly(row.dueDate);
      return {
        category: row.status.category,
        overdue: isOverdue(dueDate, row.status.category, calendar.today),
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
  const labels = [...task.labelAssignments.map((row) => row.label)]
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
    .map(({ id, name, color, archivedAt }) => ({
      id,
      name,
      color,
      archived: Boolean(archivedAt),
    }));
  const canLabels = can(actor, "task.labels", target);
  const labelOptions = canLabels
    ? [
        ...projectLabels.map((label) => ({ ...label, archived: false })),
        ...labels.filter((label) => label.archived),
      ]
    : [];
  const values = new Map(
    task.fieldValues.map((row) => [row.fieldId, storedFieldValue(row)]),
  );
  const fields = projectFields
    .filter((field) => field.active || values.get(field.id))
    .map((field) => {
      const value = values.get(field.id) ?? null;
      const used = new Set(
        value && "optionIds" in value ? value.optionIds : [],
      );
      return {
        id: field.id,
        name: field.name,
        type: field.type,
        active: field.active,
        value,
        options: field.fieldOptions
          .filter((option) => !option.archivedAt || used.has(option.id))
          .map((option) => ({
            id: option.id,
            label: option.label,
            archived: Boolean(option.archivedAt),
          })),
      };
    });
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
    overdue: isOverdue(dueDate, task.status.category, calendar.today),
    ...completion(task.completedAt, dueDate, calendar.timeZone),
    blocked: Boolean(task.blockedAt),
    block:
      task.blockedAt && task.blockedReason
        ? {
            reason: task.blockedReason,
            owner: task.blockedOwner
              ? { id: task.blockedOwner.id, name: task.blockedOwner.name }
              : null,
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
    labels,
    labelOptions,
    fields,
    dependencies,
    dependencyOptions,
    sprint,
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
      labels: canLabels,
      fields: can(actor, "task.fields", target),
      dependencies: canLink,
      duplicate: can(actor, "task.duplicate", target),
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
  const { today } = await organizationCalendar(actor);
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

const searchSelect = {
  id: true,
  number: true,
  title: true,
  project: { select: { id: true, name: true } },
  status: { select: { name: true, color: true } },
} satisfies Prisma.TaskSelect;

/**
 * Tarefas do Ctrl+K (R8): em todos os projetos visíveis, por título ou número, inclusive subtarefas.
 * Arquivadas e tarefas de projetos arquivados ficam fora. O número exato vem primeiro; o resto segue a
 * ordem da lista (D10).
 */
export async function searchTasks(
  actor: Actor,
  query: string,
  number: number | null,
): Promise<SearchTask[]> {
  // Remove curingas do LIKE, como em listTasks.
  const q = query.replace(/[%_\\]/g, "").trim();
  if (!q) return [];
  const active: Prisma.TaskWhereInput[] = [
    visibleTasksWhere(actor),
    { archivedAt: null, project: { archivedAt: null } },
  ];
  const exact = number
    ? await db.task.findMany({
        where: { AND: [...active, { number }] },
        select: searchSelect,
      })
    : [];
  const byTitle = await db.task.findMany({
    where: {
      AND: [
        ...active,
        { title: { contains: q, mode: "insensitive" } },
        { id: { notIn: exact.map((task) => task.id) } },
      ],
    },
    orderBy: taskOrder,
    take: SEARCH_TASK_LIMIT - exact.length,
    select: searchSelect,
  });
  return [...exact, ...byTitle];
}

/** Para a ação "Nova tarefa" da paleta: a mesma regra de `canCreate` da lista; sem acesso, false. */
export async function canCreateTaskIn(
  actor: Actor,
  projectId: string,
): Promise<boolean> {
  try {
    const { project, permission } = await getProjectAccess(actor, projectId);
    return can(actor, "task.create", {
      permission,
      archived: Boolean(project.archivedAt),
      taskArchived: false,
      involved: false,
    });
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND")
      return false;
    throw error;
  }
}

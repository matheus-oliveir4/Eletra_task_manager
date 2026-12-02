import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { dateOnlyToDate, dateToDateOnly } from "@/lib/dates";
import type { AffectedTask } from "@/lib/form-state";
import {
  MAX_TASK_DEPENDENCIES,
  blockingEffects,
  blocksStatusChange,
  findCyclePath,
  formatCyclePath,
  formatWaitingMessage,
  pendingBlockers,
} from "@/lib/task-dependencies";
import { formatTaskNumber, type StatusCategory } from "@/lib/tasks";
import type {
  AddDependencyInput,
  RemoveDependencyInput,
} from "@/lib/validation/task-extras";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { lockProjectRow } from "@/server/authz/project-access";
import { getTaskAccessById } from "@/server/authz/task-access";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";
// Só tipo: `mutations.ts` importa este arquivo.
import type { TaskRef } from "@/server/tasks/mutations";
import {
  PROJECT_ARCHIVED_MESSAGE,
  TASK_ARCHIVED_MESSAGE,
  invalidState,
  isUniqueViolation,
  notFound,
} from "@/server/tasks/shared";

const UNAVAILABLE = "Escolha uma tarefa ativa deste projeto.";
const LINKED = "Essas tarefas já estão ligadas.";

const otherTaskError = (code: "INVALID_STATE" | "DUPLICATE", message: string) =>
  new DomainError(code, message, { field: "otherTaskId" });

const n = formatTaskNumber;

type LinkEnd = {
  id: string;
  number: number;
  parentId: string | null;
  parent: { parentId: string | null } | null;
};

/** Principal e principal da principal (D1: dois níveis abaixo da tarefa). */
const ancestorsOf = (task: LinkEnd) =>
  [task.parentId, task.parent?.parentId].filter(Boolean);

/** D21: nenhuma dependência entre a tarefa e uma ancestral ou descendente, de qualquer tipo. */
function assertNotFamily(a: LinkEnd, b: LinkEnd) {
  const [child, ancestor] = ancestorsOf(a).includes(b.id)
    ? [a, b]
    : ancestorsOf(b).includes(a.id)
      ? [b, a]
      : [null, null];
  if (child && ancestor)
    throw otherTaskError(
      "INVALID_STATE",
      `Não é possível ligar uma tarefa à sua principal ou subtarefa: ${n(child.number)} é subtarefa de ${n(ancestor.number)}.`,
    );
}

/** D20: um par tem no máximo uma dependência, em qualquer direção. */
async function assertNotLinked(
  tx: Prisma.TransactionClient,
  a: string,
  b: string,
) {
  const existing = await tx.taskDependency.findFirst({
    where: {
      OR: [
        { predecessorId: a, successorId: b },
        { predecessorId: b, successorId: a },
      ],
    },
    select: { id: true },
  });
  if (existing) throw otherTaskError("DUPLICATE", LINKED);
}

/** D20: até 50 por tarefa, contando as duas pontas. */
async function assertBelowLimit(tx: Prisma.TransactionClient, ends: LinkEnd[]) {
  for (const end of ends) {
    const count = await tx.taskDependency.count({
      where: { OR: [{ predecessorId: end.id }, { successorId: end.id }] },
    });
    if (count >= MAX_TASK_DEPENDENCIES)
      throw invalidState(
        `${n(end.number)} chegou ao limite de ${MAX_TASK_DEPENDENCIES} dependências.`,
      );
  }
}

/**
 * D21: ligar P → S fecha um ciclo se já há caminho de S até P pelas dependências `BLOCKS`. A consulta
 * recursiva traz as arestas alcançáveis a partir de S; o caminho mais curto vai na mensagem. Arestas
 * com ponta arquivada contam, para restaurar a tarefa nunca trazer um ciclo de volta.
 */
async function assertNoCycle(
  tx: Prisma.TransactionClient,
  projectId: string,
  predecessor: LinkEnd,
  successor: LinkEnd,
) {
  const edges = await tx.$queryRaw<{ from: string; to: string }[]>`
    WITH RECURSIVE "reach"("id") AS (
      SELECT ${successor.id}::text
      UNION
      SELECT d."successorId" FROM "task_dependency" d
      JOIN "reach" r ON d."predecessorId" = r."id"
      WHERE d."kind" = 'BLOCKS'
    )
    SELECT d."predecessorId" AS "from", d."successorId" AS "to"
    FROM "task_dependency" d
    JOIN "reach" r ON d."predecessorId" = r."id"
    WHERE d."kind" = 'BLOCKS'`;
  const path = findCyclePath(edges, successor.id, predecessor.id);
  if (!path) return;
  const numbers = new Map(
    (
      await tx.task.findMany({
        where: { id: { in: path }, projectId },
        select: { id: true, number: true },
      })
    ).map((task) => [task.id, task.number]),
  );
  throw otherTaskError(
    "INVALID_STATE",
    `Criaria um ciclo: ${formatCyclePath(
      [predecessor.id, ...path].map((id) => numbers.get(id) ?? 0),
    )}`,
  );
}

type DependencyRow = {
  id: string;
  kind: "BLOCKS" | "RELATED";
  effect: string | null;
  predecessorId: string;
  successorId: string;
};

/** Auditoria nas duas tarefas, cada uma com a relação do seu ponto de vista (D33). */
async function auditBothEnds(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: "task.dependency.add" | "task.dependency.remove",
  dependency: DependencyRow,
  numbers: { predecessor: number; successor: number },
) {
  const blocks = dependency.kind === "BLOCKS";
  const ends = [
    {
      taskId: dependency.successorId,
      relation: blocks ? "waits" : "related",
      otherNumber: numbers.predecessor,
    },
    {
      taskId: dependency.predecessorId,
      relation: blocks ? "releases" : "related",
      otherNumber: numbers.successor,
    },
  ];
  for (const end of ends) {
    const snapshot = {
      dependencyId: dependency.id,
      relation: end.relation,
      otherNumber: end.otherNumber,
      effect: dependency.effect,
    };
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action,
      entityType: "task",
      entityId: end.taskId,
      ...(action === "task.dependency.add"
        ? { after: snapshot }
        : { before: snapshot }),
    });
  }
}

/**
 * D20, D21 e D35: liga a tarefa da página a outra do mesmo projeto. O projeto fica travado em FOR NO
 * KEY UPDATE: duas ligações cruzadas (que juntas formariam um ciclo) não passam ao mesmo tempo, e as
 * mudanças de status, que travam o projeto em FOR SHARE, enxergam a dependência nova.
 */
export async function addDependency(
  actor: Actor,
  input: AddDependencyInput,
): Promise<TaskRef> {
  const access = await getTaskAccessById(actor, input.taskId);
  const { task, project } = access;
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  if (task.archivedAt) throw invalidState(TASK_ARCHIVED_MESSAGE);
  authorize(actor, "task.dependencies", access.target);

  try {
    return await db.$transaction(async (tx) => {
      const locked = await lockProjectRow(tx, task.projectId, "update");
      if (!locked) throw notFound();
      if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
      const rows = await tx.task.findMany({
        where: {
          id: { in: [task.id, input.otherTaskId] },
          projectId: task.projectId,
        },
        select: {
          id: true,
          number: true,
          parentId: true,
          archivedAt: true,
          parent: { select: { parentId: true } },
        },
      });
      const self = rows.find((row) => row.id === task.id);
      if (!self) throw notFound();
      if (self.archivedAt) throw invalidState(TASK_ARCHIVED_MESSAGE);
      const other = rows.find((row) => row.id === input.otherTaskId);
      if (!other || other.archivedAt)
        throw otherTaskError("INVALID_STATE", UNAVAILABLE);
      const [predecessor, successor] =
        input.direction === "waits" ? [other, self] : [self, other];

      assertNotFamily(self, other);
      await assertNotLinked(tx, self.id, other.id);
      await assertBelowLimit(tx, [self, other]);
      if (input.kind === "BLOCKS")
        await assertNoCycle(tx, task.projectId, predecessor, successor);

      const dependency = await tx.taskDependency.create({
        data: {
          organizationId: task.organizationId,
          projectId: task.projectId,
          predecessorId: predecessor.id,
          successorId: successor.id,
          kind: input.kind,
          effect: input.effect,
          createdById: actor.id,
        },
      });
      await auditBothEnds(tx, actor, "task.dependency.add", dependency, {
        predecessor: predecessor.number,
        successor: successor.number,
      });
      return { projectId: task.projectId, number: task.number };
    });
  } catch (error) {
    // Rede de segurança: o par já é conferido sob a trava; os dois índices (mesmo sentido e inverso)
    // dão a mesma recusa.
    if (isUniqueViolation(error)) throw otherTaskError("DUPLICATE", LINKED);
    throw error;
  }
}

/**
 * Remove a dependência pela página de qualquer das duas tarefas. Basta poder mexer em dependências
 * numa das pontas: com a outra arquivada, a ligação ainda pode ser desfeita.
 */
export async function removeDependency(
  actor: Actor,
  input: RemoveDependencyInput,
): Promise<TaskRef> {
  const access = await getTaskAccessById(actor, input.taskId);
  const { task, project } = access;
  const end = { select: { number: true, archivedAt: true } } as const;
  const dependency = await db.taskDependency.findFirst({
    where: {
      id: input.dependencyId,
      OR: [{ predecessorId: task.id }, { successorId: task.id }],
    },
    include: { predecessor: end, successor: end },
  });
  if (!dependency) throw notFound();
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  if (dependency.predecessor.archivedAt && dependency.successor.archivedAt)
    throw invalidState(TASK_ARCHIVED_MESSAGE);
  authorize(actor, "task.dependencies", {
    ...access.target,
    taskArchived: false,
  });
  if (input.version !== dependency.version)
    throw await conflictError(db, "taskDependency", dependency.id);

  await db.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, task.projectId, "share");
    if (!locked) throw notFound();
    if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    const removed = await tx.taskDependency.deleteMany({
      where: { id: dependency.id, version: input.version },
    });
    if (removed.count === 0) {
      const still = await tx.taskDependency.findUnique({
        where: { id: dependency.id },
        select: { id: true },
      });
      if (!still) throw notFound();
      throw await conflictError(tx, "taskDependency", dependency.id);
    }
    await auditBothEnds(tx, actor, "task.dependency.remove", dependency, {
      predecessor: dependency.predecessor.number,
      successor: dependency.successor.number,
    });
  });
  return { projectId: task.projectId, number: task.number };
}

/**
 * D22: recusa a mudança de categoria se houver predecessora pendente com efeito que a impede ("Aguardando
 * T-12 e T-15"). Chamada na transação da mudança, com o projeto em FOR SHARE (`lockTask`): criar
 * dependência espera. As predecessoras não são travadas: reabrir uma delas ao mesmo tempo equivale a
 * reabri-la logo depois, o que é permitido.
 */
export async function assertDependenciesAllow(
  tx: Prisma.TransactionClient,
  taskId: string,
  from: StatusCategory,
  to: StatusCategory,
): Promise<void> {
  const effects = blockingEffects(from, to);
  if (effects.length === 0) return;
  const deps = await tx.taskDependency.findMany({
    where: { successorId: taskId, kind: "BLOCKS", effect: { in: effects } },
    select: {
      effect: true,
      predecessor: {
        select: {
          number: true,
          archivedAt: true,
          status: { select: { category: true } },
        },
      },
    },
  });
  const pending = pendingBlockers(
    deps.map((dep) => ({
      effect: dep.effect,
      number: dep.predecessor.number,
      archived: Boolean(dep.predecessor.archivedAt),
      category: dep.predecessor.status.category,
    })),
  );
  if (blocksStatusChange(from, to, pending)) {
    const message = formatWaitingMessage(pending.map((dep) => dep.number));
    throw new DomainError("INVALID_STATE", message, { field: "statusId" });
  }
}

/** Resposta de `updateTask` quando o vencimento novo precisa de confirmação (D24). */
export type DateImpact = {
  status: "needs_confirmation";
  message: string;
  affected: AffectedTask[];
};

/**
 * D24: sucessoras `BLOCKS` ativas que começam antes do novo vencimento, em ordem de início. Só quando o
 * vencimento muda para uma data; nada é reagendado.
 */
export async function dateImpact(
  tx: Prisma.TransactionClient,
  task: { id: string; number: number; dueDate: Date | null },
  newDue: string | null,
): Promise<DateImpact | null> {
  if (!newDue || newDue === dateToDateOnly(task.dueDate)) return null;
  const rows = await tx.taskDependency.findMany({
    where: {
      predecessorId: task.id,
      kind: "BLOCKS",
      successor: {
        archivedAt: null,
        startDate: { lt: dateOnlyToDate(newDue) },
      },
    },
    select: {
      successor: { select: { number: true, title: true, startDate: true } },
    },
    orderBy: [
      { successor: { startDate: "asc" } },
      { successor: { number: "asc" } },
    ],
  });
  if (rows.length === 0) return null;
  const count = rows.length;
  return {
    status: "needs_confirmation",
    message: `O novo vencimento passa do início de ${count} ${count > 1 ? "tarefas que aguardam" : "tarefa que aguarda"} ${n(task.number)}.`,
    affected: rows.map(({ successor }) => ({
      number: successor.number,
      title: successor.title,
      startDate: dateToDateOnly(successor.startDate) ?? "",
    })),
  };
}

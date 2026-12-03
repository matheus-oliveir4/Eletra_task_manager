import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { nameKey } from "@/lib/projects";
import type { StatusColor } from "@/lib/tasks";
import {
  MAX_LABELS,
  type LabelInput,
  type LabelVersionInput,
  type ReorderLabelsInput,
  type TaskLabelsInput,
  type UpdateLabelInput,
} from "@/lib/validation/task-extras";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { getProjectAccess } from "@/server/authz/project-access";
import { lockTask } from "@/server/authz/task-access";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";
import { refOf, writableTask, type TaskRef } from "@/server/tasks/mutations";
import {
  invalidState,
  isUniqueViolation,
  notFound,
} from "@/server/tasks/shared";
import {
  byPosition,
  configurableProject,
  lockConfigurable,
} from "@/server/tasks/workflow";

const LIMIT_MESSAGE = `O projeto chegou ao limite de ${MAX_LABELS} etiquetas.`;
export const LABEL_UNAVAILABLE =
  "Escolha etiquetas ativas deste projeto. Atualize a página e tente de novo.";

const duplicateLabel = () =>
  new DomainError(
    "DUPLICATE",
    "Já existe uma etiqueta com este nome neste projeto.",
    { field: "name" },
  );

export type ProjectLabel = {
  id: string;
  name: string;
  color: StatusColor;
  position: number;
  version: number;
  archived: boolean;
  /** Tarefas com a etiqueta (inclusive arquivadas). */
  taskCount: number;
};

/** Campos auditáveis da etiqueta. */
function labelSnapshot(label: {
  name: string;
  color: string;
  position: number;
  archivedAt: Date | null;
}) {
  return {
    name: label.name,
    color: label.color,
    position: label.position,
    archived: Boolean(label.archivedAt),
  };
}

/** Etiquetas do projeto (inclusive arquivadas) em ordem, para quem vê o projeto (D34). */
export async function listLabels(
  actor: Actor,
  projectId: string,
): Promise<ProjectLabel[]> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  authorize(actor, "project.view", {
    permission,
    archived: Boolean(project.archivedAt),
  });
  const labels = await db.taskLabel.findMany({
    where: { projectId: project.id },
    orderBy: byPosition,
    include: { _count: { select: { taskAssignments: true } } },
  });
  return labels.map((label) => ({
    id: label.id,
    name: label.name,
    color: label.color,
    position: label.position,
    version: label.version,
    archived: Boolean(label.archivedAt),
    taskCount: label._count.taskAssignments,
  }));
}

async function findLabel(projectId: string, labelId: string) {
  const label = await db.taskLabel.findFirst({
    where: { id: labelId, projectId },
  });
  if (!label) throw notFound();
  return label;
}

async function assertNameFree(
  projectId: string,
  key: string,
  exceptId?: string,
) {
  const taken = await db.taskLabel.findFirst({
    where: {
      projectId,
      nameKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateLabel();
}

/** D25: até 100 por projeto, nome único sem diferenciar maiúsculas. */
export async function createLabel(
  actor: Actor,
  input: LabelInput,
): Promise<{ id: string }> {
  const project = await configurableProject(actor, input.projectId);
  const key = nameKey(input.name);
  await assertNameFree(project.id, key);
  try {
    return await db.$transaction(async (tx) => {
      await lockConfigurable(tx, project.id);
      const last = await tx.taskLabel.aggregate({
        where: { projectId: project.id },
        _max: { position: true },
        _count: true,
      });
      if (last._count >= MAX_LABELS) throw invalidState(LIMIT_MESSAGE);
      const label = await tx.taskLabel.create({
        data: {
          organizationId: project.organizationId,
          projectId: project.id,
          name: input.name,
          nameKey: key,
          color: input.color,
          position: (last._max.position ?? -1) + 1,
          createdById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "taskLabel.create",
        entityType: "taskLabel",
        entityId: label.id,
        after: { projectId: project.id, ...labelSnapshot(label) },
      });
      return { id: label.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateLabel();
    throw error;
  }
}

/** Escreve a etiqueta com conferência de versão e audita antes e depois (D33). */
async function writeLabel(
  actor: Actor,
  label: Awaited<ReturnType<typeof findLabel>>,
  version: number,
  action: "taskLabel.update" | "taskLabel.archive" | "taskLabel.restore",
  data: Prisma.TaskLabelUncheckedUpdateManyInput,
) {
  if (version !== label.version)
    throw await conflictError(db, "taskLabel", label.id);
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, label.projectId);
    const result = await tx.taskLabel.updateMany({
      where: { id: label.id, version },
      data: { ...data, version: { increment: 1 } },
    });
    if (result.count === 0)
      throw await conflictError(tx, "taskLabel", label.id);
    const updated = await tx.taskLabel.findUniqueOrThrow({
      where: { id: label.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action,
      entityType: "taskLabel",
      entityId: label.id,
      before: labelSnapshot(label),
      after: labelSnapshot(updated),
    });
  });
}

export async function updateLabel(
  actor: Actor,
  input: UpdateLabelInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const label = await findLabel(project.id, input.labelId);
  const key = nameKey(input.name);
  await assertNameFree(project.id, key, label.id);
  try {
    await writeLabel(actor, label, input.version, "taskLabel.update", {
      name: input.name,
      nameKey: key,
      color: input.color,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateLabel();
    throw error;
  }
}

/** D25: some da escolha e dos filtros, mas continua nas tarefas que a têm. */
export async function archiveLabel(
  actor: Actor,
  input: LabelVersionInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const label = await findLabel(project.id, input.labelId);
  if (label.archivedAt) throw invalidState("Esta etiqueta já está arquivada.");
  await writeLabel(actor, label, input.version, "taskLabel.archive", {
    archivedAt: new Date(),
  });
}

export async function restoreLabel(
  actor: Actor,
  input: LabelVersionInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const label = await findLabel(project.id, input.labelId);
  if (!label.archivedAt)
    throw invalidState("Esta etiqueta não está arquivada.");
  await writeLabel(actor, label, input.version, "taskLabel.restore", {
    archivedAt: null,
  });
}

/** D10: confere a ordem esperada e regrava as posições na mesma transação. */
export async function reorderLabels(
  actor: Actor,
  input: ReorderLabelsInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, project.id);
    const current = await tx.taskLabel.findMany({
      where: { projectId: project.id },
      orderBy: byPosition,
      select: { id: true },
    });
    const currentIds = current.map((row) => row.id);
    if (currentIds.join(",") !== input.expected.join(","))
      throw await conflictError(tx, "taskLabelOrder", project.id);
    for (const [position, id] of input.order.entries())
      await tx.taskLabel.update({ where: { id }, data: { position } });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "taskLabel.reorder",
      entityType: "taskLabelOrder",
      entityId: project.id,
      before: { order: currentIds },
      after: { order: input.order },
    });
  });
}

const sortedNames = (labels: { name: string }[]) =>
  labels.map((label) => label.name).sort((a, b) => a.localeCompare(b, "pt-BR"));

/**
 * Substitui as etiquetas da tarefa (D25, D33). Só etiquetas ativas do projeto da tarefa entram; uma
 * arquivada que a tarefa já tem pode ficar. Conferido com a tarefa travada: o projeto fica em FOR SHARE,
 * então arquivar a etiqueta (que trava o projeto para configurar) espera esta escrita, e vice-versa (D35).
 */
export async function setTaskLabels(
  actor: Actor,
  input: TaskLabelsInput,
): Promise<TaskRef> {
  const { task } = await writableTask(
    actor,
    input.taskId,
    "task.labels",
    input.version,
  );
  await db.$transaction(async (tx) => {
    await lockTask(tx, task.id);
    const current = await tx.taskLabelAssignment.findMany({
      where: { taskId: task.id },
      include: { label: true },
    });
    const currentIds = new Set(current.map((row) => row.labelId));
    const wanted = new Set(input.labelIds);
    const addedIds = input.labelIds.filter((id) => !currentIds.has(id));
    const removed = current.filter((row) => !wanted.has(row.labelId));
    const added = await tx.taskLabel.findMany({
      where: {
        id: { in: addedIds },
        projectId: task.projectId,
        archivedAt: null,
      },
    });
    if (added.length !== addedIds.length)
      throw new DomainError("INVALID_STATE", LABEL_UNAVAILABLE, {
        field: "labelIds",
      });
    if (added.length === 0 && removed.length === 0) return;

    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt: null },
      data: { version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    if (removed.length > 0)
      await tx.taskLabelAssignment.deleteMany({
        where: { id: { in: removed.map((row) => row.id) } },
      });
    if (added.length > 0)
      await tx.taskLabelAssignment.createMany({
        data: added.map((label) => ({
          organizationId: task.organizationId,
          taskId: task.id,
          labelId: label.id,
          addedById: actor.id,
        })),
      });
    const kept = current.filter((row) => wanted.has(row.labelId));
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.labels",
      entityType: "task",
      entityId: task.id,
      before: { labels: sortedNames(current.map((row) => row.label)) },
      after: {
        labels: sortedNames([...kept.map((row) => row.label), ...added]),
      },
    });
  });
  return refOf(task);
}

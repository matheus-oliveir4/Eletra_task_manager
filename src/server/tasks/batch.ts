import "server-only";
import type { BatchFailure, BatchResult } from "@/lib/task-batch";
import { MAX_TASK_LABELS, type BatchInput } from "@/lib/validation/task-extras";
import { authorize, type Actor } from "@/server/authz/policy";
import { getProjectAccess } from "@/server/authz/project-access";
import { visibleTasksWhere } from "@/server/authz/task-access";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";
import { LABEL_UNAVAILABLE, setTaskLabels } from "@/server/tasks/labels";
import {
  activeListOf,
  archiveTask,
  assertProjectMember,
  assignTask,
  changeTaskStatus,
  patchTask,
  writableTask,
} from "@/server/tasks/mutations";
import { PROJECT_ARCHIVED_MESSAGE, invalidState } from "@/server/tasks/shared";

const SUBTASK_LIST = "Subtarefas ficam na lista da tarefa principal.";
const UNEXPECTED = "Não foi possível alterar esta tarefa. Tente de novo.";

type BatchTask = {
  id: string;
  number: number;
  depth: number;
  parentId: string | null;
  grandparentId: string | null;
  /** Já estava arquivada quando o lote leu as tarefas. */
  archivedBefore: boolean;
};

/**
 * Valor escolhido válido para o projeto (status do projeto, lista ativa, pessoa com acesso, etiquetas
 * do projeto): senão o lote inteiro é recusado, sem gravar nada. Cada serviço confere de novo na sua
 * transação.
 */
async function assertValue(
  input: BatchInput,
  project: { id: string; organizationId: string; managerId: string },
) {
  switch (input.action) {
    case "status": {
      const status = await db.taskStatus.findFirst({
        where: { id: input.statusId, projectId: project.id },
        select: { id: true },
      });
      if (!status)
        throw new DomainError(
          "INVALID_STATE",
          "Escolha um status deste projeto.",
          { field: "statusId" },
        );
      return;
    }
    case "assignee":
      if (input.assigneeId)
        await assertProjectMember(project, input.assigneeId, "assigneeId");
      return;
    case "list":
      await activeListOf(project.id, input.listId);
      return;
    case "addLabels":
    case "removeLabels": {
      const count = await db.taskLabel.count({
        where: {
          id: { in: input.labelIds },
          projectId: project.id,
          ...(input.action === "addLabels" ? { archivedAt: null } : {}),
        },
      });
      if (count !== input.labelIds.length)
        throw new DomainError("INVALID_STATE", LABEL_UNAVAILABLE, {
          field: "labelIds",
        });
      return;
    }
    default:
      return;
  }
}

/** Aplica a ação a uma tarefa pelo serviço de sempre; "unchanged" quando já está como pedido. */
async function applyTo(
  actor: Actor,
  input: BatchInput,
  task: BatchTask,
  version: number,
): Promise<"updated" | "unchanged"> {
  const ref = { taskId: task.id, version };
  switch (input.action) {
    case "status": {
      const { task: current } = await writableTask(
        actor,
        task.id,
        "task.progress",
        version,
      );
      if (current.statusId === input.statusId) return "unchanged";
      await changeTaskStatus(actor, { ...ref, statusId: input.statusId });
      return "updated";
    }
    case "assignee": {
      const { task: current } = await writableTask(
        actor,
        task.id,
        "task.update",
        version,
      );
      if (current.assigneeId === input.assigneeId) return "unchanged";
      await assignTask(actor, { ...ref, assigneeId: input.assigneeId });
      return "updated";
    }
    case "priority": {
      const { task: current } = await writableTask(
        actor,
        task.id,
        "task.update",
        version,
      );
      if (current.priority === input.priority) return "unchanged";
      await patchTask(actor, { ...ref, priority: input.priority });
      return "updated";
    }
    case "list": {
      const { task: current } = await writableTask(
        actor,
        task.id,
        "task.update",
        version,
      );
      if (current.parentId !== null) throw invalidState(SUBTASK_LIST);
      if (current.listId === input.listId) return "unchanged";
      await patchTask(actor, { ...ref, listId: input.listId });
      return "updated";
    }
    case "addLabels":
    case "removeLabels": {
      await writableTask(actor, task.id, "task.labels", version);
      const current = (
        await db.taskLabelAssignment.findMany({
          where: { taskId: task.id },
          select: { labelId: true },
        })
      ).map((row) => row.labelId);
      const chosen = new Set(input.labelIds);
      const next =
        input.action === "addLabels"
          ? [...new Set([...current, ...input.labelIds])]
          : current.filter((id) => !chosen.has(id));
      if (next.length === current.length) return "unchanged";
      if (next.length > MAX_TASK_LABELS)
        throw invalidState(
          `Uma tarefa tem no máximo ${MAX_TASK_LABELS} etiquetas.`,
        );
      await setTaskLabels(actor, { ...ref, labelIds: next });
      return "updated";
    }
    case "archive":
      await archiveTask(actor, ref);
      return "updated";
  }
}

function failureOf(error: unknown, number: number | null): BatchFailure {
  if (error instanceof DomainError)
    return {
      number,
      reason: error.message,
      ...(error.details.conflict ? { conflict: error.details.conflict } : {}),
    };
  // Só nome, código e mensagem truncada, como em toErrorState.
  const info = error instanceof Error ? error : new Error(String(error));
  console.error("Falha inesperada no lote", {
    name: info.name,
    code: (info as { code?: unknown }).code,
    message: info.message.slice(0, 300),
  });
  return { number, reason: UNEXPECTED };
}

/**
 * D31: aplica uma ação a até 100 tarefas do projeto. Cada tarefa passa pelo serviço de sempre, na sua
 * própria transação, com a versão vista na tela e a permissão e as regras conferidas nela; as falhas
 * voltam com número e motivo, sem desfazer as demais. Ao arquivar, a subtarefa cuja principal também
 * está no lote vai na cascata dela (mesmo instante, D15), e não é arquivada à parte.
 */
export async function batchUpdate(
  actor: Actor,
  input: BatchInput,
): Promise<BatchResult & { projectId: string }> {
  const { project, permission } = await getProjectAccess(
    actor,
    input.projectId,
  );
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  authorize(actor, "task.batch", {
    permission,
    archived: false,
    taskArchived: false,
    involved: false,
  });
  await assertValue(input, project);

  const rows = await db.task.findMany({
    where: {
      AND: [
        { id: { in: input.items.map((item) => item.taskId) } },
        { projectId: project.id },
        visibleTasksWhere(actor),
      ],
    },
    select: {
      id: true,
      number: true,
      depth: true,
      parentId: true,
      archivedAt: true,
      parent: { select: { parentId: true } },
    },
    orderBy: [{ depth: "asc" }, { number: "asc" }],
  });
  const tasks: BatchTask[] = rows.map((row) => ({
    id: row.id,
    number: row.number,
    depth: row.depth,
    parentId: row.parentId,
    grandparentId: row.parent?.parentId ?? null,
    archivedBefore: row.archivedAt !== null,
  }));
  const versions = new Map(
    input.items.map((item) => [item.taskId, item.version]),
  );
  // Concluindo, as subtarefas vão antes da principal, que só aceita com elas encerradas.
  if (
    input.action === "status" &&
    (await db.taskStatus.count({
      where: { id: input.statusId, category: "DONE" },
    }))
  )
    tasks.sort((a, b) => b.depth - a.depth);

  const result: BatchResult = { updated: 0, unchanged: 0, failed: [] };
  const archived = new Set<string>();
  for (const task of tasks) {
    const version = versions.get(task.id) ?? 0;
    // Só a subtarefa ativa vai na cascata; a já arquivada falha como qualquer tarefa arquivada.
    if (
      input.action === "archive" &&
      !task.archivedBefore &&
      [task.parentId, task.grandparentId].some((id) => id && archived.has(id))
    ) {
      archived.add(task.id);
      result.updated += 1;
      continue;
    }
    try {
      const outcome = await applyTo(actor, input, task, version);
      result[outcome] += 1;
      if (input.action === "archive") archived.add(task.id);
    } catch (error) {
      result.failed.push(failureOf(error, task.number));
    }
  }
  const found = new Set(tasks.map((task) => task.id));
  for (const item of input.items)
    if (!found.has(item.taskId))
      result.failed.push({ number: null, reason: NOT_FOUND_MESSAGE });
  return { ...result, projectId: project.id };
}

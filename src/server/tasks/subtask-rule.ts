import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { formatTaskNumber, isOpenCategory } from "@/lib/tasks";
import { DomainError } from "@/server/errors";

/*
 * Tarefa concluída não tem subtarefa em aberto (D5): não conclui com alguma abaixo dela e, concluída, não
 * recebe trabalho aberto de volta. Cancelada e arquivada não seguram.
 */

const listFormat = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** Descendentes da tarefa (subtarefas e sub-subtarefas, D1). */
export const descendantsOf = (taskId: string): Prisma.TaskWhereInput => ({
  OR: [{ parentId: taskId }, { parent: { parentId: taskId } }],
});

/**
 * Trava os descendentes em ordem (nível e id) antes da cascata ou da conferência. Quem cria, reabre ou
 * restaura sob eles termina antes, e a consulta seguinte, com um instantâneo novo, já vê o resultado; a
 * ordem fixa evita deadlock entre duas escritas na mesma árvore.
 */
export async function lockDescendants(
  tx: Prisma.TransactionClient,
  taskId: string,
) {
  await tx.$queryRaw`
    SELECT "id" FROM "task"
    WHERE "parentId" = ${taskId}
       OR "parentId" IN (SELECT "id" FROM "task" WHERE "parentId" = ${taskId})
    ORDER BY "depth", "id"
    FOR NO KEY UPDATE`;
}

/** Antes de concluir. Chamar com a tarefa já escrita na transação: quem trava a principal espera. */
export async function assertNoOpenSubtasks(
  tx: Prisma.TransactionClient,
  taskId: string,
  field?: string,
): Promise<void> {
  await lockDescendants(tx, taskId);
  const rows = await tx.task.findMany({
    where: { AND: [descendantsOf(taskId), { archivedAt: null }] },
    select: { number: true, status: { select: { category: true } } },
    orderBy: { number: "asc" },
  });
  const open = rows.filter((row) => isOpenCategory(row.status.category));
  if (open.length === 0) return;
  const numbers = listFormat.format(
    open.map((row) => formatTaskNumber(row.number)),
  );
  const subject =
    open.length === 1 ? "Subtarefa em aberto" : "Subtarefas em aberto";
  throw new DomainError(
    "INVALID_STATE",
    `${subject}: ${numbers}. Conclua ou cancele antes.`,
    { field },
  );
}

/**
 * Antes de deixar algo em aberto sob `parentId` (criar, reabrir, restaurar). Chamar com a principal travada
 * na transação: concluí-la espera. A mensagem nomeia a concluída mais alta, que se reabre primeiro.
 */
export async function assertParentsNotDone(
  tx: Prisma.TransactionClient,
  parentId: string,
  field?: string,
): Promise<void> {
  const select = {
    number: true,
    status: { select: { category: true } },
  } as const;
  const parent = await tx.task.findUnique({
    where: { id: parentId },
    select: { ...select, parent: { select } },
  });
  const done = [parent?.parent, parent].find(
    (task) => task?.status.category === "DONE",
  );
  if (done)
    throw new DomainError(
      "INVALID_STATE",
      `A tarefa principal ${formatTaskNumber(done.number)} está concluída. Reabra-a antes.`,
      { field },
    );
}

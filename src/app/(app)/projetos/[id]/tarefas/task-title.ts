import "server-only";
import type { Metadata } from "next";
import { formatTaskNumber, parseTaskNumber } from "@/lib/tasks";
import { idSchema } from "@/lib/validation/common";
import { requireUser } from "@/server/auth/session";
import { getTaskAccess } from "@/server/authz/task-access";
import { DomainError } from "@/server/errors";

const NOT_FOUND_TITLE = "Tarefa não encontrada";

/** Título do detalhe; sem acesso, genérico, sem revelar que a tarefa existe (R5). */
export async function taskTitle(id: string, numero: string): Promise<Metadata> {
  const projectId = idSchema.safeParse(id);
  const number = /^\d+$/.test(numero) ? parseTaskNumber(numero) : null;
  if (!projectId.success || number === null) return { title: NOT_FOUND_TITLE };
  try {
    const { task, project } = await getTaskAccess(
      await requireUser(),
      projectId.data,
      number,
    );
    return {
      title: `${formatTaskNumber(task.number)} · ${task.title} — ${project.name}`,
    };
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND")
      return { title: NOT_FOUND_TITLE };
    throw error;
  }
}

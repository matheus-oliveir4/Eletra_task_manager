import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { nameKey } from "@/lib/projects";
import { DEFAULT_LIST_NAME, DEFAULT_STATUSES } from "@/lib/tasks";

type WorkflowClient = Pick<Prisma.TransactionClient, "taskStatus" | "taskList">;

/** Status e lista padrão de um projeto novo (D18). Chamado na transação que cria o projeto. */
export async function createWorkflowDefaults(
  client: WorkflowClient,
  project: { id: string; organizationId: string; createdById: string },
): Promise<void> {
  await client.taskStatus.createMany({
    data: DEFAULT_STATUSES.map((status, position) => ({
      organizationId: project.organizationId,
      projectId: project.id,
      name: status.name,
      nameKey: nameKey(status.name),
      color: status.color,
      category: status.category,
      position,
    })),
  });
  await client.taskList.create({
    data: {
      organizationId: project.organizationId,
      projectId: project.id,
      name: DEFAULT_LIST_NAME,
      nameKey: nameKey(DEFAULT_LIST_NAME),
      position: 0,
      createdById: project.createdById,
    },
  });
}

import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/server/errors";

type AuditClient = { auditLog: Prisma.TransactionClient["auditLog"] };

export type AuditEntry = {
  organizationId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
};

/** Nunca inclua senha, hash ou token em before/after. */
export async function recordAudit(client: AuditClient, entry: AuditEntry): Promise<void> {
  await client.auditLog.create({ data: entry });
}

export async function lastChange(
  client: AuditClient,
  entityType: string,
  entityId: string,
): Promise<{ actorName: string | null; at: Date } | null> {
  const log = await client.auditLog.findFirst({
    where: { entityType, entityId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, actor: { select: { name: true } } },
  });
  return log ? { actorName: log.actor?.name ?? null, at: log.createdAt } : null;
}

export async function conflictError(client: AuditClient, entityType: string, entityId: string): Promise<DomainError> {
  const change = await lastChange(client, entityType, entityId);
  return new DomainError("CONFLICT", "Este registro foi alterado por outra pessoa enquanto você editava.", {
    conflict: { by: change?.actorName ?? null, at: change?.at.toISOString() ?? null },
  });
}

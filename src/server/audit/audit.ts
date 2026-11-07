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

const SENSITIVE_KEY = /pass|hash|token|secret|senha/i;

function assertNoSensitiveKeys(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(assertNoSensitiveKeys);
  } else if (value !== null && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(key))
        throw new Error(`Auditoria recusou campo sensível: ${key}`);
      assertNoSensitiveKeys(nested);
    }
  }
}

/** Nunca inclua senha, hash ou token em before/after; chaves suspeitas são recusadas. */
export async function recordAudit(
  client: AuditClient,
  entry: AuditEntry,
): Promise<void> {
  assertNoSensitiveKeys(entry.before);
  assertNoSensitiveKeys(entry.after);
  await client.auditLog.create({ data: entry });
}

// Sem filtro por organização: há uma única organização e os ids são cuids globais.
export async function lastChange(
  client: AuditClient,
  entityType: string,
  entityId: string,
): Promise<{ actorName: string | null; at: Date } | null> {
  const log = await client.auditLog.findFirst({
    where: { entityType, entityId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { createdAt: true, actor: { select: { name: true } } },
  });
  return log ? { actorName: log.actor?.name ?? null, at: log.createdAt } : null;
}

export async function conflictError(
  client: AuditClient,
  entityType: string,
  entityId: string,
): Promise<DomainError> {
  const change = await lastChange(client, entityType, entityId);
  return new DomainError(
    "CONFLICT",
    "Este registro foi alterado por outra pessoa enquanto você editava.",
    {
      conflict: {
        by: change?.actorName ?? null,
        at: change?.at.toISOString() ?? null,
      },
    },
  );
}

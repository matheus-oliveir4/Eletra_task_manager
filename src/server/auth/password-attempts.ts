import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";

/**
 * Chamadas diretas a `auth.api.*` não passam pelo limite de requisições HTTP do Better Auth,
 * então a troca de senha precisa do próprio limite contra adivinhação da senha atual.
 * Reutiliza a tabela `rate_limit` com a chave `change-password:<userId>`.
 * A tentativa é reservada ANTES da verificação da senha, de forma atômica, para que
 * requisições concorrentes não consigam ultrapassar o limite.
 */
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60_000;

const keyFor = (userId: string) => `change-password:${userId}`;

export async function reservePasswordChangeAttempt(
  userId: string,
): Promise<void> {
  const key = keyFor(userId);
  const now = BigInt(Date.now());
  const windowStart = now - BigInt(WINDOW_MS);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limit ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN rate_limit."lastRequest" > ${windowStart} THEN rate_limit."count" + 1 ELSE 1 END,
      "lastRequest" = ${now}
    RETURNING "count"`;
  if (rows[0].count > MAX_ATTEMPTS) {
    throw new DomainError(
      "FORBIDDEN",
      "Muitas tentativas de troca de senha. Aguarde 15 minutos e tente de novo.",
    );
  }
}

export async function clearPasswordChangeAttempts(
  userId: string,
): Promise<void> {
  await db.rateLimit.deleteMany({ where: { key: keyFor(userId) } });
}

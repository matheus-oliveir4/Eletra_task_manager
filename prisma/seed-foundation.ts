import type { PrismaClient } from "../src/generated/prisma/client";
import { accessLinkPath, linkExpiry } from "../src/lib/access-links";
import {
  MATRICULA_REGEX,
  displayMatricula,
  internalEmailFor,
  normalizeMatricula,
} from "../src/lib/matricula";
import { generateToken, hashToken } from "../src/lib/tokens";

export type SeedOptions = {
  orgName: string;
  timezone: string;
  masterMatricula: string;
  masterName: string;
  appUrl: string;
};

/**
 * CLI de operador único. Usa a primeira organização (há uma só, por desenho);
 * rodar de novo com outra matrícula reemite o link do master existente. A
 * concorrência do master é protegida pelo índice único parcial.
 * As escritas de auditoria não passam por `recordAudit` porque este arquivo roda
 * fora do Next e de `src/server`, e os payloads não contêm segredos.
 */
export async function seedFoundation(
  db: PrismaClient,
  options: SeedOptions,
): Promise<{ organizationId: string; masterLink: string | null }> {
  if (!MATRICULA_REGEX.test(options.masterMatricula.trim())) {
    throw new Error(
      "SEED_MASTER_MATRICULA inválida: use 3 a 30 letras sem acento, números, ponto, hífen ou sublinhado (sem ponto no início, no fim ou repetido).",
    );
  }
  if (options.masterName.trim().length < 2) {
    throw new Error("SEED_MASTER_NAME inválido.");
  }

  const organization =
    (await db.organization.findFirst({ orderBy: { createdAt: "asc" } })) ??
    (await db.organization.create({
      data: { name: options.orgName, timezone: options.timezone },
    }));

  let master = await db.user.findFirst({
    where: { organizationId: organization.id, role: "MASTER" },
  });
  if (!master) {
    master = await db.user.create({
      data: {
        name: options.masterName,
        username: normalizeMatricula(options.masterMatricula),
        displayUsername: displayMatricula(options.masterMatricula),
        email: internalEmailFor(options.masterMatricula),
        role: "MASTER",
        status: "PENDING",
        organizationId: organization.id,
      },
    });
    await db.auditLog.create({
      data: {
        organizationId: organization.id,
        actorId: null,
        action: "user.create",
        entityType: "user",
        entityId: master.id,
        after: {
          name: master.name,
          matricula: master.displayUsername,
          role: "MASTER",
          status: "PENDING",
          origem: "seed",
        },
      },
    });
  }

  if (master.status === "ACTIVE")
    return { organizationId: organization.id, masterLink: null };

  const token = generateToken();
  const now = new Date();
  const masterId = master.id;
  await db.$transaction(async (tx) => {
    await tx.accessLink.updateMany({
      where: { userId: masterId, status: "PENDING" },
      data: { status: "REVOKED", revokedAt: now },
    });
    const link = await tx.accessLink.create({
      data: {
        userId: masterId,
        purpose: "INVITE",
        tokenHash: hashToken(token),
        expiresAt: linkExpiry("INVITE", now),
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        actorId: null,
        action: "accessLink.issue",
        entityType: "accessLink",
        entityId: link.id,
        after: {
          userId: masterId,
          purpose: "INVITE",
          expiresAt: link.expiresAt.toISOString(),
          origem: "seed",
        },
      },
    });
  });

  return {
    organizationId: organization.id,
    masterLink: `${options.appUrl}${accessLinkPath("INVITE", token)}`,
  };
}

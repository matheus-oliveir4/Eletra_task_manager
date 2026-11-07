import type { PrismaClient } from "../src/generated/prisma/client";
import { accessLinkPath, linkExpiry } from "../src/lib/access-links";
import {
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

export async function seedFoundation(
  db: PrismaClient,
  options: SeedOptions,
): Promise<{ organizationId: string; masterLink: string | null }> {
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

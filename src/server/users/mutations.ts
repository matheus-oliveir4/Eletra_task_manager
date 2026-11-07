import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { linkExpiry } from "@/lib/access-links";
import {
  displayMatricula,
  internalEmailFor,
  normalizeMatricula,
} from "@/lib/matricula";
import { generateToken, hashToken } from "@/lib/tokens";
import type {
  CreateUserInput,
  UpdateUserInput,
  UserVersionInput,
} from "@/lib/validation/users";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";
import { userSnapshot } from "@/server/users/snapshot";

export type IssuedLink = {
  token: string;
  purpose: "INVITE" | "PASSWORD_RESET";
  expiresAt: Date;
};

const duplicateMatricula = () =>
  new DomainError("DUPLICATE", "Já existe um usuário com esta matrícula.", {
    field: "matricula",
  });

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function findUserInOrg(actor: Actor, userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.organizationId !== actor.organizationId) {
    throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  }
  return user;
}

export async function createUser(
  actor: Actor,
  input: CreateUserInput,
): Promise<{
  user: { id: string; name: string; displayUsername: string | null };
  link: IssuedLink;
}> {
  authorize(actor, "user.create", { role: input.role });
  const username = normalizeMatricula(input.matricula);
  if (await db.user.findUnique({ where: { username }, select: { id: true } }))
    throw duplicateMatricula();

  const token = generateToken();
  const now = new Date();
  try {
    return await db.$transaction(async (tx) => {
      // Conta de credencial só é criada no aceite do convite (ver access-links).
      const user = await tx.user.create({
        data: {
          name: input.name,
          username,
          displayUsername: displayMatricula(input.matricula),
          email: internalEmailFor(input.matricula),
          contactEmail: input.contactEmail,
          role: input.role,
          status: "PENDING",
          organizationId: actor.organizationId,
          createdById: actor.id,
        },
      });
      const link = await tx.accessLink.create({
        data: {
          userId: user.id,
          purpose: "INVITE",
          tokenHash: hashToken(token),
          expiresAt: linkExpiry("INVITE", now),
          createdById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "user.create",
        entityType: "user",
        entityId: user.id,
        after: userSnapshot(user),
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "accessLink.issue",
        entityType: "accessLink",
        entityId: link.id,
        after: {
          userId: user.id,
          purpose: "INVITE",
          expiresAt: link.expiresAt.toISOString(),
        },
      });
      return {
        user: {
          id: user.id,
          name: user.name,
          displayUsername: user.displayUsername,
        },
        link: { token, purpose: "INVITE", expiresAt: link.expiresAt },
      };
    });
  } catch (error) {
    // P2002 aqui só pode vir de username/email (derivados da matrícula); tokenHash tem 256 bits de entropia.
    if (isUniqueViolation(error)) throw duplicateMatricula();
    throw error;
  }
}

export async function updateUser(
  actor: Actor,
  input: UpdateUserInput,
): Promise<void> {
  const target = await findUserInOrg(actor, input.userId);
  authorize(actor, "user.update", target);
  if (input.role !== target.role)
    authorize(actor, "user.update", { role: input.role });
  if (input.version !== target.version)
    throw await conflictError(db, "user", target.id);

  await db.$transaction(async (tx) => {
    const result = await tx.user.updateMany({
      where: { id: target.id, version: input.version },
      data: {
        name: input.name,
        role: input.role,
        contactEmail: input.contactEmail,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw await conflictError(tx, "user", target.id);
    const updated = await tx.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "user.update",
      entityType: "user",
      entityId: target.id,
      before: userSnapshot(target),
      after: userSnapshot(updated),
    });
  });
}

export async function disableUser(
  actor: Actor,
  input: UserVersionInput,
): Promise<void> {
  const target = await findUserInOrg(actor, input.userId);
  authorize(actor, "user.disable", target);
  if (input.version !== target.version)
    throw await conflictError(db, "user", target.id);
  if (target.status === "DISABLED")
    throw new DomainError("INVALID_STATE", "Este usuário já está desativado.");

  const now = new Date();
  await db.$transaction(async (tx) => {
    const result = await tx.user.updateMany({
      where: { id: target.id, version: input.version },
      data: { status: "DISABLED", disabledAt: now, version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "user", target.id);
    await tx.session.deleteMany({ where: { userId: target.id } });
    await tx.accessLink.updateMany({
      where: { userId: target.id, status: "PENDING" },
      data: { status: "REVOKED", revokedAt: now, revokedById: actor.id },
    });
    const updated = await tx.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "user.disable",
      entityType: "user",
      entityId: target.id,
      before: userSnapshot(target),
      after: userSnapshot(updated),
    });
  });
}

export async function enableUser(
  actor: Actor,
  input: UserVersionInput,
): Promise<void> {
  const target = await findUserInOrg(actor, input.userId);
  authorize(actor, "user.enable", target);
  if (input.version !== target.version)
    throw await conflictError(db, "user", target.id);
  if (target.status !== "DISABLED")
    throw new DomainError("INVALID_STATE", "Este usuário não está desativado.");

  const hasPassword = Boolean(
    await db.account.findFirst({
      where: {
        userId: target.id,
        providerId: "credential",
        password: { not: null },
      },
      select: { id: true },
    }),
  );

  await db.$transaction(async (tx) => {
    const result = await tx.user.updateMany({
      where: { id: target.id, version: input.version },
      data: {
        status: hasPassword ? "ACTIVE" : "PENDING",
        disabledAt: null,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw await conflictError(tx, "user", target.id);
    // Defesa em profundidade: links pendentes de antes da desativação não voltam a valer.
    const revoked = await tx.accessLink.updateMany({
      where: { userId: target.id, status: "PENDING" },
      data: { status: "REVOKED", revokedAt: new Date(), revokedById: actor.id },
    });
    const updated = await tx.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "user.enable",
      entityType: "user",
      entityId: target.id,
      before: userSnapshot(target),
      after: { ...userSnapshot(updated), revokedLinks: revoked.count },
    });
  });
}

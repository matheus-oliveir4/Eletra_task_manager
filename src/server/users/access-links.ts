import "server-only";
import {
  effectiveLinkStatus,
  linkExpiry,
  type AccessLinkPurpose,
} from "@/lib/access-links";
import { generateToken, hashToken } from "@/lib/tokens";
import { recordAudit } from "@/server/audit/audit";
import { hashUserPassword } from "@/server/auth/password";
import { authorize, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import {
  DomainError,
  INVALID_LINK_MESSAGE,
  NOT_FOUND_MESSAGE,
} from "@/server/errors";
import { findUserInOrg, type IssuedLink } from "@/server/users/mutations";

const invalidLink = () => new DomainError("INVALID_LINK", INVALID_LINK_MESSAGE);

/** Convite para quem ainda não tem senha; redefinição para quem já está ativo. */
export async function issueAccessLink(
  actor: Actor,
  input: { userId: string },
): Promise<IssuedLink> {
  const target = await findUserInOrg(actor, input.userId);
  authorize(actor, "user.issueLink", target);
  if (target.status === "DISABLED") {
    throw new DomainError(
      "INVALID_STATE",
      "Reative o usuário antes de gerar um link.",
    );
  }
  const token = generateToken();
  const now = new Date();

  const { link, purpose } = await db.$transaction(async (tx) => {
    // Trava o usuário antes dos links, na mesma ordem de consume/disable, para serializar com disableUser.
    await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${target.id} FOR UPDATE`;
    // Revoga primeiro: espera qualquer consumo em andamento, e a releitura abaixo vê o status já confirmado.
    const revoked = await tx.accessLink.updateMany({
      where: { userId: target.id, status: "PENDING" },
      data: { status: "REVOKED", revokedAt: now, revokedById: actor.id },
    });
    // Reautoriza com o estado atual: uma promoção concorrente entre a leitura e a escrita não pode passar.
    const fresh = await tx.user.findUniqueOrThrow({ where: { id: target.id } });
    authorize(actor, "user.issueLink", fresh);
    if (fresh.status === "DISABLED") {
      throw new DomainError(
        "INVALID_STATE",
        "Reative o usuário antes de gerar um link.",
      );
    }
    const purpose: AccessLinkPurpose =
      fresh.status === "PENDING" ? "INVITE" : "PASSWORD_RESET";
    const created = await tx.accessLink.create({
      data: {
        userId: target.id,
        purpose,
        tokenHash: hashToken(token),
        expiresAt: linkExpiry(purpose, now),
        createdById: actor.id,
      },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "accessLink.issue",
      entityType: "accessLink",
      entityId: created.id,
      after: {
        userId: target.id,
        purpose,
        expiresAt: created.expiresAt.toISOString(),
        revokedPrevious: revoked.count,
      },
    });
    return { link: created, purpose };
  });

  return { token, purpose, expiresAt: link.expiresAt };
}

export async function revokeAccessLink(
  actor: Actor,
  input: { linkId: string },
): Promise<void> {
  const link = await db.accessLink.findUnique({
    where: { id: input.linkId },
    include: { user: true },
  });
  if (!link || link.user.organizationId !== actor.organizationId) {
    throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  }
  authorize(actor, "user.revokeLink", link.user);
  if (effectiveLinkStatus(link) !== "PENDING") {
    throw new DomainError(
      "INVALID_STATE",
      "Só links pendentes podem ser revogados.",
    );
  }
  await db.$transaction(async (tx) => {
    const freshUser = await tx.user.findUniqueOrThrow({
      where: { id: link.userId },
    });
    authorize(actor, "user.revokeLink", freshUser);
    const result = await tx.accessLink.updateMany({
      where: { id: link.id, status: "PENDING" },
      data: { status: "REVOKED", revokedAt: new Date(), revokedById: actor.id },
    });
    if (result.count === 0)
      throw new DomainError(
        "INVALID_STATE",
        "Só links pendentes podem ser revogados.",
      );
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "accessLink.revoke",
      entityType: "accessLink",
      entityId: link.id,
      before: { status: "PENDING" },
      after: { status: "REVOKED" },
    });
  });
}

/** Dados públicos mínimos do link; null se inválido, usado, revogado, expirado ou de usuário desativado. */
export async function getAccessLinkForToken(
  token: string,
  purpose: AccessLinkPurpose,
): Promise<{ name: string; matricula: string | null } | null> {
  const link = await db.accessLink.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (
    !link ||
    link.purpose !== purpose ||
    effectiveLinkStatus(link) !== "PENDING" ||
    link.user.status === "DISABLED"
  ) {
    return null;
  }
  return { name: link.user.name, matricula: link.user.displayUsername };
}

export async function consumeAccessLink(input: {
  token: string;
  purpose: AccessLinkPurpose;
  password: string;
}): Promise<{ username: string }> {
  const link = await db.accessLink.findUnique({
    where: { tokenHash: hashToken(input.token) },
    include: { user: true },
  });
  if (
    !link ||
    !link.user.username ||
    link.purpose !== input.purpose ||
    effectiveLinkStatus(link) !== "PENDING" ||
    link.user.status === "DISABLED"
  ) {
    throw invalidLink();
  }
  const passwordHash = await hashUserPassword(input.password);
  const now = new Date();
  const user = link.user;
  const username = link.user.username;

  await db.$transaction(async (tx) => {
    // Bloqueia o usuário antes do link (mesma ordem de disableUser: usuário → link), sem deadlock.
    // Um UPDATE que casa com a linha a bloqueia no Postgres mesmo quando os valores não mudam.
    const activated = await tx.user.updateMany({
      where: { id: user.id, status: { not: "DISABLED" } },
      data:
        user.status === "PENDING"
          ? { status: "ACTIVE", version: { increment: 1 } }
          : { status: "ACTIVE" },
    });
    if (activated.count === 0) throw invalidLink();
    const claimed = await tx.accessLink.updateMany({
      where: { id: link.id, status: "PENDING", expiresAt: { gt: now } },
      data: { status: "ACCEPTED", acceptedAt: now },
    });
    if (claimed.count === 0) throw invalidLink();

    const account = await tx.account.findFirst({
      where: { userId: user.id, providerId: "credential" },
    });
    if (account) {
      await tx.account.update({
        where: { id: account.id },
        data: { password: passwordHash },
      });
    } else {
      await tx.account.create({
        data: {
          userId: user.id,
          providerId: "credential",
          accountId: user.id,
          password: passwordHash,
        },
      });
    }
    await tx.session.deleteMany({ where: { userId: user.id } });

    await recordAudit(tx, {
      organizationId: user.organizationId,
      actorId: user.id,
      action:
        input.purpose === "INVITE"
          ? "accessLink.acceptInvite"
          : "accessLink.resetPassword",
      entityType: "accessLink",
      entityId: link.id,
      before: { status: "PENDING" },
      after: { status: "ACCEPTED" },
    });
    if (user.status !== "ACTIVE") {
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "user.activate",
        entityType: "user",
        entityId: user.id,
        before: { status: user.status },
        after: { status: "ACTIVE" },
      });
    }
  });

  return { username };
}

import "server-only";
import { Prisma } from "@/generated/prisma/client";
import {
  hasLevel,
  type PermissionLevel,
  type ProjectPermission,
} from "@/lib/permission-levels";
import type { Role, UserStatus } from "@/lib/roles";
import type {
  RevokeShareInput,
  ShareProjectInput,
  UpdateShareInput,
} from "@/lib/validation/shares";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, can, type Actor } from "@/server/authz/policy";
import { getProjectAccess } from "@/server/authz/project-access";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

const ARCHIVED_MESSAGE =
  "Este projeto está arquivado. Restaure-o para mudar o compartilhamento.";
const DUPLICATE_MESSAGE = "Já compartilhado. Mude o nível na lista.";
const REVOKED_LIST_LIMIT = 50;

export type ShareTarget =
  | {
      type: "user";
      id: string;
      name: string;
      matricula: string | null;
      role: Role;
      status: UserStatus;
    }
  | { type: "team"; id: string; name: string; disabled: boolean };

export type ShareRow = {
  id: string;
  version: number;
  level: PermissionLevel;
  finance: boolean;
  target: ShareTarget;
  createdBy: string;
  createdAt: Date;
  revokedBy: string | null;
  revokedAt: Date | null;
};

export type ShareUserCandidate = {
  id: string;
  name: string;
  matricula: string | null;
  role: Role;
  status: UserStatus;
};

export type ShareTeamCandidate = {
  id: string;
  name: string;
  memberCount: number;
};

export type ProjectSharing = {
  active: ShareRow[];
  /** Os mais recentes primeiro, até REVOKED_LIST_LIMIT (o histórico completo fica na auditoria). */
  revoked: ShareRow[];
  candidates: { users: ShareUserCandidate[]; teams: ShareTeamCandidate[] };
  canShare: boolean;
  canRevoke: boolean;
  canGrantFinance: boolean;
};

const shareInclude = {
  user: {
    select: {
      id: true,
      name: true,
      displayUsername: true,
      role: true,
      status: true,
    },
  },
  team: { select: { id: true, name: true, disabledAt: true } },
  createdBy: { select: { name: true } },
  revokedBy: { select: { name: true } },
} satisfies Prisma.ProjectShareInclude;

type ShareWithRelations = Prisma.ProjectShareGetPayload<{
  include: typeof shareInclude;
}>;

function toTarget(share: ShareWithRelations): ShareTarget {
  if (share.user)
    return {
      type: "user",
      id: share.user.id,
      name: share.user.name,
      matricula: share.user.displayUsername,
      role: share.user.role,
      status: share.user.status,
    };
  // O CHECK project_share_one_target garante usuário ou equipe.
  const team = share.team!;
  return {
    type: "team",
    id: team.id,
    name: team.name,
    disabled: Boolean(team.disabledAt),
  };
}

function toRow(share: ShareWithRelations): ShareRow {
  return {
    id: share.id,
    version: share.version,
    level: share.level,
    finance: share.finance,
    target: toTarget(share),
    createdBy: share.createdBy.name,
    createdAt: share.createdAt,
    revokedBy: share.revokedBy?.name ?? null,
    revokedAt: share.revokedAt,
  };
}

/**
 * Compartilhamentos do projeto para quem administra (D11, D14). Em projeto arquivado só se revoga
 * (D6), então não há candidatos.
 */
export async function listProjectShares(
  actor: Actor,
  projectId: string,
): Promise<ProjectSharing> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  const target = { permission, archived: Boolean(project.archivedAt) };
  authorize(
    actor,
    target.archived ? "projectShare.revoke" : "project.share",
    target,
  );
  const canShare = can(actor, "project.share", target);

  const [active, revoked] = await Promise.all([
    db.projectShare.findMany({
      where: { projectId, status: "ACTIVE" },
      include: shareInclude,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.projectShare.findMany({
      where: { projectId, status: "REVOKED" },
      include: shareInclude,
      orderBy: [{ revokedAt: "desc" }, { id: "asc" }],
      take: REVOKED_LIST_LIMIT,
    }),
  ]);

  const candidates: ProjectSharing["candidates"] = { users: [], teams: [] };
  if (canShare) {
    const notSharedYet = { none: { projectId, status: "ACTIVE" as const } };
    const [users, teams] = await Promise.all([
      db.user.findMany({
        where: {
          organizationId: actor.organizationId,
          status: { in: ["PENDING", "ACTIVE"] },
          id: { not: project.managerId },
          projectShares: notSharedYet,
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: {
          id: true,
          name: true,
          displayUsername: true,
          role: true,
          status: true,
        },
      }),
      db.team.findMany({
        where: {
          organizationId: actor.organizationId,
          disabledAt: null,
          shares: notSharedYet,
        },
        orderBy: [{ nameKey: "asc" }, { id: "asc" }],
        select: {
          id: true,
          name: true,
          _count: { select: { members: true } },
        },
      }),
    ]);
    candidates.users = users.map(({ displayUsername, ...user }) => ({
      ...user,
      matricula: displayUsername,
    }));
    candidates.teams = teams.map((team) => ({
      id: team.id,
      name: team.name,
      memberCount: team._count.members,
    }));
  }

  return {
    active: active.map(toRow),
    revoked: revoked.map(toRow),
    candidates,
    canShare,
    canRevoke: can(actor, "projectShare.revoke", target),
    canGrantFinance: can(actor, "projectShare.grantFinance", target),
  };
}

/** D4: convidado recebe no máximo Comentar e nunca Financeiro. */
function assertGuestCeiling(role: Role, requested: ProjectPermission) {
  if (role !== "GUEST") return;
  if (hasLevel(requested.level, "EDIT"))
    throw new DomainError(
      "INVALID_STATE",
      "Convidados recebem no máximo o nível Comentar.",
      { field: "level" },
    );
  if (requested.finance)
    throw new DomainError(
      "INVALID_STATE",
      "Convidados não recebem acesso financeiro.",
      { field: "finance" },
    );
}

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

/** Alvo do compartilhamento, da organização do ator, elegível (D12). */
async function resolveTarget(
  actor: Actor,
  input: ShareProjectInput,
  managerId: string,
): Promise<{ userId?: string; teamId?: string; name: string }> {
  const invalid = (message: string) =>
    new DomainError("INVALID_STATE", message, { field: "targetId" });
  const notFound = () =>
    new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE, { field: "targetId" });

  if (input.targetType === "team") {
    const team = await db.team.findFirst({
      where: { id: input.targetId, organizationId: actor.organizationId },
      select: { id: true, name: true, disabledAt: true },
    });
    if (!team) throw notFound();
    if (team.disabledAt)
      throw invalid(
        "Esta equipe está desativada. Reative-a para compartilhar.",
      );
    return { teamId: team.id, name: team.name };
  }

  const user = await db.user.findFirst({
    where: { id: input.targetId, organizationId: actor.organizationId },
    select: { id: true, name: true, role: true, status: true },
  });
  if (!user) throw notFound();
  if (user.status === "DISABLED") throw invalid("Esta pessoa está desativada.");
  if (user.id === managerId)
    throw invalid("Esta pessoa é a gestora do projeto e já tem acesso total.");
  assertGuestCeiling(user.role, input);
  return { userId: user.id, name: user.name };
}

/** Compartilha com pessoa ou equipe; o acesso vale na hora (decisão 3). */
export async function shareProject(
  actor: Actor,
  input: ShareProjectInput,
): Promise<{ projectId: string; targetName: string }> {
  const { project, permission } = await getProjectAccess(
    actor,
    input.projectId,
  );
  if (project.archivedAt)
    throw new DomainError("INVALID_STATE", ARCHIVED_MESSAGE);
  const target = { permission, archived: false };
  authorize(actor, "project.share", target);
  if (input.finance) authorize(actor, "projectShare.grantFinance", target);
  const { name, ...targetRef } = await resolveTarget(
    actor,
    input,
    project.managerId,
  );
  const duplicate = () =>
    new DomainError("DUPLICATE", DUPLICATE_MESSAGE, { field: "targetId" });
  const existing = await db.projectShare.findFirst({
    where: { projectId: project.id, status: "ACTIVE", ...targetRef },
    select: { id: true },
  });
  if (existing) throw duplicate();

  try {
    await db.$transaction(async (tx) => {
      const share = await tx.projectShare.create({
        data: {
          organizationId: project.organizationId,
          projectId: project.id,
          ...targetRef,
          level: input.level,
          finance: input.finance,
          createdById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "projectShare.create",
        entityType: "projectShare",
        entityId: share.id,
        after: {
          projectId: project.id,
          ...targetRef,
          level: share.level,
          finance: share.finance,
        },
      });
    });
  } catch (error) {
    // Corrida entre a checagem e a escrita: o índice parcial de ativo único recusa.
    if (isUniqueViolation(error)) throw duplicate();
    throw error;
  }
  return { projectId: project.id, targetName: name };
}

/** Compartilhamento da organização do ator, com o projeto visível para ele (senão, NOT_FOUND). */
async function findShareWithAccess(actor: Actor, shareId: string) {
  const share = await db.projectShare.findFirst({
    where: { id: shareId, organizationId: actor.organizationId },
    include: { user: { select: { role: true } } },
  });
  if (!share) throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  const access = await getProjectAccess(actor, share.projectId);
  return { share, ...access };
}

const targetRefOf = (share: {
  userId: string | null;
  teamId: string | null;
}) => (share.userId ? { userId: share.userId } : { teamId: share.teamId });

export async function updateShare(
  actor: Actor,
  input: UpdateShareInput,
): Promise<{ projectId: string }> {
  const { share, project, permission } = await findShareWithAccess(
    actor,
    input.shareId,
  );
  if (project.archivedAt)
    throw new DomainError("INVALID_STATE", ARCHIVED_MESSAGE);
  const target = { permission, archived: false };
  authorize(actor, "project.share", target);
  if (share.status !== "ACTIVE")
    throw new DomainError(
      "INVALID_STATE",
      "Este compartilhamento foi revogado. Compartilhe de novo, se for o caso.",
    );
  // D5: retirar Financeiro também exige tê-lo.
  if (input.finance !== share.finance)
    authorize(actor, "projectShare.grantFinance", target);
  if (share.user) assertGuestCeiling(share.user.role, input);
  if (input.version !== share.version)
    throw await conflictError(db, "projectShare", share.id);
  if (input.level === share.level && input.finance === share.finance)
    return { projectId: project.id };

  await db.$transaction(async (tx) => {
    const result = await tx.projectShare.updateMany({
      where: { id: share.id, version: input.version, status: "ACTIVE" },
      data: {
        level: input.level,
        finance: input.finance,
        version: { increment: 1 },
      },
    });
    if (result.count === 0)
      throw await conflictError(tx, "projectShare", share.id);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "projectShare.update",
      entityType: "projectShare",
      entityId: share.id,
      before: { level: share.level, finance: share.finance },
      after: {
        projectId: project.id,
        ...targetRefOf(share),
        level: input.level,
        finance: input.finance,
      },
    });
  });
  return { projectId: project.id };
}

/** Revogar só reduz acesso; vale também em projeto arquivado (D6). */
export async function revokeShare(
  actor: Actor,
  input: RevokeShareInput,
): Promise<{ projectId: string }> {
  const { share, project, permission } = await findShareWithAccess(
    actor,
    input.shareId,
  );
  authorize(actor, "projectShare.revoke", {
    permission,
    archived: Boolean(project.archivedAt),
  });
  if (share.status !== "ACTIVE")
    throw new DomainError(
      "INVALID_STATE",
      "Este compartilhamento já foi revogado.",
    );
  if (input.version !== share.version)
    throw await conflictError(db, "projectShare", share.id);

  await db.$transaction(async (tx) => {
    const result = await tx.projectShare.updateMany({
      where: { id: share.id, version: input.version, status: "ACTIVE" },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
        revokedById: actor.id,
        version: { increment: 1 },
      },
    });
    if (result.count === 0)
      throw await conflictError(tx, "projectShare", share.id);
    const snapshot = {
      projectId: project.id,
      ...targetRefOf(share),
      level: share.level,
      finance: share.finance,
    };
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "projectShare.revoke",
      entityType: "projectShare",
      entityId: share.id,
      before: { ...snapshot, status: "ACTIVE" },
      after: { ...snapshot, status: "REVOKED" },
    });
  });
  return { projectId: project.id };
}

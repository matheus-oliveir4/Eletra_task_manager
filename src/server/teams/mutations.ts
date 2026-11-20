import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { nameKey } from "@/lib/projects";
import type {
  CreateTeamInput,
  TeamMemberInput,
  TeamVersionInput,
  UpdateTeamInput,
} from "@/lib/validation/teams";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";
import { teamSnapshot } from "@/server/teams/snapshot";

const notFound = () => new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);

const duplicateName = () =>
  new DomainError("DUPLICATE", "Já existe uma equipe com este nome.", {
    field: "name",
  });

const duplicateMember = () =>
  new DomainError("DUPLICATE", "Esta pessoa já é integrante da equipe.");

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

/** Equipe da organização do ator; de outra organização responde como inexistente. */
async function findTeamInOrg(actor: Actor, teamId: string) {
  const team = await db.team.findFirst({
    where: { id: teamId, organizationId: actor.organizationId },
  });
  if (!team) throw notFound();
  return team;
}

async function assertNameFree(actor: Actor, key: string, exceptId?: string) {
  const taken = await db.team.findFirst({
    where: {
      organizationId: actor.organizationId,
      nameKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateName();
}

export async function createTeam(
  actor: Actor,
  input: CreateTeamInput,
): Promise<{ id: string; name: string }> {
  authorize(actor, "team.manage");
  const key = nameKey(input.name);
  await assertNameFree(actor, key);
  try {
    return await db.$transaction(async (tx) => {
      const team = await tx.team.create({
        data: {
          organizationId: actor.organizationId,
          name: input.name,
          nameKey: key,
          description: input.description,
          createdById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "team.create",
        entityType: "team",
        entityId: team.id,
        after: teamSnapshot(team),
      });
      return { id: team.id, name: team.name };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName();
    throw error;
  }
}

export async function updateTeam(
  actor: Actor,
  input: UpdateTeamInput,
): Promise<void> {
  authorize(actor, "team.manage");
  const target = await findTeamInOrg(actor, input.teamId);
  if (input.version !== target.version)
    throw await conflictError(db, "team", target.id);
  const key = nameKey(input.name);
  await assertNameFree(actor, key, target.id);
  try {
    await db.$transaction(async (tx) => {
      const result = await tx.team.updateMany({
        where: { id: target.id, version: input.version },
        data: {
          name: input.name,
          nameKey: key,
          description: input.description,
          version: { increment: 1 },
        },
      });
      if (result.count === 0) throw await conflictError(tx, "team", target.id);
      const updated = await tx.team.findUniqueOrThrow({
        where: { id: target.id },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "team.update",
        entityType: "team",
        entityId: target.id,
        before: teamSnapshot(target),
        after: teamSnapshot(updated),
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName();
    throw error;
  }
}

async function setTeamDisabled(
  actor: Actor,
  input: TeamVersionInput,
  disable: boolean,
): Promise<void> {
  authorize(actor, "team.manage");
  const target = await findTeamInOrg(actor, input.teamId);
  if (input.version !== target.version)
    throw await conflictError(db, "team", target.id);
  if (disable === Boolean(target.disabledAt))
    throw new DomainError(
      "INVALID_STATE",
      disable
        ? "Esta equipe já está desativada."
        : "Esta equipe não está desativada.",
    );

  await db.$transaction(async (tx) => {
    const result = await tx.team.updateMany({
      where: { id: target.id, version: input.version },
      data: {
        disabledAt: disable ? new Date() : null,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw await conflictError(tx, "team", target.id);
    const updated = await tx.team.findUniqueOrThrow({
      where: { id: target.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: disable ? "team.disable" : "team.enable",
      entityType: "team",
      entityId: target.id,
      before: teamSnapshot(target),
      after: teamSnapshot(updated),
    });
  });
}

/** Desativar mantém os compartilhamentos, que deixam de dar acesso até reativar (D8). */
export const disableTeam = (actor: Actor, input: TeamVersionInput) =>
  setTeamDisabled(actor, input, true);

export const enableTeam = (actor: Actor, input: TeamVersionInput) =>
  setTeamDisabled(actor, input, false);

async function findUserInOrg(actor: Actor, userId: string) {
  const user = await db.user.findFirst({
    where: { id: userId, organizationId: actor.organizationId },
    select: { id: true, name: true, role: true, status: true },
  });
  if (!user) throw notFound();
  return user;
}

export async function addTeamMember(
  actor: Actor,
  input: TeamMemberInput,
): Promise<{ name: string }> {
  authorize(actor, "team.manage");
  const team = await findTeamInOrg(actor, input.teamId);
  const user = await findUserInOrg(actor, input.userId);
  if (team.disabledAt)
    throw new DomainError(
      "INVALID_STATE",
      "Reative a equipe antes de adicionar integrantes.",
    );
  if (user.role === "GUEST")
    throw new DomainError("INVALID_STATE", "Convidados não entram em equipes.");
  if (user.status === "DISABLED")
    throw new DomainError(
      "INVALID_STATE",
      "Pessoas desativadas não entram em equipes.",
    );
  const existing = await db.teamMember.findUnique({
    where: { teamId_userId: { teamId: team.id, userId: user.id } },
    select: { id: true },
  });
  if (existing) throw duplicateMember();

  try {
    await db.$transaction(async (tx) => {
      await tx.teamMember.create({
        data: {
          organizationId: actor.organizationId,
          teamId: team.id,
          userId: user.id,
          addedById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "team.addMember",
        entityType: "team",
        entityId: team.id,
        after: { userId: user.id, name: user.name },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateMember();
    throw error;
  }
  return { name: user.name };
}

/** Apaga o vínculo (D9); a autoria fica nos campos createdById e na auditoria. */
export async function removeTeamMember(
  actor: Actor,
  input: TeamMemberInput,
): Promise<{ name: string }> {
  authorize(actor, "team.manage");
  const team = await findTeamInOrg(actor, input.teamId);
  const membership = await db.teamMember.findUnique({
    where: { teamId_userId: { teamId: team.id, userId: input.userId } },
    include: { user: { select: { name: true } } },
  });
  if (!membership) throw notFound();

  await db.$transaction(async (tx) => {
    const result = await tx.teamMember.deleteMany({
      where: { id: membership.id },
    });
    if (result.count === 0) throw notFound();
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "team.removeMember",
      entityType: "team",
      entityId: team.id,
      before: { userId: input.userId, name: membership.user.name },
    });
  });
  return { name: membership.user.name };
}

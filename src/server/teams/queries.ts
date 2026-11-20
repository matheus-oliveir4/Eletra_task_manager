import "server-only";
import type { Role, UserStatus } from "@/lib/roles";
import { authorize, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

export type TeamRow = {
  id: string;
  name: string;
  description: string | null;
  disabled: boolean;
  memberCount: number;
  version: number;
};

export type TeamMemberRow = {
  userId: string;
  name: string;
  matricula: string | null;
  role: Role;
  status: UserStatus;
};

export type TeamCandidate = {
  id: string;
  name: string;
  matricula: string | null;
};

export type TeamDetail = TeamRow & {
  members: TeamMemberRow[];
  candidates: TeamCandidate[];
};

export async function listTeams(actor: Actor): Promise<TeamRow[]> {
  authorize(actor, "team.manage");
  const teams = await db.team.findMany({
    where: { organizationId: actor.organizationId },
    orderBy: [{ nameKey: "asc" }, { id: "asc" }],
    include: { _count: { select: { members: true } } },
  });
  return teams.map((team) => ({
    id: team.id,
    name: team.name,
    description: team.description,
    disabled: Boolean(team.disabledAt),
    memberCount: team._count.members,
    version: team.version,
  }));
}

export async function getTeamDetail(
  actor: Actor,
  teamId: string,
): Promise<TeamDetail> {
  authorize(actor, "team.manage");
  const team = await db.team.findFirst({
    where: { id: teamId, organizationId: actor.organizationId },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              displayUsername: true,
              role: true,
              status: true,
            },
          },
        },
      },
    },
  });
  if (!team) throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);

  const members = team.members
    .map(({ user }) => ({
      userId: user.id,
      name: user.name,
      matricula: user.displayUsername,
      role: user.role,
      status: user.status,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  // Elegíveis: ativos ou pendentes, não convidados, da organização e fora da equipe (R1).
  const candidates = await db.user.findMany({
    where: {
      organizationId: actor.organizationId,
      status: { in: ["ACTIVE", "PENDING"] },
      role: { not: "GUEST" },
      id: { notIn: members.map((member) => member.userId) },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, displayUsername: true },
  });

  return {
    id: team.id,
    name: team.name,
    description: team.description,
    disabled: Boolean(team.disabledAt),
    memberCount: members.length,
    version: team.version,
    members,
    candidates: candidates.map((user) => ({
      id: user.id,
      name: user.name,
      matricula: user.displayUsername,
    })),
  };
}

/** Equipes ativas para o seletor de compartilhamento (D11). */
export async function listActiveTeamsForSharing(
  actor: Actor,
): Promise<{ id: string; name: string; memberCount: number }[]> {
  authorize(actor, "org.directory");
  const teams = await db.team.findMany({
    where: { organizationId: actor.organizationId, disabledAt: null },
    orderBy: [{ nameKey: "asc" }, { id: "asc" }],
    select: { id: true, name: true, _count: { select: { members: true } } },
  });
  return teams.map((team) => ({
    id: team.id,
    name: team.name,
    memberCount: team._count.members,
  }));
}

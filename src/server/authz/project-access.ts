import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { resolveProjectPermission, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

/** Equipe ativa, da organização do ator, da qual ele é integrante. */
function activeTeamOf(actor: Actor): Prisma.TeamWhereInput {
  return {
    organizationId: actor.organizationId,
    disabledAt: null,
    members: { some: { userId: actor.id } },
  };
}

/**
 * Filtro dos projetos que o ator pode ver (R5). Calculado a cada requisição, sem cache (R4): revogar,
 * sair da equipe, desativar a equipe ou o usuário cortam o acesso na consulta seguinte.
 * Toda leitura de projeto passa por aqui ou por getProjectAccess.
 */
export function visibleProjectsWhere(actor: Actor): Prisma.ProjectWhereInput {
  if (actor.status !== "ACTIVE") return { id: { in: [] } };
  const base: Prisma.ProjectWhereInput = {
    organizationId: actor.organizationId,
  };
  if (actor.role === "MASTER" || actor.role === "ADMIN") return base;
  const access: Prisma.ProjectWhereInput[] = [
    { managerId: actor.id },
    { shares: { some: { status: "ACTIVE", userId: actor.id } } },
  ];
  // Convidado não recebe acesso por equipe (D4).
  if (actor.role !== "GUEST")
    access.push({
      shares: { some: { status: "ACTIVE", team: activeTeamOf(actor) } },
    });
  return { ...base, OR: access };
}

/**
 * Projeto visível com a permissão efetiva do ator. Sem acesso ou inexistente: a mesma NOT_FOUND, sem
 * revelar se o projeto existe (AC-02). `project.shares` traz só as concessões do próprio ator.
 */
export async function getProjectAccess(actor: Actor, projectId: string) {
  const project = await db.project.findFirst({
    where: { AND: [{ id: projectId }, visibleProjectsWhere(actor)] },
    include: {
      shares: {
        where: {
          status: "ACTIVE",
          OR: [{ userId: actor.id }, { team: activeTeamOf(actor) }],
        },
        select: { level: true, finance: true, teamId: true },
      },
    },
  });
  const permission = project
    ? resolveProjectPermission({
        role: actor.role,
        isManager: project.managerId === actor.id,
        grants: project.shares.map((share) => ({
          level: share.level,
          finance: share.finance,
          viaTeam: share.teamId !== null,
        })),
      })
    : null;
  if (!project || !permission)
    throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  return { project, permission };
}

/**
 * Usuários ativos com acesso ao projeto (D4): a mesma regra de visibleProjectsWhere, vista do lado do
 * usuário. O teste de integração confere que as duas concordam.
 */
export function projectMembersWhere(project: {
  id: string;
  organizationId: string;
  managerId: string;
}): Prisma.UserWhereInput {
  return {
    organizationId: project.organizationId,
    status: "ACTIVE",
    OR: [
      { role: { in: ["MASTER", "ADMIN"] } },
      { id: project.managerId },
      { projectShares: { some: { projectId: project.id, status: "ACTIVE" } } },
      {
        role: { not: "GUEST" },
        teamMemberships: {
          some: {
            team: {
              organizationId: project.organizationId,
              disabledAt: null,
              shares: { some: { projectId: project.id, status: "ACTIVE" } },
            },
          },
        },
      },
    ],
  };
}

import { describe, expect, it } from "vitest";
import {
  getProjectAccess,
  visibleProjectsWhere,
} from "@/server/authz/project-access";
import type { Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { NOT_FOUND_MESSAGE } from "@/server/errors";
import type { Role } from "@/lib/roles";
import {
  addMember,
  createOrganization,
  createProject,
  createSpace,
  createTeam,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const asActor = (user: {
  id: string;
  role: Role;
  status: Actor["status"];
  organizationId: string;
}): Actor => ({
  id: user.id,
  role: user.role,
  status: user.status,
  organizationId: user.organizationId,
});

/** Organização com gestor, equipe compartilhada em Ver e pessoas com e sem acesso. */
async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const make = (role: Role) => createUser({ organizationId, role });
  const [master, admin, manager, teammate, stranger, guest] = await Promise.all(
    [
      make("MASTER"),
      make("ADMIN"),
      make("MEMBER"),
      make("MEMBER"),
      make("MEMBER"),
      make("GUEST"),
    ],
  );
  const space = await createSpace({ organizationId, createdById: admin.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
  });
  const team = await createTeam({ organizationId, createdById: admin.id });
  await addMember({
    organizationId,
    teamId: team.id,
    userId: teammate.id,
    addedById: admin.id,
  });
  await shareWith({
    organizationId,
    projectId: project.id,
    createdById: manager.id,
    teamId: team.id,
    level: "VIEW",
  });
  return {
    org,
    space,
    project,
    team,
    master,
    admin,
    manager,
    teammate,
    stranger,
    guest,
  };
}

async function visibleIds(actor: Actor): Promise<string[]> {
  const rows = await db.project.findMany({
    where: visibleProjectsWhere(actor),
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

async function expectHidden(actor: Actor, projectId: string) {
  expect(await visibleIds(actor)).not.toContain(projectId);
  await expect(getProjectAccess(actor, projectId)).rejects.toMatchObject({
    code: "NOT_FOUND",
    message: NOT_FOUND_MESSAGE,
  });
}

async function expectPermission(
  actor: Actor,
  projectId: string,
  permission: { level: string; finance: boolean },
) {
  expect(await visibleIds(actor)).toContain(projectId);
  const access = await getProjectAccess(actor, projectId);
  expect(access.permission).toEqual(permission);
  expect(access.project.id).toBe(projectId);
}

describe("escopo de leitura de projetos (R5, AC-02)", () => {
  it("master e adm veem tudo com Administrar e Financeiro", async () => {
    const w = await world();
    for (const user of [w.master, w.admin])
      await expectPermission(asActor(user), w.project.id, {
        level: "ADMIN",
        finance: true,
      });
  });

  it("o gestor vê com Administrar e Financeiro", async () => {
    const w = await world();
    await expectPermission(asActor(w.manager), w.project.id, {
      level: "ADMIN",
      finance: true,
    });
  });

  it("o integrante da equipe vê com o nível da equipe", async () => {
    const w = await world();
    await expectPermission(asActor(w.teammate), w.project.id, {
      level: "VIEW",
      finance: false,
    });
  });

  it("quem não recebeu acesso não vê o projeto", async () => {
    const w = await world();
    await expectHidden(asActor(w.stranger), w.project.id);
  });

  it("compartilhamento individual revogado não dá acesso", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.org.id,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.stranger.id,
      level: "EDIT",
      revoked: true,
    });
    await expectHidden(asActor(w.stranger), w.project.id);
  });

  it("revogar corta o acesso na consulta seguinte", async () => {
    const w = await world();
    const share = await shareWith({
      organizationId: w.org.id,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.stranger.id,
      level: "EDIT",
    });
    await expectPermission(asActor(w.stranger), w.project.id, {
      level: "EDIT",
      finance: false,
    });
    await db.projectShare.update({
      where: { id: share.id },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    await expectHidden(asActor(w.stranger), w.project.id);
  });

  it("sair da equipe corta o acesso na consulta seguinte", async () => {
    const w = await world();
    await db.teamMember.deleteMany({
      where: { teamId: w.team.id, userId: w.teammate.id },
    });
    await expectHidden(asActor(w.teammate), w.project.id);
  });

  it("equipe desativada não dá acesso; reativada, volta a dar (D8)", async () => {
    const w = await world();
    await db.team.update({
      where: { id: w.team.id },
      data: { disabledAt: new Date() },
    });
    await expectHidden(asActor(w.teammate), w.project.id);
    await db.team.update({
      where: { id: w.team.id },
      data: { disabledAt: null },
    });
    await expectPermission(asActor(w.teammate), w.project.id, {
      level: "VIEW",
      finance: false,
    });
  });

  it.each(["DISABLED", "PENDING"] as const)(
    "usuário %s não vê nada, nem como gestor ou master",
    async (status) => {
      const w = await world();
      for (const user of [w.manager, w.teammate, w.master])
        await expectHidden({ ...asActor(user), status }, w.project.id);
    },
  );

  it("convidado com compartilhamento individual Administrar fica em Comentar (D4)", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.org.id,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.guest.id,
      level: "ADMIN",
      finance: true,
    });
    await expectPermission(asActor(w.guest), w.project.id, {
      level: "COMMENT",
      finance: false,
    });
  });

  it("convidado numa equipe compartilhada não ganha acesso por ela (D4)", async () => {
    const w = await world();
    await addMember({
      organizationId: w.org.id,
      teamId: w.team.id,
      userId: w.guest.id,
      addedById: w.admin.id,
    });
    await expectHidden(asActor(w.guest), w.project.id);
  });

  it("vale o maior nível entre equipe e compartilhamento individual", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.org.id,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.teammate.id,
      level: "EDIT",
    });
    await expectPermission(asActor(w.teammate), w.project.id, {
      level: "EDIT",
      finance: false,
    });
  });

  it("concessões de outras pessoas não contam para o ator", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.org.id,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.stranger.id,
      level: "ADMIN",
      finance: true,
    });
    await expectPermission(asActor(w.teammate), w.project.id, {
      level: "VIEW",
      finance: false,
    });
  });

  it.each([
    ["desativada", { disabled: true, revoked: false }],
    ["com compartilhamento revogado", { disabled: false, revoked: true }],
  ] as const)(
    "equipe %s com Administrar não soma ao nível individual",
    async (_label, { disabled, revoked }) => {
      const w = await world();
      await shareWith({
        organizationId: w.org.id,
        projectId: w.project.id,
        createdById: w.manager.id,
        userId: w.stranger.id,
        level: "VIEW",
      });
      const team = await createTeam({
        organizationId: w.org.id,
        createdById: w.admin.id,
        disabled,
      });
      await addMember({
        organizationId: w.org.id,
        teamId: team.id,
        userId: w.stranger.id,
        addedById: w.admin.id,
      });
      await shareWith({
        organizationId: w.org.id,
        projectId: w.project.id,
        createdById: w.manager.id,
        teamId: team.id,
        level: "ADMIN",
        finance: true,
        revoked,
      });
      await expectPermission(asActor(w.stranger), w.project.id, {
        level: "VIEW",
        finance: false,
      });
    },
  );

  it("gestor rebaixado a convidado vê só com Comentar (D4)", async () => {
    const w = await world();
    await db.user.update({
      where: { id: w.manager.id },
      data: { role: "GUEST" },
    });
    await expectPermission(
      { ...asActor(w.manager), role: "GUEST" },
      w.project.id,
      { level: "COMMENT", finance: false },
    );
  });

  it("vínculo com equipe de outra organização não dá acesso", async () => {
    const w = await world();
    const other = await createOrganization("Outra");
    const otherAdmin = await createUser({
      organizationId: other.id,
      role: "ADMIN",
    });
    const foreignTeam = await createTeam({
      organizationId: other.id,
      createdById: otherAdmin.id,
    });
    // Dados inconsistentes de propósito: equipe de outra organização compartilhada aqui.
    await addMember({
      organizationId: other.id,
      teamId: foreignTeam.id,
      userId: w.stranger.id,
      addedById: otherAdmin.id,
    });
    await shareWith({
      organizationId: w.org.id,
      projectId: w.project.id,
      createdById: w.manager.id,
      teamId: foreignTeam.id,
      level: "EDIT",
    });
    await expectHidden(asActor(w.stranger), w.project.id);
  });

  it("projeto arquivado continua visível para quem tem acesso", async () => {
    const w = await world();
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    await expectPermission(asActor(w.teammate), w.project.id, {
      level: "VIEW",
      finance: false,
    });
  });

  it("master de outra organização não vê o projeto", async () => {
    const w = await world();
    const other = await createOrganization("Outra");
    const outsider = await createUser({
      organizationId: other.id,
      role: "MASTER",
    });
    await expectHidden(asActor(outsider), w.project.id);
  });

  it("id inexistente devolve o mesmo NOT_FOUND de projeto sem acesso", async () => {
    const w = await world();
    await expectHidden(asActor(w.master), "id-que-nao-existe");
  });

  it("a lista do integrante só traz os projetos a que ele tem acesso", async () => {
    const w = await world();
    const own = await createProject({
      organizationId: w.org.id,
      spaceId: w.space.id,
      managerId: w.teammate.id,
    });
    await createProject({
      organizationId: w.org.id,
      spaceId: w.space.id,
      managerId: w.stranger.id,
    });
    expect((await visibleIds(asActor(w.teammate))).sort()).toEqual(
      [w.project.id, own.id].sort(),
    );
    expect(await visibleIds(asActor(w.master))).toHaveLength(3);
  });
});

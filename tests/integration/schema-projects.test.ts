import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createOrganization, createUser } from "./helpers/fixtures";

async function base() {
  const org = await createOrganization();
  const user = await createUser({ organizationId: org.id, role: "MEMBER" });
  const space = await db.space.create({
    data: {
      organizationId: org.id,
      name: "Obras",
      nameKey: "obras",
      createdById: user.id,
    },
  });
  const project = await db.project.create({
    data: {
      organizationId: org.id,
      spaceId: space.id,
      name: "P1",
      managerId: user.id,
      createdById: user.id,
    },
  });
  const team = await db.team.create({
    data: {
      organizationId: org.id,
      name: "Eng",
      nameKey: "eng",
      createdById: user.id,
    },
  });
  return { org, user, space, project, team };
}

describe("restrições do schema de projetos", () => {
  it("usa os padrões de situação, prioridade e versão", async () => {
    const { project } = await base();
    expect(project).toMatchObject({
      status: "PLANNED",
      priority: "MEDIUM",
      version: 1,
      archivedAt: null,
      folderId: null,
    });
  });

  it("recusa término anterior ao início, mas aceita datas iguais", async () => {
    const { org, user, space } = await base();
    const data = {
      organizationId: org.id,
      spaceId: space.id,
      managerId: user.id,
      createdById: user.id,
    };
    await expect(
      db.project.create({
        data: {
          ...data,
          name: "P2",
          plannedStart: new Date("2026-12-10"),
          plannedEnd: new Date("2026-12-01"),
        },
      }),
    ).rejects.toThrow(/project_planned_dates/);
    await expect(
      db.project.create({
        data: {
          ...data,
          name: "P3",
          plannedStart: new Date("2026-12-10"),
          plannedEnd: new Date("2026-12-10"),
        },
      }),
    ).resolves.toMatchObject({ name: "P3" });
  });

  it("exige exatamente um alvo no compartilhamento", async () => {
    const { org, user, project, team } = await base();
    const data = {
      organizationId: org.id,
      projectId: project.id,
      level: "VIEW" as const,
      createdById: user.id,
    };
    await expect(db.projectShare.create({ data })).rejects.toThrow(
      /project_share_one_target/,
    );
    await expect(
      db.projectShare.create({
        data: { ...data, userId: user.id, teamId: team.id },
      }),
    ).rejects.toThrow(/project_share_one_target/);
  });

  it("permite um só compartilhamento ativo por pessoa, mas vários revogados", async () => {
    const { org, user, project } = await base();
    const data = {
      organizationId: org.id,
      projectId: project.id,
      userId: user.id,
      level: "VIEW" as const,
      createdById: user.id,
    };
    await db.projectShare.create({ data: { ...data, status: "REVOKED" } });
    await db.projectShare.create({ data: { ...data, status: "REVOKED" } });
    const active = await db.projectShare.create({ data });
    expect(active).toMatchObject({ status: "ACTIVE", finance: false });
    await expect(db.projectShare.create({ data })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("permite um só compartilhamento ativo por equipe", async () => {
    const { org, user, project, team } = await base();
    const data = {
      organizationId: org.id,
      projectId: project.id,
      teamId: team.id,
      level: "EDIT" as const,
      createdById: user.id,
    };
    await db.projectShare.create({ data });
    await expect(db.projectShare.create({ data })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("nome de equipe e de espaço é único por organização (nameKey)", async () => {
    const { org, user } = await base();
    await expect(
      db.team.create({
        data: {
          organizationId: org.id,
          name: "ENG",
          nameKey: "eng",
          createdById: user.id,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    await expect(
      db.space.create({
        data: {
          organizationId: org.id,
          name: "OBRAS",
          nameKey: "obras",
          createdById: user.id,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    const other = await createOrganization("Outra");
    const otherUser = await createUser({
      organizationId: other.id,
      role: "MEMBER",
    });
    await expect(
      db.team.create({
        data: {
          organizationId: other.id,
          name: "Eng",
          nameKey: "eng",
          createdById: otherUser.id,
        },
      }),
    ).resolves.toMatchObject({ name: "Eng" });
  });

  it("nome de pasta é único por espaço", async () => {
    const { org, user, space } = await base();
    const data = {
      organizationId: org.id,
      spaceId: space.id,
      name: "Fase 1",
      nameKey: "fase 1",
      createdById: user.id,
    };
    await db.projectFolder.create({ data });
    await expect(db.projectFolder.create({ data })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("não deixa a mesma pessoa duas vezes na equipe", async () => {
    const { org, user, team } = await base();
    const data = {
      organizationId: org.id,
      teamId: team.id,
      userId: user.id,
      addedById: user.id,
    };
    await db.teamMember.create({ data });
    await expect(db.teamMember.create({ data })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("não apaga projeto em cascata ao tentar remover o espaço", async () => {
    const { space, project } = await base();
    await expect(
      db.space.delete({ where: { id: space.id } }),
    ).rejects.toMatchObject({ code: "P2003" });
    await expect(
      db.project.findUnique({ where: { id: project.id } }),
    ).resolves.toMatchObject({ id: project.id });
  });

  it("aceita vários compartilhamentos ativos com alvos diferentes no mesmo projeto", async () => {
    const { org, user, project, team } = await base();
    const other = await createUser({ organizationId: org.id, role: "MEMBER" });
    const otherTeam = await db.team.create({
      data: {
        organizationId: org.id,
        name: "Obras",
        nameKey: "obras",
        createdById: user.id,
      },
    });
    const data = {
      organizationId: org.id,
      projectId: project.id,
      level: "VIEW" as const,
      createdById: user.id,
    };
    await db.projectShare.create({ data: { ...data, userId: user.id } });
    await db.projectShare.create({ data: { ...data, userId: other.id } });
    await db.projectShare.create({ data: { ...data, teamId: team.id } });
    await db.projectShare.create({ data: { ...data, teamId: otherTeam.id } });
    await expect(
      db.projectShare.count({
        where: { projectId: project.id, status: "ACTIVE" },
      }),
    ).resolves.toBe(4);
  });
});

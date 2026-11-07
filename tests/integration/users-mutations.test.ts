import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { hashToken } from "@/lib/tokens";
import {
  createUser as createUserService,
  disableUser,
  enableUser,
  updateUser,
} from "@/server/users/mutations";
import {
  createOrganization,
  createSession,
  createUser,
} from "./helpers/fixtures";

async function setup() {
  const org = await createOrganization();
  const master = await createUser({
    organizationId: org.id,
    role: "MASTER",
    name: "Maria Master",
  });
  const admin = await createUser({
    organizationId: org.id,
    role: "ADMIN",
    name: "Ana Admin",
  });
  const member = await createUser({
    organizationId: org.id,
    role: "MEMBER",
    name: "Beto Integrante",
    password: "senha-forte-123",
  });
  return { org, master, admin, member };
}

describe("createUser", () => {
  it("cria usuário pendente, link de convite e auditoria", async () => {
    const { admin } = await setup();
    const result = await createUserService(admin, {
      matricula: "ab-77",
      name: "Caio",
      role: "MEMBER",
      contactEmail: null,
    });
    const user = await db.user.findUniqueOrThrow({
      where: { id: result.user.id },
    });
    expect(user).toMatchObject({
      username: "ab-77",
      displayUsername: "AB-77",
      email: "ab-77@usuarios.invalid",
      status: "PENDING",
      createdById: admin.id,
    });
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(result.link.token) },
    });
    expect(link).toMatchObject({
      purpose: "INVITE",
      status: "PENDING",
      createdById: admin.id,
    });
    expect(
      await db.auditLog.count({
        where: { entityId: user.id, action: "user.create" },
      }),
    ).toBe(1);
  });

  it("recusa matrícula duplicada sem diferenciar maiúsculas", async () => {
    const { admin } = await setup();
    await createUserService(admin, {
      matricula: "AB77",
      name: "Caio",
      role: "MEMBER",
      contactEmail: null,
    });
    await expect(
      createUserService(admin, {
        matricula: "ab77",
        name: "Outro",
        role: "GUEST",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({
      code: "DUPLICATE",
      details: { field: "matricula" },
    });
  });

  it("adm não cria adm; integrante não cria ninguém", async () => {
    const { admin, member } = await setup();
    await expect(
      createUserService(admin, {
        matricula: "x001",
        name: "X",
        role: "ADMIN",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createUserService(member, {
        matricula: "x002",
        name: "X",
        role: "GUEST",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(
      await db.user.count({ where: { username: { in: ["x001", "x002"] } } }),
    ).toBe(0);
  });

  it("master cria adm", async () => {
    const { master } = await setup();
    const result = await createUserService(master, {
      matricula: "adm2",
      name: "Novo Adm",
      role: "ADMIN",
      contactEmail: "adm@eletra.com.br",
    });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: result.user.id } })).role,
    ).toBe("ADMIN");
  });
});

describe("updateUser", () => {
  it("atualiza com a versão correta, incrementa a versão e audita antes/depois", async () => {
    const { admin, member } = await setup();
    await updateUser(admin, {
      userId: member.id,
      version: 1,
      name: "Beto Silva",
      role: "GUEST",
      contactEmail: null,
    });
    const updated = await db.user.findUniqueOrThrow({
      where: { id: member.id },
    });
    expect(updated).toMatchObject({
      name: "Beto Silva",
      role: "GUEST",
      version: 2,
    });
    const log = await db.auditLog.findFirstOrThrow({
      where: { entityId: member.id, action: "user.update" },
    });
    expect(log.before).toMatchObject({
      name: "Beto Integrante",
      role: "MEMBER",
    });
    expect(log.after).toMatchObject({ name: "Beto Silva", role: "GUEST" });
  });

  it("versão desatualizada gera conflito com o autor da última alteração", async () => {
    const { admin, master, member } = await setup();
    await updateUser(master, {
      userId: member.id,
      version: 1,
      name: "Pelo Master",
      role: "MEMBER",
      contactEmail: null,
    });
    await expect(
      updateUser(admin, {
        userId: member.id,
        version: 1,
        name: "Pelo Admin",
        role: "MEMBER",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      details: { conflict: { by: "Maria Master" } },
    });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).name,
    ).toBe("Pelo Master");
  });

  it("adm não promove integrante a adm nem edita o master", async () => {
    const { admin, master, member } = await setup();
    await expect(
      updateUser(admin, {
        userId: member.id,
        version: 1,
        name: "B",
        role: "ADMIN",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      updateUser(admin, {
        userId: master.id,
        version: 1,
        name: "M",
        role: "ADMIN",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("usuário de outra organização não é encontrado", async () => {
    const { admin } = await setup();
    const other = await createOrganization("Outra");
    const stranger = await createUser({
      organizationId: other.id,
      role: "MEMBER",
    });
    await expect(
      updateUser(admin, {
        userId: stranger.id,
        version: 1,
        name: "X",
        role: "MEMBER",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("disableUser / enableUser", () => {
  it("desativa, encerra sessões, revoga links pendentes e preserva o nome", async () => {
    const { admin, member } = await setup();
    await createSession(member.id);
    await db.accessLink.create({
      data: {
        userId: member.id,
        purpose: "PASSWORD_RESET",
        tokenHash: "h1",
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    await disableUser(admin, { userId: member.id, version: 1 });
    const user = await db.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(user).toMatchObject({
      status: "DISABLED",
      name: "Beto Integrante",
      version: 2,
    });
    expect(user.disabledAt).not.toBeNull();
    expect(await db.session.count({ where: { userId: member.id } })).toBe(0);
    expect(
      (await db.accessLink.findUniqueOrThrow({ where: { tokenHash: "h1" } }))
        .status,
    ).toBe("REVOKED");
  });

  it("ninguém desativa o master nem a si mesmo", async () => {
    const { admin, master } = await setup();
    await expect(
      disableUser(admin, { userId: master.id, version: 1 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      disableUser(master, { userId: master.id, version: 1 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      disableUser(admin, { userId: admin.id, version: 1 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("reativa como ativo quem tem senha e como pendente quem não tem", async () => {
    const { org, admin, member } = await setup();
    const noPassword = await createUser({
      organizationId: org.id,
      role: "GUEST",
    });
    await disableUser(admin, { userId: member.id, version: 1 });
    await disableUser(admin, { userId: noPassword.id, version: 1 });
    await enableUser(admin, { userId: member.id, version: 2 });
    await enableUser(admin, { userId: noPassword.id, version: 2 });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).status,
    ).toBe("ACTIVE");
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: noPassword.id } }))
        .status,
    ).toBe("PENDING");
  });

  it("reativar usuário ativo é estado inválido", async () => {
    const { admin, member } = await setup();
    await expect(
      enableUser(admin, { userId: member.id, version: 1 }),
    ).rejects.toMatchObject({ code: "INVALID_STATE" });
  });
});

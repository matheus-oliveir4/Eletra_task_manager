import { afterEach, describe, expect, it, vi } from "vitest";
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

describe("versão adiantada em relação à lida na autorização", () => {
  it("updateUser: conflito sem escrita nem auditoria", async () => {
    const { admin, member } = await setup();
    await expect(
      updateUser(admin, {
        userId: member.id,
        version: 2,
        name: "Intruso",
        role: "GUEST",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const after = await db.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(after).toMatchObject({
      name: "Beto Integrante",
      role: "MEMBER",
      version: 1,
    });
    expect(
      await db.auditLog.count({
        where: { entityId: member.id, action: "user.update" },
      }),
    ).toBe(0);
  });

  it("disableUser: conflito preserva sessões e links pendentes", async () => {
    const { admin, member } = await setup();
    await createSession(member.id);
    await db.accessLink.create({
      data: {
        userId: member.id,
        purpose: "PASSWORD_RESET",
        tokenHash: "h-stale",
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    await expect(
      disableUser(admin, { userId: member.id, version: 2 }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).status,
    ).toBe("ACTIVE");
    expect(await db.session.count({ where: { userId: member.id } })).toBe(1);
    expect(
      (
        await db.accessLink.findUniqueOrThrow({
          where: { tokenHash: "h-stale" },
        })
      ).status,
    ).toBe("PENDING");
    expect(
      await db.auditLog.count({
        where: { entityId: member.id, action: "user.disable" },
      }),
    ).toBe(0);
  });

  it("enableUser: conflito sem escrita", async () => {
    const { org, admin } = await setup();
    const disabled = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      status: "DISABLED",
    });
    await expect(
      enableUser(admin, { userId: disabled.id, version: 2 }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: disabled.id } })).status,
    ).toBe("DISABLED");
  });
});

describe("matriz de permissões em usuários", () => {
  it("adm não atualiza, desativa nem reativa outro adm", async () => {
    const { org, admin } = await setup();
    const otherAdmin = await createUser({
      organizationId: org.id,
      role: "ADMIN",
    });
    const disabledAdmin = await createUser({
      organizationId: org.id,
      role: "ADMIN",
      status: "DISABLED",
    });
    await expect(
      updateUser(admin, {
        userId: otherAdmin.id,
        version: 1,
        name: "X",
        role: "ADMIN",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      disableUser(admin, { userId: otherAdmin.id, version: 1 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      enableUser(admin, { userId: disabledAdmin.id, version: 1 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("master promove integrante a adm e rebaixa adm a convidado", async () => {
    const { admin, master, member } = await setup();
    await updateUser(master, {
      userId: member.id,
      version: 1,
      name: member.name,
      role: "ADMIN",
      contactEmail: null,
    });
    await updateUser(master, {
      userId: admin.id,
      version: 1,
      name: admin.name,
      role: "GUEST",
      contactEmail: null,
    });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).role,
    ).toBe("ADMIN");
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: admin.id } })).role,
    ).toBe("GUEST");
  });

  it("atualização proibida não grava nem audita", async () => {
    const { admin, member } = await setup();
    await expect(
      updateUser(admin, {
        userId: member.id,
        version: 1,
        name: "Hack",
        role: "ADMIN",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(
      await db.user.findUniqueOrThrow({ where: { id: member.id } }),
    ).toMatchObject({
      name: "Beto Integrante",
      role: "MEMBER",
      version: 1,
    });
    expect(
      await db.auditLog.count({
        where: { entityId: member.id, action: "user.update" },
      }),
    ).toBe(0);
  });

  it("usuário de outra organização não é encontrado ao desativar/reativar", async () => {
    const { admin } = await setup();
    const other = await createOrganization("Outra");
    const stranger = await createUser({
      organizationId: other.id,
      role: "MEMBER",
    });
    const strangerOff = await createUser({
      organizationId: other.id,
      role: "MEMBER",
      status: "DISABLED",
    });
    await expect(
      disableUser(admin, { userId: stranger.id, version: 1 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      enableUser(admin, { userId: strangerOff.id, version: 1 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("disableUser e enableUser: detalhes", () => {
  it("versão desatualizada gera conflito e mantém sessões e links", async () => {
    const { admin, master, member } = await setup();
    await createSession(member.id);
    await db.accessLink.create({
      data: {
        userId: member.id,
        purpose: "PASSWORD_RESET",
        tokenHash: "h-old",
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    await updateUser(master, {
      userId: member.id,
      version: 1,
      name: "Pelo Master",
      role: "MEMBER",
      contactEmail: null,
    });
    await expect(
      disableUser(admin, { userId: member.id, version: 1 }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await db.session.count({ where: { userId: member.id } })).toBe(1);
    expect(
      (await db.accessLink.findUniqueOrThrow({ where: { tokenHash: "h-old" } }))
        .status,
    ).toBe("PENDING");
  });

  it("desativar usuário já desativado é estado inválido", async () => {
    const { org, admin } = await setup();
    const disabled = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      status: "DISABLED",
    });
    await expect(
      disableUser(admin, { userId: disabled.id, version: 1 }),
    ).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });

  it("revoga só links pendentes do alvo e não toca em outro usuário", async () => {
    const { org, admin, member } = await setup();
    const other = await createUser({ organizationId: org.id, role: "MEMBER" });
    const future = new Date(Date.now() + 3_600_000);
    await db.accessLink.create({
      data: {
        userId: member.id,
        purpose: "INVITE",
        tokenHash: "h-acc",
        status: "ACCEPTED",
        expiresAt: future,
      },
    });
    await db.accessLink.create({
      data: {
        userId: other.id,
        purpose: "PASSWORD_RESET",
        tokenHash: "h-other",
        expiresAt: future,
      },
    });
    await createSession(other.id);
    await disableUser(admin, { userId: member.id, version: 1 });
    expect(
      (await db.accessLink.findUniqueOrThrow({ where: { tokenHash: "h-acc" } }))
        .status,
    ).toBe("ACCEPTED");
    expect(
      (
        await db.accessLink.findUniqueOrThrow({
          where: { tokenHash: "h-other" },
        })
      ).status,
    ).toBe("PENDING");
    expect(await db.session.count({ where: { userId: other.id } })).toBe(1);
  });

  it("audita disable e enable com status antes/depois e limpa disabledAt", async () => {
    const { admin, member } = await setup();
    await disableUser(admin, { userId: member.id, version: 1 });
    await enableUser(admin, { userId: member.id, version: 2 });
    const off = await db.auditLog.findFirstOrThrow({
      where: { entityId: member.id, action: "user.disable" },
    });
    expect(off.before).toMatchObject({ status: "ACTIVE" });
    expect(off.after).toMatchObject({ status: "DISABLED" });
    const on = await db.auditLog.findFirstOrThrow({
      where: { entityId: member.id, action: "user.enable" },
    });
    expect(on.before).toMatchObject({ status: "DISABLED" });
    expect(on.after).toMatchObject({ status: "ACTIVE" });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } }))
        .disabledAt,
    ).toBeNull();
  });
});

describe("createUser: auditoria do convite", () => {
  it("grava accessLink.issue e nenhum log contém o token", async () => {
    const { admin } = await setup();
    const result = await createUserService(admin, {
      matricula: "zz-01",
      name: "Zé",
      role: "MEMBER",
      contactEmail: null,
    });
    expect(
      await db.auditLog.count({ where: { action: "accessLink.issue" } }),
    ).toBe(1);
    expect(JSON.stringify(await db.auditLog.findMany())).not.toContain(
      result.link.token,
    );
  });
});

describe("corrida entre a leitura de autorização e a transação", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function promoteMidway(memberId: string) {
    const original = db.$transaction.bind(db) as (
      ...args: unknown[]
    ) => unknown;
    return vi.spyOn(db, "$transaction").mockImplementationOnce(((
      ...args: unknown[]
    ) =>
      db.user
        .update({
          where: { id: memberId },
          data: { role: "ADMIN", version: { increment: 1 } },
        })
        .then(() => original(...args))) as unknown as typeof db.$transaction);
  }

  it("updateUser: promoção concorrente não deixa adm alterar adm", async () => {
    const { admin, member } = await setup();
    promoteMidway(member.id);
    await expect(
      updateUser(admin, {
        userId: member.id,
        version: 2,
        name: "Alterado pelo adm",
        role: "MEMBER",
        contactEmail: null,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const after = await db.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(after.name).toBe("Beto Integrante");
  });

  it("disableUser: promoção concorrente não deixa adm desativar adm", async () => {
    const { admin, member } = await setup();
    promoteMidway(member.id);
    await expect(
      disableUser(admin, { userId: member.id, version: 2 }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    const after = await db.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(after.status).toBe("ACTIVE");
  });
});

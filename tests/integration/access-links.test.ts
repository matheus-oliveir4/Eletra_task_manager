import { afterEach, describe, expect, it, vi } from "vitest";
import { auth } from "@/server/auth/auth";
import { db } from "@/server/db";
import { hashToken } from "@/lib/tokens";
import {
  consumeAccessLink,
  getAccessLinkForToken,
  issueAccessLink,
  revokeAccessLink,
} from "@/server/users/access-links";
import {
  createUser as createUserService,
  disableUser,
  enableUser,
} from "@/server/users/mutations";
import {
  createOrganization,
  createSession,
  createUser,
} from "./helpers/fixtures";

async function setup() {
  const org = await createOrganization();
  const admin = await createUser({
    organizationId: org.id,
    role: "ADMIN",
    name: "Ana Admin",
  });
  const created = await createUserService(admin, {
    matricula: "c100",
    name: "Caio Novo",
    role: "MEMBER",
    contactEmail: null,
  });
  return { org, admin, created };
}

describe("convite", () => {
  it("mostra dados públicos mínimos do link válido", async () => {
    const { created } = await setup();
    const view = await getAccessLinkForToken(created.link.token, "INVITE");
    expect(view).toEqual({ name: "Caio Novo", matricula: "C100" });
    expect(
      await getAccessLinkForToken(created.link.token, "PASSWORD_RESET"),
    ).toBeNull();
    expect(
      await getAccessLinkForToken("token-inexistente", "INVITE"),
    ).toBeNull();
  });

  it("aceitar define a senha, ativa o usuário e permite login", async () => {
    const { created } = await setup();
    const result = await consumeAccessLink({
      token: created.link.token,
      purpose: "INVITE",
      password: "senha-nova-123",
    });
    expect(result.username).toBe("c100");
    const user = await db.user.findUniqueOrThrow({
      where: { id: created.user.id },
    });
    expect(user.status).toBe("ACTIVE");
    const response = await auth.api.signInUsername({
      body: { username: "C100", password: "senha-nova-123" },
      asResponse: true,
    });
    expect(response.status).toBe(200);
  });

  it("link é de uso único", async () => {
    const { created } = await setup();
    await consumeAccessLink({
      token: created.link.token,
      purpose: "INVITE",
      password: "senha-nova-123",
    });
    await expect(
      consumeAccessLink({
        token: created.link.token,
        purpose: "INVITE",
        password: "outra-senha-123",
      }),
    ).rejects.toMatchObject({ code: "INVALID_LINK" });
  });

  it("link expirado não funciona", async () => {
    const { created } = await setup();
    await db.accessLink.update({
      where: { tokenHash: hashToken(created.link.token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(
      await getAccessLinkForToken(created.link.token, "INVITE"),
    ).toBeNull();
    await expect(
      consumeAccessLink({
        token: created.link.token,
        purpose: "INVITE",
        password: "senha-nova-123",
      }),
    ).rejects.toMatchObject({ code: "INVALID_LINK" });
  });

  it("revogar invalida o link e é auditado", async () => {
    const { admin, created } = await setup();
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    await revokeAccessLink(admin, { linkId: link.id });
    expect(
      await getAccessLinkForToken(created.link.token, "INVITE"),
    ).toBeNull();
    expect(
      await db.auditLog.count({
        where: { entityId: link.id, action: "accessLink.revoke" },
      }),
    ).toBe(1);
    await expect(
      revokeAccessLink(admin, { linkId: link.id }),
    ).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("gerar um link novo revoga o pendente anterior", async () => {
    const { admin, created } = await setup();
    const second = await issueAccessLink(admin, { userId: created.user.id });
    expect(second.purpose).toBe("INVITE");
    expect(
      await getAccessLinkForToken(created.link.token, "INVITE"),
    ).toBeNull();
    expect(await getAccessLinkForToken(second.token, "INVITE")).not.toBeNull();
  });
});

describe("redefinição de senha", () => {
  it("usuário ativo recebe link de redefinição; usar encerra as sessões", async () => {
    const { org, admin } = await setup();
    const member = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "m200",
      password: "senha-antiga-1",
    });
    await createSession(member.id);
    const link = await issueAccessLink(admin, { userId: member.id });
    expect(link.purpose).toBe("PASSWORD_RESET");
    await consumeAccessLink({
      token: link.token,
      purpose: "PASSWORD_RESET",
      password: "senha-nova-456",
    });
    expect(await db.session.count({ where: { userId: member.id } })).toBe(0);
    const ok = await auth.api.signInUsername({
      body: { username: "m200", password: "senha-nova-456" },
      asResponse: true,
    });
    expect(ok.status).toBe(200);
    const old = await auth.api.signInUsername({
      body: { username: "m200", password: "senha-antiga-1" },
      asResponse: true,
    });
    expect(old.ok).toBe(false);
  });

  it("usuário desativado não recebe link", async () => {
    const { org, admin } = await setup();
    const disabled = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      status: "DISABLED",
    });
    await expect(
      issueAccessLink(admin, { userId: disabled.id }),
    ).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("adm não gera link para adm", async () => {
    const { org, admin } = await setup();
    const otherAdmin = await createUser({
      organizationId: org.id,
      role: "ADMIN",
    });
    await expect(
      issueAccessLink(admin, { userId: otherAdmin.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("auditoria não guarda token nem senha", async () => {
    const { created } = await setup();
    await consumeAccessLink({
      token: created.link.token,
      purpose: "INVITE",
      password: "senha-nova-123",
    });
    const logs = await db.auditLog.findMany();
    const serialized = JSON.stringify(logs);
    expect(serialized).not.toContain(created.link.token);
    expect(serialized).not.toContain("senha-nova-123");
  });
});

describe("corrida entre a leitura de autorização e a transação", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function promoteMidway(userId: string) {
    const original = db.$transaction.bind(db) as (
      ...args: unknown[]
    ) => unknown;
    return vi.spyOn(db, "$transaction").mockImplementationOnce(((
      ...args: unknown[]
    ) =>
      db.user
        .update({
          where: { id: userId },
          data: { role: "ADMIN", version: { increment: 1 } },
        })
        .then(() => original(...args))) as unknown as typeof db.$transaction);
  }

  it("issueAccessLink: promoção concorrente não deixa adm gerar link para adm", async () => {
    const { org, admin } = await setup();
    const member = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "m300",
    });
    promoteMidway(member.id);
    await expect(
      issueAccessLink(admin, { userId: member.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(await db.accessLink.count({ where: { userId: member.id } })).toBe(0);
  });

  it("revokeAccessLink: promoção concorrente não deixa adm revogar link de adm", async () => {
    const { admin, created } = await setup();
    promoteMidway(created.user.id);
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    await expect(
      revokeAccessLink(admin, { linkId: link.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const after = await db.accessLink.findUniqueOrThrow({
      where: { id: link.id },
    });
    expect(after.status).toBe("PENDING");
    expect(
      await db.auditLog.count({ where: { action: "accessLink.revoke" } }),
    ).toBe(0);
  });
});

describe("consumo, escopo e permissões", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function loginStatus(username: string, password: string) {
    const r = await auth.api.signInUsername({
      body: { username, password },
      asResponse: true,
    });
    return r.status;
  }

  it("dois consumos concorrentes do mesmo token: só um vence", async () => {
    const { created } = await setup();
    const results = await Promise.allSettled([
      consumeAccessLink({
        token: created.link.token,
        purpose: "INVITE",
        password: "senha-um-12345",
      }),
      consumeAccessLink({
        token: created.link.token,
        purpose: "INVITE",
        password: "senha-dois-12345",
      }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      code: "INVALID_LINK",
    });
    const statuses = [
      await loginStatus("c100", "senha-um-12345"),
      await loginStatus("c100", "senha-dois-12345"),
    ].sort();
    expect(statuses).toEqual([200, 401]);
  });

  it("consumir depois de desativar dá INVALID_LINK e mantém DISABLED", async () => {
    const { admin, created } = await setup();
    const user = await db.user.findUniqueOrThrow({
      where: { id: created.user.id },
    });
    await disableUser(admin, { userId: user.id, version: user.version });
    await expect(
      consumeAccessLink({
        token: created.link.token,
        purpose: "INVITE",
        password: "senha-nova-123",
      }),
    ).rejects.toMatchObject({ code: "INVALID_LINK" });
    const after = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.status).toBe("DISABLED");
  });

  it("consumir link revogado dá INVALID_LINK", async () => {
    const { admin, created } = await setup();
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    await revokeAccessLink(admin, { linkId: link.id });
    await expect(
      consumeAccessLink({
        token: created.link.token,
        purpose: "INVITE",
        password: "senha-nova-123",
      }),
    ).rejects.toMatchObject({ code: "INVALID_LINK" });
  });

  it("propósito errado dá INVALID_LINK e o link continua pendente", async () => {
    const { created } = await setup();
    await expect(
      consumeAccessLink({
        token: created.link.token,
        purpose: "PASSWORD_RESET",
        password: "senha-nova-123",
      }),
    ).rejects.toMatchObject({ code: "INVALID_LINK" });
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    expect(link.status).toBe("PENDING");
  });

  it("outra organização: gerar e revogar dão NOT_FOUND", async () => {
    const { admin } = await setup();
    const other = await createOrganization();
    const otherAdmin = await createUser({
      organizationId: other.id,
      role: "ADMIN",
    });
    const otherMember = await createUser({
      organizationId: other.id,
      role: "MEMBER",
      status: "PENDING",
    });
    await expect(
      issueAccessLink(admin, { userId: otherMember.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const created = await createUserService(otherAdmin, {
      matricula: "x900",
      name: "Xis",
      role: "MEMBER",
      contactEmail: null,
    });
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    await expect(
      revokeAccessLink(admin, { linkId: link.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("master gera redefinição para adm ativo", async () => {
    const { org } = await setup();
    const master = await createUser({ organizationId: org.id, role: "MASTER" });
    const otherAdmin = await createUser({
      organizationId: org.id,
      role: "ADMIN",
    });
    const link = await issueAccessLink(master, { userId: otherAdmin.id });
    expect(link.purpose).toBe("PASSWORD_RESET");
  });

  it("adm não revoga link pendente de adm", async () => {
    const { org, admin } = await setup();
    const master = await createUser({ organizationId: org.id, role: "MASTER" });
    const otherAdmin = await createUser({
      organizationId: org.id,
      role: "ADMIN",
    });
    await issueAccessLink(master, { userId: otherAdmin.id });
    const link = await db.accessLink.findFirstOrThrow({
      where: { userId: otherAdmin.id },
    });
    await expect(
      revokeAccessLink(admin, { linkId: link.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("integrante não gera nem revoga links", async () => {
    const { org, created } = await setup();
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    await expect(
      issueAccessLink(member, { userId: created.user.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      revokeAccessLink(member, { linkId: link.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("redefinição não altera a versão; aceite de convite incrementa em 1", async () => {
    const { org, admin, created } = await setup();
    const pending = await db.user.findUniqueOrThrow({
      where: { id: created.user.id },
    });
    await consumeAccessLink({
      token: created.link.token,
      purpose: "INVITE",
      password: "senha-nova-123",
    });
    const activated = await db.user.findUniqueOrThrow({
      where: { id: pending.id },
    });
    expect(activated.version).toBe(pending.version + 1);

    const member = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "m400",
    });
    const before = await db.user.findUniqueOrThrow({
      where: { id: member.id },
    });
    const link = await issueAccessLink(admin, { userId: member.id });
    await consumeAccessLink({
      token: link.token,
      purpose: "PASSWORD_RESET",
      password: "senha-nova-456",
    });
    const after = await db.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(after.version).toBe(before.version);
  });

  it("enableUser revoga link pendente que o usuário desativado ainda tinha", async () => {
    const { admin, created } = await setup();
    const user = await db.user.findUniqueOrThrow({
      where: { id: created.user.id },
    });
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    await db.user.update({
      where: { id: user.id },
      data: { status: "DISABLED", version: { increment: 1 } },
    });
    expect(
      (await db.accessLink.findUniqueOrThrow({ where: { id: link.id } }))
        .status,
    ).toBe("PENDING");
    await enableUser(admin, { userId: user.id, version: user.version + 1 });
    const after = await db.accessLink.findUniqueOrThrow({
      where: { id: link.id },
    });
    expect(after.status).toBe("REVOKED");
    expect(
      await getAccessLinkForToken(created.link.token, "INVITE"),
    ).toBeNull();
  });

  it("consumir: desativação concorrente sem revogar links dá INVALID_LINK e desfaz tudo", async () => {
    const { created } = await setup();
    const original = db.$transaction.bind(db) as (
      ...args: unknown[]
    ) => unknown;
    vi.spyOn(db, "$transaction").mockImplementationOnce(((...args: unknown[]) =>
      db.user
        .update({
          where: { id: created.user.id },
          data: { status: "DISABLED" },
        })
        .then(() => original(...args))) as unknown as typeof db.$transaction);
    await expect(
      consumeAccessLink({
        token: created.link.token,
        purpose: "INVITE",
        password: "senha-nova-123",
      }),
    ).rejects.toMatchObject({ code: "INVALID_LINK" });
    const user = await db.user.findUniqueOrThrow({
      where: { id: created.user.id },
    });
    expect(user.status).toBe("DISABLED");
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(created.link.token) },
    });
    expect(link.status).toBe("PENDING");
  });
});

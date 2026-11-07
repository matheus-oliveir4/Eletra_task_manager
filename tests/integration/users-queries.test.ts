import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { hashToken } from "@/lib/tokens";
import { updateOwnProfile } from "@/server/users/profile";
import { listUsers } from "@/server/users/queries";
import { createUser as createUserService } from "@/server/users/mutations";
import { createOrganization, createUser } from "./helpers/fixtures";

describe("listUsers", () => {
  it("lista só a própria organização, com filtro e estado do último link", async () => {
    const org = await createOrganization();
    const admin = await createUser({
      organizationId: org.id,
      role: "ADMIN",
      name: "Ana Admin",
    });
    const created = await createUserService(admin, {
      matricula: "z900",
      name: "Zeca Pendente",
      role: "GUEST",
      contactEmail: null,
    });
    await db.accessLink.update({
      where: { tokenHash: hashToken(created.link.token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const other = await createOrganization("Outra");
    await createUser({
      organizationId: other.id,
      role: "MEMBER",
      name: "Fora da Org",
    });

    const all = await listUsers(admin, {});
    expect(all.rows.map((row) => row.name).sort()).toEqual([
      "Ana Admin",
      "Zeca Pendente",
    ]);
    const zeca = all.rows.find((row) => row.name === "Zeca Pendente")!;
    expect(zeca.latestLink).toMatchObject({
      purpose: "INVITE",
      status: "EXPIRED",
    });
    expect(zeca.canManage).toBe(true);
    expect(all.rows.find((row) => row.name === "Ana Admin")!.canManage).toBe(
      false,
    );

    const names = async (filters: Parameters<typeof listUsers>[1]) =>
      (await listUsers(admin, filters)).rows.map((row) => row.name);
    expect(await names({ q: "z90" })).toEqual(["Zeca Pendente"]);
    expect(await names({ q: "Z90" })).toEqual(["Zeca Pendente"]);
    expect(await names({ q: "zeca" })).toEqual(["Zeca Pendente"]);
    expect(await names({ role: "ADMIN" })).toEqual(["Ana Admin"]);
    expect(await names({ status: "PENDING" })).toEqual(["Zeca Pendente"]);
    expect(await names({ q: "fora" })).toEqual([]);
    expect(await names({ role: "INVALIDO", status: "INVALIDO" })).toHaveLength(
      2,
    );
    expect(await names({ q: "%" })).toHaveLength(2);
    expect(await names({ q: "_" })).toHaveLength(2);
  });

  it("canManage respeita a hierarquia de papéis", async () => {
    const org = await createOrganization();
    const master = await createUser({
      organizationId: org.id,
      role: "MASTER",
      name: "Mestre",
    });
    const admin = await createUser({
      organizationId: org.id,
      role: "ADMIN",
      name: "Ana Admin",
    });
    await createUser({
      organizationId: org.id,
      role: "ADMIN",
      name: "Beto Admin",
    });
    const canManage = (
      rows: { name: string; canManage: boolean }[],
      name: string,
    ) => rows.find((row) => row.name === name)!.canManage;

    const asAdmin = (await listUsers(admin, {})).rows;
    expect(canManage(asAdmin, "Beto Admin")).toBe(false);
    expect(canManage(asAdmin, "Mestre")).toBe(false);

    const asMaster = (await listUsers(master, {})).rows;
    expect(canManage(asMaster, "Ana Admin")).toBe(true);
    expect(canManage(asMaster, "Mestre")).toBe(false);
  });

  it("busca que só casa com outra organização não retorna linhas", async () => {
    const org = await createOrganization();
    const admin = await createUser({ organizationId: org.id, role: "ADMIN" });
    const other = await createOrganization("Outra");
    await createUser({
      organizationId: other.id,
      role: "MEMBER",
      name: "Fora da Org",
      matricula: "x777",
    });
    expect((await listUsers(admin, { q: "fora" })).rows).toHaveLength(0);
    expect((await listUsers(admin, { q: "x777" })).rows).toHaveLength(0);
  });

  it("limita a 200 linhas e sinaliza truncamento", async () => {
    const org = await createOrganization();
    const admin = await createUser({ organizationId: org.id, role: "ADMIN" });
    await db.user.createMany({
      data: Array.from({ length: 200 }, (_, index) => ({
        name: `Massa ${String(index).padStart(3, "0")}`,
        username: `m${index}`,
        displayUsername: `M${index}`,
        email: `m${index}@interno.test`,
        role: "MEMBER" as const,
        status: "ACTIVE" as const,
        organizationId: org.id,
      })),
    });
    const result = await listUsers(admin, {});
    expect(result.rows).toHaveLength(200);
    expect(result.truncated).toBe(true);
  });

  it("integrante não lista", async () => {
    const org = await createOrganization();
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    await expect(listUsers(member, {})).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("updateOwnProfile", () => {
  it("altera o próprio nome com controle de versão", async () => {
    const org = await createOrganization();
    const member = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      name: "Nome Antigo",
    });
    await updateOwnProfile(member, { version: 1, name: "Nome Novo" });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).name,
    ).toBe("Nome Novo");
    await expect(
      updateOwnProfile(member, { version: 1, name: "De Novo" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).name,
    ).toBe("Nome Novo");
    const log = await db.auditLog.findFirstOrThrow({
      where: { action: "user.updateProfile", entityId: member.id },
    });
    expect(log.before).toEqual({ name: "Nome Antigo" });
    expect(log.after).toEqual({ name: "Nome Novo" });
  });

  it("conta desativada não altera o perfil", async () => {
    const org = await createOrganization();
    const disabled = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      status: "DISABLED",
      name: "Nome Antigo",
    });
    await expect(
      updateOwnProfile(disabled, { version: 1, name: "Novo" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: disabled.id } })).name,
    ).toBe("Nome Antigo");
  });
});

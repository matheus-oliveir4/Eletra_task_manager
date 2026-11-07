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

    expect((await listUsers(admin, { q: "z90" })).rows).toHaveLength(1);
    expect((await listUsers(admin, { q: "zeca" })).rows).toHaveLength(1);
    expect((await listUsers(admin, { role: "ADMIN" })).rows).toHaveLength(1);
    expect((await listUsers(admin, { status: "PENDING" })).rows).toHaveLength(
      1,
    );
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
  });
});

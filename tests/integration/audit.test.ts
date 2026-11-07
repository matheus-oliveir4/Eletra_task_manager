import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { conflictError, lastChange, recordAudit } from "@/server/audit/audit";
import { createOrganization, createUser } from "./helpers/fixtures";

describe("auditoria", () => {
  it("registra e encontra a última alteração com o nome do autor", async () => {
    const org = await createOrganization();
    const actor = await createUser({
      organizationId: org.id,
      role: "ADMIN",
      name: "Carla Admin",
    });
    await recordAudit(db, {
      organizationId: org.id,
      actorId: actor.id,
      action: "user.update",
      entityType: "user",
      entityId: "u1",
      before: { name: "A" },
      after: { name: "B" },
    });
    const change = await lastChange(db, "user", "u1");
    expect(change?.actorName).toBe("Carla Admin");
    const error = await conflictError(db, "user", "u1");
    expect(error.code).toBe("CONFLICT");
    expect(error.details.conflict?.by).toBe("Carla Admin");
  });

  it("sem registros, lastChange é null e o conflito vem sem autor nem data", async () => {
    expect(await lastChange(db, "user", "nada")).toBeNull();
    const error = await conflictError(db, "user", "nada");
    expect(error.details.conflict?.by).toBeNull();
    expect(error.details.conflict?.at).toBeNull();
  });

  it("com duas entradas, vence a mais recente", async () => {
    const org = await createOrganization();
    const first = await createUser({
      organizationId: org.id,
      role: "ADMIN",
      name: "Primeira",
    });
    const second = await createUser({
      organizationId: org.id,
      role: "ADMIN",
      name: "Segunda",
    });
    for (const actor of [first, second]) {
      await recordAudit(db, {
        organizationId: org.id,
        actorId: actor.id,
        action: "user.update",
        entityType: "user",
        entityId: "u2",
      });
    }
    expect((await lastChange(db, "user", "u2"))?.actorName).toBe("Segunda");
  });

  it("recusa campos sensíveis, inclusive aninhados", async () => {
    const org = await createOrganization();
    const base = {
      organizationId: org.id,
      actorId: null,
      action: "x",
      entityType: "user",
      entityId: "u3",
    };
    await expect(
      recordAudit(db, { ...base, after: { passwordHash: "x" } }),
    ).rejects.toThrow("Auditoria recusou campo sensível: passwordHash");
    await expect(
      recordAudit(db, { ...base, after: { a: { token: "x" } } }),
    ).rejects.toThrow("Auditoria recusou campo sensível: token");
    await expect(
      recordAudit(db, { ...base, after: { senha: "x" } }),
    ).rejects.toThrow("Auditoria recusou campo sensível: senha");
    expect(await db.auditLog.count()).toBe(0);
  });
});

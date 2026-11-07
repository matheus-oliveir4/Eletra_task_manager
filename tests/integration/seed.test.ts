import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { hashToken } from "@/lib/tokens";
import { seedFoundation } from "../../prisma/seed-foundation";

const options = {
  orgName: "Eletra",
  timezone: "America/Sao_Paulo",
  masterMatricula: "M0001",
  masterName: "Maria Master",
  appUrl: "http://localhost:3000",
};

function tokenFrom(url: string): string {
  return url.split("/convite/")[1]!;
}

describe("seedFoundation", () => {
  it("cria organização, master pendente e link de convite", async () => {
    const result = await seedFoundation(db, options);
    expect(result.masterLink).toMatch(
      /^http:\/\/localhost:3000\/convite\/[A-Za-z0-9_-]{43}$/,
    );
    const master = await db.user.findFirstOrThrow({
      where: { role: "MASTER" },
    });
    expect(master).toMatchObject({
      username: "m0001",
      displayUsername: "M0001",
      status: "PENDING",
    });
    const link = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(tokenFrom(result.masterLink!)) },
    });
    expect(link).toMatchObject({
      purpose: "INVITE",
      status: "PENDING",
      userId: master.id,
    });
    expect(await db.auditLog.count({ where: { action: "user.create" } })).toBe(
      1,
    );
  });

  it("é idempotente e revoga o link anterior", async () => {
    const first = await seedFoundation(db, options);
    const second = await seedFoundation(db, options);
    expect(await db.organization.count()).toBe(1);
    expect(await db.user.count()).toBe(1);
    const old = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(tokenFrom(first.masterLink!)) },
    });
    expect(old.status).toBe("REVOKED");
    expect(second.masterLink).not.toBe(first.masterLink);
    const pending = await db.accessLink.findMany({
      where: { status: "PENDING" },
    });
    expect(pending).toHaveLength(1);
    expect(pending[0]!.tokenHash).toBe(
      hashToken(tokenFrom(second.masterLink!)),
    );
    expect(await db.auditLog.count({ where: { action: "user.create" } })).toBe(
      1,
    );
    expect(
      await db.auditLog.count({ where: { action: "accessLink.issue" } }),
    ).toBe(2);
  });

  it("não gera link quando o master já está ativo", async () => {
    await seedFoundation(db, options);
    await db.user.updateMany({
      where: { role: "MASTER" },
      data: { status: "ACTIVE" },
    });
    const linksBefore = await db.accessLink.count();
    const result = await seedFoundation(db, options);
    expect(result.masterLink).toBeNull();
    expect(await db.accessLink.count()).toBe(linksBefore);
  });

  it("recusa matrícula inválida sem gravar nada", async () => {
    await expect(
      seedFoundation(db, { ...options, masterMatricula: "a b" }),
    ).rejects.toThrow("SEED_MASTER_MATRICULA inválida");
    expect(await db.organization.count()).toBe(0);
    expect(await db.user.count()).toBe(0);
  });

  it("recusa nome curto sem gravar nada", async () => {
    await expect(
      seedFoundation(db, { ...options, masterName: " x " }),
    ).rejects.toThrow("SEED_MASTER_NAME inválido.");
    expect(await db.organization.count()).toBe(0);
  });
});

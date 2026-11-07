import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import {
  clearPasswordChangeAttempts,
  reservePasswordChangeAttempt,
} from "@/server/auth/password-attempts";

const KEY = "change-password:u1";

describe("limite de tentativas de troca de senha", () => {
  it("permite 5 reservas e bloqueia a 6ª na janela", async () => {
    for (let i = 0; i < 5; i += 1) await reservePasswordChangeAttempt("u1");
    await expect(reservePasswordChangeAttempt("u1")).rejects.toMatchObject({
      code: "FORBIDDEN",
      message:
        "Muitas tentativas de troca de senha. Aguarde 15 minutos e tente de novo.",
    });
    await expect(reservePasswordChangeAttempt("u2")).resolves.toBeUndefined();
  });

  it("reservas simultâneas nunca passam de 5", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () => reservePasswordChangeAttempt("u1")),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
  });

  it("janela expirada reinicia em 1", async () => {
    await db.rateLimit.create({
      data: {
        key: KEY,
        count: 5,
        lastRequest: BigInt(Date.now() - 16 * 60_000),
      },
    });
    await expect(reservePasswordChangeAttempt("u1")).resolves.toBeUndefined();
    expect(
      (await db.rateLimit.findUniqueOrThrow({ where: { key: KEY } })).count,
    ).toBe(1);
  });

  it("limpar zera o contador", async () => {
    for (let i = 0; i < 5; i += 1) await reservePasswordChangeAttempt("u1");
    await clearPasswordChangeAttempts("u1");
    await expect(reservePasswordChangeAttempt("u1")).resolves.toBeUndefined();
    expect(
      (await db.rateLimit.findUniqueOrThrow({ where: { key: KEY } })).count,
    ).toBe(1);
  });
});

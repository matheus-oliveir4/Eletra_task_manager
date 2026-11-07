import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import {
  assertCanAttemptPasswordChange,
  clearPasswordChangeAttempts,
  recordFailedPasswordChange,
} from "@/server/auth/password-attempts";

const KEY = "change-password:u1";

describe("limite de tentativas de troca de senha", () => {
  it("bloqueia após 5 falhas", async () => {
    for (let i = 0; i < 5; i += 1) {
      await assertCanAttemptPasswordChange("u1");
      await recordFailedPasswordChange("u1");
    }
    await expect(assertCanAttemptPasswordChange("u1")).rejects.toMatchObject({
      code: "FORBIDDEN",
      message:
        "Muitas tentativas de troca de senha. Aguarde 15 minutos e tente de novo.",
    });
    await expect(assertCanAttemptPasswordChange("u2")).resolves.toBeUndefined();
  });

  it("janela expirada conta como zero e reinicia em 1", async () => {
    await db.rateLimit.create({
      data: {
        key: KEY,
        count: 5,
        lastRequest: BigInt(Date.now() - 16 * 60_000),
      },
    });
    await expect(assertCanAttemptPasswordChange("u1")).resolves.toBeUndefined();
    await recordFailedPasswordChange("u1");
    expect(
      (await db.rateLimit.findUniqueOrThrow({ where: { key: KEY } })).count,
    ).toBe(1);
  });

  it("limpar zera o contador", async () => {
    for (let i = 0; i < 5; i += 1) await recordFailedPasswordChange("u1");
    await clearPasswordChangeAttempts("u1");
    await expect(assertCanAttemptPasswordChange("u1")).resolves.toBeUndefined();
    expect(await db.rateLimit.count({ where: { key: KEY } })).toBe(0);
  });
});

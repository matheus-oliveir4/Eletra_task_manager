import { describe, expect, it } from "vitest";
import { auth } from "@/server/auth/auth";
import { db } from "@/server/db";
import { createOrganization, createUser } from "./helpers/fixtures";

async function signIn(username: string, password: string) {
  return auth.api.signInUsername({ body: { username, password }, asResponse: true });
}

describe("login por matrícula (Better Auth)", () => {
  it("usuário ativo entra com matrícula em qualquer caixa", async () => {
    const org = await createOrganization();
    await createUser({ organizationId: org.id, role: "MEMBER", matricula: "AB123", password: "senha-forte-123" });
    const response = await signIn("ab123", "senha-forte-123");
    expect(response.status).toBe(200);
    expect(await db.session.count()).toBe(1);
  });

  it("senha errada é recusada", async () => {
    const org = await createOrganization();
    await createUser({ organizationId: org.id, role: "MEMBER", matricula: "AB123", password: "senha-forte-123" });
    expect((await signIn("AB123", "errada-errada")).ok).toBe(false);
  });

  it.each(["PENDING", "DISABLED"] as const)("usuário %s não consegue sessão", async (status) => {
    const org = await createOrganization();
    await createUser({ organizationId: org.id, role: "MEMBER", matricula: "AB123", status, password: "senha-forte-123" });
    expect((await signIn("AB123", "senha-forte-123")).ok).toBe(false);
    expect(await db.session.count()).toBe(0);
  });

  it("cadastro aberto está desativado", async () => {
    const response = await auth.api.signUpEmail({
      body: { email: "x@exemplo.com", password: "senha-forte-123", name: "X" },
      asResponse: true,
    });
    expect(response.ok).toBe(false);
  });
});

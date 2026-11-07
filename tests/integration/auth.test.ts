import { describe, expect, it } from "vitest";
import { auth } from "@/server/auth/auth";
import { db } from "@/server/db";
import { createOrganization, createUser } from "./helpers/fixtures";

async function signIn(username: string, password: string) {
  return auth.api.signInUsername({
    body: { username, password },
    asResponse: true,
  });
}

async function failureOf(response: Response) {
  return {
    status: response.status,
    code: ((await response.json()) as { code?: string }).code,
  };
}

describe("login por matrícula (Better Auth)", () => {
  it("usuário ativo entra com matrícula em qualquer caixa", async () => {
    const org = await createOrganization();
    await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "AB123",
      password: "senha-forte-123",
    });
    const response = await signIn("ab123", "senha-forte-123");
    expect(response.status).toBe(200);
    expect(await db.session.count()).toBe(1);
  });

  it("senha errada, conta PENDING e conta DISABLED recebem o mesmo 401 genérico", async () => {
    const org = await createOrganization();
    await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "AB123",
      password: "senha-forte-123",
    });
    await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "PE123",
      status: "PENDING",
      password: "senha-forte-123",
    });
    await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "DI123",
      status: "DISABLED",
      password: "senha-forte-123",
    });

    const wrong = await failureOf(await signIn("AB123", "errada-errada"));
    const pending = await failureOf(await signIn("PE123", "senha-forte-123"));
    const disabled = await failureOf(await signIn("DI123", "senha-forte-123"));

    expect(wrong.status).toBe(401);
    expect(pending.status).toBe(401);
    expect(disabled.status).toBe(401);
    expect(wrong.code).toBeTruthy();
    expect(pending.code).toBe(wrong.code);
    expect(disabled.code).toBe(wrong.code);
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

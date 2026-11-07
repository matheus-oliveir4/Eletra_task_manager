import { betterAuth } from "better-auth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { auth, createAuthOptions } from "@/server/auth/auth";
import { db } from "@/server/db";
import { createOrganization, createUser } from "./helpers/fixtures";

const headersMock = vi.hoisted(() => ({ current: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => headersMock.current }));

const ORIGIN = "http://localhost:3100";

function post(
  path: string,
  body: unknown = {},
  extra: Record<string, string> = {},
) {
  return new Request(`${ORIGIN}/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...extra },
    body: JSON.stringify(body),
  });
}

describe("superfície HTTP do Better Auth", () => {
  it.each(["/update-user", "/sign-in/email", "/is-username-available"])(
    "%s retorna 404 no handler",
    async (path) => {
      expect((await auth.handler(post(path))).status).toBe(404);
    },
  );

  it("a rota recusa caminhos fora da lista permitida", async () => {
    const { POST } = await import("@/app/api/auth/[...all]/route");
    expect((await POST(post("/update-user"))).status).toBe(404);
  });

  it("limita tentativas de login por IP (429 na 6a) e grava em rate_limit", async () => {
    const limited = betterAuth(createAuthOptions({ rateLimitEnabled: true }));
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const response = await limited.handler(
        post(
          "/sign-in/username",
          { username: "nao-existe", password: "errada-errada" },
          { "x-forwarded-for": "203.0.113.5" },
        ),
      );
      statuses.push(response.status);
    }
    expect(statuses[5]).toBe(429);
    expect(statuses.slice(0, 5)).not.toContain(429);
    expect(await db.rateLimit.count()).toBeGreaterThan(0);
  });
});

describe("getCurrentUser", () => {
  beforeEach(() => {
    headersMock.current = new Headers();
  });

  it("devolve o usuário ativo e null depois que ele é desativado, mesmo com sessão válida", async () => {
    const { getCurrentUser } = await import("@/server/auth/session");
    const org = await createOrganization();
    const user = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "AB123",
      password: "senha-forte-123",
    });
    const response = await auth.api.signInUsername({
      body: { username: "AB123", password: "senha-forte-123" },
      asResponse: true,
    });
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    headersMock.current = new Headers({ cookie });

    expect((await getCurrentUser())?.id).toBe(user.id);

    await db.user.update({
      where: { id: user.id },
      data: { status: "DISABLED" },
    });
    expect(await getCurrentUser()).toBeNull();
  });
});

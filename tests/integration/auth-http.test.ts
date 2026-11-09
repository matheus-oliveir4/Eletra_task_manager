import { betterAuth } from "better-auth";
import {
  RequestCookies,
  ResponseCookies,
} from "next/dist/compiled/@edge-runtime/cookies";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { auth, createAuthOptions } from "@/server/auth/auth";
import { db } from "@/server/db";
import { createOrganization, createUser } from "./helpers/fixtures";

const headersMock = vi.hoisted(() => ({ current: new Headers() }));
const cookiesMock = vi.hoisted(() => ({
  current: { getAll: () => [] as { name: string; value: string }[] },
}));
vi.mock("next/headers", () => ({
  headers: async () => headersMock.current,
  cookies: async () => cookiesMock.current,
}));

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

/** Cabeçalhos passados ao getSession na primeira chamada. */
function sentHeaders(spy: { mock: { calls: unknown[][] } }): Headers {
  const options = spy.mock.calls[0][0] as { headers: Headers };
  return options.headers;
}

async function signIn(matricula: string) {
  const org = await createOrganization();
  const user = await createUser({
    organizationId: org.id,
    role: "MEMBER",
    matricula,
    password: "senha-forte-123",
  });
  const response = await auth.api.signInUsername({
    body: { username: matricula, password: "senha-forte-123" },
    asResponse: true,
  });
  const setCookies = response.headers.getSetCookie();
  const pairs = setCookies.map((value) => value.split(";")[0]);
  return { user, setCookies, cookieHeader: pairs.join("; ") };
}

describe("getCurrentUser", () => {
  beforeEach(() => {
    headersMock.current = new Headers();
    cookiesMock.current = new RequestCookies(new Headers());
    vi.restoreAllMocks();
  });

  it("fase de render (RequestCookies): usa cookies() mesmo com outro cookie em headers() e envia só nome=valor", async () => {
    const { getCurrentUser } = await import("@/server/auth/session");
    const { user, cookieHeader } = await signIn("CK123");
    const spy = vi.spyOn(auth.api, "getSession");
    cookiesMock.current = new RequestCookies(
      new Headers({ cookie: cookieHeader }),
    );
    headersMock.current = new Headers({
      cookie: "better-auth.session_token=antigo",
    });
    expect((await getCurrentUser())?.id).toBe(user.id);
    const sent = sentHeaders(spy).get("cookie");
    expect(sent).toBe(cookieHeader);
    expect(sent).not.toMatch(/Path=|HttpOnly|Expires|Max-Age/i);
  });

  it("fase de action (ResponseCookies): não serializa como Set-Cookie e preserva o token com +, / e =", async () => {
    const { getCurrentUser } = await import("@/server/auth/session");
    const { user, setCookies, cookieHeader } = await signIn("CK456");
    const spy = vi.spyOn(auth.api, "getSession");
    const responseHeaders = new Headers();
    for (const value of setCookies) responseHeaders.append("set-cookie", value);
    const store = new ResponseCookies(responseHeaders);
    store.set("outro", "a+b/c=", {
      path: "/",
      httpOnly: true,
      maxAge: 60,
    });
    cookiesMock.current = store;
    expect((await getCurrentUser())?.id).toBe(user.id);
    const sent = sentHeaders(spy).get("cookie") ?? "";
    expect(sent).not.toMatch(/Path=|HttpOnly|Expires|Max-Age/i);
    expect(sent).toContain(cookieHeader);
    expect(sent).toContain("outro=a%2Bb%2Fc%3D");
  });

  it("cookies() vazio não envia cabeçalho cookie e não há sessão", async () => {
    const { getCurrentUser } = await import("@/server/auth/session");
    const spy = vi.spyOn(auth.api, "getSession");
    headersMock.current = new Headers({
      cookie: "better-auth.session_token=x",
    });
    expect(await getCurrentUser()).toBeNull();
    expect(sentHeaders(spy).has("cookie")).toBe(false);
  });

  it("devolve o usuário ativo e null depois que ele é desativado, mesmo com sessão válida", async () => {
    const { getCurrentUser } = await import("@/server/auth/session");
    const { user, cookieHeader } = await signIn("AB123");
    cookiesMock.current = new RequestCookies(
      new Headers({ cookie: cookieHeader }),
    );
    expect((await getCurrentUser())?.id).toBe(user.id);
    await db.user.update({
      where: { id: user.id },
      data: { status: "DISABLED" },
    });
    expect(await getCurrentUser()).toBeNull();
  });
});

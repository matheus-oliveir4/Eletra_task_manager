import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const base = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

describe("parseEnv", () => {
  it("aceita variáveis válidas e aplica padrões", () => {
    const env = parseEnv(base);
    expect(env.ORG_TIMEZONE).toBe("America/Sao_Paulo");
    expect(env.AUTH_RATE_LIMIT_DISABLED).toBe(false);
  });

  it("DATABASE_POOL_MAX padrão é 5", () => {
    expect(parseEnv(base).DATABASE_POOL_MAX).toBe(5);
  });

  it("recusa segredo curto", () => {
    expect(() => parseEnv({ ...base, BETTER_AUTH_SECRET: "curto" })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });

  it("recusa o segredo de exemplo do .env.example", () => {
    expect(() =>
      parseEnv({
        ...base,
        BETTER_AUTH_SECRET:
          "troque-por-um-valor-aleatorio-com-32-caracteres-ou-mais",
      }),
    ).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("recusa fuso inválido", () => {
    expect(() => parseEnv({ ...base, ORG_TIMEZONE: "Lua/Base" })).toThrow(
      /ORG_TIMEZONE/,
    );
  });

  it("recusa desligar rate limit em produção", () => {
    expect(() =>
      parseEnv({
        ...base,
        NODE_ENV: "production",
        AUTH_RATE_LIMIT_DISABLED: "true",
      }),
    ).toThrow(/AUTH_RATE_LIMIT_DISABLED/);
  });

  it("na Vercel, BETTER_AUTH_URL precisa ser https", () => {
    expect(() => parseEnv({ ...base, VERCEL_ENV: "preview" })).toThrow(
      /BETTER_AUTH_URL/,
    );
    expect(() => parseEnv({ ...base, VERCEL_ENV: "production" })).toThrow(
      /BETTER_AUTH_URL/,
    );
    expect(
      parseEnv({
        ...base,
        VERCEL_ENV: "preview",
        BETTER_AUTH_URL: "https://app.exemplo.com",
      }).BETTER_AUTH_URL,
    ).toBe("https://app.exemplo.com");
  });

  it("fora da Vercel, http é aceito (ex.: build local)", () => {
    expect(parseEnv({ ...base, NODE_ENV: "production" }).BETTER_AUTH_URL).toBe(
      "http://localhost:3000",
    );
  });
});

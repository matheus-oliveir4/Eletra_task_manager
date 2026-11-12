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
        DATABASE_SSL_CA:
          "-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----",
      }).BETTER_AUTH_URL,
    ).toBe("https://app.exemplo.com");
  });

  it("fora da Vercel, http é aceito (ex.: build local)", () => {
    expect(parseEnv({ ...base, NODE_ENV: "production" }).BETTER_AUTH_URL).toBe(
      "http://localhost:3000",
    );
  });
});

describe("parseEnv: DATABASE_SSL_CA", () => {
  const pem =
    "-----BEGIN CERTIFICATE-----\nMIIFAKEFAKEFAKEFAKE\nSEGUNDALINHAFICTICIA\n-----END CERTIFICATE-----\n";

  it("aceita uma CA válida", () => {
    expect(parseEnv({ ...base, DATABASE_SSL_CA: pem }).DATABASE_SSL_CA).toBe(
      pem,
    );
  });

  it("é opcional sem VERCEL_ENV e com VERCEL_ENV=development", () => {
    expect(parseEnv(base).DATABASE_SSL_CA).toBeUndefined();
    expect(
      parseEnv({
        ...base,
        BETTER_AUTH_URL: "https://app.exemplo.com",
        VERCEL_ENV: "development",
      }).DATABASE_SSL_CA,
    ).toBeUndefined();
  });

  it("normaliza \\n literais para quebras de linha reais", () => {
    const literal = pem.trim().replaceAll("\n", "\\n");
    expect(literal).not.toContain("\n");
    expect(literal).toContain("\\n");
    expect(
      parseEnv({ ...base, DATABASE_SSL_CA: literal }).DATABASE_SSL_CA,
    ).toBe(pem.trim());
  });

  it("recusa valor sem BEGIN CERTIFICATE, sem vazar o valor", () => {
    const bad = "segredo-que-nao-e-certificado";
    expect(() => parseEnv({ ...base, DATABASE_SSL_CA: bad })).toThrow(
      /DATABASE_SSL_CA[\s\S]*BEGIN CERTIFICATE/,
    );
    try {
      parseEnv({ ...base, DATABASE_SSL_CA: bad });
    } catch (error) {
      expect(String(error)).not.toContain(bad);
    }
  });

  it.each([
    "sslmode=verify-full",
    "sslrootcert=/x.crt",
    "sslcert=a",
    "sslkey=b",
    "ssl=true",
  ])("recusa DATABASE_URL com %s quando há CA, sem vazar a URL", (query) => {
    const url = `postgresql://u:senha123@localhost:5432/db?${query}`;
    expect(() =>
      parseEnv({ ...base, DATABASE_URL: url, DATABASE_SSL_CA: pem }),
    ).toThrow(/DATABASE_URL[\s\S]*anular/);
    try {
      parseEnv({ ...base, DATABASE_URL: url, DATABASE_SSL_CA: pem });
    } catch (error) {
      expect(String(error)).not.toContain("senha123");
      expect(String(error)).not.toContain("MIIFAKE");
    }
  });

  it("aceita DATABASE_URL com outros parâmetros e CA", () => {
    const url = "postgresql://u:p@localhost:5432/db?pgbouncer=true";
    expect(
      parseEnv({ ...base, DATABASE_URL: url, DATABASE_SSL_CA: pem })
        .DATABASE_SSL_CA,
    ).toBe(pem);
  });

  it.each(["preview", "production"] as const)(
    "é obrigatória com VERCEL_ENV=%s",
    (vercelEnv) => {
      const httpsBase = { ...base, BETTER_AUTH_URL: "https://app.exemplo.com" };
      expect(() => parseEnv({ ...httpsBase, VERCEL_ENV: vercelEnv })).toThrow(
        /DATABASE_SSL_CA/,
      );
      expect(
        parseEnv({ ...httpsBase, VERCEL_ENV: vercelEnv, DATABASE_SSL_CA: pem })
          .DATABASE_SSL_CA,
      ).toBe(pem);
    },
  );
});

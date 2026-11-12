import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const base = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

function errorMessage(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return String(error);
  }
  throw new Error("Esperava que a função lançasse um erro.");
}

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

  it("recusa valor que não é certificado, sem vazar o valor", () => {
    const bad = "segredo-que-nao-e-certificado";
    const message = errorMessage(() =>
      parseEnv({ ...base, DATABASE_SSL_CA: bad }),
    );
    expect(message).toMatch(/DATABASE_SSL_CA[\s\S]*BEGIN CERTIFICATE/);
    expect(message).not.toContain(bad);
  });

  it("normaliza espaço antes do BEGIN e depois do END", () => {
    expect(
      parseEnv({ ...base, DATABASE_SSL_CA: `  	${pem.trim()}  ` })
        .DATABASE_SSL_CA,
    ).toBe(pem.trim());
  });

  it("normaliza espaços no início e no fim de cada linha", () => {
    const spaced = pem.trim().replaceAll("\n", " \n  ");
    expect(parseEnv({ ...base, DATABASE_SSL_CA: spaced }).DATABASE_SSL_CA).toBe(
      pem.trim(),
    );
  });

  it("normaliza \\r\\n literais", () => {
    const literal = pem.trim().replaceAll("\n", "\\r\\n");
    expect(literal).toContain("\\r\\n");
    expect(literal).not.toContain("\n");
    expect(
      parseEnv({ ...base, DATABASE_SSL_CA: literal }).DATABASE_SSL_CA,
    ).toBe(pem.trim());
  });

  it("normaliza CRLF real", () => {
    const crlf = pem.trim().replaceAll("\n", "\r\n");
    expect(crlf).toContain("\r\n");
    expect(parseEnv({ ...base, DATABASE_SSL_CA: crlf }).DATABASE_SSL_CA).toBe(
      pem.trim(),
    );
  });

  it("aceita duas CAs concatenadas", () => {
    const two = pem + pem;
    expect(parseEnv({ ...base, DATABASE_SSL_CA: two }).DATABASE_SSL_CA).toBe(
      two,
    );
  });

  it.each([
    ["aspas em volta", `"${pem.trim()}"`],
    ["só a linha BEGIN", "-----BEGIN CERTIFICATE-----"],
    [
      "chave privada seguida de certificado",
      `-----BEGIN PRIVATE KEY-----
AAAA
-----END PRIVATE KEY-----
${pem}`,
    ],
    ["lixo depois do certificado", `${pem}lixo`],
  ])("recusa %s, sem vazar o valor", (_nome, bad) => {
    const message = errorMessage(() =>
      parseEnv({ ...base, DATABASE_SSL_CA: bad }),
    );
    expect(message).toMatch(/DATABASE_SSL_CA/);
    expect(message).not.toContain("MIIFAKE");
    expect(message).not.toContain("AAAA");
  });

  it("trata DATABASE_SSL_CA vazia como não definida", () => {
    expect(
      parseEnv({ ...base, DATABASE_SSL_CA: "" }).DATABASE_SSL_CA,
    ).toBeUndefined();
  });

  it.each(["preview", "production"] as const)(
    "DATABASE_SSL_CA vazia com VERCEL_ENV=%s é recusada com uma única mensagem",
    (vercelEnv) => {
      const message = errorMessage(() =>
        parseEnv({
          ...base,
          BETTER_AUTH_URL: "https://app.exemplo.com",
          VERCEL_ENV: vercelEnv,
          DATABASE_SSL_CA: "",
        }),
      );
      expect(
        message.split("\n").filter((line) => line.startsWith("- ")),
      ).toHaveLength(1);
    },
  );

  it.each([
    "sslmode=verify-full",
    "sslrootcert=/x.crt",
    "sslcert=a",
    "sslkey=b",
    "ssl=true",
    "sslnegotiation=direct",
  ])("recusa DATABASE_URL com %s quando há CA, sem vazar a URL", (query) => {
    const url = `postgresql://u:senha123@localhost:5432/db?${query}`;
    const message = errorMessage(() =>
      parseEnv({ ...base, DATABASE_URL: url, DATABASE_SSL_CA: pem }),
    );
    expect(message).toMatch(/DATABASE_URL[\s\S]*anular/);
    expect(message).not.toContain("senha123");
    expect(message).not.toContain("MIIFAKE");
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

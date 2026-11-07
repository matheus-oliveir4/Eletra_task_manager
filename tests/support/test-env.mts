import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

function requireTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "Defina TEST_DATABASE_URL (banco local terminado em _test) no .env.local para rodar os testes.",
    );
  }
  return url;
}

export const TEST_DATABASE_URL = requireTestDatabaseUrl();

export function assertLocalTestDatabase(url: string): void {
  const parsed = new URL(url);
  if (parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error(
      `Testes só rodam em banco local; recebido host "${parsed.hostname}".`,
    );
  }
  if (!parsed.pathname.replace(/^\//, "").endsWith("_test")) {
    throw new Error("O banco de teste precisa ter nome terminado em _test.");
  }
  if (parsed.search !== "") {
    throw new Error(
      "A URL do banco de teste não pode ter parâmetros (host, options etc.).",
    );
  }
}

assertLocalTestDatabase(TEST_DATABASE_URL);

export const TEST_ENV = {
  NODE_ENV: "test",
  DATABASE_URL: TEST_DATABASE_URL,
  DIRECT_URL: TEST_DATABASE_URL,
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-0001",
  BETTER_AUTH_URL: "http://localhost:3100",
  ORG_NAME: "Eletra Teste",
  ORG_TIMEZONE: "America/Sao_Paulo",
  AUTH_RATE_LIMIT_DISABLED: "true",
} as const;

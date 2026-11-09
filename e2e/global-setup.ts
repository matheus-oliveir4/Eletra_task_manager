import { execSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium, type FullConfig } from "@playwright/test";
import { Client } from "pg";
import {
  TEST_DATABASE_URL,
  assertLocalTestDatabase,
} from "../tests/support/test-env.mts";
import { MASTER, MASTER_STATE, setPasswordViaLink } from "./helpers";

const TEST_DB_NAME = "eletra_test";

export default async function globalSetup(config: FullConfig) {
  assertLocalTestDatabase(TEST_DATABASE_URL);
  const target = new URL(TEST_DATABASE_URL);
  if (decodeURIComponent(target.pathname.slice(1)) !== TEST_DB_NAME) {
    throw new Error(`E2E recusado: o banco deve ser ${TEST_DB_NAME}.`);
  }
  const client = new Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ current_database: string }>(
      "SELECT current_database()",
    );
    if (rows[0]?.current_database !== TEST_DB_NAME) {
      throw new Error("E2E recusado: conexão não aponta para eletra_test.");
    }
    const dbEnv = {
      ...process.env,
      DATABASE_URL: TEST_DATABASE_URL,
      DIRECT_URL: TEST_DATABASE_URL,
    };
    execSync("npx prisma migrate deploy", {
      stdio: "inherit",
      env: dbEnv,
    });
    const { rows: tables } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (tables.length) {
      const names = tables
        .map(({ tablename }) => `"${tablename.replaceAll('"', '""')}"`)
        .join(", ");
      await client.query(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
    }

    const baseURL = config.projects[0]?.use.baseURL;
    if (!baseURL) throw new Error("baseURL ausente na configuração E2E.");
    // Captura stdout: o seed imprime um token de uso único, que nunca deve ir ao log.
    const output = execSync("npx tsx prisma/seed.ts", {
      encoding: "utf8",
      env: {
        ...dbEnv,
        BETTER_AUTH_URL: baseURL,
        ORG_NAME: "Eletra E2E",
        SEED_MASTER_MATRICULA: MASTER.matricula,
        SEED_MASTER_NAME: MASTER.name,
      },
    });
    const link = /(http\S+\/convite\/\S+)/.exec(output)?.[1];
    if (!link) throw new Error("O seed não gerou o link inicial do teste.");
    await mkdir("e2e/.auth", { recursive: true });
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ baseURL });
      await setPasswordViaLink(page, link, MASTER.password);
      await page.context().storageState({ path: MASTER_STATE });
    } finally {
      await browser.close();
    }
  } finally {
    await client.end();
  }
}

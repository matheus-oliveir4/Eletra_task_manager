import { db } from "@/server/db";

const quoteIdentifier = (name: string) => `"${name.replaceAll('"', '""')}"`;

export async function resetDatabase(): Promise<void> {
  const [{ current_database }] = await db.$queryRaw<
    { current_database: string }[]
  >`SELECT current_database()`;
  if (!current_database.endsWith("_test")) {
    throw new Error(
      "resetDatabase recusado: banco conectado não termina em _test",
    );
  }
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => quoteIdentifier(t.tablename)).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

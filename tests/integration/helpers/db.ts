import { db } from "@/server/db";

const TABLES = [
  "audit_log",
  "access_link",
  "session",
  "account",
  "verification",
  "rate_limit",
  "user",
  "organization",
];

export async function resetDatabase(): Promise<void> {
  const list = TABLES.map((table) => `"${table}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

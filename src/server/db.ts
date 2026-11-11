import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { buildPoolConfig } from "@/server/db-config";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg(
      buildPoolConfig({
        connectionString: env.DATABASE_URL,
        max: env.DATABASE_POOL_MAX,
        ca: env.DATABASE_SSL_CA,
      }),
    ),
  });
}

export const db = globalForPrisma.prisma ?? createClient();

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

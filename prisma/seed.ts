import "./load-env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedFoundation } from "./seed-foundation";

function required(name: string): string {
  const value = process.env[name];
  if (!value)
    throw new Error(`Defina ${name} no .env.local antes de rodar o seed.`);
  return value;
}

async function main() {
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: required("DATABASE_URL") }),
  });
  try {
    const result = await seedFoundation(db, {
      orgName: process.env.ORG_NAME ?? "Eletra",
      timezone: process.env.ORG_TIMEZONE ?? "America/Sao_Paulo",
      masterMatricula: required("SEED_MASTER_MATRICULA"),
      masterName: required("SEED_MASTER_NAME"),
      appUrl: required("BETTER_AUTH_URL"),
    });
    if (result.masterLink) {
      console.log(
        `Link de definição de senha do master (válido por 7 dias, uso único):\n${result.masterLink}`,
      );
    } else {
      console.log("O master já está ativo. Nenhum link foi gerado.");
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

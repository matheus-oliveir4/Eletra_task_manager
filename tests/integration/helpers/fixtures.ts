import { db } from "@/server/db";
import { hashUserPassword } from "@/server/auth/password";
import {
  displayMatricula,
  internalEmailFor,
  normalizeMatricula,
} from "@/lib/matricula";
import type { Role, UserStatus } from "@/lib/roles";

let sequence = 0;

export async function createOrganization(name = "Eletra Teste") {
  return db.organization.create({
    data: { name, timezone: "America/Sao_Paulo" },
  });
}

export async function createUser(options: {
  organizationId: string;
  role: Role;
  status?: UserStatus;
  matricula?: string;
  name?: string;
  password?: string;
}) {
  sequence += 1;
  const matricula =
    options.matricula ?? `T${String(sequence).padStart(5, "0")}`;
  const user = await db.user.create({
    data: {
      name: options.name ?? `Pessoa ${sequence}`,
      username: normalizeMatricula(matricula),
      displayUsername: displayMatricula(matricula),
      email: internalEmailFor(matricula),
      role: options.role,
      status: options.status ?? "ACTIVE",
      organizationId: options.organizationId,
    },
  });
  if (options.password) {
    await db.account.create({
      data: {
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: await hashUserPassword(options.password),
      },
    });
  }
  return user;
}

export async function createSession(userId: string) {
  return db.session.create({
    data: {
      userId,
      token: `token-${userId}-${sequence++}`,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
}

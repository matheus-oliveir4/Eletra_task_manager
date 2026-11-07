import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { env } from "@/lib/env";
import { MATRICULA_REGEX } from "@/lib/matricula";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validation/users";
import { db } from "@/server/db";

export const auth = betterAuth({
  appName: "Eletra Task Manager",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
  },
  user: {
    additionalFields: {
      role: { type: "string", input: false },
      status: { type: "string", input: false },
      organizationId: { type: "string", input: false },
    },
  },
  session: {
    // Sem cache em cookie: desativar um usuário precisa valer na próxima requisição.
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: !env.AUTH_RATE_LIMIT_DISABLED,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/username": { window: 60, max: 5 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await db.user.findUnique({ where: { id: session.userId }, select: { status: true } });
          if (user?.status !== "ACTIVE") return false;
        },
      },
    },
  },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 30,
      usernameValidator: (value) => MATRICULA_REGEX.test(value),
    }),
    nextCookies(), // precisa ser o último plugin
  ],
});

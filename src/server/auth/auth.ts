import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { USERNAME_ERROR_CODES, username } from "better-auth/plugins";
import { env } from "@/lib/env";
import { MATRICULA_REGEX } from "@/lib/matricula";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validation/users";
import { db } from "@/server/db";

export function createAuthOptions(
  overrides: { rateLimitEnabled?: boolean } = {},
) {
  return {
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
    // Estes caminhos só são bloqueados via HTTP; o servidor chama `auth.api.*` diretamente.
    disabledPaths: [
      "/sign-in/email",
      "/sign-in/social",
      "/sign-up/email",
      "/update-user",
      "/change-password",
      "/change-email",
      "/verify-password",
      "/delete-user",
      "/delete-user/callback",
      "/request-password-reset",
      "/reset-password",
      "/send-verification-email",
      "/verify-email",
      "/update-session",
      "/list-sessions",
      "/revoke-session",
      "/revoke-sessions",
      "/revoke-other-sessions",
      "/list-accounts",
      "/link-social",
      "/unlink-account",
      "/get-access-token",
      "/refresh-token",
      "/account-info",
      "/is-username-available",
    ],
    user: {
      additionalFields: {
        role: { type: "string", input: false },
        status: { type: "string", input: false },
        organizationId: { type: "string", input: false },
      },
    },
    session: {
      // Sessão de 7 dias, renovada a cada dia de uso.
      // Sem cache em cookie: desativar um usuário precisa valer na próxima requisição.
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: false },
    },
    advanced: {
      // Vercel sobrescreve x-forwarded-for com o IP do cliente; revisar se houver outro proxy na frente.
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
    },
    rateLimit: {
      enabled: overrides.rateLimitEnabled ?? !env.AUTH_RATE_LIMIT_DISABLED,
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
          before: async (session: { userId: string }) => {
            const user = await db.user.findUnique({
              where: { id: session.userId },
              select: { status: true },
            });
            // Mesma resposta de senha errada: conta bloqueada não se distingue de credencial inválida.
            if (user?.status !== "ACTIVE") {
              throw APIError.from(
                "UNAUTHORIZED",
                USERNAME_ERROR_CODES.INVALID_USERNAME_OR_PASSWORD,
              );
            }
          },
        },
      },
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 30,
        usernameValidator: (value) => MATRICULA_REGEX.test(value),
        displayUsernameValidator: (value) => MATRICULA_REGEX.test(value),
        immutableUsername: true,
      }),
      nextCookies(), // precisa ser o último plugin
    ],
  } satisfies Parameters<typeof betterAuth>[0];
}

export const auth = betterAuth(createAuthOptions());

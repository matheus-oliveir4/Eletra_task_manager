import { z } from "zod";

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const SSL_URL_PARAMS = [
  "sslmode",
  "sslrootcert",
  "sslcert",
  "sslkey",
  "ssl",
  "sslnegotiation",
];

function urlHasSslParams(value: string): boolean {
  try {
    const { searchParams } = new URL(value);
    return SSL_URL_PARAMS.some((name) => searchParams.has(name));
  } catch {
    return false;
  }
}

// Aceita quebras de linha literais (barra invertida + r/n; valor colado em painel de variáveis) e CRLF real; remove espaços de cada linha.
function normalizePem(value: string): string {
  return value
    .replaceAll("\\r\\n", "\n")
    .replaceAll("\\n", "\n")
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trimStart();
}

// Um ou mais blocos completos, sem nada antes, entre ou depois (o OpenSSL ignoraria o resto).
const PEM_CERTIFICATES =
  /^(?:-----BEGIN CERTIFICATE-----\n(?:[A-Za-z0-9+/=]+\n)+-----END CERTIFICATE-----(?:\n+|$))+$/;

// DIRECT_URL, TEST_DATABASE_URL e SEED_* são usados só por ferramentas (Prisma CLI, testes, seed) e validados onde são lidos.
const schema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: z.url(),
    DATABASE_SSL_CA: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z
        .string()
        .transform(normalizePem)
        .refine(
          (value) => PEM_CERTIFICATES.test(value),
          "DATABASE_SSL_CA precisa conter só certificados PEM completos (de -----BEGIN CERTIFICATE----- a -----END CERTIFICATE-----), sem aspas.",
        )
        .optional(),
    ),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(20).default(5),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32, "BETTER_AUTH_SECRET precisa de 32 caracteres ou mais.")
      .refine(
        (value) => !value.startsWith("troque-"),
        "BETTER_AUTH_SECRET ainda está com o valor de exemplo do .env.example.",
      ),
    BETTER_AUTH_URL: z.url(),
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    ORG_NAME: z.string().min(1).default("Eletra"),
    ORG_TIMEZONE: z
      .string()
      .default("America/Sao_Paulo")
      .refine(isValidTimeZone, "ORG_TIMEZONE não é um fuso IANA válido."),
    AUTH_RATE_LIMIT_DISABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
  })
  .refine(
    (value) =>
      !(value.VERCEL_ENV && !value.BETTER_AUTH_URL.startsWith("https://")),
    {
      message: "BETTER_AUTH_URL precisa começar com https:// na Vercel.",
      path: ["BETTER_AUTH_URL"],
    },
  )
  .refine(
    (value) =>
      !(
        (value.VERCEL_ENV === "preview" || value.VERCEL_ENV === "production") &&
        !value.DATABASE_SSL_CA
      ),
    {
      message:
        "DATABASE_SSL_CA é obrigatória na Vercel (preview e production): a conexão com o banco precisa de TLS verificado.",
      path: ["DATABASE_SSL_CA"],
    },
  )
  .refine(
    (value) => !(value.DATABASE_SSL_CA && urlHasSslParams(value.DATABASE_URL)),
    {
      message:
        "DATABASE_URL não pode ter sslmode, sslrootcert, sslcert, sslkey, ssl nem sslnegotiation quando DATABASE_SSL_CA está definida: no pg, os parâmetros da URL anulariam a CA.",
      path: ["DATABASE_URL"],
    },
  )
  .refine(
    (value) =>
      !(value.NODE_ENV === "production" && value.AUTH_RATE_LIMIT_DISABLED),
    {
      message: "AUTH_RATE_LIMIT_DISABLED não pode ser usado em produção.",
      path: ["AUTH_RATE_LIMIT_DISABLED"],
    },
  );

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map(
      (issue) => `- ${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(`Variáveis de ambiente inválidas:\n${issues.join("\n")}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);

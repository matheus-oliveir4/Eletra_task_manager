import { z } from "zod";
import { MATRICULA_REGEX } from "@/lib/matricula";
import { ASSIGNABLE_ROLES } from "@/lib/roles";

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const matriculaSchema = z
  .string()
  .trim()
  .min(3, "A matrícula deve ter ao menos 3 caracteres.")
  .max(30, "A matrícula deve ter no máximo 30 caracteres.")
  .regex(
    MATRICULA_REGEX,
    "Use letras sem acento, números, ponto, hífen ou sublinhado (sem ponto no início, no fim ou repetido).",
  );

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Informe o nome.")
  .max(120, "O nome deve ter no máximo 120 caracteres.");

export const contactEmailSchema = z
  .string()
  .trim()
  .pipe(z.union([z.literal(""), z.email("Informe um e-mail válido.")]))
  .optional()
  .transform((value) => (value ? value : null));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `A senha deve ter ao menos ${PASSWORD_MIN} caracteres.`)
  .max(PASSWORD_MAX, `A senha deve ter no máximo ${PASSWORD_MAX} caracteres.`);

const roleSchema = z.enum(ASSIGNABLE_ROLES, {
  error: "Escolha um papel válido.",
});
const idSchema = z.string().min(1).max(64);
const versionSchema = z.coerce
  .number()
  .int("Versão inválida.")
  .positive("Versão inválida.")
  .max(2_147_483_647, "Versão inválida.");

export const createUserSchema = z.object({
  matricula: matriculaSchema,
  name: nameSchema,
  role: roleSchema,
  contactEmail: contactEmailSchema,
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  userId: idSchema,
  version: versionSchema,
  name: nameSchema,
  role: roleSchema,
  contactEmail: contactEmailSchema,
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const userVersionSchema = z.object({
  userId: idSchema,
  version: versionSchema,
});
export type UserVersionInput = z.infer<typeof userVersionSchema>;

export const userIdSchema = z.object({ userId: idSchema });
export const linkIdSchema = z.object({ linkId: idSchema });

export const setPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não conferem.",
    path: ["confirmPassword"],
  });

export const changeOwnPasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Informe a senha atual.")
      .max(
        PASSWORD_MAX,
        `A senha deve ter no máximo ${PASSWORD_MAX} caracteres.`,
      ),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não conferem.",
    path: ["confirmPassword"],
  });

export const updateProfileSchema = z.object({
  version: versionSchema,
  name: nameSchema,
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const accessLinkArgsSchema = z.object({
  purpose: z.enum(["INVITE", "PASSWORD_RESET"]),
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export const loginSchema = z.object({
  matricula: z.string().trim().min(1, "Informe a matrícula."),
  password: z.string().min(1, "Informe a senha."),
});

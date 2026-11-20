import { z } from "zod";

export const idSchema = z.string().min(1).max(64);

export const versionSchema = z.coerce
  .number()
  .int("Versão inválida.")
  .positive("Versão inválida.")
  .max(2_147_483_647, "Versão inválida.");

/** Nome de equipe, espaço ou pasta: 2 a 80 caracteres, aparado. */
export const shortNameSchema = z
  .string()
  .trim()
  .min(2, "Informe um nome com ao menos 2 caracteres.")
  .max(80, "O nome deve ter no máximo 80 caracteres.");

/** Descrição opcional até 500 caracteres; vazia (ou só espaços) vira null. */
export const optionalDescriptionSchema = z
  .string()
  .trim()
  .max(500, "A descrição deve ter no máximo 500 caracteres.")
  .optional()
  .transform((value) => (value ? value : null));

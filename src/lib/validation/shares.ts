import { z } from "zod";
import { PERMISSION_LEVELS } from "@/lib/permission-levels";
import { idSchema, versionSchema } from "@/lib/validation/common";

const levelSchema = z.enum(PERMISSION_LEVELS, "Escolha um nível válido.");

/** Caixa de seleção ("on" marcada, ausente desmarcada) ou booleano das chamadas diretas. */
const financeSchema = z
  .union([z.boolean(), z.literal("on")], "Valor inválido.")
  .optional()
  .transform((value) => value === true || value === "on");

const TARGET_REQUIRED = "Escolha com quem compartilhar.";

export const SHARE_TARGET_TYPES = ["user", "team"] as const;
export type ShareTargetType = (typeof SHARE_TARGET_TYPES)[number];

export const shareProjectSchema = z.object({
  projectId: idSchema,
  targetType: z.enum(SHARE_TARGET_TYPES, "Escolha pessoa ou equipe."),
  targetId: z
    .string(TARGET_REQUIRED)
    .min(1, TARGET_REQUIRED)
    .max(64, TARGET_REQUIRED),
  level: levelSchema,
  finance: financeSchema,
});
export type ShareProjectInput = z.infer<typeof shareProjectSchema>;

export const updateShareSchema = z.object({
  shareId: idSchema,
  version: versionSchema,
  level: levelSchema,
  finance: financeSchema,
});
export type UpdateShareInput = z.infer<typeof updateShareSchema>;

export const revokeShareSchema = z.object({
  shareId: idSchema,
  version: versionSchema,
});
export type RevokeShareInput = z.infer<typeof revokeShareSchema>;

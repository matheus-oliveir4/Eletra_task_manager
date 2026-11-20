import { z } from "zod";
import {
  idSchema,
  optionalDescriptionSchema,
  shortNameSchema,
  versionSchema,
} from "@/lib/validation/common";

export const teamFormSchema = z.object({
  name: shortNameSchema,
  description: optionalDescriptionSchema,
});

export const createTeamSchema = teamFormSchema;
export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = teamFormSchema.extend({
  teamId: idSchema,
  version: versionSchema,
});
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;

export const teamVersionSchema = z.object({
  teamId: idSchema,
  version: versionSchema,
});
export type TeamVersionInput = z.infer<typeof teamVersionSchema>;

export const teamMemberSchema = z.object({
  teamId: idSchema,
  userId: idSchema,
});
export type TeamMemberInput = z.infer<typeof teamMemberSchema>;

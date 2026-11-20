import { z } from "zod";
import {
  idSchema,
  optionalDescriptionSchema,
  shortNameSchema,
  versionSchema,
} from "@/lib/validation/common";

export const spaceFormSchema = z.object({
  name: shortNameSchema,
  description: optionalDescriptionSchema,
});

export const createSpaceSchema = spaceFormSchema;
export type CreateSpaceInput = z.infer<typeof createSpaceSchema>;

export const updateSpaceSchema = spaceFormSchema.extend({
  spaceId: idSchema,
  version: versionSchema,
});
export type UpdateSpaceInput = z.infer<typeof updateSpaceSchema>;

export const spaceVersionSchema = z.object({
  spaceId: idSchema,
  version: versionSchema,
});
export type SpaceVersionInput = z.infer<typeof spaceVersionSchema>;

export const createFolderSchema = z.object({
  spaceId: idSchema,
  name: shortNameSchema,
});
export type CreateFolderInput = z.infer<typeof createFolderSchema>;

export const renameFolderSchema = z.object({
  folderId: idSchema,
  version: versionSchema,
  name: shortNameSchema,
});
export type RenameFolderInput = z.infer<typeof renameFolderSchema>;

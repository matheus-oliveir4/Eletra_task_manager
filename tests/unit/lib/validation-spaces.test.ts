import { describe, expect, it } from "vitest";
import {
  createFolderSchema,
  createSpaceSchema,
  renameFolderSchema,
  spaceVersionSchema,
  updateSpaceSchema,
} from "@/lib/validation/spaces";

describe("validação de espaços e pastas", () => {
  it("apara o nome e converte descrição vazia em null", () => {
    expect(
      createSpaceSchema.parse({ name: "  Obras  ", description: "  " }),
    ).toEqual({ name: "Obras", description: null });
  });

  it("recusa nome curto ou longo e descrição longa", () => {
    expect(createSpaceSchema.safeParse({ name: "a" }).success).toBe(false);
    expect(createSpaceSchema.safeParse({ name: "x".repeat(81) }).success).toBe(
      false,
    );
    expect(
      createSpaceSchema.safeParse({
        name: "Obras",
        description: "x".repeat(501),
      }).success,
    ).toBe(false);
  });

  it("edição e versão exigem spaceId e versão válida", () => {
    expect(
      updateSpaceSchema.parse({ spaceId: "s1", version: "2", name: "Obras" }),
    ).toEqual({ spaceId: "s1", version: 2, name: "Obras", description: null });
    expect(
      updateSpaceSchema.safeParse({
        spaceId: "s1",
        version: "0",
        name: "Obras",
      }).success,
    ).toBe(false);
    expect(spaceVersionSchema.parse({ spaceId: "s1", version: 1 })).toEqual({
      spaceId: "s1",
      version: 1,
    });
    expect(spaceVersionSchema.safeParse({ version: 1 }).success).toBe(false);
  });

  it("pasta: criar e renomear", () => {
    expect(
      createFolderSchema.parse({ spaceId: "s1", name: " Fase 1 " }),
    ).toEqual({ spaceId: "s1", name: "Fase 1" });
    expect(
      createFolderSchema.safeParse({ spaceId: "s1", name: "a" }).success,
    ).toBe(false);
    expect(
      renameFolderSchema.parse({
        folderId: "f1",
        version: "4",
        name: "Fase 2",
      }),
    ).toEqual({ folderId: "f1", version: 4, name: "Fase 2" });
    expect(
      renameFolderSchema.safeParse({
        folderId: "f1",
        version: "x",
        name: "Fase",
      }).success,
    ).toBe(false);
  });
});

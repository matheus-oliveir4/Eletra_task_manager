import { describe, expect, it } from "vitest";
import {
  revokeShareSchema,
  shareProjectSchema,
  updateShareSchema,
} from "@/lib/validation/shares";

const pathsOf = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
}) => result.error?.issues.map((issue) => issue.path[0]) ?? [];

describe("validação de compartilhamento", () => {
  it("aceita o formulário de compartilhar; Financeiro marcado vira true", () => {
    expect(
      shareProjectSchema.parse({
        projectId: "p1",
        targetType: "team",
        targetId: "t1",
        level: "EDIT",
        finance: "on",
      }),
    ).toEqual({
      projectId: "p1",
      targetType: "team",
      targetId: "t1",
      level: "EDIT",
      finance: true,
    });
  });

  it("Financeiro ausente vira false", () => {
    expect(
      shareProjectSchema.parse({
        projectId: "p1",
        targetType: "user",
        targetId: "u1",
        level: "VIEW",
      }).finance,
    ).toBe(false);
  });

  it("recusa alvo, tipo, nível e Financeiro inválidos", () => {
    const result = shareProjectSchema.safeParse({
      projectId: "p1",
      targetType: "group",
      targetId: "",
      level: "OWNER",
      finance: "talvez",
    });
    expect(result.success).toBe(false);
    expect(pathsOf(result)).toEqual(
      expect.arrayContaining(["targetType", "targetId", "level", "finance"]),
    );
  });

  it("recusa projeto ausente", () => {
    const result = shareProjectSchema.safeParse({
      targetType: "user",
      targetId: "u1",
      level: "VIEW",
    });
    expect(pathsOf(result)).toContain("projectId");
  });

  it("mudar nível: aceita booleano e versão em texto", () => {
    expect(
      updateShareSchema.parse({
        shareId: "s1",
        version: "3",
        level: "COMMENT",
        finance: false,
      }),
    ).toEqual({ shareId: "s1", version: 3, level: "COMMENT", finance: false });
    expect(
      updateShareSchema.parse({
        shareId: "s1",
        version: 1,
        level: "ADMIN",
        finance: true,
      }).finance,
    ).toBe(true);
  });

  it("mudar nível: recusa versão e nível inválidos", () => {
    const result = updateShareSchema.safeParse({
      shareId: "s1",
      version: 0,
      level: "x",
      finance: false,
    });
    expect(pathsOf(result)).toEqual(
      expect.arrayContaining(["version", "level"]),
    );
  });

  it("revogar exige compartilhamento e versão", () => {
    expect(revokeShareSchema.parse({ shareId: "s1", version: 2 })).toEqual({
      shareId: "s1",
      version: 2,
    });
    expect(pathsOf(revokeShareSchema.safeParse({ version: 2 }))).toContain(
      "shareId",
    );
    expect(pathsOf(revokeShareSchema.safeParse({ shareId: "s1" }))).toContain(
      "version",
    );
  });
});

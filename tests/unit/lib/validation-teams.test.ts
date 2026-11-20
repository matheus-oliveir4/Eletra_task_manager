import { describe, expect, it } from "vitest";
import { nameKey } from "@/lib/projects";
import {
  createTeamSchema,
  teamMemberSchema,
  teamVersionSchema,
  updateTeamSchema,
} from "@/lib/validation/teams";

describe("nameKey", () => {
  it("apara e põe em minúsculas no pt-BR", () => {
    expect(nameKey("  Engenharia ELÉTRICA ")).toBe("engenharia elétrica");
  });
});

describe("validação de equipes", () => {
  it("apara o nome e converte descrição vazia em null", () => {
    expect(
      createTeamSchema.parse({ name: "  Engenharia  ", description: "" }),
    ).toEqual({ name: "Engenharia", description: null });
    expect(createTeamSchema.parse({ name: "Engenharia" }).description).toBe(
      null,
    );
    expect(
      createTeamSchema.parse({ name: "Eng", description: "  Projetos  " })
        .description,
    ).toBe("Projetos");
  });

  it("recusa nome curto ou longo e descrição longa", () => {
    const result = createTeamSchema.safeParse({
      name: " a ",
      description: "x".repeat(501),
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    const paths = result.error.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["name", "description"]));
    expect(createTeamSchema.safeParse({ name: "x".repeat(81) }).success).toBe(
      false,
    );
    expect(createTeamSchema.safeParse({ name: "x".repeat(80) }).success).toBe(
      true,
    );
  });

  it("edição exige teamId e versão válida", () => {
    expect(
      updateTeamSchema.parse({
        teamId: "t1",
        version: "3",
        name: "Eng",
        description: "",
      }),
    ).toEqual({ teamId: "t1", version: 3, name: "Eng", description: null });
    for (const version of ["0", "-1", "1.5", "abc", "2147483648"])
      expect(
        updateTeamSchema.safeParse({ teamId: "t1", version, name: "Eng" })
          .success,
      ).toBe(false);
    expect(
      updateTeamSchema.safeParse({ teamId: "", version: "1", name: "Eng" })
        .success,
    ).toBe(false);
  });

  it("versão e integrante", () => {
    expect(teamVersionSchema.parse({ teamId: "t1", version: 2 })).toEqual({
      teamId: "t1",
      version: 2,
    });
    expect(teamVersionSchema.safeParse({ teamId: "t1" }).success).toBe(false);
    expect(teamMemberSchema.parse({ teamId: "t1", userId: "u1" })).toEqual({
      teamId: "t1",
      userId: "u1",
    });
    expect(teamMemberSchema.safeParse({ teamId: "t1" }).success).toBe(false);
  });
});

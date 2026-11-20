import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  changeManagerSchema,
  createProjectSchema,
  parseProjectListFilters,
  projectVersionSchema,
  updateProjectSchema,
} from "@/lib/validation/projects";

const valid = {
  name: "  Subestação Norte  ",
  description: "",
  objective: "  ",
  scope: "Linha 1",
  spaceId: "s1",
  folderId: "",
  plannedStart: "",
  plannedEnd: "",
  priority: "MEDIUM",
  status: "PLANNED",
};

const errorsOf = (result: {
  success: boolean;
  error?: z.ZodError;
}): Record<string, string[] | undefined> =>
  result.error ? z.flattenError(result.error).fieldErrors : {};

describe("createProjectSchema", () => {
  it("apara o nome e converte opcionais vazios em null", () => {
    expect(createProjectSchema.parse(valid)).toEqual({
      name: "Subestação Norte",
      description: null,
      objective: null,
      scope: "Linha 1",
      spaceId: "s1",
      folderId: null,
      plannedStart: null,
      plannedEnd: null,
      priority: "MEDIUM",
      status: "PLANNED",
    });
  });

  it("aceita campos opcionais ausentes", () => {
    const parsed = createProjectSchema.parse({
      name: "Obra",
      spaceId: "s1",
      priority: "HIGH",
      status: "IN_PROGRESS",
    });
    expect(parsed).toMatchObject({
      description: null,
      folderId: null,
      plannedStart: null,
      plannedEnd: null,
    });
  });

  it("recusa nome curto ou longo e textos acima de 4000 caracteres", () => {
    expect(
      errorsOf(createProjectSchema.safeParse({ ...valid, name: "a" })),
    ).toHaveProperty("name");
    expect(
      errorsOf(
        createProjectSchema.safeParse({ ...valid, name: "x".repeat(121) }),
      ),
    ).toHaveProperty("name");
    for (const field of ["description", "objective", "scope"]) {
      expect(
        errorsOf(
          createProjectSchema.safeParse({
            ...valid,
            [field]: "x".repeat(4001),
          }),
        ),
      ).toHaveProperty(field);
    }
    expect(
      createProjectSchema.safeParse({ ...valid, scope: "x".repeat(4000) })
        .success,
    ).toBe(true);
  });

  it("exige espaço, com mensagem em português", () => {
    const errors = errorsOf(
      createProjectSchema.safeParse({ ...valid, spaceId: "" }),
    );
    expect(errors.spaceId?.[0]).toBe("Escolha um espaço.");
    expect(
      errorsOf(createProjectSchema.safeParse({ ...valid, spaceId: undefined }))
        .spaceId?.[0],
    ).toBe("Escolha um espaço.");
  });

  it("aceita datas AAAA-MM-DD e recusa formatos e dias inválidos", () => {
    expect(
      createProjectSchema.parse({
        ...valid,
        plannedStart: "2026-01-05",
        plannedEnd: "2026-03-31",
      }),
    ).toMatchObject({ plannedStart: "2026-01-05", plannedEnd: "2026-03-31" });
    for (const bad of ["05/01/2026", "2026-02-30", "2026-1-5", "amanhã"]) {
      expect(
        errorsOf(
          createProjectSchema.safeParse({ ...valid, plannedStart: bad }),
        ),
      ).toHaveProperty("plannedStart");
    }
  });

  it("recusa término anterior ao início, no campo plannedEnd", () => {
    const errors = errorsOf(
      createProjectSchema.safeParse({
        ...valid,
        plannedStart: "2026-03-10",
        plannedEnd: "2026-03-09",
      }),
    );
    expect(errors.plannedEnd).toEqual([
      "O término previsto não pode ser anterior ao início.",
    ]);
    expect(
      createProjectSchema.safeParse({
        ...valid,
        plannedStart: "2026-03-10",
        plannedEnd: "2026-03-10",
      }).success,
    ).toBe(true);
    expect(
      createProjectSchema.safeParse({ ...valid, plannedEnd: "2026-03-10" })
        .success,
    ).toBe(true);
  });

  it("recusa situação e prioridade fora do enum", () => {
    const errors = errorsOf(
      createProjectSchema.safeParse({
        ...valid,
        status: "ARCHIVED",
        priority: "",
      }),
    );
    expect(errors.status?.[0]).toBe("Escolha uma situação válida.");
    expect(errors.priority?.[0]).toBe("Escolha uma prioridade válida.");
  });
});

describe("updateProjectSchema", () => {
  it("exige projectId e versão, mantendo as regras dos campos", () => {
    expect(
      updateProjectSchema.parse({ ...valid, projectId: "p1", version: "3" }),
    ).toMatchObject({ projectId: "p1", version: 3, name: "Subestação Norte" });
    expect(updateProjectSchema.safeParse(valid).success).toBe(false);
    expect(
      errorsOf(
        updateProjectSchema.safeParse({
          ...valid,
          projectId: "p1",
          version: "1",
          plannedStart: "2026-03-10",
          plannedEnd: "2026-01-01",
        }),
      ),
    ).toHaveProperty("plannedEnd");
  });
});

describe("changeManagerSchema e projectVersionSchema", () => {
  it("validam ids e versão", () => {
    expect(
      changeManagerSchema.parse({
        projectId: "p1",
        version: "2",
        managerId: "u1",
      }),
    ).toEqual({ projectId: "p1", version: 2, managerId: "u1" });
    expect(
      changeManagerSchema.safeParse({ projectId: "p1", version: "2" }).success,
    ).toBe(false);
    expect(projectVersionSchema.parse({ projectId: "p1", version: 1 })).toEqual(
      { projectId: "p1", version: 1 },
    );
    expect(
      projectVersionSchema.safeParse({ projectId: "p1", version: "0" }).success,
    ).toBe(false);
  });
});

describe("parseProjectListFilters", () => {
  it("converte os parâmetros válidos", () => {
    expect(
      parseProjectListFilters({
        q: "  norte ",
        espaco: "s1",
        situacao: "PAUSED",
        arquivados: "1",
      }),
    ).toEqual({ q: "norte", spaceId: "s1", status: "PAUSED", archived: true });
  });

  it("ignora valores inválidos, arrays e vazios, um a um", () => {
    expect(
      parseProjectListFilters({
        q: "a".repeat(101),
        espaco: ["s1", "s2"],
        situacao: "ARCHIVED",
        arquivados: "sim",
      }),
    ).toEqual({ archived: false });
    expect(
      parseProjectListFilters({
        q: "  ",
        espaco: "",
        situacao: "DONE",
      }),
    ).toEqual({ status: "DONE", archived: false });
  });
});

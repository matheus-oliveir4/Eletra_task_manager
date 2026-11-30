import { describe, expect, it } from "vitest";
import { matriculaForRetry, personOption } from "../../e2e/identity";
import { MATRICULA_REGEX } from "@/lib/matricula";

describe("identidade E2E em retries", () => {
  it("usa uma matrícula válida e distinta a cada tentativa", () => {
    const attempts = [0, 1, 2].map((retry) =>
      matriculaForRetry("E2E1001", retry),
    );
    expect(new Set(attempts).size).toBe(attempts.length);
    for (const matricula of attempts) {
      expect(matricula).toMatch(MATRICULA_REGEX);
      expect(matricula.length).toBeLessThanOrEqual(30);
    }
  });

  it("escolhe a opção da pessoa pela matrícula, não pelo nome repetido entre tentativas", () => {
    const option = personOption("E2E4302R1");
    expect(option.test("Gabi Convidada Tarefa · E2E4302R1 (convidado)")).toBe(
      true,
    );
    expect(option.test("Gabi Convidada Tarefa · E2E4302R1")).toBe(true);
    expect(option.test("Gabi Convidada Tarefa · E2E4302R0 (convidado)")).toBe(
      false,
    );
    expect(option.test("Gabi Convidada Tarefa · E2E4302R10")).toBe(false);
    expect(option.test("Gabi Convidada Tarefa")).toBe(false);
  });
});

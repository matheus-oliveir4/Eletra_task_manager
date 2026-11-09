import { describe, expect, it } from "vitest";
import { matriculaForRetry } from "../../e2e/identity";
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
});

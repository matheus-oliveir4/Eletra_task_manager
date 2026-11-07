import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  displayMatricula,
  internalEmailFor,
  MATRICULA_REGEX,
  normalizeMatricula,
} from "@/lib/matricula";

describe("matrícula", () => {
  it("normaliza removendo espaços e usando minúsculas", () => {
    expect(normalizeMatricula("  Ab-123 ")).toBe("ab-123");
  });
  it("exibe em maiúsculas", () => {
    expect(displayMatricula(" ab-123 ")).toBe("AB-123");
  });
  it("gera e-mail interno no domínio reservado .invalid", () => {
    expect(internalEmailFor(" AB-123 ")).toBe("ab-123@usuarios.invalid");
  });
  const ACCEPTED = ["123", "ab.12", "A_B-9", "x".repeat(30)];
  it.each(ACCEPTED)("aceita %s", (value) => {
    expect(MATRICULA_REGEX.test(value)).toBe(true);
  });
  it("o e-mail interno de toda matrícula aceita é um e-mail válido", () => {
    for (const value of ACCEPTED) {
      expect(z.email().safeParse(internalEmailFor(value)).success).toBe(true);
    }
  });
  it.each(["12", "a b", "ação", "x".repeat(31), "a@b", ".ab1", "ab1.", "a..b"])(
    "recusa %s",
    (value) => {
      expect(MATRICULA_REGEX.test(value)).toBe(false);
    },
  );
});

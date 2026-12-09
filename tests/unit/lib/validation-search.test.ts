import { describe, expect, it } from "vitest";
import { searchUrl } from "@/lib/search";
import { searchSchema } from "@/lib/validation/search";

describe("searchSchema (R8)", () => {
  it("apara o termo e aceita de 2 a 100 caracteres", () => {
    expect(searchSchema.parse({ q: "  ab  " }).q).toBe("ab");
    expect(searchSchema.parse({ q: "a".repeat(100) }).q).toHaveLength(100);
  });

  it.each(["", " ", "a", "  a  ", "a".repeat(101)])(
    "recusa o termo %j",
    (q) => {
      expect(searchSchema.safeParse({ q }).success).toBe(false);
    },
  );

  it.each([
    ["T-12", 12],
    ["t-12", 12],
    ["#12", 12],
    ["12", 12],
    ["medidor 12", null],
  ])("reconhece o número em %j", (q, number) => {
    expect(searchSchema.parse({ q }).number).toBe(number);
  });

  it("sem termo, só vale com o projeto atual (consulta da permissão ao abrir)", () => {
    expect(searchSchema.parse({ projeto: "p1" })).toEqual({
      q: null,
      number: null,
      projectId: "p1",
    });
    expect(searchSchema.safeParse({}).success).toBe(false);
    expect(searchSchema.safeParse({ projeto: "x".repeat(65) }).success).toBe(
      false,
    );
  });
});

describe("searchUrl", () => {
  it("monta o endereço da rota só com o que foi informado", () => {
    expect(searchUrl("a&b", null)).toBe("/api/busca?q=a%26b");
    expect(searchUrl(null, "p1")).toBe("/api/busca?projeto=p1");
    expect(searchUrl("ab", "p1")).toBe("/api/busca?q=ab&projeto=p1");
  });
});

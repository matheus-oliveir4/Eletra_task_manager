import { describe, expect, it } from "vitest";
import { parseUserListFilters } from "@/lib/validation/user-list-filters";

describe("parseUserListFilters", () => {
  it("aceita filtros válidos e remove espaços da busca", () => {
    expect(
      parseUserListFilters({ q: "  Ana  ", role: "ADMIN", status: "ACTIVE" }),
    ).toEqual({ q: "Ana", role: "ADMIN", status: "ACTIVE" });
  });
  it("ignora array, valor inválido e busca longa", () => {
    expect(
      parseUserListFilters({
        q: "a".repeat(121),
        role: ["MASTER"],
        status: "OUTRO",
      }),
    ).toEqual({});
  });
  it("ignora parâmetros ausentes e strings vazias", () => {
    expect(
      parseUserListFilters({ q: "  ", role: "", status: undefined }),
    ).toEqual({});
  });
});

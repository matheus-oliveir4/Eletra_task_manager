import { describe, expect, it } from "vitest";
import {
  hasLevel,
  maxLevel,
  PERMISSION_LEVEL_LABELS,
  PERMISSION_LEVELS,
} from "@/lib/permission-levels";

describe("níveis de permissão", () => {
  it("respeita a ordem VIEW < COMMENT < EDIT < ADMIN", () => {
    expect(hasLevel("EDIT", "COMMENT")).toBe(true);
    expect(hasLevel("COMMENT", "EDIT")).toBe(false);
    expect(hasLevel("ADMIN", "ADMIN")).toBe(true);
    expect(hasLevel("VIEW", "ADMIN")).toBe(false);
  });

  it("maxLevel devolve o maior dos dois níveis", () => {
    expect(maxLevel("VIEW", "EDIT")).toBe("EDIT");
    expect(maxLevel("ADMIN", "COMMENT")).toBe("ADMIN");
    expect(maxLevel("COMMENT", "COMMENT")).toBe("COMMENT");
  });

  it("tem rótulo em português para cada nível", () => {
    expect(
      PERMISSION_LEVELS.map((level) => PERMISSION_LEVEL_LABELS[level]),
    ).toEqual(["Ver", "Comentar", "Editar", "Administrar"]);
  });
});

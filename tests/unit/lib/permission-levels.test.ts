import { describe, expect, it } from "vitest";
import { hasLevel } from "@/lib/permission-levels";

describe("níveis de permissão", () => {
  it("respeita a ordem VIEW < COMMENT < EDIT < ADMIN", () => {
    expect(hasLevel("EDIT", "COMMENT")).toBe(true);
    expect(hasLevel("COMMENT", "EDIT")).toBe(false);
    expect(hasLevel("ADMIN", "ADMIN")).toBe(true);
    expect(hasLevel("VIEW", "ADMIN")).toBe(false);
  });
});

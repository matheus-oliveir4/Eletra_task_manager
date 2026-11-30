import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : entry.name.endsWith(".tsx")
        ? [join(dir, entry.name)]
        : [],
  );

describe("controles de seleção do design system", () => {
  it("não usa select, checkbox nem radio nativos em src/ (use SelectField, PersonField, Checkbox e RadioGroup)", () => {
    const native = /<select\b|type="checkbox"|type="radio"/;
    const offenders = files("src").filter((file) =>
      native.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("a varredura acha um controle nativo", () => {
    const native = /<select\b|type="checkbox"|type="radio"/;
    expect(native.test('<input type="checkbox" />')).toBe(true);
    expect(native.test('<select name="x">')).toBe(true);
    expect(native.test('<input type="hidden" />')).toBe(false);
  });
});

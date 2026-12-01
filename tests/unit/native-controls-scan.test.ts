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

/** `<select>` e `type="checkbox"`/`type="radio"` em qualquer forma de aspas (também `type={"..."}`). */
const NATIVE = /<select\b|type=\{?["'](checkbox|radio)["']/;

describe("controles de seleção do design system", () => {
  it("não usa select, checkbox nem radio nativos em src/ (use SelectField, PersonField, Checkbox e RadioGroup)", () => {
    const offenders = files("src").filter((file) =>
      NATIVE.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("a varredura acha um controle nativo", () => {
    expect(NATIVE.test('<input type="checkbox" />')).toBe(true);
    expect(NATIVE.test("<input type='radio' />")).toBe(true);
    expect(NATIVE.test('<input type={"checkbox"} />')).toBe(true);
    expect(NATIVE.test('<select name="x">')).toBe(true);
    expect(NATIVE.test('<input type="hidden" />')).toBe(false);
  });
});

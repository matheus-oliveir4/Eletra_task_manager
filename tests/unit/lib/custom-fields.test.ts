import { describe, expect, it } from "vitest";
import {
  CUSTOM_FIELD_TYPES,
  CUSTOM_FIELD_TYPE_LABELS,
  MAX_MULTI_SELECT_OPTIONS,
  fieldNumberInput,
  fieldRawValue,
  formatFieldNumber,
  parseFieldValue,
  uniqueCopyName,
  type CustomFieldType,
  type FieldValueData,
} from "@/lib/custom-fields";

const options = ["o1", "o2", "o3"];

const ok = (value: unknown) => ({ ok: true, value });
const fail = (type: Parameters<typeof parseFieldValue>[0], raw: string) => {
  const result = parseFieldValue(type, raw, options);
  expect(result.ok).toBe(false);
  return result.ok ? "" : result.error;
};

describe("CUSTOM_FIELD_TYPE_LABELS", () => {
  it("tem um rótulo para cada tipo", () => {
    expect(Object.keys(CUSTOM_FIELD_TYPE_LABELS).sort()).toEqual(
      [...CUSTOM_FIELD_TYPES].sort(),
    );
  });
});

describe("parseFieldValue — texto", () => {
  it("apara o texto e grava em textValue", () => {
    expect(parseFieldValue("TEXT", "  Olá  ", options)).toEqual(
      ok({ textValue: "Olá" }),
    );
  });

  it("vazio ou só espaços apaga o valor", () => {
    expect(parseFieldValue("TEXT", "", options)).toEqual(ok(null));
    expect(parseFieldValue("TEXT", "   ", options)).toEqual(ok(null));
  });

  it("aceita 1 000 caracteres e recusa 1 001", () => {
    expect(parseFieldValue("TEXT", "x".repeat(1000), options)).toEqual(
      ok({ textValue: "x".repeat(1000) }),
    );
    expect(fail("TEXT", "x".repeat(1001))).toMatch(/1\.000/);
  });
});

describe("parseFieldValue — número", () => {
  it("aceita vírgula ou ponto e normaliza para ponto", () => {
    expect(parseFieldValue("NUMBER", "1,5", options)).toEqual(
      ok({ numberValue: "1.5" }),
    );
    expect(parseFieldValue("NUMBER", " 2.25 ", options)).toEqual(
      ok({ numberValue: "2.25" }),
    );
  });

  it("aceita negativo; tira zeros à esquerda e decimais zerados (como o Decimal lê)", () => {
    expect(parseFieldValue("NUMBER", "-3", options)).toEqual(
      ok({ numberValue: "-3" }),
    );
    expect(parseFieldValue("NUMBER", "007,10", options)).toEqual(
      ok({ numberValue: "7.1" }),
    );
    expect(parseFieldValue("NUMBER", "2,000", options)).toEqual(
      ok({ numberValue: "2" }),
    );
    expect(parseFieldValue("NUMBER", "-0", options)).toEqual(
      ok({ numberValue: "0" }),
    );
  });

  it("aceita 14 dígitos inteiros e 4 decimais", () => {
    expect(parseFieldValue("NUMBER", "12345678901234,1234", options)).toEqual(
      ok({ numberValue: "12345678901234.1234" }),
    );
  });

  it("recusa 15 dígitos inteiros, 5 decimais, letras e separador de milhar", () => {
    for (const raw of [
      "123456789012345",
      "1,12345",
      "abc",
      "1.000,50",
      "1e3",
      ",5",
      "5,",
      "+5",
    ]) {
      expect(fail("NUMBER", raw)).toMatch(/número/);
    }
  });

  it("vazio apaga o valor", () => {
    expect(parseFieldValue("NUMBER", "  ", options)).toEqual(ok(null));
  });
});

describe("parseFieldValue — data", () => {
  it("aceita AAAA-MM-DD válida", () => {
    expect(parseFieldValue("DATE", "2026-02-28", options)).toEqual(
      ok({ dateValue: "2026-02-28" }),
    );
    expect(parseFieldValue("DATE", "2028-02-29", options)).toEqual(
      ok({ dateValue: "2028-02-29" }),
    );
  });

  it("recusa dia inexistente e outro formato", () => {
    for (const raw of ["2026-02-30", "2026-13-01", "01/02/2026", "2026-1-1"]) {
      expect(fail("DATE", raw)).toMatch(/data/);
    }
  });

  it("vazio apaga o valor", () => {
    expect(parseFieldValue("DATE", "", options)).toEqual(ok(null));
  });
});

describe("parseFieldValue — caixa de seleção", () => {
  it('"true" grava true; "false" ou vazio apagam', () => {
    expect(parseFieldValue("CHECKBOX", "true", options)).toEqual(
      ok({ booleanValue: true }),
    );
    expect(parseFieldValue("CHECKBOX", "false", options)).toEqual(ok(null));
    expect(parseFieldValue("CHECKBOX", "", options)).toEqual(ok(null));
  });

  it("recusa outro texto", () => {
    expect(fail("CHECKBOX", "sim")).toMatch(/inválido/);
  });
});

describe("parseFieldValue — seleção única", () => {
  it("grava a opção escolhida", () => {
    expect(parseFieldValue("SINGLE_SELECT", "o2", options)).toEqual(
      ok({ optionIds: ["o2"] }),
    );
  });

  it("vazio apaga o valor", () => {
    expect(parseFieldValue("SINGLE_SELECT", "", options)).toEqual(ok(null));
  });

  it("recusa mais de uma opção e opção fora da lista", () => {
    expect(fail("SINGLE_SELECT", "o1,o2")).toMatch(/uma opção/);
    expect(fail("SINGLE_SELECT", "outro")).toMatch(/opção/);
  });
});

describe("parseFieldValue — seleção múltipla", () => {
  it("grava as opções na ordem enviada, sem espaços", () => {
    expect(parseFieldValue("MULTI_SELECT", "o3, o1", options)).toEqual(
      ok({ optionIds: ["o3", "o1"] }),
    );
  });

  it("vazio apaga o valor", () => {
    expect(parseFieldValue("MULTI_SELECT", "", options)).toEqual(ok(null));
    expect(parseFieldValue("MULTI_SELECT", " , ", options)).toEqual(ok(null));
  });

  it("recusa repetida, fora da lista e acima do limite", () => {
    expect(fail("MULTI_SELECT", "o1,o1")).toMatch(/repetida/);
    expect(fail("MULTI_SELECT", "o1,x")).toMatch(/opção/);
    const many = Array.from(
      { length: MAX_MULTI_SELECT_OPTIONS + 1 },
      (_, i) => `m${i}`,
    );
    const result = parseFieldValue("MULTI_SELECT", many.join(","), many);
    expect(result).toEqual({
      ok: false,
      error: `Escolha no máximo ${MAX_MULTI_SELECT_OPTIONS} opções.`,
    });
    expect(
      parseFieldValue("MULTI_SELECT", many.slice(1).join(","), many),
    ).toEqual(ok({ optionIds: many.slice(1) }));
  });
});

describe("uniqueCopyName", () => {
  const keyOf = (name: string) => name.toLowerCase();

  it("mantém o nome livre e numera o repetido sem diferenciar maiúsculas", () => {
    expect(uniqueCopyName("Cliente", new Set(), keyOf)).toBe("Cliente");
    expect(uniqueCopyName("Cliente", new Set(["cliente"]), keyOf)).toBe(
      "Cliente (2)",
    );
    expect(
      uniqueCopyName("CLIENTE", new Set(["cliente", "cliente (2)"]), keyOf),
    ).toBe("CLIENTE (3)");
  });

  it("corta o nome para o sufixo caber em 60 caracteres", () => {
    const long = "x".repeat(60);
    const copy = uniqueCopyName(long, new Set([long]), keyOf);
    expect(copy).toBe(`${"x".repeat(56)} (2)`);
    expect(copy).toHaveLength(60);
  });
});

describe("formatFieldNumber e fieldNumberInput", () => {
  it("mostra o número gravado no formato brasileiro, sem perder dígitos", () => {
    expect(formatFieldNumber("1250.75")).toBe("1.250,75");
    expect(formatFieldNumber("-1234567.5")).toBe("-1.234.567,5");
    expect(formatFieldNumber("99999999999999.9999")).toBe(
      "99.999.999.999.999,9999",
    );
    expect(formatFieldNumber("7")).toBe("7");
    expect(formatFieldNumber("0.25")).toBe("0,25");
    expect(formatFieldNumber("-100")).toBe("-100");
  });

  it("preenche o campo com vírgula e sem separador de milhar (o que parseFieldValue aceita)", () => {
    expect(fieldNumberInput("1250.75")).toBe("1250,75");
    expect(fieldNumberInput("-3")).toBe("-3");
    const parsed = parseFieldValue("NUMBER", fieldNumberInput("1250.75"), []);
    expect(parsed).toEqual({ ok: true, value: { numberValue: "1250.75" } });
  });
});

describe("fieldRawValue", () => {
  it("devolve o valor como o formulário o envia, e parseFieldValue o aceita de volta", () => {
    const cases: Array<[CustomFieldType, FieldValueData, string]> = [
      ["TEXT", { textValue: "Revisar\nlinha 2" }, "Revisar\nlinha 2"],
      ["NUMBER", { numberValue: "1250.75" }, "1250,75"],
      ["DATE", { dateValue: "2026-12-24" }, "2026-12-24"],
      ["CHECKBOX", { booleanValue: true }, "true"],
      ["SINGLE_SELECT", { optionIds: ["o1"] }, "o1"],
      ["MULTI_SELECT", { optionIds: ["o1", "o3"] }, "o1,o3"],
    ];
    for (const [type, value, raw] of cases) {
      expect(fieldRawValue(type, value)).toBe(raw);
      expect(parseFieldValue(type, raw, options)).toEqual({ ok: true, value });
    }
  });

  it("sem valor: vazio, e a caixa de seleção desmarcada é 'false'", () => {
    expect(fieldRawValue("TEXT", null)).toBe("");
    expect(fieldRawValue("MULTI_SELECT", null)).toBe("");
    expect(fieldRawValue("CHECKBOX", null)).toBe("false");
  });
});

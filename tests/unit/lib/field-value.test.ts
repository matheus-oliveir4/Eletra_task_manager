import { describe, expect, it } from "vitest";
import {
  EMPTY_VALUE,
  fromRadix,
  initialValue,
  matchesSearch,
  resolveValue,
  toRadix,
} from "@/components/forms/field-value";

describe("valor dos campos de seleção", () => {
  it("traduz o vazio para a sentinela do Radix e de volta", () => {
    expect(toRadix("")).toBe(EMPTY_VALUE);
    expect(fromRadix(EMPTY_VALUE)).toBe("");
    expect(toRadix("abc")).toBe("abc");
    expect(fromRadix("abc")).toBe("abc");
  });

  it("começa no defaultValue ou, como o nativo, na primeira opção habilitada", () => {
    const options = [
      { value: "a", label: "A", disabled: true },
      { value: "b", label: "B" },
    ];
    expect(initialValue("x", options)).toBe("x");
    expect(initialValue(undefined, options)).toBe("b");
    expect(initialValue(undefined, [])).toBe("");
  });

  it("busca sem diferenciar acento nem maiúsculas, em qualquer parte do rótulo", () => {
    expect(matchesSearch("João Câmara · E2E0007", "joao")).toBe(true);
    expect(matchesSearch("João Câmara · E2E0007", "CAMARA")).toBe(true);
    expect(matchesSearch("João Câmara · E2E0007", "e2e0007")).toBe(true);
    expect(matchesSearch("João Câmara · E2E0007", "maria")).toBe(false);
    expect(matchesSearch("João Câmara", "  ")).toBe(true);
  });

  it("valor fora da lista vira a primeira opção habilitada, como o nativo", () => {
    const options = [
      { value: "", label: "Sem pasta" },
      { value: "f1", label: "Fase 1" },
    ];
    expect(resolveValue("f1", options)).toBe("f1");
    expect(resolveValue("f9", options)).toBe("");
    expect(resolveValue("f9", [])).toBe("f9");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { getUiPrefs } from "@/server/ui-prefs";

let jar: Record<string, string> = {};
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name in jar ? { name, value: jar[name] } : undefined,
  }),
}));

beforeEach(() => {
  jar = {};
});

describe("getUiPrefs", () => {
  it("sem cookies, devolve os padrões", async () => {
    await expect(getUiPrefs()).resolves.toEqual({
      barra: "aberta",
      densidade: "confortavel",
    });
  });

  it("lê os valores válidos dos cookies", async () => {
    jar = { "eletra-barra": "recolhida", "eletra-densidade": "compacta" };
    await expect(getUiPrefs()).resolves.toEqual({
      barra: "recolhida",
      densidade: "compacta",
    });
  });

  it("valor inválido cai no padrão", async () => {
    jar = { "eletra-barra": "<script>", "eletra-densidade": "x" };
    await expect(getUiPrefs()).resolves.toEqual({
      barra: "aberta",
      densidade: "confortavel",
    });
  });
});

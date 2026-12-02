import { describe, expect, it } from "vitest";
import {
  DENSITY_COOKIE,
  parseDensity,
  parseSidebarState,
  prefCookie,
  SIDEBAR_COOKIE,
} from "@/lib/ui-prefs";

describe("preferências de interface", () => {
  it("usa os nomes de cookie combinados", () => {
    expect(SIDEBAR_COOKIE).toBe("eletra-barra");
    expect(DENSITY_COOKIE).toBe("eletra-densidade");
  });

  it.each(["aberta", "recolhida"] as const)(
    "barra lateral aceita %s",
    (value) => {
      expect(parseSidebarState(value)).toBe(value);
    },
  );

  it.each([undefined, "", "fechada", "ABERTA", " recolhida"])(
    "barra lateral com valor ausente ou inválido (%s) cai em aberta",
    (value) => {
      expect(parseSidebarState(value)).toBe("aberta");
    },
  );

  it.each(["confortavel", "compacta"] as const)(
    "densidade aceita %s",
    (value) => {
      expect(parseDensity(value)).toBe(value);
    },
  );

  it.each([undefined, "", "confortável", "grande"])(
    "densidade com valor ausente ou inválido (%s) cai em confortavel",
    (value) => {
      expect(parseDensity(value)).toBe("confortavel");
    },
  );

  it("serializa o cookie com path=/, SameSite=Lax e validade de um ano", () => {
    expect(prefCookie(SIDEBAR_COOKIE, "recolhida")).toBe(
      "eletra-barra=recolhida; path=/; max-age=31536000; SameSite=Lax",
    );
    expect(prefCookie(DENSITY_COOKIE, "compacta")).toBe(
      "eletra-densidade=compacta; path=/; max-age=31536000; SameSite=Lax",
    );
  });
});

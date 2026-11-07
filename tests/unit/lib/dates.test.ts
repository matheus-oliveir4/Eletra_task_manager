import { describe, expect, it } from "vitest";
import { formatDateTime, timeZoneOffsetMinutes, timeZonesDiffer } from "@/lib/dates";

const instant = new Date("2026-11-07T15:30:00Z");

describe("datas", () => {
  it("formata no fuso informado", () => {
    const text = formatDateTime(instant, "America/Sao_Paulo");
    expect(text).toContain("07/11/2026");
    expect(text).toContain("12:30");
  });
  it("calcula o deslocamento em minutos", () => {
    expect(timeZoneOffsetMinutes("America/Sao_Paulo", instant)).toBe(-180);
    expect(timeZoneOffsetMinutes("UTC", instant)).toBe(0);
  });
  it("fusos com o mesmo deslocamento não diferem", () => {
    expect(timeZonesDiffer("America/Sao_Paulo", "America/Bahia", instant)).toBe(false);
    expect(timeZonesDiffer("America/Sao_Paulo", "America/Manaus", instant)).toBe(true);
  });
});

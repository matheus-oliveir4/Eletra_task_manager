import { describe, expect, it } from "vitest";
import {
  dateOnlyToDate,
  dateToDateOnly,
  formatDateOnly,
  formatDateTime,
  localDateTimeToUtc,
  utcToLocalDateTime,
  timeZoneOffsetMinutes,
  timeZonesDiffer,
} from "@/lib/dates";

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
  it.each([
    ["Asia/Kolkata", 330],
    ["Asia/Kathmandu", 345],
    ["America/Sao_Paulo", -180],
    ["UTC", 0],
  ] as const)("deslocamento de %s é %i", (zone, minutes) => {
    expect(timeZoneOffsetMinutes(zone, instant)).toBe(minutes);
  });
  it("respeita o horário de verão", () => {
    expect(
      timeZoneOffsetMinutes(
        "America/New_York",
        new Date("2026-07-01T12:00:00Z"),
      ),
    ).toBe(-240);
    expect(
      timeZoneOffsetMinutes(
        "America/New_York",
        new Date("2026-01-15T12:00:00Z"),
      ),
    ).toBe(-300);
  });
  it("fusos com o mesmo deslocamento não diferem", () => {
    expect(timeZonesDiffer("America/Sao_Paulo", "America/Bahia", instant)).toBe(
      false,
    );
    expect(
      timeZonesDiffer("America/Sao_Paulo", "America/Manaus", instant),
    ).toBe(true);
  });
});

describe("datas sem horário (coluna date)", () => {
  it("convertem AAAA-MM-DD para meia-noite UTC e de volta, sem deslocar o dia", () => {
    const date = dateOnlyToDate("2026-03-01");
    expect(date.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(dateToDateOnly(date)).toBe("2026-03-01");
    expect(dateToDateOnly(null)).toBeNull();
    expect(dateOnlyToDate(null)).toBeNull();
  });

  it("formatam em dd/mm/aaaa independente do fuso", () => {
    expect(formatDateOnly("2026-03-01")).toBe("01/03/2026");
  });
});

describe("data e hora local para UTC", () => {
  it("converte data e hora locais do fuso em instante UTC", () => {
    expect(
      localDateTimeToUtc("2026-12-21T09:30", "America/Sao_Paulo").toISOString(),
    ).toBe("2026-12-21T12:30:00.000Z");
    expect(localDateTimeToUtc("2026-12-21T09:30", "UTC").toISOString()).toBe(
      "2026-12-21T09:30:00.000Z",
    );
  });

  it("converte o instante de volta para data e hora locais do fuso", () => {
    const instant = new Date("2026-12-21T12:30:00Z");
    expect(utcToLocalDateTime(instant, "America/Sao_Paulo")).toBe(
      "2026-12-21T09:30",
    );
    expect(utcToLocalDateTime(instant, "UTC")).toBe("2026-12-21T12:30");
    // Meia-noite sai como 00:00 (não 24:00) e a ida e volta é exata.
    const midnight = localDateTimeToUtc(
      "2026-12-22T00:00",
      "America/Sao_Paulo",
    );
    expect(utcToLocalDateTime(midnight, "America/Sao_Paulo")).toBe(
      "2026-12-22T00:00",
    );
  });
});

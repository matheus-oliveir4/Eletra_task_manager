import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TimeZoneNotice } from "@/components/time-zone-notice";

/** Simula o fuso do navegador: só `Intl.DateTimeFormat()` sem opções é alterado. */
function browserZone(zone: string) {
  const Original = Intl.DateTimeFormat;
  vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (
    locale?: string | string[],
    options?: Intl.DateTimeFormatOptions,
  ) {
    const real = new Original(locale, options);
    if (options === undefined) {
      return {
        resolvedOptions: () => ({ ...real.resolvedOptions(), timeZone: zone }),
      } as Intl.DateTimeFormat;
    }
    return real;
  } as unknown as typeof Intl.DateTimeFormat);
}

afterEach(() => vi.restoreAllMocks());

describe("TimeZoneNotice", () => {
  it("não mostra nada quando o fuso do dispositivo é igual ao da organização", () => {
    browserZone("America/Sao_Paulo");
    const { container } = render(
      <TimeZoneNotice orgTimeZone="America/Sao_Paulo" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("avisa quando os fusos diferem", () => {
    browserZone("Asia/Tokyo");
    render(<TimeZoneNotice orgTimeZone="America/Sao_Paulo" />);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Horários no fuso America/Sao_Paulo; seu dispositivo está em Asia/Tokyo.",
    );
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import {
  DensityProvider,
  DensityScope,
} from "@/components/tasks/density-scope";
import { DensityToggle } from "@/components/tasks/density-toggle";
import { DENSITY_COOKIE, prefCookie } from "@/lib/ui-prefs";

afterEach(() => {
  document.cookie = `${DENSITY_COOKIE}=; path=/; max-age=0`;
});

function view(initial: "confortavel" | "compacta" = "confortavel") {
  return render(
    <DensityProvider initial={initial}>
      <DensityToggle />
      <DensityScope>conteúdo</DensityScope>
    </DensityProvider>,
  );
}

describe("DensityToggle", () => {
  it("tem nome e estado; alterna sem recarregar e grava o cookie", async () => {
    view();
    const button = screen.getByRole("button", { name: "Compacta" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    const scope = screen.getByText("conteúdo");
    expect(scope).toHaveAttribute("data-densidade", "confortavel");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(scope).toHaveAttribute("data-densidade", "compacta");
    expect(document.cookie).toContain(`${DENSITY_COOKIE}=compacta`);
    await userEvent.click(button);
    expect(scope).toHaveAttribute("data-densidade", "confortavel");
    expect(document.cookie).toContain(`${DENSITY_COOKIE}=confortavel`);
  });

  it("começa na densidade vinda do servidor", () => {
    view("compacta");
    expect(screen.getByText("conteúdo")).toHaveAttribute(
      "data-densidade",
      "compacta",
    );
    expect(screen.getByRole("button", { name: "Compacta" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("o valor gravado é o de prefCookie", async () => {
    const written: string[] = [];
    const spy = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => "",
      set: (value: string) => written.push(value),
    });
    try {
      view();
      await userEvent.click(screen.getByRole("button", { name: "Compacta" }));
      expect(written).toEqual([prefCookie(DENSITY_COOKIE, "compacta")]);
    } finally {
      delete (document as unknown as Record<string, unknown>).cookie;
      if (spy) Object.defineProperty(Document.prototype, "cookie", spy);
    }
  });
});

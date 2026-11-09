import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InvalidLink } from "@/components/feedback/invalid-link";

describe("InvalidLink", () => {
  it("mostra o título e um link para o login", () => {
    render(<InvalidLink />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Link indisponível" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ir para o login" }),
    ).toHaveAttribute("href", "/login");
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageContainer } from "@/components/app-shell/page-container";

describe("PageContainer", () => {
  it("leitura limita a largura e centraliza", () => {
    render(
      <PageContainer variant="leitura" className="grid gap-6">
        <p>conteúdo</p>
      </PageContainer>,
    );
    const box = screen.getByText("conteúdo").parentElement;
    expect(box).toHaveClass("max-w-6xl", "mx-auto", "grid", "gap-6");
  });

  it("trabalho usa a largura total, sem max-w", () => {
    render(
      <PageContainer variant="trabalho" className="grid gap-6">
        <p>conteúdo</p>
      </PageContainer>,
    );
    const box = screen.getByText("conteúdo").parentElement;
    expect(box?.className).not.toMatch(/max-w-/);
    expect(box).toHaveClass("w-full", "grid", "gap-6");
  });
});

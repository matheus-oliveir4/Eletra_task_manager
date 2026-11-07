import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Logo, LogoMark } from "@/components/brand/logo";

// next/image exige StaticImageData (largura/altura) que o Vitest não gera para PNGs; usamos um <img> simples
// que expõe a prop preload para conferência.
vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    className,
    preload,
  }: {
    src: unknown;
    alt: string;
    className?: string;
    preload?: boolean;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={String(src)}
      alt={alt}
      className={className}
      data-preload={String(preload)}
    />
  ),
}));

describe("Logo", () => {
  it("renderiza o logo completo com o texto alternativo da marca", () => {
    render(<Logo className="h-10 w-auto" />);
    const img = screen.getByRole("img", { name: "Eletra Energy Solutions" });
    expect(img).toHaveClass("h-10", "w-auto");
  });

  it("não pré-carrega por padrão e repassa preload quando pedido", () => {
    const { rerender } = render(<Logo />);
    expect(screen.getByRole("img")).toHaveAttribute("data-preload", "false");
    rerender(<Logo preload />);
    expect(screen.getByRole("img")).toHaveAttribute("data-preload", "true");
  });

  it("renderiza o símbolo com o texto alternativo curto", () => {
    render(<LogoMark />);
    expect(screen.getByRole("img", { name: "Eletra" })).toBeInTheDocument();
  });
});

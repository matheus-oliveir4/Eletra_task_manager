import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Logo, LogoMark } from "@/components/brand/logo";

// next/image exige StaticImageData (largura/altura) que o Vitest não gera para PNGs; usamos um <img> simples.
vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    className,
  }: {
    src: unknown;
    alt: string;
    className?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(src)} alt={alt} className={className} />
  ),
}));

describe("Logo", () => {
  it("renderiza o logo completo com o texto alternativo da marca", () => {
    render(<Logo className="h-10 w-auto" />);
    const img = screen.getByRole("img", { name: "Eletra Energy Solutions" });
    expect(img).toHaveClass("h-10", "w-auto");
  });

  it("renderiza o símbolo com o texto alternativo curto", () => {
    render(<LogoMark />);
    expect(screen.getByRole("img", { name: "Eletra" })).toBeInTheDocument();
  });
});

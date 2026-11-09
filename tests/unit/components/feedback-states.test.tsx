import { render, screen } from "@testing-library/react";
import { Inbox } from "lucide-react";
import { describe, expect, it } from "vitest";
import NotFound from "@/app/not-found";
import { EmptyState } from "@/components/feedback/empty-state";
import { NoPermission } from "@/components/feedback/no-permission";

describe("NoPermission", () => {
  it("tem h1 e link de volta ao início", () => {
    render(<NoPermission />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Você não tem permissão para acessar esta página",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Voltar ao início" }),
    ).toHaveAttribute("href", "/inicio");
  });
});

describe("EmptyState", () => {
  it("mostra título e descrição", () => {
    render(
      <EmptyState icon={Inbox} title="Nada aqui" description="Volte depois." />,
    );
    expect(screen.getByText("Nada aqui")).toBeInTheDocument();
    expect(screen.getByText("Volte depois.")).toBeInTheDocument();
  });
});

describe("not-found", () => {
  it("mostra h1 em português, main único e link para o início", () => {
    render(<NotFound />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Página não encontrada" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: "Ir para o início" }),
    ).toHaveAttribute("href", "/inicio");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import RootError from "@/app/error";
import GlobalError from "@/app/global-error";

import type { ReactElement, ReactNode } from "react";

function findButtonOnClick(node: ReactNode): (() => void) | undefined {
  if (!node || typeof node !== "object" || !("props" in node)) return undefined;
  const element = node as ReactElement<{
    onClick?: () => void;
    children?: ReactNode;
  }>;
  if (element.type === "button") return element.props.onClick;
  for (const child of [element.props.children].flat()) {
    const found = findButtonOnClick(child);
    if (found) return found;
  }
  return undefined;
}

const boom = Object.assign(new Error("segredo interno: tabela users"), {
  digest: "abc123digest",
});

describe("app/error", () => {
  it("tem main próprio, h1 em português, não expõe mensagem nem digest e usa retry", async () => {
    const retry = vi.fn();
    render(<RootError error={boom} retry={retry} />);
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("main")).toHaveAttribute("id", "conteudo");
    expect(
      screen.getByRole("heading", { level: 1, name: "Algo deu errado" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/segredo interno|abc123digest/)).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Tentar novamente" }),
    );
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe("app/global-error", () => {
  it("renderiza html pt-BR com título, h1, sem expor mensagem e usa retry", async () => {
    const retry = vi.fn();
    // O React 19 só permite html/body na raiz; renderizamos no document.
    const { container } = render(<GlobalError error={boom} retry={retry} />, {
      container: document,
    });
    expect(container).toBe(document);
    expect(document.documentElement).toHaveAttribute("lang", "pt-BR");
    expect(document.title).toBe("Algo deu errado · Eletra Task Manager");
    expect(
      screen.getByRole("heading", { level: 1, name: "Algo deu errado" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/segredo interno|abc123digest/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Tentar novamente" }),
    ).toBeInTheDocument();
    // O React não entrega eventos quando o container é o document (html/body são singletons);
    // por isso o clique é conferido no elemento React do botão.
    findButtonOnClick(GlobalError({ error: boom, retry }))?.();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

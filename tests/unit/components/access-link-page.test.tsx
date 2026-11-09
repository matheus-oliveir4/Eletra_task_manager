import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccessLinkPage } from "@/components/auth/access-link-page";

const getAccessLinkForToken = vi.fn();
vi.mock("@/server/users/access-links", () => ({
  getAccessLinkForToken: (...args: unknown[]) => getAccessLinkForToken(...args),
}));
vi.mock("@/server/auth/actions", () => ({
  acceptAccessLinkAction: vi.fn(async () => ({ status: "idle" })),
}));

const VALID = "A".repeat(43);
const props = {
  purpose: "INVITE" as const,
  title: "Ative sua conta",
  submitLabel: "Definir senha e entrar",
};

beforeEach(() => getAccessLinkForToken.mockReset());

describe("AccessLinkPage", () => {
  it.each([
    ["curto demais", "abc"],
    ["44 caracteres", "A".repeat(44)],
    ["caractere inválido", "A".repeat(42) + "!"],
  ])(
    "token malformado (%s) mostra Link indisponível sem consultar o banco",
    async (_nome, rawToken) => {
      render(await AccessLinkPage({ ...props, rawToken }));
      expect(screen.getByText("Link indisponível")).toBeInTheDocument();
      expect(getAccessLinkForToken).not.toHaveBeenCalled();
    },
  );

  it("token válido sem link mostra InvalidLink", async () => {
    getAccessLinkForToken.mockResolvedValue(null);
    render(await AccessLinkPage({ ...props, rawToken: VALID }));
    expect(getAccessLinkForToken).toHaveBeenCalledWith(VALID, "INVITE");
    expect(
      screen.getByRole("heading", { level: 1, name: "Link indisponível" }),
    ).toBeInTheDocument();
  });

  it("token válido com link mostra nome, matrícula e o formulário", async () => {
    getAccessLinkForToken.mockResolvedValue({
      name: "Maria",
      matricula: "EL001",
    });
    render(await AccessLinkPage({ ...props, rawToken: VALID }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Ative sua conta" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Maria/)).toBeInTheDocument();
    expect(screen.getByText("EL001")).toBeInTheDocument();
    expect(screen.getByLabelText("Nova senha")).toBeInTheDocument();
  });

  it("sem matrícula omite o trecho de matrícula", async () => {
    getAccessLinkForToken.mockResolvedValue({ name: "Maria", matricula: null });
    render(await AccessLinkPage({ ...props, rawToken: VALID }));
    expect(screen.queryByText(/matrícula/)).not.toBeInTheDocument();
  });
});

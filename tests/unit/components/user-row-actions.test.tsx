import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { UserRowActions } from "@/components/users/user-row-actions";
import {
  linkIdSchema,
  userIdSchema,
  userVersionSchema,
} from "@/lib/validation/users";

const disableUserAction = vi.fn();
const enableUserAction = vi.fn();
const issueAccessLinkAction = vi.fn();
const revokeAccessLinkAction = vi.fn();
vi.mock("@/server/users/actions", () => ({
  disableUserAction: (input: unknown) => disableUserAction(input),
  enableUserAction: (input: unknown) => enableUserAction(input),
  issueAccessLinkAction: (input: unknown) => issueAccessLinkAction(input),
  revokeAccessLinkAction: (input: unknown) => revokeAccessLinkAction(input),
  createUserAction: vi.fn(),
  updateUserAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const row = {
  id: "u2",
  name: "João Silva",
  matricula: "EL002",
  contactEmail: null,
  role: "MEMBER" as const,
  status: "ACTIVE" as const,
  version: 2,
  createdAt: new Date("2026-11-07T12:00:00Z"),
  latestLink: {
    id: "link1",
    purpose: "INVITE" as const,
    status: "PENDING" as const,
    expiresAt: new Date("2026-11-14T12:00:00Z"),
  },
  canManage: true,
};
const props = {
  assignableRoles: ["MEMBER", "GUEST"] as ("MEMBER" | "GUEST")[],
  timeZone: "America/Sao_Paulo",
};

beforeEach(() => {
  disableUserAction.mockReset();
  enableUserAction.mockReset();
  issueAccessLinkAction.mockReset();
  revokeAccessLinkAction.mockReset();
  vi.mocked(toast.error).mockClear();
});

async function openMenu() {
  await userEvent.click(
    screen.getByRole("button", { name: "Ações para João Silva" }),
  );
}

describe("ações da linha de usuário", () => {
  it("envia id e versão válidos para desativar após confirmação", async () => {
    disableUserAction.mockResolvedValue({
      status: "success",
      message: "Desativado.",
    });
    render(<UserRowActions user={row} {...props} />);
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Desativar" }));
    await userEvent.click(screen.getByRole("button", { name: "Desativar" }));
    await vi.waitFor(() => expect(disableUserAction).toHaveBeenCalledTimes(1));
    expect(
      userVersionSchema.safeParse(disableUserAction.mock.calls[0][0]).success,
    ).toBe(true);
  });

  it("envia id válido para gerar link", async () => {
    issueAccessLinkAction.mockResolvedValue({
      status: "error",
      message: "Falha.",
    });
    render(<UserRowActions user={row} {...props} />);
    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Gerar link de redefinição de senha",
      }),
    );
    await vi.waitFor(() =>
      expect(issueAccessLinkAction).toHaveBeenCalledTimes(1),
    );
    expect(
      userIdSchema.safeParse(issueAccessLinkAction.mock.calls[0][0]).success,
    ).toBe(true);
  });

  it("bloqueia ações durante a geração e mostra o link retornado", async () => {
    let finish!: (value: unknown) => void;
    issueAccessLinkAction.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<UserRowActions user={row} {...props} />);
    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Gerar link de redefinição de senha",
      }),
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Ações para João Silva" }),
      ).toBeDisabled(),
    );
    finish({
      status: "success",
      message: "Link gerado.",
      data: {
        url: "https://example.com/redefinir-senha/abc",
        purpose: "PASSWORD_RESET",
        expiresAt: "2026-11-14T12:00:00Z",
      },
    });
    expect(
      await screen.findByRole("textbox", { name: "Link de acesso" }),
    ).toHaveValue("https://example.com/redefinir-senha/abc");
  });

  it("envia id válido para revogar link pendente", async () => {
    revokeAccessLinkAction.mockResolvedValue({
      status: "success",
      message: "Revogado.",
    });
    render(<UserRowActions user={row} {...props} />);
    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Revogar link pendente" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Revogar link" }));
    await vi.waitFor(() =>
      expect(revokeAccessLinkAction).toHaveBeenCalledTimes(1),
    );
    expect(
      linkIdSchema.safeParse(revokeAccessLinkAction.mock.calls[0][0]).success,
    ).toBe(true);
  });

  it("oferece reativação para usuário desativado", async () => {
    enableUserAction.mockResolvedValue({
      status: "success",
      message: "Reativado.",
    });
    render(<UserRowActions user={{ ...row, status: "DISABLED" }} {...props} />);
    await openMenu();
    expect(screen.queryByRole("menuitem", { name: /Gerar link/ })).toBeNull();
    await userEvent.click(screen.getByRole("menuitem", { name: "Reativar" }));
    await userEvent.click(screen.getByRole("button", { name: "Reativar" }));
    await vi.waitFor(() => expect(enableUserAction).toHaveBeenCalledTimes(1));
    expect(
      userVersionSchema.safeParse(enableUserAction.mock.calls[0][0]).success,
    ).toBe(true);
  });

  it("mostra erro retornado ao gerar link e permite nova tentativa", async () => {
    issueAccessLinkAction
      .mockResolvedValueOnce({
        status: "error",
        message: "Limite de links atingido.",
      })
      .mockResolvedValueOnce({
        status: "success",
        message: "Link gerado.",
        data: {
          url: "https://example.com/convite/novo",
          purpose: "INVITE",
          expiresAt: "2026-11-14T12:00:00Z",
        },
      });
    render(<UserRowActions user={row} {...props} />);
    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Gerar link de redefinição de senha",
      }),
    );
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Limite de links atingido."),
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Ações para João Silva" }),
      ).toBeEnabled(),
    );
    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Gerar link de redefinição de senha",
      }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Link de acesso" }),
    ).toHaveValue("https://example.com/convite/novo");
    expect(issueAccessLinkAction).toHaveBeenCalledTimes(2);
  });

  it("mostra falha de rede ao desativar, libera pending e permite nova tentativa", async () => {
    disableUserAction
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ status: "success", message: "Desativado." });
    render(<UserRowActions user={row} {...props} />);
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Desativar" }));
    await userEvent.click(screen.getByRole("button", { name: "Desativar" }));
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível concluir a ação. Tente novamente.",
      ),
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Ações para João Silva" }),
      ).toBeEnabled(),
    );
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Desativar" }));
    await userEvent.click(screen.getByRole("button", { name: "Desativar" }));
    await vi.waitFor(() => expect(disableUserAction).toHaveBeenCalledTimes(2));
  });

  it("teclado: Escape na edição devolve foco ao botão de ações", async () => {
    render(<UserRowActions user={row} {...props} />);
    const trigger = screen.getByRole("button", {
      name: "Ações para João Silva",
    });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    screen.getByRole("menuitem", { name: "Editar" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByRole("dialog", { name: "Editar João Silva" }),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it("teclado: fechar link devolve foco ao botão de ações", async () => {
    issueAccessLinkAction.mockResolvedValue({
      status: "success",
      message: "Link gerado.",
      data: {
        url: "https://example.com/convite/novo",
        purpose: "INVITE",
        expiresAt: "2026-11-14T12:00:00Z",
      },
    });
    render(<UserRowActions user={row} {...props} />);
    const trigger = screen.getByRole("button", {
      name: "Ações para João Silva",
    });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    screen
      .getByRole("menuitem", { name: "Gerar link de redefinição de senha" })
      .focus();
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByRole("dialog", { name: "Convite" }),
    ).toBeInTheDocument();
    screen.getByRole("button", { name: "Fechar" }).focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it("teclado: cancelar confirmação devolve foco ao botão de ações", async () => {
    render(<UserRowActions user={row} {...props} />);
    const trigger = screen.getByRole("button", {
      name: "Ações para João Silva",
    });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    screen.getByRole("menuitem", { name: "Desativar" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByRole("alertdialog", { name: "Desativar João Silva?" }),
    ).toBeInTheDocument();
    screen.getByRole("button", { name: "Cancelar" }).focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CreateUserDialog,
  EditUserDialog,
} from "@/components/users/user-form-dialog";
import type { FormState } from "@/lib/form-state";

type Action = (previous: FormState, data: FormData) => Promise<FormState>;
const updateUserAction = vi.fn<Action>();
const refresh = vi.fn();
vi.mock("@/server/users/actions", () => ({
  createUserAction: vi.fn(async () => ({ status: "idle" })),
  updateUserAction: (previous: FormState, data: FormData) =>
    updateUserAction(previous, data),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const shared = {
  assignableRoles: ["MEMBER", "GUEST"] as ("MEMBER" | "GUEST")[],
  timeZone: "America/Sao_Paulo",
};
const initial = {
  userId: "u1",
  version: 2,
  name: "Nome Original",
  role: "MEMBER" as const,
  contactEmail: "",
  matricula: "AB1",
};

beforeEach(() => {
  updateUserAction.mockReset();
  refresh.mockReset();
});

describe("diálogos de usuário", () => {
  it("mantém envio e fechamento no conteúdo rolável dos modais de cadastro e edição", async () => {
    render(<CreateUserDialog {...shared} />);
    await userEvent.click(screen.getByRole("button", { name: "Novo usuário" }));
    const createDialog = screen.getByRole("dialog", { name: "Novo usuário" });
    expect(createDialog).toHaveClass(
      "max-h-[calc(100dvh-2rem)]",
      "overflow-y-auto",
    );
    expect(
      screen.getByRole("button", { name: "Cadastrar e gerar convite" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Fechar" }));
    const onOpenChange = vi.fn();
    render(
      <EditUserDialog
        {...shared}
        initial={initial}
        open
        onOpenChange={onOpenChange}
        returnFocusRef={createRef<HTMLButtonElement>()}
      />,
    );
    const editDialog = screen.getByRole("dialog", {
      name: "Editar Nome Original",
    });
    expect(editDialog).toHaveClass(
      "max-h-[calc(100dvh-2rem)]",
      "overflow-y-auto",
    );
    expect(
      screen.getByRole("button", { name: "Salvar alterações" }),
    ).toBeInTheDocument();
  });

  it("conflito mantém rascunho até recarregar; versão nova remonta formulário com dados atuais", async () => {
    updateUserAction.mockImplementation(async (_previous, data) => ({
      status: "error",
      message: "Conflito.",
      conflict: { by: "Maria", at: "2026-11-07T17:32:00.000Z" },
      values: Object.fromEntries(data) as Record<string, string>,
    }));
    const onOpenChange = vi.fn();
    const returnFocusRef = createRef<HTMLButtonElement>();
    const { rerender } = render(
      <EditUserDialog
        {...shared}
        initial={initial}
        open
        onOpenChange={onOpenChange}
        returnFocusRef={returnFocusRef}
      />,
    );
    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "Rascunho");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    expect(await screen.findByText(/alterado por Maria/)).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Rascunho");
    await userEvent.click(
      screen.getByRole("button", { name: "Carregar a versão atual" }),
    );
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender(
      <EditUserDialog
        {...shared}
        initial={{ ...initial, version: 3, name: "Nome Atual" }}
        open
        onOpenChange={onOpenChange}
        returnFocusRef={returnFocusRef}
      />,
    );
    expect(screen.queryByText(/alterado por Maria/)).toBeNull();
    expect(screen.getByLabelText("Nome")).toHaveValue("Nome Atual");
    updateUserAction.mockResolvedValue({ status: "idle" });
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    const data = updateUserAction.mock.calls.at(-1)?.[1];
    expect(data?.get("version")).toBe("3");
    expect(data?.get("name")).toBe("Nome Atual");
  });
});

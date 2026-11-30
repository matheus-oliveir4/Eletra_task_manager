import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UserForm } from "@/components/users/user-form";
import type { FormState } from "@/lib/form-state";
import { createUserSchema, updateUserSchema } from "@/lib/validation/users";
import { chooseOption, fieldValue } from "../../support/choose";

type ActionFn = (prev: FormState, data: FormData) => Promise<FormState>;
const action = vi.fn<ActionFn>();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const initial = {
  userId: "u1",
  version: 2,
  name: "Nome Original",
  role: "MEMBER" as const,
  contactEmail: "",
  matricula: "AB1",
};
const shared = {
  assignableRoles: ["MEMBER", "GUEST"] as ("MEMBER" | "GUEST")[],
  timeZone: "America/Sao_Paulo",
};

beforeEach(() => {
  action.mockReset();
  refresh.mockReset();
});

describe("UserForm", () => {
  it("contrato: cadastro envia campos aceitos pelo schema real", async () => {
    action.mockResolvedValue({ status: "idle" });
    render(<UserForm mode="create" action={action} {...shared} />);
    await userEvent.type(screen.getByLabelText("Matrícula"), "EL001");
    await userEvent.type(screen.getByLabelText("Nome"), "Maria Souza");
    await userEvent.click(
      screen.getByRole("button", { name: "Cadastrar e gerar convite" }),
    );
    const data = action.mock.calls[0][1];
    expect([...data.keys()].sort()).toEqual([
      "contactEmail",
      "matricula",
      "name",
      "role",
    ]);
    expect(createUserSchema.safeParse(Object.fromEntries(data)).success).toBe(
      true,
    );
  });

  it("contrato: edição envia id e versão aceitos pelo schema real", async () => {
    action.mockResolvedValue({ status: "idle" });
    render(
      <UserForm mode="edit" action={action} initial={initial} {...shared} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    const data = action.mock.calls[0][1];
    expect([...data.keys()].sort()).toEqual([
      "contactEmail",
      "name",
      "role",
      "userId",
      "version",
    ]);
    expect(updateUserSchema.safeParse(Object.fromEntries(data)).success).toBe(
      true,
    );
  });

  it("erro por campo marca e foca o campo, preservando valor em edição", async () => {
    action.mockImplementation(async (_prev, data) => ({
      status: "error",
      message: "Revise os campos.",
      fieldErrors: { name: ["Informe o nome."] },
      values: Object.fromEntries(data) as Record<string, string>,
    }));
    render(
      <UserForm mode="edit" action={action} initial={initial} {...shared} />,
    );
    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "X");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    expect(await screen.findByText("Informe o nome.")).toBeInTheDocument();
    const field = screen.getByLabelText("Nome");
    await vi.waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveValue("X");
  });

  it("conflito informa autor e data e preserva os valores enviados", async () => {
    action.mockImplementation(async (_prev, data) => ({
      status: "error",
      message: "Conflito de versão.",
      conflict: { by: "Maria Master", at: "2026-11-07T17:32:00.000Z" },
      values: Object.fromEntries(data) as Record<string, string>,
    }));
    render(
      <UserForm mode="edit" action={action} initial={initial} {...shared} />,
    );
    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "Nome Digitado");
    await chooseOption(userEvent, screen.getByLabelText("Papel"), "Convidado");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    expect(await screen.findByText(/Maria Master/)).toBeInTheDocument();
    expect(screen.getByText(/07\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Nome Digitado");
    expect(fieldValue(screen.getByLabelText("Papel"))).toBe("GUEST");
  });

  it("erro geral recebe foco e permite reenviar", async () => {
    action
      .mockResolvedValueOnce({ status: "error", message: "Tente novamente." })
      .mockResolvedValueOnce({ status: "success", message: "Salvo." });
    const onSuccess = vi.fn();
    render(
      <UserForm
        mode="edit"
        action={action}
        initial={initial}
        onSuccess={onSuccess}
        {...shared}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    const alert = await screen.findByRole("alert");
    await vi.waitFor(() => expect(alert).toHaveFocus());
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  });

  it("falha de rede mostra erro sem impedir nova tentativa e mantém o nome", async () => {
    action
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ status: "success", message: "Salvo." });
    const onSuccess = vi.fn();
    render(
      <UserForm
        mode="edit"
        action={action}
        initial={initial}
        onSuccess={onSuccess}
        {...shared}
      />,
    );
    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "Nome Digitado");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tente novamente",
    );
    expect(screen.getByLabelText("Nome")).toHaveValue("Nome Digitado");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  });

  it("desabilita o envio enquanto a action está pendente", async () => {
    let finish!: (value: FormState) => void;
    action.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const onSuccess = vi.fn();
    render(
      <UserForm
        mode="edit"
        action={action}
        initial={initial}
        onSuccess={onSuccess}
        {...shared}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Salvando…" })).toBeDisabled(),
    );
    finish({ status: "success", message: "Salvo." });
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  });
});

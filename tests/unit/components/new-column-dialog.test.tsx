import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NewColumnButton } from "@/components/tasks/new-column-dialog";
import { CUSTOM_FIELD_TYPE_LABELS } from "@/lib/custom-fields";
import { fieldSchema } from "@/lib/validation/task-extras";

const createFieldAction = vi.hoisted(() => vi.fn());
vi.mock("@/server/tasks/workflow-actions", () => ({
  createFieldAction: (prev: unknown, data: FormData) =>
    createFieldAction(prev, data),
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const ok = (message: string) => ({ status: "success", message });
const sentData = (): FormData => createFieldAction.mock.calls[0][1];

beforeEach(() => {
  createFieldAction.mockReset();
  toast.success.mockReset();
});

async function openDialog() {
  render(<NewColumnButton projectId="p1" />);
  await userEvent.click(screen.getByRole("button", { name: "Nova coluna" }));
  return screen.findByRole("dialog", { name: "Nova coluna" });
}

describe("NewColumnButton (R4)", () => {
  it("o botão é só ícone, com nome acessível, e abre o diálogo com o foco no nome", async () => {
    render(<NewColumnButton projectId="p1" />);
    const trigger = screen.getByRole("button", { name: "Nova coluna" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Nova coluna" });
    expect(within(dialog).getByLabelText("Nome do campo")).toHaveFocus();
  });

  it("mostra os seis tipos como botões de escolha, com Texto marcado", async () => {
    const dialog = await openDialog();
    const group = within(dialog).getByRole("radiogroup", { name: "Tipo" });
    const labels = within(group)
      .getAllByRole("radio")
      .map((radio) => radio.getAttribute("value"));
    expect(labels).toEqual([
      "TEXT",
      "NUMBER",
      "DATE",
      "SINGLE_SELECT",
      "MULTI_SELECT",
      "CHECKBOX",
    ]);
    for (const [value, name] of Object.entries(CUSTOM_FIELD_TYPE_LABELS)) {
      const radio = within(group).getByRole("radio", { name });
      expect(radio).toHaveAttribute("value", value);
    }
    expect(within(group).getByRole("radio", { name: "Texto" })).toBeChecked();
  });

  it("as opções só aparecem nos tipos de seleção", async () => {
    const dialog = await openDialog();
    expect(
      within(dialog).queryByLabelText("Opções (uma por linha)"),
    ).toBeNull();
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Seleção única" }),
    );
    expect(
      within(dialog).getByLabelText("Opções (uma por linha)"),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Seleção múltipla" }),
    );
    expect(
      within(dialog).getByLabelText("Opções (uma por linha)"),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Número" }),
    );
    expect(
      within(dialog).queryByLabelText("Opções (uma por linha)"),
    ).toBeNull();
  });

  it("contrato: criar coluna de seleção envia projeto, nome, tipo e opções, e fecha com aviso", async () => {
    createFieldAction.mockResolvedValue(ok("Campo criado."));
    const dialog = await openDialog();
    await userEvent.type(
      within(dialog).getByLabelText("Nome do campo"),
      "Cliente",
    );
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Seleção única" }),
    );
    await userEvent.type(
      within(dialog).getByLabelText("Opções (uma por linha)"),
      "Acme{Enter}Beta Energia",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar coluna" }),
    );
    const data = sentData();
    expect([...new Set(data.keys())].sort()).toEqual(
      Object.keys(fieldSchema.shape).sort(),
    );
    expect(fieldSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      name: "Cliente",
      type: "SINGLE_SELECT",
      options: ["Acme", "Beta Energia"],
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(toast.success).toHaveBeenCalledWith("Campo criado.");
    expect(screen.getByRole("button", { name: "Nova coluna" })).toHaveFocus();
  });

  it("contrato: coluna de texto não envia opções", async () => {
    createFieldAction.mockResolvedValue(ok("Campo criado."));
    const dialog = await openDialog();
    await userEvent.type(
      within(dialog).getByLabelText("Nome do campo"),
      "Link do PR",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar coluna" }),
    );
    expect(fieldSchema.parse(Object.fromEntries(sentData()))).toEqual({
      projectId: "p1",
      name: "Link do PR",
      type: "TEXT",
      options: [],
    });
  });

  it("erro do servidor: o diálogo continua aberto, com o texto e o tipo digitados, e o foco no campo inválido", async () => {
    createFieldAction.mockResolvedValue({
      status: "error",
      message: "Confira os campos.",
      fieldErrors: { name: ["Já existe um campo com este nome."] },
      values: { name: "Horas", type: "NUMBER", options: "" },
    });
    const dialog = await openDialog();
    await userEvent.type(
      within(dialog).getByLabelText("Nome do campo"),
      "Horas",
    );
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Número" }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar coluna" }),
    );
    expect(
      await within(dialog).findByText("Já existe um campo com este nome."),
    ).toBeInTheDocument();
    // O campo é remontado com o valor devolvido: busca o elemento novo.
    const name = within(dialog).getByLabelText("Nome do campo");
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveValue("Horas");
    expect(within(dialog).getByRole("radio", { name: "Número" })).toBeChecked();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("erro sem campo (sem permissão, projeto arquivado) aparece como mensagem no diálogo", async () => {
    createFieldAction.mockResolvedValue({
      status: "error",
      message: "Você não tem permissão para esta ação.",
    });
    const dialog = await openDialog();
    await userEvent.type(
      within(dialog).getByLabelText("Nome do campo"),
      "Nota",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar coluna" }),
    );
    expect(
      await within(dialog).findByText("Você não tem permissão para esta ação."),
    ).toBeInTheDocument();
  });

  it("Cancelar e Esc fecham sem enviar nada, e o foco volta ao botão", async () => {
    const dialog = await openDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancelar" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Nova coluna" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Nova coluna" }));
    await screen.findByRole("dialog", { name: "Nova coluna" });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Nova coluna" })).toHaveFocus();
    expect(createFieldAction).not.toHaveBeenCalled();
  });

  it("ao reabrir, o formulário volta limpo", async () => {
    const dialog = await openDialog();
    await userEvent.type(
      within(dialog).getByLabelText("Nome do campo"),
      "Sobra",
    );
    await userEvent.click(within(dialog).getByRole("radio", { name: "Data" }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancelar" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Nova coluna" }));
    const again = await screen.findByRole("dialog", { name: "Nova coluna" });
    expect(within(again).getByLabelText("Nome do campo")).toHaveValue("");
    expect(within(again).getByRole("radio", { name: "Texto" })).toBeChecked();
  });
});

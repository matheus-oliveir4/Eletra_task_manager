import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DuplicateTaskButton } from "@/components/tasks/duplicate-dialog";
import { duplicateTaskSchema } from "@/lib/validation/task-extras";

const actions = vi.hoisted(() => ({ duplicateTaskAction: vi.fn() }));
vi.mock("@/server/tasks/actions", () => ({
  duplicateTaskAction: (prev: unknown, data: FormData) =>
    actions.duplicateTaskAction(prev, data),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const sentData = (): FormData => actions.duplicateTaskAction.mock.calls[0][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();

async function open() {
  await userEvent.click(screen.getByRole("button", { name: "Duplicar" }));
  return screen.getByRole("dialog", { name: "Duplicar T-12" });
}

beforeEach(() => {
  actions.duplicateTaskAction.mockReset();
  // Sucesso redireciona no servidor. Uma promessa que nunca resolve prenderia as actions dos testes
  // seguintes (o React 19 junta as actions assíncronas pendentes numa só transição).
  actions.duplicateTaskAction.mockResolvedValue({ status: "idle" });
});

describe("DuplicateTaskButton (D30)", () => {
  it("diz o que é copiado e o que nunca é", async () => {
    render(<DuplicateTaskButton taskId="t1" number={12} subtasks={0} />);
    const dialog = await open();
    const copied = within(dialog).getByRole("list", { name: "Copiado" });
    for (const item of [
      "Título, com “(cópia)” no fim",
      "Descrição, tipo e critérios de aceite",
      "Prioridade, lista e responsável (se ainda tiver acesso ao projeto)",
      "Datas e estimativa",
      "Etiquetas e campos ativos",
      "Checklist, com os itens desmarcados",
    ])
      expect(within(copied).getByText(item)).toBeTruthy();
    const notCopied = within(dialog).getByRole("list", {
      name: "Não copiado",
    });
    expect(notCopied.textContent).toContain("Linha do tempo");
    expect(notCopied.textContent).toContain("Dependências");
    expect(notCopied.textContent).toContain("Colaboradores");
    expect(notCopied.textContent).toContain("Bloqueio");
    expect(notCopied.textContent).toContain("Horas");
    expect(dialog.textContent).toContain("primeiro status não iniciado");
    // Sem subtarefas, não há o que incluir.
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
  });

  it("fechar com Esc devolve o foco ao botão Duplicar", async () => {
    render(<DuplicateTaskButton taskId="t1" number={12} subtasks={0} />);
    await open();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Duplicar" })).toHaveFocus();
  });

  it("contrato: envia só a tarefa quando não inclui subtarefas", async () => {
    render(<DuplicateTaskButton taskId="t1" number={12} subtasks={3} />);
    const dialog = await open();
    const box = within(dialog).getByRole("checkbox", {
      name: "Incluir subtarefas (3)",
    });
    expect(box.getAttribute("aria-checked")).toBe("false");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Duplicar" }),
    );
    const data = sentData();
    expect(keysOf(data)).toEqual(["taskId"]);
    expect(duplicateTaskSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      includeSubtasks: false,
    });
  });

  it("contrato: marcando, envia a inclusão das subtarefas", async () => {
    render(<DuplicateTaskButton taskId="t1" number={12} subtasks={1} />);
    const dialog = await open();
    await userEvent.click(
      within(dialog).getByRole("checkbox", { name: "Incluir subtarefas (1)" }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Duplicar" }),
    );
    expect(duplicateTaskSchema.parse(Object.fromEntries(sentData()))).toEqual({
      taskId: "t1",
      includeSubtasks: true,
    });
  });

  it("recusa do servidor fica no diálogo, anunciada", async () => {
    actions.duplicateTaskAction.mockResolvedValue({
      status: "error",
      message: "Você não tem permissão para esta ação.",
      values: { taskId: "t1" },
    });
    render(<DuplicateTaskButton taskId="t1" number={12} subtasks={0} />);
    const dialog = await open();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Duplicar" }),
    );
    await vi.waitFor(() =>
      expect(within(dialog).getByRole("alert").textContent).toContain(
        "Você não tem permissão para esta ação.",
      ),
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

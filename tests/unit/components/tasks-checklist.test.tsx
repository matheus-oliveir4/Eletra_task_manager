import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Checklist } from "@/components/tasks/checklist";
import { SubtaskSection } from "@/components/tasks/subtask-section";
import {
  checklistItemSchema,
  convertItemSchema,
  removeChecklistItemSchema,
  reorderChecklistSchema,
  toggleChecklistItemSchema,
  updateChecklistItemSchema,
} from "@/lib/validation/tasks";
import type { ChecklistEntry } from "@/server/tasks/queries";

const actions = vi.hoisted(() => ({
  addChecklistItemAction: vi.fn(),
  updateChecklistItemAction: vi.fn(),
  toggleChecklistItemAction: vi.fn(),
  removeChecklistItemAction: vi.fn(),
  reorderChecklistAction: vi.fn(),
  convertChecklistItemAction: vi.fn(),
}));
vi.mock("@/server/tasks/actions", () =>
  Object.fromEntries(
    Object.entries(actions).map(([name, fn]) => [
      name,
      (prev: unknown, data: FormData) => fn(prev, data),
    ]),
  ),
);
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const timeZone = "America/Sao_Paulo";
const items: ChecklistEntry[] = [
  { id: "i1", text: "Medir isolação", done: true, version: 2 },
  { id: "i2", text: "Apertar bornes", done: false, version: 1 },
];
const full = {
  taskId: "t1",
  items,
  canEdit: true,
  canToggle: true,
  canConvert: true,
  timeZone,
};
const CONFLICT = {
  status: "error",
  message: "Este registro foi alterado por outra pessoa enquanto você editava.",
  conflict: { by: "Gina Gestora", at: null },
} as const;

const sentData = (fn: ReturnType<typeof vi.fn>): FormData =>
  fn.mock.calls[0][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();
const itemRow = (text: string) =>
  screen.getByRole("checkbox", { name: text }).closest("li") as HTMLElement;

beforeEach(() => {
  for (const fn of Object.values(actions)) fn.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  refresh.mockReset();
});

describe("Checklist", () => {
  it("mostra os itens em ordem, o andamento e os controles de quem edita", () => {
    render(<Checklist {...full} />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Checklist" }),
    ).toBeTruthy();
    expect(screen.getByText("1 de 2 feitos")).toBeTruthy();
    const list = screen.getByRole("list", { name: "Itens da checklist" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((row) => row.textContent?.includes("Medir isolação")),
    ).toEqual([true, false]);
    expect(
      screen.getByRole("checkbox", {
        name: "Medir isolação",
      }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", {
        name: "Apertar bornes",
      }),
    ).not.toBeChecked();
    for (const name of [
      "Subir Apertar bornes",
      "Descer Medir isolação",
      "Editar Medir isolação",
      "Remover Medir isolação",
      "Transformar em subtarefa: Apertar bornes",
    ])
      expect(screen.getByRole("button", { name })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Novo item" })).toBeTruthy();
  });

  it("estado vazio explica a checklist a quem edita e só informa a quem não edita", () => {
    const { unmount } = render(<Checklist {...full} items={[]} />);
    expect(screen.getByText(/Nenhum item\. Liste os passos/)).toBeTruthy();
    unmount();
    render(
      <Checklist
        {...full}
        items={[]}
        canEdit={false}
        canToggle={false}
        canConvert={false}
      />,
    );
    expect(screen.getByText("Nenhum item.")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("envolvido sem Editar só marca; somente leitura desabilita a caixa e esconde ações", () => {
    const { unmount } = render(
      <Checklist {...full} canEdit={false} canConvert={false} />,
    );
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Apertar bornes",
        }) as HTMLInputElement
      ).disabled,
    ).toBe(false);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    unmount();
    render(
      <Checklist
        {...full}
        canEdit={false}
        canToggle={false}
        canConvert={false}
      />,
    );
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Apertar bornes",
        }) as HTMLInputElement
      ).disabled,
    ).toBe(true);
  });

  it("último nível esconde só o Transformar em subtarefa", () => {
    render(<Checklist {...full} canConvert={false} />);
    expect(
      screen.queryByRole("button", { name: /Transformar em subtarefa/ }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Editar Apertar bornes" }),
    ).toBeTruthy();
  });

  it("contrato: adicionar envia tarefa e texto", async () => {
    actions.addChecklistItemAction.mockResolvedValue({
      status: "success",
      message: "Item adicionado.",
    });
    render(<Checklist {...full} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Novo item" }),
      "Testar relé",
    );
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    const data = sentData(actions.addChecklistItemAction);
    expect(keysOf(data)).toEqual(Object.keys(checklistItemSchema.shape).sort());
    expect(checklistItemSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      text: "Testar relé",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Item adicionado."),
    );
  });

  it("adicionar com erro de campo mostra o erro no campo e mantém o texto", async () => {
    actions.addChecklistItemAction.mockResolvedValue({
      status: "error",
      message: "Corrija os campos destacados.",
      fieldErrors: { text: ["Informe o texto do item."] },
      values: { taskId: "t1", text: " " },
    });
    render(<Checklist {...full} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Novo item" }),
      " ",
    );
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    await vi.waitFor(() =>
      expect(screen.getByText("Informe o texto do item.")).toBeTruthy(),
    );
    expect(
      screen
        .getByRole("textbox", { name: "Novo item" })
        .getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("contrato: marcar envia item, versão e o estado novo", async () => {
    actions.toggleChecklistItemAction.mockResolvedValue({
      status: "success",
      message: "Item concluído.",
    });
    render(<Checklist {...full} />);
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Apertar bornes" }),
    );
    const data = sentData(actions.toggleChecklistItemAction);
    expect(keysOf(data)).toEqual(
      Object.keys(toggleChecklistItemSchema.shape).sort(),
    );
    expect(toggleChecklistItemSchema.parse(Object.fromEntries(data))).toEqual({
      itemId: "i2",
      version: 1,
      done: true,
    });
  });

  it("marcar e desmarcar o mesmo item envia uma vez cada (a limpeza do formulário não reenvia)", async () => {
    actions.toggleChecklistItemAction.mockResolvedValue({
      status: "success",
      message: "ok",
    });
    const withBornes = (done: boolean, version: number): ChecklistEntry[] => [
      items[0],
      { ...items[1], done, version },
    ];
    const { rerender } = render(<Checklist {...full} />);
    const box = () => screen.getByRole("checkbox", { name: "Apertar bornes" });

    await userEvent.click(box());
    await vi.waitFor(() =>
      expect(actions.toggleChecklistItemAction).toHaveBeenCalledTimes(1),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    rerender(<Checklist {...full} items={withBornes(true, 2)} />);

    await userEvent.click(box());
    await vi.waitFor(() =>
      expect(actions.toggleChecklistItemAction).toHaveBeenCalledTimes(2),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    rerender(<Checklist {...full} items={withBornes(false, 3)} />);
    await new Promise((resolve) => setTimeout(resolve, 50));

    const sent = actions.toggleChecklistItemAction.mock.calls.map((call) =>
      (call[1] as FormData).get("done"),
    );
    expect(sent).toEqual(["true", "false"]);
  });

  it("marcar em conflito avisa e recarrega", async () => {
    actions.toggleChecklistItemAction.mockResolvedValue(CONFLICT);
    render(<Checklist {...full} />);
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Medir isolação" }),
    );
    expect(
      toggleChecklistItemSchema.parse(
        Object.fromEntries(sentData(actions.toggleChecklistItemAction)),
      ).done,
    ).toBe(false);
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(CONFLICT.message),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("contrato: editar envia item, versão e texto; conflito mostra quem alterou", async () => {
    actions.updateChecklistItemAction.mockResolvedValue({
      ...CONFLICT,
      values: { itemId: "i1", version: "2", text: "Medir isolação 2" },
    });
    render(<Checklist {...full} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Medir isolação" }),
    );
    const input = screen.getByRole("textbox", { name: "Texto do item" });
    expect(document.activeElement).toBe(input);
    await userEvent.type(input, " 2");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    const data = sentData(actions.updateChecklistItemAction);
    expect(keysOf(data)).toEqual(
      Object.keys(updateChecklistItemSchema.shape).sort(),
    );
    expect(updateChecklistItemSchema.parse(Object.fromEntries(data))).toEqual({
      itemId: "i1",
      version: 2,
      text: "Medir isolação 2",
    });
    await vi.waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Gina Gestora"),
    );
    expect(
      (
        screen.getByRole("textbox", {
          name: "Texto do item",
        }) as HTMLInputElement
      ).value,
    ).toBe("Medir isolação 2");
  });

  it("editar com sucesso fecha a edição; cancelar também", async () => {
    actions.updateChecklistItemAction.mockResolvedValue({
      status: "success",
      message: "Item salvo.",
    });
    render(<Checklist {...full} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Medir isolação" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("textbox", { name: "Texto do item" })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Medir isolação" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await vi.waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "Texto do item" }),
      ).toBeNull(),
    );
    expect(toast.success).toHaveBeenCalledWith("Item salvo.");
  });

  it("contrato: remover pede confirmação e envia item e versão", async () => {
    actions.removeChecklistItemAction.mockResolvedValue({
      status: "success",
      message: "Item removido.",
    });
    render(<Checklist {...full} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Remover Apertar bornes" }),
    );
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/Apertar bornes/)).toBeTruthy();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Remover" }),
    );
    const data = sentData(actions.removeChecklistItemAction);
    expect(keysOf(data)).toEqual(
      Object.keys(removeChecklistItemSchema.shape).sort(),
    );
    expect(removeChecklistItemSchema.parse(Object.fromEntries(data))).toEqual({
      itemId: "i2",
      version: 1,
    });
    await vi.waitFor(() =>
      expect(screen.queryByRole("alertdialog")).toBeNull(),
    );
  });

  it("cancelar a remoção com Esc devolve o foco ao botão Remover do item", async () => {
    render(<Checklist {...full} />);
    const trigger = screen.getByRole("button", {
      name: "Remover Apertar bornes",
    });
    await userEvent.click(trigger);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() =>
      expect(screen.queryByRole("alertdialog")).toBeNull(),
    );
    expect(trigger).toHaveFocus();
  });

  it("contrato: transformar envia item e versão e anuncia a subtarefa criada", async () => {
    actions.convertChecklistItemAction.mockResolvedValue({
      status: "success",
      message: "Item transformado na subtarefa T-13.",
      data: { number: 13 },
    });
    render(<Checklist {...full} />);
    await userEvent.click(
      within(itemRow("Apertar bornes")).getByRole("button", {
        name: "Transformar em subtarefa: Apertar bornes",
      }),
    );
    const data = sentData(actions.convertChecklistItemAction);
    expect(keysOf(data)).toEqual(Object.keys(convertItemSchema.shape).sort());
    expect(convertItemSchema.parse(Object.fromEntries(data))).toEqual({
      itemId: "i2",
      version: 1,
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Item transformado na subtarefa T-13.",
      ),
    );
  });

  it("contrato: subir envia a tarefa, a ordem esperada e a nova", async () => {
    actions.reorderChecklistAction.mockResolvedValue({
      status: "success",
      message: "Ordem salva.",
    });
    render(<Checklist {...full} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Subir Apertar bornes" }),
    );
    const data = sentData(actions.reorderChecklistAction);
    expect(keysOf(data)).toEqual(
      Object.keys(reorderChecklistSchema.shape).sort(),
    );
    expect(reorderChecklistSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      expected: ["i1", "i2"],
      order: ["i2", "i1"],
    });
  });
});

describe("SubtaskSection", () => {
  it("barra de progresso acessível com o valor em texto (canceladas fora da conta)", () => {
    render(
      <SubtaskSection
        projectId="p1"
        number={12}
        subtasks={[
          {
            id: "t13",
            number: 13,
            title: "Medir",
            depth: 1,
            version: 1,
            status: {
              id: "s1",
              name: "Concluído",
              color: "SUCCESS",
              category: "DONE",
            },
            priority: "MEDIUM",
            assignee: null,
            dueDate: null,
            overdue: false,
            completedOn: null,
            completedLate: false,
            blocked: false,
            waiting: false,
            archived: false,
            labels: [],
            values: {},
            can: {
              progress: false,
              update: false,
              labels: false,
              fields: false,
            },
            sprint: null,
            subtasks: [],
          },
        ]}
        progress={{
          total: 6,
          byCategory: { NOT_STARTED: 1, IN_PROGRESS: 1, DONE: 3, CANCELED: 1 },
          overdue: 0,
          blocked: 0,
          estimateTotalMinutes: 0,
          estimateDoneMinutes: 0,
        }}
        canCreate={false}
      />,
    );
    const bar = screen.getByRole("progressbar", {
      name: "Andamento das subtarefas",
    });
    expect(bar.getAttribute("aria-valuenow")).toBe("60");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(bar.getAttribute("aria-valuetext")).toBe("3 de 5 concluídas");
  });
});

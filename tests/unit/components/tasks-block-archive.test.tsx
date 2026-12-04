import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ArchiveTaskButton,
  RestoreTaskButton,
} from "@/components/tasks/archive-task-controls";
import { BlockButton, BlockNotice } from "@/components/tasks/block-panel";
import {
  archiveTaskSchema,
  blockSchema,
  unblockSchema,
} from "@/lib/validation/tasks";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({
  blockTaskAction: vi.fn(),
  unblockTaskAction: vi.fn(),
  archiveTaskAction: vi.fn(),
  restoreTaskAction: vi.fn(),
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
const members = [
  { id: "u2", name: "Ana" },
  { id: "u3", name: "Bruno" },
];
const block = {
  reason: "Aguardando peça",
  owner: { id: "u2", name: "Ana" },
  at: new Date("2026-11-20T15:30:00Z"),
  by: "Caio",
};

const sentData = (fn: ReturnType<typeof vi.fn>): FormData =>
  fn.mock.calls[0][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();

beforeEach(() => {
  for (const fn of Object.values(actions)) fn.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  refresh.mockReset();
});

describe("BlockNotice", () => {
  it("mostra motivo, quem resolve e quem abriu, em destaque com texto", () => {
    render(
      <BlockNotice
        taskId="t1"
        version={3}
        block={block}
        canUnblock={false}
        timeZone={timeZone}
      />,
    );
    const notice = screen.getByRole("status");
    expect(
      within(notice).getByRole("heading", { level: 2, name: "Bloqueada" }),
    ).toBeTruthy();
    expect(notice.textContent).toContain("Aguardando peça");
    expect(notice.textContent).toContain("Quem resolve: Ana");
    expect(notice.textContent).toContain("Aberto por Caio em 20/11/2026");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sem quem resolve, diz que ninguém foi indicado", () => {
    render(
      <BlockNotice
        taskId="t1"
        version={3}
        block={{ ...block, owner: null, by: null }}
        canUnblock={false}
        timeZone={timeZone}
      />,
    );
    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("Quem resolve: ninguém indicado");
    expect(notice.textContent).toContain("Aberto por pessoa removida");
  });

  it("a região viva traz só o aviso; o formulário de desbloquear fica fora dela", () => {
    render(
      <BlockNotice
        taskId="t1"
        version={3}
        block={block}
        canUnblock
        timeZone={timeZone}
      />,
    );
    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("Aguardando peça");
    expect(within(notice).queryByRole("textbox")).toBeNull();
    expect(within(notice).queryByRole("button")).toBeNull();
    expect(screen.getByRole("region", { name: "Bloqueada" })).toContainElement(
      screen.getByRole("textbox"),
    );
  });

  it("contrato: desbloquear envia tarefa, versão e observação", async () => {
    actions.unblockTaskAction.mockResolvedValue({
      status: "success",
      message: "Tarefa desbloqueada.",
    });
    render(
      <BlockNotice
        taskId="t1"
        version={3}
        block={block}
        canUnblock
        timeZone={timeZone}
      />,
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Observação (opcional)" }),
      "Peça chegou",
    );
    await userEvent.click(screen.getByRole("button", { name: "Desbloquear" }));
    const data = sentData(actions.unblockTaskAction);
    expect(keysOf(data)).toEqual(Object.keys(unblockSchema.shape).sort());
    expect(unblockSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 3,
      note: "Peça chegou",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tarefa desbloqueada."),
    );
  });

  it("desbloquear em conflito mostra quem alterou", async () => {
    actions.unblockTaskAction.mockResolvedValue({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Gina", at: null },
      values: { taskId: "t1", version: "3", note: "" },
    });
    render(
      <BlockNotice
        taskId="t1"
        version={3}
        block={block}
        canUnblock
        timeZone={timeZone}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Desbloquear" }));
    await vi.waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Gina"),
    );
  });
});

describe("BlockButton", () => {
  it("contrato: o diálogo envia tarefa, versão, motivo e quem resolve; sucesso fecha", async () => {
    actions.blockTaskAction.mockResolvedValue({
      status: "success",
      message: "Tarefa bloqueada.",
    });
    render(
      <BlockButton
        taskId="t1"
        version={3}
        members={members}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    const dialog = screen.getByRole("dialog", { name: "Bloquear tarefa" });
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Motivo" }),
      "Aguardando peça",
    );
    await chooseOption(
      userEvent,
      within(dialog).getByRole("combobox", { name: "Quem resolve (opcional)" }),
      "Bruno",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Bloquear" }),
    );
    const data = sentData(actions.blockTaskAction);
    expect(keysOf(data)).toEqual(Object.keys(blockSchema.shape).sort());
    expect(blockSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 3,
      reason: "Aguardando peça",
      ownerId: "u3",
    });
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(toast.success).toHaveBeenCalledWith("Tarefa bloqueada.");
  });

  it("fechar com Esc devolve o foco ao botão Bloquear", async () => {
    render(
      <BlockButton
        taskId="t1"
        version={3}
        members={members}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    expect(
      screen.getByRole("dialog", { name: "Bloquear tarefa" }),
    ).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Bloquear" })).toHaveFocus();
  });

  it("erro de campo fica no diálogo, no campo do motivo", async () => {
    actions.blockTaskAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { reason: ["Informe o motivo do bloqueio."] },
      values: { taskId: "t1", version: "3", reason: "", ownerId: "" },
    });
    render(
      <BlockButton
        taskId="t1"
        version={3}
        members={members}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Bloquear" }),
    );
    await vi.waitFor(() =>
      expect(
        within(dialog).getByText("Informe o motivo do bloqueio."),
      ).toBeTruthy(),
    );
    expect(
      within(dialog)
        .getByRole("textbox", { name: "Motivo" })
        .getAttribute("aria-invalid"),
    ).toBe("true");
  });
});

describe("arquivar e restaurar tarefa", () => {
  it("contrato: arquivar explica que as subtarefas vão junto e envia tarefa e versão", async () => {
    actions.archiveTaskAction.mockResolvedValue({
      status: "success",
      message: "Tarefa arquivada.",
    });
    render(<ArchiveTaskButton taskId="t1" version={4} subtasks={2} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Arquivar tarefa" }),
    );
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("2 subtarefas ativas");
    expect(dialog.textContent).toContain("restaurar");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Arquivar" }),
    );
    const data = sentData(actions.archiveTaskAction);
    expect(keysOf(data)).toEqual(Object.keys(archiveTaskSchema.shape).sort());
    expect(archiveTaskSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 4,
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tarefa arquivada."),
    );
  });

  it("sem subtarefas, o diálogo não fala delas", async () => {
    render(<ArchiveTaskButton taskId="t1" version={4} subtasks={0} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Arquivar tarefa" }),
    );
    expect(screen.getByRole("alertdialog").textContent).not.toContain(
      "subtarefa",
    );
  });

  it("contrato: restaurar envia tarefa e versão; recusa vira aviso", async () => {
    actions.restoreTaskAction.mockResolvedValue({
      status: "error",
      message: "Restaure antes a tarefa principal T-10.",
    });
    render(<RestoreTaskButton taskId="t1" version={5} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Restaurar tarefa" }),
    );
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Restaurar",
      }),
    );
    const data = sentData(actions.restoreTaskAction);
    expect(archiveTaskSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 5,
    });
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Restaure antes a tarefa principal T-10.",
      ),
    );
  });
});

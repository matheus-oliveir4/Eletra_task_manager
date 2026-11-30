import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ListSettings } from "@/components/tasks/list-settings";
import { StatusSettings } from "@/components/tasks/status-settings";
import {
  createListSchema,
  createStatusSchema,
  listVersionSchema,
  removeStatusSchema,
  reorderSchema,
  updateListSchema,
  updateStatusSchema,
} from "@/lib/validation/workflow";
import type { WorkflowList, WorkflowStatus } from "@/server/tasks/workflow";
import { chooseOption, fieldValue } from "../../support/choose";

const actions = vi.hoisted(() => ({
  createStatusAction: vi.fn(),
  updateStatusAction: vi.fn(),
  removeStatusAction: vi.fn(),
  reorderStatusesAction: vi.fn(),
  createListAction: vi.fn(),
  updateListAction: vi.fn(),
  archiveListAction: vi.fn(),
  restoreListAction: vi.fn(),
  reorderListsAction: vi.fn(),
}));
vi.mock("@/server/tasks/workflow-actions", () =>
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
const status = (
  id: string,
  name: string,
  category: WorkflowStatus["category"],
  extra: Partial<WorkflowStatus> = {},
): WorkflowStatus => ({
  id,
  name,
  category,
  color: "NEUTRAL",
  position: 0,
  version: 1,
  taskCount: 0,
  ...extra,
});
const statuses = [
  status("s1", "A fazer", "NOT_STARTED", { taskCount: 3 }),
  status("s2", "Em andamento", "IN_PROGRESS", { color: "INFO", taskCount: 1 }),
  status("s3", "Em revisão", "IN_PROGRESS", { color: "WARNING", version: 4 }),
  status("s4", "Concluído", "DONE", { color: "SUCCESS" }),
];
const lists: WorkflowList[] = [
  {
    id: "l1",
    name: "Geral",
    position: 0,
    version: 2,
    archived: false,
    activeTaskCount: 4,
  },
  {
    id: "l2",
    name: "Antiga",
    position: 1,
    version: 5,
    archived: true,
    activeTaskCount: 0,
  },
];

const sentData = (fn: ReturnType<typeof vi.fn>): FormData =>
  fn.mock.calls[0][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();

beforeEach(() => {
  for (const fn of Object.values(actions)) fn.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  refresh.mockReset();
});

describe("StatusSettings", () => {
  it("lista os status com nome, categoria e contagem; o último não iniciado não tem Remover (D6)", () => {
    render(
      <StatusSettings projectId="p1" statuses={statuses} timeZone={timeZone} />,
    );
    const list = screen.getByRole("list", { name: "Status" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(
      within(rows[0]).getByText("Não iniciado · 3 tarefas"),
    ).toBeInTheDocument();
    expect(
      within(rows[1]).getByText("Em execução · 1 tarefa"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Remover A fazer" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Remover Em andamento" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Subir A fazer" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Descer Concluído" }),
    ).toBeDisabled();
  });

  it("somente leitura esconde criação e ações", () => {
    render(
      <StatusSettings
        projectId="p1"
        statuses={statuses}
        timeZone={timeZone}
        readOnly
      />,
    );
    expect(screen.queryByRole("button", { name: "Criar status" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Editar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Subir/ })).toBeNull();
  });

  it("contrato: criar status envia os campos do schema real", async () => {
    actions.createStatusAction.mockResolvedValue({
      status: "success",
      message: "Status criado.",
    });
    render(
      <StatusSettings projectId="p1" statuses={statuses} timeZone={timeZone} />,
    );
    await userEvent.type(
      screen.getByLabelText("Novo status"),
      "Aguardando cliente",
    );
    await chooseOption(userEvent, screen.getByLabelText("Cor"), "Âmbar");
    await chooseOption(
      userEvent,
      screen.getByLabelText("Categoria"),
      "Em execução",
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar status" }));
    const data = sentData(actions.createStatusAction);
    expect(keysOf(data)).toEqual(Object.keys(createStatusSchema.shape).sort());
    expect(createStatusSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      name: "Aguardando cliente",
      color: "WARNING",
      category: "IN_PROGRESS",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Status criado."),
    );
  });

  it("contrato: editar envia versão e mostra o conflito com autor (AC-20)", async () => {
    actions.updateStatusAction.mockResolvedValue({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Gina Gestora", at: "2026-11-24T15:00:00.000Z" },
      values: { name: "Revisão" },
    });
    render(
      <StatusSettings projectId="p1" statuses={statuses} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Em revisão" }),
    );
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Nome");
    await userEvent.clear(name);
    await userEvent.type(name, "Revisão");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    const data = sentData(actions.updateStatusAction);
    expect(keysOf(data)).toEqual(Object.keys(updateStatusSchema.shape).sort());
    expect(updateStatusSchema.parse(Object.fromEntries(data))).toMatchObject({
      statusId: "s3",
      version: 4,
      name: "Revisão",
      color: "WARNING",
      category: "IN_PROGRESS",
    });
    await vi.waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        /Este status foi alterado por Gina Gestora em/,
      ),
    );
  });

  it("depois do conflito, a versão atual carregada chega ao diálogo e o novo envio a usa", async () => {
    actions.updateStatusAction
      .mockResolvedValueOnce({
        status: "error",
        message:
          "Este registro foi alterado por outra pessoa enquanto você editava.",
        conflict: { by: "Gina Gestora", at: "2026-11-24T15:00:00.000Z" },
      })
      .mockResolvedValueOnce({ status: "success", message: "Status salvo." });
    const { rerender } = render(
      <StatusSettings projectId="p1" statuses={statuses} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Em revisão" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    await within(dialog).findByRole("button", {
      name: "Carregar a versão atual",
    });
    // router.refresh() traz a versão gravada pela outra pessoa.
    rerender(
      <StatusSettings
        projectId="p1"
        statuses={statuses.map((item) =>
          item.id === "s3"
            ? { ...item, name: "Revisão final", version: 5 }
            : item,
        )}
        timeZone={timeZone}
      />,
    );
    const current = await screen.findByRole("dialog");
    expect(within(current).getByLabelText("Nome")).toHaveValue("Revisão final");
    await userEvent.click(
      within(current).getByRole("button", { name: "Salvar" }),
    );
    const resent: FormData = actions.updateStatusAction.mock.calls[1][1];
    expect(updateStatusSchema.parse(Object.fromEntries(resent))).toMatchObject({
      statusId: "s3",
      version: 5,
      name: "Revisão final",
    });
  });

  it("o diálogo fecha se o status sumir depois de recarregar", async () => {
    const { rerender } = render(
      <StatusSettings projectId="p1" statuses={statuses} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Em revisão" }),
    );
    await screen.findByRole("dialog");
    rerender(
      <StatusSettings
        projectId="p1"
        statuses={statuses.filter((item) => item.id !== "s3")}
        timeZone={timeZone}
      />,
    );
    await vi.waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("contrato: remover sugere destino da mesma categoria e explica a mudança (D7)", async () => {
    actions.removeStatusAction.mockResolvedValue({
      status: "success",
      message: "Status removido.",
    });
    render(
      <StatusSettings projectId="p1" statuses={statuses} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Remover Em andamento" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(
      "1 tarefa (inclusive subtarefas e arquivadas) passa para o status escolhido.",
    );
    expect(
      fieldValue(within(dialog).getByLabelText("Mover as tarefas para")),
    ).toBe("s3");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Remover status" }),
    );
    const data = sentData(actions.removeStatusAction);
    expect(keysOf(data)).toEqual(Object.keys(removeStatusSchema.shape).sort());
    expect(removeStatusSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      statusId: "s2",
      targetStatusId: "s3",
    });
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("contrato: descer envia a ordem esperada e a nova; erro vira aviso e recarrega no conflito", async () => {
    actions.reorderStatusesAction.mockResolvedValue({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Gina Gestora", at: null },
    });
    render(
      <StatusSettings projectId="p1" statuses={statuses} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Descer A fazer" }),
    );
    const data = sentData(actions.reorderStatusesAction);
    expect(keysOf(data)).toEqual(Object.keys(reorderSchema.shape).sort());
    expect(reorderSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      expected: ["s1", "s2", "s3", "s4"],
      order: ["s2", "s1", "s3", "s4"],
    });
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(refresh).toHaveBeenCalled();
  });
});

describe("ListSettings", () => {
  it("mostra arquivada e tarefas ativas; somente leitura esconde ações", () => {
    const { unmount } = render(
      <ListSettings projectId="p1" lists={lists} timeZone={timeZone} />,
    );
    const rows = within(
      screen.getByRole("list", { name: "Listas" }),
    ).getAllByRole("listitem");
    expect(within(rows[0]).getByText("4 tarefas ativas")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Arquivada")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Arquivar Geral" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Restaurar Antiga" }),
    ).toBeInTheDocument();
    unmount();
    render(
      <ListSettings
        projectId="p1"
        lists={lists}
        timeZone={timeZone}
        readOnly
      />,
    );
    expect(screen.queryByRole("button", { name: "Criar lista" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Arquivar/ })).toBeNull();
  });

  it("contrato: criar e renomear enviam os campos dos schemas reais", async () => {
    actions.createListAction.mockResolvedValue({
      status: "success",
      message: "Lista criada.",
    });
    actions.updateListAction.mockResolvedValue({
      status: "success",
      message: "Lista salva.",
    });
    render(<ListSettings projectId="p1" lists={lists} timeZone={timeZone} />);
    await userEvent.type(screen.getByLabelText("Nova lista"), "Obras civis");
    await userEvent.click(screen.getByRole("button", { name: "Criar lista" }));
    const created = sentData(actions.createListAction);
    expect(keysOf(created)).toEqual(Object.keys(createListSchema.shape).sort());
    expect(createListSchema.parse(Object.fromEntries(created))).toEqual({
      projectId: "p1",
      name: "Obras civis",
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Renomear Geral" }),
    );
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Nome");
    await userEvent.clear(name);
    await userEvent.type(name, "Principal");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    const renamed = sentData(actions.updateListAction);
    expect(keysOf(renamed)).toEqual(Object.keys(updateListSchema.shape).sort());
    expect(updateListSchema.parse(Object.fromEntries(renamed))).toEqual({
      projectId: "p1",
      listId: "l1",
      version: 2,
      name: "Principal",
    });
  });

  it("renomear depois do conflito usa a versão atual carregada", async () => {
    actions.updateListAction
      .mockResolvedValueOnce({
        status: "error",
        message:
          "Este registro foi alterado por outra pessoa enquanto você editava.",
        conflict: { by: "Gina Gestora", at: "2026-11-24T15:00:00.000Z" },
      })
      .mockResolvedValueOnce({ status: "success", message: "Lista salva." });
    const { rerender } = render(
      <ListSettings projectId="p1" lists={lists} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Renomear Geral" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    await within(dialog).findByRole("button", {
      name: "Carregar a versão atual",
    });
    rerender(
      <ListSettings
        projectId="p1"
        lists={lists.map((item) =>
          item.id === "l1" ? { ...item, name: "Principal", version: 3 } : item,
        )}
        timeZone={timeZone}
      />,
    );
    const current = await screen.findByRole("dialog");
    expect(within(current).getByLabelText("Nome")).toHaveValue("Principal");
    await userEvent.click(
      within(current).getByRole("button", { name: "Salvar" }),
    );
    const resent: FormData = actions.updateListAction.mock.calls[1][1];
    expect(updateListSchema.parse(Object.fromEntries(resent))).toMatchObject({
      listId: "l1",
      version: 3,
      name: "Principal",
    });
  });

  it("contrato: arquivar envia lista e versão; a recusa do servidor vira aviso (D9)", async () => {
    actions.archiveListAction.mockResolvedValue({
      status: "error",
      message:
        "A lista tem 4 tarefas ativas. Mova ou arquive as tarefas antes.",
    });
    actions.restoreListAction.mockResolvedValue({
      status: "success",
      message: "Lista restaurada.",
    });
    render(<ListSettings projectId="p1" lists={lists} timeZone={timeZone} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Arquivar Geral" }),
    );
    const data = sentData(actions.archiveListAction);
    expect(keysOf(data)).toEqual(Object.keys(listVersionSchema.shape).sort());
    expect(listVersionSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      listId: "l1",
      version: 2,
    });
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "A lista tem 4 tarefas ativas. Mova ou arquive as tarefas antes.",
      ),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Restaurar Antiga" }),
    );
    expect(
      listVersionSchema.parse(
        Object.fromEntries(sentData(actions.restoreListAction)),
      ),
    ).toEqual({ projectId: "p1", listId: "l2", version: 5 });
  });
});

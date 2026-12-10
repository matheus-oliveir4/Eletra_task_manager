import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuickCreate } from "@/components/tasks/quick-create";
import { TaskForm } from "@/components/tasks/task-form";
import {
  AssigneePicker,
  Collaborators,
  TaskStatusSelect,
} from "@/components/tasks/task-people";
import {
  assignSchema,
  collaboratorSchema,
  createTaskSchema,
  quickCreateSchema,
  statusChangeSchema,
  updateTaskSchema,
} from "@/lib/validation/tasks";
import type { TaskPerson } from "@/server/tasks/queries";
import { chooseOption, fieldValue, optionNames } from "../../support/choose";

const actions = vi.hoisted(() => ({
  createTaskAction: vi.fn(),
  quickCreateTaskAction: vi.fn(),
  updateTaskAction: vi.fn(),
  assignTaskAction: vi.fn(),
  addCollaboratorAction: vi.fn(),
  removeCollaboratorAction: vi.fn(),
  changeTaskStatusAction: vi.fn(),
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
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  unstable_rethrow: () => {},
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const timeZone = "America/Sao_Paulo";
const lists = [
  { id: "l1", name: "Geral" },
  { id: "l2", name: "Campo" },
];
const members = [
  { id: "u1", name: "Ana" },
  { id: "u2", name: "Bruno" },
  { id: "u3", name: "Caio" },
];

const sentData = (fn: ReturnType<typeof vi.fn>): FormData =>
  fn.mock.calls[0][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();
const shapeKeys = (schema: { shape: object }) =>
  Object.keys(schema.shape).sort();

beforeEach(() => {
  for (const fn of Object.values(actions)) fn.mockReset();
  toast.success.mockReset();
  refresh.mockReset();
});

describe("TaskForm", () => {
  it("contrato: criar envia os campos do schema real", async () => {
    actions.createTaskAction.mockResolvedValue({ status: "idle" });
    render(
      <TaskForm
        mode="create"
        action={actions.createTaskAction}
        projectId="p1"
        timeZone={timeZone}
        lists={lists}
        members={members}
      />,
    );
    await userEvent.type(screen.getByLabelText("Título"), "Trocar disjuntor");
    await chooseOption(userEvent, screen.getByLabelText("Tipo"), "Correção");
    await chooseOption(userEvent, screen.getByLabelText("Lista"), "Campo");
    await chooseOption(userEvent, screen.getByLabelText("Prioridade"), "Alta");
    await chooseOption(
      userEvent,
      screen.getByLabelText("Responsável (opcional)"),
      "Bruno",
    );
    await userEvent.type(
      screen.getByLabelText("Estimativa em horas (opcional)"),
      "1,5",
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar tarefa" }));
    const data = sentData(actions.createTaskAction);
    expect(keysOf(data)).toEqual(shapeKeys(createTaskSchema));
    expect(createTaskSchema.parse(Object.fromEntries(data))).toMatchObject({
      projectId: "p1",
      parentNumber: null,
      title: "Trocar disjuntor",
      type: "FIX",
      listId: "l2",
      priority: "HIGH",
      assigneeId: "u2",
      estimate: 90,
    });
  });

  it("subtarefa: sem lista, com o número da principal", async () => {
    actions.createTaskAction.mockResolvedValue({ status: "idle" });
    render(
      <TaskForm
        mode="create"
        action={actions.createTaskAction}
        projectId="p1"
        timeZone={timeZone}
        lists={[]}
        members={members}
        parentNumber={42}
      />,
    );
    expect(screen.queryByLabelText("Lista")).toBeNull();
    await userEvent.type(screen.getByLabelText("Título"), "Medir");
    await userEvent.click(
      screen.getByRole("button", { name: "Criar subtarefa" }),
    );
    expect(
      createTaskSchema.parse(
        Object.fromEntries(sentData(actions.createTaskAction)),
      ),
    ).toMatchObject({ parentNumber: 42, listId: null, title: "Medir" });
  });

  it("mostra os erros nos campos e mantém o que foi digitado", async () => {
    actions.createTaskAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { estimate: ["Use horas com até duas casas, como 1,5."] },
      values: { title: "Medir", estimate: "1h" },
    });
    render(
      <TaskForm
        mode="create"
        action={actions.createTaskAction}
        projectId="p1"
        timeZone={timeZone}
        lists={lists}
        members={members}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar tarefa" }));
    await vi.waitFor(() =>
      expect(
        screen.getByText("Use horas com até duas casas, como 1,5."),
      ).toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Título")).toHaveValue("Medir");
    await vi.waitFor(() =>
      expect(
        screen.getByLabelText("Estimativa em horas (opcional)"),
      ).toHaveFocus(),
    );
  });

  it("contrato: editar envia id e versão, sem responsável, e mostra o conflito (AC-20)", async () => {
    actions.updateTaskAction.mockResolvedValue({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Gina Gestora", at: "2026-11-24T15:00:00.000Z" },
      values: { title: "Meu título" },
    });
    render(
      <TaskForm
        mode="edit"
        action={actions.updateTaskAction}
        projectId="p1"
        timeZone={timeZone}
        lists={lists}
        initial={{
          id: "t1",
          version: 3,
          title: "Original",
          description: null,
          type: "ACTIVITY",
          acceptanceCriteria: null,
          priority: "MEDIUM",
          listId: "l1",
          startDate: "2026-12-01",
          dueDate: null,
          estimateMinutes: 61,
        }}
      />,
    );
    expect(screen.queryByLabelText("Responsável (opcional)")).toBeNull();
    // O valor gravado volta arredondado ao minuto.
    expect(screen.getByLabelText("Estimativa em horas (opcional)")).toHaveValue(
      "1,02",
    );
    const title = screen.getByLabelText("Título");
    await userEvent.clear(title);
    await userEvent.type(title, "Meu título");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    const data = sentData(actions.updateTaskAction);
    expect(keysOf(data)).toEqual(shapeKeys(updateTaskSchema));
    expect(updateTaskSchema.parse(Object.fromEntries(data))).toMatchObject({
      taskId: "t1",
      version: 3,
      title: "Meu título",
      listId: "l1",
      startDate: "2026-12-01",
      estimate: 61,
    });
    // Limite explícito: o padrão do vi.waitFor (1 s) estoura na suíte completa, com os workers em paralelo.
    await vi.waitFor(
      () =>
        expect(screen.getByRole("alert")).toHaveTextContent(
          /Esta tarefa foi alterada por Gina Gestora em/,
        ),
      { timeout: 4000 },
    );
    expect(screen.getByLabelText("Título")).toHaveValue("Meu título");
  });

  it("D24: mostra as sucessoras afetadas; Voltar mantém o digitado e Salvar mesmo assim confirma", async () => {
    const values = (data: FormData) =>
      Object.fromEntries(
        [...data].filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      );
    actions.updateTaskAction.mockImplementation(
      async (_prev: unknown, data: FormData) =>
        data.get("confirmImpact") === "true"
          ? { status: "success", message: "Tarefa salva." }
          : {
              status: "needs_confirmation",
              message:
                "O novo vencimento passa do início de 1 tarefa que aguarda T-3.",
              affected: [
                {
                  number: 8,
                  title: "Compra de cabos",
                  startDate: "2026-12-10",
                },
              ],
              values: values(data),
            },
    );
    render(
      <TaskForm
        mode="edit"
        action={actions.updateTaskAction}
        projectId="p1"
        timeZone={timeZone}
        lists={lists}
        initial={{
          id: "t3",
          version: 2,
          title: "Projeto elétrico",
          description: null,
          type: "ACTIVITY",
          acceptanceCriteria: null,
          priority: "MEDIUM",
          listId: "l1",
          startDate: null,
          dueDate: "2026-12-05",
          estimateMinutes: null,
        }}
      />,
    );
    const due = screen.getByLabelText("Vencimento (opcional)");
    await userEvent.clear(due);
    await userEvent.type(due, "2026-12-15");
    const save = screen.getByRole("button", { name: "Salvar alterações" });
    await userEvent.click(save);

    const dialog = await screen.findByRole("alertdialog", {
      name: "Confirmar o novo vencimento",
    });
    expect(dialog).toHaveTextContent(
      "O novo vencimento passa do início de 1 tarefa que aguarda T-3.",
    );
    expect(dialog).toHaveTextContent("T-8 · Compra de cabos");
    expect(dialog).toHaveTextContent("início em 10/12/2026");
    expect(dialog).toHaveTextContent("Nenhuma tarefa será reagendada.");
    expect(sentData(actions.updateTaskAction).get("confirmImpact")).toBe("");

    await userEvent.click(
      screen.getByRole("button", { name: "Voltar e ajustar" }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByLabelText("Vencimento (opcional)")).toHaveValue(
      "2026-12-15",
    );
    await vi.waitFor(() =>
      expect(screen.getByLabelText("Vencimento (opcional)")).toHaveFocus(),
    );

    await userEvent.click(save);
    await userEvent.click(
      await screen.findByRole("button", { name: "Salvar mesmo assim" }),
    );
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tarefa salva."),
    );
    const last = actions.updateTaskAction.mock.calls.at(-1)![1] as FormData;
    expect(keysOf(last)).toEqual(shapeKeys(updateTaskSchema));
    expect(updateTaskSchema.parse(values(last))).toMatchObject({
      taskId: "t3",
      version: 2,
      dueDate: "2026-12-15",
      confirmImpact: true,
    });
    expect(actions.updateTaskAction).toHaveBeenCalledTimes(3);
  });
});

describe("QuickCreate", () => {
  it("contrato: envia projeto, lista e título; avisa o número criado", async () => {
    actions.quickCreateTaskAction.mockResolvedValue({
      status: "success",
      message: "Tarefa T-7 criada.",
      data: { number: 7 },
    });
    render(<QuickCreate projectId="p1" lists={lists} defaultListId="l2" />);
    expect(fieldValue(screen.getByLabelText("Lista"))).toBe("l2");
    await userEvent.type(screen.getByLabelText("Nova tarefa"), "Medir");
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    const data = sentData(actions.quickCreateTaskAction);
    expect(keysOf(data)).toEqual(shapeKeys(quickCreateSchema));
    expect(quickCreateSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      listId: "l2",
      title: "Medir",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tarefa T-7 criada."),
    );
  });

  it("com uma só lista, envia a lista sem perguntar; erro do título aparece no campo", async () => {
    actions.quickCreateTaskAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { title: ["Informe o título."] },
      values: { title: "" },
    });
    render(<QuickCreate projectId="p1" lists={[lists[0]]} />);
    expect(screen.queryByLabelText("Lista")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    expect(sentData(actions.quickCreateTaskAction).get("listId")).toBe("l1");
    await vi.waitFor(() =>
      expect(screen.getByText("Informe o título.")).toBeInTheDocument(),
    );
  });
});

describe("controles do detalhe", () => {
  const person = (id: string, name: string, hasAccess = true): TaskPerson => ({
    id,
    name,
    hasAccess,
  });

  it("contrato: escolher o status já grava, com tarefa e versão, sem botão", async () => {
    actions.changeTaskStatusAction.mockResolvedValue({
      status: "success",
      message: "Status atualizado.",
    });
    render(
      <TaskStatusSelect
        taskId="t1"
        version={2}
        statusId="s1"
        statuses={[
          { id: "s1", name: "A fazer" },
          { id: "s2", name: "Em andamento" },
        ]}
        timeZone={timeZone}
      />,
    );
    await chooseOption(
      userEvent,
      screen.getByLabelText("Status"),
      "Em andamento",
    );
    expect(screen.queryByRole("button", { name: "Mudar status" })).toBeNull();
    const data = sentData(actions.changeTaskStatusAction);
    expect(keysOf(data)).toEqual(shapeKeys(statusChangeSchema));
    expect(statusChangeSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 2,
      statusId: "s2",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Status atualizado."),
    );
  });

  it("contrato: escolher o responsável já grava; sem permissão só mostra o nome", async () => {
    actions.assignTaskAction.mockResolvedValue({
      status: "error",
      message: "Esta pessoa não tem acesso ao projeto.",
      fieldErrors: { assigneeId: ["Esta pessoa não tem acesso ao projeto."] },
      values: { assigneeId: "u3" },
    });
    const { rerender } = render(
      <AssigneePicker
        taskId="t1"
        version={2}
        assignee={person("u1", "Ana")}
        members={members}
        canEdit
        timeZone={timeZone}
      />,
    );
    await chooseOption(userEvent, screen.getByLabelText("Responsável"), "Caio");
    expect(screen.queryByRole("button", { name: "Atribuir" })).toBeNull();
    const data = sentData(actions.assignTaskAction);
    expect(keysOf(data)).toEqual(shapeKeys(assignSchema));
    expect(assignSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 2,
      assigneeId: "u3",
    });
    await vi.waitFor(() =>
      expect(
        screen.getByText("Esta pessoa não tem acesso ao projeto."),
      ).toBeInTheDocument(),
    );
    rerender(
      <AssigneePicker
        taskId="t1"
        version={2}
        assignee={person("u1", "Ana", false)}
        members={members}
        canEdit={false}
        timeZone={timeZone}
      />,
    );
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText("Sem acesso ao projeto")).toBeInTheDocument();
  });

  it("responsável que perdeu o acesso continua escolhido, marcado, e nada é gravado sozinho", () => {
    render(
      <AssigneePicker
        taskId="t1"
        version={2}
        assignee={person("u9", "Dora", false)}
        members={members}
        canEdit
        timeZone={timeZone}
      />,
    );
    expect(screen.getByLabelText("Responsável")).toHaveTextContent("Dora");
    expect(screen.getByText("Sem acesso ao projeto")).toBeInTheDocument();
    expect(actions.assignTaskAction).not.toHaveBeenCalled();
  });

  it("contrato: colaboradores adiciona quem não está na tarefa e remove pelo nome", async () => {
    actions.addCollaboratorAction.mockResolvedValue({
      status: "success",
      message: "Colaborador adicionado.",
    });
    actions.removeCollaboratorAction.mockResolvedValue({
      status: "success",
      message: "Colaborador removido.",
    });
    render(
      <Collaborators
        taskId="t1"
        collaborators={[person("u2", "Bruno", false)]}
        assigneeId="u1"
        members={members}
        canEdit
        timeZone={timeZone}
      />,
    );
    const select = screen.getByLabelText("Adicionar colaborador");
    expect(await optionNames(userEvent, select)).toEqual([
      "Escolha uma pessoa",
      "Caio",
    ]);
    await chooseOption(userEvent, select, "Caio");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    const added = sentData(actions.addCollaboratorAction);
    expect(keysOf(added)).toEqual(shapeKeys(collaboratorSchema));
    expect(collaboratorSchema.parse(Object.fromEntries(added))).toEqual({
      taskId: "t1",
      userId: "u3",
    });
    expect(screen.getByText("Sem acesso ao projeto")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Remover Bruno dos colaboradores" }),
    );
    expect(
      collaboratorSchema.parse(
        Object.fromEntries(sentData(actions.removeCollaboratorAction)),
      ),
    ).toEqual({ taskId: "t1", userId: "u2" });
  });
});

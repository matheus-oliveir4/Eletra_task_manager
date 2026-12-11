import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LabelPicker } from "@/components/tasks/label-picker";
import {
  TaskDueDateField,
  TaskPrioritySelect,
} from "@/components/tasks/task-planning";
import {
  dueDateChangeSchema,
  priorityChangeSchema,
} from "@/lib/validation/tasks";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({
  changeTaskPriorityAction: vi.fn(),
  changeTaskDueDateAction: vi.fn(),
  assignTaskAction: vi.fn(),
  addCollaboratorAction: vi.fn(),
  removeCollaboratorAction: vi.fn(),
  changeTaskStatusAction: vi.fn(),
  setTaskLabelsAction: vi.fn(),
}));
vi.mock("@/server/tasks/actions", () => actions);
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const timeZone = "America/Sao_Paulo";
const sent = (action: ReturnType<typeof vi.fn>, call = 0) =>
  Object.fromEntries(action.mock.calls[call][1] as FormData);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("prioridade no detalhe", () => {
  it("escolher já grava, sem botão", async () => {
    actions.changeTaskPriorityAction.mockResolvedValue({
      status: "success",
      message: "Prioridade atualizada.",
    });
    render(
      <TaskPrioritySelect
        taskId="t1"
        version={2}
        priority="MEDIUM"
        timeZone={timeZone}
      />,
    );
    await chooseOption(userEvent, screen.getByLabelText("Prioridade"), "Alta");
    expect(
      priorityChangeSchema.parse(sent(actions.changeTaskPriorityAction)),
    ).toEqual({ taskId: "t1", version: 2, priority: "HIGH" });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Prioridade atualizada."),
    );
  });
});

describe("vencimento no detalhe", () => {
  const field = () => screen.getByLabelText("Vencimento");
  const type = (value: string) =>
    fireEvent.change(field(), { target: { value } });
  const view = (dueDate: string | null = "2026-12-10") => (
    <TaskDueDateField
      taskId="t1"
      version={2}
      dueDate={dueDate}
      timeZone={timeZone}
    />
  );

  it("Enter grava e o campo continua com o foco; sair depois não grava de novo", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.changeTaskDueDateAction.mockReturnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    render(view());
    await userEvent.click(field());
    type("2026-12-18");
    await userEvent.keyboard("{Enter}");
    expect(
      dueDateChangeSchema.parse(sent(actions.changeTaskDueDateAction)),
    ).toEqual({
      taskId: "t1",
      version: 2,
      dueDate: "2026-12-18",
      confirmImpact: false,
    });
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("2026-12-18");
    await userEvent.tab();
    expect(actions.changeTaskDueDateAction).toHaveBeenCalledTimes(1);
    finish({ status: "success", message: "Vencimento atualizado." });
  });

  it("Esc volta ao valor gravado e marca o campo só enquanto há mudança", async () => {
    render(view());
    await userEvent.click(field());
    expect(field()).not.toHaveAttribute("data-edicao");
    type("2026-12-18");
    expect(field()).toHaveAttribute("data-edicao");
    await userEvent.keyboard("{Escape}");
    expect(field()).toHaveValue("2026-12-10");
    expect(field()).not.toHaveAttribute("data-edicao");
    await userEvent.tab();
    expect(actions.changeTaskDueDateAction).not.toHaveBeenCalled();
  });

  it("acompanha o valor novo do servidor", () => {
    const rendered = render(view(null));
    expect(field()).toHaveValue("");
    rendered.rerender(view("2026-12-22"));
    expect(field()).toHaveValue("2026-12-22");
  });

  it("recusa do servidor aparece no campo e o valor volta", async () => {
    const message = "O vencimento não pode ser anterior ao início.";
    actions.changeTaskDueDateAction.mockResolvedValue({
      status: "error",
      message,
      fieldErrors: { dueDate: [message] },
      values: { dueDate: "2026-12-01" },
    });
    render(view());
    await userEvent.click(field());
    type("2026-12-01");
    await userEvent.keyboard("{Enter}");
    await screen.findByText(message);
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveValue("2026-12-10");
  });

  it("D24: confirma no diálogo, reenvia e devolve o foco ao campo", async () => {
    actions.changeTaskDueDateAction
      .mockResolvedValueOnce({
        status: "needs_confirmation",
        message:
          "O novo vencimento passa do início de 1 tarefa que aguarda T-12.",
        affected: [{ number: 13, title: "Ligar", startDate: "2026-12-15" }],
        values: { dueDate: "2026-12-18" },
      })
      .mockResolvedValueOnce({
        status: "success",
        message: "Vencimento atualizado.",
      });
    render(view());
    await userEvent.click(field());
    type("2026-12-18");
    await userEvent.keyboard("{Enter}");
    await userEvent.click(
      await screen.findByRole("button", { name: "Salvar mesmo assim" }),
    );
    expect(sent(actions.changeTaskDueDateAction, 1)).toEqual({
      taskId: "t1",
      version: "2",
      dueDate: "2026-12-18",
      confirmImpact: "true",
    });
    await vi.waitFor(() => expect(field()).toHaveFocus());
    expect(actions.changeTaskDueDateAction).toHaveBeenCalledTimes(2);
  });
});

describe("uma gravação por vez no painel", () => {
  const view = (taskId: string) => (
    <TaskDueDateField
      taskId={taskId}
      version={2}
      dueDate="2026-12-10"
      timeZone={timeZone}
    />
  );

  it("enquanto a prioridade grava, o vencimento da mesma tarefa espera", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.changeTaskPriorityAction.mockReturnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    render(
      <>
        <TaskPrioritySelect
          taskId="t1"
          version={2}
          priority="MEDIUM"
          timeZone={timeZone}
        />
        <LabelPicker
          taskId="t1"
          version={2}
          labels={[]}
          options={[
            { id: "e1", name: "Cliente", color: "INFO", archived: false },
          ]}
          canEdit
          timeZone={timeZone}
        />
        <div data-testid="mesma">{view("t1")}</div>
        <div data-testid="outra">{view("t2")}</div>
      </>,
    );
    // Dois campos na mesma página repetem o `id`: a busca pelo rótulo não separa um do outro.
    const field = (box: string) =>
      screen.getByTestId(box).querySelector("input[type=date]");
    await chooseOption(userEvent, screen.getByLabelText("Prioridade"), "Alta");

    const labels = screen.getByRole("button", { name: "Editar etiquetas" });
    expect(labels).toBeDisabled();
    expect(field("mesma")).toBeDisabled();
    expect(field("outra")).not.toBeDisabled();
    // O campo que está gravando não se desabilita: o foco continua nele.
    expect(screen.getByLabelText("Prioridade")).not.toBeDisabled();

    finish({ status: "success", message: "Prioridade atualizada." });
    await vi.waitFor(() => expect(field("mesma")).not.toBeDisabled());
  });
});

describe("escolha feita durante a espera", () => {
  it("avisa em vez de descartar calada", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.changeTaskDueDateAction.mockReturnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    render(
      <>
        <TaskDueDateField
          taskId="t1"
          version={2}
          dueDate="2026-12-10"
          timeZone={timeZone}
        />
        <TaskPrioritySelect
          taskId="t1"
          version={2}
          priority="MEDIUM"
          timeZone={timeZone}
        />
      </>,
    );
    await userEvent.click(screen.getByLabelText("Vencimento"));
    fireEvent.change(screen.getByLabelText("Vencimento"), {
      target: { value: "2026-12-18" },
    });
    // Sair da data grava; a lista da prioridade abre no mesmo gesto.
    await chooseOption(userEvent, screen.getByLabelText("Prioridade"), "Alta");

    expect(actions.changeTaskDueDateAction).toHaveBeenCalledTimes(1);
    expect(actions.changeTaskPriorityAction).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Aguarde a gravação anterior e escolha de novo.",
    );
    finish({ status: "success", message: "Vencimento atualizado." });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
  });
});

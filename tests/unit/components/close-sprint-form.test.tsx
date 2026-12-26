import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CloseSprintForm } from "@/components/sprints/close-sprint-form";
import type { CloseSprintPage } from "@/server/sprints/queries";

const closeSprintAction = vi.hoisted(() => vi.fn());
const cancelSprintAction = vi.hoisted(() => vi.fn());
vi.mock("@/server/sprints/actions", () => ({
  closeSprintAction: (prev: unknown, data: FormData) =>
    closeSprintAction(prev, data),
  cancelSprintAction: (prev: unknown, data: FormData) =>
    cancelSprintAction(prev, data),
}));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  useRouter: () => router,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const pending: CloseSprintPage["pending"] = [
  {
    id: "t1",
    number: 3,
    title: "Trocar disjuntor",
    assignee: "Ana Souza",
    status: "Em andamento",
    blocked: false,
  },
  {
    id: "t2",
    number: 4,
    title: "Medir corrente",
    assignee: null,
    status: "A fazer",
    blocked: true,
  },
];
const targets = [{ id: "sp2", name: "Sprint 13", status: "PLANNED" as const }];
const counts = { completed: 5, canceled: 1, blocked: 1, pending: 2 };

function setup(
  props: Partial<React.ComponentProps<typeof CloseSprintForm>> = {},
) {
  render(
    <CloseSprintForm
      projectId="p1"
      sprint={{ id: "sp1", name: "Sprint 12", version: 4 }}
      mode="close"
      counts={counts}
      pending={pending}
      targets={targets}
      {...props}
    />,
  );
}

const sent = (mock: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((mock.mock.calls.at(-1)![1] as FormData).entries());

async function decide(label: string, option: string) {
  await userEvent.click(screen.getByRole("combobox", { name: label }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

beforeEach(() => {
  closeSprintAction.mockReset();
  cancelSprintAction.mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe("CloseSprintForm", () => {
  it("resumo no alto: concluídas, canceladas, bloqueadas e quantas faltam", () => {
    setup();
    const summary = screen.getByRole("group", { name: "Resumo da sprint" });
    expect(within(summary).getByText("Concluídas")).toBeInTheDocument();
    expect(summary).toHaveTextContent("Concluídas5");
    expect(summary).toHaveTextContent("Canceladas1");
    expect(summary).toHaveTextContent("Bloqueadas1");
    expect(summary).toHaveTextContent("Faltam2");
  });

  it("uma linha por pendência, com a escolha entre voltar ao backlog e transferir", async () => {
    setup();
    const list = screen.getByRole("list", { name: "Pendências" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByText("Trocar disjuntor")).toBeInTheDocument();
    expect(within(list).getByText("Bloqueada")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("combobox", { name: "Decisão para T-3" }),
    );
    expect(
      (await screen.findAllByRole("option")).map(
        (option) => option.textContent,
      ),
    ).toEqual(["Decidir…", "Voltar ao backlog", "Transferir para Sprint 13"]);
  });

  it("o botão só habilita com todas as pendências decididas e o resumo preenchido", async () => {
    setup();
    const button = screen.getByRole("button", { name: "Encerrar sprint" });
    expect(button).toBeDisabled();
    await decide("Decisão para T-3", "Voltar ao backlog");
    await decide("Decisão para T-4", "Transferir para Sprint 13");
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Resumo do ciclo/), "Fechou.");
    expect(button).toBeEnabled();
  });

  it("monta decisions como taskId:RETURN e taskId:TRANSFER:sprintId e envia a versão", async () => {
    closeSprintAction.mockResolvedValue({
      status: "success",
      message: "Sprint encerrada.",
    });
    setup();
    await decide("Decisão para T-3", "Voltar ao backlog");
    await decide("Decisão para T-4", "Transferir para Sprint 13");
    await userEvent.type(screen.getByLabelText(/Resumo do ciclo/), "Fechou.");
    await userEvent.click(
      screen.getByRole("button", { name: "Encerrar sprint" }),
    );
    await waitFor(() => expect(closeSprintAction).toHaveBeenCalled());
    expect(sent(closeSprintAction)).toEqual({
      sprintId: "sp1",
      version: "4",
      summary: "Fechou.",
      decisions: "t1:RETURN,t2:TRANSFER:sp2",
    });
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/projetos/p1/sprints/sp1"),
    );
    expect(toast.success).toHaveBeenCalledWith("Sprint encerrada.");
  });

  it("'Voltar todas ao backlog' decide todas de uma vez", async () => {
    setup();
    await userEvent.click(
      screen.getByRole("button", { name: "Voltar todas ao backlog" }),
    );
    await userEvent.type(screen.getByLabelText(/Resumo do ciclo/), "Ok");
    expect(
      screen.getByRole("button", { name: "Encerrar sprint" }),
    ).toBeEnabled();
  });

  it("sem sprint planejada, a única escolha é voltar ao backlog", async () => {
    setup({ targets: [] });
    await userEvent.click(
      screen.getByRole("combobox", { name: "Decisão para T-3" }),
    );
    expect(
      (await screen.findAllByRole("option")).map(
        (option) => option.textContent,
      ),
    ).toEqual(["Decidir…", "Voltar ao backlog"]);
  });

  it("sem pendências só o resumo é exigido", async () => {
    setup({ pending: [], counts: { ...counts, pending: 0, blocked: 0 } });
    expect(
      screen.getByText("Nenhuma pendência: todas as tarefas já terminaram."),
    ).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Encerrar sprint" });
    expect(button).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText(/Resumo do ciclo/),
      "Tudo certo",
    );
    expect(button).toBeEnabled();
  });

  it("cancelar: o resumo é opcional e usa a action de cancelar", async () => {
    cancelSprintAction.mockResolvedValue({
      status: "success",
      message: "Sprint cancelada.",
    });
    setup({ mode: "cancel" });
    expect(screen.getByLabelText(/Motivo ou resumo/)).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Cancelar sprint" });
    await userEvent.click(
      screen.getByRole("button", { name: "Voltar todas ao backlog" }),
    );
    expect(button).toBeEnabled();
    await userEvent.click(button);
    await waitFor(() => expect(cancelSprintAction).toHaveBeenCalled());
    expect(closeSprintAction).not.toHaveBeenCalled();
    expect(sent(cancelSprintAction)).toMatchObject({
      sprintId: "sp1",
      decisions: "t1:RETURN,t2:RETURN",
    });
  });

  it("recusa do servidor aparece na tela e recarrega as pendências", async () => {
    closeSprintAction.mockResolvedValue({
      status: "error",
      message: "1 pendência(s) sem decisão. Atualize a tela e decida cada uma.",
    });
    setup();
    await userEvent.click(
      screen.getByRole("button", { name: "Voltar todas ao backlog" }),
    );
    await userEvent.type(screen.getByLabelText(/Resumo do ciclo/), "Ok");
    await userEvent.click(
      screen.getByRole("button", { name: "Encerrar sprint" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "pendência(s) sem decisão",
    );
    expect(router.refresh).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("erro de campo do resumo é mostrado no campo", async () => {
    closeSprintAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos.",
      fieldErrors: { summary: ["Escreva o resumo do ciclo."] },
      values: { summary: "" },
    });
    setup({ pending: [], counts: { ...counts, pending: 0, blocked: 0 } });
    await userEvent.type(screen.getByLabelText(/Resumo do ciclo/), "x");
    await userEvent.click(
      screen.getByRole("button", { name: "Encerrar sprint" }),
    );
    expect(
      await screen.findByText("Escreva o resumo do ciclo."),
    ).toBeInTheDocument();
  });
});

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SprintActionsMenu } from "@/components/sprints/sprint-actions-menu";
import type { SprintDetails } from "@/server/sprints/queries";

const startSprintAction = vi.hoisted(() => vi.fn());
const updateSprintAction = vi.hoisted(() => vi.fn());
vi.mock("@/server/sprints/actions", () => ({
  startSprintAction: (prev: unknown, data: FormData) =>
    startSprintAction(prev, data),
  updateSprintAction: (prev: unknown, data: FormData) =>
    updateSprintAction(prev, data),
}));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  useRouter: () => ({ refresh: vi.fn() }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const base: SprintDetails = {
  id: "sp1",
  name: "Sprint 12",
  status: "PLANNED",
  overdue: false,
  goal: "Fechar o piloto",
  description: "Detalhes",
  startsAt: new Date("2026-12-21T12:00:00Z"),
  endsAt: new Date("2026-12-28T21:00:00Z"),
  timeZone: "America/Sao_Paulo",
  owner: { id: "u1", name: "Ana Souza" },
  summary: null,
  version: 3,
};
const members = [
  { id: "u1", name: "Ana Souza" },
  { id: "u2", name: "Bruno Lima" },
];

function renderMenu(overrides: Partial<SprintDetails> = {}, canManage = true) {
  return render(
    <SprintActionsMenu
      projectId="p1"
      sprint={{ ...base, ...overrides }}
      members={members}
      canManage={canManage}
    />,
  );
}

const sent = (mock: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((mock.mock.calls.at(-1)![1] as FormData).entries());

beforeEach(() => {
  startSprintAction.mockReset();
  updateSprintAction.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe("SprintActionsMenu: quem vê o quê", () => {
  it("sem permissão de gerir não mostra nada", () => {
    const { container } = renderMenu({}, false);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(["CLOSED", "CANCELED"] as const)(
    "sprint %s é somente leitura: nenhuma ação",
    (status) => {
      const { container } = renderMenu({ status });
      expect(container).toBeEmptyDOMElement();
    },
  );

  it("Planejada: Iniciar à vista; Editar e Cancelar no menu; sem Encerrar", async () => {
    renderMenu();
    expect(
      screen.getByRole("button", { name: "Iniciar sprint" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Encerrar sprint" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    expect(
      await screen.findByRole("menuitem", { name: "Editar sprint" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Cancelar sprint" }),
    ).toHaveAttribute(
      "href",
      "/projetos/p1/sprints/sp1/encerrar?acao=cancelar",
    );
  });

  it("Em andamento: Encerrar leva à tela de encerramento; sem Iniciar", async () => {
    renderMenu({ status: "ACTIVE" });
    expect(
      screen.getByRole("link", { name: "Encerrar sprint" }),
    ).toHaveAttribute("href", "/projetos/p1/sprints/sp1/encerrar");
    expect(screen.queryByRole("button", { name: "Iniciar sprint" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    expect(
      await screen.findByRole("menuitem", { name: "Cancelar sprint" }),
    ).toBeInTheDocument();
  });
});

describe("Iniciar sprint", () => {
  it("envia a sprint e a versão, sem confirmação de vencimento", async () => {
    startSprintAction.mockResolvedValue({
      status: "success",
      message: "Sprint iniciada.",
    });
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: "Iniciar sprint" }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sprint iniciada."),
    );
    expect(sent(startSprintAction)).toEqual({
      sprintId: "sp1",
      version: "3",
      confirmLate: "false",
    });
  });

  it("tarefas vencendo depois do fim: mostra o aviso e reenvia com confirmLate=true", async () => {
    const message =
      "2 tarefa(s) vencem depois do fim da sprint: T-3, T-4. Confirme para iniciar assim mesmo.";
    startSprintAction
      .mockResolvedValueOnce({
        status: "error",
        message,
        fieldErrors: { confirmLate: [message] },
      })
      .mockResolvedValueOnce({
        status: "success",
        message: "Sprint iniciada.",
      });
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: "Iniciar sprint" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(message)).toBeInTheDocument();
    // O aviso não vira toast de erro: a pessoa decide no diálogo.
    expect(toast.error).not.toHaveBeenCalled();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Iniciar assim mesmo" }),
    );
    await waitFor(() => expect(startSprintAction).toHaveBeenCalledTimes(2));
    expect(sent(startSprintAction)).toMatchObject({ confirmLate: "true" });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("Voltar fecha o aviso sem iniciar", async () => {
    const message = "1 tarefa(s) vencem depois do fim da sprint: T-3.";
    startSprintAction.mockResolvedValue({
      status: "error",
      message,
      fieldErrors: { confirmLate: [message] },
    });
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: "Iniciar sprint" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Voltar" }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(startSprintAction).toHaveBeenCalledTimes(1);
  });

  it("outra recusa do servidor vira aviso de erro, sem diálogo", async () => {
    startSprintAction.mockResolvedValue({
      status: "error",
      message: "Só uma sprint planejada pode ser iniciada.",
    });
    renderMenu();
    await userEvent.click(
      screen.getByRole("button", { name: "Iniciar sprint" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Só uma sprint planejada pode ser iniciada.",
      ),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("Editar sprint", () => {
  async function openEdit() {
    renderMenu({ status: "ACTIVE" });
    await userEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Editar sprint" }),
    );
    return screen.findByRole("dialog", { name: "Editar sprint" });
  }

  it("abre com os valores atuais, no fuso da organização", async () => {
    const dialog = await openEdit();
    expect(within(dialog).getByLabelText("Nome")).toHaveValue("Sprint 12");
    expect(within(dialog).getByLabelText(/Objetivo/)).toHaveValue(
      "Fechar o piloto",
    );
    expect(within(dialog).getByLabelText("Data de início")).toHaveValue(
      "2026-12-21",
    );
    expect(within(dialog).getByLabelText("Hora de início")).toHaveValue(
      "09:00",
    );
    expect(within(dialog).getByLabelText("Data de término")).toHaveValue(
      "2026-12-28",
    );
    expect(within(dialog).getByLabelText("Hora de término")).toHaveValue(
      "18:00",
    );
  });

  it("salvar envia sprintId, versão e a descrição atual (não a apaga)", async () => {
    updateSprintAction.mockResolvedValue({
      status: "success",
      message: "Sprint salva.",
    });
    const dialog = await openEdit();
    await userEvent.clear(within(dialog).getByLabelText("Nome"));
    await userEvent.type(within(dialog).getByLabelText("Nome"), "Sprint 12b");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    await waitFor(() => expect(updateSprintAction).toHaveBeenCalled());
    expect(sent(updateSprintAction)).toMatchObject({
      sprintId: "sp1",
      version: "3",
      name: "Sprint 12b",
      description: "Detalhes",
      ownerId: "u1",
      startsAt: "2026-12-21T09:00",
      endsAt: "2026-12-28T18:00",
    });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sprint salva."),
    );
  });
});

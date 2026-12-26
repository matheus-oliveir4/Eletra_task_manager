import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NewSprintDialog } from "@/components/sprints/new-sprint-dialog";
import { createSprintSchema } from "@/lib/validation/sprint";

const createSprintAction = vi.hoisted(() => vi.fn());
vi.mock("@/server/sprints/actions", () => ({
  createSprintAction: (prev: unknown, data: FormData) =>
    createSprintAction(prev, data),
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const members = [
  { id: "u1", name: "Ana Souza" },
  { id: "u2", name: "Bruno Lima" },
];

beforeEach(() => {
  createSprintAction.mockReset();
  toast.success.mockReset();
});

async function openDialog() {
  render(
    <NewSprintDialog
      projectId="p1"
      members={members}
      defaultOwnerId="u1"
      timeZone="America/Sao_Paulo"
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Nova sprint" }));
  return screen.findByRole("dialog", { name: "Nova sprint" });
}

async function fill(dialog: HTMLElement) {
  await userEvent.type(within(dialog).getByLabelText("Nome"), "Sprint 12");
  await userEvent.type(
    within(dialog).getByLabelText("Data de início"),
    "2026-12-21",
  );
  await userEvent.type(
    within(dialog).getByLabelText("Hora de início"),
    "09:00",
  );
  await userEvent.type(
    within(dialog).getByLabelText("Data de término"),
    "2026-12-28",
  );
  await userEvent.type(
    within(dialog).getByLabelText("Hora de término"),
    "18:00",
  );
}

describe("NewSprintDialog", () => {
  it("abre o diálogo com o foco no nome e mostra o fuso do período", async () => {
    const dialog = await openDialog();
    expect(within(dialog).getByLabelText("Nome")).toHaveFocus();
    expect(within(dialog).getByText(/America\/Sao_Paulo/)).toBeInTheDocument();
    expect(
      within(dialog).getByRole("combobox", { name: "Responsável" }),
    ).toHaveTextContent("Ana Souza");
  });

  it("envia o período montado como AAAA-MM-DDTHH:mm, aceito pelo schema do servidor", async () => {
    createSprintAction.mockResolvedValue({
      status: "success",
      message: "Sprint criada.",
    });
    const dialog = await openDialog();
    await fill(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar sprint" }),
    );
    await waitFor(() => expect(createSprintAction).toHaveBeenCalledTimes(1));
    const data: FormData = createSprintAction.mock.calls[0][1];
    const values = Object.fromEntries(data.entries());
    expect(values).toMatchObject({
      projectId: "p1",
      name: "Sprint 12",
      ownerId: "u1",
      startsAt: "2026-12-21T09:00",
      endsAt: "2026-12-28T18:00",
    });
    expect(createSprintSchema.safeParse(values).success).toBe(true);
  });

  it("em sucesso fecha o diálogo, avisa e devolve o foco ao botão", async () => {
    createSprintAction.mockResolvedValue({
      status: "success",
      message: "Sprint criada.",
    });
    const dialog = await openDialog();
    await fill(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar sprint" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(toast.success).toHaveBeenCalledWith("Sprint criada.");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Nova sprint" })).toHaveFocus(),
    );
  });

  it("mostra o erro do servidor no campo e mantém o que foi digitado", async () => {
    createSprintAction.mockResolvedValue({
      status: "error",
      message: "Corrija os campos.",
      fieldErrors: {
        name: ["Já existe uma sprint com esse nome neste projeto."],
        endsAt: ["O término deve ser depois do início."],
      },
      values: {
        name: "Sprint 12",
        startsAt: "2026-12-21T09:00",
        endsAt: "2026-12-28T18:00",
        ownerId: "u1",
      },
    });
    const dialog = await openDialog();
    await fill(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar sprint" }),
    );
    // O campo é remontado quando os valores voltam do servidor: a consulta é refeita a cada tentativa.
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Nome")).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );
    const name = within(dialog).getByLabelText("Nome");
    expect(
      within(dialog).getByText(
        "Já existe uma sprint com esse nome neste projeto.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("O término deve ser depois do início."),
    ).toBeInTheDocument();
    expect(name).toHaveFocus();
    expect(name).toHaveValue("Sprint 12");
    expect(within(dialog).getByLabelText("Data de término")).toHaveValue(
      "2026-12-28",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("sem data e hora o envio vai vazio e o servidor recusa com a mensagem do schema", async () => {
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText("Nome"), "Sprint 12");
    await userEvent.type(
      within(dialog).getByLabelText("Data de início"),
      "2026-12-21",
    );
    createSprintAction.mockResolvedValue({ status: "error", message: "x" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Criar sprint" }),
    );
    await waitFor(() => expect(createSprintAction).toHaveBeenCalled());
    const data: FormData = createSprintAction.mock.calls[0][1];
    // Hora faltando: não monta um instante pela metade.
    expect(data.get("startsAt")).toBe("");
    expect(data.get("endsAt")).toBe("");
  });
});

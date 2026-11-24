import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ArchiveProjectButton,
  RestoreProjectButton,
} from "@/components/projects/archive-controls";
import { projectVersionSchema } from "@/lib/validation/projects";

const archiveProjectAction = vi.fn();
const restoreProjectAction = vi.fn();
vi.mock("@/server/projects/actions", () => ({
  archiveProjectAction: (input: unknown) => archiveProjectAction(input),
  restoreProjectAction: (input: unknown) => restoreProjectAction(input),
}));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

beforeEach(() => {
  for (const fn of [
    archiveProjectAction,
    restoreProjectAction,
    refresh,
    toast.success,
    toast.error,
  ])
    fn.mockReset();
});

describe("ArchiveProjectButton", () => {
  it("contrato: explica o impacto, confirma e envia id e versão", async () => {
    const user = userEvent.setup();
    archiveProjectAction.mockResolvedValue({
      status: "success",
      message: "Projeto arquivado.",
    });
    render(<ArchiveProjectButton projectId="p1" version={3} />);
    await user.click(screen.getByRole("button", { name: "Arquivar projeto" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByRole("heading", { name: "Arquivar projeto?" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/sai da lista padrão e fica somente leitura/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Projetos > Arquivados/),
    ).toBeInTheDocument();
    expect(archiveProjectAction).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Arquivar" }));
    await vi.waitFor(() =>
      expect(archiveProjectAction).toHaveBeenCalledWith({
        projectId: "p1",
        version: 3,
      }),
    );
    expect(
      projectVersionSchema.safeParse(archiveProjectAction.mock.calls[0][0])
        .success,
    ).toBe(true);
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Projeto arquivado."),
    );
  });

  it("cancelar não envia; erro com conflito avisa e recarrega", async () => {
    const user = userEvent.setup();
    render(<ArchiveProjectButton projectId="p1" version={3} />);
    await user.click(screen.getByRole("button", { name: "Arquivar projeto" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Cancelar",
      }),
    );
    expect(archiveProjectAction).not.toHaveBeenCalled();

    archiveProjectAction.mockResolvedValue({
      status: "error",
      message: "Este registro foi alterado por outra pessoa.",
      conflict: { by: "Ada", at: null },
    });
    await user.click(screen.getByRole("button", { name: "Arquivar projeto" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Arquivar",
      }),
    );
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Este registro foi alterado por outra pessoa.",
      ),
    );
    expect(refresh).toHaveBeenCalled();
  });
});

describe("RestoreProjectButton", () => {
  it("contrato: confirma e envia id e versão", async () => {
    const user = userEvent.setup();
    restoreProjectAction.mockResolvedValue({
      status: "success",
      message: "Projeto restaurado.",
    });
    render(<RestoreProjectButton projectId="p1" version={4} />);
    await user.click(screen.getByRole("button", { name: "Restaurar projeto" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Restaurar" }));
    await vi.waitFor(() =>
      expect(restoreProjectAction).toHaveBeenCalledWith({
        projectId: "p1",
        version: 4,
      }),
    );
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Projeto restaurado."),
    );
  });
});

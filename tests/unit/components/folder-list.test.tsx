import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FolderList } from "@/components/spaces/folder-list";
import {
  createFolderSchema,
  renameFolderSchema,
} from "@/lib/validation/spaces";

const createFolderAction = vi.fn();
const renameFolderAction = vi.fn();
vi.mock("@/server/spaces/actions", () => ({
  createFolderAction: (prev: unknown, data: FormData) =>
    createFolderAction(prev, data),
  renameFolderAction: (prev: unknown, data: FormData) =>
    renameFolderAction(prev, data),
}));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const folders = [
  { id: "f1", name: "Fase 1", version: 2 },
  { id: "f2", name: "Fase 2", version: 1 },
];
const timeZone = "America/Sao_Paulo";

beforeEach(() => {
  createFolderAction.mockReset();
  renameFolderAction.mockReset();
  toast.success.mockReset();
});

describe("FolderList", () => {
  it("lista as pastas e, sem nenhuma, mostra o estado vazio", () => {
    const { unmount } = render(
      <FolderList
        spaceId="s1"
        archived={false}
        folders={folders}
        timeZone={timeZone}
      />,
    );
    const list = screen.getByRole("list", { name: "Pastas" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    unmount();
    render(
      <FolderList
        spaceId="s1"
        archived={false}
        folders={[]}
        timeZone={timeZone}
      />,
    );
    expect(screen.getByText("Nenhuma pasta ainda")).toBeInTheDocument();
  });

  it("contrato: criar pasta envia os campos do schema real", async () => {
    createFolderAction.mockResolvedValue({
      status: "success",
      message: "Pasta Fase 3 criada.",
    });
    render(
      <FolderList
        spaceId="s1"
        archived={false}
        folders={folders}
        timeZone={timeZone}
      />,
    );
    await userEvent.type(screen.getByLabelText("Nova pasta"), "Fase 3");
    await userEvent.click(screen.getByRole("button", { name: "Criar pasta" }));
    const data: FormData = createFolderAction.mock.calls[0][1];
    expect([...data.keys()].sort()).toEqual(
      Object.keys(createFolderSchema.shape).sort(),
    );
    expect(createFolderSchema.parse(Object.fromEntries(data))).toEqual({
      spaceId: "s1",
      name: "Fase 3",
    });
    // Espera o reset do formulário; findBy devolveria o campo antes dele.
    await vi.waitFor(() =>
      expect(screen.getByLabelText("Nova pasta")).toHaveValue(""),
    );
    // O toast sai num efeito, depois do commit que limpa o campo.
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Pasta Fase 3 criada."),
    );
  });

  it("erro ao criar aparece no campo", async () => {
    createFolderAction.mockResolvedValue({
      status: "error",
      message: "Já existe uma pasta com este nome neste espaço.",
      fieldErrors: {
        name: ["Já existe uma pasta com este nome neste espaço."],
      },
      values: { spaceId: "s1", name: "Fase 1" },
    });
    render(
      <FolderList
        spaceId="s1"
        archived={false}
        folders={folders}
        timeZone={timeZone}
      />,
    );
    await userEvent.type(screen.getByLabelText("Nova pasta"), "Fase 1");
    await userEvent.click(screen.getByRole("button", { name: "Criar pasta" }));
    await vi.waitFor(() =>
      expect(screen.getByLabelText("Nova pasta")).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );
    const field = screen.getByLabelText("Nova pasta");
    expect(field).toHaveValue("Fase 1");
  });

  it("contrato: renomear envia id, versão e nome aceitos pelo schema real", async () => {
    renameFolderAction.mockResolvedValue({
      status: "success",
      message: "Pasta renomeada.",
    });
    render(
      <FolderList
        spaceId="s1"
        archived={false}
        folders={folders}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Renomear Fase 1" }),
    );
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Nome");
    await userEvent.clear(name);
    await userEvent.type(name, "Fase 1A");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    const data: FormData = renameFolderAction.mock.calls[0][1];
    expect([...data.keys()].sort()).toEqual(
      Object.keys(renameFolderSchema.shape).sort(),
    );
    expect(renameFolderSchema.parse(Object.fromEntries(data))).toEqual({
      folderId: "f1",
      version: 2,
      name: "Fase 1A",
    });
  });

  it("conflito ao renomear mostra quem alterou", async () => {
    renameFolderAction.mockResolvedValue({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Ada Adm", at: null },
      values: { folderId: "f1", version: "2", name: "X" },
    });
    render(
      <FolderList
        spaceId="s1"
        archived={false}
        folders={folders}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Renomear Fase 1" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "alterada por Ada Adm",
    );
  });

  it("espaço arquivado não oferece criar pasta, mas permite renomear", () => {
    render(
      <FolderList
        spaceId="s1"
        archived
        folders={folders}
        timeZone={timeZone}
      />,
    );
    expect(screen.queryByLabelText("Nova pasta")).toBeNull();
    expect(screen.getByText(/Restaure o espaço/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Renomear Fase 1" }),
    ).toBeInTheDocument();
  });
});

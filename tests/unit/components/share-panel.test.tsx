import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SharePanel } from "@/components/projects/share-panel";
import {
  revokeShareSchema,
  shareProjectSchema,
  updateShareSchema,
} from "@/lib/validation/shares";
import type { ProjectSharing, ShareRow } from "@/server/projects/shares";
import { chooseOption, fieldValue, optionNames } from "../../support/choose";

const shareProjectAction = vi.fn();
const updateShareAction = vi.fn();
const revokeShareAction = vi.fn();
vi.mock("@/server/projects/share-actions", () => ({
  shareProjectAction: (state: unknown, data: FormData) =>
    shareProjectAction(state, data),
  updateShareAction: (input: unknown) => updateShareAction(input),
  revokeShareAction: (input: unknown) => revokeShareAction(input),
}));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  unstable_rethrow: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const TZ = "America/Sao_Paulo";

const teamRow: ShareRow = {
  id: "s1",
  version: 2,
  level: "VIEW",
  finance: false,
  target: { type: "team", id: "t1", name: "Engenharia", disabled: false },
  createdBy: "Gina Gestora",
  createdAt: new Date("2026-01-02T12:00:00Z"),
  revokedBy: null,
  revokedAt: null,
};
const disabledTeamRow: ShareRow = {
  ...teamRow,
  id: "s2",
  target: { type: "team", id: "t2", name: "Antiga", disabled: true },
};
const revokedRow: ShareRow = {
  ...teamRow,
  id: "s3",
  level: "COMMENT",
  target: {
    type: "user",
    id: "u9",
    name: "Gil Convidado",
    matricula: "EL009",
    role: "GUEST",
    status: "ACTIVE",
  },
  revokedBy: "Ada Adm",
  revokedAt: new Date("2026-01-03T12:00:00Z"),
};

function sharing(extra: Partial<ProjectSharing> = {}): ProjectSharing {
  return {
    active: [teamRow, disabledTeamRow],
    revoked: [revokedRow],
    candidates: {
      users: [
        {
          id: "u1",
          name: "Bia Integrante",
          matricula: "EL001",
          role: "MEMBER",
          status: "ACTIVE",
        },
        {
          id: "u2",
          name: "Gil Convidado",
          matricula: "EL002",
          role: "GUEST",
          status: "ACTIVE",
        },
      ],
      teams: [{ id: "t3", name: "Obras", memberCount: 4 }],
    },
    canShare: true,
    canRevoke: true,
    canGrantFinance: true,
    ...extra,
  };
}

const renderPanel = (extra: Partial<ProjectSharing> = {}) =>
  render(<SharePanel projectId="p1" sharing={sharing(extra)} timeZone={TZ} />);

const lastFormData = () =>
  Object.fromEntries(
    (shareProjectAction.mock.calls.at(-1)?.[1] as FormData).entries(),
  );

beforeEach(() => {
  for (const fn of [
    shareProjectAction,
    updateShareAction,
    revokeShareAction,
    refresh,
    toast.success,
    toast.error,
  ])
    fn.mockReset();
});

describe("SharePanel — compartilhar", () => {
  it("contrato: o formulário envia campos aceitos pelo schema real", async () => {
    const user = userEvent.setup();
    shareProjectAction.mockResolvedValue({
      status: "success",
      message: "Projeto compartilhado com Bia Integrante.",
    });
    renderPanel();
    await chooseOption(
      user,
      screen.getByRole("combobox", { name: "Pessoa" }),
      "Bia Integrante · EL001",
    );
    await chooseOption(user, screen.getByLabelText("Nível"), "Editar");
    await user.click(screen.getByRole("checkbox", { name: "Financeiro" }));
    await user.click(screen.getByRole("button", { name: "Compartilhar" }));

    await vi.waitFor(() => expect(shareProjectAction).toHaveBeenCalled());
    const values = lastFormData();
    expect(values).toMatchObject({
      projectId: "p1",
      targetType: "user",
      targetId: "u1",
      level: "EDIT",
      finance: "on",
    });
    expect(shareProjectSchema.safeParse(values).success).toBe(true);
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Projeto compartilhado com Bia Integrante.",
      ),
    );
  });

  it("escolher Equipe mostra as equipes disponíveis com o número de integrantes", async () => {
    const user = userEvent.setup();
    shareProjectAction.mockResolvedValue({ status: "success", message: "ok" });
    renderPanel();
    await user.click(screen.getByRole("radio", { name: "Equipe" }));
    const select = screen.getByRole("combobox", { name: "Equipe" });
    expect(await optionNames(user, select)).toContain("Obras · 4 integrantes");
    await chooseOption(user, select, "Obras · 4 integrantes");
    await user.click(screen.getByRole("button", { name: "Compartilhar" }));
    await vi.waitFor(() => expect(shareProjectAction).toHaveBeenCalled());
    expect(lastFormData()).toMatchObject({
      targetType: "team",
      targetId: "t3",
    });
    expect(lastFormData()).not.toHaveProperty("finance");
  });

  it("o aviso de sucesso sobrevive à revalidação que muda os candidatos", async () => {
    const user = userEvent.setup();
    const { rerender } = renderPanel();
    // No Next, a página revalidada chega junto com o resultado da action.
    shareProjectAction.mockImplementation(async () => {
      rerender(
        <SharePanel
          projectId="p1"
          sharing={sharing({
            candidates: {
              users: sharing().candidates.users.slice(1),
              teams: sharing().candidates.teams,
            },
          })}
          timeZone={TZ}
        />,
      );
      return {
        status: "success",
        message: "Projeto compartilhado com Bia Integrante.",
      };
    });
    await user.click(screen.getByRole("button", { name: "Compartilhar" }));
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Projeto compartilhado com Bia Integrante.",
      ),
    );
  });

  it("sem Financeiro no projeto, a caixa Financeiro não aparece", () => {
    renderPanel({ canGrantFinance: false });
    expect(
      screen.queryByRole("checkbox", { name: "Financeiro" }),
    ).not.toBeInTheDocument();
  });

  it("convidado: níveis acima de Comentar e Financeiro ficam desabilitados, com explicação", async () => {
    const user = userEvent.setup();
    renderPanel();
    await chooseOption(
      user,
      screen.getByRole("combobox", { name: "Pessoa" }),
      "Gil Convidado · EL002 (convidado)",
    );
    await user.click(screen.getByLabelText("Nível"));
    expect(
      await screen.findByRole("option", { name: "Editar" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "Administrar" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(
      screen.getByRole("option", { name: "Comentar" }),
    ).not.toHaveAttribute("aria-disabled");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("checkbox", { name: "Financeiro" })).toBeDisabled();
    expect(
      screen.getByText(/Convidados recebem no máximo Comentar/),
    ).toBeInTheDocument();
  });

  it("erro do servidor aparece no campo", async () => {
    const user = userEvent.setup();
    shareProjectAction.mockResolvedValue({
      status: "error",
      message: "Já compartilhado. Mude o nível na lista.",
      fieldErrors: { targetId: ["Já compartilhado. Mude o nível na lista."] },
      values: { targetType: "user", targetId: "u1", level: "VIEW" },
    });
    renderPanel();
    await chooseOption(
      user,
      screen.getByRole("combobox", { name: "Pessoa" }),
      "Bia Integrante · EL001",
    );
    await user.click(screen.getByRole("button", { name: "Compartilhar" }));
    await vi.waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Pessoa" })).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );
    expect(fieldValue(screen.getByRole("combobox", { name: "Pessoa" }))).toBe(
      "u1",
    );
  });

  it("recusa do servidor mantém o nível e o Financeiro escolhidos", async () => {
    const user = userEvent.setup();
    shareProjectAction.mockResolvedValue({
      status: "error",
      message: "Não foi possível compartilhar.",
      values: {
        targetType: "user",
        targetId: "u1",
        level: "EDIT",
        finance: "on",
      },
    });
    renderPanel();
    await chooseOption(user, "Nível", "Editar");
    await user.click(screen.getByRole("checkbox", { name: "Financeiro" }));
    await user.click(screen.getByRole("button", { name: "Compartilhar" }));
    await screen.findByText("Não foi possível compartilhar.");
    expect(screen.getByRole("checkbox", { name: "Financeiro" })).toBeChecked();
    expect(fieldValue(screen.getByLabelText("Nível"))).toBe("EDIT");
  });

  it("sem candidatos, explica em vez de mostrar o formulário", () => {
    renderPanel({ candidates: { users: [], teams: [] } });
    expect(
      screen.queryByRole("button", { name: "Compartilhar" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Todas as pessoas e equipes/)).toBeInTheDocument();
  });

  it("projeto arquivado: sem formulário nem troca de nível, só revogar", () => {
    renderPanel({
      canShare: false,
      canGrantFinance: false,
      candidates: { users: [], teams: [] },
    });
    expect(
      screen.queryByRole("button", { name: "Compartilhar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Nível de Engenharia"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Revogar acesso de Engenharia" }),
    ).toBeInTheDocument();
  });
});

describe("SharePanel — lista", () => {
  it("mostra ativos, equipe desativada e revogados com quem e quando", () => {
    renderPanel();
    const list = screen.getByRole("list", { name: "Com acesso" });
    expect(within(list).getByText("Engenharia")).toBeInTheDocument();
    expect(within(list).getByText("Equipe desativada")).toBeInTheDocument();
    expect(screen.getByText("Revogados (1)")).toBeInTheDocument();
    expect(screen.getByText(/Revogado por Ada Adm/)).toBeInTheDocument();
  });

  it("contrato: mudar o nível envia id, versão, nível e Financeiro", async () => {
    const user = userEvent.setup();
    updateShareAction.mockResolvedValue({
      status: "success",
      message: "Acesso atualizado.",
    });
    renderPanel();
    await chooseOption(
      user,
      screen.getByLabelText("Nível de Engenharia"),
      "Editar",
    );
    await vi.waitFor(() => expect(updateShareAction).toHaveBeenCalled());
    const input = updateShareAction.mock.calls[0][0];
    expect(input).toEqual({
      shareId: "s1",
      version: 2,
      level: "EDIT",
      finance: false,
    });
    expect(updateShareSchema.safeParse(input).success).toBe(true);
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Acesso atualizado."),
    );
  });

  it("marcar Financeiro na lista envia finance true", async () => {
    const user = userEvent.setup();
    updateShareAction.mockResolvedValue({ status: "success", message: "ok" });
    renderPanel();
    await user.click(screen.getByLabelText("Financeiro de Engenharia"));
    await vi.waitFor(() =>
      expect(updateShareAction).toHaveBeenCalledWith({
        shareId: "s1",
        version: 2,
        level: "VIEW",
        finance: true,
      }),
    );
  });

  it("conflito ao mudar o nível avisa e recarrega", async () => {
    const user = userEvent.setup();
    updateShareAction.mockResolvedValue({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Ada", at: null },
    });
    renderPanel();
    await chooseOption(
      user,
      screen.getByLabelText("Nível de Engenharia"),
      "Editar",
    );
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(refresh).toHaveBeenCalled();
  });

  it("contrato: revogar pede confirmação e envia id e versão", async () => {
    const user = userEvent.setup();
    revokeShareAction.mockResolvedValue({
      status: "success",
      message: "Acesso revogado.",
    });
    renderPanel();
    await user.click(
      screen.getByRole("button", { name: "Revogar acesso de Engenharia" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(
        /perde o acesso na hora, inclusive por link direto/,
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Revogar" }));
    await vi.waitFor(() =>
      expect(revokeShareAction).toHaveBeenCalledWith({
        shareId: "s1",
        version: 2,
      }),
    );
    expect(
      revokeShareSchema.safeParse(revokeShareAction.mock.calls[0][0]).success,
    ).toBe(true);
    await vi.waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
  });
});

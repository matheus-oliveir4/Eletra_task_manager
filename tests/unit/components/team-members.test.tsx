import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TeamMembers } from "@/components/teams/team-members";
import { teamMemberSchema } from "@/lib/validation/teams";
import { chooseOption } from "../../support/choose";

const addTeamMemberAction = vi.fn();
const removeTeamMemberAction = vi.fn();
vi.mock("@/server/teams/actions", () => ({
  addTeamMemberAction: (input: unknown) => addTeamMemberAction(input),
  removeTeamMemberAction: (input: unknown) => removeTeamMemberAction(input),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const members = [
  {
    userId: "u1",
    name: "Bia Integrante",
    matricula: "EL001",
    role: "MEMBER" as const,
    status: "ACTIVE" as const,
  },
];
const candidates = [
  { id: "u2", name: "Caio Pendente", matricula: "EL002" },
  { id: "u3", name: "Davi", matricula: null },
];

beforeEach(() => {
  addTeamMemberAction.mockReset();
  removeTeamMemberAction.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe("TeamMembers", () => {
  it("lista integrantes e, sem ninguém, mostra o estado vazio", () => {
    const { unmount } = render(
      <TeamMembers
        teamId="t1"
        disabled={false}
        members={members}
        candidates={candidates}
      />,
    );
    const list = screen.getByRole("list", { name: "Integrantes" });
    expect(within(list).getByText("Bia Integrante")).toBeInTheDocument();
    expect(within(list).getByText(/EL001/)).toBeInTheDocument();
    unmount();
    render(
      <TeamMembers teamId="t1" disabled={false} members={[]} candidates={[]} />,
    );
    expect(screen.getByText("Nenhum integrante ainda")).toBeInTheDocument();
  });

  it("contrato: adicionar envia teamId e userId aceitos pelo schema real", async () => {
    addTeamMemberAction.mockResolvedValue({
      status: "success",
      message: "Davi entrou na equipe.",
    });
    render(
      <TeamMembers
        teamId="t1"
        disabled={false}
        members={members}
        candidates={candidates}
      />,
    );
    await chooseOption(userEvent, screen.getByLabelText("Pessoa"), "Davi");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    const input = addTeamMemberAction.mock.calls[0][0];
    expect(Object.keys(input).sort()).toEqual(
      Object.keys(teamMemberSchema.shape).sort(),
    );
    expect(teamMemberSchema.parse(input)).toEqual({
      teamId: "t1",
      userId: "u3",
    });
    expect(toast.success).toHaveBeenCalledWith("Davi entrou na equipe.");
  });

  it("erro ao adicionar vira aviso", async () => {
    addTeamMemberAction.mockResolvedValue({
      status: "error",
      message: "Esta pessoa já é integrante da equipe.",
    });
    render(
      <TeamMembers
        teamId="t1"
        disabled={false}
        members={members}
        candidates={candidates}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(addTeamMemberAction).toHaveBeenCalledWith({
      teamId: "t1",
      userId: "u2",
    });
    expect(toast.error).toHaveBeenCalledWith(
      "Esta pessoa já é integrante da equipe.",
    );
  });

  it("remover pede confirmação e envia teamId e userId", async () => {
    removeTeamMemberAction.mockResolvedValue({
      status: "success",
      message: "Bia Integrante saiu da equipe.",
    });
    render(
      <TeamMembers
        teamId="t1"
        disabled={false}
        members={members}
        candidates={candidates}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Remover Bia Integrante" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/perde o acesso/);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Remover" }),
    );
    expect(removeTeamMemberAction).toHaveBeenCalledWith({
      teamId: "t1",
      userId: "u1",
    });
    expect(toast.success).toHaveBeenCalledWith(
      "Bia Integrante saiu da equipe.",
    );
  });

  it("equipe desativada não oferece adicionar nem remover", () => {
    render(
      <TeamMembers
        teamId="t1"
        disabled
        members={members}
        candidates={candidates}
      />,
    );
    expect(screen.queryByRole("button", { name: "Adicionar" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Remover Bia Integrante" }),
    ).toBeNull();
    expect(screen.getByText(/Reative a equipe/)).toBeInTheDocument();
  });

  it("sem candidatos, explica em vez de mostrar o seletor", () => {
    render(
      <TeamMembers
        teamId="t1"
        disabled={false}
        members={members}
        candidates={[]}
      />,
    );
    expect(screen.queryByLabelText("Pessoa")).toBeNull();
    expect(screen.getByText(/Todas as pessoas elegíveis/)).toBeInTheDocument();
  });
});

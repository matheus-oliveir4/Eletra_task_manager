import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EntityRowActions } from "@/components/org/entity-row-actions";
import { spaceVersionSchema } from "@/lib/validation/spaces";
import { teamVersionSchema } from "@/lib/validation/teams";

const calls = vi.hoisted(() => ({
  disableTeamAction: vi.fn(),
  enableTeamAction: vi.fn(),
  archiveSpaceAction: vi.fn(),
  restoreSpaceAction: vi.fn(),
}));
vi.mock("@/server/teams/actions", () => ({
  createTeamAction: vi.fn(),
  updateTeamAction: vi.fn(),
  disableTeamAction: calls.disableTeamAction,
  enableTeamAction: calls.enableTeamAction,
}));
vi.mock("@/server/spaces/actions", () => ({
  createSpaceAction: vi.fn(),
  updateSpaceAction: vi.fn(),
  archiveSpaceAction: calls.archiveSpaceAction,
  restoreSpaceAction: calls.restoreSpaceAction,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const entity = (inactive: boolean) => ({
  id: "e1",
  name: "Engenharia",
  description: null,
  version: 4,
  inactive,
});
const timeZone = "America/Sao_Paulo";

beforeEach(() => {
  for (const fn of Object.values(calls)) {
    fn.mockReset();
    fn.mockResolvedValue({ status: "success", message: "Feito." });
  }
  toast.success.mockReset();
});

async function confirm(menuItem: string, button: string) {
  await userEvent.click(
    screen.getByRole("button", { name: "Ações para Engenharia" }),
  );
  await userEvent.click(
    await screen.findByRole("menuitem", { name: menuItem }),
  );
  const dialog = await screen.findByRole("alertdialog");
  await userEvent.click(within(dialog).getByRole("button", { name: button }));
  return dialog;
}

describe("EntityRowActions", () => {
  it("desativar equipe explica o impacto e envia teamId e versão", async () => {
    render(
      <EntityRowActions
        kind="team"
        entity={entity(false)}
        timeZone={timeZone}
      />,
    );
    const dialog = await confirm("Desativar", "Desativar");
    expect(dialog).toHaveTextContent(/deixam de dar acesso/);
    const input = calls.disableTeamAction.mock.calls[0][0];
    expect(teamVersionSchema.parse(input)).toEqual({
      teamId: "e1",
      version: 4,
    });
    expect(Object.keys(input).sort()).toEqual(
      Object.keys(teamVersionSchema.shape).sort(),
    );
    expect(toast.success).toHaveBeenCalledWith("Feito.");
  });

  it("reativar equipe desativada", async () => {
    render(
      <EntityRowActions
        kind="team"
        entity={entity(true)}
        timeZone={timeZone}
      />,
    );
    await confirm("Reativar", "Reativar");
    expect(calls.enableTeamAction).toHaveBeenCalledWith({
      teamId: "e1",
      version: 4,
    });
  });

  it("arquivar espaço explica que é reversível e envia spaceId e versão", async () => {
    render(
      <EntityRowActions
        kind="space"
        entity={entity(false)}
        timeZone={timeZone}
      />,
    );
    const dialog = await confirm("Arquivar", "Arquivar");
    expect(dialog).toHaveTextContent(/continuam acessíveis/);
    expect(dialog).toHaveTextContent(/restaurar/);
    const input = calls.archiveSpaceAction.mock.calls[0][0];
    expect(spaceVersionSchema.parse(input)).toEqual({
      spaceId: "e1",
      version: 4,
    });
  });

  it("restaurar espaço arquivado", async () => {
    render(
      <EntityRowActions
        kind="space"
        entity={entity(true)}
        timeZone={timeZone}
      />,
    );
    await confirm("Restaurar", "Restaurar");
    expect(calls.restoreSpaceAction).toHaveBeenCalledWith({
      spaceId: "e1",
      version: 4,
    });
  });

  it("erro da ação vira aviso", async () => {
    calls.disableTeamAction.mockResolvedValue({
      status: "error",
      message: "Você não tem permissão para esta ação.",
    });
    render(
      <EntityRowActions
        kind="team"
        entity={entity(false)}
        timeZone={timeZone}
      />,
    );
    await confirm("Desativar", "Desativar");
    expect(toast.error).toHaveBeenCalledWith(
      "Você não tem permissão para esta ação.",
    );
  });

  it("Editar abre o formulário com os dados atuais", async () => {
    render(
      <EntityRowActions
        kind="space"
        entity={entity(false)}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Ações para Engenharia" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Editar" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Nome")).toHaveValue("Engenharia");
  });
});

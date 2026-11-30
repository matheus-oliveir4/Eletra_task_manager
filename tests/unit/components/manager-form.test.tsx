import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ManagerForm } from "@/components/projects/manager-form";
import { changeManagerSchema } from "@/lib/validation/projects";
import { chooseOption, optionNames } from "../../support/choose";

const changeProjectManagerAction = vi.fn();
vi.mock("@/server/projects/actions", () => ({
  changeProjectManagerAction: (state: unknown, data: FormData) =>
    changeProjectManagerAction(state, data),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const candidates = [
  { id: "u1", name: "Ada Adm", matricula: "EL001" },
  { id: "u2", name: "Bia Integrante", matricula: null },
];

const renderForm = (list = candidates) =>
  render(
    <ManagerForm
      projectId="p1"
      version={4}
      currentManager="Gina Gestora"
      candidates={list}
      timeZone="America/Sao_Paulo"
    />,
  );

beforeEach(() => {
  changeProjectManagerAction.mockReset();
  toast.success.mockReset();
});

describe("ManagerForm", () => {
  it("mostra o gestor atual e os candidatos", async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.getByText("Gina Gestora")).toBeInTheDocument();
    expect(
      await optionNames(user, screen.getByLabelText("Novo gestor")),
    ).toContain("Ada Adm · EL001");
  });

  it("contrato: confirma, explica o acesso do anterior e envia campos aceitos pelo schema", async () => {
    const user = userEvent.setup();
    changeProjectManagerAction.mockResolvedValue({
      status: "success",
      message: "Gestor alterado.",
    });
    renderForm();
    await chooseOption(
      user,
      screen.getByLabelText("Novo gestor"),
      "Bia Integrante",
    );
    await user.click(screen.getByRole("button", { name: "Trocar gestor" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByRole("heading", { name: /Bia Integrante/ }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Gina Gestora mantém o acesso/),
    ).toBeInTheDocument();
    expect(changeProjectManagerAction).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Trocar" }));

    await vi.waitFor(() =>
      expect(changeProjectManagerAction).toHaveBeenCalled(),
    );
    const data = changeProjectManagerAction.mock.calls[0][1] as FormData;
    const values = Object.fromEntries(data.entries());
    expect(values).toEqual({ projectId: "p1", version: "4", managerId: "u2" });
    expect(changeManagerSchema.safeParse(values).success).toBe(true);
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Gestor alterado."),
    );
  });

  it("cancelar não envia", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: "Trocar gestor" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(changeProjectManagerAction).not.toHaveBeenCalled();
  });

  it("erro do servidor aparece no campo", async () => {
    const user = userEvent.setup();
    changeProjectManagerAction.mockResolvedValue({
      status: "error",
      message: "O gestor precisa ser uma pessoa ativa e não convidada.",
      fieldErrors: {
        managerId: ["O gestor precisa ser uma pessoa ativa e não convidada."],
      },
      values: { projectId: "p1", version: "4", managerId: "u1" },
    });
    renderForm();
    await user.click(screen.getByRole("button", { name: "Trocar gestor" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Trocar",
      }),
    );
    await vi.waitFor(() =>
      expect(screen.getByLabelText("Novo gestor")).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );
  });

  it("sem candidatos, explica e não oferece a troca", () => {
    renderForm([]);
    expect(
      screen.queryByRole("button", { name: "Trocar gestor" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Não há outra pessoa ativa/)).toBeInTheDocument();
  });
});

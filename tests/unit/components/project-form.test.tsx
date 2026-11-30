import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectForm } from "@/components/projects/project-form";
import type { FormState } from "@/lib/form-state";
import {
  createProjectSchema,
  updateProjectSchema,
} from "@/lib/validation/projects";
import { chooseOption, fieldValue, optionNames } from "../../support/choose";

type ActionFn = (prev: FormState, data: FormData) => Promise<FormState>;
const action = vi.fn<ActionFn>();
const refresh = vi.fn();
const rethrow = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  unstable_rethrow: (error: unknown) => rethrow(error),
}));

const timeZone = "America/Sao_Paulo";
const spaces = [
  { id: "s1", name: "Obras", folders: [{ id: "f1", name: "Fase 1" }] },
  { id: "s2", name: "Compras", folders: [] },
];
const initial = {
  id: "p1",
  version: 4,
  name: "Linha Sul",
  description: "Ampliação",
  objective: null,
  scope: null,
  spaceId: "s1",
  folderId: "f1",
  plannedStart: "2026-01-05",
  plannedEnd: "2026-06-30",
  priority: "HIGH" as const,
  status: "IN_PROGRESS" as const,
};

beforeEach(() => {
  action.mockReset();
  refresh.mockReset();
  rethrow.mockReset();
});

describe("ProjectForm", () => {
  it("contrato: criação envia os campos de createProjectSchema", async () => {
    action.mockResolvedValue({ status: "idle" });
    render(
      <ProjectForm
        mode="create"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
      />,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Subestação Norte");
    await chooseOption(userEvent, screen.getByLabelText("Espaço"), "Obras");
    await chooseOption(
      userEvent,
      screen.getByLabelText("Pasta (opcional)"),
      "Fase 1",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Criar projeto" }),
    );
    const data = action.mock.calls[0][1];
    expect([...data.keys()].sort()).toEqual(
      Object.keys(createProjectSchema.shape).sort(),
    );
    const parsed = createProjectSchema.safeParse(Object.fromEntries(data));
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({
      name: "Subestação Norte",
      spaceId: "s1",
      folderId: "f1",
      status: "PLANNED",
      priority: "MEDIUM",
    });
  });

  it("começa com situação Planejado e prioridade Média e exige escolher o espaço", () => {
    render(
      <ProjectForm
        mode="create"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
      />,
    );
    expect(fieldValue(screen.getByLabelText("Situação"))).toBe("PLANNED");
    expect(fieldValue(screen.getByLabelText("Prioridade"))).toBe("MEDIUM");
    expect(fieldValue(screen.getByLabelText("Espaço"))).toBe("");
  });

  it("com um só espaço, já o seleciona", () => {
    render(
      <ProjectForm
        mode="create"
        action={action}
        timeZone={timeZone}
        spaces={[spaces[0]]}
      />,
    );
    expect(fieldValue(screen.getByLabelText("Espaço"))).toBe("s1");
  });

  it("filtra as pastas pelo espaço e limpa a pasta ao trocar de espaço", async () => {
    render(
      <ProjectForm
        mode="create"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
      />,
    );
    const folder = () => screen.getByLabelText("Pasta (opcional)");
    expect(await optionNames(userEvent, folder())).toEqual(["Sem pasta"]);
    await chooseOption(userEvent, "Espaço", "Obras");
    expect(await optionNames(userEvent, folder())).toEqual([
      "Sem pasta",
      "Fase 1",
    ]);
    await chooseOption(userEvent, folder(), "Fase 1");
    await chooseOption(userEvent, "Espaço", "Compras");
    expect(await optionNames(userEvent, folder())).toEqual(["Sem pasta"]);
    expect(fieldValue(folder())).toBe("");
  });

  it("dá ids com prefixo aos campos, sem o padrão campo-<name>", () => {
    const { container } = render(
      <ProjectForm
        mode="create"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
      />,
    );
    expect(screen.getByLabelText("Nome")).toHaveAttribute("id", "projeto-nome");
    expect(container.querySelector('[id^="campo-"]')).toBeNull();
  });

  it("contrato: edição envia id e versão aceitos por updateProjectSchema", async () => {
    action.mockResolvedValue({
      status: "success",
      message: "Alterações salvas.",
    });
    render(
      <ProjectForm
        mode="edit"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
        initial={initial}
      />,
    );
    expect(screen.getByLabelText("Nome")).toHaveValue("Linha Sul");
    expect(fieldValue(screen.getByLabelText("Pasta (opcional)"))).toBe("f1");
    expect(screen.getByLabelText("Término previsto (opcional)")).toHaveValue(
      "2026-06-30",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    const data = action.mock.calls[0][1];
    expect([...data.keys()].sort()).toEqual(
      Object.keys(updateProjectSchema.shape).sort(),
    );
    const parsed = updateProjectSchema.safeParse(Object.fromEntries(data));
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({
      projectId: "p1",
      version: 4,
      status: "IN_PROGRESS",
      priority: "HIGH",
      plannedStart: "2026-01-05",
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Alterações salvas.",
    );
  });

  it("mostra erros por campo, mantém o digitado e foca o primeiro campo inválido", async () => {
    action.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: {
        plannedEnd: ["O término previsto não pode ser anterior ao início."],
      },
      values: {
        name: "Obra",
        spaceId: "s1",
        folderId: "f1",
        plannedStart: "2026-05-01",
        plannedEnd: "2026-04-01",
        priority: "LOW",
        status: "PAUSED",
      },
    });
    render(
      <ProjectForm
        mode="create"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
      />,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Obra");
    await userEvent.click(
      screen.getByRole("button", { name: "Criar projeto" }),
    );
    // Espera o estado de erro chegar antes de consultar os campos (eles remontam com os valores devolvidos).
    expect(
      await screen.findByText(
        "O término previsto não pode ser anterior ao início.",
      ),
    ).toBeInTheDocument();
    const end = screen.getByLabelText("Término previsto (opcional)");
    expect(end).toHaveAttribute("aria-invalid", "true");
    // O foco vem num efeito, depois da renderização com o erro.
    await vi.waitFor(() => expect(end).toHaveFocus());
    expect(screen.getByLabelText("Nome")).toHaveValue("Obra");
    expect(fieldValue(screen.getByLabelText("Espaço"))).toBe("s1");
    expect(fieldValue(screen.getByLabelText("Pasta (opcional)"))).toBe("f1");
    expect(fieldValue(screen.getByLabelText("Situação"))).toBe("PAUSED");
  });

  it("conflito mostra quem alterou e recarrega a versão atual", async () => {
    action.mockResolvedValue({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Ada Adm", at: "2026-11-20T15:00:00.000Z" },
      values: { name: "Meu nome", spaceId: "s1" },
    });
    render(
      <ProjectForm
        mode="edit"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
        initial={initial}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /alterado por Ada Adm em 20\/11\/2026/,
    );
    expect(screen.getByLabelText("Nome")).toHaveValue("Meu nome");
    await userEvent.click(
      screen.getByRole("button", { name: "Carregar a versão atual" }),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("falha inesperada da action vira mensagem, sem perder o digitado", async () => {
    action.mockRejectedValue(new Error("rede"));
    render(
      <ProjectForm
        mode="create"
        action={action}
        timeZone={timeZone}
        spaces={spaces}
      />,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Obra");
    await userEvent.click(
      screen.getByRole("button", { name: "Criar projeto" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente novamente.",
    );
    expect(screen.getByLabelText("Nome")).toHaveValue("Obra");
    // O redirect da criação chega ao cliente como exceção; ela é repassada ao Next antes de virar mensagem.
    expect(rethrow).toHaveBeenCalledWith(expect.any(Error));
  });
});

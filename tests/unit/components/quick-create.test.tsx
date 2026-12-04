import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuickCreate } from "@/components/tasks/quick-create";
import { quickCreateSchema } from "@/lib/validation/tasks";

const action = vi.fn();
vi.mock("@/server/tasks/actions", () => ({
  quickCreateTaskAction: (...args: unknown[]) => action(...args),
}));
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() },
}));

const sent = () => action.mock.calls[0][1] as FormData;

beforeEach(() => {
  action.mockReset();
  toastSuccess.mockReset();
});

describe("QuickCreate (variante de rodapé do grupo)", () => {
  it("contrato: o FormData enviado passa no quickCreateSchema real, com a lista do grupo", async () => {
    action.mockResolvedValue({
      status: "success",
      message: "Tarefa T-7 criada.",
      data: { number: 7 },
    });
    render(
      <QuickCreate projectId="p1" group={{ id: "l9", name: "Montagem" }} />,
    );
    // Sem seletor de lista; o rótulo diz o grupo.
    expect(screen.queryByLabelText("Lista")).toBeNull();
    const field = screen.getByRole("textbox", {
      name: "Nova tarefa em Montagem",
    });
    await userEvent.type(field, "Ligar painel");
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    await vi.waitFor(() => expect(action).toHaveBeenCalled(), {
      timeout: 2000,
    });
    expect(quickCreateSchema.parse(Object.fromEntries(sent()))).toEqual({
      projectId: "p1",
      listId: "l9",
      title: "Ligar painel",
    });
    expect([...sent().keys()].sort()).toEqual(["listId", "projectId", "title"]);
  });

  it("depois de criar, o campo limpa e o foco fica no campo do mesmo grupo", async () => {
    action.mockResolvedValue({
      status: "success",
      message: "Tarefa T-7 criada.",
      data: { number: 7 },
    });
    render(
      <>
        <QuickCreate projectId="p1" group={{ id: "l1", name: "Geral" }} />
        <QuickCreate projectId="p1" group={{ id: "l2", name: "Obra" }} />
      </>,
    );
    const second = screen.getByRole("textbox", { name: "Nova tarefa em Obra" });
    await userEvent.type(second, "Pintar");
    await userEvent.click(screen.getAllByRole("button", { name: "Criar" })[1]);
    await vi.waitFor(() => expect(second).toHaveFocus(), { timeout: 2000 });
    expect(second).toHaveValue("");
  });

  it("re-render do pai (novo objeto group) não repete o aviso nem tira o foco do botão", async () => {
    action.mockResolvedValue({
      status: "success",
      message: "Tarefa T-7 criada.",
      data: { number: 7 },
    });
    const view = (group: { id: string; name: string }) => (
      <>
        <button type="button">Recolher</button>
        <QuickCreate projectId="p1" group={group} />
      </>
    );
    const { rerender } = render(view({ id: "l1", name: "Geral" }));
    await userEvent.type(
      screen.getByRole("textbox", { name: "Nova tarefa em Geral" }),
      "Pintar",
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1), {
      timeout: 2000,
    });
    const collapse = screen.getByRole("button", { name: "Recolher" });
    collapse.focus();
    rerender(view({ id: "l1", name: "Geral" }));
    rerender(view({ id: "l1", name: "Geral" }));
    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(collapse).toHaveFocus();
  });

  it("o aviso de sucesso sai mesmo se o formulário desmontar antes (primeira tarefa no estado vazio)", async () => {
    action.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return {
        status: "success",
        message: "Tarefa T-1 criada.",
        data: { number: 1 },
      };
    });
    const { unmount } = render(
      <QuickCreate projectId="p1" lists={[{ id: "l1", name: "Geral" }]} />,
    );
    await userEvent.type(screen.getByLabelText("Nova tarefa"), "Primeira");
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    unmount();
    await vi.waitFor(
      () => expect(toastSuccess).toHaveBeenCalledWith("Tarefa T-1 criada."),
      { timeout: 2000 },
    );
  });

  it("sucesso em um grupo não tira o foco de quem está digitando em outro", async () => {
    let finish: (value: unknown) => void = () => {};
    action.mockImplementation(
      () => new Promise((resolve) => (finish = resolve)),
    );
    render(
      <>
        <QuickCreate projectId="p1" group={{ id: "l1", name: "Geral" }} />
        <QuickCreate projectId="p1" group={{ id: "l2", name: "Obra" }} />
      </>,
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Nova tarefa em Geral" }),
      "Pintar",
    );
    await userEvent.click(screen.getAllByRole("button", { name: "Criar" })[0]);
    const other = screen.getByRole("textbox", { name: "Nova tarefa em Obra" });
    other.focus();
    finish({
      status: "success",
      message: "Tarefa T-2 criada.",
      data: { number: 2 },
    });
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1), {
      timeout: 2000,
    });
    expect(other).toHaveFocus();
  });

  it("o placeholder do rodapé é o próprio nome acessível (WCAG 2.5.3)", () => {
    render(<QuickCreate projectId="p1" group={{ id: "l1", name: "Geral" }} />);
    expect(
      screen.getByRole("textbox", { name: "Nova tarefa em Geral" }),
    ).toHaveAttribute("placeholder", "Nova tarefa em Geral");
  });

  it("erro de lista no rodapé (sem seletor) é anunciado como alerta", async () => {
    action.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { listId: ["Lista inválida."] },
      values: { title: "x" },
    });
    render(<QuickCreate projectId="p1" group={{ id: "l1", name: "Geral" }} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Nova tarefa em Geral" }),
      "x",
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Lista inválida.",
    );
  });

  it("ids dos campos são únicos por grupo", () => {
    render(
      <>
        <QuickCreate projectId="p1" group={{ id: "l1", name: "Geral" }} />
        <QuickCreate projectId="p1" group={{ id: "l2", name: "Obra" }} />
      </>,
    );
    const ids = [
      screen.getByRole("textbox", { name: "Nova tarefa em Geral" }).id,
      screen.getByRole("textbox", { name: "Nova tarefa em Obra" }).id,
    ];
    expect(new Set(ids).size).toBe(2);
    expect(
      screen.getByRole("form", { name: "Nova tarefa em Geral" }),
    ).toBeInTheDocument();
  });

  it("erro por campo: aria-invalid, foco no campo e valor digitado preservado", async () => {
    action.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { title: ["Título muito curto."] },
      values: { title: "ab" },
    });
    render(<QuickCreate projectId="p1" group={{ id: "l1", name: "Geral" }} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Nova tarefa em Geral" }),
      "ab",
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    await vi.waitFor(
      () =>
        expect(
          screen.getByRole("textbox", { name: "Nova tarefa em Geral" }),
        ).toHaveAttribute("aria-invalid", "true"),
      { timeout: 2000 },
    );
    const field = screen.getByRole("textbox", { name: "Nova tarefa em Geral" });
    expect(field).toHaveValue("ab");
    await vi.waitFor(() => expect(field).toHaveFocus(), { timeout: 2000 });
    expect(screen.getByText("Título muito curto.")).toBeInTheDocument();
  });

  it("a variante completa continua com o seletor de lista e o rótulo de hoje", () => {
    render(
      <QuickCreate
        projectId="p1"
        lists={[
          { id: "l1", name: "Geral" },
          { id: "l2", name: "Obra" },
        ]}
      />,
    );
    expect(screen.getByLabelText("Nova tarefa")).toBeInTheDocument();
    expect(screen.getByLabelText("Lista")).toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: "Criação rápida de tarefa" }),
    ).toBeInTheDocument();
  });
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommandPalette } from "@/components/app-shell/command-palette";
import type { SearchResult } from "@/lib/search";

const push = vi.fn();
let pathname = "/inicio";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => pathname,
}));

const EMPTY: SearchResult = { tasks: [], projects: [], canCreate: false };

const FOUND: SearchResult = {
  tasks: [
    {
      id: "t1",
      number: 102,
      title: "API de pagamentos",
      project: { id: "p2", name: "Portal do cliente" },
      status: { name: "Em andamento", color: "INFO" },
    },
  ],
  projects: [{ id: "p3", name: "Pagamentos 2027" }],
  canCreate: false,
};

const fetchMock = vi.fn();

function respond(result: SearchResult) {
  fetchMock.mockImplementation(
    async () => new Response(JSON.stringify(result)),
  );
}

const originalLocation = window.location;

beforeEach(() => {
  pathname = "/inicio";
  push.mockReset();
  fetchMock.mockReset();
  respond(EMPTY);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: originalLocation,
  });
});

/** O jsdom não navega: troca o `location` por um de mentira com o endereço informado. */
function fakeLocation(search: string) {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { search },
  });
}

/** Endereços dos links comuns clicados (navegação com recarga, que o jsdom não faz). */
function spyOnLinkClicks() {
  const clicked: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this.getAttribute("href") ?? "");
  });
  return clicked;
}

const dialog = () => screen.queryByRole("dialog", { name: "Busca rápida" });
const input = () =>
  screen.getByRole("combobox", { name: "Buscar tarefa ou ação" });
const options = () =>
  screen.queryAllByRole("option").map((option) => option.textContent);
const selected = () =>
  screen.getByRole("option", { selected: true }).textContent;
const urls = () => fetchMock.mock.calls.map(([url]) => url as string);

describe("CommandPalette (L8)", () => {
  it.each([
    ["Ctrl+K", "{Control>}k{/Control}"],
    ["⌘K", "{Meta>}k{/Meta}"],
  ])("abre com %s", async (_name, keys) => {
    const user = userEvent.setup();
    render(<CommandPalette />);
    expect(dialog()).toBeNull();
    await user.keyboard(keys);
    expect(dialog()).toBeInTheDocument();
    expect(input()).toHaveFocus();
  });

  it("abre pelo botão e, ao fechar com Esc, devolve o foco a ele", async () => {
    const user = userEvent.setup();
    render(<CommandPalette />);
    const button = screen.getByRole("button", {
      name: "Busca rápida (Ctrl+K)",
    });
    await user.click(button);
    expect(dialog()).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(dialog()).toBeNull();
    expect(button).toHaveFocus();
  });

  it("o atalho com o foco no próprio botão abre", async () => {
    const user = userEvent.setup();
    render(<CommandPalette />);
    screen.getByRole("button", { name: "Busca rápida (Ctrl+K)" }).focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(dialog()).toBeInTheDocument();
  });

  it.each([
    ["campo de texto", <input key="f" aria-label="Campo" />],
    ["área de texto", <textarea key="f" aria-label="Campo" />],
    [
      "área editável",
      <div key="f" contentEditable aria-label="Campo" tabIndex={0} />,
    ],
  ])("não abre com o foco em %s", async (_name, field) => {
    const user = userEvent.setup();
    render(
      <>
        {field}
        <CommandPalette />
      </>,
    );
    screen.getByLabelText("Campo").focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(dialog()).toBeNull();
  });

  it("com a paleta aberta, o atalho não vai para o navegador", async () => {
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    const notCancelled = fireEvent.keyDown(input(), {
      key: "k",
      ctrlKey: true,
    });
    expect(notCancelled).toBe(false);
    expect(dialog()).toBeInTheDocument();
  });

  it("fora de um projeto, abre só com a dica e sem consultar o servidor", async () => {
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    expect(
      screen.getByText("Digite ao menos 2 caracteres."),
    ).toBeInTheDocument();
    expect(options()).toEqual([]);
    await user.type(input(), "a");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("num projeto, abre com as ações; Nova tarefa só para quem pode criar", async () => {
    pathname = "/projetos/p1/tarefas";
    respond({ ...EMPTY, canCreate: true });
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() =>
      expect(options()).toEqual([
        "Nova tarefa",
        "Ver em lista",
        "Ver em quadro",
      ]),
    );
    expect(selected()).toBe("Nova tarefa");
    expect(urls()).toEqual(["/api/busca?projeto=p1"]);
  });

  it("sem permissão de criar, as ações não têm Nova tarefa", async () => {
    pathname = "/projetos/p1";
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() =>
      expect(options()).toEqual(["Ver em lista", "Ver em quadro"]),
    );
  });

  it("na página de novo projeto não há projeto atual", async () => {
    pathname = "/projetos/novo";
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    expect(options()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Nova tarefa clica num link comum, com recarga (a rota do painel interceptaria)", async () => {
    pathname = "/projetos/p1/tarefas";
    respond({ ...EMPTY, canCreate: true });
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await screen.findByRole("option", { name: "Nova tarefa" });
    const clicked = spyOnLinkClicks();
    await user.keyboard("{Enter}");
    expect(clicked).toEqual(["/projetos/p1/tarefas/nova"]);
    expect(push).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it("Ver em quadro e Ver em lista mantêm a busca e os filtros da lista", async () => {
    pathname = "/projetos/p1/tarefas";
    const user = userEvent.setup();
    render(<CommandPalette />);
    fakeLocation("?q=medidor&prioridade=HIGH");
    await user.keyboard("{Control>}k{/Control}");
    await user.click(
      await screen.findByRole("option", { name: "Ver em quadro" }),
    );
    expect(push).toHaveBeenLastCalledWith(
      "/projetos/p1/tarefas?q=medidor&agrupar=status&visao=quadro&prioridade=HIGH",
    );
    // Como a aba Lista da barra: voltar do quadro não leva o agrupamento por status.
    fakeLocation("?visao=quadro&etiqueta=a&etiqueta=b");
    await user.keyboard("{Control>}k{/Control}");
    await user.click(
      await screen.findByRole("option", { name: "Ver em lista" }),
    );
    expect(push).toHaveBeenLastCalledWith(
      "/projetos/p1/tarefas?etiqueta=a&etiqueta=b",
    );
  });

  it("espera parar de digitar e busca uma vez só", async () => {
    pathname = "/projetos/p1/tarefas";
    respond(FOUND);
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await user.type(input(), "paga");
    expect(screen.getByText("Buscando…")).toBeInTheDocument();
    await screen.findByRole("option", { name: /API de pagamentos/ });
    expect(urls()).toEqual([
      "/api/busca?projeto=p1",
      "/api/busca?q=paga&projeto=p1",
    ]);
  });

  it("mostra tarefas e projetos, seleciona o primeiro e abre com Enter", async () => {
    respond(FOUND);
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await user.type(input(), "paga");
    const task = await screen.findByRole("option", {
      name: /API de pagamentos/,
    });
    expect(task).toHaveTextContent("T-102");
    expect(task).toHaveTextContent("Portal do cliente");
    expect(task).toHaveTextContent("Em andamento");
    expect(screen.getByText("Tarefas")).toBeInTheDocument();
    expect(screen.getByText("Projetos")).toBeInTheDocument();
    await waitFor(() => expect(task).toHaveAttribute("aria-selected", "true"));
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/projetos/p2/tarefas/102");
    expect(dialog()).toBeNull();
  });

  it.each([
    ["/projetos/p1/tarefas", true],
    ["/projetos/p1/tarefas/7", true],
    ["/projetos/p2/tarefas", false],
    ["/projetos/p1", false],
  ])(
    "em %s, a tarefa do projeto p2 carrega a página inteira: %s",
    async (path, reload) => {
      pathname = path;
      respond(FOUND);
      const user = userEvent.setup();
      render(<CommandPalette />);
      await user.keyboard("{Control>}k{/Control}");
      await user.type(input(), "paga");
      const task = await screen.findByRole("option", {
        name: /API de pagamentos/,
      });
      await waitFor(() =>
        expect(task).toHaveAttribute("aria-selected", "true"),
      );
      const clicked = spyOnLinkClicks();
      await user.keyboard("{Enter}");
      const href = "/projetos/p2/tarefas/102";
      // A rota do painel só atende o projeto atual: de outro, a navegação suave daria 404.
      expect(clicked).toEqual(reload ? [href] : []);
      expect(push.mock.calls).toEqual(reload ? [] : [[href]]);
    },
  );

  it("as setas trocam a seleção", async () => {
    respond(FOUND);
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await user.type(input(), "paga");
    await screen.findByRole("option", { name: "Pagamentos 2027" });
    await user.keyboard("{ArrowDown}");
    expect(selected()).toBe("Pagamentos 2027");
    await user.keyboard("{ArrowUp}");
    expect(selected()).toContain("API de pagamentos");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(push).toHaveBeenCalledWith("/projetos/p3");
  });

  it("com o termo, as tarefas vêm antes das ações e ficam selecionadas", async () => {
    pathname = "/projetos/p1/tarefas";
    respond({ ...FOUND, projects: [] });
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await user.type(input(), "ver");
    await screen.findByRole("option", { name: /API de pagamentos/ });
    expect(options()).toEqual([
      expect.stringContaining("API de pagamentos"),
      "Ver em lista",
      "Ver em quadro",
    ]);
    await waitFor(() => expect(selected()).toContain("API de pagamentos"));
  });

  it("sem resultado mostra Nada encontrado", async () => {
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await user.type(input(), "xyz");
    expect(
      await screen.findByText("Nada encontrado. Tente outro termo."),
    ).toBeInTheDocument();
  });

  it.each([
    ["falha de rede", () => Promise.reject(new TypeError("offline"))],
    ["resposta de erro", async () => new Response("{}", { status: 500 })],
  ])("%s mostra a mensagem", async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await user.type(input(), "paga");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível buscar. Tente novamente.",
    );
  });

  it("reabre vazia", async () => {
    respond(FOUND);
    const user = userEvent.setup();
    render(<CommandPalette />);
    await user.keyboard("{Control>}k{/Control}");
    await user.type(input(), "paga");
    await screen.findByRole("option", { name: /API de pagamentos/ });
    await user.keyboard("{Escape}");
    await user.keyboard("{Control>}k{/Control}");
    expect(input()).toHaveValue("");
    expect(options()).toEqual([]);
  });
});

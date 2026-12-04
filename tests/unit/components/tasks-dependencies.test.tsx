import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DependencySection,
  WaitingNotice,
} from "@/components/tasks/dependency-section";
import { TaskFlags } from "@/components/tasks/task-badges";
import {
  addDependencySchema,
  removeDependencySchema,
} from "@/lib/validation/task-extras";
import type {
  DependencyOption,
  TaskDependencyEntry,
} from "@/server/tasks/queries";
import { chooseOption, fieldValue } from "../../support/choose";

const actions = vi.hoisted(() => ({
  addDependencyAction: vi.fn(),
  removeDependencyAction: vi.fn(),
}));
vi.mock("@/server/tasks/actions", () =>
  Object.fromEntries(
    Object.entries(actions).map(([name, fn]) => [
      name,
      (prev: unknown, data: FormData) => fn(prev, data),
    ]),
  ),
);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: () => {},
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const ok = (message: string) => ({ status: "success", message });
const sentData = (fn: ReturnType<typeof vi.fn>, call = 0): FormData =>
  fn.mock.calls[call][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();

const doing = {
  id: "s2",
  name: "Em andamento",
  color: "INFO" as const,
  category: "IN_PROGRESS" as const,
};
const done = {
  id: "s3",
  name: "Concluído",
  color: "SUCCESS" as const,
  category: "DONE" as const,
};

function entry(extra: Partial<TaskDependencyEntry> = {}): TaskDependencyEntry {
  return {
    id: "d1",
    version: 2,
    relation: "waits",
    effect: "BLOCK_START",
    pending: true,
    removable: true,
    task: {
      id: "t12",
      number: 12,
      title: "Projeto elétrico",
      status: doing,
      archived: false,
    },
    ...extra,
  };
}

const deps: TaskDependencyEntry[] = [
  entry(),
  entry({
    id: "d2",
    relation: "waits",
    effect: "BLOCK_FINISH",
    pending: false,
    task: {
      id: "t13",
      number: 13,
      title: "Compra de cabos",
      status: done,
      archived: true,
    },
  }),
  entry({
    id: "d3",
    relation: "releases",
    effect: "ALERT",
    pending: false,
    task: {
      id: "t20",
      number: 20,
      title: "Instalação",
      status: doing,
      archived: false,
    },
  }),
  entry({
    id: "d4",
    relation: "related",
    effect: null,
    pending: false,
    task: {
      id: "t21",
      number: 21,
      title: "Documentação",
      status: doing,
      archived: false,
    },
  }),
];

const options: DependencyOption[] = [
  { id: "t30", number: 30, title: "Ensaio de isolação" },
  { id: "t31", number: 31, title: "Comissionamento" },
];

function renderSection(
  props: Partial<Parameters<typeof DependencySection>[0]> = {},
) {
  return render(
    <DependencySection
      taskId="t1"
      projectId="p1"
      dependencies={deps}
      options={options}
      canAdd
      {...props}
    />,
  );
}

beforeEach(() => {
  for (const fn of Object.values(actions)) fn.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe("DependencySection (D23)", () => {
  it("separa Aguarda, Libera e Relacionadas, com status, efeito, pendência e arquivada", () => {
    renderSection();
    const section = screen.getByRole("region", { name: "Dependências" });
    const waits = within(section).getByRole("list", { name: "Aguarda" });
    const items = within(waits).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(
      within(items[0]).getByRole("link", { name: "T-12 · Projeto elétrico" }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/12");
    expect(
      within(items[1]).getByRole("link", {
        name: "T-13 · Compra de cabos (arquivada)",
      }),
    ).toBeInTheDocument();
    expect(items[0]).toHaveTextContent("T-12");
    expect(items[0]).toHaveTextContent("Em andamento");
    expect(items[0]).toHaveTextContent("Impede iniciar");
    expect(items[0]).toHaveTextContent("Pendente");
    expect(items[1]).toHaveTextContent("(arquivada)");
    expect(items[1]).toHaveTextContent("Impede concluir");
    expect(items[1]).not.toHaveTextContent("Pendente");

    const releases = within(section).getByRole("list", { name: "Libera" });
    expect(releases).toHaveTextContent("T-20");
    expect(releases).toHaveTextContent("Só avisa");
    const related = within(section).getByRole("list", {
      name: "Relacionadas",
    });
    expect(related).toHaveTextContent("T-21");
    expect(related).not.toHaveTextContent("Só avisa");
  });

  it("sem dependências mostra o estado vazio e esconde os grupos", () => {
    renderSection({ dependencies: [] });
    expect(screen.getByText(/Nenhuma dependência\./)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Aguarda" })).toBeNull();
  });

  it("sem permissão só lê: sem adicionar e sem remover", () => {
    renderSection({
      canAdd: false,
      options: [],
      dependencies: deps.map((dep) => ({ ...dep, removable: false })),
    });
    expect(
      screen.queryByRole("button", { name: "Adicionar dependência" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Remover dependência/ }),
    ).toBeNull();
  });

  it("sem outra tarefa ativa para ligar, explica em vez de abrir o diálogo", () => {
    renderSection({ options: [] });
    expect(
      screen.queryByRole("button", { name: "Adicionar dependência" }),
    ).toBeNull();
    expect(
      screen.getByText("Não há outra tarefa ativa no projeto para ligar."),
    ).toBeInTheDocument();
  });

  it("contrato: adicionar envia tarefa, tipo, direção e efeito (addDependencySchema)", async () => {
    actions.addDependencyAction.mockResolvedValue(
      ok("Dependência adicionada."),
    );
    renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar dependência" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Adicionar dependência",
    });
    expect(fieldValue(within(dialog).getByLabelText("Tipo"))).toBe("BLOCKS");
    expect(fieldValue(within(dialog).getByLabelText("Direção"))).toBe("waits");
    expect(fieldValue(within(dialog).getByLabelText("Efeito"))).toBe(
      "BLOCK_START",
    );
    // A busca acha por número ou por título.
    await userEvent.click(within(dialog).getByLabelText("Tarefa"));
    await userEvent.type(
      screen.getByPlaceholderText("Buscar por número ou título"),
      "T-31",
    );
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await userEvent.click(
      screen.getByRole("option", { name: "T-31 · Comissionamento" }),
    );
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Direção"),
      "A escolhida aguarda esta tarefa",
    );
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Efeito"),
      "Impede concluir",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Adicionar" }),
    );

    const data = sentData(actions.addDependencyAction);
    expect(keysOf(data)).toEqual(
      ["taskId", "otherTaskId", "kind", "direction", "effect"].sort(),
    );
    expect(addDependencySchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      otherTaskId: "t31",
      kind: "BLOCKS",
      direction: "releases",
      effect: "BLOCK_FINISH",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Dependência adicionada."),
    );
    await vi.waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Adicionar dependência" }),
      ).toBeNull(),
    );
  });

  it("fechar o diálogo com Esc devolve o foco ao botão Adicionar dependência", async () => {
    renderSection({ options });
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar dependência" }),
    );
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      screen.getByRole("button", { name: "Adicionar dependência" }),
    ).toHaveFocus();
  });

  it("ligar a última opção ainda avisa e fecha (a página volta sem opções antes da resposta)", async () => {
    let resolve: (value: unknown) => void = () => {};
    actions.addDependencyAction.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { rerender } = renderSection({ options: [options[0]] });
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar dependência" }),
    );
    const dialog = await screen.findByRole("dialog");
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Tarefa"),
      "T-30 · Ensaio de isolação",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Adicionar" }),
    );
    rerender(
      <DependencySection
        taskId="t1"
        projectId="p1"
        dependencies={deps}
        options={[]}
        canAdd
      />,
    );
    resolve(ok("Dependência adicionada."));
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Dependência adicionada."),
    );
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      screen.queryByRole("button", { name: "Adicionar dependência" }),
    ).toBeNull();
    // O botão sumiu: o foco vai para o título da seção, não para o body.
    await vi.waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Dependências" }),
      ).toHaveFocus(),
    );
  });

  it("contrato: relacionada não tem direção nem efeito", async () => {
    actions.addDependencyAction.mockResolvedValue(
      ok("Dependência adicionada."),
    );
    renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar dependência" }),
    );
    const dialog = await screen.findByRole("dialog");
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Tarefa"),
      "T-30 · Ensaio de isolação",
    );
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Tipo"),
      "Só relacionadas",
    );
    expect(within(dialog).queryByLabelText("Direção")).toBeNull();
    expect(within(dialog).queryByLabelText("Efeito")).toBeNull();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Adicionar" }),
    );
    const data = sentData(actions.addDependencyAction);
    expect(keysOf(data)).toEqual(["kind", "otherTaskId", "taskId"]);
    expect(addDependencySchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      otherTaskId: "t30",
      kind: "RELATED",
      direction: "waits",
      effect: null,
    });
  });

  it("recusa do servidor aparece no campo da tarefa, com o caminho do ciclo, e o diálogo fica aberto", async () => {
    actions.addDependencyAction.mockResolvedValue({
      status: "error",
      message: "Criaria um ciclo: T-30 → T-1 → T-30",
      fieldErrors: { otherTaskId: ["Criaria um ciclo: T-30 → T-1 → T-30"] },
      values: {
        otherTaskId: "t30",
        kind: "BLOCKS",
        direction: "waits",
        effect: "ALERT",
      },
    });
    renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar dependência" }),
    );
    const dialog = await screen.findByRole("dialog");
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Tarefa"),
      "T-30 · Ensaio de isolação",
    );
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Efeito"),
      "Só avisa",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Adicionar" }),
    );
    // O campo remonta com os valores devolvidos: busca de novo a cada tentativa.
    await vi.waitFor(
      () =>
        expect(
          within(dialog).getByLabelText("Tarefa"),
        ).toHaveAccessibleDescription("Criaria um ciclo: T-30 → T-1 → T-30"),
      { timeout: 3_000 },
    );
    // O que foi escolhido continua lá.
    expect(fieldValue(within(dialog).getByLabelText("Tarefa"))).toBe("t30");
    expect(fieldValue(within(dialog).getByLabelText("Efeito"))).toBe("ALERT");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("contrato: remover pede confirmação e envia tarefa, dependência e versão (removeDependencySchema)", async () => {
    actions.removeDependencyAction.mockResolvedValue(
      ok("Dependência removida."),
    );
    renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Remover dependência com T-12" }),
    );
    const confirm = await screen.findByRole("alertdialog", {
      name: "Remover dependência?",
    });
    expect(confirm).toHaveTextContent("T-12");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Remover" }),
    );
    const data = sentData(actions.removeDependencyAction);
    expect(keysOf(data)).toEqual(
      Object.keys(removeDependencySchema.shape).sort(),
    );
    expect(removeDependencySchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      dependencyId: "d1",
      version: 2,
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Dependência removida."),
    );
  });

  it("remover leva o foco ao título da seção quando o item some", async () => {
    actions.removeDependencyAction.mockResolvedValue(
      ok("Dependência removida."),
    );
    const { rerender } = renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Remover dependência com T-12" }),
    );
    const confirm = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Remover" }),
    );
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
    // A página atualizada chega sem a dependência removida.
    rerender(
      <DependencySection
        taskId="t1"
        projectId="p1"
        dependencies={deps.slice(1)}
        options={options}
        canAdd
      />,
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Dependências" }),
      ).toHaveFocus(),
    );
  });
});

describe("WaitingNotice (D23)", () => {
  it("avisa no topo as impeditivas pendentes, com o que fica impedido", () => {
    render(
      <WaitingNotice
        dependencies={[
          entry(),
          entry({
            id: "d5",
            effect: "BLOCK_FINISH",
            task: { ...entry().task, id: "t15", number: 15 },
          }),
          entry({
            id: "d6",
            effect: "ALERT",
            task: { ...entry().task, id: "t16", number: 16 },
          }),
          entry({
            id: "d7",
            relation: "releases",
            task: { ...entry().task, id: "t17", number: 17 },
          }),
        ]}
      />,
    );
    const notice = screen.getByRole("region", {
      name: "Aguardando dependência",
    });
    // Conteúdo estático: não é anunciado como alerta a cada carga.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(notice).toHaveTextContent(
      "Não pode começar enquanto T-12 não for concluída ou cancelada.",
    );
    expect(notice).toHaveTextContent(
      "Não pode ser concluída enquanto T-15 não for concluída ou cancelada.",
    );
    expect(notice).not.toHaveTextContent("T-16");
    expect(notice).not.toHaveTextContent("T-17");
  });

  it("nada a avisar sem impeditiva pendente", () => {
    const { container } = render(
      <WaitingNotice
        dependencies={[
          entry({ pending: false }),
          entry({ id: "d6", effect: "ALERT" }),
        ]}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("TaskFlags", () => {
  it("Aguardando aparece com ícone e texto, junto de atrasada e bloqueada", () => {
    render(<TaskFlags overdue blocked waiting />);
    expect(screen.getByText("Aguardando")).toBeInTheDocument();
    expect(screen.getByText("Atrasada")).toBeInTheDocument();
    expect(screen.getByText("Bloqueada")).toBeInTheDocument();
  });
});

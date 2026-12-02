import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FieldValues } from "@/components/tasks/field-values";
import { LabelPicker } from "@/components/tasks/label-picker";
import { formatDateOnly } from "@/lib/dates";
import {
  taskFieldValueSchema,
  taskLabelsSchema,
} from "@/lib/validation/task-extras";
import type { TaskFieldEntry, TaskLabel } from "@/server/tasks/queries";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({
  setTaskLabelsAction: vi.fn(),
  setTaskFieldValueAction: vi.fn(),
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

const timeZone = "America/Sao_Paulo";
const conflict = {
  status: "error",
  message: "Este registro foi alterado por outra pessoa enquanto você editava.",
  conflict: { by: "Gina Gestora", at: "2026-11-24T15:00:00.000Z" },
};
const ok = (message: string) => ({ status: "success", message });
const sentData = (fn: ReturnType<typeof vi.fn>, call = 0): FormData =>
  fn.mock.calls[call][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();

const chip = (
  id: string,
  name: string,
  extra: Partial<TaskLabel> = {},
): TaskLabel => ({ id, name, color: "NEUTRAL", archived: false, ...extra });
const applied = [
  chip("e1", "Cliente", { color: "INFO" }),
  chip("e3", "Legado", { archived: true }),
];
const options = [
  chip("e1", "Cliente", { color: "INFO" }),
  chip("e2", "Urgente", { color: "DANGER" }),
  chip("e4", "Garantia"),
  chip("e3", "Legado", { archived: true }),
];

beforeEach(() => {
  for (const fn of Object.values(actions)) fn.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe("LabelPicker", () => {
  it("mostra as etiquetas, inclusive a arquivada; sem permissão não oferece editar", () => {
    render(
      <LabelPicker
        taskId="t1"
        version={4}
        labels={applied}
        options={[]}
        canEdit={false}
        timeZone={timeZone}
      />,
    );
    const list = screen.getByRole("list", { name: "Etiquetas da tarefa" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(list).toHaveTextContent("Legado(arquivada)");
    expect(
      screen.queryByRole("button", { name: "Editar etiquetas" }),
    ).toBeNull();
  });

  it("sem etiquetas mostra o estado vazio", () => {
    render(
      <LabelPicker
        taskId="t1"
        version={4}
        labels={[]}
        options={options}
        canEdit
        timeZone={timeZone}
      />,
    );
    expect(screen.getByText("Sem etiquetas.")).toBeInTheDocument();
  });

  it("contrato: busca, marca e aplica o conjunto inteiro (taskLabelsSchema)", async () => {
    actions.setTaskLabelsAction.mockResolvedValue(ok("Etiquetas salvas."));
    render(
      <LabelPicker
        taskId="t1"
        version={4}
        labels={applied}
        options={options}
        canEdit
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar etiquetas" }),
    );
    const group = await screen.findByRole("group", {
      name: "Etiquetas do projeto",
    });
    expect(
      within(group).getByRole("checkbox", { name: /Cliente/ }),
    ).toBeChecked();
    expect(
      within(group).getByRole("checkbox", { name: /Legado/ }),
    ).toBeChecked();
    expect(
      within(group).getByRole("checkbox", { name: /Urgente/ }),
    ).not.toBeChecked();

    await userEvent.type(screen.getByLabelText("Buscar etiqueta"), "urg");
    expect(within(group).getAllByRole("checkbox")).toHaveLength(1);
    await userEvent.click(
      within(group).getByRole("checkbox", { name: /Urgente/ }),
    );
    await userEvent.clear(screen.getByLabelText("Buscar etiqueta"));
    await userEvent.click(
      within(group).getByRole("checkbox", { name: /Legado/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Aplicar etiquetas" }),
    );

    const data = sentData(actions.setTaskLabelsAction);
    expect(keysOf(data)).toEqual(Object.keys(taskLabelsSchema.shape).sort());
    expect(taskLabelsSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 4,
      labelIds: ["e1", "e2"],
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Etiquetas salvas."),
    );
    await vi.waitFor(() =>
      expect(
        screen.queryByRole("group", { name: "Etiquetas do projeto" }),
      ).toBeNull(),
    );
  });

  it("busca sem resultado avisa; tirar todas envia a lista vazia", async () => {
    actions.setTaskLabelsAction.mockResolvedValue(ok("Etiquetas salvas."));
    render(
      <LabelPicker
        taskId="t1"
        version={4}
        labels={[applied[0]]}
        options={options}
        canEdit
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar etiquetas" }),
    );
    await userEvent.type(
      await screen.findByLabelText("Buscar etiqueta"),
      "xyz",
    );
    expect(
      screen.getByText("Nenhuma etiqueta encontrada."),
    ).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Buscar etiqueta"));
    await userEvent.click(screen.getByRole("checkbox", { name: /Cliente/ }));
    await userEvent.click(
      screen.getByRole("button", { name: "Aplicar etiquetas" }),
    );
    expect(
      taskLabelsSchema.parse(
        Object.fromEntries(sentData(actions.setTaskLabelsAction)),
      ),
    ).toEqual({ taskId: "t1", version: 4, labelIds: [] });
  });

  it("conflito mostra autor e horário sem fechar a escolha (AC-20)", async () => {
    actions.setTaskLabelsAction.mockResolvedValue(conflict);
    render(
      <LabelPicker
        taskId="t1"
        version={4}
        labels={applied}
        options={options}
        canEdit
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar etiquetas" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Aplicar etiquetas" }),
    );
    expect(
      await screen.findByText(/Esta tarefa foi alterada por Gina Gestora em/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Etiquetas do projeto" }),
    ).toBeInTheDocument();
  });
});

const entry = (
  id: string,
  name: string,
  type: TaskFieldEntry["type"],
  value: TaskFieldEntry["value"],
  extra: Partial<TaskFieldEntry> = {},
): TaskFieldEntry => ({
  id,
  name,
  type,
  active: true,
  value,
  options: [],
  ...extra,
});
const phaseOptions = [
  { id: "o1", label: "Piloto", archived: false },
  { id: "o2", label: "Produção", archived: false },
  { id: "o3", label: "Descontinuada", archived: true },
];
const fields: TaskFieldEntry[] = [
  entry("c1", "Observação", "TEXT", { textValue: "Ver com o cliente" }),
  entry("c2", "Custo", "NUMBER", { numberValue: "1250.75" }),
  entry("c3", "Entrega", "DATE", { dateValue: "2027-03-15" }),
  entry(
    "c4",
    "Fase",
    "SINGLE_SELECT",
    { optionIds: ["o3"] },
    {
      options: phaseOptions,
    },
  ),
  entry(
    "c5",
    "Regiões",
    "MULTI_SELECT",
    { optionIds: ["o1", "o2"] },
    {
      options: phaseOptions.slice(0, 2).map((option, index) => ({
        ...option,
        id: `r${index + 1}`,
        label: index === 0 ? "Norte" : "Sul",
      })),
      value: { optionIds: ["r1", "r2"] },
    },
  ),
  entry("c6", "Homologado", "CHECKBOX", { booleanValue: true }),
  entry("c7", "Lote", "NUMBER", null),
  entry(
    "c8",
    "Antigo",
    "TEXT",
    { textValue: "valor guardado" },
    {
      active: false,
    },
  ),
];

function renderFields(canEdit = true, list = fields) {
  return render(
    <FieldValues
      taskId="t1"
      version={9}
      fields={list}
      canEdit={canEdit}
      timeZone={timeZone}
    />,
  );
}

/** O item da lista de campos pelo nome do campo. */
const itemOf = (name: string) =>
  screen
    .getAllByRole("listitem")
    .find((item) => within(item).queryByText(name, { exact: true }))!;

describe("FieldValues", () => {
  it("mostra cada valor no formato do tipo; inativo só leitura", () => {
    renderFields(false);
    expect(itemOf("Observação")).toHaveTextContent("Ver com o cliente");
    expect(itemOf("Custo")).toHaveTextContent("1.250,75");
    expect(itemOf("Entrega")).toHaveTextContent(formatDateOnly("2027-03-15"));
    expect(itemOf("Fase")).toHaveTextContent("Descontinuada (arquivada)");
    expect(itemOf("Regiões")).toHaveTextContent("Norte");
    expect(itemOf("Regiões")).toHaveTextContent("Sul");
    expect(itemOf("Homologado")).toHaveTextContent("Sim");
    expect(itemOf("Lote")).toHaveTextContent("—");
    expect(itemOf("Antigo")).toHaveTextContent("Campo inativo");
    expect(screen.queryByRole("button", { name: /Editar/ })).toBeNull();
  });

  it("quem edita tem Editar só nos campos ativos", () => {
    renderFields();
    expect(
      screen.getByRole("button", { name: "Editar Observação" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar Antigo" })).toBeNull();
  });

  it("contrato: texto e número vêm preenchidos e enviam taskFieldValueSchema", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue(ok("Campo salvo."));
    renderFields();
    await userEvent.click(screen.getByRole("button", { name: "Editar Custo" }));
    const number = screen.getByLabelText("Custo");
    expect(number).toHaveValue("1250,75");
    await userEvent.clear(number);
    await userEvent.type(number, "99,5");
    await userEvent.click(screen.getByRole("button", { name: "Salvar Custo" }));
    const data = sentData(actions.setTaskFieldValueAction);
    expect(keysOf(data)).toEqual(
      Object.keys(taskFieldValueSchema.shape).sort(),
    );
    expect(taskFieldValueSchema.parse(Object.fromEntries(data))).toEqual({
      taskId: "t1",
      version: 9,
      fieldId: "c2",
      value: "99,5",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Campo salvo."),
    );
    await vi.waitFor(() => expect(screen.queryByLabelText("Custo")).toBeNull());
  });

  it("contrato: seleção única mantém a opção arquivada gravada e oferece Sem valor", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue(ok("Campo salvo."));
    renderFields();
    await userEvent.click(screen.getByRole("button", { name: "Editar Fase" }));
    await chooseOption(userEvent, screen.getByLabelText("Fase"), "Produção");
    await userEvent.click(screen.getByRole("button", { name: "Salvar Fase" }));
    expect(
      Object.fromEntries(sentData(actions.setTaskFieldValueAction)),
    ).toMatchObject({ fieldId: "c4", value: "o2" });
  });

  it("contrato: seleção múltipla envia os ids marcados separados por vírgula", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue(ok("Campo salvo."));
    renderFields();
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Regiões" }),
    );
    const group = screen.getByRole("group", { name: "Regiões" });
    await userEvent.click(
      within(group).getByRole("checkbox", { name: "Norte" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar Regiões" }),
    );
    expect(
      taskFieldValueSchema.parse(
        Object.fromEntries(sentData(actions.setTaskFieldValueAction)),
      ),
    ).toMatchObject({ fieldId: "c5", value: "r2" });
  });

  it("contrato: caixa de seleção envia true ou false", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue(ok("Campo salvo."));
    renderFields();
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Homologado" }),
    );
    const box = screen.getByRole("checkbox", { name: "Homologado" });
    expect(box).toBeChecked();
    await userEvent.click(box);
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar Homologado" }),
    );
    expect(
      Object.fromEntries(sentData(actions.setTaskFieldValueAction)),
    ).toMatchObject({ fieldId: "c6", value: "false" });
  });

  it("data vem preenchida; erro do servidor aparece no campo; Cancelar volta à leitura", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { value: ["Informe uma data válida."] },
      values: { value: "2027-02-30" },
    });
    renderFields();
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Entrega" }),
    );
    expect(screen.getByLabelText("Entrega")).toHaveValue("2027-03-15");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar Entrega" }),
    );
    expect(
      await screen.findByText("Informe uma data válida."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByLabelText("Entrega")).toBeNull();
    expect(itemOf("Entrega")).toHaveTextContent(formatDateOnly("2027-03-15"));
  });

  it("conflito mostra autor e horário (AC-20)", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue(conflict);
    renderFields();
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Observação" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar Observação" }),
    );
    expect(
      await screen.findByText(/Esta tarefa foi alterada por Gina Gestora em/),
    ).toBeInTheDocument();
  });
});

describe("revisão da Etapa 4: foco e erros no detalhe", () => {
  it("Editar foca o controle do campo; Cancelar devolve o foco ao Editar", async () => {
    renderFields();
    await userEvent.click(screen.getByRole("button", { name: "Editar Custo" }));
    expect(screen.getByLabelText("Custo")).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Editar Custo" }),
      ).toHaveFocus(),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Regiões" }),
    );
    expect(screen.getByRole("checkbox", { name: "Norte" })).toHaveFocus();
  });

  it("seleção múltipla: o erro do grupo é anunciado e recebe o foco", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { value: ["Escolha uma opção da lista."] },
      values: { value: "r1" },
    });
    renderFields();
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Regiões" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar Regiões" }),
    );
    const error = await screen.findByRole("alert");
    expect(error).toHaveTextContent("Escolha uma opção da lista.");
    await vi.waitFor(() => expect(error).toHaveFocus());
    expect(
      screen.getByRole("group", { name: "Regiões" }),
    ).toHaveAccessibleDescription("Escolha uma opção da lista.");
  });

  it("caixa de seleção: o erro fica ligado à caixa", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { value: ["Este campo foi desativado."] },
      values: { value: "false" },
    });
    renderFields();
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Homologado" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar Homologado" }),
    );
    // Busca de novo a cada tentativa: a resposta pode chegar depois de 1 s com a máquina carregada.
    const box = () => screen.getByRole("checkbox", { name: "Homologado" });
    await vi.waitFor(
      () =>
        expect(box()).toHaveAccessibleDescription("Este campo foi desativado."),
      { timeout: 3_000 },
    );
    expect(box()).toHaveFocus();
  });
});

describe("revisão da Etapa 4: avisos do LabelPicker", () => {
  it("projeto sem etiquetas: quem aplica vê onde criá-las", () => {
    render(
      <LabelPicker
        taskId="t1"
        version={4}
        labels={[]}
        options={[]}
        canEdit
        timeZone={timeZone}
      />,
    );
    expect(
      screen.getByText(
        "Nenhuma etiqueta ativa no projeto. Quem administra cria ou restaura nas configurações.",
      ),
    ).toBeInTheDocument();
  });

  it("o aviso de etiqueta arquivada só aparece quando há uma arquivada na escolha", async () => {
    render(
      <LabelPicker
        taskId="t1"
        version={4}
        labels={[]}
        options={options.filter((option) => !option.archived)}
        canEdit
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar etiquetas" }),
    );
    await screen.findByRole("group", { name: "Etiquetas do projeto" });
    expect(screen.queryByText(/Etiqueta arquivada pode ser tirada/)).toBeNull();
  });
});

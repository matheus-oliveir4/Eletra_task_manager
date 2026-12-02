import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FieldSettings } from "@/components/tasks/field-settings";
import { LabelSettings } from "@/components/tasks/label-settings";
import {
  copyFieldsSchema,
  fieldOptionSchema,
  fieldSchema,
  labelSchema,
  labelVersionSchema,
  optionVersionSchema,
  reorderFieldsSchema,
  reorderLabelsSchema,
  reorderOptionsSchema,
  setFieldActiveSchema,
  updateFieldSchema,
  updateLabelSchema,
  updateOptionSchema,
} from "@/lib/validation/task-extras";
import type { CopyableProject, ProjectField } from "@/server/tasks/fields";
import type { ProjectLabel } from "@/server/tasks/labels";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({
  createLabelAction: vi.fn(),
  updateLabelAction: vi.fn(),
  archiveLabelAction: vi.fn(),
  restoreLabelAction: vi.fn(),
  reorderLabelsAction: vi.fn(),
  createFieldAction: vi.fn(),
  updateFieldAction: vi.fn(),
  setFieldActiveAction: vi.fn(),
  reorderFieldsAction: vi.fn(),
  addOptionAction: vi.fn(),
  updateOptionAction: vi.fn(),
  archiveOptionAction: vi.fn(),
  restoreOptionAction: vi.fn(),
  reorderOptionsAction: vi.fn(),
  copyFieldsAction: vi.fn(),
}));
vi.mock("@/server/tasks/workflow-actions", () =>
  Object.fromEntries(
    Object.entries(actions).map(([name, fn]) => [
      name,
      (prev: unknown, data: FormData) => fn(prev, data),
    ]),
  ),
);
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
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

const label = (
  id: string,
  name: string,
  extra: Partial<ProjectLabel> = {},
): ProjectLabel => ({
  id,
  name,
  color: "NEUTRAL",
  position: 0,
  version: 1,
  archived: false,
  taskCount: 0,
  ...extra,
});
const labels = [
  label("e1", "Cliente", { color: "INFO", taskCount: 3, version: 2 }),
  label("e2", "Urgente", { color: "DANGER", taskCount: 1 }),
  label("e3", "Legado", { archived: true, version: 7 }),
];

const option = (id: string, text: string, extra = {}) => ({
  id,
  label: text,
  position: 0,
  version: 1,
  archived: false,
  ...extra,
});
const field = (
  id: string,
  name: string,
  type: ProjectField["type"],
  extra: Partial<ProjectField> = {},
): ProjectField => ({
  id,
  name,
  type,
  position: 0,
  version: 1,
  active: true,
  valueCount: 0,
  options: [],
  ...extra,
});
const fields = [
  field("c1", "Cliente final", "TEXT", { valueCount: 2 }),
  field("c2", "Fase", "SINGLE_SELECT", {
    version: 3,
    options: [
      option("o1", "Piloto", { version: 2 }),
      option("o2", "Produção"),
      option("o3", "Descontinuada", { archived: true, version: 4 }),
    ],
  }),
  field("c3", "Homologado", "CHECKBOX", { active: false, version: 5 }),
];
const copyable: CopyableProject[] = [
  {
    id: "p2",
    name: "Medidores 2025",
    fields: [
      { id: "x1", name: "Fase", type: "SINGLE_SELECT", options: ["A", "B"] },
      { id: "x2", name: "Lote", type: "NUMBER", options: [] },
    ],
  },
  {
    id: "p3",
    name: "Painéis",
    fields: [{ id: "x3", name: "Revisado", type: "CHECKBOX", options: [] }],
  },
];

const sentData = (fn: ReturnType<typeof vi.fn>, call = 0): FormData =>
  fn.mock.calls[call][1];
const keysOf = (data: FormData) => [...new Set(data.keys())].sort();
const ok = (message: string) => ({ status: "success", message });

beforeEach(() => {
  for (const fn of Object.values(actions)) fn.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  refresh.mockReset();
});

describe("LabelSettings", () => {
  it("lista as etiquetas com cor, contagem e arquivada; somente leitura esconde ações", () => {
    const { unmount } = render(
      <LabelSettings projectId="p1" labels={labels} timeZone={timeZone} />,
    );
    const rows = within(
      screen.getByRole("list", { name: "Etiquetas" }),
    ).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Cliente");
    expect(rows[0]).toHaveTextContent("3 tarefas");
    expect(rows[1]).toHaveTextContent("1 tarefa");
    expect(within(rows[2]).getByText("Arquivada")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Arquivar Cliente" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Restaurar Legado" }),
    ).toBeInTheDocument();
    unmount();

    render(
      <LabelSettings
        projectId="p1"
        labels={labels}
        timeZone={timeZone}
        readOnly
      />,
    );
    expect(screen.queryByRole("button", { name: "Criar etiqueta" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Editar|Subir|Arquivar/ }),
    ).toBeNull();
  });

  it("sem etiquetas mostra o estado vazio", () => {
    render(<LabelSettings projectId="p1" labels={[]} timeZone={timeZone} />);
    expect(screen.getByText("Nenhuma etiqueta ainda.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Etiquetas" })).toBeNull();
  });

  it("contrato: criar etiqueta envia os campos do schema real", async () => {
    actions.createLabelAction.mockResolvedValue(ok("Etiqueta criada."));
    render(
      <LabelSettings projectId="p1" labels={labels} timeZone={timeZone} />,
    );
    await userEvent.type(screen.getByLabelText("Nova etiqueta"), "Retrabalho");
    await chooseOption(userEvent, screen.getByLabelText("Cor"), "Âmbar");
    await userEvent.click(
      screen.getByRole("button", { name: "Criar etiqueta" }),
    );
    const data = sentData(actions.createLabelAction);
    expect(keysOf(data)).toEqual(Object.keys(labelSchema.shape).sort());
    expect(labelSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      name: "Retrabalho",
      color: "WARNING",
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Etiqueta criada."),
    );
  });

  it("contrato: editar envia versão e mostra o conflito com autor (AC-20)", async () => {
    actions.updateLabelAction.mockResolvedValue({
      ...conflict,
      values: { name: "Cliente VIP" },
    });
    render(
      <LabelSettings projectId="p1" labels={labels} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Editar Cliente" }),
    );
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Nome");
    await userEvent.clear(name);
    await userEvent.type(name, "Cliente VIP");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    const data = sentData(actions.updateLabelAction);
    expect(keysOf(data)).toEqual(Object.keys(updateLabelSchema.shape).sort());
    expect(updateLabelSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      labelId: "e1",
      version: 2,
      name: "Cliente VIP",
      color: "INFO",
    });
    await vi.waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        /Esta etiqueta foi alterada por Gina Gestora em/,
      ),
    );
  });

  it("contrato: arquivar e restaurar enviam etiqueta e versão; subir envia a ordem", async () => {
    actions.archiveLabelAction.mockResolvedValue(ok("Etiqueta arquivada."));
    actions.restoreLabelAction.mockResolvedValue(ok("Etiqueta restaurada."));
    actions.reorderLabelsAction.mockResolvedValue(ok("Ordem salva."));
    render(
      <LabelSettings projectId="p1" labels={labels} timeZone={timeZone} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Arquivar Cliente" }),
    );
    const archived = sentData(actions.archiveLabelAction);
    expect(keysOf(archived)).toEqual(
      Object.keys(labelVersionSchema.shape).sort(),
    );
    expect(labelVersionSchema.parse(Object.fromEntries(archived))).toEqual({
      projectId: "p1",
      labelId: "e1",
      version: 2,
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Restaurar Legado" }),
    );
    expect(
      labelVersionSchema.parse(
        Object.fromEntries(sentData(actions.restoreLabelAction)),
      ),
    ).toEqual({ projectId: "p1", labelId: "e3", version: 7 });
    await userEvent.click(
      screen.getByRole("button", { name: "Subir Urgente" }),
    );
    expect(
      reorderLabelsSchema.parse(
        Object.fromEntries(sentData(actions.reorderLabelsAction)),
      ),
    ).toEqual({
      projectId: "p1",
      expected: ["e1", "e2", "e3"],
      order: ["e2", "e1", "e3"],
    });
  });
});

describe("FieldSettings", () => {
  it("lista os campos com tipo, opções, valores e inativo; somente leitura esconde ações", () => {
    const { unmount } = render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={copyable}
        timeZone={timeZone}
      />,
    );
    const rows = within(
      screen.getByRole("list", { name: "Campos personalizados" }),
    ).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Cliente final");
    expect(rows[0]).toHaveTextContent("Texto");
    expect(rows[0]).toHaveTextContent("2 tarefas com valor");
    expect(rows[1]).toHaveTextContent("Seleção única");
    expect(rows[1]).toHaveTextContent("2 opções");
    expect(within(rows[2]).getByText("Inativo")).toBeInTheDocument();
    // Só campos de seleção têm opções.
    expect(
      screen.getByRole("button", { name: "Opções de Fase" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Opções de Cliente final" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Desativar Fase" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reativar Homologado" }),
    ).toBeInTheDocument();
    unmount();

    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={[]}
        timeZone={timeZone}
        readOnly
      />,
    );
    expect(screen.queryByRole("button", { name: "Criar campo" })).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: /Renomear|Opções|Desativar|Copiar/,
      }),
    ).toBeNull();
  });

  it("sem campos mostra o estado vazio; sem projeto de origem não oferece copiar", () => {
    render(
      <FieldSettings
        projectId="p1"
        fields={[]}
        copyable={[]}
        timeZone={timeZone}
      />,
    );
    expect(screen.getByText("Nenhum campo ainda.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copiar de outro projeto" }),
    ).toBeNull();
  });

  it("contrato: criar campo de seleção envia as opções uma por linha", async () => {
    actions.createFieldAction.mockResolvedValue(ok("Campo criado."));
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={[]}
        timeZone={timeZone}
      />,
    );
    // As opções só aparecem para os tipos de seleção.
    expect(screen.queryByLabelText("Opções")).toBeNull();
    await userEvent.type(screen.getByLabelText("Novo campo"), "Região");
    await chooseOption(
      userEvent,
      screen.getByLabelText("Tipo"),
      "Seleção múltipla",
    );
    await userEvent.type(
      screen.getByLabelText("Opções"),
      "Norte{Enter}Sul, Sudeste{Enter}",
    );
    await userEvent.click(screen.getByRole("button", { name: "Criar campo" }));
    const data = sentData(actions.createFieldAction);
    expect(keysOf(data)).toEqual(Object.keys(fieldSchema.shape).sort());
    expect(fieldSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      name: "Região",
      type: "MULTI_SELECT",
      options: ["Norte", "Sul, Sudeste"],
    });
  });

  it("contrato: criar campo de texto não envia opções", async () => {
    actions.createFieldAction.mockResolvedValue(ok("Campo criado."));
    render(
      <FieldSettings
        projectId="p1"
        fields={[]}
        copyable={[]}
        timeZone={timeZone}
      />,
    );
    await userEvent.type(screen.getByLabelText("Novo campo"), "Observação");
    await userEvent.click(screen.getByRole("button", { name: "Criar campo" }));
    expect(
      fieldSchema.parse(
        Object.fromEntries(sentData(actions.createFieldAction)),
      ),
    ).toEqual({
      projectId: "p1",
      name: "Observação",
      type: "TEXT",
      options: [],
    });
  });

  it("contrato: renomear envia versão e mostra o conflito (AC-20)", async () => {
    actions.updateFieldAction.mockResolvedValue(conflict);
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={[]}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Renomear Fase" }),
    );
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Nome");
    await userEvent.clear(name);
    await userEvent.type(name, "Etapa");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar" }),
    );
    const data = sentData(actions.updateFieldAction);
    expect(keysOf(data)).toEqual(Object.keys(updateFieldSchema.shape).sort());
    expect(updateFieldSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      fieldId: "c2",
      version: 3,
      name: "Etapa",
    });
    await vi.waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        /Este campo foi alterado por Gina Gestora em/,
      ),
    );
  });

  it("contrato: desativar e reativar enviam o estado novo e a versão (D28); subir envia a ordem", async () => {
    actions.setFieldActiveAction.mockResolvedValue(ok("Campo salvo."));
    actions.reorderFieldsAction.mockResolvedValue(ok("Ordem salva."));
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={[]}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Desativar Fase" }),
    );
    const off = sentData(actions.setFieldActiveAction);
    expect(keysOf(off)).toEqual(Object.keys(setFieldActiveSchema.shape).sort());
    expect(setFieldActiveSchema.parse(Object.fromEntries(off))).toEqual({
      projectId: "p1",
      fieldId: "c2",
      version: 3,
      active: false,
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Reativar Homologado" }),
    );
    expect(
      setFieldActiveSchema.parse(
        Object.fromEntries(sentData(actions.setFieldActiveAction, 1)),
      ),
    ).toEqual({ projectId: "p1", fieldId: "c3", version: 5, active: true });
    await userEvent.click(screen.getByRole("button", { name: "Subir Fase" }));
    expect(
      reorderFieldsSchema.parse(
        Object.fromEntries(sentData(actions.reorderFieldsAction)),
      ),
    ).toEqual({
      projectId: "p1",
      expected: ["c1", "c2", "c3"],
      order: ["c2", "c1", "c3"],
    });
  });

  it("opções: mostra arquivada; adicionar, renomear, arquivar, restaurar e reordenar seguem os schemas", async () => {
    actions.addOptionAction.mockResolvedValue(ok("Opção criada."));
    actions.updateOptionAction.mockResolvedValue(ok("Opção salva."));
    actions.archiveOptionAction.mockResolvedValue(ok("Opção arquivada."));
    actions.restoreOptionAction.mockResolvedValue(ok("Opção restaurada."));
    actions.reorderOptionsAction.mockResolvedValue(ok("Ordem salva."));
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={[]}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Opções de Fase" }),
    );
    const dialog = await screen.findByRole("dialog");
    const rows = within(
      within(dialog).getByRole("list", { name: "Opções de Fase" }),
    ).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[2]).getByText("Arquivada")).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText("Nova opção"), "Teste");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Adicionar opção" }),
    );
    const added = sentData(actions.addOptionAction);
    expect(keysOf(added)).toEqual(Object.keys(fieldOptionSchema.shape).sort());
    expect(fieldOptionSchema.parse(Object.fromEntries(added))).toEqual({
      projectId: "p1",
      fieldId: "c2",
      label: "Teste",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Renomear Piloto" }),
    );
    const rename = within(dialog).getByLabelText("Rótulo de Piloto");
    await userEvent.clear(rename);
    await userEvent.type(rename, "Piloto 2");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Salvar Piloto" }),
    );
    const updated = sentData(actions.updateOptionAction);
    expect(keysOf(updated)).toEqual(
      Object.keys(updateOptionSchema.shape).sort(),
    );
    expect(updateOptionSchema.parse(Object.fromEntries(updated))).toEqual({
      projectId: "p1",
      fieldId: "c2",
      optionId: "o1",
      version: 2,
      label: "Piloto 2",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Arquivar Produção" }),
    );
    const archived = sentData(actions.archiveOptionAction);
    expect(keysOf(archived)).toEqual(
      Object.keys(optionVersionSchema.shape).sort(),
    );
    expect(optionVersionSchema.parse(Object.fromEntries(archived))).toEqual({
      projectId: "p1",
      fieldId: "c2",
      optionId: "o2",
      version: 1,
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Restaurar Descontinuada" }),
    );
    expect(
      optionVersionSchema.parse(
        Object.fromEntries(sentData(actions.restoreOptionAction)),
      ),
    ).toEqual({ projectId: "p1", fieldId: "c2", optionId: "o3", version: 4 });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Descer Piloto" }),
    );
    const reordered = sentData(actions.reorderOptionsAction);
    expect(keysOf(reordered)).toEqual(
      Object.keys(reorderOptionsSchema.shape).sort(),
    );
    expect(reorderOptionsSchema.parse(Object.fromEntries(reordered))).toEqual({
      projectId: "p1",
      fieldId: "c2",
      expected: ["o1", "o2", "o3"],
      order: ["o2", "o1", "o3"],
    });
  });

  it("contrato: copiar de outro projeto envia a origem e os campos marcados (D29)", async () => {
    actions.copyFieldsAction.mockResolvedValue(ok("2 campos copiados."));
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={copyable}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Copiar de outro projeto" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(
      "Copia nome, tipo e opções ativas. Valores e histórico ficam no projeto de origem.",
    );
    const group = within(dialog).getByRole("group", { name: "Campos" });
    expect(within(group).getAllByRole("checkbox")).toHaveLength(2);
    expect(group).toHaveTextContent("Seleção única · 2 opções");
    await userEvent.click(
      within(group).getByRole("checkbox", { name: /Fase/ }),
    );
    await userEvent.click(
      within(group).getByRole("checkbox", { name: /Lote/ }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Copiar campos" }),
    );
    const data = sentData(actions.copyFieldsAction);
    expect(keysOf(data)).toEqual(Object.keys(copyFieldsSchema.shape).sort());
    expect(copyFieldsSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      sourceProjectId: "p2",
      fieldIds: ["x1", "x2"],
    });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("2 campos copiados."),
    );
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("copiar: trocar o projeto de origem limpa a escolha e mostra os campos dele", async () => {
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={copyable}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Copiar de outro projeto" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("checkbox", { name: /Fase/ }),
    );
    await chooseOption(
      userEvent,
      within(dialog).getByLabelText("Projeto de origem"),
      "Painéis",
    );
    const group = within(dialog).getByRole("group", { name: "Campos" });
    const boxes = within(group).getAllByRole("checkbox");
    expect(boxes).toHaveLength(1);
    expect(boxes[0]).toHaveAccessibleName(/Revisado/);
    expect(boxes[0]).not.toBeChecked();
  });
});

describe("revisão da Etapa 4: foco, erros de grupo e envio em andamento", () => {
  it("renomear opção foca o rótulo ao abrir e devolve o foco ao Renomear ao cancelar", async () => {
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={[]}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Opções de Fase" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Renomear Piloto" }),
    );
    expect(within(dialog).getByLabelText("Rótulo de Piloto")).toHaveFocus();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancelar" }),
    );
    await vi.waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Renomear Piloto" }),
      ).toHaveFocus(),
    );
  });

  it("copiar sem campo marcado: o erro do grupo é anunciado e recebe o foco", async () => {
    actions.copyFieldsAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { fieldIds: ["Escolha ao menos um campo."] },
      values: { projectId: "p1", sourceProjectId: "p2", fieldIds: "" },
    });
    render(
      <FieldSettings
        projectId="p1"
        fields={fields}
        copyable={copyable}
        timeZone={timeZone}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Copiar de outro projeto" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Copiar campos" }),
    );
    const error = await within(dialog).findByRole("alert");
    expect(error).toHaveTextContent("Escolha ao menos um campo.");
    await vi.waitFor(() => expect(error).toHaveFocus());
    expect(
      within(dialog).getByRole("group", { name: "Campos" }),
    ).toHaveAccessibleDescription("Escolha ao menos um campo.");
  });

  it("arquivar em andamento usa aria-disabled e mantém o foco no botão", async () => {
    actions.archiveLabelAction.mockReturnValue(new Promise(() => {}));
    render(
      <LabelSettings projectId="p1" labels={labels} timeZone={timeZone} />,
    );
    const button = screen.getByRole("button", { name: "Arquivar Cliente" });
    await userEvent.click(button);
    await vi.waitFor(() =>
      expect(button).toHaveAttribute("aria-disabled", "true"),
    );
    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();
    await userEvent.click(button);
    expect(actions.archiveLabelAction).toHaveBeenCalledTimes(1);
  });
});

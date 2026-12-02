import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/server/errors";
import {
  setTaskFieldValueAction,
  setTaskLabelsAction,
} from "@/server/tasks/actions";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { listCopyableFields, listFields } from "@/server/tasks/fields";
import { listLabels } from "@/server/tasks/labels";
import { getTaskDetail, listTasks } from "@/server/tasks/queries";
import { getTaskTimeline } from "@/server/tasks/timeline";
import {
  addOptionAction,
  archiveLabelAction,
  archiveOptionAction,
  copyFieldsAction,
  createFieldAction,
  createLabelAction,
  reorderFieldsAction,
  reorderLabelsAction,
  reorderOptionsAction,
  restoreLabelAction,
  restoreOptionAction,
  setFieldActiveAction,
  updateFieldAction,
  updateLabelAction,
  updateOptionAction,
} from "@/server/tasks/workflow-actions";
import {
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;
const PROJECT_ARCHIVED = "Este projeto está arquivado. Restaure-o para editar.";
const TASK_ARCHIVED = "Esta tarefa está arquivada. Restaure-a para editar.";
const CONFLICT =
  "Este registro foi alterado por outra pessoa enquanto você editava.";

function form(values: Record<string, string | number>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values))
    data.set(key, String(value));
  return data;
}

type TestUser = Awaited<ReturnType<typeof createUser>>;

function actAs(user: TestUser) {
  const current: CurrentUser = {
    ...user,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
}

const asActor = (user: TestUser) => ({
  id: user.id,
  role: user.role,
  status: user.status,
  organizationId: user.organizationId,
});

async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const manager = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Gina Gestora",
  });
  const editor = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Edu Editor",
  });
  const viewer = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Vera Leitora",
  });
  const outsider = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Otto Fora",
  });
  const admin = await createUser({
    organizationId,
    role: "ADMIN",
    name: "Ada Adm",
  });
  const space = await createSpace({ organizationId, createdById: admin.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Alfa",
  });
  const archived = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Arquivado",
    archived: true,
  });
  const other = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Beta",
  });
  for (const [userId, level] of [
    [editor.id, "EDIT"],
    [viewer.id, "VIEW"],
  ] as const)
    await shareWith({
      organizationId,
      projectId: project.id,
      createdById: manager.id,
      userId,
      level,
    });
  const task = await createTask({
    projectId: project.id,
    createdById: manager.id,
  });
  actAs(manager);
  return {
    organizationId,
    manager,
    editor,
    viewer,
    outsider,
    admin,
    project,
    archived,
    other,
    task,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

const versionOf = async (taskId: string) =>
  (await db.task.findUniqueOrThrow({ where: { id: taskId } })).version;

async function label(w: World, name: string, projectId = w.project.id) {
  actAs(w.manager);
  const state = await createLabelAction(
    IDLE,
    form({ projectId, name, color: "INFO" }),
  );
  expect(state.status).toBe("success");
  return db.taskLabel.findFirstOrThrow({ where: { projectId, name } });
}

async function field(
  w: World,
  name: string,
  type: string,
  options = "",
  projectId = w.project.id,
) {
  actAs(w.manager);
  const state = await createFieldAction(
    IDLE,
    form({ projectId, name, type, options }),
  );
  expect(state).toMatchObject({ status: "success" });
  return db.customField.findFirstOrThrow({
    where: { projectId, name },
    include: { fieldOptions: { orderBy: { position: "asc" } } },
  });
}

async function setValue(w: World, fieldId: string, value: string) {
  return setTaskFieldValueAction(
    IDLE,
    form({
      taskId: w.task.id,
      version: await versionOf(w.task.id),
      fieldId,
      value,
    }),
  );
}

const valueOf = (taskId: string, fieldId: string) =>
  db.taskFieldValue.findUnique({
    where: { taskId_fieldId: { taskId, fieldId } },
  });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("etiquetas do projeto", () => {
  it("Administrar cria, edita, arquiva, restaura e reordena, com auditoria e revalidação", async () => {
    const w = await world();
    const urgente = await label(w, "Urgente");
    const cliente = await label(w, "Cliente");
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
    expect(
      await updateLabelAction(
        IDLE,
        form({
          projectId: w.project.id,
          labelId: urgente.id,
          version: 1,
          name: "Muito urgente",
          color: "DANGER",
        }),
      ),
    ).toMatchObject({ status: "success", message: "Etiqueta salva." });
    expect(
      await archiveLabelAction(
        IDLE,
        form({ projectId: w.project.id, labelId: cliente.id, version: 1 }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await reorderLabelsAction(
        IDLE,
        form({
          projectId: w.project.id,
          expected: `${urgente.id},${cliente.id}`,
          order: `${cliente.id},${urgente.id}`,
        }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await restoreLabelAction(
        IDLE,
        form({ projectId: w.project.id, labelId: cliente.id, version: 2 }),
      ),
    ).toMatchObject({ status: "success" });

    const labels = await listLabels(asActor(w.viewer), w.project.id);
    expect(
      labels.map(({ name, color, archived, version }) => ({
        name,
        color,
        archived,
        version,
      })),
    ).toEqual([
      { name: "Cliente", color: "INFO", archived: false, version: 3 },
      { name: "Muito urgente", color: "DANGER", archived: false, version: 2 },
    ]);
    expect((await auditOf("taskLabel.update"))[0]).toMatchObject({
      actorId: w.manager.id,
      before: { name: "Urgente", color: "INFO" },
      after: { name: "Muito urgente", color: "DANGER" },
    });
    expect(await auditOf("taskLabel.archive")).toHaveLength(1);
    expect(await auditOf("taskLabel.reorder")).toHaveLength(1);
  });

  it("recusa nome repetido sem diferenciar maiúsculas, entrada inválida e o limite de 100", async () => {
    const w = await world();
    await label(w, "Urgente");
    expect(
      await createLabelAction(
        IDLE,
        form({ projectId: w.project.id, name: "URGENTE", color: "INFO" }),
      ),
    ).toMatchObject({
      status: "error",
      fieldErrors: {
        name: ["Já existe uma etiqueta com este nome neste projeto."],
      },
    });
    const invalid = await createLabelAction(
      IDLE,
      form({ projectId: w.project.id, name: "", color: "PINK" }),
    );
    expect(invalid).toMatchObject({ status: "error" });
    expect(
      Object.keys((invalid.status === "error" && invalid.fieldErrors) || {}),
    ).toEqual(["name", "color"]);

    await db.taskLabel.createMany({
      data: Array.from({ length: 99 }, (_, i) => ({
        organizationId: w.organizationId,
        projectId: w.project.id,
        name: `E${i}`,
        nameKey: `e${i}`,
        color: "NEUTRAL" as const,
        position: i + 1,
        createdById: w.manager.id,
      })),
    });
    expect(
      await createLabelAction(
        IDLE,
        form({ projectId: w.project.id, name: "Nova", color: "INFO" }),
      ),
    ).toMatchObject({
      status: "error",
      message: "O projeto chegou ao limite de 100 etiquetas.",
    });
  });

  it("Editar e Ver não configuram; sem acesso é inexistente; projeto arquivado é só leitura", async () => {
    const w = await world();
    const create = (projectId: string) =>
      createLabelAction(IDLE, form({ projectId, name: "X", color: "INFO" }));
    for (const user of [w.editor, w.viewer]) {
      actAs(user);
      expect(await create(w.project.id)).toMatchObject({
        status: "error",
        message: FORBIDDEN_MESSAGE,
      });
    }
    actAs(w.outsider);
    expect(await create(w.project.id)).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    await expect(listLabels(asActor(w.outsider), w.project.id)).rejects.toThrow(
      NOT_FOUND_MESSAGE,
    );
    actAs(w.manager);
    expect(await create(w.archived.id)).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
    expect(await db.taskLabel.count()).toBe(0);
  });

  it("AC-20: a segunda edição com a mesma versão e a ordem velha recebem o conflito", async () => {
    const w = await world();
    const a = await label(w, "A");
    const b = await label(w, "B");
    const edit = (name: string) =>
      updateLabelAction(
        IDLE,
        form({
          projectId: w.project.id,
          labelId: a.id,
          version: 1,
          name,
          color: "INFO",
        }),
      );
    expect((await edit("Da Gina")).status).toBe("success");
    actAs(w.admin);
    expect(await edit("Da Ada")).toMatchObject({
      status: "error",
      message: CONFLICT,
      conflict: { by: "Gina Gestora" },
    });
    expect(
      await reorderLabelsAction(
        IDLE,
        form({
          projectId: w.project.id,
          expected: `${b.id},${a.id}`,
          order: `${a.id},${b.id}`,
        }),
      ),
    ).toMatchObject({ status: "error", message: CONFLICT });
  });
});

describe("setTaskLabelsAction", () => {
  it("Editar aplica e remove etiquetas, sobe a versão e audita os nomes antes e depois", async () => {
    const w = await world();
    const a = await label(w, "Alfa");
    const b = await label(w, "Beta");
    actAs(w.editor);
    expect(
      await setTaskLabelsAction(
        IDLE,
        form({ taskId: w.task.id, version: 1, labelIds: `${b.id},${a.id}` }),
      ),
    ).toMatchObject({ status: "success", message: "Etiquetas salvas." });
    expect(await versionOf(w.task.id)).toBe(2);
    expect(
      await setTaskLabelsAction(
        IDLE,
        form({ taskId: w.task.id, version: 2, labelIds: b.id }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      (
        await db.taskLabelAssignment.findMany({ where: { taskId: w.task.id } })
      ).map((row) => row.labelId),
    ).toEqual([b.id]);
    const audits = await auditOf("task.labels");
    expect(audits.map(({ before, after }) => ({ before, after }))).toEqual([
      { before: { labels: [] }, after: { labels: ["Alfa", "Beta"] } },
      { before: { labels: ["Alfa", "Beta"] }, after: { labels: ["Beta"] } },
    ]);
    expect(audits[0].actorId).toBe(w.editor.id);
  });

  it("o mesmo conjunto não grava nem audita", async () => {
    const w = await world();
    const a = await label(w, "Alfa");
    await setTaskLabelsAction(
      IDLE,
      form({ taskId: w.task.id, version: 1, labelIds: a.id }),
    );
    expect(
      await setTaskLabelsAction(
        IDLE,
        form({ taskId: w.task.id, version: 2, labelIds: a.id }),
      ),
    ).toMatchObject({ status: "success" });
    expect(await versionOf(w.task.id)).toBe(2);
    expect(await auditOf("task.labels")).toHaveLength(1);
  });

  it("arquivada já aplicada fica; arquivada nova e de outro projeto são recusadas (D25, D35)", async () => {
    const w = await world();
    const a = await label(w, "Alfa");
    const b = await label(w, "Beta");
    const outside = await label(w, "Fora", w.other.id);
    await setTaskLabelsAction(
      IDLE,
      form({ taskId: w.task.id, version: 1, labelIds: a.id }),
    );
    for (const id of [a.id, b.id])
      await archiveLabelAction(
        IDLE,
        form({ projectId: w.project.id, labelId: id, version: 1 }),
      );
    for (const labelIds of [`${a.id},${b.id}`, `${a.id},${outside.id}`])
      expect(
        await setTaskLabelsAction(
          IDLE,
          form({ taskId: w.task.id, version: 2, labelIds }),
        ),
      ).toMatchObject({
        status: "error",
        fieldErrors: { labelIds: [expect.stringMatching(/etiquetas ativas/)] },
      });
    const c = await label(w, "Gama");
    expect(
      await setTaskLabelsAction(
        IDLE,
        form({ taskId: w.task.id, version: 2, labelIds: `${a.id},${c.id}` }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await db.taskLabelAssignment.count({ where: { taskId: w.task.id } }),
    ).toBe(2);
  });

  it("Ver, sem acesso, versão velha, tarefa arquivada e entrada inválida são recusados", async () => {
    const w = await world();
    const a = await label(w, "Alfa");
    const apply = (taskId: string, version: number, labelIds = a.id) =>
      setTaskLabelsAction(IDLE, form({ taskId, version, labelIds }));
    actAs(w.viewer);
    expect(await apply(w.task.id, 1)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect(await apply(w.task.id, 1)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
    actAs(w.editor);
    await db.task.update({
      where: { id: w.task.id },
      data: { version: 2 },
    });
    expect(await apply(w.task.id, 1)).toMatchObject({ message: CONFLICT });
    expect(await apply(w.task.id, 2, `${a.id},${a.id}`)).toMatchObject({
      status: "error",
      fieldErrors: { labelIds: ["Há itens repetidos."] },
    });
    const old = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    expect(await apply(old.id, 1)).toMatchObject({ message: TASK_ARCHIVED });
    expect(await db.taskLabelAssignment.count()).toBe(0);
  });
});

describe("campos do projeto", () => {
  it("cria campo com opções, edita o nome, reordena e desativa, com auditoria", async () => {
    const w = await world();
    const prioridade = await field(
      w,
      "Prioridade cliente",
      "SINGLE_SELECT",
      "Alta\nBaixa",
    );
    const nota = await field(w, "Nota", "TEXT");
    expect(prioridade.fieldOptions.map((o) => o.label)).toEqual([
      "Alta",
      "Baixa",
    ]);
    expect(
      await updateFieldAction(
        IDLE,
        form({
          projectId: w.project.id,
          fieldId: nota.id,
          version: 1,
          name: "Observação",
        }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await reorderFieldsAction(
        IDLE,
        form({
          projectId: w.project.id,
          expected: `${prioridade.id},${nota.id}`,
          order: `${nota.id},${prioridade.id}`,
        }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await setFieldActiveAction(
        IDLE,
        form({
          projectId: w.project.id,
          fieldId: prioridade.id,
          version: 1,
          active: "false",
        }),
      ),
    ).toMatchObject({ status: "success" });
    const fields = await listFields(asActor(w.viewer), w.project.id);
    expect(
      fields.map(({ name, type, active, options }) => ({
        name,
        type,
        active,
        options: options.map((o) => o.label),
      })),
    ).toEqual([
      { name: "Observação", type: "TEXT", active: true, options: [] },
      {
        name: "Prioridade cliente",
        type: "SINGLE_SELECT",
        active: false,
        options: ["Alta", "Baixa"],
      },
    ]);
    expect((await auditOf("customField.create"))[0]).toMatchObject({
      after: { name: "Prioridade cliente", options: ["Alta", "Baixa"] },
    });
    expect(await auditOf("customField.deactivate")).toHaveLength(1);
  });

  it("recusa opções em campo que não é de seleção, nome repetido, limite e quem não administra", async () => {
    const w = await world();
    await field(w, "Nota", "TEXT");
    expect(
      await createFieldAction(
        IDLE,
        form({
          projectId: w.project.id,
          name: "Valor",
          type: "NUMBER",
          options: "A",
        }),
      ),
    ).toMatchObject({
      fieldErrors: { options: ["Só campos de seleção têm opções."] },
    });
    expect(
      await createFieldAction(
        IDLE,
        form({ projectId: w.project.id, name: "NOTA", type: "DATE" }),
      ),
    ).toMatchObject({
      fieldErrors: {
        name: ["Já existe um campo com este nome neste projeto."],
      },
    });
    actAs(w.editor);
    expect(
      await createFieldAction(
        IDLE,
        form({ projectId: w.project.id, name: "X", type: "DATE" }),
      ),
    ).toMatchObject({ message: FORBIDDEN_MESSAGE });
    actAs(w.manager);
    await db.customField.createMany({
      data: Array.from({ length: 49 }, (_, i) => ({
        organizationId: w.organizationId,
        projectId: w.project.id,
        name: `C${i}`,
        nameKey: `c${i}`,
        type: "TEXT" as const,
        position: i + 1,
        createdById: w.manager.id,
      })),
    });
    expect(
      await createFieldAction(
        IDLE,
        form({ projectId: w.project.id, name: "Mais um", type: "DATE" }),
      ),
    ).toMatchObject({ message: "O projeto chegou ao limite de 50 campos." });
  });

  it("opções: adiciona, renomeia, arquiva, restaura e reordena; rótulo repetido e campo sem opções são recusados", async () => {
    const w = await world();
    const f = await field(w, "Fase", "MULTI_SELECT", "Um\nDois");
    const [um, dois] = f.fieldOptions;
    const base = { projectId: w.project.id, fieldId: f.id };
    expect(
      await addOptionAction(IDLE, form({ ...base, label: "Três" })),
    ).toMatchObject({ status: "success", message: "Opção criada." });
    expect(
      await addOptionAction(IDLE, form({ ...base, label: "um" })),
    ).toMatchObject({ fieldErrors: { label: [expect.any(String)] } });
    expect(
      await updateOptionAction(
        IDLE,
        form({ ...base, optionId: um.id, version: 1, label: "Primeiro" }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await updateOptionAction(
        IDLE,
        form({ ...base, optionId: um.id, version: 1, label: "Outro" }),
      ),
    ).toMatchObject({ message: CONFLICT });
    expect(
      await archiveOptionAction(
        IDLE,
        form({ ...base, optionId: dois.id, version: 1 }),
      ),
    ).toMatchObject({ status: "success" });
    const tres = await db.customFieldOption.findFirstOrThrow({
      where: { fieldId: f.id, label: "Três" },
    });
    expect(
      await reorderOptionsAction(
        IDLE,
        form({
          ...base,
          expected: `${um.id},${dois.id},${tres.id}`,
          order: `${tres.id},${um.id},${dois.id}`,
        }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await restoreOptionAction(
        IDLE,
        form({ ...base, optionId: dois.id, version: 2 }),
      ),
    ).toMatchObject({ status: "success" });
    const [listed] = await listFields(asActor(w.manager), w.project.id);
    expect(listed.options.map((o) => [o.label, o.archived])).toEqual([
      ["Três", false],
      ["Primeiro", false],
      ["Dois", false],
    ]);
    const nota = await field(w, "Nota", "TEXT");
    expect(
      await addOptionAction(
        IDLE,
        form({ projectId: w.project.id, fieldId: nota.id, label: "A" }),
      ),
    ).toMatchObject({ message: "Só campos de seleção têm opções." });
    expect(
      await addOptionAction(
        IDLE,
        form({ projectId: w.other.id, fieldId: f.id, label: "A" }),
      ),
    ).toMatchObject({ message: NOT_FOUND_MESSAGE });
  });

  it("AC-20: editar o campo com versão velha recebe o conflito", async () => {
    const w = await world();
    const f = await field(w, "Nota", "TEXT");
    const rename = (name: string) =>
      updateFieldAction(
        IDLE,
        form({ projectId: w.project.id, fieldId: f.id, version: 1, name }),
      );
    expect((await rename("A")).status).toBe("success");
    expect(await rename("B")).toMatchObject({
      message: CONFLICT,
      conflict: { by: "Gina Gestora" },
    });
  });
});

describe("setTaskFieldValueAction", () => {
  it("grava cada tipo, sobe a versão e audita com o nome do campo e o rótulo do momento", async () => {
    const w = await world();
    const texto = await field(w, "Texto", "TEXT");
    const numero = await field(w, "Número", "NUMBER");
    const data = await field(w, "Data", "DATE");
    const caixa = await field(w, "Caixa", "CHECKBOX");
    const unica = await field(w, "Única", "SINGLE_SELECT", "A\nB");
    const multi = await field(w, "Múltipla", "MULTI_SELECT", "X\nY\nZ");
    actAs(w.editor);
    const [x, y, z] = multi.fieldOptions;
    for (const [fieldId, value] of [
      [texto.id, " Olá "],
      [numero.id, "1250,75"],
      [data.id, "2026-12-24"],
      [caixa.id, "true"],
      [unica.id, unica.fieldOptions[1].id],
      [multi.id, `${z.id},${x.id}`],
    ])
      expect(await setValue(w, fieldId, value)).toMatchObject({
        status: "success",
        message: "Campo salvo.",
      });
    expect(await versionOf(w.task.id)).toBe(7);
    expect((await valueOf(w.task.id, texto.id))?.textValue).toBe("Olá");
    expect((await valueOf(w.task.id, numero.id))?.numberValue?.toString()).toBe(
      "1250.75",
    );
    expect((await valueOf(w.task.id, data.id))?.dateValue?.toISOString()).toBe(
      "2026-12-24T00:00:00.000Z",
    );
    expect((await valueOf(w.task.id, caixa.id))?.booleanValue).toBe(true);
    expect((await valueOf(w.task.id, multi.id))?.optionIds).toEqual([
      x.id,
      z.id,
    ]);
    // A mesma escolha em outra ordem não é mudança.
    expect(await setValue(w, multi.id, `${x.id},${z.id}`)).toMatchObject({
      status: "success",
    });
    expect(await versionOf(w.task.id)).toBe(7);
    expect(await setValue(w, multi.id, `${y.id}`)).toMatchObject({
      status: "success",
    });
    const audits = await auditOf("task.fieldValue");
    expect(audits).toHaveLength(7);
    expect(audits.at(-1)).toMatchObject({
      actorId: w.editor.id,
      before: { fieldName: "Múltipla", type: "MULTI_SELECT", value: "X, Z" },
      after: { fieldName: "Múltipla", value: "Y" },
    });
    expect(audits[1]).toMatchObject({
      before: { value: null },
      after: { fieldName: "Número", value: "1250.75" },
    });
  });

  it("vazio apaga o valor; sem mudança não grava nem audita", async () => {
    const w = await world();
    const nota = await field(w, "Nota", "TEXT");
    await setValue(w, nota.id, "Algo");
    await setValue(w, nota.id, "Algo");
    expect(await auditOf("task.fieldValue")).toHaveLength(1);
    expect(await setValue(w, nota.id, "  ")).toMatchObject({
      status: "success",
    });
    expect(await valueOf(w.task.id, nota.id)).toBeNull();
    expect((await auditOf("task.fieldValue")).at(-1)?.after).toMatchObject({
      value: null,
    });
    expect(await setValue(w, nota.id, "")).toMatchObject({ status: "success" });
    expect(await auditOf("task.fieldValue")).toHaveLength(2);
  });

  it("recusa tipo errado, opção de outro campo, opção arquivada nova, campo inativo e campo de outro projeto", async () => {
    const w = await world();
    const numero = await field(w, "Número", "NUMBER");
    const unica = await field(w, "Única", "SINGLE_SELECT", "A\nB");
    const outra = await field(w, "Outra", "SINGLE_SELECT", "Z");
    const fora = await field(w, "Fora", "TEXT", "", w.other.id);
    actAs(w.manager);
    const [a, b] = unica.fieldOptions;
    await archiveOptionAction(
      IDLE,
      form({
        projectId: w.project.id,
        fieldId: unica.id,
        optionId: b.id,
        version: 1,
      }),
    );
    expect(await setValue(w, numero.id, "abc")).toMatchObject({
      fieldErrors: { value: [expect.stringMatching(/número/)] },
    });
    expect(await setValue(w, unica.id, outra.fieldOptions[0].id)).toMatchObject(
      { fieldErrors: { value: ["Escolha uma opção da lista."] } },
    );
    expect(await setValue(w, unica.id, b.id)).toMatchObject({
      fieldErrors: { value: ["Escolha uma opção da lista."] },
    });
    expect(await setValue(w, fora.id, "x")).toMatchObject({
      fieldErrors: { value: ["Este campo não está disponível nesta tarefa."] },
    });
    await setFieldActiveAction(
      IDLE,
      form({
        projectId: w.project.id,
        fieldId: numero.id,
        version: 1,
        active: "false",
      }),
    );
    expect(await setValue(w, numero.id, "1")).toMatchObject({
      fieldErrors: { value: ["Este campo está desativado."] },
    });
    expect(await setValue(w, unica.id, a.id)).toMatchObject({
      status: "success",
    });
    expect(await db.taskFieldValue.count()).toBe(1);
  });

  it("Ver, sem acesso, versão velha e entrada inválida são recusados", async () => {
    const w = await world();
    const nota = await field(w, "Nota", "TEXT");
    actAs(w.viewer);
    expect(await setValue(w, nota.id, "x")).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect(await setValue(w, nota.id, "x")).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
    actAs(w.editor);
    expect(
      await setTaskFieldValueAction(
        IDLE,
        form({ taskId: w.task.id, version: 9, fieldId: nota.id, value: "x" }),
      ),
    ).toMatchObject({ message: CONFLICT });
    expect(
      await setTaskFieldValueAction(
        IDLE,
        form({ taskId: w.task.id, version: 1, fieldId: "", value: "x" }),
      ),
    ).toMatchObject({
      status: "error",
      fieldErrors: { fieldId: expect.any(Array) },
    });
    expect(await db.taskFieldValue.count()).toBe(0);
  });
});

describe("AC-21", () => {
  it("arquivar opção e desativar campo mantêm valores e a linha do tempo anterior", async () => {
    const w = await world();
    const fase = await field(w, "Fase", "SINGLE_SELECT", "Início\nFim");
    const [inicio] = fase.fieldOptions;
    await setValue(w, fase.id, inicio.id);
    const before = await getTaskTimeline(asActor(w.manager), w.task.id);
    await archiveOptionAction(
      IDLE,
      form({
        projectId: w.project.id,
        fieldId: fase.id,
        optionId: inicio.id,
        version: 1,
      }),
    );
    await setFieldActiveAction(
      IDLE,
      form({
        projectId: w.project.id,
        fieldId: fase.id,
        version: 1,
        active: "false",
      }),
    );
    expect((await valueOf(w.task.id, fase.id))?.optionIds).toEqual([inicio.id]);
    expect(await getTaskTimeline(asActor(w.manager), w.task.id)).toEqual(
      before,
    );
    // Reativar devolve o campo com o valor; a opção arquivada já gravada pode ficar.
    await setFieldActiveAction(
      IDLE,
      form({
        projectId: w.project.id,
        fieldId: fase.id,
        version: 2,
        active: "true",
      }),
    );
    expect(await setValue(w, fase.id, inicio.id)).toMatchObject({
      status: "success",
    });
    expect(await auditOf("task.fieldValue")).toHaveLength(1);
  });

  it("copiar campos de outro projeto cria a definição sem valores nem histórico, com sufixo no nome repetido", async () => {
    const w = await world();
    const fase = await field(
      w,
      "Fase",
      "MULTI_SELECT",
      "Um\nDois\nTrês",
      w.other.id,
    );
    await field(w, "Inativo", "TEXT", "", w.other.id);
    const inativo = await db.customField.findFirstOrThrow({
      where: { projectId: w.other.id, name: "Inativo" },
    });
    await setFieldActiveAction(
      IDLE,
      form({
        projectId: w.other.id,
        fieldId: inativo.id,
        version: 1,
        active: "false",
      }),
    );
    await archiveOptionAction(
      IDLE,
      form({
        projectId: w.other.id,
        fieldId: fase.id,
        optionId: fase.fieldOptions[1].id,
        version: 1,
      }),
    );
    const otherTask = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });
    await setTaskFieldValueAction(
      IDLE,
      form({
        taskId: otherTask.id,
        version: 1,
        fieldId: fase.id,
        value: fase.fieldOptions[0].id,
      }),
    );
    await field(w, "fase", "TEXT");

    const copyable = await listCopyableFields(asActor(w.manager), w.project.id);
    expect(copyable).toEqual([
      {
        id: w.other.id,
        name: "Beta",
        fields: [
          {
            id: fase.id,
            name: "Fase",
            type: "MULTI_SELECT",
            options: ["Um", "Três"],
          },
        ],
      },
    ]);
    expect(
      await copyFieldsAction(
        IDLE,
        form({
          projectId: w.project.id,
          sourceProjectId: w.other.id,
          fieldIds: fase.id,
        }),
      ),
    ).toMatchObject({ status: "success", message: "1 campo copiado." });
    const copy = await db.customField.findFirstOrThrow({
      where: { projectId: w.project.id, name: "Fase (2)" },
      include: { fieldOptions: { orderBy: { position: "asc" } } },
    });
    expect(copy.type).toBe("MULTI_SELECT");
    expect(copy.fieldOptions.map((o) => o.label)).toEqual(["Um", "Três"]);
    expect(copy.fieldOptions.map((o) => o.id)).not.toContain(
      fase.fieldOptions[0].id,
    );
    expect(await db.taskFieldValue.count({ where: { fieldId: copy.id } })).toBe(
      0,
    );
    const history = await db.auditLog.findMany({
      where: { entityId: copy.id },
    });
    expect(history.map((log) => log.action)).toEqual(["customField.copy"]);
    expect(history[0].after).toMatchObject({
      copiedFrom: {
        projectId: w.other.id,
        projectName: "Beta",
        fieldId: fase.id,
      },
    });
    // Campo inativo da origem não é copiável.
    expect(
      await copyFieldsAction(
        IDLE,
        form({
          projectId: w.project.id,
          sourceProjectId: w.other.id,
          fieldIds: inativo.id,
        }),
      ),
    ).toMatchObject({ fieldErrors: { fieldIds: [expect.any(String)] } });
  });

  it("copiar exige Administrar no destino e na origem; origem sem acesso é inexistente", async () => {
    const w = await world();
    const fase = await field(w, "Fase", "TEXT", "", w.other.id);
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.other.id,
      createdById: w.manager.id,
      userId: w.editor.id,
      level: "EDIT",
    });
    const copy = (projectId: string, sourceProjectId: string) =>
      copyFieldsAction(
        IDLE,
        form({ projectId, sourceProjectId, fieldIds: fase.id }),
      );
    // Edu administra um projeto próprio, mas só edita a origem.
    const own = await createProject({
      organizationId: w.organizationId,
      spaceId: w.project.spaceId,
      managerId: w.editor.id,
    });
    actAs(w.editor);
    expect(await copy(own.id, w.other.id)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    expect(await listCopyableFields(asActor(w.editor), own.id)).toEqual([]);
    expect(await copy(w.project.id, w.other.id)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    const outsiderOwn = await createProject({
      organizationId: w.organizationId,
      spaceId: w.project.spaceId,
      managerId: w.outsider.id,
    });
    expect(await copy(outsiderOwn.id, w.other.id)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
    expect(await db.customField.count({ where: { name: "Fase" } })).toBe(1);
  });
});

describe("leituras: lista e detalhe", () => {
  it("lista mostra as etiquetas das linhas e filtra por etiqueta (qualquer) e por campo; arquivados e inativos não filtram", async () => {
    const w = await world();
    const a = await label(w, "Alfa");
    const b = await label(w, "Beta");
    const fase = await field(w, "Fase", "MULTI_SELECT", "Um\nDois");
    const ok = await field(w, "Aprovado", "CHECKBOX");
    const [um, dois] = fase.fieldOptions;
    const t2 = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const t3 = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    await setTaskLabelsAction(
      IDLE,
      form({ taskId: w.task.id, version: 1, labelIds: `${b.id},${a.id}` }),
    );
    await setTaskLabelsAction(
      IDLE,
      form({ taskId: t2.id, version: 1, labelIds: b.id }),
    );
    await setTaskFieldValueAction(
      IDLE,
      form({
        taskId: t2.id,
        version: 2,
        fieldId: fase.id,
        value: `${um.id},${dois.id}`,
      }),
    );
    await setTaskFieldValueAction(
      IDLE,
      form({ taskId: t3.id, version: 1, fieldId: ok.id, value: "true" }),
    );
    const numbers = async (params: Record<string, unknown>) =>
      (
        await listTasks(
          asActor(w.viewer),
          w.project.id,
          parseTaskListFilters(params),
        )
      ).groups
        .flatMap((group) => group.rows)
        .map((row) => row.number)
        .sort((x, y) => x - y);

    const all = await listTasks(
      asActor(w.viewer),
      w.project.id,
      parseTaskListFilters({}),
    );
    const first = all.groups[0].rows.find((row) => row.id === w.task.id);
    expect(first?.labels.map((chip) => chip.name)).toEqual(["Alfa", "Beta"]);
    expect(all.labels.map((chip) => chip.name)).toEqual(["Alfa", "Beta"]);
    expect(all.filterFields.map((f) => [f.name, f.options.length])).toEqual([
      ["Fase", 2],
      ["Aprovado", 0],
    ]);

    expect(await numbers({ etiqueta: a.id })).toEqual([w.task.number]);
    expect(await numbers({ etiqueta: [a.id, b.id] })).toEqual([
      w.task.number,
      t2.number,
    ]);
    expect(await numbers({ [`campo.${fase.id}`]: dois.id })).toEqual([
      t2.number,
    ]);
    expect(await numbers({ [`campo.${ok.id}`]: "true" })).toEqual([t3.number]);
    expect(
      await numbers({ etiqueta: b.id, [`campo.${fase.id}`]: um.id }),
    ).toEqual([t2.number]);

    // Etiqueta arquivada e campo inativo saem dos filtros (o filtro é ignorado).
    await archiveLabelAction(
      IDLE,
      form({ projectId: w.project.id, labelId: a.id, version: 1 }),
    );
    await setFieldActiveAction(
      IDLE,
      form({
        projectId: w.project.id,
        fieldId: ok.id,
        version: 1,
        active: "false",
      }),
    );
    expect(await numbers({ etiqueta: a.id })).toHaveLength(3);
    expect(await numbers({ [`campo.${ok.id}`]: "true" })).toHaveLength(3);
    const after = await listTasks(
      asActor(w.viewer),
      w.project.id,
      parseTaskListFilters({}),
    );
    expect(after.labels.map((chip) => chip.name)).toEqual(["Beta"]);
    expect(after.filterFields.map((f) => f.name)).toEqual(["Fase"]);
  });

  it("detalhe traz etiquetas, campos ativos e inativos com valor, opção arquivada em uso e as permissões", async () => {
    const w = await world();
    const a = await label(w, "Alfa");
    await label(w, "Beta");
    const fase = await field(w, "Fase", "SINGLE_SELECT", "Um\nDois");
    await field(w, "Nota", "TEXT");
    const velho = await field(w, "Velho", "NUMBER");
    const vazio = await field(w, "Vazio", "DATE");
    const [um] = fase.fieldOptions;
    await setTaskLabelsAction(
      IDLE,
      form({ taskId: w.task.id, version: 1, labelIds: a.id }),
    );
    await setValue(w, fase.id, um.id);
    await setValue(w, velho.id, "42");
    await archiveLabelAction(
      IDLE,
      form({ projectId: w.project.id, labelId: a.id, version: 1 }),
    );
    await archiveOptionAction(
      IDLE,
      form({
        projectId: w.project.id,
        fieldId: fase.id,
        optionId: um.id,
        version: 1,
      }),
    );
    for (const id of [velho.id, vazio.id])
      await setFieldActiveAction(
        IDLE,
        form({
          projectId: w.project.id,
          fieldId: id,
          version: 1,
          active: "false",
        }),
      );

    const detail = await getTaskDetail(
      asActor(w.editor),
      w.project.id,
      w.task.number,
    );
    expect(detail.labels).toEqual([
      { id: a.id, name: "Alfa", color: "INFO", archived: true },
    ]);
    expect(detail.labelOptions.map((l) => [l.name, l.archived])).toEqual([
      ["Beta", false],
      ["Alfa", true],
    ]);
    expect(
      detail.fields.map(({ name, active, value, options }) => ({
        name,
        active,
        value,
        options: options.map((o) => [o.label, o.archived]),
      })),
    ).toEqual([
      {
        name: "Fase",
        active: true,
        value: { optionIds: [um.id] },
        options: [
          ["Um", true],
          ["Dois", false],
        ],
      },
      { name: "Nota", active: true, value: null, options: [] },
      {
        name: "Velho",
        active: false,
        value: { numberValue: "42" },
        options: [],
      },
    ]);
    expect(detail.can).toMatchObject({ labels: true, fields: true });

    const viewed = await getTaskDetail(
      asActor(w.viewer),
      w.project.id,
      w.task.number,
    );
    expect(viewed.can).toMatchObject({ labels: false, fields: false });
    expect(viewed.labelOptions).toEqual([]);
    expect(viewed.labels).toHaveLength(1);
  });
});

describe("matriz das actions de configuração (válida, inválida, sem permissão, arquivado)", () => {
  /** Etiqueta ativa e arquivada, campo de seleção com opção ativa e arquivada e outro campo. */
  async function configured(w: World) {
    const la = await label(w, "Ativa");
    const created = await label(w, "Velha");
    actAs(w.manager);
    expect(
      await archiveLabelAction(
        IDLE,
        form({ projectId: w.project.id, labelId: created.id, version: 1 }),
      ),
    ).toMatchObject({ status: "success" });
    const f = await field(w, "Fase", "SINGLE_SELECT", "A\nB");
    const g = await field(w, "Nota", "TEXT");
    expect(
      await archiveOptionAction(
        IDLE,
        form({
          projectId: w.project.id,
          fieldId: f.id,
          optionId: f.fieldOptions[1].id,
          version: 1,
        }),
      ),
    ).toMatchObject({ status: "success" });
    const lb = await db.taskLabel.findUniqueOrThrow({
      where: { id: created.id },
    });
    const [o1, o2] = await db.customFieldOption.findMany({
      where: { fieldId: f.id },
      orderBy: { position: "asc" },
    });
    return { la, lb, f, g, o1, o2 };
  }

  /** As mesmas peças gravadas direto num projeto arquivado (a tela não deixa criá-las lá). */
  async function configuredArchived(w: World) {
    const base = {
      organizationId: w.organizationId,
      projectId: w.archived.id,
      createdById: w.manager.id,
    };
    const la = await db.taskLabel.create({
      data: {
        ...base,
        name: "Ativa",
        nameKey: "ativa",
        color: "INFO",
        position: 1,
      },
    });
    const lb = await db.taskLabel.create({
      data: {
        ...base,
        name: "Velha",
        nameKey: "velha",
        color: "INFO",
        position: 2,
        archivedAt: new Date(),
      },
    });
    const f = await db.customField.create({
      data: {
        ...base,
        name: "Fase",
        nameKey: "fase",
        type: "SINGLE_SELECT",
        position: 1,
      },
    });
    const g = await db.customField.create({
      data: {
        ...base,
        name: "Nota",
        nameKey: "nota",
        type: "TEXT",
        position: 2,
      },
    });
    const option = (text: string, position: number, archived = false) =>
      db.customFieldOption.create({
        data: {
          organizationId: w.organizationId,
          fieldId: f.id,
          label: text,
          labelKey: text.toLowerCase(),
          position,
          archivedAt: archived ? new Date() : null,
        },
      });
    return {
      la,
      lb,
      f,
      g,
      o1: await option("A", 1),
      o2: await option("B", 2, true),
    };
  }

  type Pieces = Awaited<ReturnType<typeof configuredArchived>>;
  type Call = (projectId: string, p: Pieces) => Promise<unknown>;
  const ACTIONS: [string, Call][] = [
    [
      "updateLabel",
      (projectId, p) =>
        updateLabelAction(
          IDLE,
          form({
            projectId,
            labelId: p.la.id,
            version: p.la.version,
            name: "Nova",
            color: "DANGER",
          }),
        ),
    ],
    [
      "archiveLabel",
      (projectId, p) =>
        archiveLabelAction(
          IDLE,
          form({ projectId, labelId: p.la.id, version: p.la.version }),
        ),
    ],
    [
      "restoreLabel",
      (projectId, p) =>
        restoreLabelAction(
          IDLE,
          form({ projectId, labelId: p.lb.id, version: p.lb.version }),
        ),
    ],
    [
      "reorderLabels",
      (projectId, p) =>
        reorderLabelsAction(
          IDLE,
          form({
            projectId,
            expected: `${p.la.id},${p.lb.id}`,
            order: `${p.lb.id},${p.la.id}`,
          }),
        ),
    ],
    [
      "updateField",
      (projectId, p) =>
        updateFieldAction(
          IDLE,
          form({
            projectId,
            fieldId: p.f.id,
            version: p.f.version,
            name: "Etapa",
          }),
        ),
    ],
    [
      "setFieldActive",
      (projectId, p) =>
        setFieldActiveAction(
          IDLE,
          form({
            projectId,
            fieldId: p.f.id,
            version: p.f.version,
            active: "false",
          }),
        ),
    ],
    [
      "reorderFields",
      (projectId, p) =>
        reorderFieldsAction(
          IDLE,
          form({
            projectId,
            expected: `${p.f.id},${p.g.id}`,
            order: `${p.g.id},${p.f.id}`,
          }),
        ),
    ],
    [
      "addOption",
      (projectId, p) =>
        addOptionAction(IDLE, form({ projectId, fieldId: p.f.id, label: "C" })),
    ],
    [
      "updateOption",
      (projectId, p) =>
        updateOptionAction(
          IDLE,
          form({
            projectId,
            fieldId: p.f.id,
            optionId: p.o1.id,
            version: p.o1.version,
            label: "A2",
          }),
        ),
    ],
    [
      "archiveOption",
      (projectId, p) =>
        archiveOptionAction(
          IDLE,
          form({
            projectId,
            fieldId: p.f.id,
            optionId: p.o1.id,
            version: p.o1.version,
          }),
        ),
    ],
    [
      "restoreOption",
      (projectId, p) =>
        restoreOptionAction(
          IDLE,
          form({
            projectId,
            fieldId: p.f.id,
            optionId: p.o2.id,
            version: p.o2.version,
          }),
        ),
    ],
    [
      "reorderOptions",
      (projectId, p) =>
        reorderOptionsAction(
          IDLE,
          form({
            projectId,
            fieldId: p.f.id,
            expected: `${p.o1.id},${p.o2.id}`,
            order: `${p.o2.id},${p.o1.id}`,
          }),
        ),
    ],
  ];

  /** Tudo o que as actions poderiam mudar, para provar que as recusas não gravam nada. */
  const snapshot = async () =>
    JSON.stringify([
      await db.taskLabel.findMany({ orderBy: { id: "asc" } }),
      await db.customField.findMany({ orderBy: { id: "asc" } }),
      await db.customFieldOption.findMany({ orderBy: { id: "asc" } }),
    ]);

  it("Editar e Ver recebem sem permissão; sem acesso, inexistente; entrada inválida volta com os campos; nada é gravado", async () => {
    const w = await world();
    const p = await configured(w);
    const before = await snapshot();
    vi.mocked(revalidatePath).mockClear();
    for (const [name, call] of ACTIONS) {
      for (const user of [w.editor, w.viewer]) {
        actAs(user);
        expect(
          await call(w.project.id, p),
          `${name} (${user.name})`,
        ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
      }
      actAs(w.outsider);
      expect(await call(w.project.id, p), `${name} (sem acesso)`).toMatchObject(
        { status: "error", message: NOT_FOUND_MESSAGE },
      );
      actAs(w.manager);
      expect(await call("", p), `${name} (inválida)`).toMatchObject({
        status: "error",
        message: "Revise os campos destacados.",
        fieldErrors: { projectId: [expect.any(String)] },
      });
    }
    expect(await snapshot()).toBe(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("projeto arquivado é só leitura em toda action de configuração", async () => {
    const w = await world();
    const p = await configuredArchived(w);
    const before = await snapshot();
    actAs(w.manager);
    for (const [name, call] of ACTIONS)
      expect(await call(w.archived.id, p), name).toMatchObject({
        status: "error",
        message: PROJECT_ARCHIVED,
      });
    expect(await snapshot()).toBe(before);
  });

  it("com quem administra, cada action da matriz grava (entrada válida)", async () => {
    for (const [name, call] of ACTIONS) {
      const w = await world();
      const p = await configured(w);
      actAs(w.manager);
      expect(await call(w.project.id, p), name).toMatchObject({
        status: "success",
      });
    }
  });

  it("addOption recusa a 101ª opção (D26)", async () => {
    const w = await world();
    const f = await field(w, "Fase", "SINGLE_SELECT");
    await db.customFieldOption.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        organizationId: w.organizationId,
        fieldId: f.id,
        label: `O${i}`,
        labelKey: `o${i}`,
        position: i + 1,
      })),
    });
    expect(
      await addOptionAction(
        IDLE,
        form({ projectId: w.project.id, fieldId: f.id, label: "Mais uma" }),
      ),
    ).toMatchObject({
      status: "error",
      message: "O campo chegou ao limite de 100 opções.",
    });
    expect(await db.customFieldOption.count({ where: { fieldId: f.id } })).toBe(
      100,
    );
  });

  it("copyFieldsAction: nenhum campo, mais de 50 e o próprio projeto são entrada inválida", async () => {
    const w = await world();
    const ids = (n: number) =>
      Array.from(
        { length: n },
        (_, i) => `c${String(i).padStart(24, "0")}`,
      ).join(",");
    const copy = (values: Record<string, string>) =>
      copyFieldsAction(
        IDLE,
        form({
          projectId: w.project.id,
          sourceProjectId: w.other.id,
          ...values,
        }),
      );
    expect(await copy({ fieldIds: "" })).toMatchObject({
      status: "error",
      fieldErrors: { fieldIds: ["Escolha ao menos um campo."] },
    });
    expect(await copy({ fieldIds: ids(51) })).toMatchObject({
      status: "error",
      fieldErrors: { fieldIds: ["Escolha no máximo 50 campos."] },
    });
    expect(
      await copy({ sourceProjectId: w.project.id, fieldIds: ids(1) }),
    ).toMatchObject({
      status: "error",
      fieldErrors: { sourceProjectId: ["Escolha outro projeto."] },
    });
    expect(await db.customField.count()).toBe(0);
  });

  it("etiquetas e valores de tarefa em projeto arquivado são só leitura", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.archived.id,
      createdById: w.manager.id,
    });
    const f = await db.customField.create({
      data: {
        organizationId: w.organizationId,
        projectId: w.archived.id,
        createdById: w.manager.id,
        name: "Nota",
        nameKey: "nota",
        type: "TEXT",
        position: 1,
      },
    });
    actAs(w.manager);
    expect(
      await setTaskLabelsAction(
        IDLE,
        form({ taskId: task.id, version: task.version, labelIds: "" }),
      ),
    ).toMatchObject({ status: "error", message: PROJECT_ARCHIVED });
    expect(
      await setTaskFieldValueAction(
        IDLE,
        form({
          taskId: task.id,
          version: task.version,
          fieldId: f.id,
          value: "x",
        }),
      ),
    ).toMatchObject({ status: "error", message: PROJECT_ARCHIVED });
    expect(await versionOf(task.id)).toBe(task.version);
  });
});

describe("seleção múltipla e reordenação das opções", () => {
  it("reenviar a mesma escolha depois de reordenar as opções não grava nem audita (D27)", async () => {
    const w = await world();
    const f = await field(w, "Regiões", "MULTI_SELECT", "Norte\nSul\nLeste");
    const [norte, sul, leste] = f.fieldOptions;
    expect(await setValue(w, f.id, `${norte.id},${sul.id}`)).toMatchObject({
      status: "success",
    });
    expect(
      await reorderOptionsAction(
        IDLE,
        form({
          projectId: w.project.id,
          fieldId: f.id,
          expected: [norte, sul, leste].map((o) => o.id).join(","),
          order: [sul, norte, leste].map((o) => o.id).join(","),
        }),
      ),
    ).toMatchObject({ status: "success" });
    const version = await versionOf(w.task.id);
    const audits = (await auditOf("task.fieldValue")).length;
    expect(await setValue(w, f.id, `${sul.id},${norte.id}`)).toMatchObject({
      status: "success",
    });
    expect(await versionOf(w.task.id)).toBe(version);
    expect(await auditOf("task.fieldValue")).toHaveLength(audits);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { listTasks } from "@/server/tasks/queries";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import {
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createUser,
  shareWith,
} from "./helpers/fixtures";

type TestTask = Awaited<ReturnType<typeof createTask>>;

async function world() {
  const org = await createOrganization();
  const manager = await createUser({
    organizationId: org.id,
    role: "MEMBER",
    name: "Gina Gestora",
  });
  const space = await createSpace({
    organizationId: org.id,
    createdById: manager.id,
  });
  const project = await createProject({
    organizationId: org.id,
    spaceId: space.id,
    managerId: manager.id,
  });
  const current: CurrentUser = {
    ...manager,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
  const actor = {
    id: manager.id,
    role: manager.role,
    status: manager.status,
    organizationId: manager.organizationId,
  };
  const base = { organizationId: org.id, projectId: project.id };
  const field = (
    name: string,
    type: "TEXT" | "NUMBER" | "DATE" | "SINGLE_SELECT" | "MULTI_SELECT",
    extra: { position: number; active?: boolean },
  ) =>
    db.customField.create({
      data: {
        ...base,
        name,
        nameKey: name.toLowerCase(),
        type,
        position: extra.position,
        active: extra.active ?? true,
        createdById: manager.id,
      },
    });
  const option = (
    fieldId: string,
    label: string,
    position: number,
    archived = false,
  ) =>
    db.customFieldOption.create({
      data: {
        organizationId: org.id,
        fieldId,
        label,
        labelKey: label.toLowerCase(),
        position,
        archivedAt: archived ? new Date() : null,
      },
    });
  const task = (options: Partial<Parameters<typeof createTask>[0]> = {}) =>
    createTask({ projectId: project.id, createdById: manager.id, ...options });
  const value = (
    task: TestTask,
    fieldId: string,
    data: {
      textValue?: string;
      numberValue?: string;
      dateValue?: Date;
      booleanValue?: boolean;
      optionIds?: string[];
    },
  ) =>
    db.taskFieldValue.create({
      data: {
        organizationId: org.id,
        taskId: task.id,
        fieldId,
        updatedById: manager.id,
        ...data,
      },
    });
  const list = (filters: Record<string, string> = {}) =>
    listTasks(actor, project.id, parseTaskListFilters(filters));
  return { actor, project, org, field, option, task, value, list };
}

let w: Awaited<ReturnType<typeof world>>;

beforeEach(async () => {
  w = await world();
});

describe("colunas de campos da lista (R3)", () => {
  it("uma coluna por campo ativo, na ordem da posição, com as opções", async () => {
    const nota = await w.field("Nota", "TEXT", { position: 2 });
    const fase = await w.field("Fase", "SINGLE_SELECT", { position: 0 });
    await w.field("Velho", "NUMBER", { position: 1, active: false });
    await w.option(fase.id, "Projeto", 0);
    await w.option(fase.id, "Obra", 1);
    await w.option(fase.id, "Antiga", 2, true);
    await w.task();

    const { columns } = await w.list();

    expect(columns.map((column) => column.name)).toEqual(["Fase", "Nota"]);
    expect(columns[0]).toMatchObject({ id: fase.id, type: "SINGLE_SELECT" });
    expect(columns[0].options).toEqual([
      { id: expect.any(String), label: "Projeto", archived: false },
      { id: expect.any(String), label: "Obra", archived: false },
      { id: expect.any(String), label: "Antiga", archived: true },
    ]);
    expect(columns[1]).toMatchObject({ id: nota.id, options: [] });
  });

  it("sem campos ativos não há colunas nem somas", async () => {
    await w.task();
    const result = await w.list();
    expect(result.columns).toEqual([]);
    expect(Object.values(result.sums)).toEqual([{}]);
  });

  it("cada linha traz os valores dos campos ativos, nas tarefas e nas subtarefas", async () => {
    const nota = await w.field("Nota", "TEXT", { position: 0 });
    const horas = await w.field("Horas", "NUMBER", { position: 1 });
    const prazo = await w.field("Prazo", "DATE", { position: 2 });
    const fase = await w.field("Fase", "SINGLE_SELECT", { position: 3 });
    const tags = await w.field("Tags", "MULTI_SELECT", { position: 4 });
    const velho = await w.field("Velho", "TEXT", {
      position: 5,
      active: false,
    });
    const projeto = await w.option(fase.id, "Projeto", 0);
    const a = await w.option(tags.id, "A", 0);
    const b = await w.option(tags.id, "B", 1);
    const main = await w.task({ title: "Principal" });
    const sub = await w.task({ title: "Filha", parentId: main.id });
    await w.task({ title: "Vazia" });
    await w.value(main, nota.id, { textValue: "Revisar" });
    await w.value(main, horas.id, { numberValue: "12.5" });
    await w.value(main, prazo.id, { dateValue: new Date("2026-12-24") });
    await w.value(main, fase.id, { optionIds: [projeto.id] });
    await w.value(main, tags.id, { optionIds: [a.id, b.id] });
    await w.value(main, velho.id, { textValue: "escondido" });
    await w.value(sub, horas.id, { numberValue: "3" });

    const { groups } = await w.list();
    const rows = groups.flatMap((group) => group.rows);
    const byTitle = Object.fromEntries(rows.map((row) => [row.title, row]));

    expect(byTitle.Principal.values).toEqual({
      [nota.id]: { textValue: "Revisar" },
      [horas.id]: { numberValue: "12.5" },
      [prazo.id]: { dateValue: "2026-12-24" },
      [fase.id]: { optionIds: [projeto.id] },
      [tags.id]: { optionIds: [a.id, b.id] },
    });
    expect(byTitle.Principal.subtasks[0].values).toEqual({
      [horas.id]: { numberValue: "3" },
    });
    expect(byTitle.Vazia.values).toEqual({});
  });
});

describe("soma por grupo (R3)", () => {
  const sumsOf = async (filters: Record<string, string> = {}) => {
    const result = await w.list(filters);
    return Object.fromEntries(
      result.groups.map((group) => [group.label, result.sums[group.key]]),
    );
  };

  it("soma a tarefa e todas as subtarefas, com Decimal exato, só nas colunas de número", async () => {
    const horas = await w.field("Horas", "NUMBER", { position: 0 });
    const custo = await w.field("Custo", "NUMBER", { position: 1 });
    await w.field("Nota", "TEXT", { position: 2 });
    const main = await w.task({ title: "Principal" });
    const sub = await w.task({ title: "Filha", parentId: main.id });
    const neta = await w.task({ title: "Neta", parentId: sub.id });
    const other = await w.task({ title: "Outra" });
    await w.value(main, horas.id, { numberValue: "0.1" });
    await w.value(sub, horas.id, { numberValue: "0.2" });
    await w.value(neta, horas.id, { numberValue: "1250.75" });
    await w.value(other, horas.id, { numberValue: "-0.05" });
    await w.value(main, custo.id, { numberValue: "99999999999999.0001" });
    await w.value(other, custo.id, { numberValue: "0.0001" });

    expect(await sumsOf()).toEqual({
      Geral: { [horas.id]: "1251", [custo.id]: "99999999999999.0002" },
    });
  });

  it("grupo sem valores soma zero", async () => {
    const horas = await w.field("Horas", "NUMBER", { position: 0 });
    await w.task();
    expect(await sumsOf()).toEqual({ Geral: { [horas.id]: "0" } });
  });

  it("só entram as tarefas exibidas: o filtro e o arquivamento tiram da soma", async () => {
    const horas = await w.field("Horas", "NUMBER", { position: 0 });
    const kept = await w.task({ title: "Fica", dueDate: "2026-12-20" });
    const left = await w.task({ title: "Sai", dueDate: "2027-02-01" });
    const old = await w.task({ title: "Filha antiga", parentId: kept.id });
    await w.value(kept, horas.id, { numberValue: "5" });
    await w.value(left, horas.id, { numberValue: "7" });
    await w.value(old, horas.id, { numberValue: "11" });
    await db.task.update({
      where: { id: old.id },
      data: { archivedAt: new Date() },
    });

    expect(await sumsOf({ q: "Fica" })).toEqual({
      Geral: { [horas.id]: "5" },
    });
    expect(await sumsOf()).toEqual({ Geral: { [horas.id]: "12" } });
  });

  it("a soma vale por grupo, também agrupando por status", async () => {
    const horas = await w.field("Horas", "NUMBER", { position: 0 });
    const a = await w.task({ title: "A fazer 1" });
    const b = await w.task({ title: "Concluída", statusName: "Concluído" });
    await w.value(a, horas.id, { numberValue: "2" });
    await w.value(b, horas.id, { numberValue: "4.5" });

    expect(await sumsOf({ agrupar: "status" })).toEqual({
      "A fazer": { [horas.id]: "2" },
      Concluído: { [horas.id]: "4.5" },
    });
  });

  it("campo de número desativado não tem coluna nem soma", async () => {
    const horas = await w.field("Horas", "NUMBER", {
      position: 0,
      active: false,
    });
    const main = await w.task();
    await w.value(main, horas.id, { numberValue: "9" });
    const result = await w.list();
    expect(result.columns).toEqual([]);
    expect(Object.values(result.sums)).toEqual([{}]);
  });
});

describe("quem pode criar coluna (R4)", () => {
  const asActor = (user: Awaited<ReturnType<typeof createUser>>) => ({
    id: user.id,
    role: user.role,
    status: user.status,
    organizationId: user.organizationId,
  });
  const listAs = (user: Awaited<ReturnType<typeof createUser>>) =>
    listTasks(asActor(user), w.project.id, parseTaskListFilters({}));
  const member = async (level: "VIEW" | "EDIT" | "ADMIN") => {
    const user = await createUser({
      organizationId: w.org.id,
      role: "MEMBER",
      name: `Pessoa ${level}`,
    });
    await shareWith({
      organizationId: w.org.id,
      projectId: w.project.id,
      createdById: w.actor.id,
      userId: user.id,
      level,
    });
    return user;
  };

  it("só quem administra o projeto recebe a permissão (a mesma de Configurações)", async () => {
    expect((await w.list()).canConfigureFields).toBe(true);
    expect((await listAs(await member("ADMIN"))).canConfigureFields).toBe(true);
    expect((await listAs(await member("EDIT"))).canConfigureFields).toBe(false);
    expect((await listAs(await member("VIEW"))).canConfigureFields).toBe(false);
  });

  it("projeto arquivado não recebe a permissão", async () => {
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    expect((await w.list()).canConfigureFields).toBe(false);
  });
});

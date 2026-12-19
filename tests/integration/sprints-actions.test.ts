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
  createSprintAction,
  updateSprintAction,
} from "@/server/sprints/actions";
import { listSprints } from "@/server/sprints/queries";
import {
  createOrganization,
  createProject,
  createSpace,
  createSprint,
  createTask,
  createUser,
  openSprintTask,
  shareWith,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;
const CONFLICT =
  "Este registro foi alterado por outra pessoa enquanto você editava.";
const PROJECT_ARCHIVED = "Este projeto está arquivado. Restaure-o para editar.";
const NO_ACCESS = "Esta pessoa não tem acesso ao projeto.";
const SPRINT_CLOSED = "Esta sprint já foi encerrada ou cancelada.";
const NAME_TAKEN = "Já existe uma sprint com este nome no projeto.";
const PERIOD_INVALID = "O fim precisa ser depois do início.";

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

async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const user = (role: "MEMBER" | "GUEST", name: string) =>
    createUser({ organizationId, role, name });
  const manager = await user("MEMBER", "Gina Gestora");
  const editor = await user("MEMBER", "Edu Editor");
  const owner = await user("MEMBER", "Olga Responsável");
  const viewer = await user("MEMBER", "Vera Leitora");
  const guest = await user("GUEST", "Caio Convidado");
  const outsider = await user("MEMBER", "Otto Fora");
  const space = await createSpace({ organizationId, createdById: manager.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Alfa",
  });
  for (const [userId, level] of [
    [editor.id, "EDIT"],
    [owner.id, "EDIT"],
    [viewer.id, "VIEW"],
    [guest.id, "COMMENT"],
  ] as const)
    await shareWith({
      organizationId,
      projectId: project.id,
      createdById: manager.id,
      userId,
      level,
    });
  actAs(editor);
  return {
    organizationId,
    manager,
    editor,
    owner,
    viewer,
    guest,
    outsider,
    project,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const fields = (w: World, extra: Record<string, string> = {}) => ({
  projectId: w.project.id,
  name: "Sprint 1",
  ownerId: w.owner.id,
  startsAt: "2026-12-21T09:00",
  endsAt: "2026-12-28T18:00",
  ...extra,
});

const create = (w: World, extra: Record<string, string> = {}) =>
  createSprintAction(IDLE, form(fields(w, extra)));

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("createSprintAction", () => {
  it("cria a sprint no fuso da organização e registra a auditoria", async () => {
    const w = await world();

    const state = await create(w, {
      name: "  Sprint 1  ",
      goal: "Fechar a fase 1",
    });

    expect(state).toMatchObject({
      status: "success",
      message: "Sprint criada.",
    });
    const sprint = await db.sprint.findFirstOrThrow({
      where: { projectId: w.project.id },
    });
    expect(sprint).toMatchObject({
      name: "Sprint 1",
      nameKey: "sprint 1",
      goal: "Fechar a fase 1",
      status: "PLANNED",
      ownerId: w.owner.id,
      createdById: w.editor.id,
      version: 1,
    });
    // 09:00 e 18:00 em America/Sao_Paulo (UTC-3)
    expect(sprint.startsAt.toISOString()).toBe("2026-12-21T12:00:00.000Z");
    expect(sprint.endsAt.toISOString()).toBe("2026-12-28T21:00:00.000Z");
    const audit = await db.auditLog.findFirstOrThrow({
      where: {
        entityType: "sprint",
        entityId: sprint.id,
        action: "sprint.create",
      },
    });
    expect(audit.actorId).toBe(w.editor.id);
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
  });

  it("recusa nome repetido no projeto, mesmo com maiúsculas, no campo name", async () => {
    const w = await world();
    await create(w);

    const state = await create(w, { name: "SPRINT 1" });

    expect(state).toMatchObject({
      status: "error",
      message: NAME_TAKEN,
      fieldErrors: { name: [NAME_TAKEN] },
    });
    expect(await db.sprint.count({ where: { projectId: w.project.id } })).toBe(
      1,
    );
  });

  it("recusa fim antes do início, no campo endsAt", async () => {
    const w = await world();

    const state = await create(w, { endsAt: "2026-12-21T09:00" });

    expect(state).toMatchObject({
      status: "error",
      message: PERIOD_INVALID,
      fieldErrors: { endsAt: [PERIOD_INVALID] },
    });
    expect(await db.sprint.count()).toBe(0);
  });

  it("recusa entrada inválida do formulário", async () => {
    const w = await world();

    const state = await create(w, { name: " ", startsAt: "amanhã" });

    expect(state).toMatchObject({ status: "error" });
    expect(state.status === "error" && state.fieldErrors).toHaveProperty(
      "name",
    );
    expect(state.status === "error" && state.fieldErrors).toHaveProperty(
      "startsAt",
    );
    expect(await db.sprint.count()).toBe(0);
  });

  it("recusa responsável sem acesso ao projeto", async () => {
    const w = await world();

    const state = await create(w, { ownerId: w.outsider.id });

    expect(state).toMatchObject({
      status: "error",
      message: NO_ACCESS,
      fieldErrors: { ownerId: [NO_ACCESS] },
    });
    expect(await db.sprint.count()).toBe(0);
  });

  it("leitora (VIEW) e convidado (COMMENT) não criam", async () => {
    const w = await world();
    for (const person of [w.viewer, w.guest]) {
      actAs(person);
      expect(await create(w)).toMatchObject({
        status: "error",
        message: FORBIDDEN_MESSAGE,
      });
    }
    expect(await db.sprint.count()).toBe(0);
  });

  it("quem não vê o projeto recebe 'não encontrado'", async () => {
    const w = await world();
    actAs(w.outsider);

    expect(await create(w)).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    expect(await db.sprint.count()).toBe(0);
  });

  it("projeto arquivado não aceita sprint nova", async () => {
    const w = await world();
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });

    expect(await create(w)).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
    expect(await db.sprint.count()).toBe(0);
  });
});

describe("updateSprintAction", () => {
  async function existing(
    w: World,
    status: "PLANNED" | "ACTIVE" | "CLOSED" | "CANCELED" = "PLANNED",
    name = "Sprint A",
  ) {
    return createSprint({
      organizationId: w.organizationId,
      projectId: w.project.id,
      ownerId: w.owner.id,
      name,
      status,
    });
  }

  const update = (
    sprint: { id: string; version: number },
    w: World,
    extra: Record<string, string> = {},
  ) =>
    updateSprintAction(
      IDLE,
      form({
        sprintId: sprint.id,
        version: sprint.version,
        name: "Sprint A",
        ownerId: w.owner.id,
        startsAt: "2026-12-22T09:00",
        endsAt: "2026-12-29T18:00",
        ...extra,
      }),
    );

  it("a pessoa responsável (com EDIT) edita e a auditoria guarda o período antes e depois", async () => {
    const w = await world();
    const sprint = await existing(w);
    actAs(w.owner);

    const state = await update(sprint, w, { name: "Sprint A2" });

    expect(state).toMatchObject({
      status: "success",
      message: "Sprint salva.",
    });
    const after = await db.sprint.findUniqueOrThrow({
      where: { id: sprint.id },
    });
    expect(after).toMatchObject({
      name: "Sprint A2",
      nameKey: "sprint a2",
      version: 2,
    });
    expect(after.startsAt.toISOString()).toBe("2026-12-22T12:00:00.000Z");
    const audit = await db.auditLog.findFirstOrThrow({
      where: { entityId: sprint.id, action: "sprint.update" },
    });
    expect(audit.before).toMatchObject({
      startsAt: sprint.startsAt.toISOString(),
      endsAt: sprint.endsAt.toISOString(),
    });
    expect(audit.after).toMatchObject({
      startsAt: "2026-12-22T12:00:00.000Z",
      endsAt: "2026-12-29T21:00:00.000Z",
    });
  });

  it("gerente (ADMIN) edita; editor que não é responsável não", async () => {
    const w = await world();
    const sprint = await existing(w);

    expect(await update(sprint, w)).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });

    actAs(w.manager);
    expect(await update(sprint, w)).toMatchObject({ status: "success" });
  });

  it("Em andamento ainda aceita mudar o período", async () => {
    const w = await world();
    const sprint = await existing(w, "ACTIVE");
    actAs(w.manager);

    expect(await update(sprint, w)).toMatchObject({ status: "success" });
  });

  it("versão velha dá conflito e não grava", async () => {
    const w = await world();
    const sprint = await existing(w);
    actAs(w.manager);
    await update(sprint, w, { name: "Sprint B" });

    const state = await update(sprint, w, { name: "Sprint C" });

    expect(state).toMatchObject({ status: "error", message: CONFLICT });
    expect(
      (await db.sprint.findUniqueOrThrow({ where: { id: sprint.id } })).name,
    ).toBe("Sprint B");
  });

  it("sprint Encerrada ou Cancelada é só leitura", async () => {
    const w = await world();
    actAs(w.manager);
    for (const status of ["CLOSED", "CANCELED"] as const) {
      const sprint = await existing(w, status, `Sprint ${status}`);
      expect(
        await update(sprint, w, { name: `Outra ${status}` }),
      ).toMatchObject({
        status: "error",
        message: SPRINT_CLOSED,
      });
    }
  });

  it("nome repetido e período invertido caem nos campos", async () => {
    const w = await world();
    const sprint = await existing(w);
    await createSprint({
      organizationId: w.organizationId,
      projectId: w.project.id,
      ownerId: w.owner.id,
      name: "Sprint B",
    });
    actAs(w.manager);

    expect(await update(sprint, w, { name: "sprint b" })).toMatchObject({
      fieldErrors: { name: [NAME_TAKEN] },
    });
    expect(
      await update(sprint, w, { endsAt: "2026-12-20T09:00" }),
    ).toMatchObject({ fieldErrors: { endsAt: [PERIOD_INVALID] } });
  });

  it("leitora e quem não vê o projeto não editam", async () => {
    const w = await world();
    const sprint = await existing(w);

    actAs(w.viewer);
    expect(await update(sprint, w)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect(await update(sprint, w)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
  });
});

describe("listSprints", () => {
  it("traz estado, vencida, responsável, progresso, soma da estimativa e permissões", async () => {
    const w = await world();
    const active = await createSprint({
      organizationId: w.organizationId,
      projectId: w.project.id,
      ownerId: w.owner.id,
      name: "Ativa",
      status: "ACTIVE",
      startsAt: new Date("2020-01-01T12:00:00Z"),
      endsAt: new Date("2020-01-08T12:00:00Z"),
    });
    const planned = await createSprint({
      organizationId: w.organizationId,
      projectId: w.project.id,
      ownerId: w.manager.id,
      name: "Planejada",
      startsAt: new Date("2099-01-01T12:00:00Z"),
      endsAt: new Date("2099-01-08T12:00:00Z"),
    });
    const open = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const done = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      statusName: "Concluído",
    });
    await db.task.update({
      where: { id: open.id },
      data: { estimateMinutes: 90 },
    });
    for (const task of [open, done])
      await openSprintTask({
        organizationId: w.organizationId,
        sprintId: active.id,
        taskId: task.id,
        addedById: w.manager.id,
      });

    const { sprints, can } = await listSprints(
      await requireUser(),
      w.project.id,
    );

    expect(can).toEqual({ create: true });
    const byName = Object.fromEntries(
      sprints.map((sprint) => [sprint.name, sprint]),
    );
    expect(byName["Ativa"]).toMatchObject({
      status: "ACTIVE",
      overdue: true,
      owner: { id: w.owner.id, name: "Olga Responsável" },
      counts: { total: 2, done: 1 },
      estimateMinutes: 90,
      timeZone: "America/Sao_Paulo",
    });
    expect(byName["Planejada"]).toMatchObject({
      overdue: false,
      counts: { total: 0, done: 0 },
      estimateMinutes: null,
    });
    // O editor não é responsável por nenhuma: planeja, mas não gere.
    expect(byName["Ativa"]?.can).toEqual({ manage: false, plan: true });
    expect(planned.id).toBe(byName["Planejada"]?.id);

    actAs(w.owner);
    const asOwner = await listSprints(await requireUser(), w.project.id);
    expect(
      asOwner.sprints.find((sprint) => sprint.name === "Ativa")?.can.manage,
    ).toBe(true);
    expect(
      asOwner.sprints.find((sprint) => sprint.name === "Planejada")?.can.manage,
    ).toBe(false);

    actAs(w.viewer);
    const asViewer = await listSprints(await requireUser(), w.project.id);
    expect(asViewer.can).toEqual({ create: false });
    expect(asViewer.sprints[0]?.can).toEqual({ manage: false, plan: false });

    actAs(w.outsider);
    await expect(
      listSprints(await requireUser(), w.project.id),
    ).rejects.toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
  });
});

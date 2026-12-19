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
  addTasksToSprintAction,
  cancelSprintAction,
  closeSprintAction,
  startSprintAction,
  updateSprintAction,
} from "@/server/sprints/actions";
import { listBacklog, listSprints } from "@/server/sprints/queries";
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
const SPRINT_CLOSED = "Esta sprint já foi encerrada ou cancelada.";
const ONLY_PLANNED_START = "Só uma sprint planejada pode ser iniciada.";
const ONLY_ACTIVE_CLOSE = "Só uma sprint em andamento pode ser encerrada.";
const BAD_DESTINATION =
  "Transfira só para outra sprint planejada deste projeto.";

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
  const user = (name: string) =>
    createUser({ organizationId, role: "MEMBER", name });
  const manager = await user("Gina Gestora");
  const editor = await user("Edu Editor");
  const owner = await user("Olga Responsável");
  const viewer = await user("Vera Leitora");
  const space = await createSpace({ organizationId, createdById: manager.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Alfa",
  });
  const other = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Beta",
  });
  for (const [userId, level] of [
    [editor.id, "EDIT"],
    [owner.id, "EDIT"],
    [viewer.id, "VIEW"],
  ] as const)
    await shareWith({
      organizationId,
      projectId: project.id,
      createdById: manager.id,
      userId,
      level,
    });
  const sprint = (
    name: string,
    status: "PLANNED" | "ACTIVE" | "CLOSED" | "CANCELED" = "PLANNED",
    projectId = project.id,
  ) =>
    createSprint({
      organizationId,
      projectId,
      ownerId: owner.id,
      name,
      status,
      // 28/12 12:00Z = 28/12 09:00 em America/Sao_Paulo
      startsAt: new Date("2026-12-21T12:00:00Z"),
      endsAt: new Date("2026-12-28T12:00:00Z"),
    });
  const task = (extra: Partial<Parameters<typeof createTask>[0]> = {}) =>
    createTask({ projectId: project.id, createdById: manager.id, ...extra });
  /** Tarefa com participação aberta na sprint. */
  const planned = async (
    sprintId: string,
    extra: Partial<Parameters<typeof createTask>[0]> = {},
  ) => {
    const created = await task(extra);
    await openSprintTask({
      organizationId,
      sprintId,
      taskId: created.id,
      addedById: manager.id,
    });
    return created;
  };
  actAs(owner);
  return {
    organizationId,
    manager,
    editor,
    owner,
    viewer,
    project,
    other,
    sprint,
    task,
    planned,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const start = (
  sprint: { id: string; version: number },
  extra: Record<string, string> = {},
) =>
  startSprintAction(
    IDLE,
    form({ sprintId: sprint.id, version: sprint.version, ...extra }),
  );
const close = (
  sprint: { id: string; version: number },
  extra: Record<string, string> = {},
) =>
  closeSprintAction(
    IDLE,
    form({
      sprintId: sprint.id,
      version: sprint.version,
      summary: "Ciclo entregue.",
      ...extra,
    }),
  );
const cancel = (
  sprint: { id: string; version: number },
  extra: Record<string, string> = {},
) =>
  cancelSprintAction(
    IDLE,
    form({ sprintId: sprint.id, version: sprint.version, ...extra }),
  );

const statusId = async (projectId: string, name: string) =>
  (await db.taskStatus.findFirstOrThrow({ where: { projectId, name } })).id;
const setStatus = async (w: World, task: { id: string }, name: string) =>
  db.task.update({
    where: { id: task.id },
    data: { statusId: await statusId(w.project.id, name) },
  });
const reloadSprint = (sprint: { id: string }) =>
  db.sprint.findUniqueOrThrow({ where: { id: sprint.id } });
const links = (taskId: string) =>
  db.sprintTask.findMany({ where: { taskId }, orderBy: { addedAt: "asc" } });
const auditOf = (entityId: string, action: string) =>
  db.auditLog.findFirstOrThrow({ where: { entityId, action } });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("startSprintAction (R4)", () => {
  it("inicia, grava startedAt e a linha de base de cada participação aberta", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    const a = await w.planned(sprint.id);
    const b = await w.planned(sprint.id);
    await db.task.update({
      where: { id: a.id },
      data: { estimateMinutes: 60 },
    });

    const state = await start(sprint);

    expect(state).toMatchObject({
      status: "success",
      message: "Sprint iniciada.",
    });
    const after = await reloadSprint(sprint);
    expect(after).toMatchObject({ status: "ACTIVE", version: 2 });
    expect(after.startedAt).not.toBeNull();
    expect(await links(a.id)).toMatchObject([
      { baselineSet: true, baselineEstimateMinutes: 60 },
    ]);
    expect(await links(b.id)).toMatchObject([
      { baselineSet: true, baselineEstimateMinutes: null },
    ]);
    expect((await auditOf(sprint.id, "sprint.start")).after).toMatchObject({
      taskCount: 2,
      baselineEstimateMinutes: 60,
      lateTaskNumbers: [],
      lateConfirmed: false,
    });
  });

  it("a responsável (EDIT) e o gerente iniciam; editor que não é responsável não", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");

    actAs(w.editor);
    expect(await start(sprint)).toMatchObject({ message: FORBIDDEN_MESSAGE });
    actAs(w.viewer);
    expect(await start(sprint)).toMatchObject({ message: FORBIDDEN_MESSAGE });
    expect((await reloadSprint(sprint)).status).toBe("PLANNED");

    actAs(w.manager);
    expect(await start(sprint)).toMatchObject({ status: "success" });
  });

  it("só inicia de Planejada", async () => {
    const w = await world();
    for (const status of ["ACTIVE", "CLOSED", "CANCELED"] as const) {
      const sprint = await w.sprint(`S ${status}`, status);
      expect(await start(sprint)).toMatchObject({
        status: "error",
        message: ONLY_PLANNED_START,
      });
    }
  });

  it("tarefa vencendo depois do fim exige confirmação e, sem ela, nada é gravado", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    const late = await w.planned(sprint.id, { dueDate: "2026-12-29" });
    // Vence no mesmo dia do fim (no fuso da organização): não é atraso.
    await w.planned(sprint.id, { dueDate: "2026-12-28" });

    const state = await start(sprint);

    expect(state).toMatchObject({
      status: "error",
      fieldErrors: {
        confirmLate: [expect.stringContaining(`T-${late.number}`)],
      },
    });
    expect(state.status === "error" && state.message).toContain(
      "1 tarefa(s) vencem depois do fim da sprint",
    );
    expect((await reloadSprint(sprint)).status).toBe("PLANNED");
    expect(await db.sprintTask.count({ where: { baselineSet: true } })).toBe(0);
    expect(await db.auditLog.count({ where: { action: "sprint.start" } })).toBe(
      0,
    );
  });

  it("com confirmLate inicia e a auditoria lista as tarefas atrasadas", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    const late = await w.planned(sprint.id, { dueDate: "2026-12-29" });

    expect(await start(sprint, { confirmLate: "true" })).toMatchObject({
      status: "success",
    });

    expect((await auditOf(sprint.id, "sprint.start")).after).toMatchObject({
      lateTaskNumbers: [late.number],
      lateConfirmed: true,
    });
  });

  it("versão velha dá conflito", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    await db.sprint.update({
      where: { id: sprint.id },
      data: { version: { increment: 1 } },
    });

    expect(await start(sprint)).toMatchObject({
      status: "error",
      message: CONFLICT,
    });
    expect((await reloadSprint(sprint)).status).toBe("PLANNED");
  });

  it("tarefa incluída depois do início fica sem linha de base", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    await start(sprint);
    const added = await w.task();

    actAs(w.editor);
    await addTasksToSprintAction(
      IDLE,
      form({ sprintId: sprint.id, taskIds: added.id }),
    );

    expect(await links(added.id)).toMatchObject([
      { baselineSet: false, baselineEstimateMinutes: null },
    ]);
  });

  it("projeto arquivado recusa", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });

    expect(await start(sprint)).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
  });

  it("quem não vê o projeto recebe 'não encontrado'", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    const outsider = await createUser({
      organizationId: w.organizationId,
      role: "MEMBER",
    });
    actAs(outsider);

    expect(await start(sprint)).toMatchObject({ message: NOT_FOUND_MESSAGE });
  });
});

describe("closeSprintAction (R5)", () => {
  it("concluídas e canceladas fecham sozinhas; registra resumo, quem e quando", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const done = await w.planned(sprint.id, { statusName: "Concluído" });
    const canceled = await w.planned(sprint.id, { statusName: "Cancelado" });

    const state = await close(sprint, { summary: "  Fechamos o ciclo.  " });

    expect(state).toMatchObject({
      status: "success",
      message: "Sprint encerrada.",
    });
    const after = await reloadSprint(sprint);
    expect(after).toMatchObject({
      status: "CLOSED",
      summary: "Fechamos o ciclo.",
      closedById: w.owner.id,
      version: 2,
    });
    expect(after.closedAt).not.toBeNull();
    expect(await links(done.id)).toMatchObject([
      { outcome: "COMPLETED", removedById: w.owner.id },
    ]);
    expect(await links(canceled.id)).toMatchObject([{ outcome: "CANCELED" }]);
    expect((await auditOf(sprint.id, "sprint.close")).after).toEqual({
      COMPLETED: 1,
      CANCELED: 1,
      RETURNED: 0,
      TRANSFERRED: 0,
    });
    expect((await auditOf(done.id, "task.sprint")).after).toMatchObject({
      sprintId: sprint.id,
      event: "closed",
    });
  });

  it("só encerra de Em andamento", async () => {
    const w = await world();
    for (const status of ["PLANNED", "CLOSED", "CANCELED"] as const) {
      const sprint = await w.sprint(`S ${status}`, status);
      expect(await close(sprint)).toMatchObject({
        status: "error",
        message: status === "PLANNED" ? ONLY_ACTIVE_CLOSE : SPRINT_CLOSED,
      });
    }
  });

  it("o resumo é obrigatório ao encerrar", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");

    const state = await close(sprint, { summary: "   " });

    expect(state).toMatchObject({
      status: "error",
      fieldErrors: { summary: expect.any(Array) },
    });
    expect((await reloadSprint(sprint)).status).toBe("ACTIVE");
  });

  it("editor que não é responsável e leitora não encerram", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");

    for (const person of [w.editor, w.viewer]) {
      actAs(person);
      expect(await close(sprint)).toMatchObject({ message: FORBIDDEN_MESSAGE });
    }
    actAs(w.manager);
    expect(await close(sprint)).toMatchObject({ status: "success" });
  });

  it("pendência sem decisão recusa e nada é gravado", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const done = await w.planned(sprint.id, { statusName: "Concluído" });
    const pending = await w.planned(sprint.id);

    const state = await close(sprint);

    expect(state).toMatchObject({
      status: "error",
      message: "1 pendência(s) sem decisão. Atualize a tela e decida cada uma.",
    });
    expect((await reloadSprint(sprint)).status).toBe("ACTIVE");
    expect((await links(done.id))[0]?.removedAt).toBeNull();
    expect((await links(pending.id))[0]?.removedAt).toBeNull();
    expect(await db.auditLog.count({ where: { action: "sprint.close" } })).toBe(
      0,
    );
  });

  it("RETURN devolve a tarefa ao backlog", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const pending = await w.planned(sprint.id);

    await close(sprint, { decisions: `${pending.id}:RETURN` });

    expect(await links(pending.id)).toMatchObject([{ outcome: "RETURNED" }]);
    const { rows } = await listBacklog(await requireUser(), w.project.id);
    expect(rows.map((row) => row.id)).toEqual([pending.id]);
  });

  it("TRANSFER move a mesma tarefa para a sprint planejada, preservando a estimativa original", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const next = await w.sprint("S2", "PLANNED");
    const pending = await w.planned(sprint.id);
    await db.sprintTask.updateMany({
      where: { taskId: pending.id },
      data: { baselineSet: true, baselineEstimateMinutes: 90 },
    });
    const before = await db.task.count();

    await close(sprint, { decisions: `${pending.id}:TRANSFER:${next.id}` });

    expect(await db.task.count()).toBe(before);
    expect(await links(pending.id)).toMatchObject([
      {
        sprintId: sprint.id,
        outcome: "TRANSFERRED",
        baselineSet: true,
        baselineEstimateMinutes: 90,
      },
      {
        sprintId: next.id,
        outcome: null,
        removedAt: null,
        baselineSet: false,
        baselineEstimateMinutes: null,
      },
    ]);
  });

  it("destino precisa ser outra sprint Planejada do mesmo projeto", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const pending = await w.planned(sprint.id);
    const destinations = [
      await w.sprint("Ativa", "ACTIVE"),
      await w.sprint("Fim", "CLOSED"),
      await w.sprint("Outro", "PLANNED", w.other.id),
      sprint,
    ];

    for (const destination of destinations)
      expect(
        await close(sprint, {
          decisions: `${pending.id}:TRANSFER:${destination.id}`,
        }),
      ).toMatchObject({ status: "error", message: BAD_DESTINATION });
    expect((await reloadSprint(sprint)).status).toBe("ACTIVE");
    expect(await links(pending.id)).toHaveLength(1);
  });

  it("decisão para tarefa que não está na sprint é recusada", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const stranger = await w.task();

    expect(
      await close(sprint, { decisions: `${stranger.id}:RETURN` }),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    expect((await reloadSprint(sprint)).status).toBe("ACTIVE");
  });

  it("tarefa concluída depois de a tela abrir: a decisão sobrando é ignorada (critério 10)", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const task = await w.planned(sprint.id);
    // A tela mostrava a tarefa pendente e a pessoa decidiu devolver; aí alguém a concluiu.
    await setStatus(w, task, "Concluído");

    const state = await close(sprint, { decisions: `${task.id}:RETURN` });

    expect(state).toMatchObject({ status: "success" });
    expect(await links(task.id)).toMatchObject([{ outcome: "COMPLETED" }]);
  });

  it("tarefa que deixou de ser concluída e não tem decisão recusa (critério 10)", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const task = await w.planned(sprint.id, { statusName: "Concluído" });
    // A tela mostrava a tarefa concluída (sem decisão); aí alguém a reabriu.
    await setStatus(w, task, "Em andamento");

    expect(await close(sprint)).toMatchObject({
      status: "error",
      message: "1 pendência(s) sem decisão. Atualize a tela e decida cada uma.",
    });
    expect((await links(task.id))[0]?.removedAt).toBeNull();
  });

  it("depois de encerrada, incluir tarefa e editar são recusados (critério 11)", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    await close(sprint);
    const task = await w.task();

    actAs(w.manager);
    expect(
      await addTasksToSprintAction(
        IDLE,
        form({ sprintId: sprint.id, taskIds: task.id }),
      ),
    ).toMatchObject({ status: "error", message: SPRINT_CLOSED });
    expect(
      await updateSprintAction(
        IDLE,
        form({
          sprintId: sprint.id,
          version: 2,
          name: "Novo nome",
          ownerId: w.owner.id,
          startsAt: "2026-12-22T09:00",
          endsAt: "2026-12-29T18:00",
        }),
      ),
    ).toMatchObject({ status: "error", message: SPRINT_CLOSED });
  });

  it("versão velha dá conflito", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    await db.sprint.update({
      where: { id: sprint.id },
      data: { version: { increment: 1 } },
    });

    expect(await close(sprint)).toMatchObject({
      status: "error",
      message: CONFLICT,
    });
    expect((await reloadSprint(sprint)).status).toBe("ACTIVE");
  });

  it("projeto arquivado recusa", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });

    expect(await close(sprint)).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
  });
});

describe("cancelSprintAction (R5)", () => {
  it("cancela Planejada sem resumo e devolve as tarefas pela decisão", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "PLANNED");
    const returned = await w.planned(sprint.id);

    const state = await cancel(sprint, { decisions: `${returned.id}:RETURN` });

    expect(state).toMatchObject({
      status: "success",
      message: "Sprint cancelada.",
    });
    const after = await reloadSprint(sprint);
    expect(after).toMatchObject({
      status: "CANCELED",
      summary: null,
      canceledById: w.owner.id,
    });
    expect(after.canceledAt).not.toBeNull();
    expect(await links(returned.id)).toMatchObject([{ outcome: "RETURNED" }]);
    expect((await auditOf(sprint.id, "sprint.cancel")).after).toMatchObject({
      RETURNED: 1,
    });
  });

  it("cancela Em andamento, transferindo a pendência", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const next = await w.sprint("S2", "PLANNED");
    const pending = await w.planned(sprint.id);

    await cancel(sprint, {
      summary: "Mudança de prioridade.",
      decisions: `${pending.id}:TRANSFER:${next.id}`,
    });

    expect(await reloadSprint(sprint)).toMatchObject({
      status: "CANCELED",
      summary: "Mudança de prioridade.",
    });
    expect((await links(pending.id)).map((link) => link.sprintId)).toEqual([
      sprint.id,
      next.id,
    ]);
  });

  it("não cancela sprint já encerrada ou cancelada, nem sem permissão", async () => {
    const w = await world();
    for (const status of ["CLOSED", "CANCELED"] as const) {
      const sprint = await w.sprint(`S ${status}`, status);
      expect(await cancel(sprint)).toMatchObject({
        status: "error",
        message: SPRINT_CLOSED,
      });
    }
    const open = await w.sprint("Aberta", "PLANNED");
    actAs(w.editor);
    expect(await cancel(open)).toMatchObject({ message: FORBIDDEN_MESSAGE });
    expect((await reloadSprint(open)).status).toBe("PLANNED");
  });

  it("pendência sem decisão também recusa ao cancelar", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "PLANNED");
    await w.planned(sprint.id);

    expect(await cancel(sprint)).toMatchObject({
      status: "error",
      message: "1 pendência(s) sem decisão. Atualize a tela e decida cada uma.",
    });
    expect((await reloadSprint(sprint)).status).toBe("PLANNED");
  });
});

describe("progresso de sprint encerrada ou cancelada (listSprints)", () => {
  it("conta as participações fechadas na conciliação, sem as removidas no planejamento", async () => {
    const w = await world();
    const sprint = await w.sprint("S1", "ACTIVE");
    const next = await w.sprint("S2", "PLANNED");
    await w.planned(sprint.id, { statusName: "Concluído" });
    const returned = await w.planned(sprint.id);
    const moved = await w.planned(sprint.id);
    // Saiu no planejamento, antes do encerramento: não conta no ciclo.
    const removedEarly = await w.planned(sprint.id);
    await db.sprintTask.updateMany({
      where: { taskId: removedEarly.id },
      data: {
        removedAt: new Date("2026-12-22T12:00:00Z"),
        outcome: "RETURNED",
      },
    });
    await db.task.update({
      where: { id: returned.id },
      data: { estimateMinutes: 30 },
    });

    await close(sprint, {
      decisions: `${returned.id}:RETURN,${moved.id}:TRANSFER:${next.id}`,
    });

    const { sprints } = await listSprints(await requireUser(), w.project.id);
    const closed = sprints.find((item) => item.id === sprint.id);
    expect(closed).toMatchObject({
      status: "CLOSED",
      counts: { total: 3, done: 1 },
      estimateMinutes: 30,
    });
    expect(sprints.find((item) => item.id === next.id)?.counts).toEqual({
      total: 1,
      done: 0,
    });
  });
});

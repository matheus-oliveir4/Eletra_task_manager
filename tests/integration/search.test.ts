import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/busca/route";
import { searchUrl, type SearchResult } from "@/lib/search";
import { db } from "@/server/db";
import type { CurrentUser } from "@/server/auth/session";
import {
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const session = vi.hoisted(() => ({ user: null as CurrentUser | null }));
vi.mock("@/server/auth/session", () => ({
  getCurrentUser: async () => session.user,
}));

type User = Awaited<ReturnType<typeof createUser>>;

function signIn(user: User) {
  session.user = {
    id: user.id,
    name: user.name,
    displayUsername: user.displayUsername,
    role: user.role,
    status: user.status,
    organizationId: user.organizationId,
    version: user.version,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
}

const call = (url: string) => GET(new Request(`http://localhost:3100${url}`));

async function search(q: string | null, projectId: string | null = null) {
  const response = await call(searchUrl(q, projectId));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return (await response.json()) as SearchResult;
}

const titles = (result: SearchResult) => result.tasks.map((task) => task.title);

async function setup() {
  const org = await createOrganization();
  const admin = await createUser({ organizationId: org.id, role: "ADMIN" });
  const manager = await createUser({ organizationId: org.id, role: "MEMBER" });
  const viewer = await createUser({ organizationId: org.id, role: "MEMBER" });
  const outsider = await createUser({ organizationId: org.id, role: "MEMBER" });
  const space = await createSpace({
    organizationId: org.id,
    createdById: admin.id,
  });
  const base = {
    organizationId: org.id,
    spaceId: space.id,
    managerId: manager.id,
  };
  const project = await createProject({ ...base, name: "Telemetria Norte" });
  const hidden = await createProject({ ...base, name: "Telemetria Sigilosa" });
  const archived = await createProject({
    ...base,
    name: "Telemetria Antiga",
    archived: true,
  });
  await shareWith({
    organizationId: org.id,
    projectId: project.id,
    createdById: manager.id,
    userId: viewer.id,
    level: "VIEW",
  });
  const task = (projectId: string, title: string, extra = {}) =>
    createTask({ projectId, createdById: manager.id, title, ...extra });
  return { org, manager, viewer, outsider, project, hidden, archived, task };
}

beforeEach(() => {
  session.user = null;
});

describe("GET /api/busca (R8)", () => {
  it("sem sessão responde 401, mesmo com entrada inválida", async () => {
    for (const url of ["/api/busca?q=ab", "/api/busca?q=a"]) {
      const response = await call(url);
      expect(response.status).toBe(401);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("entrada inválida responde 400", async () => {
    const { manager } = await setup();
    signIn(manager);
    for (const url of [
      "/api/busca",
      "/api/busca?q=a",
      `/api/busca?q=${"a".repeat(101)}`,
    ])
      expect((await call(url)).status, url).toBe(400);
  });

  it("acha por título, sem diferenciar maiúsculas, e devolve só o necessário", async () => {
    const { viewer, project, task } = await setup();
    const created = await task(project.id, "Instalar medidores");
    signIn(viewer);
    expect(await search("MEDIDOR")).toEqual({
      tasks: [
        {
          id: created.id,
          number: created.number,
          title: "Instalar medidores",
          project: { id: project.id, name: "Telemetria Norte" },
          status: { name: "A fazer", color: "NEUTRAL" },
        },
      ],
      projects: [],
      canCreate: false,
    });
  });

  it("acha por número (T-12 e 12), inclusive subtarefa, com o número exato primeiro", async () => {
    const { manager, project, task } = await setup();
    const parent = await task(project.id, "Principal");
    const child = await task(project.id, "Filha", { parentId: parent.id });
    // Vence antes e cita o número no título: viria primeiro só pela ordem de vencimento.
    await task(project.id, `Rever T-${child.number}`, {
      dueDate: "2026-01-01",
    });
    signIn(manager);
    expect(titles(await search(`T-${child.number}`))).toEqual([
      "Filha",
      `Rever T-${child.number}`,
    ]);
    expect(titles(await search(`#${child.number}`))).toEqual(["Filha"]);
  });

  it("quem não tem acesso ao projeto não vê as tarefas nem o projeto", async () => {
    const { viewer, outsider, project, hidden, task } = await setup();
    await task(project.id, "Telemetria visível");
    const secret = await task(hidden.id, "Telemetria secreta");
    signIn(viewer);
    const seen = await search("telemetria");
    expect(titles(seen)).toEqual(["Telemetria visível"]);
    expect(seen.projects).toEqual([
      { id: project.id, name: "Telemetria Norte" },
    ]);
    expect(titles(await search(`T-${secret.number}`))).toEqual([]);
    signIn(outsider);
    expect(await search("telemetria")).toEqual({
      tasks: [],
      projects: [],
      canCreate: false,
    });
  });

  it("deixa fora as tarefas arquivadas e os projetos arquivados com as tarefas deles", async () => {
    const { manager, project, hidden, archived, task } = await setup();
    await task(project.id, "Telemetria ativa");
    await task(project.id, "Telemetria arquivada", { archived: true });
    await task(archived.id, "Telemetria de projeto arquivado");
    signIn(manager);
    const result = await search("telemetria");
    expect(titles(result)).toEqual(["Telemetria ativa"]);
    expect(result.projects.map((item) => item.id)).toEqual([
      project.id,
      hidden.id,
    ]);
  });

  it("limita a 8 tarefas (por vencimento e número) e 5 projetos (por nome)", async () => {
    const { org, manager, project, task } = await setup();
    for (let index = 1; index <= 9; index++)
      await task(project.id, `Lote ${index}`);
    await task(project.id, "Lote urgente", { dueDate: "2026-01-01" });
    const space = await db.space.findFirstOrThrow({
      where: { organizationId: org.id },
    });
    for (const letter of ["F", "E", "D", "C", "B", "A"])
      await createProject({
        organizationId: org.id,
        spaceId: space.id,
        managerId: manager.id,
        name: `Lote ${letter}`,
      });
    signIn(manager);
    const result = await search("lote");
    expect(titles(result)).toEqual([
      "Lote urgente",
      "Lote 1",
      "Lote 2",
      "Lote 3",
      "Lote 4",
      "Lote 5",
      "Lote 6",
      "Lote 7",
    ]);
    expect(result.projects.map((item) => item.name)).toEqual([
      "Lote A",
      "Lote B",
      "Lote C",
      "Lote D",
      "Lote E",
    ]);
  });

  it("curingas do LIKE não viram busca de tudo", async () => {
    const { manager, project, task } = await setup();
    await task(project.id, "Qualquer");
    signIn(manager);
    const result = await search("%%");
    expect(result.tasks).toEqual([]);
    expect(result.projects).toEqual([]);
  });

  it("diz se a pessoa pode criar tarefa no projeto atual, sem buscar quando não há termo", async () => {
    const { manager, viewer, outsider, project, archived, task } =
      await setup();
    await task(project.id, "Qualquer");
    signIn(manager);
    expect(await search(null, project.id)).toEqual({
      tasks: [],
      projects: [],
      canCreate: true,
    });
    expect((await search("qualquer", project.id)).canCreate).toBe(true);
    expect((await search(null, archived.id)).canCreate).toBe(false);
    signIn(viewer);
    expect((await search(null, project.id)).canCreate).toBe(false);
    signIn(outsider);
    expect((await search(null, project.id)).canCreate).toBe(false);
    expect((await search(null, "nao-existe")).canCreate).toBe(false);
  });
});

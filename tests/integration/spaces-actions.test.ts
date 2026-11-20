import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import { getProjectAccess } from "@/server/authz/project-access";
import type { Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/server/errors";
import {
  archiveSpaceAction,
  createFolderAction,
  createSpaceAction,
  renameFolderAction,
  restoreSpaceAction,
  updateSpaceAction,
} from "@/server/spaces/actions";
import {
  getSpaceDetail,
  listActiveSpacesWithFolders,
  listSpaces,
} from "@/server/spaces/queries";
import type { Role } from "@/lib/roles";
import {
  createOrganization,
  createProject,
  createSpace,
  createUser,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

type TestUser = Awaited<ReturnType<typeof createUser>>;

const asActor = (user: TestUser): Actor => ({
  id: user.id,
  role: user.role,
  status: user.status,
  organizationId: user.organizationId,
});

function actAs(user: TestUser) {
  const current: CurrentUser = {
    ...user,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
}

/** Organização com master, adm, integrante e convidado; o adm fica logado. */
async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const make = (role: Role, name: string) =>
    createUser({ organizationId, role, name });
  const master = await make("MASTER", "Mestre");
  const admin = await make("ADMIN", "Ada Adm");
  const member = await make("MEMBER", "Bia Integrante");
  const guest = await make("GUEST", "Gil Convidado");
  actAs(admin);
  return { organizationId, master, admin, member, guest };
}

async function foreignSpace() {
  const other = await createOrganization("Outra");
  const outsider = await createUser({
    organizationId: other.id,
    role: "ADMIN",
  });
  const space = await createSpace({
    organizationId: other.id,
    createdById: outsider.id,
    name: "Alheio",
  });
  const folder = await db.projectFolder.create({
    data: {
      organizationId: other.id,
      spaceId: space.id,
      name: "Pasta alheia",
      nameKey: "pasta alheia",
      createdById: outsider.id,
    },
  });
  return { space, folder };
}

async function makeFolder(
  space: { id: string; organizationId: string },
  createdById: string,
  name = "Fase 1",
) {
  return db.projectFolder.create({
    data: {
      organizationId: space.organizationId,
      spaceId: space.id,
      name,
      nameKey: name.toLowerCase(),
      createdById,
    },
  });
}

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("createSpaceAction", () => {
  it("entrada válida cria o espaço na organização do ator e audita", async () => {
    const { organizationId, admin } = await world();
    const state = await createSpaceAction(
      IDLE,
      form({ name: " Obras ", description: "" }),
    );
    expect(state).toMatchObject({ status: "success" });
    const space = await db.space.findFirstOrThrow();
    expect(space).toMatchObject({
      organizationId,
      name: "Obras",
      nameKey: "obras",
      description: null,
      createdById: admin.id,
      archivedAt: null,
    });
    const [log] = await auditOf("space.create");
    expect(log).toMatchObject({
      entityType: "space",
      entityId: space.id,
      after: { name: "Obras", description: null, archived: false },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/espacos");
  });

  it("entrada inválida devolve erros por campo e não grava", async () => {
    await world();
    const state = await createSpaceAction(IDLE, form({ name: "o" }));
    expect(state.status === "error" && state.fieldErrors?.name).toBeTruthy();
    expect(await db.space.count()).toBe(0);
  });

  it.each(["MEMBER", "GUEST"] as const)("%s não cria espaço", async (role) => {
    const { member, guest } = await world();
    actAs(role === "MEMBER" ? member : guest);
    const state = await createSpaceAction(IDLE, form({ name: "Obras" }));
    expect(state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(await db.space.count()).toBe(0);
  });

  it("nome duplicado, sem diferenciar maiúsculas, aparece no campo", async () => {
    const { organizationId, admin } = await world();
    await createSpace({ organizationId, createdById: admin.id, name: "Obras" });
    const state = await createSpaceAction(IDLE, form({ name: "OBRAS" }));
    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.fieldErrors?.name?.[0]).toMatch(/já existe um espaço/i);
  });
});

describe("updateSpaceAction", () => {
  it("entrada válida altera e audita antes e depois", async () => {
    const { organizationId, admin } = await world();
    const space = await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Obras",
    });
    const state = await updateSpaceAction(
      IDLE,
      form({
        spaceId: space.id,
        version: "1",
        name: "Obras civis",
        description: "Campo",
      }),
    );
    expect(state.status).toBe("success");
    expect(
      await db.space.findUniqueOrThrow({ where: { id: space.id } }),
    ).toMatchObject({
      name: "Obras civis",
      nameKey: "obras civis",
      description: "Campo",
      version: 2,
    });
    const [log] = await auditOf("space.update");
    expect(log).toMatchObject({
      before: { name: "Obras" },
      after: { name: "Obras civis", description: "Campo" },
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/admin/espacos/${space.id}`);
  });

  it("entrada inválida, sem permissão, duplicado, conflito e outra organização", async () => {
    const foreign = await foreignSpace();
    const { organizationId, admin, member, master } = await world();
    await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Compras",
    });
    const space = await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Obras",
    });

    const invalid = await updateSpaceAction(
      IDLE,
      form({ spaceId: space.id, name: "Ok" }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();

    const dup = await updateSpaceAction(
      IDLE,
      form({ spaceId: space.id, version: "1", name: "compras" }),
    );
    expect(dup.status === "error" && dup.fieldErrors?.name).toBeTruthy();

    const notFound = await updateSpaceAction(
      IDLE,
      form({ spaceId: foreign.space.id, version: "1", name: "Dentro" }),
    );
    expect(notFound).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });

    await updateSpaceAction(
      IDLE,
      form({ spaceId: space.id, version: "1", name: "Obras 2" }),
    );
    actAs(master);
    const conflict = await updateSpaceAction(
      IDLE,
      form({ spaceId: space.id, version: "1", name: "Obras 3" }),
    );
    expect(conflict.status === "error" && conflict.conflict?.by).toBe(
      "Ada Adm",
    );

    actAs(member);
    const forbidden = await updateSpaceAction(
      IDLE,
      form({ spaceId: space.id, version: "2", name: "Obras 4" }),
    );
    expect(forbidden).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(
      (await db.space.findUniqueOrThrow({ where: { id: space.id } })).name,
    ).toBe("Obras 2");
  });
});

describe("arquivar e restaurar espaço", () => {
  it("arquiva e restaura com auditoria; estado errado é recusado", async () => {
    const { organizationId, admin } = await world();
    const space = await createSpace({ organizationId, createdById: admin.id });
    expect(
      await archiveSpaceAction({ spaceId: space.id, version: 1 }),
    ).toMatchObject({
      status: "success",
    });
    const archived = await db.space.findUniqueOrThrow({
      where: { id: space.id },
    });
    expect(archived.archivedAt).not.toBeNull();
    expect(archived.archivedById).toBe(admin.id);
    expect(
      await archiveSpaceAction({ spaceId: space.id, version: 2 }),
    ).toMatchObject({
      status: "error",
      message: "Este espaço já está arquivado.",
    });
    expect(
      await restoreSpaceAction({ spaceId: space.id, version: 2 }),
    ).toMatchObject({
      status: "success",
    });
    const restored = await db.space.findUniqueOrThrow({
      where: { id: space.id },
    });
    expect(restored).toMatchObject({
      archivedAt: null,
      archivedById: null,
      version: 3,
    });
    expect(
      await restoreSpaceAction({ spaceId: space.id, version: 3 }),
    ).toMatchObject({
      status: "error",
      message: "Este espaço não está arquivado.",
    });
    const [archive] = await auditOf("space.archive");
    expect(archive).toMatchObject({
      before: { archived: false },
      after: { archived: true },
    });
    const [restore] = await auditOf("space.restore");
    expect(restore).toMatchObject({
      before: { archived: true },
      after: { archived: false },
    });
  });

  it("entrada inválida e integrante sem permissão", async () => {
    const { organizationId, admin, member } = await world();
    const space = await createSpace({ organizationId, createdById: admin.id });
    const invalid = await archiveSpaceAction({
      spaceId: space.id,
      version: "x",
    });
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
    actAs(member);
    expect(
      await archiveSpaceAction({ spaceId: space.id, version: 1 }),
    ).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(
      await restoreSpaceAction({ spaceId: space.id, version: 1 }),
    ).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(await db.auditLog.count()).toBe(0);
  });

  it("projeto de espaço arquivado continua acessível ao gestor (D7)", async () => {
    const { organizationId, admin, member } = await world();
    const space = await createSpace({ organizationId, createdById: admin.id });
    const project = await createProject({
      organizationId,
      spaceId: space.id,
      managerId: member.id,
    });
    await archiveSpaceAction({ spaceId: space.id, version: 1 });
    const access = await getProjectAccess(asActor(member), project.id);
    expect(access.permission.level).toBe("ADMIN");
  });
});

describe("pastas", () => {
  it("cria e renomeia pasta com auditoria", async () => {
    const { organizationId, admin } = await world();
    const space = await createSpace({ organizationId, createdById: admin.id });
    expect(
      await createFolderAction(
        IDLE,
        form({ spaceId: space.id, name: " Fase 1 " }),
      ),
    ).toMatchObject({ status: "success" });
    const folder = await db.projectFolder.findFirstOrThrow();
    expect(folder).toMatchObject({
      organizationId,
      spaceId: space.id,
      name: "Fase 1",
      nameKey: "fase 1",
      createdById: admin.id,
    });
    expect(
      await renameFolderAction(
        IDLE,
        form({ folderId: folder.id, version: "1", name: "Fase 2" }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      await db.projectFolder.findUniqueOrThrow({ where: { id: folder.id } }),
    ).toMatchObject({ name: "Fase 2", nameKey: "fase 2", version: 2 });
    const [created] = await auditOf("folder.create");
    expect(created).toMatchObject({
      entityType: "folder",
      entityId: folder.id,
      after: { name: "Fase 1", spaceId: space.id },
    });
    const [renamed] = await auditOf("folder.rename");
    expect(renamed).toMatchObject({
      before: { name: "Fase 1" },
      after: { name: "Fase 2" },
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/admin/espacos/${space.id}`);
  });

  it("nome duplicado no mesmo espaço é recusado; em outro espaço é permitido", async () => {
    const { organizationId, admin } = await world();
    const a = await createSpace({ organizationId, createdById: admin.id });
    const b = await createSpace({ organizationId, createdById: admin.id });
    await makeFolder(a, admin.id, "Fase 1");
    const second = await makeFolder(a, admin.id, "Fase 2");
    const dup = await createFolderAction(
      IDLE,
      form({ spaceId: a.id, name: "FASE 1" }),
    );
    expect(dup.status === "error" && dup.fieldErrors?.name?.[0]).toMatch(
      /já existe uma pasta/i,
    );
    const dupRename = await renameFolderAction(
      IDLE,
      form({ folderId: second.id, version: "1", name: "fase 1" }),
    );
    expect(
      dupRename.status === "error" && dupRename.fieldErrors?.name,
    ).toBeTruthy();
    expect(
      await createFolderAction(IDLE, form({ spaceId: b.id, name: "Fase 1" })),
    ).toMatchObject({ status: "success" });
  });

  it("espaço arquivado não aceita pasta nova (D7)", async () => {
    const { organizationId, admin } = await world();
    const space = await createSpace({
      organizationId,
      createdById: admin.id,
      archived: true,
    });
    expect(
      await createFolderAction(
        IDLE,
        form({ spaceId: space.id, name: "Fase 1" }),
      ),
    ).toMatchObject({
      status: "error",
      message: "Restaure o espaço antes de criar pastas.",
    });
    expect(await db.projectFolder.count()).toBe(0);
  });

  it("entrada inválida, sem permissão, conflito e outra organização", async () => {
    const foreign = await foreignSpace();
    const { organizationId, admin, member } = await world();
    const space = await createSpace({ organizationId, createdById: admin.id });
    const folder = await makeFolder(space, admin.id);

    const invalid = await createFolderAction(
      IDLE,
      form({ spaceId: space.id, name: "" }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.name,
    ).toBeTruthy();
    const invalidRename = await renameFolderAction(
      IDLE,
      form({ folderId: folder.id, name: "Fase 9" }),
    );
    expect(
      invalidRename.status === "error" && invalidRename.fieldErrors?.version,
    ).toBeTruthy();

    const stale = await renameFolderAction(
      IDLE,
      form({ folderId: folder.id, version: "4", name: "Fase 9" }),
    );
    expect(stale.status === "error" && stale.conflict).toBeTruthy();

    expect(
      await createFolderAction(
        IDLE,
        form({ spaceId: foreign.space.id, name: "Fase" }),
      ),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    expect(
      await renameFolderAction(
        IDLE,
        form({ folderId: foreign.folder.id, version: "1", name: "Fase" }),
      ),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });

    actAs(member);
    expect(
      await createFolderAction(
        IDLE,
        form({ spaceId: space.id, name: "Fase 2" }),
      ),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    expect(
      await renameFolderAction(
        IDLE,
        form({ folderId: folder.id, version: "1", name: "Fase 2" }),
      ),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    expect(await db.projectFolder.count({ where: { spaceId: space.id } })).toBe(
      1,
    );
  });
});

describe("consultas de espaços", () => {
  it("listSpaces ordena por nome, conta pastas e ignora outras organizações", async () => {
    await foreignSpace();
    const { organizationId, admin, member } = await world();
    const obras = await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Obras",
    });
    await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Compras",
      archived: true,
    });
    await makeFolder(obras, admin.id, "Fase 1");
    await makeFolder(obras, admin.id, "Fase 2");
    const rows = await listSpaces(asActor(admin));
    expect(
      rows.map((row) => [row.name, row.folderCount, row.archived]),
    ).toEqual([
      ["Compras", 0, true],
      ["Obras", 2, false],
    ]);
    expect(rows[1]).toMatchObject({
      id: obras.id,
      version: 1,
      description: null,
    });
    await expect(listSpaces(asActor(member))).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("getSpaceDetail traz as pastas; outra organização é NOT_FOUND", async () => {
    const foreign = await foreignSpace();
    const { organizationId, admin, member } = await world();
    const space = await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Obras",
    });
    const b = await makeFolder(space, admin.id, "Fase B");
    const a = await makeFolder(space, admin.id, "Fase A");
    const detail = await getSpaceDetail(asActor(admin), space.id);
    expect(detail).toMatchObject({
      id: space.id,
      name: "Obras",
      archived: false,
    });
    expect(detail.folders).toEqual([
      { id: a.id, name: "Fase A", version: 1 },
      { id: b.id, name: "Fase B", version: 1 },
    ]);
    await expect(
      getSpaceDetail(asActor(admin), foreign.space.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      getSpaceDetail(asActor(member), space.id),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("listActiveSpacesWithFolders: só espaços ativos, para quem não é convidado", async () => {
    const { organizationId, admin, member, guest } = await world();
    const space = await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Obras",
    });
    await createSpace({
      organizationId,
      createdById: admin.id,
      name: "Antigo",
      archived: true,
    });
    const folder = await makeFolder(space, admin.id, "Fase 1");
    expect(await listActiveSpacesWithFolders(asActor(member))).toEqual([
      {
        id: space.id,
        name: "Obras",
        folders: [{ id: folder.id, name: "Fase 1" }],
      },
    ]);
    await expect(
      listActiveSpacesWithFolders(asActor(guest)),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

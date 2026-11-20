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
  addTeamMemberAction,
  createTeamAction,
  disableTeamAction,
  enableTeamAction,
  removeTeamMemberAction,
  updateTeamAction,
} from "@/server/teams/actions";
import {
  getTeamDetail,
  listActiveTeamsForSharing,
  listTeams,
} from "@/server/teams/queries";
import type { Role, UserStatus } from "@/lib/roles";
import {
  addMember,
  createOrganization,
  createProject,
  createSpace,
  createTeam,
  createUser,
  shareWith,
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
  const make = (role: Role, status?: UserStatus, name?: string) =>
    createUser({ organizationId, role, status, name });
  const master = await make("MASTER", "ACTIVE", "Mestre");
  const admin = await make("ADMIN", "ACTIVE", "Ada Adm");
  const member = await make("MEMBER", "ACTIVE", "Bia Integrante");
  const guest = await make("GUEST", "ACTIVE", "Gil Convidado");
  actAs(admin);
  return { org, organizationId, master, admin, member, guest, make };
}

async function auditOf(action: string) {
  return db.auditLog.findMany({
    where: { action },
    orderBy: { createdAt: "asc" },
  });
}

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("createTeamAction", () => {
  it("entrada válida cria a equipe na organização do ator e audita", async () => {
    const { organizationId, admin } = await world();
    const state = await createTeamAction(
      IDLE,
      form({ name: "  Engenharia  ", description: "Projetos elétricos" }),
    );
    expect(state).toMatchObject({ status: "success" });
    const team = await db.team.findFirstOrThrow();
    expect(team).toMatchObject({
      organizationId,
      name: "Engenharia",
      nameKey: "engenharia",
      description: "Projetos elétricos",
      createdById: admin.id,
      disabledAt: null,
    });
    const [log] = await auditOf("team.create");
    expect(log).toMatchObject({
      actorId: admin.id,
      entityType: "team",
      entityId: team.id,
      after: {
        name: "Engenharia",
        description: "Projetos elétricos",
        disabled: false,
      },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/equipes");
  });

  it("entrada inválida devolve erros por campo, preserva valores e não grava", async () => {
    await world();
    const state = await createTeamAction(
      IDLE,
      form({ name: "x", description: "y".repeat(501) }),
    );
    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.fieldErrors?.name).toBeDefined();
    expect(state.fieldErrors?.description).toBeDefined();
    expect(state.values?.name).toBe("x");
    expect(await db.team.count()).toBe(0);
  });

  it.each(["MEMBER", "GUEST"] as const)(
    "%s não cria equipe e nada é gravado",
    async (role) => {
      const { member, guest } = await world();
      actAs(role === "MEMBER" ? member : guest);
      const state = await createTeamAction(IDLE, form({ name: "Engenharia" }));
      expect(state).toMatchObject({
        status: "error",
        message: FORBIDDEN_MESSAGE,
      });
      expect(await db.team.count()).toBe(0);
      expect(await db.auditLog.count()).toBe(0);
    },
  );

  it("nome duplicado, sem diferenciar maiúsculas, aparece no campo", async () => {
    const { organizationId, admin } = await world();
    await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Engenharia",
    });
    const state = await createTeamAction(IDLE, form({ name: " ENGENHARIA " }));
    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.fieldErrors?.name?.[0]).toMatch(/já existe uma equipe/i);
    expect(await db.team.count()).toBe(1);
  });

  it("o mesmo nome em outra organização é permitido", async () => {
    const other = await createOrganization("Outra");
    const otherAdmin = await createUser({
      organizationId: other.id,
      role: "ADMIN",
    });
    await createTeam({
      organizationId: other.id,
      createdById: otherAdmin.id,
      name: "Engenharia",
    });
    await world();
    const state = await createTeamAction(IDLE, form({ name: "Engenharia" }));
    expect(state.status).toBe("success");
  });
});

describe("updateTeamAction", () => {
  it("entrada válida altera, incrementa a versão e audita antes e depois", async () => {
    const { organizationId, admin } = await world();
    const team = await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Eng",
    });
    const state = await updateTeamAction(
      IDLE,
      form({
        teamId: team.id,
        version: "1",
        name: "Engenharia",
        description: "",
      }),
    );
    expect(state.status).toBe("success");
    const updated = await db.team.findUniqueOrThrow({ where: { id: team.id } });
    expect(updated).toMatchObject({
      name: "Engenharia",
      nameKey: "engenharia",
      description: null,
      version: 2,
    });
    const [log] = await auditOf("team.update");
    expect(log).toMatchObject({
      entityId: team.id,
      before: { name: "Eng" },
      after: { name: "Engenharia" },
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/admin/equipes/${team.id}`);
  });

  it("entrada inválida devolve erros por campo", async () => {
    const { organizationId, admin } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    const state = await updateTeamAction(
      IDLE,
      form({ teamId: team.id, version: "0", name: "" }),
    );
    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.fieldErrors?.name).toBeDefined();
    expect(state.fieldErrors?.version).toBeDefined();
  });

  it("integrante não edita", async () => {
    const { organizationId, admin, member } = await world();
    const team = await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Eng",
    });
    actAs(member);
    const state = await updateTeamAction(
      IDLE,
      form({ teamId: team.id, version: "1", name: "Outra" }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(
      (await db.team.findUniqueOrThrow({ where: { id: team.id } })).name,
    ).toBe("Eng");
  });

  it("conflito de versão informa quem alterou e mantém os valores", async () => {
    const { organizationId, admin, master } = await world();
    const team = await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Eng",
    });
    await updateTeamAction(
      IDLE,
      form({ teamId: team.id, version: "1", name: "Engenharia" }),
    );
    actAs(master);
    const state = await updateTeamAction(
      IDLE,
      form({ teamId: team.id, version: "1", name: "Elétrica" }),
    );
    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.conflict?.by).toBe("Ada Adm");
    expect(state.values?.name).toBe("Elétrica");
    expect(
      (await db.team.findUniqueOrThrow({ where: { id: team.id } })).name,
    ).toBe("Engenharia");
  });

  it("nome de outra equipe é duplicado; manter o próprio nome não é", async () => {
    const { organizationId, admin } = await world();
    await createTeam({ organizationId, createdById: admin.id, name: "Obras" });
    const team = await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Eng",
    });
    const dup = await updateTeamAction(
      IDLE,
      form({ teamId: team.id, version: "1", name: "obras" }),
    );
    expect(dup.status === "error" && dup.fieldErrors?.name).toBeTruthy();
    const same = await updateTeamAction(
      IDLE,
      form({ teamId: team.id, version: "1", name: "ENG", description: "x" }),
    );
    expect(same.status).toBe("success");
  });

  it("equipe de outra organização responde como inexistente", async () => {
    const other = await createOrganization("Outra");
    const otherAdmin = await createUser({
      organizationId: other.id,
      role: "ADMIN",
    });
    const foreign = await createTeam({
      organizationId: other.id,
      createdById: otherAdmin.id,
      name: "Fora",
    });
    await world();
    const state = await updateTeamAction(
      IDLE,
      form({ teamId: foreign.id, version: "1", name: "Dentro" }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
  });
});

describe("disableTeamAction e enableTeamAction", () => {
  it("desativa e reativa com auditoria; repetir é estado inválido", async () => {
    const { organizationId, admin } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    expect(
      await disableTeamAction({ teamId: team.id, version: 1 }),
    ).toMatchObject({ status: "success" });
    const disabled = await db.team.findUniqueOrThrow({
      where: { id: team.id },
    });
    expect(disabled.disabledAt).not.toBeNull();
    expect(disabled.version).toBe(2);
    expect(
      await disableTeamAction({ teamId: team.id, version: 2 }),
    ).toMatchObject({
      status: "error",
      message: "Esta equipe já está desativada.",
    });

    expect(
      await enableTeamAction({ teamId: team.id, version: 2 }),
    ).toMatchObject({ status: "success" });
    expect(
      (await db.team.findUniqueOrThrow({ where: { id: team.id } })).disabledAt,
    ).toBeNull();
    expect(
      await enableTeamAction({ teamId: team.id, version: 3 }),
    ).toMatchObject({
      status: "error",
      message: "Esta equipe não está desativada.",
    });
    const [off] = await auditOf("team.disable");
    expect(off).toMatchObject({
      before: { disabled: false },
      after: { disabled: true },
    });
    const [on] = await auditOf("team.enable");
    expect(on).toMatchObject({
      before: { disabled: true },
      after: { disabled: false },
    });
  });

  it("entrada inválida e versão desatualizada", async () => {
    const { organizationId, admin } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    const invalid = await disableTeamAction({ teamId: team.id });
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
    const stale = await disableTeamAction({ teamId: team.id, version: 7 });
    expect(stale.status === "error" && stale.conflict).toBeTruthy();
  });

  it("integrante não desativa nem reativa", async () => {
    const { organizationId, admin, member } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    const off = await createTeam({
      organizationId,
      createdById: admin.id,
      disabled: true,
    });
    actAs(member);
    expect(
      await disableTeamAction({ teamId: team.id, version: 1 }),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    expect(
      await enableTeamAction({ teamId: off.id, version: 1 }),
    ).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("integrantes", () => {
  it("adiciona pessoa ativa ou pendente e audita", async () => {
    const { organizationId, admin, member, make } = await world();
    const pending = await make("MEMBER", "PENDING");
    const team = await createTeam({ organizationId, createdById: admin.id });
    for (const user of [member, pending])
      expect(
        await addTeamMemberAction({ teamId: team.id, userId: user.id }),
      ).toMatchObject({ status: "success" });
    const rows = await db.teamMember.findMany({ where: { teamId: team.id } });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ organizationId, addedById: admin.id });
    const logs = await auditOf("team.addMember");
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({
      entityType: "team",
      entityId: team.id,
      after: { userId: member.id, name: "Bia Integrante" },
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/admin/equipes/${team.id}`);
  });

  it("recusa convidado, desativado, duplicado e equipe desativada", async () => {
    const { organizationId, admin, member, guest, make } = await world();
    const disabledUser = await make("MEMBER", "DISABLED");
    const team = await createTeam({ organizationId, createdById: admin.id });
    const offTeam = await createTeam({
      organizationId,
      createdById: admin.id,
      disabled: true,
    });
    await addMember({
      organizationId,
      teamId: team.id,
      userId: member.id,
      addedById: admin.id,
    });

    expect(
      await addTeamMemberAction({ teamId: team.id, userId: guest.id }),
    ).toMatchObject({
      status: "error",
      message: "Convidados não entram em equipes.",
    });
    expect(
      await addTeamMemberAction({ teamId: team.id, userId: disabledUser.id }),
    ).toMatchObject({
      status: "error",
      message: "Pessoas desativadas não entram em equipes.",
    });
    expect(
      await addTeamMemberAction({ teamId: team.id, userId: member.id }),
    ).toMatchObject({
      status: "error",
      message: "Esta pessoa já é integrante da equipe.",
    });
    expect(
      await addTeamMemberAction({ teamId: offTeam.id, userId: member.id }),
    ).toMatchObject({
      status: "error",
      message: "Reative a equipe antes de adicionar integrantes.",
    });
    expect(await db.teamMember.count()).toBe(1);
    expect(await db.auditLog.count()).toBe(0);
  });

  it("pessoa ou equipe de outra organização responde como inexistente", async () => {
    const other = await createOrganization("Outra");
    const outsider = await createUser({
      organizationId: other.id,
      role: "MEMBER",
    });
    const foreignTeam = await createTeam({
      organizationId: other.id,
      createdById: outsider.id,
    });
    const { organizationId, admin, member } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    expect(
      await addTeamMemberAction({ teamId: team.id, userId: outsider.id }),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    expect(
      await addTeamMemberAction({ teamId: foreignTeam.id, userId: member.id }),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    expect(await db.teamMember.count()).toBe(0);
  });

  it("entrada inválida e integrante sem permissão", async () => {
    const { organizationId, admin, member } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    const invalid = await addTeamMemberAction({ teamId: team.id });
    expect(
      invalid.status === "error" && invalid.fieldErrors?.userId,
    ).toBeTruthy();
    const invalidRemove = await removeTeamMemberAction({ userId: member.id });
    expect(
      invalidRemove.status === "error" && invalidRemove.fieldErrors?.teamId,
    ).toBeTruthy();
    actAs(member);
    expect(
      await addTeamMemberAction({ teamId: team.id, userId: member.id }),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    await addMember({
      organizationId,
      teamId: team.id,
      userId: member.id,
      addedById: admin.id,
    });
    expect(
      await removeTeamMemberAction({ teamId: team.id, userId: member.id }),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    expect(await db.teamMember.count()).toBe(1);
  });

  it("remover integrante apaga o vínculo, audita e corta o acesso pela equipe (AC-02)", async () => {
    const { organizationId, admin, member, master } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    await addMember({
      organizationId,
      teamId: team.id,
      userId: member.id,
      addedById: admin.id,
    });
    const space = await createSpace({ organizationId, createdById: admin.id });
    const project = await createProject({
      organizationId,
      spaceId: space.id,
      managerId: master.id,
    });
    await shareWith({
      organizationId,
      projectId: project.id,
      createdById: master.id,
      teamId: team.id,
      level: "VIEW",
    });
    await expect(
      getProjectAccess(asActor(member), project.id),
    ).resolves.toBeTruthy();

    expect(
      await removeTeamMemberAction({ teamId: team.id, userId: member.id }),
    ).toMatchObject({ status: "success" });
    expect(await db.teamMember.count()).toBe(0);
    const [log] = await auditOf("team.removeMember");
    expect(log).toMatchObject({
      entityId: team.id,
      before: { userId: member.id, name: "Bia Integrante" },
    });
    await expect(
      getProjectAccess(asActor(member), project.id),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("remover quem não é integrante responde como inexistente", async () => {
    const { organizationId, admin, member } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    expect(
      await removeTeamMemberAction({ teamId: team.id, userId: member.id }),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
  });
});

describe("consultas de equipes", () => {
  it("listTeams ordena por nome, conta integrantes e ignora outras organizações", async () => {
    const other = await createOrganization("Outra");
    const outsider = await createUser({
      organizationId: other.id,
      role: "ADMIN",
    });
    await createTeam({
      organizationId: other.id,
      createdById: outsider.id,
      name: "Alheia",
    });
    const { organizationId, admin, member, master } = await world();
    const b = await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Obras",
    });
    await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Compras",
      disabled: true,
    });
    await addMember({
      organizationId,
      teamId: b.id,
      userId: member.id,
      addedById: admin.id,
    });
    await addMember({
      organizationId,
      teamId: b.id,
      userId: master.id,
      addedById: admin.id,
    });

    const rows = await listTeams(asActor(admin));
    expect(
      rows.map((row) => [row.name, row.memberCount, row.disabled]),
    ).toEqual([
      ["Compras", 0, true],
      ["Obras", 2, false],
    ]);
    expect(rows[1]).toMatchObject({ id: b.id, version: 1, description: null });
    await expect(listTeams(asActor(member))).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("getTeamDetail traz integrantes e candidatos elegíveis", async () => {
    const { organizationId, admin, member, master, guest, make } =
      await world();
    const pending = await make("MEMBER", "PENDING", "Caio Pendente");
    await make("MEMBER", "DISABLED", "Davi Desativado");
    const team = await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Eng",
    });
    await addMember({
      organizationId,
      teamId: team.id,
      userId: member.id,
      addedById: admin.id,
    });

    const detail = await getTeamDetail(asActor(admin), team.id);
    expect(detail).toMatchObject({
      id: team.id,
      name: "Eng",
      disabled: false,
      version: 1,
    });
    expect(detail.members).toEqual([
      {
        userId: member.id,
        name: "Bia Integrante",
        matricula: member.displayUsername,
        role: "MEMBER",
        status: "ACTIVE",
      },
    ]);
    const candidateIds = detail.candidates.map((c) => c.id);
    expect(candidateIds).toEqual([admin.id, pending.id, master.id]);
    expect(candidateIds).not.toContain(guest.id);
    expect(detail.candidates[0]).toEqual({
      id: admin.id,
      name: "Ada Adm",
      matricula: admin.displayUsername,
    });
  });

  it("getTeamDetail: outra organização ou inexistente é NOT_FOUND; integrante é FORBIDDEN", async () => {
    const other = await createOrganization("Outra");
    const outsider = await createUser({
      organizationId: other.id,
      role: "ADMIN",
    });
    const foreign = await createTeam({
      organizationId: other.id,
      createdById: outsider.id,
    });
    const { organizationId, admin, member } = await world();
    const team = await createTeam({ organizationId, createdById: admin.id });
    await expect(
      getTeamDetail(asActor(admin), foreign.id),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      getTeamDetail(asActor(admin), "nao-existe"),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(getTeamDetail(asActor(member), team.id)).rejects.toMatchObject(
      {
        code: "FORBIDDEN",
      },
    );
  });

  it("listActiveTeamsForSharing: só equipes ativas, para quem não é convidado", async () => {
    const { organizationId, admin, member, guest } = await world();
    const active = await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Eng",
    });
    await createTeam({
      organizationId,
      createdById: admin.id,
      name: "Off",
      disabled: true,
    });
    await addMember({
      organizationId,
      teamId: active.id,
      userId: member.id,
      addedById: admin.id,
    });
    expect(await listActiveTeamsForSharing(asActor(member))).toEqual([
      { id: active.id, name: "Eng", memberCount: 1 },
    ]);
    await expect(
      listActiveTeamsForSharing(asActor(guest)),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

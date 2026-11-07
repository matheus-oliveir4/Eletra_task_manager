import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  createUserAction,
  disableUserAction,
  issueAccessLinkAction,
  revokeAccessLinkAction,
  updateUserAction,
} from "@/server/users/actions";
import { updateProfileAction } from "@/server/auth/actions";
import { toErrorState } from "@/server/action-utils";
import { redirect } from "next/navigation";
import { createOrganization, createUser } from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function loginAs(role: "MASTER" | "ADMIN" | "MEMBER") {
  const org = await createOrganization();
  const user = await createUser({
    organizationId: org.id,
    role,
    name: `Pessoa ${role}`,
  });
  const current: CurrentUser = {
    ...user,
    organization: { name: org.name, timezone: org.timezone },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
  return { org, user };
}

beforeEach(() => vi.mocked(requireUser).mockReset());

describe("createUserAction", () => {
  it("entrada válida devolve o link de convite completo", async () => {
    await loginAs("ADMIN");
    const state = await createUserAction(
      IDLE,
      form({
        matricula: "n500",
        name: "Nina",
        role: "MEMBER",
        contactEmail: "",
      }),
    );
    expect(state.status).toBe("success");
    if (state.status !== "success") return;
    expect(state.data?.url).toMatch(
      /^http:\/\/localhost:3100\/convite\/[A-Za-z0-9_-]{43}$/,
    );
  });

  it("entrada inválida devolve erros por campo e preserva os valores", async () => {
    await loginAs("ADMIN");
    const state = await createUserAction(
      IDLE,
      form({ matricula: "a b", name: "", role: "MEMBER", contactEmail: "x" }),
    );
    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.fieldErrors?.matricula).toBeDefined();
    expect(state.fieldErrors?.name).toBeDefined();
    expect(state.fieldErrors?.contactEmail).toBeDefined();
    expect(state.values).toMatchObject({ matricula: "a b", contactEmail: "x" });
    expect(await db.user.count({ where: { role: "MEMBER" } })).toBe(0);
  });

  it("sem permissão devolve erro e não grava", async () => {
    await loginAs("MEMBER");
    const state = await createUserAction(
      IDLE,
      form({
        matricula: "n501",
        name: "Nina",
        role: "GUEST",
        contactEmail: "",
      }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: "Você não tem permissão para esta ação.",
    });
    expect(await db.user.count({ where: { username: "n501" } })).toBe(0);
  });

  it("matrícula duplicada aparece no campo", async () => {
    const { org } = await loginAs("ADMIN");
    await createUser({
      organizationId: org.id,
      role: "MEMBER",
      matricula: "dup1",
    });
    const state = await createUserAction(
      IDLE,
      form({
        matricula: "DUP1",
        name: "Outro",
        role: "MEMBER",
        contactEmail: "",
      }),
    );
    expect(state.status === "error" && state.fieldErrors?.matricula).toEqual([
      "Já existe um usuário com esta matrícula.",
    ]);
  });
});

describe("updateUserAction", () => {
  it("conflito de versão devolve quem alterou e mantém os valores", async () => {
    const { org } = await loginAs("MASTER");
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    await db.user.update({ where: { id: member.id }, data: { version: 5 } });
    const state = await updateUserAction(
      IDLE,
      form({
        userId: member.id,
        version: "1",
        name: "Novo Nome",
        role: "MEMBER",
        contactEmail: "",
      }),
    );
    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.conflict).toBeDefined();
    expect(state.values?.name).toBe("Novo Nome");
  });
});

describe("ações de linha", () => {
  it("adm desativa integrante; integrante não desativa ninguém", async () => {
    const { org } = await loginAs("ADMIN");
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    expect(
      await disableUserAction({ userId: member.id, version: 1 }),
    ).toMatchObject({ status: "success" });

    const other = await createUser({ organizationId: org.id, role: "GUEST" });
    const memberActor = await createUser({
      organizationId: org.id,
      role: "MEMBER",
    });
    vi.mocked(requireUser).mockResolvedValue({
      ...memberActor,
      organization: { name: org.name, timezone: org.timezone },
    });
    expect(
      await disableUserAction({ userId: other.id, version: 1 }),
    ).toMatchObject({ status: "error" });
  });

  it("entrada malformada é recusada", async () => {
    await loginAs("ADMIN");
    expect(await disableUserAction({ userId: "", version: "x" })).toMatchObject(
      { status: "error" },
    );
    expect(await revokeAccessLinkAction({})).toMatchObject({ status: "error" });
  });

  it("gerar link devolve URL de redefinição para usuário ativo", async () => {
    const { org } = await loginAs("ADMIN");
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    const state = await issueAccessLinkAction({ userId: member.id });
    expect(state.status === "success" && state.data?.url).toMatch(
      /\/redefinir-senha\//,
    );
  });
});

describe("updateProfileAction", () => {
  it("valida e atualiza o próprio nome", async () => {
    const { user } = await loginAs("MEMBER");
    expect(
      await updateProfileAction(IDLE, form({ version: "1", name: "" })),
    ).toMatchObject({ status: "error" });
    expect(
      await updateProfileAction(
        IDLE,
        form({ version: "1", name: "Nome Novo" }),
      ),
    ).toMatchObject({ status: "success" });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } })).name,
    ).toBe("Nome Novo");
  });
});

describe("toErrorState", () => {
  it("repropaga o redirect do Next em vez de virar estado de erro", () => {
    let redirectError: unknown;
    try {
      redirect("/login");
    } catch (error) {
      redirectError = error;
    }
    expect(redirectError).toBeDefined();
    expect(() => toErrorState(redirectError)).toThrow(redirectError as Error);
  });

  it("converte erro inesperado em mensagem genérica sem vazar detalhes", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const state = toErrorState(new Error("segredo interno"), { name: "x" });
    expect(state).toEqual({
      status: "error",
      message: "Não foi possível concluir a operação. Tente novamente.",
      values: { name: "x" },
    });
    spy.mockRestore();
  });
});

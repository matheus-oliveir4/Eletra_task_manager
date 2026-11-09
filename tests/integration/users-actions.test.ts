import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { APIError } from "better-auth/api";
import { auth } from "@/server/auth/auth";
import { FORBIDDEN_MESSAGE, INVALID_LINK_MESSAGE } from "@/server/errors";
import { hashToken } from "@/lib/tokens";
import {
  createUserAction,
  disableUserAction,
  enableUserAction,
  issueAccessLinkAction,
  revokeAccessLinkAction,
  updateUserAction,
} from "@/server/users/actions";
import {
  acceptAccessLinkAction,
  changeOwnPasswordAction,
  updateProfileAction,
} from "@/server/auth/actions";
import { issueAccessLink } from "@/server/users/access-links";
import { toErrorState } from "@/server/action-utils";
import { revalidatePath } from "next/cache";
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

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
});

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

describe("updateProfileAction: conflito de versão", () => {
  it("revalida /perfil, mantém o nome digitado e orienta a conferir o nome", async () => {
    await loginAs("MEMBER");
    vi.mocked(revalidatePath).mockClear();
    const state = await updateProfileAction(
      IDLE,
      form({ version: "99", name: "Nome Digitado" }),
    );
    expect(state).toMatchObject({
      status: "error",
      values: { name: "Nome Digitado" },
    });
    expect(state.status === "error" && state.message).toMatch(
      /^Seu perfil foi alterado em outra sessão\. Confira o nome e salve de novo\.$/,
    );
    expect(revalidatePath).toHaveBeenCalledWith("/perfil");
  });

  it("erro de validação não revalida", async () => {
    await loginAs("MEMBER");
    vi.mocked(revalidatePath).mockClear();
    await updateProfileAction(IDLE, form({ version: "1", name: "" }));
    expect(revalidatePath).not.toHaveBeenCalled();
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

const FORBIDDEN = { status: "error", message: FORBIDDEN_MESSAGE };

function actAs(
  actor: Awaited<ReturnType<typeof createUser>>,
  org: { name: string; timezone: string },
) {
  vi.mocked(requireUser).mockResolvedValue({
    ...actor,
    organization: { name: org.name, timezone: org.timezone },
  });
}

describe("permissões e entradas das demais ações", () => {
  it("updateUserAction: válido grava; inválido devolve campos; integrante é recusado", async () => {
    const { org } = await loginAs("MASTER");
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    const ok = await updateUserAction(
      IDLE,
      form({
        userId: member.id,
        version: "1",
        name: "Nome Editado",
        role: "GUEST",
        contactEmail: "",
      }),
    );
    expect(ok).toMatchObject({ status: "success" });
    expect(
      await db.user.findUniqueOrThrow({ where: { id: member.id } }),
    ).toMatchObject({ name: "Nome Editado", role: "GUEST" });

    const bad = await updateUserAction(
      IDLE,
      form({
        userId: member.id,
        version: "2",
        name: "",
        role: "GUEST",
        contactEmail: "",
      }),
    );
    expect(bad.status === "error" && bad.fieldErrors?.name).toBeDefined();

    actAs(await createUser({ organizationId: org.id, role: "MEMBER" }), org);
    expect(
      await updateUserAction(
        IDLE,
        form({
          userId: member.id,
          version: "2",
          name: "Hack",
          role: "GUEST",
          contactEmail: "",
        }),
      ),
    ).toMatchObject(FORBIDDEN);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).name,
    ).toBe("Nome Editado");
  });

  it("enableUserAction: reativa; entrada inválida; sem permissão", async () => {
    const { org } = await loginAs("ADMIN");
    const member = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      status: "DISABLED",
    });
    expect(
      await enableUserAction({ userId: member.id, version: 1 }),
    ).toMatchObject({ status: "success" });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: member.id } })).status,
    ).not.toBe("DISABLED");
    expect(
      await enableUserAction({ userId: member.id, version: 0 }),
    ).toMatchObject({ status: "error" });

    const disabled = await createUser({
      organizationId: org.id,
      role: "MEMBER",
      status: "DISABLED",
    });
    actAs(await createUser({ organizationId: org.id, role: "MEMBER" }), org);
    expect(
      await enableUserAction({ userId: disabled.id, version: 1 }),
    ).toMatchObject(FORBIDDEN);
  });

  it("disableUserAction: integrante recebe a mensagem de permissão", async () => {
    const { org } = await loginAs("MEMBER");
    const target = await createUser({ organizationId: org.id, role: "GUEST" });
    expect(
      await disableUserAction({ userId: target.id, version: 1 }),
    ).toMatchObject(FORBIDDEN);
  });

  it("issueAccessLinkAction: entrada inválida e sem permissão", async () => {
    const { org } = await loginAs("MEMBER");
    const target = await createUser({ organizationId: org.id, role: "GUEST" });
    expect(await issueAccessLinkAction({})).toMatchObject({ status: "error" });
    expect(await issueAccessLinkAction({ userId: target.id })).toMatchObject(
      FORBIDDEN,
    );
  });

  it("revokeAccessLinkAction: integrante é recusado; adm revoga", async () => {
    const { org, user: admin } = await loginAs("ADMIN");
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    await issueAccessLink(admin, { userId: member.id });
    const link = await db.accessLink.findFirstOrThrow({
      where: { userId: member.id },
    });

    actAs(await createUser({ organizationId: org.id, role: "MEMBER" }), org);
    expect(await revokeAccessLinkAction({ linkId: link.id })).toMatchObject(
      FORBIDDEN,
    );
    expect(
      (await db.accessLink.findUniqueOrThrow({ where: { id: link.id } }))
        .status,
    ).toBe("PENDING");

    actAs(admin, org);
    expect(await revokeAccessLinkAction({ linkId: link.id })).toMatchObject({
      status: "success",
    });
    expect(
      (await db.accessLink.findUniqueOrThrow({ where: { id: link.id } }))
        .status,
    ).toBe("REVOKED");
  });

  it("o redirect lançado por requireUser propaga para fora da ação", async () => {
    let redirectError: unknown;
    try {
      redirect("/login");
    } catch (error) {
      redirectError = error;
    }
    vi.mocked(requireUser).mockImplementation(() => {
      throw redirectError;
    });
    const fromCreate = await createUserAction(
      IDLE,
      form({ matricula: "n9", name: "Ana", role: "MEMBER" }),
    ).catch((error: unknown) => error);
    const fromDisable = await disableUserAction({
      userId: "x",
      version: 1,
    }).catch((error: unknown) => error);
    expect(fromCreate).toBe(redirectError);
    expect(fromDisable).toBe(redirectError);
  });
});

describe("acceptAccessLinkAction", () => {
  const goodPassword = {
    password: "senhaforte123",
    confirmPassword: "senhaforte123",
  };

  it("finalidade forjada ou token malformado: link inválido, sem consultar o banco", async () => {
    const spy = vi.spyOn(db.accessLink, "findUnique");
    expect(
      await acceptAccessLinkAction(
        "ADMIN",
        "A".repeat(43),
        IDLE,
        form(goodPassword),
      ),
    ).toEqual({ status: "error", message: INVALID_LINK_MESSAGE });
    expect(
      await acceptAccessLinkAction("INVITE", "curto", IDLE, form(goodPassword)),
    ).toEqual({ status: "error", message: INVALID_LINK_MESSAGE });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("senha fraca devolve erro por campo e o link continua pendente", async () => {
    const { org, user: admin } = await loginAs("ADMIN");
    const member = await createUser({ organizationId: org.id, role: "MEMBER" });
    const link = await issueAccessLink(admin, { userId: member.id });
    const state = await acceptAccessLinkAction(
      link.purpose,
      link.token,
      IDLE,
      form({ password: "curta", confirmPassword: "curta" }),
    );
    expect(
      state.status === "error" && state.fieldErrors?.password,
    ).toBeDefined();
    const row = await db.accessLink.findUniqueOrThrow({
      where: { tokenHash: hashToken(link.token) },
    });
    expect(row.status).toBe("PENDING");
  });
});

describe("changeOwnPasswordAction", () => {
  const input = {
    currentPassword: "senhaatual123",
    password: "senhanova1234",
    confirmPassword: "senhanova1234",
  };
  const invalidPassword = () =>
    new APIError("BAD_REQUEST", {
      message: "Invalid password",
      code: "INVALID_PASSWORD",
    });

  it("senha atual incorreta vira erro de campo, registra a falha e bloqueia na 6ª tentativa", async () => {
    const { user } = await loginAs("MEMBER");
    const change = vi
      .spyOn(auth.api, "changePassword")
      .mockRejectedValue(invalidPassword());
    for (let i = 0; i < 5; i += 1) {
      expect(await changeOwnPasswordAction(IDLE, form(input))).toMatchObject({
        status: "error",
        fieldErrors: { currentPassword: ["Senha atual incorreta."] },
      });
    }
    expect(
      (
        await db.rateLimit.findUniqueOrThrow({
          where: { key: `change-password:${user.id}` },
        })
      ).count,
    ).toBe(5);
    change.mockClear();
    expect(await changeOwnPasswordAction(IDLE, form(input))).toMatchObject({
      status: "error",
      message: expect.stringContaining("Muitas tentativas"),
    });
    expect(change).not.toHaveBeenCalled();
    change.mockRestore();
  });

  it("sucesso limpa o contador e grava auditoria", async () => {
    const { user } = await loginAs("MEMBER");
    await db.rateLimit.create({
      data: {
        key: `change-password:${user.id}`,
        count: 3,
        lastRequest: BigInt(Date.now()),
      },
    });
    const change = vi
      .spyOn(auth.api, "changePassword")
      .mockResolvedValue({} as never);
    expect(await changeOwnPasswordAction(IDLE, form(input))).toMatchObject({
      status: "success",
    });
    expect(await db.rateLimit.count()).toBe(0);
    expect(
      await db.auditLog.count({ where: { action: "user.changeOwnPassword" } }),
    ).toBe(1);
    change.mockRestore();
  });

  it("requisições paralelas não ultrapassam o limite de tentativas", async () => {
    await loginAs("MEMBER");
    const change = vi
      .spyOn(auth.api, "changePassword")
      .mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        throw invalidPassword();
      });
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        changeOwnPasswordAction(IDLE, form(input)),
      ),
    );
    expect(change.mock.calls.length).toBeLessThanOrEqual(5);
    const blocked = results.filter(
      (r) => r.status === "error" && r.message.includes("Muitas tentativas"),
    );
    expect(blocked.length).toBeGreaterThanOrEqual(5);
    change.mockRestore();
  });

  it("falha ao limpar o contador não esconde a troca de senha bem-sucedida", async () => {
    const { user } = await loginAs("MEMBER");
    const change = vi
      .spyOn(auth.api, "changePassword")
      .mockResolvedValue({} as never);
    const clear = vi
      .spyOn(db.rateLimit, "deleteMany")
      .mockRejectedValue(new Error("boom"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await changeOwnPasswordAction(IDLE, form(input))).toMatchObject({
      status: "success",
    });
    expect(log).toHaveBeenCalledWith(
      "Falha ao limpar tentativas de troca de senha",
      {
        userId: user.id,
      },
    );
    clear.mockRestore();
    log.mockRestore();
    change.mockRestore();
  });

  it("falha na auditoria não esconde a troca de senha bem-sucedida", async () => {
    await loginAs("MEMBER");
    const change = vi
      .spyOn(auth.api, "changePassword")
      .mockResolvedValue({} as never);
    const audit = vi
      .spyOn(db.auditLog, "create")
      .mockRejectedValue(new Error("boom"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await changeOwnPasswordAction(IDLE, form(input))).toMatchObject({
      status: "success",
    });
    expect(log).toHaveBeenCalledWith(
      "Falha ao auditar troca de senha",
      expect.any(Object),
    );
    audit.mockRestore();
    log.mockRestore();
    change.mockRestore();
  });

  it("401 redireciona para o login; outros erros viram mensagem genérica", async () => {
    await loginAs("MEMBER");
    const change = vi
      .spyOn(auth.api, "changePassword")
      .mockRejectedValueOnce(new APIError("UNAUTHORIZED", { message: "x" }));
    await expect(
      changeOwnPasswordAction(IDLE, form(input)),
    ).rejects.toMatchObject({ digest: expect.stringContaining("/login") });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    change.mockRejectedValueOnce(
      new APIError("BAD_REQUEST", {
        message: "outro",
        code: "PASSWORD_TOO_SHORT",
      }),
    );
    expect(await changeOwnPasswordAction(IDLE, form(input))).toMatchObject({
      status: "error",
      message: "Não foi possível concluir a operação. Tente novamente.",
    });
    log.mockRestore();
    change.mockRestore();
  });
});

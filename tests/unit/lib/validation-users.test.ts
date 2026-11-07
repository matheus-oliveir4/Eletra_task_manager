import { describe, expect, it } from "vitest";
import {
  accessLinkArgsSchema,
  changeOwnPasswordSchema,
  createUserSchema,
  setPasswordSchema,
  userVersionSchema,
} from "@/lib/validation/users";

describe("validação de usuários", () => {
  it("aceita cadastro válido e converte e-mail vazio em null", () => {
    const result = createUserSchema.parse({
      matricula: " 12345 ",
      name: " Ana Souza ",
      role: "MEMBER",
      contactEmail: "",
    });
    expect(result).toEqual({
      matricula: "12345",
      name: "Ana Souza",
      role: "MEMBER",
      contactEmail: null,
    });
  });
  it("e-mail de contato é aparado; só espaços vira null", () => {
    const base = { matricula: "123", name: "Ana", role: "MEMBER" } as const;
    expect(
      createUserSchema.parse({ ...base, contactEmail: " " }).contactEmail,
    ).toBeNull();
    expect(
      createUserSchema.parse({ ...base, contactEmail: " ana@eletra.com.br " })
        .contactEmail,
    ).toBe("ana@eletra.com.br");
    expect(createUserSchema.parse({ ...base }).contactEmail).toBeNull();
  });
  it("não permite atribuir MASTER", () => {
    expect(
      createUserSchema.safeParse({
        matricula: "123",
        name: "Ana",
        role: "MASTER",
        contactEmail: "",
      }).success,
    ).toBe(false);
  });
  it("recusa matrícula com espaço interno", () => {
    const result = createUserSchema.safeParse({
      matricula: "12 34",
      name: "Ana",
      role: "MEMBER",
      contactEmail: "",
    });
    expect(result.success).toBe(false);
  });
  it("exige senha de 10 a 128 caracteres e confirmação igual", () => {
    expect(
      setPasswordSchema.safeParse({
        password: "curta",
        confirmPassword: "curta",
      }).success,
    ).toBe(false);
    expect(
      setPasswordSchema.safeParse({
        password: "x".repeat(129),
        confirmPassword: "x".repeat(129),
      }).success,
    ).toBe(false);
    const mismatch = setPasswordSchema.safeParse({
      password: "senha-valida-1",
      confirmPassword: "outra-senha-1",
    });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0]?.path).toEqual(["confirmPassword"]);
    expect(
      setPasswordSchema.safeParse({
        password: "senha-valida-1",
        confirmPassword: "senha-valida-1",
      }).success,
    ).toBe(true);
  });
});

describe("argumentos do link de acesso", () => {
  const token = "A".repeat(43);
  it("aceita finalidade válida e token de 43 caracteres base64url", () => {
    expect(
      accessLinkArgsSchema.safeParse({ purpose: "INVITE", token }).success,
    ).toBe(true);
    expect(
      accessLinkArgsSchema.safeParse({
        purpose: "PASSWORD_RESET",
        token: `${"a-_".repeat(14)}a`,
      }).success,
    ).toBe(true);
  });
  it("recusa finalidade forjada e token malformado", () => {
    expect(
      accessLinkArgsSchema.safeParse({ purpose: "ADMIN", token }).success,
    ).toBe(false);
    expect(
      accessLinkArgsSchema.safeParse({ purpose: "INVITE", token: "curto" })
        .success,
    ).toBe(false);
    expect(
      accessLinkArgsSchema.safeParse({ purpose: "INVITE", token: `${token}x` })
        .success,
    ).toBe(false);
    expect(
      accessLinkArgsSchema.safeParse({
        purpose: "INVITE",
        token: `${"A".repeat(42)}+`,
      }).success,
    ).toBe(false);
  });
});

describe("limites", () => {
  it("senha atual tem tamanho máximo", () => {
    const base = {
      password: "umasenhalonga1",
      confirmPassword: "umasenhalonga1",
    };
    expect(
      changeOwnPasswordSchema.safeParse({
        ...base,
        currentPassword: "x".repeat(129),
      }).success,
    ).toBe(false);
    expect(
      changeOwnPasswordSchema.safeParse({
        ...base,
        currentPassword: "x".repeat(128),
      }).success,
    ).toBe(true);
  });
  it("versão não passa do inteiro de 32 bits", () => {
    expect(
      userVersionSchema.safeParse({ userId: "u", version: 2_147_483_647 })
        .success,
    ).toBe(true);
    expect(
      userVersionSchema.safeParse({ userId: "u", version: 2_147_483_648 })
        .success,
    ).toBe(false);
  });
});

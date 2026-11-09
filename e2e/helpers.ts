import { expect, type Browser, type Page } from "@playwright/test";

export const MASTER = {
  matricula: "E2E0001",
  name: "Marta Master",
  password: "senha-master-e2e-1",
};
export const MASTER_STATE = "e2e/.auth/master.json";

export type TestUser = {
  matricula: string;
  name: string;
  password: string;
};

export async function login(page: Page, matricula: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Matrícula").fill(matricula);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

export async function setPasswordViaLink(
  page: Page,
  url: string,
  password: string,
) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByLabel("Nova senha", { exact: true }).fill(password);
  await page.getByLabel("Confirme a senha").fill(password);
  await page
    .getByRole("button", { name: /Definir senha|Salvar nova senha/ })
    .click();
  await expect(page).toHaveURL(/\/inicio$/);
}

/** Cada teste cadastra sua própria pessoa; só o master do setup é compartilhado. */
export async function createViaMaster(
  browser: Browser,
  user: TestUser,
  role: string,
) {
  const context = await browser.newContext({ storageState: MASTER_STATE });
  try {
    const page = await context.newPage();
    await page.goto("/admin/usuarios");
    await page.getByRole("button", { name: "Novo usuário" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Matrícula").fill(user.matricula);
    await dialog.getByLabel("Nome", { exact: true }).fill(user.name);
    await dialog.getByLabel("Papel").selectOption(role);
    await dialog
      .getByRole("button", { name: "Cadastrar e gerar convite" })
      .click();
    const linkField = dialog.getByLabel("Link de acesso");
    await expect(linkField).toHaveValue(/\/convite\//);
    return await linkField.inputValue();
  } finally {
    await context.close();
  }
}

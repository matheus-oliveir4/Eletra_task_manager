import { expect, test } from "@playwright/test";
import {
  chooseOption,
  createViaMaster,
  login,
  MASTER,
  MASTER_STATE,
  setPasswordViaLink,
  type TestUser,
} from "./helpers";
import { matriculaForRetry } from "./identity";

const user = (suffix: string, name: string, retry: number): TestUser => ({
  matricula: matriculaForRetry(`E2E1${suffix}`, retry),
  name,
  password: `senha-e2e-${suffix}-segura`,
});

test("convite ativa conta pelo POST nativo sem JavaScript e só pode ser usado uma vez", async ({
  browser,
}, testInfo) => {
  const member = user("001", "Igor Integrante", testInfo.retry);
  const link = await createViaMaster(browser, member, "MEMBER");
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await setPasswordViaLink(page, link, member.password);
    await expect(
      page.getByRole("heading", { level: 1, name: "Olá, Igor" }),
    ).toBeVisible();
    await context.clearCookies();
    await page.goto(link);
    await expect(
      page.getByRole("heading", { level: 1, name: "Link indisponível" }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("master copia o convite gerado", async ({ browser }, testInfo) => {
  const member = user("008", "Fábio Integrante", testInfo.retry);
  const context = await browser.newContext({ storageState: MASTER_STATE });
  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const page = await context.newPage();
    await page.goto("/admin/usuarios");
    await page.getByRole("button", { name: "Novo usuário" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Matrícula").fill(member.matricula);
    await dialog.getByLabel("Nome", { exact: true }).fill(member.name);
    await chooseOption(page, dialog.getByLabel("Papel"), "Integrante");
    await dialog
      .getByRole("button", { name: "Cadastrar e gerar convite" })
      .click();
    const link = await dialog.getByLabel("Link de acesso").inputValue();
    expect(link).toContain("/convite/");
    await dialog.getByRole("button", { name: "Copiar" }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied === link).toBe(true);
  } finally {
    await context.close();
  }
});

test("senha incorreta recebe mensagem genérica", async ({
  browser,
  page,
}, testInfo) => {
  const member = user("002", "Bia Integrante", testInfo.retry);
  const link = await createViaMaster(browser, member, "MEMBER");
  await setPasswordViaLink(page, link, member.password);
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Matrícula").fill(member.matricula);
  await page.getByLabel("Senha", { exact: true }).fill("senha-errada-123");
  // Primeiro login da suíte: no next dev frio do CI, compilar a rota passava dos 5 s da asserção.
  // Espera a resposta do servidor antes de conferir a mensagem.
  const response = page.waitForResponse((r) =>
    r.url().includes("/api/auth/sign-in/username"),
  );
  await page.getByRole("button", { name: "Entrar" }).click();
  expect((await response).status()).toBe(401);
  await expect(page.locator("[data-form-message]")).toHaveText(
    "Matrícula ou senha inválidas.",
  );
});

test("login aceita matrícula minúscula e navegação por teclado", async ({
  browser,
  page,
}, testInfo) => {
  const member = user("003", "Caio Integrante", testInfo.retry);
  const link = await createViaMaster(browser, member, "MEMBER");
  await setPasswordViaLink(page, link, member.password);
  await page.context().clearCookies();
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  await page.getByLabel("Matrícula").focus();
  await page.keyboard.type(member.matricula.toLowerCase());
  await page.keyboard.press("Tab");
  await page.keyboard.type(member.password);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/inicio$/);
});

test("troca de senha mantém a pessoa no perfil e permite entrar com senha nova", async ({
  browser,
  page,
}, testInfo) => {
  const member = user("004", "Duda Integrante", testInfo.retry);
  const link = await createViaMaster(browser, member, "MEMBER");
  await setPasswordViaLink(page, link, member.password);
  await page.goto("/perfil");
  const newPassword = "nova-senha-e2e-004-segura";
  await page.getByLabel("Senha atual").fill(member.password);
  await page.getByLabel("Nova senha", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirme a nova senha").fill(newPassword);
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  await expect(page.getByRole("status")).toContainText("Senha alterada");
  await page.context().clearCookies();
  await login(page, member.matricula, newPassword);
});

test("desativação encerra a sessão imediatamente e impede novo login", async ({
  browser,
}, testInfo) => {
  const member = user("005", "Eva Integrante", testInfo.retry);
  const sameName = user("009", member.name, testInfo.retry);
  await createViaMaster(browser, sameName, "MEMBER");
  const link = await createViaMaster(browser, member, "MEMBER");
  const memberContext = await browser.newContext();
  const masterContext = await browser.newContext({
    storageState: MASTER_STATE,
  });
  try {
    const memberPage = await memberContext.newPage();
    await setPasswordViaLink(memberPage, link, member.password);
    const masterPage = await masterContext.newPage();
    await masterPage.goto("/admin/usuarios");
    const rowFor = (matricula: string) =>
      masterPage.locator("table tbody tr").filter({
        has: masterPage.getByRole("cell", { name: matricula, exact: true }),
      });
    await expect(rowFor(member.matricula)).toHaveCount(1);
    await expect(rowFor(sameName.matricula)).toHaveCount(1);
    await rowFor(member.matricula)
      .getByRole("button", { name: `Ações para ${member.name}` })
      .click();
    await masterPage.getByRole("menuitem", { name: "Desativar" }).click();
    await masterPage
      .getByRole("alertdialog")
      .getByRole("button", { name: "Desativar" })
      .click();
    await expect(masterPage.getByText("Usuário desativado")).toBeVisible();
    await masterPage.reload();
    await expect(
      rowFor(member.matricula).getByText("Desativado", { exact: true }),
    ).toBeVisible();
    await expect(
      rowFor(sameName.matricula).getByText("Pendente", { exact: true }),
    ).toBeVisible();
    await memberPage.reload();
    await expect(memberPage).toHaveURL(/\/login$/);
    await memberPage.getByLabel("Matrícula").fill(member.matricula);
    await memberPage.getByLabel("Senha", { exact: true }).fill(member.password);
    await memberPage.getByRole("button", { name: "Entrar" }).click();
    await expect(memberPage.locator("[data-form-message]")).toHaveText(
      "Matrícula ou senha inválidas.",
    );
  } finally {
    await memberContext.close();
    await masterContext.close();
  }
});

for (const input of ["click", "keyboard"] as const) {
  test(`Sair pelo menu com ${input === "click" ? "clique" : "teclado"}`, async ({
    browser,
    page,
  }, testInfo) => {
    const member = user(
      input === "click" ? "006" : "007",
      `Pessoa ${input}`,
      testInfo.retry,
    );
    const link = await createViaMaster(browser, member, "MEMBER");
    await setPasswordViaLink(page, link, member.password);
    const initials = member.name
      .split(" ")
      .slice(0, 2)
      .map((part) => part[0])
      .join("");
    const trigger = page.getByRole("button", {
      name: `${initials} ${member.name} — menu do usuário`,
    });
    if (input === "click") {
      await trigger.click();
      await page.getByRole("menuitem", { name: "Sair" }).click();
    } else {
      await trigger.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("menuitem", { name: "Sair" })).toBeFocused();
      await page.keyboard.press("Enter");
    }
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/perfil");
    await expect(page).toHaveURL(/\/login$/);
  });
}

test("master do setup permanece disponível", async ({ browser }) => {
  const context = await browser.newContext({ storageState: MASTER_STATE });
  try {
    const page = await context.newPage();
    await page.goto("/inicio");
    await expect(
      page.getByRole("heading", { level: 1, name: "Olá, Marta" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: `MM ${MASTER.name} — menu do usuário` }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("login sem JavaScript não envia matrícula nem senha pela URL", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/login");
    await page.getByLabel("Matrícula").fill("EL-SEM-JS");
    await page.getByLabel("Senha", { exact: true }).fill("segredo-na-url-123");
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeDisabled();
    await page.getByLabel("Senha", { exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/login$/);
    const url = page.url();
    expect(url).not.toContain("password");
    expect(url).not.toContain("segredo-na-url-123");
    expect(url).not.toContain("EL-SEM-JS");
  } finally {
    await context.close();
  }
});

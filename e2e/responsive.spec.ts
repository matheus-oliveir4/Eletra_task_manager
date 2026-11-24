import { expect, test } from "@playwright/test";
import {
  createProjectViaUi,
  createSpaceViaMaster,
  MASTER_STATE,
} from "./helpers";

test.use({ storageState: MASTER_STATE });

/** Um projeto do master, para conferir a visão geral e as configurações no celular. */
let projectId = "";
test.beforeAll(async ({ browser }) => {
  const space = `Espaço Celular ${Date.now()}`;
  await createSpaceViaMaster(browser, space);
  const context = await browser.newContext({ storageState: MASTER_STATE });
  projectId = await createProjectViaUi(
    await context.newPage(),
    `Projeto Celular ${Date.now()}`,
    space,
  );
  await context.close();
});

const PATHS: [string, () => string][] = [
  ["/inicio", () => "/inicio"],
  ["/perfil", () => "/perfil"],
  ["/admin/usuarios", () => "/admin/usuarios"],
  ["/admin/equipes", () => "/admin/equipes"],
  ["/admin/espacos", () => "/admin/espacos"],
  ["/projetos", () => "/projetos"],
  ["/projetos/novo", () => "/projetos/novo"],
  ["/projetos/[id]", () => `/projetos/${projectId}`],
  [
    "/projetos/[id]/configuracoes",
    () => `/projetos/${projectId}/configuracoes`,
  ],
];

for (const [label, path] of PATHS) {
  test(`${label} sem rolagem horizontal no celular`, async ({ page }) => {
    await page.goto(path());
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("menu deslizante abre e navega", async ({ page }) => {
  await page.goto("/inicio");
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Usuários" })
    .click();
  await expect(page).toHaveURL(/\/admin\/usuarios$/);
});

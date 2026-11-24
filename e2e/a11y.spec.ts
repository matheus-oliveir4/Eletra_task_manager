import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  createProjectViaUi,
  createSpaceViaMaster,
  MASTER_STATE,
} from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function seriousViolations(page: Page, theme: "light" | "dark") {
  if (theme === "dark") {
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  } else {
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  }
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(
      ({ id, nodes }) =>
        `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`,
    );
}

/** Um projeto do master, para auditar a visão geral e as configurações. */
let projectId = "";
test.beforeAll(async ({ browser }) => {
  const space = `Espaço A11y ${Date.now()}`;
  await createSpaceViaMaster(browser, space);
  const context = await browser.newContext({ storageState: MASTER_STATE });
  projectId = await createProjectViaUi(
    await context.newPage(),
    `Projeto A11y ${Date.now()}`,
    space,
  );
  await context.close();
});

const MASTER_PATHS: [string, () => string][] = [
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

for (const theme of ["light", "dark"] as const) {
  test.describe(`tema ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme,
      );
    });

    test("login sem violações sérias", async ({ page }) => {
      await page.goto("/login");
      expect(await seriousViolations(page, theme)).toEqual([]);
    });

    test.describe("logado como master", () => {
      test.use({ storageState: MASTER_STATE });
      for (const [label, path] of MASTER_PATHS) {
        test(`${label} sem violações sérias`, async ({ page }) => {
          await page.goto(path());
          await expect(page.locator("main h1")).toBeVisible();
          expect(await seriousViolations(page, theme)).toEqual([]);
        });
      }
    });
  });
}

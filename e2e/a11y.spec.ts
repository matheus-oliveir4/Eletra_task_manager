import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  createProjectViaUi,
  createSpaceViaMaster,
  MASTER_STATE,
  seedTaskDetailViaUi,
} from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function seriousViolations(
  page: Page,
  theme: "light" | "dark",
  disableRules: string[] = [],
) {
  if (theme === "dark") {
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  } else {
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  }
  const results = await new AxeBuilder({ page })
    .withTags(TAGS)
    .disableRules(disableRules)
    .analyze();
  return results.violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(
      ({ id, nodes }) =>
        `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`,
    );
}

/** Um projeto do master com uma tarefa completa, para auditar as telas do projeto e de tarefas. */
let projectId = "";
let taskNumber = 0;
test.beforeAll(async ({ browser }) => {
  const space = `Espaço A11y ${Date.now()}`;
  await createSpaceViaMaster(browser, space);
  const context = await browser.newContext({ storageState: MASTER_STATE });
  const page = await context.newPage();
  projectId = await createProjectViaUi(
    page,
    `Projeto A11y ${Date.now()}`,
    space,
  );
  taskNumber = await seedTaskDetailViaUi(page, projectId);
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
  ["/projetos/[id]/tarefas", () => `/projetos/${projectId}/tarefas`],
  ["/projetos/[id]/tarefas/nova", () => `/projetos/${projectId}/tarefas/nova`],
  [
    "/projetos/[id]/tarefas/[numero]",
    () => `/projetos/${projectId}/tarefas/${taskNumber}`,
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

      test.describe("barra lateral recolhida", () => {
        test.beforeEach(async ({ context, baseURL }) => {
          await context.addCookies([
            { name: "eletra-barra", value: "recolhida", url: baseURL },
          ]);
        });

        for (const [label, path] of [
          ["/projetos", () => "/projetos"],
          ["/projetos/[id]/tarefas", () => `/projetos/${projectId}/tarefas`],
        ] as const) {
          test(`${label} sem violações sérias`, async ({ page }) => {
            await page.goto(path());
            await expect(page.locator("main h1")).toBeVisible();
            await expect(page.locator("#barra-lateral")).toHaveAttribute(
              "data-state",
              "recolhida",
            );
            expect(await seriousViolations(page, theme)).toEqual([]);
          });
        }
      });

      // As listas dos seletores abrem num portal: o axe só as vê abertas.
      test("listas abertas de Prioridade e Responsável sem violações sérias", async ({
        page,
      }) => {
        await page.goto(`/projetos/${projectId}/tarefas/nova`);
        await page.getByLabel("Prioridade").click();
        await expect(page.getByRole("listbox")).toBeVisible();
        // Com a lista aberta, o Radix marca o resto da página com aria-hidden e prende o foco na lista
        // (Tab não sai dela); o axe acusa aria-hidden-focus nos elementos focáveis ocultos, que o
        // teclado não alcança. Só esta regra fica de fora, só nesta checagem.
        expect(
          await seriousViolations(page, theme, ["aria-hidden-focus"]),
        ).toEqual([]);
        await page.keyboard.press("Escape");
        await page.getByLabel("Responsável (opcional)").click();
        await expect(
          page.getByPlaceholder("Buscar por nome", { exact: true }),
        ).toBeFocused();
        expect(await seriousViolations(page, theme)).toEqual([]);
      });
    });
  });
}

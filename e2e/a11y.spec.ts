import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  addTaskToSprintViaUi,
  chooseOption,
  createProjectViaUi,
  createSpaceViaMaster,
  createSprintViaUi,
  createTaskViaUi,
  MASTER_STATE,
  openSprintViaUi,
  openTab,
  seedTask03bViaUi,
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
  // O Next entrega o <title> (generateMetadata) depois do corpo e pode refazê-lo depois de uma Server Action:
  // o axe só deve olhar quando ele já chegou.
  await expect(page).toHaveTitle(/\S/);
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

/**
 * Um projeto do master com uma tarefa completa (inclusive etiqueta, campo e dependência da 03b), para
 * auditar as telas do projeto e de tarefas.
 */
let projectId = "";
let taskNumber = 0;
let sprintId = "";
test.beforeAll(async ({ browser }) => {
  // Muitas telas compiladas na hora no `next dev`.
  test.setTimeout(180_000);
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
  await seedTask03bViaUi(page, projectId, taskNumber);
  // Uma sprint com uma tarefa, para auditar a página da sprint e a tela de encerrar com pendência.
  await createTaskViaUi(page, projectId, { title: "Tarefa da sprint" });
  await createSprintViaUi(page, projectId, { name: "Sprint Auditoria" });
  await addTaskToSprintViaUi(
    page,
    projectId,
    "Tarefa da sprint",
    "Sprint Auditoria",
  );
  sprintId = await openSprintViaUi(page, projectId, "Sprint Auditoria");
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
  ["/projetos/[id]/backlog", () => `/projetos/${projectId}/backlog`],
  ["/projetos/[id]/sprints", () => `/projetos/${projectId}/sprints`],
  [
    "/projetos/[id]/sprints/[sprintId]",
    () => `/projetos/${projectId}/sprints/${sprintId}`,
  ],
  [
    "/projetos/[id]/sprints/[sprintId]/encerrar",
    () => `/projetos/${projectId}/sprints/${sprintId}/encerrar`,
  ],
  ["/projetos/[id]/tarefas/nova", () => `/projetos/${projectId}/tarefas/nova`],
  [
    "/projetos/[id]/tarefas/[numero]",
    () => `/projetos/${projectId}/tarefas/${taskNumber}`,
  ],
  ...(["subtarefas", "checklist", "atividade"] as const).map(
    (aba): [string, () => string] => [
      `/projetos/[id]/tarefas/[numero]?aba=${aba}`,
      () => `/projetos/${projectId}/tarefas/${taskNumber}?aba=${aba}`,
    ],
  ),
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

      test("paleta Ctrl+K com resultados e ações sem violações sérias", async ({
        page,
      }) => {
        await page.goto(`/projetos/${projectId}/tarefas`);
        await page
          .getByRole("button", { name: "Busca rápida (Ctrl+K)" })
          .click();
        const palette = page.getByRole("dialog", { name: "Busca rápida" });
        await expect(
          palette.getByRole("option", { name: "Ver em quadro" }),
        ).toBeVisible();
        expect(await seriousViolations(page, theme), "ações").toEqual([]);
        await palette
          .getByRole("combobox", { name: "Buscar tarefa ou ação" })
          .fill(`T-${taskNumber}`);
        await expect(
          palette.getByRole("option", {
            name: new RegExp(`^T-${taskNumber} `),
          }),
        ).toBeVisible();
        expect(await seriousViolations(page, theme), "resultados").toEqual([]);
      });

      // Diálogos, popover e barra da 03b só existem abertos: o axe confere cada um.
      test("diálogos, etiquetas e barra de lote da 03b sem violações sérias", async ({
        page,
      }) => {
        test.slow();
        await page.goto(`/projetos/${projectId}/tarefas/${taskNumber}`);
        for (const [trigger, dialog, tab] of [
          ["Duplicar", `Duplicar T-${taskNumber}`, "Detalhes"],
          ["Adicionar dependência", "Adicionar dependência", "Subtarefas"],
        ] as const) {
          await openTab(page, tab);
          await page
            .getByRole("button", { name: trigger, exact: true })
            .click();
          await expect(
            page.getByRole("dialog", { name: dialog }),
          ).toBeVisible();
          expect(await seriousViolations(page, theme), dialog).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(page.getByRole("dialog")).toBeHidden();
          // O foco volta ao botão que abriu.
          await expect(
            page.getByRole("button", { name: trigger, exact: true }),
          ).toBeFocused();
        }
        await openTab(page, "Detalhes");
        await page.getByRole("button", { name: "Editar etiquetas" }).click();
        await expect(
          page.getByRole("button", { name: "Aplicar etiquetas" }),
        ).toBeVisible();
        expect(await seriousViolations(page, theme), "etiquetas").toEqual([]);
        await page.keyboard.press("Escape");
        await expect(
          page.getByRole("button", { name: "Aplicar etiquetas" }),
        ).toBeHidden();
        await expect(
          page.getByRole("button", { name: "Editar etiquetas" }),
        ).toBeFocused();

        await page.goto(`/projetos/${projectId}/configuracoes`);
        await page
          .getByRole("button", { name: "Opções de Fase da obra" })
          .click();
        await expect(
          page.getByRole("dialog", { name: "Opções de Fase da obra" }),
        ).toBeVisible();
        expect(await seriousViolations(page, theme), "opções").toEqual([]);
        await page.keyboard.press("Escape");
        await expect(
          page.getByRole("button", { name: "Opções de Fase da obra" }),
        ).toBeFocused();

        await page.goto(`/projetos/${projectId}/tarefas`);
        await page
          .getByRole("checkbox", {
            name: new RegExp(`^Selecionar T-${taskNumber} ·`),
          })
          .check();
        const bar = page.getByRole("region", { name: "Ações em lote" });
        await chooseOption(page, bar.locator("#lote-acao"), "Mudar status");
        await expect(bar.locator("#lote-status")).toBeVisible();
        expect(await seriousViolations(page, theme), "lote").toEqual([]);

        // A tarefa aguarda uma predecessora pendente: o lote falha e o resumo lista o motivo, sem
        // alterar a tarefa (as duas rodadas de tema veem o mesmo estado).
        await chooseOption(page, bar.locator("#lote-status"), "Em andamento");
        await bar.getByRole("button", { name: "Aplicar" }).click();
        await expect(
          bar.getByRole("list", { name: "Tarefas não alteradas" }),
        ).toContainText(`T-${taskNumber}:`);
        expect(await seriousViolations(page, theme), "resumo").toEqual([]);
      });

      // O popover de filtros abre num portal: o axe só o vê aberto.
      test("lista de tarefas com o popover de filtros aberto sem violações sérias", async ({
        page,
      }) => {
        await page.goto(`/projetos/${projectId}/tarefas?atrasadas=1`);
        await page.getByRole("button", { name: /^Filtro/ }).click();
        await expect(
          page.getByRole("search", { name: "Filtrar tarefas" }),
        ).toBeVisible();
        expect(await seriousViolations(page, theme)).toEqual([]);
      });
      // O painel lateral (L5) só existe aberto por navegação suave, por cima da lista.
      test("tarefa em painel lateral sem violações sérias", async ({
        page,
      }) => {
        await page.goto(`/projetos/${projectId}/tarefas`);
        await page
          .locator(`a[data-tarefa="${taskNumber}"]:visible`)
          .first()
          .click();
        // A rota do painel compila na primeira visita no `next dev`.
        await expect(page).toHaveURL(new RegExp(`/tarefas/${taskNumber}$`), {
          timeout: 20_000,
        });
        await expect(page.getByRole("dialog")).toBeVisible();
        expect(await seriousViolations(page, theme), "detalhes").toEqual([]);
        for (const aba of ["Subtarefas", "Checklist", "Atividade"] as const) {
          await openTab(page, aba);
          expect(await seriousViolations(page, theme), aba).toEqual([]);
        }
      });
      test("quadro de tarefas sem violações sérias", async ({ page }) => {
        await page.goto(`/projetos/${projectId}/tarefas?visao=quadro`);
        await expect(
          page.getByRole("region", { name: /^A fazer/ }),
        ).toBeVisible();
        expect(await seriousViolations(page, theme)).toEqual([]);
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

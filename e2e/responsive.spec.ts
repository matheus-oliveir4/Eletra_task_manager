import { expect, test } from "@playwright/test";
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

test.use({ storageState: MASTER_STATE });

/** Um projeto do master com uma tarefa completa (inclusive a 03b), para conferir as telas no celular. */
let projectId = "";
let taskNumber = 0;
let sprintId = "";
test.beforeAll(async ({ browser }) => {
  // Muitas telas compiladas na hora no `next dev`.
  test.setTimeout(180_000);
  const space = `Espaço Celular ${Date.now()}`;
  await createSpaceViaMaster(browser, space);
  const context = await browser.newContext({ storageState: MASTER_STATE });
  const page = await context.newPage();
  projectId = await createProjectViaUi(
    page,
    `Projeto Celular ${Date.now()}`,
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

test("detalhe da tarefa no celular mostra status e pessoas antes do conteúdo", async ({
  page,
}) => {
  await page.goto(`/projetos/${projectId}/tarefas/${taskNumber}`);
  const status = await page
    .getByRole("form", { name: "Mudar status" })
    .boundingBox();
  const data = await page
    .getByRole("heading", { name: "Descrição" })
    .boundingBox();
  expect(status?.y).toBeLessThan(data?.y ?? 0);
});

test("painel da tarefa no celular ocupa a tela e nenhuma aba rola na horizontal", async ({
  page,
}) => {
  await page.goto(`/projetos/${projectId}/tarefas`);
  await page.locator(`a[data-tarefa="${taskNumber}"]:visible`).first().click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible({ timeout: 20_000 });
  // O navegador devolve a largura com fração (411,99998 em vez de 412).
  expect((await panel.boundingBox())?.width ?? 0).toBeCloseTo(
    page.viewportSize()?.width ?? 0,
    0,
  );
  for (const name of [
    "Detalhes",
    "Subtarefas",
    "Checklist",
    "Atividade",
  ] as const) {
    await openTab(page, name);
    const overflow = await page.evaluate(() => {
      const scroller = document.querySelector(
        '[role="dialog"] .overflow-y-auto',
      ) as HTMLElement;
      return {
        page: document.documentElement.scrollWidth - window.innerWidth,
        panel: scroller.scrollWidth - scroller.clientWidth,
      };
    });
    expect(overflow, name).toEqual({ page: 0, panel: 0 });
  }
});

test("paleta de busca no celular cabe na tela", async ({ page }) => {
  await page.goto(`/projetos/${projectId}/tarefas`);
  await page.getByRole("button", { name: "Busca rápida (Ctrl+K)" }).click();
  const palette = page.getByRole("dialog", { name: "Busca rápida" });
  await palette
    .getByRole("combobox", { name: "Buscar tarefa ou ação" })
    .fill(`T-${taskNumber}`);
  await expect(
    palette.getByRole("option", { name: new RegExp(`^T-${taskNumber} `) }),
  ).toBeVisible();
  const box = await palette.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("barra de lote no celular sem rolagem horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/projetos/${projectId}/tarefas`);
  await page
    .getByRole("checkbox", {
      name: new RegExp(`^Selecionar T-${taskNumber} ·`),
    })
    .check();
  const bar = page.getByRole("region", { name: "Ações em lote" });
  await chooseOption(page, bar.locator("#lote-acao"), "Mudar status");
  await expect(bar.locator("#lote-status")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("lista de tarefas com busca longa e filtro ativo não rola na horizontal em 390 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    `/projetos/${projectId}/tarefas?q=${"x".repeat(100)}&status=abc`,
  );
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Filtros ativos" }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("quadro no celular rola na horizontal só dentro do contêiner, com uma coluna por tela", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/projetos/${projectId}/tarefas?visao=quadro`);
  const board = page.getByLabel("Quadro de tarefas");
  await expect(board).toBeVisible();
  const sizes = await board.evaluate((element) => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    scrolls: element.scrollWidth > element.clientWidth,
    column: element.querySelector("section")!.getBoundingClientRect().width,
  }));
  expect(sizes.page).toBeLessThanOrEqual(0);
  expect(sizes.scrolls).toBe(true);
  expect(sizes.column).toBeGreaterThan(280);
  expect(sizes.column).toBeLessThanOrEqual(390);
});

test("em 390 px nenhuma página rola na horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [, path] of PATHS) {
    await page.goto(path());
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path()).toBeLessThanOrEqual(0);
  }
});

// Este arquivo roda só no projeto "mobile" (playwright.config.ts); este grupo troca a viewport para desktop,
// onde a barra lateral aparece no lugar do menu deslizante.
test.describe("desktop", () => {
  test.use({ viewport: { width: 1366, height: 768 }, isMobile: false });

  test("barra lateral recolhida continua recolhida depois de recarregar", async ({
    page,
  }) => {
    await page.goto(`/projetos/${projectId}/tarefas`);
    const aside = page.locator("#barra-lateral");
    await expect(aside).toBeVisible();
    await page.getByRole("button", { name: "Recolher barra lateral" }).click();
    const expand = page.getByRole("button", { name: "Expandir barra lateral" });
    await expect(expand).toHaveAttribute("aria-expanded", "false");
    await expect(aside).toHaveAttribute("data-state", "recolhida");

    await page.reload();
    await expect(aside).toHaveAttribute("data-state", "recolhida");
    await expect(expand).toHaveAttribute("aria-expanded", "false");
    await expect(aside.getByRole("link", { name: "Projetos" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    // Confere também a volta para aberta, gravada no cookie.
    await expand.click();
    await expect(
      page.getByRole("button", { name: "Recolher barra lateral" }),
    ).toHaveAttribute("aria-expanded", "true");
    await page.reload();
    await expect(aside).toHaveAttribute("data-state", "aberta");
  });
});

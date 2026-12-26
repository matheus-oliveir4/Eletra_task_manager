import { expect, test, type Page } from "@playwright/test";
import {
  createProjectViaUi,
  createSpaceViaMaster,
  createSprintViaUi,
  createTaskViaUi,
  person,
  shareWithPerson,
  signedInUser,
} from "./helpers";

// O número da tarefa é da organização inteira (T-1 só em banco vazio): acha a linha pelo título.
const rowOf = (page: Page, title: string) =>
  page.getByRole("row").filter({ hasText: title });

const order = async (page: Page) => {
  const links = page.getByRole("table").locator("a[data-tarefa]");
  await links.first().waitFor();
  return links.evaluateAll((all) =>
    all.map((link) => link.textContent?.trim()),
  );
};

test("backlog: ver, reordenar, filtrar e incluir numa sprint; quem só vê não planeja", async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const retry = testInfo.retry;
  const owner = person("E2E6201", retry, "Ana Gestora Backlog");
  const viewer = person("E2E6202", retry, "Caio Leitor Backlog");
  const space = `Espaço Backlog R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, viewer, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Backlog R${retry}`,
    space,
  );
  await shareWithPerson(a.page, id, viewer, "VIEW");
  const page = a.page;
  await createTaskViaUi(page, id, { title: "Primeira demanda" });
  await createTaskViaUi(page, id, {
    title: "Segunda demanda",
    assignee: owner.name,
  });
  await createTaskViaUi(page, id, { title: "Terceira demanda" });

  await page.goto(`/projetos/${id}/backlog`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Backlog");
  // Sem ordem manual, vale o número da tarefa.
  expect(await order(page)).toEqual([
    "Primeira demanda",
    "Segunda demanda",
    "Terceira demanda",
  ]);
  const second = page.getByRole("row").filter({ hasText: "Segunda demanda" });
  await expect(second).not.toContainText("Sem responsável");
  await expect(
    page.getByRole("row").filter({ hasText: "Primeira demanda" }),
  ).toContainText("Sem responsável");
  await expect(
    page.getByRole("row").filter({ hasText: "Primeira demanda" }),
  ).toContainText("Sem estimativa");

  // Reordenar pelo menu e conferir que persiste ao recarregar.
  await rowOf(page, "Terceira demanda")
    .getByRole("button", { name: /^Reordenar T-\d+$/ })
    .click();
  await page.getByRole("menuitem", { name: "Mover para o topo" }).click();
  await expect
    .poll(() => order(page))
    .toEqual(["Terceira demanda", "Primeira demanda", "Segunda demanda"]);
  await page.reload();
  expect(await order(page)).toEqual([
    "Terceira demanda",
    "Primeira demanda",
    "Segunda demanda",
  ]);
  await rowOf(page, "Terceira demanda")
    .getByRole("button", { name: /^Reordenar T-\d+$/ })
    .click();
  await expect(page.getByRole("menuitem", { name: "Subir" })).toBeDisabled();
  await page.keyboard.press("Escape");

  // Filtro por marcador, pelo popover, com chip removível e endereço compartilhável.
  await page.getByRole("button", { name: "Filtro" }).click();
  await page.getByLabel("Marcador").click();
  await page.getByRole("option", { name: "Sem responsável" }).click();
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/marcador=sem-responsavel/);
  expect(await order(page)).toEqual(["Terceira demanda", "Primeira demanda"]);
  await expect(
    page.getByRole("list", { name: "Filtros ativos" }),
  ).toContainText("Marcador: Sem responsável");
  // Com filtro, a ordem do backlog inteiro não se mexe.
  await rowOf(page, "Primeira demanda")
    .getByRole("button", { name: /^Reordenar T-\d+$/ })
    .click();
  await expect(
    page.getByText("Limpe os filtros para reordenar."),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Limpar filtros" }).click();
  await expect(page).not.toHaveURL(/marcador=/);
  await expect(page.getByRole("table").locator("a[data-tarefa]")).toHaveCount(
    3,
  );

  // Incluir numa sprint tira a tarefa do backlog.
  await createSprintViaUi(page, id, { name: "Sprint do Backlog" });
  await page.goto(`/projetos/${id}/backlog`);
  await rowOf(page, "Segunda demanda")
    .getByRole("checkbox", { name: /^Selecionar T-\d+$/ })
    .click();
  await expect(page.getByRole("status")).toContainText("1 tarefa selecionada");
  await page.getByRole("button", { name: "Adicionar à sprint…" }).click();
  await page.getByRole("button", { name: /Sprint do Backlog/ }).click();
  await expect
    .poll(() => order(page))
    .toEqual(["Terceira demanda", "Primeira demanda"]);
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.goto(`/projetos/${id}/sprints`);
  await expect(
    page.getByRole("row").filter({ hasText: "Sprint do Backlog" }),
  ).toContainText("0 de 1 concluídas");

  // Quem só vê enxerga o backlog, sem caixas nem menus.
  await b.page.goto(`/projetos/${id}/backlog`);
  await expect(b.page.getByRole("table")).toContainText("Terceira demanda");
  await expect(b.page.getByRole("checkbox")).toHaveCount(0);
  await expect(b.page.getByRole("button", { name: /Reordenar/ })).toHaveCount(
    0,
  );

  await a.context.close();
  await b.context.close();
});

test("backlog vazio: explica e leva à criação de tarefa", async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const retry = testInfo.retry;
  const owner = person("E2E6203", retry, "Ana Gestora Vazio");
  const space = `Espaço Backlog Vazio R${retry}`;
  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Backlog Vazio R${retry}`,
    space,
  );
  await a.page.goto(`/projetos/${id}/backlog`);
  await expect(
    a.page.getByText("Nenhuma demanda fora de sprint"),
  ).toBeVisible();
  await a.page.getByRole("link", { name: "Nova tarefa" }).last().click();
  await expect(a.page).toHaveURL(/\/tarefas\/nova$/);
  await a.context.close();
});

test.describe("celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("backlog em cartões, sem rolagem horizontal", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const retry = testInfo.retry;
    const owner = person("E2E6204", retry, "Ana Gestora Cartões");
    const space = `Espaço Backlog Celular R${retry}`;
    const a = await signedInUser(browser, owner, "MEMBER");
    await createSpaceViaMaster(browser, space);
    const id = await createProjectViaUi(
      a.page,
      `Projeto Backlog Celular R${retry}`,
      space,
    );
    await createTaskViaUi(a.page, id, { title: "Demanda do celular" });
    await a.page.setViewportSize({ width: 390, height: 844 });
    await a.page.goto(`/projetos/${id}/backlog`);
    const cards = a.page.getByRole("list", { name: "Backlog" });
    await expect(cards).toContainText("Demanda do celular");
    await expect(a.page.getByRole("table")).toBeHidden();
    const overflow = await a.page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await a.context.close();
  });
});

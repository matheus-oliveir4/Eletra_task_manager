import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  chooseOption,
  createProjectViaUi,
  createSpaceViaMaster,
  createTaskViaUi,
  person,
  shareWithPerson,
  signedInUser,
} from "./helpers";

const tasksUrl = (id: string) => `/projetos/${id}/tarefas`;

/** Cria, nas configurações já abertas, um campo do tipo (e opções, nos de seleção). */
async function createFieldViaUi(
  page: Page,
  name: string,
  type: string,
  options: string[] = [],
) {
  await page.locator("#campo-novo-nome").fill(name);
  await chooseOption(page, page.locator("#campo-novo-tipo"), type);
  if (options.length > 0)
    await page.locator("#campo-novo-opcoes").fill(options.join("\n"));
  await page.getByRole("button", { name: "Criar campo" }).click();
  await expect(
    page.getByRole("list", { name: "Campos personalizados" }),
  ).toContainText(name);
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("colunas de campos: os seis tipos gravam pela célula e persistem, com soma por grupo, sem rolagem da página", async ({
  browser,
}, testInfo) => {
  // Duas pessoas, duas tarefas, quatro campos e todas as edições pela tela: passa dos 90 s do `test.slow()`.
  test.setTimeout(240_000);
  const retry = testInfo.retry;
  const owner = person("E2E5601", retry, "Ana Gestora Colunas");
  const viewer = person("E2E5602", retry, "Caio Leitor Colunas");
  const space = `Espaço Colunas R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, viewer, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Colunas R${retry}`,
    space,
  );
  await shareWithPerson(a.page, id, viewer, "VIEW");
  const page = a.page;
  const first = await createTaskViaUi(page, id, {
    title: "Medir a resistência do aterramento",
  });
  const second = await createTaskViaUi(page, id, {
    title: "Instalar o eletroduto do galpão",
  });

  await page.goto(`/projetos/${id}/configuracoes`);
  await createFieldViaUi(page, "Horas", "Número");
  await createFieldViaUi(page, "Fase", "Seleção única", ["Projeto", "Obra"]);
  await createFieldViaUi(page, "Aprovado", "Caixa de seleção");
  await createFieldViaUi(page, "Nota", "Texto");

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(tasksUrl(id));
  const table = page.getByRole("table");
  const headers = table.getByRole("columnheader");
  // "Seleção" é a coluna das caixas do lote, só para leitor de tela.
  await expect(headers).toHaveText([
    "Seleção",
    "Tarefa",
    "Status",
    "Responsável",
    "Prioridade",
    "Vencimento",
    "Conclusão",
    "Horas",
    "Fase",
    "Aprovado",
    "Nota",
  ]);
  const footer = table.getByRole("row").last();
  await expect(footer).toContainText("Soma de Horas: Σ 0");

  const cell = (field: string, number: number, value = "sem valor") =>
    `${field} de T-${number}: ${value}`;
  const waitSaved = (name: string, role: "button" | "combobox" | "checkbox") =>
    expect(page.getByRole(role, { name })).not.toHaveAttribute("aria-busy");

  // Número: pelo teclado (Enter abre, Enter grava) e o foco volta ao botão.
  const hours = page.getByRole("button", { name: cell("Horas", first) });
  await hours.focus();
  await page.keyboard.press("Enter");
  const input = page.getByLabel(`Horas de T-${first}`, { exact: true });
  await expect(input).toBeFocused();
  await input.fill("12,5");
  await page.keyboard.press("Enter");
  const hoursSaved = page.getByRole("button", {
    name: cell("Horas", first, "12,5"),
  });
  await expect(hoursSaved).toBeFocused();
  await expect(page.getByText("Campo salvo.")).toBeVisible();
  await waitSaved(cell("Horas", first, "12,5"), "button");

  // Esc não grava.
  await hoursSaved.click();
  await page.getByLabel(`Horas de T-${first}`, { exact: true }).fill("99");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: cell("Horas", first, "12,5") }),
  ).toBeFocused();

  // Segunda tarefa, e a soma do grupo acompanha.
  await page.getByRole("button", { name: cell("Horas", second) }).click();
  await page.getByLabel(`Horas de T-${second}`, { exact: true }).fill("7");
  await page.keyboard.press("Enter");
  await expect(footer).toContainText("Soma de Horas: Σ 19,5", {
    timeout: 20_000,
  });

  // Seleção única.
  await chooseOption(
    page,
    page.getByRole("combobox", { name: cell("Fase", first) }),
    "Obra",
  );
  await expect(
    page.getByRole("combobox", { name: cell("Fase", first, "Obra") }),
  ).toBeVisible();
  await waitSaved(cell("Fase", first, "Obra"), "combobox");

  // Caixa de seleção.
  await page
    .getByRole("checkbox", { name: cell("Aprovado", first, "Não") })
    .click();
  await expect(
    page.getByRole("checkbox", { name: cell("Aprovado", first, "Sim") }),
  ).toBeChecked();
  await waitSaved(cell("Aprovado", first, "Sim"), "checkbox");

  // Texto: Enter grava; Esc cancela.
  await page.getByRole("button", { name: cell("Nota", first) }).click();
  const note = page.getByRole("textbox", { name: `Nota de T-${first}` });
  await note.fill("Aguardando a peça");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", {
      name: cell("Nota", first, "Aguardando a peça"),
    }),
  ).toBeVisible();
  await waitSaved(cell("Nota", first, "Aguardando a peça"), "button");
  await page
    .getByRole("button", { name: cell("Nota", first, "Aguardando a peça") })
    .click();
  await page
    .getByRole("textbox", { name: `Nota de T-${first}` })
    .fill("Outro texto");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", {
      name: cell("Nota", first, "Aguardando a peça"),
    }),
  ).toBeFocused();

  // Tudo persiste depois de recarregar.
  await page.reload();
  await expect(
    page.getByRole("button", { name: cell("Horas", first, "12,5") }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: cell("Horas", second, "7") }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: cell("Fase", first, "Obra") }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: cell("Aprovado", first, "Sim") }),
  ).toBeChecked();
  await expect(
    page.getByRole("button", {
      name: cell("Nota", first, "Aguardando a peça"),
    }),
  ).toBeVisible();
  await expect(page.getByRole("table").getByRole("row").last()).toContainText(
    "Σ 19,5",
  );

  // 1366×768 e celular: a página nunca rola na horizontal; no celular as colunas não existem (D1).
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(tasksUrl(id));
  await expect(
    page.getByRole("link", { name: /Medir a resistência/ }).first(),
  ).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: /^Horas de T-/ })).toHaveCount(
    0,
  );

  // Axe nos dois temas, com as colunas e a soma na tela.
  await page.setViewportSize({ width: 1366, height: 768 });
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(tasksUrl(id));
    await expect(page.getByRole("table")).toBeVisible();
    if (theme === "dark")
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      results.violations
        .filter(({ impact }) => impact === "serious" || impact === "critical")
        .map(({ id: rule, nodes }) => `${rule}: ${nodes.length}`),
      theme,
    ).toEqual([]);
  }

  // Quem só visualiza vê os valores e a soma, sem controle de edição.
  const reader = b.page;
  await reader.setViewportSize({ width: 1366, height: 768 });
  await reader.goto(tasksUrl(id));
  const readerTable = reader.getByRole("table");
  await expect(readerTable).toContainText("12,5");
  await expect(readerTable).toContainText("Obra");
  await expect(readerTable).toContainText("Aguardando a peça");
  await expect(readerTable.getByRole("row").last()).toContainText("Σ 19,5");
  await expect(
    reader.getByRole("button", { name: /^Horas de T-/ }),
  ).toHaveCount(0);
  await expect(
    reader.getByRole("combobox", { name: /^Fase de T-/ }),
  ).toHaveCount(0);
  await expect(
    reader.getByRole("checkbox", { name: /^Aprovado de T-/ }),
  ).toHaveCount(0);

  await a.context.close();
  await b.context.close();
});

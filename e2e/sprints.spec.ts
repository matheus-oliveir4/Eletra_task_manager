import { expect, test } from "@playwright/test";
import {
  createProjectViaUi,
  createSpaceViaMaster,
  createSprintViaUi,
  createTaskViaUi,
  person,
  shareWithPerson,
  signedInUser,
} from "./helpers";

test("sprints: criar, recusar nome repetido e período invertido; quem só vê não cria", async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const retry = testInfo.retry;
  const owner = person("E2E6101", retry, "Ana Gestora Sprints");
  const viewer = person("E2E6102", retry, "Caio Leitor Sprints");
  const space = `Espaço Sprints R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, viewer, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Sprints R${retry}`,
    space,
  );
  await shareWithPerson(a.page, id, viewer, "VIEW");
  const page = a.page;

  // Vazio: explica o que é uma sprint e aponta o botão.
  await page.goto(`/projetos/${id}/sprints`);
  await expect(page.getByText("Nenhuma sprint ainda")).toBeVisible();

  await createSprintViaUi(page, id, { name: "Sprint Alfa" });
  const row = page.getByRole("row").filter({ hasText: "Sprint Alfa" });
  await expect(row).toContainText("Planejada");
  await expect(row).toContainText("Ana Gestora Sprints");
  await expect(row).toContainText("04/01");
  await expect(row).toContainText("15/01");
  // O fuso da organização fica à vista no período.
  await expect(row).toContainText(/\([A-Za-z_]+\/[A-Za-z_]+\)/);
  await expect(row).toContainText("0 de 0 concluídas");

  // Nome repetido: o erro aparece no campo e o diálogo continua aberto.
  await page.getByRole("button", { name: "Nova sprint" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova sprint" });
  await dialog.getByLabel("Nome").fill("sprint alfa");
  await dialog.getByLabel("Data de início").fill("2027-02-01");
  await dialog.getByLabel("Hora de início").fill("09:00");
  await dialog.getByLabel("Data de término").fill("2027-02-12");
  await dialog.getByLabel("Hora de término").fill("18:00");
  await dialog.getByRole("button", { name: "Criar sprint" }).click();
  await expect(dialog.getByLabel("Nome")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(dialog.getByLabel("Nome")).toBeFocused();
  await expect(dialog).toBeVisible();

  // Período invertido: o erro vai para o término, e o que foi digitado fica.
  await dialog.getByLabel("Nome").fill("Sprint Beta");
  await dialog.getByLabel("Data de término").fill("2027-01-20");
  await dialog.getByRole("button", { name: "Criar sprint" }).click();
  await expect(
    dialog.getByText("O fim precisa ser depois do início."),
  ).toBeVisible();
  await expect(dialog.getByLabel("Nome")).toHaveValue("Sprint Beta");
  await expect(dialog.getByLabel("Data de início")).toHaveValue("2027-02-01");

  // Corrigido, cria e devolve o foco ao botão.
  await dialog.getByLabel("Data de término").fill("2027-02-12");
  await dialog.getByRole("button", { name: "Criar sprint" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Nova sprint" })).toBeFocused();
  const names = page.getByRole("table").getByRole("row");
  // Mais recentes primeiro (pelo início).
  await expect(names.nth(1)).toContainText("Sprint Beta");
  await expect(names.nth(2)).toContainText("Sprint Alfa");

  // Quem só vê enxerga a lista, sem o botão de criar.
  await b.page.goto(`/projetos/${id}/sprints`);
  await expect(b.page.getByRole("heading", { level: 1 })).toHaveText("Sprints");
  await expect(b.page.getByRole("table")).toContainText("Sprint Alfa");
  await expect(b.page.getByRole("button", { name: "Nova sprint" })).toHaveCount(
    0,
  );

  await a.context.close();
  await b.context.close();
});

test("página da sprint: aviso de vencimento, iniciar com confirmação, adicionada depois e editar período", async ({
  browser,
}, testInfo) => {
  test.setTimeout(300_000);
  const retry = testInfo.retry;
  const owner = person("E2E6103", retry, "Ana Gestora Página");
  const viewer = person("E2E6104", retry, "Caio Leitor Página");
  const space = `Espaço Página Sprint R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, viewer, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Página Sprint R${retry}`,
    space,
  );
  await shareWithPerson(a.page, id, viewer, "VIEW");
  const page = a.page;
  // A sprint padrão vai de 04/01 a 15/01/2027: uma tarefa vence depois, a outra dentro.
  await createTaskViaUi(page, id, {
    title: "Tarefa fora do prazo",
    dueDate: "2027-01-20",
  });
  await createTaskViaUi(page, id, {
    title: "Tarefa dentro do prazo",
    dueDate: "2027-01-10",
  });
  await createSprintViaUi(page, id, { name: "Sprint da Página" });

  // Planejar: marcar as duas tarefas no backlog e incluir na sprint.
  await page.goto(`/projetos/${id}/backlog`);
  for (const title of ["Tarefa fora do prazo", "Tarefa dentro do prazo"])
    await page
      .getByRole("row")
      .filter({ hasText: title })
      .getByRole("checkbox")
      .click();
  await page.getByRole("button", { name: "Adicionar à sprint…" }).click();
  await page.getByRole("button", { name: /Sprint da Página/ }).click();
  await expect(page.getByRole("table").locator("a[data-tarefa]")).toHaveCount(
    0,
  );

  // A lista de sprints leva à página; ela mostra estado, indicadores e o aviso só na tarefa que passa do fim.
  await page.goto(`/projetos/${id}/sprints`);
  await page.getByRole("link", { name: "Sprint da Página" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Sprint da Página",
  );
  await expect(page.getByText("Planejada")).toBeVisible();
  const indicators = page.getByRole("group", { name: "Indicadores da sprint" });
  await expect(indicators).toContainText("0 de 2 concluídas");
  await expect(indicators).toContainText("sem dados");
  const row = (title: string) =>
    page.getByRole("row").filter({ hasText: title });
  await expect(row("Tarefa fora do prazo")).toContainText(
    "Vence depois do fim da sprint",
  );
  await expect(row("Tarefa dentro do prazo")).not.toContainText(
    "Vence depois do fim da sprint",
  );

  // Iniciar pede confirmação por causa da tarefa fora do prazo; Voltar não inicia.
  await page.getByRole("button", { name: "Iniciar sprint" }).click();
  const alert = page.getByRole("alertdialog");
  await expect(alert).toContainText("vencem depois do fim da sprint");
  await alert.getByRole("button", { name: "Voltar" }).click();
  await expect(alert).toBeHidden();
  await expect(page.getByText("Planejada")).toBeVisible();
  await page.getByRole("button", { name: "Iniciar sprint" }).click();
  await alert.getByRole("button", { name: "Iniciar assim mesmo" }).click();
  await expect(page.getByText("Em andamento")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Encerrar sprint" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Iniciar sprint" }),
  ).toHaveCount(0);

  // Tarefa incluída depois do início fica marcada.
  await createTaskViaUi(page, id, { title: "Tarefa que entrou depois" });
  await page.goto(`/projetos/${id}/backlog`);
  await page
    .getByRole("row")
    .filter({ hasText: "Tarefa que entrou depois" })
    .getByRole("checkbox")
    .click();
  await page.getByRole("button", { name: "Adicionar à sprint…" }).click();
  await page.getByRole("button", { name: /Sprint da Página/ }).click();
  await expect(page.getByRole("table").locator("a[data-tarefa]")).toHaveCount(
    0,
  );
  await page.goto(`/projetos/${id}/sprints`);
  await page.getByRole("link", { name: "Sprint da Página" }).first().click();
  await expect(row("Tarefa que entrou depois")).toContainText(
    "Adicionada depois",
  );
  await expect(row("Tarefa dentro do prazo")).not.toContainText(
    "Adicionada depois",
  );
  await expect(indicators).toContainText("1 adicionada depois do início");

  // Editar o período: o término passa de 15/01 para 25/01 e o aviso de vencimento some.
  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Editar sprint" }).click();
  const edit = page.getByRole("dialog", { name: "Editar sprint" });
  await expect(edit.getByLabel("Data de término")).toHaveValue("2027-01-15");
  await edit.getByLabel("Data de término").fill("2027-01-25");
  await edit.getByRole("button", { name: "Salvar" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByText("Vence depois do fim da sprint")).toHaveCount(0);
  await page.getByText("Objetivo e período").click();
  await expect(
    page.getByText(/04\/01\/2027 09:00 – 25\/01\/2027 18:00/),
  ).toBeVisible();

  // Quem só vê enxerga a página, sem ações; sprint inexistente dá 404 da sprint.
  await b.page.goto(`/projetos/${id}/sprints`);
  await b.page.getByRole("link", { name: "Sprint da Página" }).first().click();
  await expect(b.page.getByRole("heading", { level: 1 })).toHaveText(
    "Sprint da Página",
  );
  await expect(b.page.getByRole("table")).toContainText(
    "Tarefa dentro do prazo",
  );
  await expect(
    b.page.getByRole("link", { name: "Encerrar sprint" }),
  ).toHaveCount(0);
  await expect(b.page.getByRole("button", { name: "Mais ações" })).toHaveCount(
    0,
  );
  await b.page.goto(`/projetos/${id}/sprints/inexistente`);
  await expect(
    b.page.getByRole("heading", { name: "Sprint não encontrada" }),
  ).toBeVisible();

  await a.context.close();
  await b.context.close();
});

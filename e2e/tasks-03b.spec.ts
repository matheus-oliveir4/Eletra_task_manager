import { expect, test, type Page } from "@playwright/test";
import {
  addDependencyViaUi,
  chooseOption,
  createProjectViaUi,
  createSpaceViaMaster,
  createSelectFieldViaUi,
  createTaskViaUi,
  openTab,
  openTask,
  person,
  setSelectValueViaUi,
  signedInUser,
} from "./helpers";

/** Abre a tarefa `number` e liga: ela aguarda `other`. */
async function linkWaiting(
  page: Page,
  projectId: string,
  number: number,
  other: { number: number; title: string },
) {
  await openTask(page, projectId, number);
  return addDependencyViaUi(page, other);
}

test("AC-11: dependência circular é recusada com o caminho do ciclo", async ({
  browser,
}, testInfo) => {
  // Três tarefas e três ligações pela tela, com rotas compiladas na hora no `next dev`.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4601", retry, "Ciro Ciclos");
  const space = `Espaço Ciclos R${retry}`;
  const { page } = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(page, `Projeto Ciclos R${retry}`, space);
  const a = { title: "Levantar as cargas do galpão", number: 0 };
  const b = { title: "Dimensionar os cabos", number: 0 };
  const c = { title: "Comprar os cabos", number: 0 };
  for (const task of [a, b, c])
    task.number = await createTaskViaUi(page, id, { title: task.title });

  // A → B (B aguarda A) e B → C (C aguarda B).
  for (const [successor, predecessor] of [
    [b, a],
    [c, b],
  ] as const) {
    const dialog = await linkWaiting(page, id, successor.number, predecessor);
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Dependência adicionada.")).toBeVisible();
  }

  // C → A (A aguarda C) fecharia o ciclo: recusado, com as tarefas do caminho, e nada é gravado.
  const dialog = await linkWaiting(page, id, a.number, c);
  await expect(dialog).toContainText(
    `Criaria um ciclo: T-${c.number} → T-${a.number} → T-${b.number} → T-${c.number}`,
  );
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Dependências" }),
  ).not.toContainText(c.title);
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Dependências" }),
  ).not.toContainText(c.title);
});

test("AC-21: copiar o campo leva a definição sem valores; arquivar a opção mantém o valor gravado", async ({
  browser,
}, testInfo) => {
  // Dois projetos, campo, tarefa e cópia pela tela, com rotas compiladas na hora no `next dev`.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4602", retry, "Fabi Campos");
  const space = `Espaço Campos R${retry}`;
  const { page } = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const origin = await createProjectViaUi(
    page,
    `Projeto Campos Origem R${retry}`,
    space,
  );
  const target = await createProjectViaUi(
    page,
    `Projeto Campos Destino R${retry}`,
    space,
  );

  // Campo de seleção com duas opções no projeto de origem.
  await page.goto(`/projetos/${origin}/configuracoes`);
  const originFields = await createSelectFieldViaUi(page, "Fase da obra", [
    "Projeto",
    "Execução",
  ]);

  // Valor numa tarefa da origem.
  const number = await createTaskViaUi(page, origin, {
    title: "Montar o quadro de distribuição",
  });
  const fields = await setSelectValueViaUi(page, "Fase da obra", "Execução");
  await expect(fields.getByRole("listitem")).toContainText("Execução");

  // Copiar para o destino: a definição chega com as opções, sem nenhum valor.
  await page.goto(`/projetos/${target}/configuracoes`);
  await page.getByRole("button", { name: "Copiar de outro projeto" }).click();
  const copy = page.getByRole("dialog", {
    name: "Copiar campos de outro projeto",
  });
  await chooseOption(
    page,
    copy.getByLabel("Projeto de origem"),
    `Projeto Campos Origem R${retry}`,
  );
  await copy.getByRole("checkbox", { name: /Fase da obra/ }).check();
  await copy.getByRole("button", { name: "Copiar campos" }).click();
  await expect(copy).toBeHidden();
  const targetFields = page.getByRole("list", {
    name: "Campos personalizados",
  });
  await expect(targetFields).toContainText("Fase da obra");
  await expect(targetFields).toContainText("2 opções");
  await expect(targetFields).toContainText("0 tarefas com valor");

  // Arquivar a opção na origem: a tarefa continua com o valor, marcado como arquivado.
  await page.goto(`/projetos/${origin}/configuracoes`);
  await page.getByRole("button", { name: "Opções de Fase da obra" }).click();
  const options = page.getByRole("dialog", { name: "Opções de Fase da obra" });
  await options.getByRole("button", { name: "Arquivar Execução" }).click();
  await expect(
    options.getByRole("button", { name: "Restaurar Execução" }),
  ).toBeVisible();
  await options.getByRole("button", { name: "Fechar" }).click();
  await expect(originFields).toContainText("1 tarefa com valor");

  await openTask(page, origin, number);
  const value = page
    .getByRole("region", { name: "Campos" })
    .getByRole("listitem");
  await expect(value).toContainText("Execução");
  await expect(value).toContainText("(arquivada)");
});

test("duplicar com subtarefas abre a cópia com as subtarefas copiadas", async ({
  browser,
}, testInfo) => {
  // Principal, subtarefa e cópia pela tela, com rotas compiladas na hora no `next dev`.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4603", retry, "Dante Duplica");
  const space = `Espaço Duplicar R${retry}`;
  const { page } = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    page,
    `Projeto Duplicar R${retry}`,
    space,
  );
  const number = await createTaskViaUi(page, id, {
    title: "Vistoriar a subestação norte",
  });
  await createTaskViaUi(page, id, {
    title: "Fotografar os transformadores",
    parentNumber: number,
  });

  await openTask(page, id, number);
  await page.getByRole("button", { name: "Duplicar", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: `Duplicar T-${number}` });
  await expect(
    dialog.getByRole("list", { name: "Copiado", exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole("list", { name: "Não copiado" })).toBeVisible();
  await dialog
    .getByRole("checkbox", { name: "Incluir subtarefas (1)" })
    .check();
  await dialog.getByRole("button", { name: "Duplicar", exact: true }).click();

  // O servidor redireciona para a cópia, com número novo.
  await expect(page).toHaveURL(new RegExp(`/tarefas/(?!${number}$)\\d+$`), {
    timeout: 15_000,
  });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText("Vistoriar a subestação norte (cópia)");
  await openTab(page, "Subtarefas");
  await expect(page.getByRole("region", { name: "Subtarefas" })).toContainText(
    "Fotografar os transformadores",
  );

  // A original continua com a sua subtarefa.
  await openTask(page, id, number);
  await openTab(page, "Subtarefas");
  await expect(page.getByRole("region", { name: "Subtarefas" })).toContainText(
    "Fotografar os transformadores",
  );
});

test("lote de status altera uma tarefa e lista a que falhou por dependência", async ({
  browser,
}, testInfo) => {
  // Três tarefas, uma ligação e o lote pela tela, com rotas compiladas na hora no `next dev`.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4604", retry, "Lia Lote");
  const space = `Espaço Lote R${retry}`;
  const { page } = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(page, `Projeto Lote R${retry}`, space);
  const predecessor = {
    title: "Aprovar o orçamento da reforma",
    number: await createTaskViaUi(page, id, {
      title: "Aprovar o orçamento da reforma",
    }),
  };
  const waiting = await createTaskViaUi(page, id, {
    title: "Contratar a equipe da reforma",
  });
  const free = await createTaskViaUi(page, id, {
    title: "Medir as salas da reforma",
  });
  const dialog = await linkWaiting(page, id, waiting, predecessor);
  await expect(dialog).toBeHidden();

  await page.goto(`/projetos/${id}/tarefas`);
  await page
    .getByRole("checkbox", {
      name: `Selecionar T-${waiting} · Contratar a equipe da reforma`,
    })
    .check();
  await page
    .getByRole("checkbox", {
      name: `Selecionar T-${free} · Medir as salas da reforma`,
    })
    .check();
  const bar = page.getByRole("region", { name: "Ações em lote" });
  await expect(bar.getByRole("heading", { level: 2 })).toContainText("2");
  await chooseOption(page, bar.locator("#lote-acao"), "Mudar status");
  await chooseOption(page, bar.locator("#lote-status"), "Em andamento");
  await bar.getByRole("button", { name: "Aplicar" }).click();

  const summary = bar.getByRole("status");
  await expect(summary).toContainText("1 tarefa alterada, 1 com falha.");
  await expect(
    summary.getByRole("list", { name: "Tarefas não alteradas" }),
  ).toContainText(`T-${waiting}: Aguardando T-${predecessor.number}.`);

  // Conferido no detalhe, pelo valor do seletor (o texto do formulário inclui todas as opções do
  // <select> oculto do Radix): só a tarefa livre mudou de status.
  await openTask(page, id, free);
  await expect(page.locator("#tarefa-status")).toHaveText("Em andamento");
  await openTask(page, id, waiting);
  await expect(page.locator("#tarefa-status")).toHaveText("A fazer");
});

import { expect, test, type Page } from "@playwright/test";
import {
  chooseOption,
  createProjectViaUi,
  createSpaceViaMaster,
  createTaskViaUi,
  openTab,
  openTask,
  person,
  shareWithPerson,
  signedInUser,
} from "./helpers";

const tasksUrl = (id: string) => `/projetos/${id}/tarefas`;

async function changeStatus(page: Page, status: string) {
  const form = page.getByRole("form", { name: "Mudar status" });
  await chooseOption(page, form.getByLabel("Status"), status);
  await expect(page.getByText("Status atualizado.")).toBeVisible();
}

/** Valor de uma contagem do cartão Tarefas da visão geral. */
function summaryStat(page: Page, label: string) {
  return page
    .getByRole("region", { name: /^Tarefas/ })
    .locator("div", { has: page.getByText(label, { exact: true }) })
    .locator("dd");
}

test("AC-03 e AC-06: subtarefas com responsáveis próprios e andamento consolidado visto por outro integrante", async ({
  browser,
}, testInfo) => {
  // Fluxo longo (três pessoas, três tarefas pela tela, trocas de sessão): no servidor de
  // desenvolvimento leva ~26 s sozinho e passava dos 30 s padrão na suíte inteira.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4101", retry, "Ana Gestora AC03");
  const bia = person("E2E4102", retry, "Bia Campo AC03");
  const caio = person("E2E4103", retry, "Caio Campo AC03");
  const space = `Espaço AC03 R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, bia, "MEMBER");
  const c = await signedInUser(browser, caio, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(a.page, `Projeto AC03 R${retry}`, space);
  await shareWithPerson(a.page, id, bia, "EDIT");
  await shareWithPerson(a.page, id, caio, "EDIT");

  // AC-03: a gestora divide a tarefa entre duas pessoas, com prazos diferentes.
  const main = await createTaskViaUi(a.page, id, {
    title: "Implantar telemetria na subestação",
  });
  const first = await createTaskViaUi(a.page, id, {
    title: "Instalar concentradores",
    assignee: bia.name,
    dueDate: "2027-03-10",
    parentNumber: main,
  });
  await createTaskViaUi(a.page, id, {
    title: "Configurar o servidor de coleta",
    assignee: caio.name,
    dueDate: "2027-03-20",
    parentNumber: main,
  });
  await openTask(a.page, id, main);
  await openTab(a.page, "Subtarefas");
  // A aba vai para o endereço (sem empilhar histórico) e sobrevive ao recarregar.
  await expect(a.page).toHaveURL(/[?&]aba=subtarefas$/);
  await a.page.reload();
  await expect(
    a.page.getByRole("tab", { name: /^Subtarefas/ }),
  ).toHaveAttribute("aria-selected", "true");
  const progress = a.page.getByRole("progressbar", {
    name: "Andamento das subtarefas",
  });
  await expect(progress).toHaveAttribute("aria-valuetext", "0 de 2 concluídas");
  const subtasks = a.page.getByRole("list", {
    name: `Subtarefas de T-${main}`,
  });
  await expect(subtasks).toContainText(bia.name);
  await expect(subtasks).toContainText(caio.name);
  await expect(subtasks).toContainText("10/03/2027");
  await expect(subtasks).toContainText("20/03/2027");

  // AC-06: Bia conclui a sua subtarefa; a gestora vê ao recarregar.
  await openTask(b.page, id, first);
  await changeStatus(b.page, "Concluído");

  await a.page.reload();
  await expect(progress).toHaveAttribute("aria-valuetext", "1 de 2 concluídas");

  await a.page.goto(tasksUrl(id));
  await a.page
    .getByRole("button", { name: `Mostrar 2 subtarefas de T-${main}` })
    .click();
  await expect(
    a.page.getByRole("row", { name: /Instalar concentradores/ }),
  ).toContainText("Concluído");

  await a.page.goto(`/projetos/${id}`);
  await expect(summaryStat(a.page, "Concluído")).toHaveText("1");
  await expect(summaryStat(a.page, "Não iniciado")).toHaveText("2");

  await a.context.close();
  await b.context.close();
  await c.context.close();
});

test("AC-20: a segunda edição simultânea recebe conflito com autor e horário", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4201", retry, "Ana Gestora AC20");
  const space = `Espaço AC20 R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(a.page, `Projeto AC20 R${retry}`, space);
  const number = await createTaskViaUi(a.page, id, {
    title: "Revisar o contrato",
  });

  const second = await a.context.newPage();
  for (const page of [a.page, second]) {
    await openTask(page, id, number);
    await page.getByText("Editar dados da tarefa").click();
  }

  await a.page.getByLabel("Título").fill("Revisar o contrato com o jurídico");
  await a.page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(a.page.getByText("Tarefa salva.")).toBeVisible();

  await second.getByLabel("Título").fill("Revisar o contrato até sexta");
  await second.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(
    second.getByRole("alert").filter({ hasText: "Esta tarefa" }),
  ).toContainText(
    new RegExp(
      `Esta tarefa foi alterada por ${owner.name} em \\d{2}/\\d{2}/\\d{4}, \\d{2}:\\d{2}`,
    ),
  );
  await expect(second.getByLabel("Título")).toHaveValue(
    "Revisar o contrato até sexta",
  );

  await second.reload();
  await expect(second.getByRole("heading", { level: 1 })).toContainText(
    "Revisar o contrato com o jurídico",
  );

  await a.context.close();
});

test("convidado responsável muda o status e não edita os dados da tarefa", async ({
  browser,
}, testInfo) => {
  // Fluxo longo (duas pessoas, espaço, projeto, compartilhamento e tarefa pela tela): ~14 s localmente,
  // mas no `next dev` do CI as rotas compilam na primeira visita e passava dos 30 s nas duas tentativas.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4301", retry, "Ana Gestora Convite");
  const guest = person("E2E4302", retry, "Gabi Convidada Tarefa");
  const space = `Espaço Convidado R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const g = await signedInUser(browser, guest, "GUEST");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Convidado R${retry}`,
    space,
  );
  await shareWithPerson(a.page, id, guest, "VIEW");
  const number = await createTaskViaUi(a.page, id, {
    title: "Validar o relatório de campo",
    assignee: guest.name,
  });

  await openTask(g.page, id, number);
  await expect(g.page.getByText("Editar dados da tarefa")).toHaveCount(0);
  await expect(
    g.page.getByRole("combobox", { name: "Responsável" }),
  ).toHaveCount(0);
  await changeStatus(g.page, "Em andamento");
  await g.page.reload();
  await expect(
    g.page.getByRole("main").locator("header").getByText("Em andamento"),
  ).toBeVisible();

  await g.page.goto(tasksUrl(id));
  await expect(g.page.getByRole("link", { name: "Nova tarefa" })).toHaveCount(
    0,
  );

  await a.context.close();
  await g.context.close();
});

test("filtro pelo popover vira chip removível na URL GET; a primeira tarefa aparece sem rolar", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E5101", retry, "Ana Gestora Filtro");
  const space = `Espaço Filtro R${retry}`;
  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Filtro R${retry}`,
    space,
  );
  const title = "Conferir quadro de medição";
  await createTaskViaUi(a.page, id, { title });
  const page = a.page;

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(tasksUrl(id));
  const firstRow = page.getByRole("row", { name: new RegExp(title) });
  await expect(firstRow).toBeVisible();
  // Critério de aceite 1: a primeira linha da tabela aparece sem rolar.
  expect((await firstRow.boundingBox())?.y).toBeLessThan(768);

  const filter = page.getByRole("button", { name: "Filtro", exact: true });
  await expect(filter).toHaveAttribute("aria-expanded", "false");
  await filter.click();
  await expect(filter).toHaveAttribute("aria-expanded", "true");
  const form = page.getByRole("search", { name: "Filtrar tarefas" });
  await chooseOption(page, form.getByLabel("Status"), "Em andamento");
  await form.getByRole("button", { name: "Filtrar" }).click();

  await expect(page).toHaveURL(/[?&]status=/);
  const chip = page.getByRole("link", {
    name: "Remover filtro Status: Em andamento",
  });
  await expect(chip).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Filtro 1 ativo" }),
  ).toBeVisible();
  await expect(page.getByText("Nenhuma tarefa encontrada")).toBeVisible();

  await chip.click();
  await expect(page).not.toHaveURL(/status=/);
  await expect(chip).toHaveCount(0);
  await expect(
    page.getByRole("row", { name: new RegExp(title) }),
  ).toBeVisible();

  // Esc fecha o popover e devolve o foco ao botão Filtro.
  await page.getByRole("button", { name: "Filtro", exact: true }).click();
  await expect(form).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Filtro", exact: true }),
  ).toBeFocused();

  // A busca da barra mantém o agrupamento escolhido.
  await page.goto(`${tasksUrl(id)}?agrupar=status`);
  const search = page.getByRole("searchbox", { name: "Buscar tarefas" });
  await search.fill("medição");
  await search.press("Enter");
  await expect(page).toHaveURL(/[?&]q=/);
  expect(new URL(page.url()).searchParams.get("agrupar")).toBe("status");

  // No celular o primeiro cartão aparece sem rolar.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(tasksUrl(id));
  const card = page.getByRole("link", { name: new RegExp(title) }).first();
  await expect(card).toBeVisible();
  expect((await card.boundingBox())?.y).toBeLessThan(844);

  await a.context.close();
});
test("edição na lista: status e responsável gravam pela célula, com o foco acompanhando, e persistem", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4901", retry, "Ana Gestora Célula");
  const mate = person("E2E4902", retry, "Bia Campo Célula");
  const space = `Espaço Célula R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, mate, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Célula R${retry}`,
    space,
  );
  await shareWithPerson(a.page, id, mate, "EDIT");
  const number = await createTaskViaUi(a.page, id, {
    title: "Ajustar o relé de proteção",
  });
  const page = a.page;
  const status = (name: string) =>
    page.getByRole("combobox", { name: `Status de T-${number}: ${name}` });
  const assignee = (name: string) =>
    page.getByRole("combobox", {
      name: `Responsável de T-${number}: ${name}`,
    });

  // Agrupada por status: ao gravar, a linha muda de grupo e o foco vai junto. Esperar pelo grupo: o valor
  // novo aparece antes (otimista), com a célula ainda gravando e sem abrir.
  const inGroup = (group: string) =>
    page
      .getByRole("region", { name: new RegExp(`^${group}`) })
      .getByRole("combobox", { name: `Status de T-${number}: ${group}` });
  await page.goto(`${tasksUrl(id)}?agrupar=status`);
  await chooseOption(page, status("A fazer"), "Em andamento");
  await expect(inGroup("Em andamento")).toBeFocused({ timeout: 20_000 });

  // Pelo teclado; Esc não grava.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "A fazer" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(status("Em andamento")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "A fazer" })).toBeVisible();
  await page.keyboard.press("Home");
  // O Radix move o foco num `setTimeout`: sem esperar, o Enter escolhe a opção que já estava marcada.
  await expect(page.getByRole("option", { name: "A fazer" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(inGroup("A fazer")).toBeFocused({ timeout: 20_000 });

  await chooseOption(page, assignee("Sem responsável"), mate.name);
  await expect(page.getByText("Responsável atualizado.")).toBeVisible();
  await expect(assignee(mate.name)).toBeFocused();

  await page.reload();
  await expect(status("A fazer")).toBeVisible();
  await expect(assignee(mate.name)).toBeVisible();

  await a.context.close();
  await b.context.close();
});

test("edição na lista: prioridade, vencimento e etiquetas gravam pela célula e no painel, e persistem", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E5001", retry, "Ana Gestora Planejamento");
  const space = `Espaço Planejamento R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const page = a.page;
  const id = await createProjectViaUi(
    page,
    `Projeto Planejamento R${retry}`,
    space,
  );
  await page.goto(`/projetos/${id}/configuracoes`);
  await page.locator("#etiqueta-nova-nome").fill("Cliente prioritário");
  await page.getByRole("button", { name: "Criar etiqueta" }).click();
  await expect(page.getByRole("list", { name: "Etiquetas" })).toContainText(
    "Cliente prioritário",
  );
  const first = await createTaskViaUi(page, id, {
    title: "Calibrar o medidor",
    dueDate: "2027-03-10",
  });
  const second = await createTaskViaUi(page, id, {
    title: "Emitir o laudo",
    dueDate: "2027-04-10",
  });

  const priority = (name: string) =>
    page.getByRole("combobox", { name: `Prioridade de T-${first}: ${name}` });
  const due = (number: number, value: string) =>
    page.getByRole("button", { name: `Vencimento de T-${number}: ${value}` });
  const dueInput = page.getByLabel(`Vencimento de T-${first}`, {
    exact: true,
  });
  const labels = (names: string) =>
    page.getByRole("button", { name: `Etiquetas de T-${first}: ${names}` });
  const titles = page.locator("tbody a[data-tarefa]");

  await page.goto(tasksUrl(id));
  await chooseOption(page, priority("Média"), "Crítica");
  await expect(page.getByText("Prioridade atualizada.")).toBeVisible();
  await expect(priority("Crítica")).toBeFocused();
  // O valor novo aparece antes (otimista): a próxima edição da mesma tarefa só depois de gravar, senão
  // vai com a versão antiga.
  await expect(priority("Crítica")).not.toHaveAttribute("aria-busy", "true");

  // Pelo teclado, o vencimento novo muda a linha de posição e o foco vai junto; Esc não grava.
  await expect(titles).toHaveText(["Calibrar o medidor", "Emitir o laudo"]);
  await due(first, "10/03/2027").focus();
  await page.keyboard.press("Enter");
  await dueInput.fill("2027-06-30");
  await page.keyboard.press("Escape");
  await expect(due(first, "10/03/2027")).toBeFocused();
  await page.keyboard.press("Enter");
  await dueInput.fill("2027-05-10");
  await page.keyboard.press("Enter");
  await expect(titles).toHaveText(["Emitir o laudo", "Calibrar o medidor"], {
    timeout: 20_000,
  });
  await expect(due(first, "10/05/2027")).toBeFocused();

  // Sair do campo também grava.
  await due(second, "10/04/2027").click();
  await page
    .getByLabel(`Vencimento de T-${second}`, { exact: true })
    .fill("2027-04-20");
  await page.getByRole("heading", { level: 1 }).click();
  await expect(due(second, "20/04/2027")).toBeVisible();

  await labels("Sem etiquetas").click();
  await page.getByRole("checkbox", { name: "Cliente prioritário" }).check();
  await page.getByRole("button", { name: "Aplicar etiquetas" }).click();
  await expect(page.getByText("Etiquetas salvas.")).toBeVisible();
  await expect(labels("Cliente prioritário")).toBeFocused();

  // Logo em seguida, outro campo da mesma tarefa: a célula espera a gravação (o clique do Playwright
  // aguarda o `aria-disabled` sair) em vez de mandar a versão antiga e voltar como conflito.
  await chooseOption(page, priority("Crítica"), "Alta");
  await expect(priority("Alta")).not.toHaveAttribute("aria-busy", "true");
  await chooseOption(page, priority("Alta"), "Crítica");
  await expect(priority("Crítica")).not.toHaveAttribute("aria-busy", "true");
  await expect(page.getByText(/foi alterado por outra pessoa/)).toHaveCount(0);

  await page.reload();
  await expect(priority("Crítica")).toBeVisible();
  await expect(due(first, "10/05/2027")).toBeVisible();
  await expect(due(second, "20/04/2027")).toBeVisible();
  await expect(labels("Cliente prioritário")).toBeVisible();

  // No painel: Esc com mudança só desfaz; sem mudança fecha.
  await page.locator(`a[data-tarefa="${first}"]:visible`).first().click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible({ timeout: 20_000 });
  await chooseOption(
    page,
    panel.getByRole("combobox", { name: "Prioridade", exact: true }),
    "Baixa",
  );
  // Primeira action pela rota do painel: no `next dev` passa dos 5 s padrão.
  await expect(page.getByText("Prioridade atualizada.")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    panel.getByRole("form", { name: "Mudar prioridade" }),
  ).not.toHaveAttribute("aria-busy", "true");
  const panelDue = panel.getByLabel("Vencimento", { exact: true });
  await panelDue.focus();
  await panelDue.fill("2027-07-01");
  await page.keyboard.press("Escape");
  await expect(panelDue).toHaveValue("2027-05-10");
  await expect(panel).toBeVisible();
  await panelDue.fill("2027-07-01");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Vencimento atualizado.").first()).toBeVisible({
    timeout: 20_000,
  });
  await expect(panelDue).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(due(first, "01/07/2027")).toBeVisible();
  await expect(priority("Baixa")).toBeVisible();

  await a.context.close();
});

test("tarefa vencida concluída pela lista mostra a data e o atraso", async ({
  browser,
}, testInfo) => {
  const retry = testInfo.retry;
  // Passa perto dos 30 s no servidor de desenvolvimento.
  test.slow();
  const owner = person("E2E5501", retry, "Lia Gestora Prazo");
  const space = `Espaço Prazo R${retry}`;
  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(a.page, `Projeto Prazo R${retry}`, space);
  const number = await createTaskViaUi(a.page, id, {
    title: "Revisar o aterramento",
    dueDate: "2026-01-10",
  });
  const page = a.page;
  const status = (name: string) =>
    page.getByRole("combobox", { name: `Status de T-${number}: ${name}` });
  const row = page.getByRole("row", { name: /Revisar o aterramento/ });
  const today = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
  }).format(new Date());

  await page.goto(tasksUrl(id));
  await expect(row.getByText("Atrasada")).toBeVisible();
  await chooseOption(page, status("A fazer"), "Concluído");
  await expect(row.getByText("Concluída com atraso")).toBeVisible({
    timeout: 20_000,
  });
  await expect(row.getByRole("cell").last()).toHaveText(today);
  await expect(row.getByText("Atrasada", { exact: true })).toHaveCount(0);

  // No painel, a data aparece em Detalhes.
  await page.locator(`a[data-tarefa="${number}"]:visible`).first().click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("Conclusão", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(panel.getByText("Concluída com atraso")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // Reabrir apaga a data.
  await expect(status("Concluído")).not.toHaveAttribute("aria-busy", "true");
  await chooseOption(page, status("Concluído"), "A fazer");
  await expect(row.getByText("Atrasada", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(row.getByRole("cell").last()).toHaveText("—");

  await a.context.close();
});

test("link direto de tarefa sem acesso ao projeto é 404", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4401", retry, "Ana Gestora 404");
  const outsider = person("E2E4402", retry, "Caio Fora 404");
  const space = `Espaço Tarefa 404 R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const c = await signedInUser(browser, outsider, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(a.page, `Projeto 404 R${retry}`, space);
  const number = await createTaskViaUi(a.page, id, {
    title: "Tarefa reservada",
  });

  await c.page.goto(`${tasksUrl(id)}/${number}`);
  await expect(
    c.page.getByRole("heading", { level: 1, name: "Tarefa não encontrada" }),
  ).toBeVisible();
  await expect(c.page.getByText("Tarefa reservada")).toHaveCount(0);

  await a.context.close();
  await c.context.close();
});

test("linha única nas duas densidades, densidade guardada, criação pelo rodapé do grupo e sem rolagem horizontal", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E5201", retry, "Ana Gestora Densidade");
  const space = `Espaço Densidade R${retry}`;
  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    a.page,
    `Projeto Densidade R${retry}`,
    space,
  );
  const title =
    "Substituir o disjuntor geral do quadro de distribuição principal da subestação norte";
  await createTaskViaUi(a.page, id, { title });
  const lateTitle =
    "Revisar fiação antiga do alimentador secundário do galpão de ferramentas e almoxarifado";
  await createTaskViaUi(a.page, id, {
    title: lateTitle,
    dueDate: "2020-01-01",
  });
  const page = a.page;
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(tasksUrl(id));
  const row = page.getByRole("row", { name: new RegExp(title.slice(0, 20)) });
  await expect(row).toBeVisible();
  const toggle = page.getByRole("button", { name: "Compacta", exact: true });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  // Critério de aceite 3: confortável até 41 px, compacta até 33 px (título longo continua numa linha).
  expect((await row.boundingBox())?.height).toBeLessThanOrEqual(41);
  expect(await overflow()).toBeLessThanOrEqual(0);

  // Desktop estreito com a barra lateral aberta: só a tabela rola, nunca a página (L9).
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(row).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  // O título nunca some (largura mínima) e nada da linha vaza da célula fixa.
  const lateLink = page.getByRole("link", { name: lateTitle });
  const lateBox = await lateLink.boundingBox();
  expect(lateBox?.width).toBeGreaterThanOrEqual(120);
  const cellOverflow = await lateLink.evaluate((link) => {
    const cell = link.closest("td") as HTMLElement;
    return cell.scrollWidth - cell.clientWidth;
  });
  expect(cellOverflow).toBeLessThanOrEqual(1);
  // Com o lote ativo, a coluna de seleção encosta na coluna Tarefa (sem faixa vazia ao rolar).
  const selection = page.getByRole("columnheader", { name: "Seleção" });
  await expect(selection).toBeVisible();
  const selBox = await selection.boundingBox();
  const taskBox = await page
    .getByRole("columnheader", { name: "Tarefa" })
    .first()
    .boundingBox();
  expect((selBox?.x ?? 0) + (selBox?.width ?? 0)).toBeCloseTo(
    taskBox?.x ?? -1,
    0,
  );
  await page.setViewportSize({ width: 1366, height: 768 });
  const comfortable = (await row.boundingBox())?.height ?? 0;
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-densidade]").first()).toHaveAttribute(
    "data-densidade",
    "compacta",
  );
  expect((await row.boundingBox())?.height).toBeLessThanOrEqual(33);
  expect((await row.boundingBox())?.height).toBeLessThan(comfortable);

  // Critério de aceite 4: a densidade se mantém ao recarregar, já no primeiro render.
  await page.reload();
  await expect(page.locator("[data-densidade]").first()).toHaveAttribute(
    "data-densidade",
    "compacta",
  );
  await expect(
    page.getByRole("button", { name: "Compacta", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect((await row.boundingBox())?.height).toBeLessThanOrEqual(33);

  // Linha com contador (Atrasada) também cabe em 32 px.
  const lateRow = page.getByRole("row", { name: new RegExp(lateTitle) });
  await expect(lateRow.getByText("Atrasada")).toBeVisible();
  expect((await lateRow.boundingBox())?.height).toBeLessThanOrEqual(33);

  // Criação rápida no rodapé do grupo (lista); o campo limpa e o foco fica nele.
  const footer = page.getByRole("textbox", { name: /^Nova tarefa em / });
  const created = "Instalar relé de proteção";
  await footer.fill(created);
  await footer.press("Enter");
  await expect(page.getByRole("link", { name: created }).first()).toBeVisible();
  await expect(footer).toHaveValue("");
  await expect(footer).toBeFocused();

  // Recolher o grupo esconde as tarefas e o rodapé.
  const collapse = page.getByRole("button", { name: /^Grupo / });
  await collapse.click();
  await expect(collapse).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("link", { name: created })).toBeHidden();
  await collapse.click();
  await expect(page.getByRole("link", { name: created }).first()).toBeVisible();

  // Por status não há rodapé de criação.
  await page.goto(`${tasksUrl(id)}?agrupar=status`);
  await expect(row).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: /^Nova tarefa em / }),
  ).toHaveCount(0);

  // Celular: cartões, sem rolagem horizontal da página.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(tasksUrl(id));
  await expect(
    page.getByRole("link", { name: new RegExp(title.slice(0, 20)) }).first(),
  ).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);

  await a.context.close();
});

test("tarefa em painel lateral: abre por link com a lista atrás, anterior/próxima, Esc devolve o foco, recarregar abre a página inteira e Nova tarefa não é interceptada", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4701", retry, "Ana Gestora Painel");
  const space = `Espaço Painel R${retry}`;
  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const page = a.page;
  const id = await createProjectViaUi(page, `Projeto Painel R${retry}`, space);
  const first = await createTaskViaUi(page, id, { title: "Painel primeira" });
  const second = await createTaskViaUi(page, id, { title: "Painel segunda" });
  const link = (number: number) =>
    page.locator(`a[data-tarefa="${number}"]:visible`);
  const panel = page.getByRole("dialog");

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(tasksUrl(id));
  await link(first).click();

  // Painel com a URL da tarefa; a lista continua montada atrás.
  await expect(page).toHaveURL(new RegExp(`/tarefas/${first}$`), {
    timeout: 20_000,
  });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Painel primeira");
  await expect(page.locator("a[data-tarefa]:visible")).toHaveCount(2);
  // O foco começa no painel e o link de volta à lista (redundante com fechar) não aparece nele.
  await expect(panel).toBeFocused();
  await expect(panel.getByRole("link", { name: /^Tarefas de/ })).toHaveCount(0);

  // As abas funcionam dentro do painel e o link da página inteira acompanha a aba do endereço.
  await openTab(page, "Checklist");
  await expect(page).toHaveURL(/\?aba=checklist$/);
  await expect(
    panel.getByRole("link", { name: "Abrir em página inteira" }),
  ).toHaveAttribute("href", new RegExp(`/tarefas/${first}\\?aba=checklist$`));
  await openTab(page, "Detalhes");

  // Anterior/próxima trocam a tarefa do painel sem empilhar histórico.
  const forward = panel.getByRole("link", { name: "Próxima tarefa" });
  const backward = panel.getByRole("link", { name: "Tarefa anterior" });
  const wentForward = (await forward.count()) > 0;
  const other = wentForward ? forward : backward;
  await other.click();
  await expect(page).toHaveURL(new RegExp(`/tarefas/${second}$`));
  await expect(panel).toContainText("Painel segunda");

  // Setas ↑ ↓ com o foco no painel fazem o mesmo; o foco no link já clicado não impede.
  const back = wentForward ? "ArrowUp" : "ArrowDown";
  await page.keyboard.press(back);
  await expect(page).toHaveURL(new RegExp(`/tarefas/${first}$`));
  await expect(panel).toContainText("Painel primeira");
  await page.keyboard.press(back === "ArrowUp" ? "ArrowDown" : "ArrowUp");
  await expect(page).toHaveURL(new RegExp(`/tarefas/${second}$`));
  await expect(panel).toContainText("Painel segunda");

  // Esc fecha, a URL volta à lista e o foco volta ao link da tarefa aberta.
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${tasksUrl(id)}$`));
  await expect(link(second)).toBeFocused();

  // Voltar do navegador também fecha o painel; avançar reabre.
  await link(first).click();
  await expect(panel).toBeVisible();
  await page.goBack();
  await expect(panel).toBeHidden();
  await page.goForward();
  await expect(panel).toBeVisible();

  // Recarregar a URL da tarefa abre a página inteira, sem painel.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    `T-${first}`,
  );
  await expect(panel).toHaveCount(0);

  // "Nova tarefa" na lista abre a página de criação (não é interceptada pelo painel).
  await page.goto(tasksUrl(id));
  await page.getByRole("link", { name: "Nova tarefa" }).click();
  await expect(page).toHaveURL(/\/tarefas\/nova$/);
  await expect(page.getByLabel("Título")).toBeVisible();
  await expect(panel).toHaveCount(0);
});

test("quadro: aba Quadro agrupa por status, arrastar com o mouse e o menu Mover para… mudam o status e o cartão abre o painel", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4801", retry, "Ana Gestora Quadro");
  const space = `Espaço Quadro R${retry}`;
  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const page = a.page;
  const id = await createProjectViaUi(page, `Projeto Quadro R${retry}`, space);
  const first = await createTaskViaUi(page, id, { title: "Quadro primeira" });
  await page.setViewportSize({ width: 1366, height: 768 });

  // A aba Quadro leva ao `?visao=quadro` agrupado por status, com uma coluna por status do fluxo.
  await page.goto(tasksUrl(id));
  await page
    .getByRole("navigation", { name: "Visualização" })
    .getByRole("link", { name: "Quadro" })
    .click();
  await expect(page).toHaveURL(/visao=quadro/, { timeout: 20_000 });
  const column = (name: string) =>
    page.getByRole("region", { name: new RegExp(`^${name}`) });
  await expect(column("A fazer")).toContainText("Quadro primeira");
  await expect(column("Em andamento")).toBeVisible();
  await expect(column("Concluído")).toBeVisible();

  // Arrastar com o mouse muda o status.
  const card = column("A fazer").getByRole("listitem");
  await card.dragTo(column("Em andamento").getByRole("list"));
  await expect(column("Em andamento")).toContainText("Quadro primeira", {
    timeout: 15_000,
  });
  await expect(column("A fazer")).not.toContainText("Quadro primeira");
  // O menu do cartão volta quando o servidor responde: só então a próxima ação usa a versão nova.
  const moveMenu = page.getByRole("button", {
    name: `Mover T-${first} para…`,
  });
  await expect(moveMenu).toBeVisible();

  // O mesmo pelo teclado: o menu Mover para… do cartão.
  await moveMenu.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Concluído" }).click();
  await expect(column("Concluído")).toContainText("Quadro primeira", {
    timeout: 15_000,
  });

  // Recarregar (depois da resposta do servidor) mostra o que ele gravou.
  await expect(moveMenu).toBeVisible();
  await page.reload();
  await expect(column("Concluído")).toContainText("Quadro primeira");

  // O cartão abre o painel da tarefa, com a URL dela.
  await page
    .getByRole("link", { name: "Quadro primeira", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/tarefas/${first}$`), {
    timeout: 20_000,
  });
  await expect(page.getByRole("dialog")).toContainText("Quadro primeira");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/visao=quadro/);

  // Agrupado por lista: sem arrastar e sem o menu.
  await chooseOption(page, page.getByLabel("Agrupar por"), "Lista");
  await expect(page).toHaveURL(/agrupar=list/);
  await expect(page.getByRole("region", { name: /^Geral/ })).toContainText(
    "Quadro primeira",
  );
  await expect(page.getByRole("button", { name: /^Mover/ })).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Nova tarefa em Geral" }),
  ).toBeVisible();
});

test("Ctrl+K: busca a tarefa pela tecla, abre no painel ou na página e faz as ações do projeto", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E5301", retry, "Duda Gestora CtrlK");
  const space = `Espaço CtrlK R${retry}`;
  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(a.page, `Projeto CtrlK R${retry}`, space);
  const other = await createProjectViaUi(
    a.page,
    `Outro CtrlK R${retry}`,
    space,
  );
  const number = await createTaskViaUi(a.page, id, {
    title: "Calibrar o religador",
  });
  const far = await createTaskViaUi(a.page, other, {
    title: "Trocar o transformador",
  });

  const page = a.page;
  const palette = page.getByRole("dialog", { name: "Busca rápida" });
  const input = palette.getByRole("combobox", {
    name: "Buscar tarefa ou ação",
  });
  const open = async () => {
    await page.keyboard.press("Control+k");
    await expect(palette).toBeVisible();
  };

  // Na lista, o atalho não dispara no campo de busca; fora dele, a tarefa abre no painel (L5).
  await page.goto(tasksUrl(id));
  await page.getByRole("searchbox", { name: "Buscar tarefas" }).focus();
  await page.keyboard.press("Control+k");
  await expect(palette).toBeHidden();
  await page.getByRole("heading", { level: 1 }).click();
  await open();
  await input.fill("religador");
  const found = palette.getByRole("option", { name: /Calibrar o religador/ });
  await expect(found).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: new RegExp(`T-${number}`) });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(new RegExp(`${id}/tarefas/${number}$`));
  // Com o painel aberto, uma ação que leva à lista também o fecha.
  await open();
  await palette.getByRole("option", { name: "Ver em quadro" }).click();
  await expect(page).toHaveURL(/visao=quadro/);
  await expect(panel).toBeHidden();

  // Tarefa de outro projeto, a partir da lista deste: abre inteira, sem 404.
  await open();
  await input.fill(`T-${far}`);
  await expect(
    palette.getByRole("option", { name: /Trocar o transformador/ }),
  ).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${other}/tarefas/${far}$`), {
    timeout: 15_000,
  });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Trocar o transformador",
  );

  // Ações do projeto atual, pelo botão da barra superior.
  await page.goto(tasksUrl(id));
  await page.getByRole("button", { name: "Busca rápida (Ctrl+K)" }).click();
  await palette.getByRole("option", { name: "Ver em quadro" }).click();
  await expect(page).toHaveURL(/visao=quadro/);
  await expect(palette).toBeHidden();
  await open();
  await expect(
    palette.getByRole("option", { name: "Nova tarefa" }),
  ).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/tarefas\/nova$/, { timeout: 15_000 });
  await expect(page.getByLabel("Título")).toBeVisible();

  await a.context.close();
});

test("tarefa só conclui com as subtarefas encerradas, e concluída não recebe subtarefa aberta de volta", async ({
  browser,
}, testInfo) => {
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E5401", retry, "Ana Gestora Conclusão");
  const space = `Espaço Conclusão R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const page = a.page;
  const id = await createProjectViaUi(
    page,
    `Projeto Conclusão R${retry}`,
    space,
  );
  const parent = await createTaskViaUi(page, id, { title: "Entregar o laudo" });
  const child = await createTaskViaUi(page, id, {
    title: "Colher as assinaturas",
    parentNumber: parent,
  });
  const status = (number: number, name: string) =>
    page.getByRole("combobox", { name: `Status de T-${number}: ${name}` });

  await page.goto(tasksUrl(id));
  await chooseOption(page, status(parent, "A fazer"), "Concluído");
  await expect(
    page.getByText(
      `Subtarefa em aberto: T-${child}. Conclua ou cancele antes.`,
    ),
  ).toBeVisible({ timeout: 20_000 });
  await expect(status(parent, "A fazer")).toBeVisible();

  await page.getByRole("button", { name: /Mostrar 1 subtarefa/ }).click();
  await chooseOption(page, status(child, "A fazer"), "Concluído");
  await expect(status(child, "Concluído")).not.toHaveAttribute(
    "aria-busy",
    "true",
  );
  await chooseOption(page, status(parent, "A fazer"), "Concluído");
  await expect(status(parent, "Concluído")).not.toHaveAttribute(
    "aria-busy",
    "true",
  );

  await chooseOption(page, status(child, "Concluído"), "Em andamento");
  await expect(
    page.getByText(
      `A tarefa principal T-${parent} está concluída. Reabra-a antes.`,
    ),
  ).toBeVisible();
  await page.reload();
  await expect(status(parent, "Concluído")).toBeVisible();

  await a.context.close();
});

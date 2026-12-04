import { expect, test, type Page } from "@playwright/test";
import {
  chooseOption,
  createProjectViaUi,
  createSpaceViaMaster,
  createTeamViaMaster,
  person,
  shareWithPerson,
  signedInUser,
} from "./helpers";

const settingsUrl = (id: string) => `/projetos/${id}/configuracoes`;

async function expectNotFound(page: Page, id: string) {
  await page.goto(`/projetos/${id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Página não encontrada" }),
  ).toBeVisible();
}

async function searchResult(page: Page, name: string) {
  await page.goto(`/projetos?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  return page.getByRole("link", { name, exact: true });
}

test("AC-01: projeto compartilhado com equipe em Ver chega ao integrante, sem edição", async ({
  browser,
}, testInfo) => {
  // Fluxo longo (duas pessoas, espaço, equipe, projeto e compartilhamento pela tela): no `next dev` do
  // CI chegava ao fim perto dos 30 s padrão (trace: nenhum passo travado) e passava do limite.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E3101", retry, "Ana Gestora AC01");
  const member = person("E2E3102", retry, "Beto Equipe AC01");
  const space = `Espaço AC01 R${retry}`;
  const team = `Equipe AC01 R${retry}`;
  const project = `Projeto AC01 R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, member, "MEMBER");
  await createSpaceViaMaster(browser, space);
  await createTeamViaMaster(browser, team, [member]);

  const id = await createProjectViaUi(a.page, project, space);
  await a.page.getByRole("link", { name: "Configurações" }).click();
  await expect(a.page).toHaveURL(settingsUrl(id));
  await a.page.getByRole("group", { name: "Tipo" }).getByText("Equipe").click();
  await chooseOption(
    a.page,
    a.page.locator("#compartilhar-alvo"),
    `${team} · 1 integrante`,
  );
  await expect(a.page.locator("#compartilhar-nivel")).toHaveText("Ver");
  await a.page.getByRole("button", { name: "Compartilhar" }).click();
  await expect(
    a.page
      .getByRole("list", { name: "Com acesso" })
      .getByText(team, { exact: true }),
  ).toBeVisible();

  const link = await searchResult(b.page, project);
  await link.click();
  await expect(
    b.page.getByRole("heading", { level: 1, name: project }),
  ).toBeVisible();
  await expect(b.page.getByText("Seu acesso: Ver")).toBeVisible();
  await expect(b.page.getByRole("link", { name: "Configurações" })).toHaveCount(
    0,
  );
  await b.page.goto(settingsUrl(id));
  await expect(
    b.page.getByRole("heading", { level: 1, name: /não tem permissão/ }),
  ).toBeVisible();

  await a.context.close();
  await b.context.close();
});

test("AC-02: sem acesso, 404 no link direto e fora da busca, inclusive depois de revogado", async ({
  browser,
}, testInfo) => {
  // Fluxo longo (duas pessoas, compartilhar e revogar): no servidor de desenvolvimento chega a ~30 s,
  // o limite padrão, e estourava na suíte inteira e até isolado.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E3201", retry, "Ana Gestora AC02");
  const outsider = person("E2E3202", retry, "Caio Fora AC02");
  const space = `Espaço AC02 R${retry}`;
  const project = `Projeto AC02 R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const c = await signedInUser(browser, outsider, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(a.page, project, space);

  await expectNotFound(c.page, id);
  await expect(await searchResult(c.page, project)).toHaveCount(0);

  await shareWithPerson(a.page, id, outsider);
  await c.page.goto(`/projetos/${id}`);
  await expect(
    c.page.getByRole("heading", { level: 1, name: project }),
  ).toBeVisible();

  await a.page
    .getByRole("button", { name: `Revogar acesso de ${outsider.name}` })
    .click();
  const dialog = a.page.getByRole("alertdialog");
  await expect(dialog).toContainText("inclusive por link direto");
  await dialog.getByRole("button", { name: "Revogar" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    a.page
      .getByRole("list", { name: "Com acesso" })
      .getByText(outsider.name, { exact: true }),
  ).toHaveCount(0);

  await expectNotFound(c.page, id);
  await expect(await searchResult(c.page, project)).toHaveCount(0);

  await a.context.close();
  await c.context.close();
});

test("AC-19: arquivar tira da lista padrão e deixa só leitura; restaurar devolve", async ({
  browser,
}, testInfo) => {
  // Fluxo longo (duas pessoas, arquivar e restaurar): ~29 s isolado no servidor de desenvolvimento,
  // colado no limite padrão de 30 s.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E3301", retry, "Ana Gestora AC19");
  const viewer = person("E2E3302", retry, "Beto Leitor AC19");
  const space = `Espaço AC19 R${retry}`;
  const project = `Projeto AC19 R${retry}`;

  const a = await signedInUser(browser, owner, "MEMBER");
  const b = await signedInUser(browser, viewer, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(a.page, project, space);
  await shareWithPerson(a.page, id, viewer);

  await a.page.getByRole("button", { name: "Arquivar projeto" }).click();
  const dialog = a.page.getByRole("alertdialog");
  await expect(dialog).toContainText("Projetos > Arquivados");
  await dialog.getByRole("button", { name: "Arquivar" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    a.page.getByText("Projeto arquivado — somente leitura"),
  ).toBeVisible();

  await expect(await searchResult(a.page, project)).toHaveCount(0);
  await a.page.goto(`/projetos?arquivados=1&q=${encodeURIComponent(project)}`);
  await a.page.getByRole("link", { name: project, exact: true }).click();
  await expect(
    a.page.getByText("Projeto arquivado — somente leitura"),
  ).toBeVisible();

  await b.page.goto(`/projetos/${id}`);
  await expect(
    b.page.getByText("Projeto arquivado — somente leitura"),
  ).toBeVisible();
  await expect(
    b.page.getByRole("button", { name: "Restaurar projeto" }),
  ).toHaveCount(0);

  await a.page.getByRole("button", { name: "Restaurar projeto" }).click();
  await a.page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Restaurar" })
    .click();
  await expect(
    a.page.getByText("Projeto arquivado — somente leitura"),
  ).toHaveCount(0);

  const link = await searchResult(b.page, project);
  await expect(link).toBeVisible();
  await link.click();
  await expect(
    b.page.getByText("Projeto arquivado — somente leitura"),
  ).toHaveCount(0);

  await a.context.close();
  await b.context.close();
});

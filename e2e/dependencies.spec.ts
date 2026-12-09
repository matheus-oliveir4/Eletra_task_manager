import { expect, test, type Page } from "@playwright/test";
import {
  chooseOption,
  createProjectViaUi,
  createSpaceViaMaster,
  createTaskViaUi,
  openTab,
  openTask,
  person,
  signedInUser,
} from "./helpers";

/** Capturas para a revisão visual, só quando pedidas (SHOT_DIR); o CI não grava nada. */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOT_DIR;
  if (dir)
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test("D20 a D23: liga, impede o andamento, aparece na lista e desfaz pela tela", async ({
  browser,
}, testInfo) => {
  // Três tarefas pela tela e várias páginas compiladas na hora no `next dev`.
  test.slow();
  const retry = testInfo.retry;
  const owner = person("E2E4501", retry, "Duda Dependências");
  const space = `Espaço Dependências R${retry}`;
  const { page } = await signedInUser(browser, owner, "MEMBER");
  await createSpaceViaMaster(browser, space);
  const id = await createProjectViaUi(
    page,
    `Projeto Dependências R${retry}`,
    space,
  );
  const design = await createTaskViaUi(page, id, {
    title: "Projeto elétrico do painel",
  });
  const install = await createTaskViaUi(page, id, {
    title: "Instalar o painel na subestação",
  });

  // Sem dependências: estado vazio e o botão de adicionar.
  await openTab(page, "Subtarefas");
  const section = page.getByRole("region", { name: "Dependências" });
  await expect(section).toContainText("Nenhuma dependência.");
  await section.getByRole("button", { name: "Adicionar dependência" }).click();
  const dialog = page.getByRole("dialog", { name: "Adicionar dependência" });
  await chooseOption(
    page,
    dialog.getByLabel("Tarefa"),
    `T-${design} · Projeto elétrico do painel`,
  );
  await shot(page, "dependencias-dialogo-desktop-claro");
  await dialog.getByRole("button", { name: "Adicionar" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Dependência adicionada.")).toBeVisible();

  // D23: aviso no topo, selo no cabeçalho e o grupo Aguarda com a predecessora pendente.
  const notice = page.getByRole("region", { name: "Aguardando dependência" });
  await expect(notice).toContainText(
    `Não pode começar enquanto T-${design} não for concluída ou cancelada.`,
  );
  const waits = section.getByRole("list", { name: "Aguarda" });
  await expect(waits).toContainText("Projeto elétrico do painel");
  await expect(waits).toContainText("Impede iniciar");
  await expect(waits).toContainText("Pendente");
  await shot(page, "dependencias-detalhe-desktop-claro");

  // D22: o servidor recusa iniciar enquanto a predecessora está pendente.
  await openTab(page, "Detalhes");
  const status = page.getByRole("form", { name: "Mudar status" });
  await chooseOption(page, status.getByLabel("Status"), "Em andamento");
  await status.getByRole("button", { name: "Mudar status" }).click();
  await expect(status).toContainText(`Aguardando T-${design}.`);

  // A outra ponta mostra a mesma ligação, em Libera.
  await openTask(page, id, design);
  await openTab(page, "Subtarefas");
  const releases = page
    .getByRole("region", { name: "Dependências" })
    .getByRole("list", { name: "Libera" });
  await expect(releases).toContainText("Instalar o painel na subestação");

  // D23: filtro e selo na lista.
  await page.goto(`/projetos/${id}/tarefas?aguardando=1`);
  const table = page.getByRole("table");
  await expect(
    table.getByRole("link", { name: /Instalar o painel/ }),
  ).toBeVisible();
  await expect(
    table.getByRole("link", { name: /Projeto elétrico/ }),
  ).toHaveCount(0);
  await expect(table.getByText("Aguardando", { exact: true })).toBeVisible();
  await shot(page, "dependencias-lista-desktop-claro");

  // Tema escuro e celular, para a revisão visual.
  if (process.env.SHOT_DIR) {
    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await openTask(page, id, install);
    await shot(page, "dependencias-detalhe-desktop-escuro");
    await page.setViewportSize({ width: 390, height: 844 });
    await openTask(page, id, install);
    await shot(page, "dependencias-detalhe-celular-escuro");
    await page.evaluate(() => localStorage.setItem("theme", "light"));
    await openTask(page, id, install);
    await shot(page, "dependencias-detalhe-celular-claro");
    await page.setViewportSize({ width: 1280, height: 720 });
  }

  // Remover pede confirmação; o aviso some.
  await openTask(page, id, install);
  await openTab(page, "Subtarefas");
  await page
    .getByRole("button", { name: `Remover dependência com T-${design}` })
    .click();
  const confirm = page.getByRole("alertdialog", {
    name: "Remover dependência?",
  });
  await confirm.getByRole("button", { name: "Remover" }).click();
  await expect(page.getByText("Dependência removida.")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Aguardando dependência" }),
  ).toHaveCount(0);
  await openTab(page, "Subtarefas");
  await expect(
    page.getByRole("region", { name: "Dependências" }),
  ).toContainText("Nenhuma dependência.");
});

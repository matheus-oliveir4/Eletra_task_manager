import { expect, test } from "@playwright/test";
import {
  createProjectViaUi,
  createSpaceViaMaster,
  createSprintViaUi,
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

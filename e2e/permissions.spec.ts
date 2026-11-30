import { expect, test } from "@playwright/test";
import { createViaMaster, MASTER, setPasswordViaLink } from "./helpers";
import { matriculaForRetry } from "./identity";

test("convidado não vê administração nem acessa por URL direta", async ({
  browser,
  page,
}, testInfo) => {
  const guest = {
    matricula: matriculaForRetry("E2E2001", testInfo.retry),
    name: "Gabi Convidada",
    password: "senha-convidada-2001",
  };
  const link = await createViaMaster(browser, guest, "GUEST");
  await setPasswordViaLink(page, link, guest.password);
  await expect(page.getByRole("link", { name: "Usuários" })).toHaveCount(0);
  await page.goto("/admin/usuarios");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Você não tem permissão para acessar esta página",
    }),
  ).toBeVisible();
  await expect(page.getByText(MASTER.name)).toHaveCount(0);
});

test("adm não pode cadastrar adm nem agir sobre o master", async ({
  browser,
  page,
}, testInfo) => {
  const admin = {
    matricula: matriculaForRetry("E2E2002", testInfo.retry),
    name: "Alice Adm",
    password: "senha-admin-e2e-2002",
  };
  const link = await createViaMaster(browser, admin, "ADMIN");
  await setPasswordViaLink(page, link, admin.password);
  await page.goto("/admin/usuarios");
  await expect(
    page
      .locator("table")
      .getByRole("button", { name: `Ações para ${MASTER.name}` }),
  ).toHaveCount(0);
  await expect(
    page
      .locator("table")
      .getByRole("button", { name: `Ações para ${admin.name}` }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Novo usuário" }).click();
  await page.getByRole("dialog").getByLabel("Papel").click();
  await expect(page.getByRole("option")).toHaveText([
    "Integrante",
    "Convidado",
  ]);
});

test("visitante sem sessão é levado ao login", async ({ page }) => {
  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/login$/);
});

test("páginas 404 e link inválido explicam o erro em português", async ({
  page,
}) => {
  await page.goto("/pagina-que-nao-existe");
  await expect(
    page.getByRole("heading", { level: 1, name: "Página não encontrada" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ir para o início" }),
  ).toBeVisible();
  await page.goto("/convite/token-invalido");
  await expect(
    page.getByRole("heading", { level: 1, name: "Link indisponível" }),
  ).toBeVisible();
  await expect(
    page.getByText(/inválido, já foi usado ou expirou/),
  ).toBeVisible();
});

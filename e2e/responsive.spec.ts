import { expect, test } from "@playwright/test";
import { MASTER_STATE } from "./helpers";

test.use({ storageState: MASTER_STATE });

for (const path of ["/inicio", "/perfil", "/admin/usuarios"]) {
  test(`${path} sem rolagem horizontal no celular`, async ({ page }) => {
    await page.goto(path);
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

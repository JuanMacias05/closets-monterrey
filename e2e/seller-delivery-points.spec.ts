import { expect, test, type Page } from "@playwright/test";

// Sellers set their own delivery points (20261129000200). Sofía (seed) starts with none, so the
// spec adds one, sees it where buyers see it, and removes it again.
const SOFIA_PHONE = "+528100000002";
const PLACE = "Plaza Fiesta San Agustín, entrada principal";

async function loginAsSofia(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con mi celular (SMS)" }).click();
  await page.getByLabel("Número de celular").fill(SOFIA_PHONE);
  await page.getByRole("button", { name: "Enviar código" }).click();
  await page.getByLabel("Código de verificación").fill("123456");
  await page.getByRole("button", { name: "Verificar código" }).click();
  await expect(page).toHaveURL(/\/panel$/, { timeout: 20_000 });
}

test.setTimeout(90_000);

test("a seller adds her own point with days and hours, buyers see it, and she removes it", async ({ page }) => {
  await loginAsSofia(page);
  await page.goto("/panel/tienda");
  const settings = page.getByRole("region", { name: "Dónde entregas" });
  // The admins' fixed list is gone.
  await expect(settings.getByText("Puntos fijos a los que llegas")).toHaveCount(0);
  await expect(settings.getByText("Aún no tienes puntos.")).toBeVisible();

  const form = settings.getByRole("form", { name: "Agregar punto de entrega" });
  await form.getByLabel("Lugar").fill(PLACE);
  await form.getByLabel("Municipio").selectOption("San Pedro Garza García");
  await form.getByRole("checkbox", { name: "Sáb" }).check();
  await form.getByRole("checkbox", { name: "Mar" }).check();
  await form.getByLabel("Desde").fill("10:00");
  await form.getByLabel("Hasta").fill("09:00");
  await form.getByRole("button", { name: "Agregar punto" }).click();
  await expect(settings.getByText("La hora de inicio debe ser antes que la de fin.")).toBeVisible();

  await form.getByLabel("Hasta").fill("13:30");
  await form.getByRole("button", { name: "Agregar punto" }).click();
  await expect(settings.getByText("Punto agregado.")).toBeVisible({ timeout: 15_000 });
  await expect(settings.getByText(PLACE)).toBeVisible();
  // Monday first, whatever order she ticked them in.
  await expect(settings.getByText("San Pedro Garza García · Mar y Sáb, 10:00 a. m. a 1:30 p. m.")).toBeVisible();

  // Her storefront announces it with where and when.
  await page.goto("/tiendas/closet-00000002");
  await expect(page.getByText(`${PLACE} (San Pedro Garza García) · Mar y Sáb, 10:00 a. m. a 1:30 p. m.`)).toBeVisible({ timeout: 20_000 });

  await page.goto("/panel/tienda");
  // Removing asks first: buyers stop seeing the point at once.
  page.once("dialog", (dialog) => dialog.accept());
  await settings.getByRole("button", { name: `Quitar ${PLACE}` }).click();
  await expect(settings.getByText("Punto quitado.")).toBeVisible({ timeout: 15_000 });
  await expect(settings.getByText("Aún no tienes puntos.")).toBeVisible();
});

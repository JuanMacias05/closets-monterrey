import { expect, test } from "@playwright/test";
import { deleteAccountByEmail, sendAndEnterEmailCode } from "./support/email-auth";

// The account is created and deleted inside the test, so the email is free again afterwards.
const EMAIL = "compradora.se.va@example.com";

test.beforeAll(() => deleteAccountByEmail(EMAIL));

test("a shopper with a clean record deletes her own account", async ({ page }) => {
  await page.goto("/registro");
  await page.getByLabel("Tu nombre").fill("Compradora Que Se Va");
  await page.getByLabel("Link de tu perfil de Facebook").fill("facebook.com/compradora.se.va");
  await page.getByLabel("Tu WhatsApp").fill("8100000011");
  await page.getByLabel("Tu correo").fill(EMAIL);
  await sendAndEnterEmailCode(page, EMAIL, "Crear cuenta");
  // Step 2: buying only.
  await expect(page.getByRole("checkbox", { name: /Comprar/ })).toBeChecked();
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await expect(page).toHaveURL(/\/cuenta$/, { timeout: 20_000 });

  // A buyer-only account has no green bar; Mi cuenta offers to sell or deliver.
  await expect(page.getByRole("navigation", { name: "Herramientas del panel" })).toHaveCount(0);
  await page.getByRole("button", { name: /Mi cuenta/ }).click();
  const account = page.getByRole("group", { name: "Mi cuenta" });
  await expect(account.getByRole("link", { name: "Mis compras" })).toHaveAttribute("href", "/cuenta");
  await expect(account.getByRole("link", { name: "Quiero vender" })).toBeVisible();
  await expect(account.getByRole("link", { name: "Quiero entregar" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Borrar mi cuenta" }).click();
  await expect(page.getByText("¿Borrar tu cuenta para siempre?")).toBeVisible();
  await page.getByRole("button", { name: "Sí, borrar mi cuenta" }).click();
  await expect(page).toHaveURL(/\/\?cuenta=borrada$/);

  // The email has no account any more: login refuses it and points to sign-up.
  await page.goto("/login");
  await page.getByLabel("Tu correo").fill(EMAIL);
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByText("No pudimos enviar el código. Si aún no tienes cuenta, créala primero.")).toBeVisible();
});

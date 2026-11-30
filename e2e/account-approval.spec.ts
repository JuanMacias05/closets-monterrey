import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { deleteAccountByEmail, loginWithEmail, sendAndEnterEmailCode } from "./support/email-auth";

// One account, several activities (20261127000100), with the email login (20261129000100): one
// signs up herself, the other is added by the admin. No seeded account uses these emails; their
// store and courier rows go with the user when it is deleted (cascade).
const NEW_SELLER_EMAIL = "vendedora.recolectora@example.com";
const ADDED_COURIER_EMAIL = "repartidora.agregada@example.com";
const ADMIN_PHONE = "+528100000004";

async function login(page: Page, phone: string, landing: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar con mi celular (SMS)" }).click();
  await page.getByLabel("Número de celular").fill(phone);
  await page.getByRole("button", { name: "Enviar código" }).click();
  await page.getByLabel("Código de verificación").fill("123456");
  await page.getByRole("button", { name: "Verificar código" }).click();
  await expect(page).toHaveURL(landing, { timeout: 20_000 });
}

async function openPanel(page: Page) {
  await page.getByRole("button", { name: /^Panel/ }).click();
  return page.getByRole("group", { name: "Panel" });
}

// Long flows across two browsers; the dev server compiles each new page on first visit.
test.setTimeout(150_000);

// One admin login shared by both flows: the seeded admin logs in by test SMS, and the local stack
// allows 30 an hour for the whole suite.
test.describe.configure({ mode: "serial" });
let adminContext: BrowserContext;
let admin: Page;

test.beforeAll(async ({ browser }) => {
  await deleteAccountByEmail(NEW_SELLER_EMAIL);
  await deleteAccountByEmail(ADDED_COURIER_EMAIL);
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  await login(admin, ADMIN_PHONE, /\/panel$/);
});
test.afterAll(async () => {
  await adminContext?.close();
  await deleteAccountByEmail(ADDED_COURIER_EMAIL);
});

test("she signs up to sell and deliver, waits for review, and gets both columns once approved", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Crear cuenta" }).click();
  await page.getByLabel("Tu nombre").fill("Vendedora Recolectora");
  await page.getByLabel("Link de tu perfil de Facebook").fill("facebook.com/vendedora.recolectora");
  await page.getByLabel("Tu WhatsApp").fill("8100000009");
  await page.getByLabel("Tu correo").fill(NEW_SELLER_EMAIL);
  await sendAndEnterEmailCode(page, NEW_SELLER_EMAIL, "Crear cuenta");

  // After the code, one question with checkboxes; buying is always on.
  await expect(page.getByText("¿Qué quieres hacer en BZRS?")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Comprar/ })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Vender mis prendas/ }).check();
  await page.getByLabel("Nombre de tu bazar").fill("Closet de Prueba Registro");
  await page.getByRole("checkbox", { name: /Entregar pedidos/ }).check();
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Tu cuenta está en revisión." })).toBeVisible({ timeout: 20_000 });
  let menu = await openPanel(page);
  await expect(menu.getByText(/Tu bazar está en revisión/)).toBeVisible();
  await expect(menu.getByText(/Falta tu verificación/)).toBeVisible();

  // The admin approves her store and verifies her as a courier.
  await admin.goto("/panel/admin/vendedoras");
  const row = admin.getByRole("listitem").filter({ hasText: "Closet de Prueba Registro" });
  await expect(row.getByText("En revisión")).toBeVisible();
  await expect(row.getByText("Registro: por su cuenta")).toBeVisible();
  // The WhatsApp she typed at sign-up reaches her store's private settings.
  await expect(row.getByText("+52 81 0000 0009")).toBeVisible();
  await expect(row.getByText("También entrega")).toBeVisible();
  await row.getByRole("button", { name: "Aprobar" }).click();
  await expect(row.getByText("Bazar aprobado")).toBeVisible();
  // The admin's own row never offers to suspend her store.
  await expect(admin.getByRole("listitem").filter({ hasText: "(tú)" }).getByRole("button", { name: "Suspender" })).toHaveCount(0);
  await admin.goto("/panel/admin/recolectoras");
  const courierRow = admin.getByRole("listitem").filter({ hasText: "Vendedora Recolectora" });
  admin.once("dialog", (dialog) => dialog.accept());
  await courierRow.getByRole("button", { name: "Verificar" }).click();
  await expect(courierRow.getByText("Identidad verificada")).toBeVisible();

  // Seller + courier: both columns, and still no admin.
  await page.reload();
  menu = await openPanel(page);
  await expect(menu.getByRole("link", { name: "Mis prendas" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Solicitudes" })).toBeVisible();
  await expect(menu.getByText("Administración del sitio")).toHaveCount(0);
});

test("an admin adds a courier by email, who logs in already verified and sees only her deliveries", async ({ page }) => {
  await admin.goto("/panel/admin/recolectoras");
  await admin.getByRole("button", { name: "+ Agregar persona" }).click();
  const form = admin.getByRole("form", { name: "Agregar persona" });
  await form.getByLabel("Correo").fill(ADDED_COURIER_EMAIL);
  await form.getByLabel("WhatsApp").fill("8100000010");
  await form.getByLabel("Nombre", { exact: true }).fill("Repartidora Agregada");
  await expect(form.getByRole("checkbox", { name: "Entregar" })).toBeChecked();
  await form.getByRole("button", { name: "Agregar" }).click();
  await expect(form.getByText(/Repartidora Agregada ya puede entrar/)).toBeVisible({ timeout: 20_000 });
  const row = admin.getByRole("listitem").filter({ hasText: "Repartidora Agregada" });
  await expect(row.getByText("Identidad verificada")).toBeVisible();
  await expect(row.getByText("Registro: lo hizo un admin")).toBeVisible();
  await expect(row.getByText("+52 81 0000 0010")).toBeVisible();

  // She logs in with her email: verified, only "Tus entregas".
  await loginWithEmail(page, ADDED_COURIER_EMAIL, /\/recolectora$/);
  const menu = await openPanel(page);
  await expect(menu.getByText("Tus entregas", { exact: true })).toBeVisible();
  await expect(menu.getByText("Tu bazar", { exact: true })).toHaveCount(0);
  await expect(menu.getByText("Administración del sitio")).toHaveCount(0);
  await expect(menu.getByText(/Falta tu verificación/)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Mi cuenta/ }).click();
  const account = page.getByRole("group", { name: "Mi cuenta" });
  await expect(account.getByRole("link", { name: "Quiero vender" })).toBeVisible();
  await expect(account.getByRole("link", { name: "Quiero entregar" })).toHaveCount(0);
});

test("login refuses an email with no account and points to sign-up", async ({ page }) => {
  await deleteAccountByEmail(NEW_SELLER_EMAIL);
  await page.goto("/login");
  await page.getByLabel("Tu correo").fill(NEW_SELLER_EMAIL);
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByText("Si aún no tienes cuenta, créala primero.")).toBeVisible();
});

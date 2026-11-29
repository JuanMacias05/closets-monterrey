import { expect, test } from "./fixtures";

// Login is by email code since 20261129000100; the SMS form only shows if
// NEXT_PUBLIC_PHONE_LOGIN_ENABLED is on, so the smoke checks the email form.
test("login page shows the email form without sending it", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Entra a BZRS." })).toBeVisible();
  await expect(page.getByLabel("Tu correo")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar código" })).toBeEnabled();
});

test("privacy, robots and sitemap respond", async ({ page, request }) => {
  const privacy = await page.goto("/privacidad");
  expect(privacy?.status()).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap:");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("<urlset");
});

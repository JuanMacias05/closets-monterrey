import { expect, type Page } from "@playwright/test";

// Login and sign-up send a 6-digit code by email (20261129000100). Locally Supabase delivers
// every email to Mailpit (`npx supabase status` → MAILPIT_URL), so a spec reads the code there.
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitSummary = { ID: string; Created: string };

// The newest code sent to `email` at or after `sentAfter` (ms). Older emails to the same
// address are skipped, so a spec that runs twice never types yesterday's code.
export async function emailCode(email: string, sentAfter: number) {
  const query = encodeURIComponent(`to:"${email}"`);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const { messages } = (await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`)).json()) as { messages: MailpitSummary[] };
    // A second of slack: Mailpit stamps the email after Auth accepted the request.
    const fresh = messages.find((message) => Date.parse(message.Created) >= sentAfter - 1000);
    if (fresh) {
      const { Text } = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${fresh.ID}`)).json()) as { Text: string };
      const code = Text.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No code reached ${email} in Mailpit`);
}

// Presses the button that sends the code ("Enviar código" / "Crear cuenta"), then types the code
// from the email.
export async function sendAndEnterEmailCode(page: Page, email: string, sendButton: string) {
  const sentAfter = Date.now();
  await page.getByRole("button", { name: sendButton }).click();
  await expect(page.getByLabel("Código de verificación")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Código de verificación").fill(await emailCode(email, sentAfter));
  await page.getByRole("button", { name: "Verificar código" }).click();
}

export async function loginWithEmail(page: Page, email: string, landing: RegExp) {
  await page.goto("/login");
  await page.getByLabel("Tu correo").fill(email);
  await sendAndEnterEmailCode(page, email, "Enviar código");
  await expect(page).toHaveURL(landing, { timeout: 20_000 });
}

function adminHeaders() {
  const key = process.env.E2E_SUPABASE_SECRET_KEY;
  if (!key) throw new Error("Run through `npm run test:e2e` so the local Supabase keys are set.");
  return { apikey: key, Authorization: `Bearer ${key}` };
}

// Accounts a spec creates by email are deleted before and after it, so it can run again.
export async function deleteAccountByEmail(email: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const headers = adminHeaders();
  const { users } = (await (await fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers })).json()) as { users: { id: string; email?: string }[] };
  const existing = users.find((user) => user.email === email);
  if (existing) await fetch(`${url}/auth/v1/admin/users/${existing.id}`, { method: "DELETE", headers });
}

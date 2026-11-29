import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      CATALOG_DEMO_MODE: "true",
      // Pins "today" for the new-arrivals rule so the demo catalog's fixed dates give the same
      // split on every run: 13 garments are "new", 19 in total.
      CATALOG_DEMO_NOW: "2026-11-24T00:00:00.000Z",
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      // The courier-expiry webhook (20261126000300) checks this secret and claims with the
      // local secret key. No VAPID keys here, so no push is actually sent.
      CRON_WEBHOOK_SECRET: "e2e-cron-webhook-secret-0123456789",
      SUPABASE_SECRET_KEY: process.env.E2E_SUPABASE_SECRET_KEY ?? "",
      // Everyone logs in by email code; the SMS login stays behind this flag (login-methods.ts).
      // On here so the specs that log in the seeded accounts (made with a test phone) keep using
      // the free fixed codes of [auth.sms.test_otp] instead of one email each.
      NEXT_PUBLIC_PHONE_LOGIN_ENABLED: "true",
    },
  },
});

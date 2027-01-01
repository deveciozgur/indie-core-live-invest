import { defineConfig, devices } from "@playwright/test";
import { ADMIN_KEY, ANON_KEY, APP_PORT, APP_URL, FAKE_SUPABASE_PORT, FAKE_SUPABASE_URL, SERVICE_KEY } from "./test/e2e/env";

/**
 * Tarayıcıda uçtan uca testler (`npm run test:e2e`).
 *
 * Canlı Supabase'e DOKUNMAZ: önce bellek içi veritabanlı sahte Supabase başlar
 * (test/e2e/fake-supabase.ts), sonra uygulama ayrı bir portta, ortam değişkenleri o sahte
 * sunucuyu gösterecek şekilde açılır. `.env.local` içindeki gerçek değerler kullanılmaz:
 * Next.js, süreçte zaten tanımlı olan değişkenleri .env dosyalarıyla ezmez.
 *
 * `reuseExistingServer: false` bilerek: açık bir `next dev` canlı veritabanına bağlıdır ve
 * testler ona karşı ÇALIŞMAMALIDIR. Aynı klasörde başka bir `next dev` açıksa Next.js ikinci
 * sunucuyu başlatmaz — testten önce onu kapatın.
 */
export default defineConfig({
  testDir: "./test/e2e",
  testMatch: "**/*.spec.ts",
  // Tek veritabanı paylaşılır → testler sırayla
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP_URL,
    locale: "tr-TR",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npx tsx test/e2e/fake-supabase.ts",
      url: `http://127.0.0.1:${FAKE_SUPABASE_PORT}/__e2e/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npx next dev -p ${APP_PORT}`,
      url: `${APP_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: FAKE_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
        SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
        ADMIN_SECRET_KEY: ADMIN_KEY,
        NEXT_PUBLIC_SITE_URL: APP_URL,
        NEXT_TELEMETRY_DISABLED: "1",
        // Sürüm denetimi testleri: sabit bir sürüm kimliği ve kısa süreler
        E2E_BUILD_ID: "e2e-build-1",
        NEXT_PUBLIC_VERSION_CHECK_FAST: "1",
      },
    },
  ],
});

import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { ADMIN_KEY, FAKE_SUPABASE_URL } from "./env";

/**
 * Tarayıcıda uçtan uca akışlar: telefon (katılım, yatırım), admin (giriş, sahne yönetimi) ve
 * sahne ekranı. Veritabanı sahte Supabase'tedir (bellek içi) — canlıya hiçbir istek gitmez.
 */

const STARTUPS = [
  { name: "E2E Alfa", tagline: "Birinci deneme girişimi", founders: "Alfa Ekibi" },
  { name: "E2E Beta", tagline: "İkinci deneme girişimi", founders: "Beta Ekibi" },
  { name: "E2E Gama", tagline: "Üçüncü deneme girişimi", founders: "Gama Ekibi" },
];

async function sql<T = Record<string, unknown>>(request: APIRequestContext, query: string, params: unknown[] = []): Promise<T[]> {
  const res = await request.post(`${FAKE_SUPABASE_URL}/__e2e/sql`, { data: { sql: query, params } });
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()) as T[];
}

const config = async (request: APIRequestContext) =>
  (await sql<{ stage_mode: string; registration_open: boolean; active: string | null }>(
    request,
    "select c.stage_mode, c.registration_open, s.name as active from public.event_config c left join public.startups s on s.id = c.active_startup_id",
  ))[0]!;

/** Güvenlik ağı: test sırasında tarayıcı gerçek bir Supabase adresine giderse test kırılır. */
async function guard(page: Page) {
  await page.route(/supabase\.(co|in|com)/, (route) => {
    void route.abort();
    throw new Error(`Test canlı Supabase'e istek atmaya çalıştı: ${route.request().url()}`);
  });
}

async function newPhone(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "tr-TR" });
  const page = await context.newPage();
  await guard(page);
  return page;
}

async function join(page: Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Adınızı veya takma adınızı girin").fill(name);
  await page.getByRole("button", { name: "Etkinliğe Katıl" }).click();
  await expect(page.getByText("Bakiyeniz")).toBeVisible();
  await expect(page.getByText(name)).toBeVisible();
}

async function adminLogin(page: Page) {
  await page.goto("/admin");
  await page.getByLabel("Yönetici anahtarı").fill(ADMIN_KEY);
  await page.getByRole("button", { name: "Giriş Yap" }).click();
  await expect(page.getByRole("button", { name: "Çıkış yap" })).toBeVisible();
}

test.beforeEach(async ({ request, page }) => {
  const res = await request.post(`${FAKE_SUPABASE_URL}/__e2e/reset`, { data: { startups: STARTUPS } });
  expect(res.ok()).toBe(true);
  await guard(page);
});

test("telefon: katılır, yatırım yapar, bakiye ve veritabanı güncellenir", async ({ browser, request }) => {
  const phone = await newPhone(browser);
  await join(phone, "Uçtan Uca");

  // Uygulama sahte veritabanını okuyor: yalnızca orada var olan girişimler listelenir
  for (const s of STARTUPS) await expect(phone.getByRole("button", { name: new RegExp(s.name) })).toBeVisible();
  await expect(phone.getByText("1.000.000")).toBeVisible();

  await phone.getByRole("button", { name: /E2E Beta/ }).click();
  await phone.getByRole("button", { name: "100K $IC yatırım yap", exact: true }).click();
  await expect(phone.getByText("900.000")).toBeVisible();

  await phone.getByRole("button", { name: "50K $IC yatırım yap", exact: true }).click();
  await expect(phone.getByText("850.000")).toBeVisible();

  const investor = await sql<{ nickname: string; remaining_budget: number; total_invested: number }>(
    request,
    "select nickname, remaining_budget, total_invested from public.investors",
  );
  expect(investor).toHaveLength(1);
  expect(investor[0]!.nickname).toContain("Uçtan Uca");
  expect(Number(investor[0]!.remaining_budget)).toBe(850_000);
  expect(Number(investor[0]!.total_invested)).toBe(150_000);

  const raised = await sql<{ name: string; total_raised: number }>(request, "select name, total_raised from public.startups order by pitch_order");
  expect(raised.map((r) => [r.name, Number(r.total_raised)])).toEqual([
    ["E2E Alfa", 0],
    ["E2E Beta", 150_000],
    ["E2E Gama", 0],
  ]);
  expect(await sql(request, "select 1 from public.investments")).toHaveLength(2);

  // Oturum cihazda saklanır: sayfa yenilenince aynı cüzdan gelir, yeni kayıt açılmaz
  await phone.reload();
  await expect(phone.getByText("850.000")).toBeVisible();
  expect(await sql(request, "select 1 from public.investors")).toHaveLength(1);
});

test("telefon: katılım kapalıyken yeni cihaz katılamaz, kayıtlı cihaz devam eder", async ({ browser, request }) => {
  const registered = await newPhone(browser);
  await join(registered, "Erken Gelen");

  await sql(request, "update public.event_config set registration_open = false where id = 1");

  const late = await newPhone(browser);
  await late.goto("/");
  await expect(late.getByText(/yeni katılım şu anda kapalıdır/)).toBeVisible();
  await expect(late.getByRole("button", { name: "Etkinliğe Katıl" })).toHaveCount(0);

  await registered.reload();
  await expect(registered.getByText("Bakiyeniz")).toBeVisible();
  await registered.getByRole("button", { name: /E2E Alfa/ }).click();
  await registered.getByRole("button", { name: "50K $IC yatırım yap", exact: true }).click();
  await expect(registered.getByText("950.000")).toBeVisible();
  expect(await sql(request, "select 1 from public.investors")).toHaveLength(1);
});

test("admin: yanlış anahtar reddedilir", async ({ page }) => {
  await page.goto("/admin");
  await page.getByLabel("Yönetici anahtarı").fill("yanlis-anahtar-000000");
  await page.getByRole("button", { name: "Giriş Yap" }).click();
  await expect(page.getByLabel("Yönetici anahtarı")).toBeVisible();
  await expect(page.getByRole("button", { name: "Çıkış yap" })).toHaveCount(0);

  // Oturum çerezi yokken yönetim verisi de verilmez
  const res = await page.request.get("/api/admin/investors");
  expect(res.status()).toBe(401);
});

test("admin: sunumu başlatır ve oylamayı kilitler; telefon yatırım yapamaz", async ({ page, browser, request }) => {
  const phone = await newPhone(browser);
  await join(phone, "Salondaki");

  await adminLogin(page);
  await page.getByRole("button", { name: "İlk sunumu başlat: E2E Alfa" }).click();
  await expect.poll(async () => config(request)).toMatchObject({ stage_mode: "PITCHING", active: "E2E Alfa", registration_open: true });

  // Sunum sırasında telefon yatırım yapabilir
  await phone.getByRole("button", { name: "250K $IC yatırım yap", exact: true }).click();
  await expect(phone.getByText("750.000")).toBeVisible();

  await page.getByRole("button", { name: /Oylamayı Kilitle/ }).click();
  await expect.poll(async () => config(request)).toMatchObject({ stage_mode: "VOTING_LOCKED", registration_open: false });

  // Telefon ~2,5 sn'de bir yoklar
  await expect(phone.getByText("Oylama şu anda kilitli")).toBeVisible();
  await expect(phone.getByRole("button", { name: "250K $IC yatırım yap", exact: true })).toHaveCount(0);

  const totals = await sql<{ total_raised: number }>(request, "select total_raised from public.startups where name = 'E2E Alfa'");
  expect(Number(totals[0]!.total_raised)).toBe(250_000);
});

test("sahne: lobi sayacı katılımı gösterir, açıklamada şampiyon ilan edilir", async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stage");
  await expect(page.getByText("Salondaki yatırımcı")).toBeVisible();

  // Üç yatırımcı, yatırımlar: Gama 500K, Alfa 200K, Beta 50K
  await sql(
    request,
    `do $$
     declare fp text; i int;
     begin
       for i in 1..3 loop
         fp := 'v1:e2e-stage-fingerprint-' || i;
         perform * from public.register_or_get_investor(fp, 'Sahne ' || i);
       end loop;
       perform * from public.execute_investment_for_device('v1:e2e-stage-fingerprint-1', (select id from public.startups where name = 'E2E Gama'), 500000, null);
       perform * from public.execute_investment_for_device('v1:e2e-stage-fingerprint-2', (select id from public.startups where name = 'E2E Alfa'), 200000, null);
       perform * from public.execute_investment_for_device('v1:e2e-stage-fingerprint-3', (select id from public.startups where name = 'E2E Beta'), 50000, null);
     end $$`,
  );
  const lobbyCounter = page.getByText("Salondaki yatırımcı").locator("..");
  await expect(lobbyCounter).toContainText("3");

  await sql(request, "update public.event_config set stage_mode = 'LEADERBOARD_REVEAL' where id = 1");

  // Sahne ayarı en geç ~4 sn'de yoklar; kürsü sondan başa açılır
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toContainText("E2E Gama", { timeout: 45_000 });
  await expect(page.getByText("Şampiyonu")).toBeVisible();
  await expect(page.getByText("En Yüksek Tek Seferlik Yatırım")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Sahne 1").first()).toBeVisible();
});

test("hata kaydı: tarayıcı hatası temizlenerek kaydedilir, tekrarında sayılır; admin görür ve temizler", async ({ page, browser, request }) => {
  const SECRET_BITS = ["1250000", "ayse@example.com", "3f2a1b4c-1111-4222-8333-444455556666"];
  const throwOnPage = async (target: Page) => {
    // Hata dinleyicileri sayfa etkileşime hazır olunca bağlanır
    await target.locator('html[data-error-reporter="on"]').waitFor({ state: "attached" });
    await target.evaluate((bits) => {
      setTimeout(() => {
        throw new Error(`E2E deneme hatası tutar ${bits[0]} kişi ${bits[1]} kimlik ${bits[2]}`);
      }, 0);
    }, SECRET_BITS);
  };
  const events = () =>
    sql<{ source: string; route: string; message: string; count: number }>(
      request,
      "select source, route, message, count from public.error_events",
    );

  const phone = await newPhone(browser);
  await phone.goto("/");
  await throwOnPage(phone);
  await expect.poll(async () => (await events()).length).toBe(1);

  const [first] = await events();
  expect(first).toMatchObject({ source: "client", route: "/", count: 1 });
  expect(first!.message).toContain("E2E deneme hatası");
  for (const bit of SECRET_BITS) expect(first!.message).not.toContain(bit);

  // Aynı hata başka bir cihazda: yeni satır açılmaz, sayaç artar
  const other = await newPhone(browser);
  await other.goto("/");
  await throwOnPage(other);
  await expect.poll(async () => (await events())[0]?.count).toBe(2);
  expect(await events()).toHaveLength(1);

  // Oturumsuz okunamaz
  expect((await page.request.get("/api/admin/errors")).status()).toBe(401);

  await adminLogin(page);
  await expect(page.getByText("Son hatalar")).toBeVisible();
  await expect(page.getByText(/E2E deneme hatası/).first()).toBeVisible();
  await expect(page.getByText("2 kez")).toBeVisible();

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Temizle" }).click();
  await expect(page.getByText("Kayıtlı hata yok.")).toBeVisible();
  expect(await events()).toHaveLength(0);
});

test("admin: art arda hatalı anahtar kilitlenir, doğru anahtar kilit varken de girer", async ({ page, request }) => {
  test.setTimeout(90_000);
  const attempts = async () =>
    Number((await sql<{ n: number }>(request, "select coalesce(sum(count), 0)::int as n from public.admin_login_attempts"))[0]!.n);

  await page.goto("/admin");
  const key = page.getByLabel("Yönetici anahtarı");
  const lockedMessage = page.getByText(/Çok fazla hatalı deneme/);

  // Kilit mesajı görünene kadar hatalı dene (sunucu belleğindeki fren önceki testlerden
  // deneme taşıyabilir; ortak sayaç her denemeyi sayar)
  let tries = 0;
  while (tries < 8 && !(await lockedMessage.isVisible())) {
    tries += 1;
    const submit = page.getByRole("button", { name: "Giriş Yap" });
    await expect(submit).toBeEnabled();
    await key.fill(`yanlis-anahtar-${tries}-000000`);
    await submit.click();
    await expect.poll(attempts).toBe(tries);
    // Yanıt gelene kadar düğme kapalıdır; açılınca bu denemenin mesajı ekrandadır
    await expect(submit).toBeEnabled();
    await expect(page.getByText(/Yönetici anahtarı hatalı|Çok fazla hatalı deneme/)).toBeVisible();
  }
  await expect(lockedMessage).toBeVisible();
  expect(tries).toBeGreaterThanOrEqual(5);
  expect(tries).toBeLessThanOrEqual(6);
  await expect(page.getByRole("button", { name: "Çıkış yap" })).toHaveCount(0);

  // Kilit hatalı denemeler içindir: doğru anahtar girer ve sayaç sıfırlanır
  await key.fill(ADMIN_KEY);
  await page.getByRole("button", { name: "Giriş Yap" }).click();
  await expect(page.getByRole("button", { name: "Çıkış yap" })).toBeVisible();
  expect(await attempts()).toBe(0);
});

/** Sunucu yeni bir sürüm bildiriyormuş gibi yapar (sayfanın kendi sürümü "e2e-build-1"). */
async function pretendNewDeployment(target: Page) {
  await target.route("**/api/version", (route) => route.fulfill({ json: { build: "e2e-build-2" } }));
}

/** Sayfanın kaç kez yeniden yüklendiğini sayar. */
function countLoads(target: Page) {
  const state = { loads: 0 };
  target.on("load", () => (state.loads += 1));
  return state;
}

test("sürüm denetimi (telefon): yazarken ve yatırım beklerken yenilenmez, sonra bir kez yenilenir", async ({ browser, request }) => {
  const phone = await newPhone(browser);
  await join(phone, "Sürüm Deneme");
  await phone.getByRole("button", { name: /E2E Beta/ }).click();

  // Yatırım isteğini 5 sn geciktir: bu sürede "bekleyen yatırım" vardır
  await phone.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) await new Promise((r) => setTimeout(r, 5_000));
    await route.continue();
  });
  const state = countLoads(phone);

  // 1) Tutar alanına yazılıyor: yeni sürüm görülse de yenilenmez
  // (tıklama yerine odak: geliştirme modundaki Next.js göstergesi alanın köşesini örtüyor)
  await phone.getByLabel("Yatırım tutarı").focus();
  await phone.getByLabel("Yatırım tutarı").pressSequentially("12");
  await pretendNewDeployment(phone);
  await phone.waitForTimeout(4_000);
  expect(state.loads).toBe(0);

  // 2) Yatırım gönderildi, yanıt bekleniyor: dokunulmasa da yenilenmez
  await phone.getByRole("button", { name: "50K $IC yatırım yap", exact: true }).click();
  await phone.waitForTimeout(3_500);
  expect(state.loads).toBe(0);

  // 3) Yanıt geldi ve ekran sakin: bir kez yenilenir, yatırım kaybolmaz ve çift yazılmaz
  await expect.poll(() => state.loads, { timeout: 20_000 }).toBe(1);
  await expect(phone.getByText("950.000")).toBeVisible();
  const investments = await sql<{ amount: number }>(request, "select amount from public.investments");
  expect(investments.map((i) => Number(i.amount))).toEqual([50_000]);

  // 4) Sunucu hâlâ farklı sürüm bildirse de aynı sekme yeniden yenilenmez (döngü koruması)
  await phone.waitForTimeout(6_000);
  expect(state.loads).toBe(1);
});

test("sürüm denetimi (sahne ve admin): sahne yalnızca lobide yenilenir, admin yalnızca uyarı gösterir", async ({ page, browser, request }) => {
  await sql(
    request,
    "update public.event_config set stage_mode = 'PITCHING', active_startup_id = (select id from public.startups where name = 'E2E Alfa') where id = 1",
  );

  const stageContext = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: "tr-TR" });
  const stage = await stageContext.newPage();
  await guard(stage);
  await stage.goto("/stage");
  await expect(stage.getByText("E2E Alfa").first()).toBeVisible();
  const stageState = countLoads(stage);
  await pretendNewDeployment(stage);

  // Sunum sürerken sahne yenilenmez
  await stage.waitForTimeout(6_000);
  expect(stageState.loads).toBe(0);

  // Lobiye dönünce yenilenir
  await sql(request, "update public.event_config set stage_mode = 'LOBBY_QR', active_startup_id = null where id = 1");
  await expect.poll(() => stageState.loads, { timeout: 25_000 }).toBe(1);
  await expect(stage.getByText("Salondaki yatırımcı")).toBeVisible();

  // Admin: uyarı çıkar, sayfa kendiliğinden yenilenmez
  await adminLogin(page);
  const adminState = countLoads(page);
  await pretendNewDeployment(page);
  await expect(page.getByText("Yeni sürüm yayında")).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(5_000);
  expect(adminState.loads).toBe(0);
});

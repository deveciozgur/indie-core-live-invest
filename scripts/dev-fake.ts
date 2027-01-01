import { spawn, spawnSync } from "node:child_process";
import { ADMIN_KEY, ANON_KEY, SERVICE_KEY } from "../test/e2e/env";
import { startFakeSupabase } from "../test/e2e/fake-supabase";

/**
 * Elle deneme ortamı — canlı Supabase'e DOKUNMAZ.
 *
 *   npm run dev:fake
 *
 * Tarayıcı testlerindeki sahte Supabase'i (bellek içi Postgres, tüm migration'lar yüklü) açar,
 * örnek girişimleri ekler ve uygulamayı ona bağlı olarak ayrı bir portta başlatır. Katılım,
 * yatırım, admin ve sahne akışları gerçek veriye zarar vermeden denenebilir.
 *
 * Bilinmesi gerekenler:
 *  - Veriler bellektedir: komut durunca (Ctrl+C) her şey silinir.
 *  - Realtime yoktur; sahne ve admin yoklama yedeğiyle çalışır (mod değişimi birkaç saniye sürer).
 *  - Next.js aynı klasörde ikinci bir `next dev` açmaz: önce `npm run dev`'i kapatın.
 *  - Admin anahtarı gerçek değildir, yalnızca bu ortamda geçerlidir.
 */
const SUPABASE_PORT = 54330;
const APP_PORT = 3110;
const SUPABASE_URL = `http://127.0.0.1:${SUPABASE_PORT}`;
const APP_URL = `http://localhost:${APP_PORT}`;

const DEMO_STARTUPS = [
  { name: "Pixel Forge", tagline: "Bağımsız geliştiriciler için AI destekli sprite stüdyosu", founders: "Ece Kaya, Mert Demir" },
  { name: "Loot Loop", tagline: "Roguelike oyunlar için canlı ekonomi motoru", founders: "Can Yılmaz" },
  { name: "Questly", tagline: "Topluluk görevleriyle Discord'u oyuna çevir", founders: "Zeynep Arslan, Bora Şahin" },
  { name: "NeonNet", tagline: "Mobil multiplayer için 5 dakikada backend", founders: "Deniz Öztürk" },
  { name: "Voxel Valley", tagline: "Çocuklar için kodlama öğreten sandbox oyun", founders: "Selin Aydın, Emre Koç" },
];

async function main() {
  await startFakeSupabase(SUPABASE_PORT);
  const res = await fetch(`${SUPABASE_URL}/__e2e/reset`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ startups: DEMO_STARTUPS }),
  });
  if (!res.ok) throw new Error(`Örnek veriler yüklenemedi: ${res.status}`);

  console.log(
    [
      "",
      "──────────── Elle deneme ortamı (canlıya dokunmaz) ────────────",
      `  Telefon : ${APP_URL}/`,
      `  Sahne   : ${APP_URL}/stage`,
      `  Admin   : ${APP_URL}/admin   (anahtar: ${ADMIN_KEY})`,
      "  Veriler bellekte; Ctrl+C ile her şey silinir.",
      "────────────────────────────────────────────────────────────────",
      "",
    ].join("\n"),
  );

  // process.env'de zaten tanımlı olan değişkenleri Next.js .env.local ile ezmez
  const child = spawn(`npx next dev -p ${APP_PORT}`, {
    stdio: "inherit",
    shell: true,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
      ADMIN_SECRET_KEY: ADMIN_KEY,
      NEXT_PUBLIC_SITE_URL: APP_URL,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });

  const stop = () => {
    if (child.pid && child.exitCode === null) {
      // Windows'ta kabuk üzerinden açılan süreç ağacı yalnızca taskkill ile kapanır
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      else child.kill("SIGTERM");
    }
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  child.on("exit", (code) => process.exit(code ?? 0));
}

main().catch((e) => {
  console.error("✖", e instanceof Error ? e.message : e);
  process.exit(1);
});

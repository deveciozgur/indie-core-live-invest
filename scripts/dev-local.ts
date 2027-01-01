import { execSync, spawn, spawnSync } from "node:child_process";

/**
 * Uygulamayı YEREL Supabase'e (Docker) bağlı olarak çalıştırır — canlıya DOKUNMAZ.
 *
 *   npm run supabase:start   # bir kez: yerel Supabase kapsayıcılarını başlatır (Docker Desktop açık olmalı)
 *   npm run dev:local        # uygulama http://localhost:3120
 *   npm run supabase:stop    # işiniz bitince (veriler Docker biriminde kalır)
 *
 * `npm run dev:fake`'ten farkı: gerçek PostgREST ve Realtime vardır, veriler kalıcıdır ve
 * Supabase Studio (http://127.0.0.1:54323) ile tablolar incelenebilir. Bedeli: Docker Desktop
 * açık olmalı ve birkaç GB bellek/disk kullanır. Günlük denemeler için `dev:fake` yeterlidir.
 *
 * Adres ve anahtarlar `supabase status` çıktısından çalışma anında okunur; depoya yazılmaz.
 * Güvenlik: adres yerel değilse (127.0.0.1 / localhost) betik başlamayı reddeder.
 */
const APP_PORT = 3120;
const APP_URL = `http://localhost:${APP_PORT}`;
/** Yalnızca bu yerel ortamda geçerli, gerçek olmayan admin anahtarı. */
const LOCAL_ADMIN_KEY = "local-admin-key-not-a-real-secret";

function readStatus(): Record<string, string> {
  try {
    const out = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return JSON.parse(out.slice(out.indexOf("{"))) as Record<string, string>;
  } catch {
    console.error("✖ Yerel Supabase çalışmıyor. Önce Docker Desktop'ı açıp `npm run supabase:start` çalıştırın.");
    process.exit(1);
  }
}

function pick(status: Record<string, string>, ...names: string[]): string {
  for (const name of names) if (status[name]) return status[name];
  console.error(`✖ \`supabase status\` çıktısında ${names.join(" / ")} bulunamadı.`);
  process.exit(1);
}

const status = readStatus();
const apiUrl = pick(status, "API_URL");
const anonKey = pick(status, "ANON_KEY", "PUBLISHABLE_KEY");
const serviceKey = pick(status, "SERVICE_ROLE_KEY", "SECRET_KEY");

const host = new URL(apiUrl).hostname;
if (host !== "127.0.0.1" && host !== "localhost") {
  console.error(`✖ Supabase adresi yerel değil (${host}); güvenlik için durduruldu.`);
  process.exit(1);
}

console.log(
  [
    "",
    "──────────── Yerel Supabase ile deneme ortamı (canlıya dokunmaz) ────────────",
    `  Telefon : ${APP_URL}/`,
    `  Sahne   : ${APP_URL}/stage`,
    `  Admin   : ${APP_URL}/admin   (anahtar: ${LOCAL_ADMIN_KEY})`,
    `  Studio  : ${status.STUDIO_URL ?? "http://127.0.0.1:54323"}`,
    "  Veriler Docker'da kalır; sıfırlamak için: npm run supabase:reset",
    "──────────────────────────────────────────────────────────────────────────────",
    "",
  ].join("\n"),
);

// process.env'de zaten tanımlı olan değişkenleri Next.js .env.local ile ezmez
const child = spawn(`npx next dev -p ${APP_PORT}`, {
  stdio: "inherit",
  shell: true,
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: apiUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    ADMIN_SECRET_KEY: LOCAL_ADMIN_KEY,
    NEXT_PUBLIC_SITE_URL: APP_URL,
    NEXT_TELEMETRY_DISABLED: "1",
  },
});

const stop = () => {
  if (child.pid && child.exitCode === null) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code) => process.exit(code ?? 0));

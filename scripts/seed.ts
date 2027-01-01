/**
 * Indie Core Live Invest — geliştirme / prova yardımcıları (yeni şema)
 *
 *   npm run seed                        → girişim yoksa 5 demo girişim ekler
 *   npm run seed -- --investors 150     → + 150 sahte yatırımcı ve rastgele yatırımlar
 *   npm run simulate                    → canlı yatırım akışı (Ctrl+C ile durur)
 *   npm run simulate -- --rate 40       → saniyede ~40 yatırım (sahne kısma testi)
 *   npm run reset                       → yatırımlar silinir, yatırımcı bütçeleri yenilenir
 *   npm run reset -- --delete-investors → yatırımcılar da silinir (etkinlik öncesi)
 *   npm run reset -- --wipe-startups    → girişimler de silinir (tam temizlik)
 *   reset her zaman onay ister: terminalde SIFIRLA yazın ya da --yes ekleyin
 *   (ör. npm run reset -- --delete-investors --yes). Etkileşimsiz ortamda --yes şarttır.
 *
 * .env.local içindeki NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY kullanılır.
 * Sahte yatırımcıların parmak izi "sim:" önekiyle başlar (gerçeklerle karışmaz).
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY .env.local içinde tanımlı olmalı.");
  process.exit(1);
}
const sb = createClient<Database>(url, key, { auth: { persistSession: false } });

const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith("--") ? args[0] : "seed";
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string, def: number) => {
  const i = args.indexOf(`--${n}`);
  const v = i >= 0 ? Number(args[i + 1]) : NaN;
  return Number.isFinite(v) ? v : def;
};

const DEMO = [
  { name: "Pixel Forge", tagline: "Bağımsız geliştiriciler için AI destekli sprite stüdyosu", description: "Konsept çizimden animasyonlu sprite sheet'e dakikalar içinde.", founders: "Ece Kaya, Mert Demir", pitch_order: 1 },
  { name: "Loot Loop", tagline: "Roguelike oyunlar için canlı ekonomi motoru", description: "Oyun içi ekonomiyi oyuncu davranışına göre gerçek zamanlı dengeler.", founders: "Can Yılmaz", pitch_order: 2 },
  { name: "Questly", tagline: "Topluluk görevleriyle Discord'u oyuna çevir", description: "Sunucu üyeleri için gamified görev ve rozet sistemi.", founders: "Zeynep Arslan, Bora Şahin", pitch_order: 3 },
  { name: "NeonNet", tagline: "Mobil multiplayer için 5 dakikada backend", description: "Matchmaking, lobi ve senkronizasyon tek SDK'da.", founders: "Deniz Öztürk", pitch_order: 4 },
  { name: "Voxel Valley", tagline: "Çocuklar için kodlama öğreten sandbox oyun", description: "Bloklarla mantık kur, dünyanı programla.", founders: "Selin Aydın, Emre Koç", pitch_order: 5 },
];
const FIRST = ["Ahmet", "Ayşe", "Mehmet", "Elif", "Can", "Zeynep", "Burak", "Deniz", "Emre", "Selin", "Mert", "Ece", "Oğuz", "İrem", "Kaan", "Defne", "Arda", "Yağmur", "Barış", "Melis"];
const LAST = [..."ABCÇDEFGHIİKLMNOÖPRSŞTUÜVYZ"];
const AMOUNTS = [50_000, 50_000, 100_000, 100_000, 100_000, 250_000, 250_000, 500_000];

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeName = () => `${pick(FIRST)} ${pick(LAST)}.`;

async function ensureStartups() {
  const { count, error } = await sb.from("startups").select("id", { count: "exact", head: true });
  if (error) throw error;
  if (count) return console.log(`• ${count} girişim zaten var.`);
  const { error: e } = await sb.from("startups").insert(DEMO);
  if (e) throw e;
  console.log(`✔ ${DEMO.length} demo girişim eklendi.`);
}

async function createInvestors(n: number): Promise<string[]> {
  const fps: string[] = [];
  for (let i = 0; i < n; i += 20) {
    const batch = Array.from({ length: Math.min(20, n - i) }, () => `sim:${crypto.randomUUID()}`);
    await Promise.all(
      batch.map(async (fp) => {
        const { error } = await sb.rpc("register_or_get_investor", { p_fingerprint: fp, p_nickname: fakeName() });
        if (error) throw error;
      }),
    );
    fps.push(...batch);
  }
  console.log(`✔ ${n} sahte yatırımcı katıldı.`);
  return fps;
}

/** Şu an yatırım yapılabilir girişimler (mod + kapsam). */
async function targets(): Promise<string[]> {
  const { data: c } = await sb.from("event_config").select("*").eq("id", 1).single();
  if (!c || !["LOBBY_QR", "PITCHING"].includes(c.stage_mode)) return [];
  if (c.investment_scope === "ACTIVE_ONLY") return c.active_startup_id ? [c.active_startup_id] : [];
  const { data } = await sb.from("startups").select("id");
  return (data ?? []).map((s) => s.id);
}

async function invest(fp: string, startup: string) {
  const { error } = await sb.rpc("execute_investment_for_device", { p_fingerprint: fp, p_startup_id: startup, p_amount: pick(AMOUNTS) });
  return error?.message ?? null;
}

async function seedInvestments(fps: string[]) {
  const t = await targets();
  if (!t.length) return console.warn("⚠ Yatırım kapalı (mod/kapsam) — yatırım eklenmedi.");
  const weights = t.map(() => 0.3 + Math.random());
  const weighted = () => {
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < t.length; i++) if ((r -= weights[i]!) <= 0) return t[i]!;
    return t[0]!;
  };
  let ok = 0;
  for (let round = 0; round < 3; round++) {
    const batch = fps.filter(() => Math.random() < 0.8);
    for (let i = 0; i < batch.length; i += 25) {
      const res = await Promise.all(batch.slice(i, i + 25).map((fp) => invest(fp, weighted())));
      ok += res.filter((e) => e === null).length;
    }
    await sleep(150); // yatırımcı başına 100 ms kötüye kullanım freni
  }
  console.log(`✔ ${ok} yatırım işlendi.`);
}

async function simulate() {
  const n = opt("investors", 60);
  const rate = Math.max(0.5, opt("rate", 2)); // yatırım/sn
  console.log(`▶ Simülasyon: ${n} yatırımcı, ~${rate}/sn. Durdurmak için Ctrl+C.`);
  const fps = await createInvestors(n);
  let sent = 0;
  let cached: string[] = [];
  let lastFetch = 0;
  for (;;) {
    if (Date.now() - lastFetch > 2000) {
      cached = await targets();
      lastFetch = Date.now();
    }
    if (cached.length) {
      void invest(pick(fps), pick(cached)).then((e) => {
        if (!e) process.stdout.write(`\r💸 ${++sent} yatırım`);
      });
    }
    await sleep((1000 / rate) * (0.5 + Math.random()));
  }
}

/**
 * Yıkıcı komutlar için onay: --yes verilmişse geçer; yoksa terminalde SIFIRLA
 * yazılması istenir. Etkileşimsiz ortamda (CI, boru) --yes olmadan durur.
 */
async function confirmDestructive(what: string): Promise<boolean> {
  if (flag("yes")) return true;
  const host = new URL(url!).host;
  if (!process.stdin.isTTY) {
    console.error(`✖ ${host} üzerinde ${what}. Onay için --yes ekleyin.`);
    return false;
  }
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`⚠ ${host} üzerinde ${what}.\n  Devam etmek için SIFIRLA yazın: `);
    return answer.trim() === "SIFIRLA";
  } finally {
    rl.close();
  }
}

async function reset() {
  const del = flag("delete-investors");
  const parts = ["yatırımlar silinecek", del && "yatırımcılar silinecek", flag("wipe-startups") && "girişimler silinecek"].filter(Boolean);
  if (!(await confirmDestructive(parts.join(", ")))) {
    console.log("• Vazgeçildi, hiçbir şey silinmedi.");
    process.exitCode = 1;
    return;
  }
  const { error } = await sb.rpc("reset_event_data", { p_delete_investors: del });
  if (error) throw error;
  console.log(del ? "✔ Yatırımlar ve yatırımcılar silindi." : "✔ Yatırımlar silindi, bütçeler yenilendi.");
  if (flag("wipe-startups")) {
    const { error: e } = await sb.from("startups").delete().not("id", "is", null);
    if (e) throw e;
    console.log("✔ Girişimler silindi.");
  }
}

void (async () => {
  try {
    if (cmd === "reset") await reset();
    else if (cmd === "simulate") await simulate();
    else {
      await ensureStartups();
      const n = opt("investors", 0);
      if (n > 0) await seedInvestments(await createInvestors(n));
    }
  } catch (e) {
    console.error("✖ Hata:", e instanceof Error ? e.message : e);
    process.exit(1);
  }
})();

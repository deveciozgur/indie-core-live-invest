/**
 * Indie Core Live Invest — eşzamanlılık stres testi
 *
 *   npm run stress                       → varsayılan: 500 yatırımcı, 25 çifte-harcama yarışçısı
 *   npm run stress -- --investors 300 --racers 40 --burst 30
 *
 * Gerçek veritabanına, Server Action'ların kullandığı RPC'nin (execute_investment_for_device)
 * AYNISINI, AYNI ANDA çok sayıda HTTP isteğiyle çağırır. Her istek PostgREST'te ayrı bir
 * bağlantı/transaction olduğundan bu gerçek bir eşzamanlılık testidir.
 *
 * Senaryolar
 *   A. Sıcak satır   : N yatırımcı AYNI ANDA AYNI girişime yatırır (startups satırı için yarış)
 *   B. Çifte harcama : her yarışçı, bakiyesinin %60'ı kadar tutarla aynı anda `burst` istek atar.
 *                      Kilit doğruysa yarışçı başına EN FAZLA 1 istek başarılı olabilir.
 *   C. Tutarlılık    : her yatırımcı için  kalan + yatırılan = başlangıç  ve
 *                      yatırılan = Σ yatırımlar; her girişim için  total_raised = Σ yatırımlar.
 *
 * GÜVENLİK: Yalnızca "stress:" önekli test yatırımcıları oluşturur. Veritabanında gerçek
 * yatırımcı varsa çalışmayı reddeder. --force ile geçilebilir, ama yine de onay ister:
 * terminalde SIFIRLA yazın ya da --yes ekleyin (npm run stress -- --force --yes; etkileşimsiz
 * ortamda --yes şarttır). Bitince sahne ayarlarını (kayıt açık/kapalı dahil) geri yükler ve
 * tüm test verisini temizler (reset_event_data).
 */
import { config } from "dotenv";
import { performance } from "node:perf_hooks";
import { createClient } from "@supabase/supabase-js";
import type { Database, EventConfig } from "../src/types/database";

config({ path: ".env.local" });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli (.env.local).");
  process.exit(1);
}
const sb = createClient<Database>(url, key, { auth: { persistSession: false } });

const args = process.argv.slice(2);
const opt = (n: string, d: number) => {
  const i = args.indexOf(`--${n}`);
  const v = i >= 0 ? Number(args[i + 1]) : NaN;
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : d;
};
const N_INVESTORS = opt("investors", 500);
const N_RACERS = opt("racers", 25);
const BURST = opt("burst", 25);
const FORCE = args.includes("--force");
const YES = args.includes("--yes");
const PREFIX = "stress:";

/**
 * Yıkıcı işlem onayı (seed.ts ile aynı kural): --yes verilmişse geçer; yoksa terminalde
 * SIFIRLA yazılması istenir. Etkileşimsiz ortamda (CI, boru) --yes olmadan durur.
 */
async function confirmDestructive(what: string): Promise<boolean> {
  if (YES) return true;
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

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`  ${ok ? "✔" : "✖"} ${msg}`);
  if (!ok) failures++;
};
const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
const fmt = (n: number) => n.toLocaleString("tr-TR");

async function register(count: number, tag: string): Promise<string[]> {
  const fps = Array.from({ length: count }, (_, i) => `${PREFIX}${tag}-${i}-${crypto.randomUUID()}`);
  for (let i = 0; i < fps.length; i += 50) {
    await Promise.all(
      fps.slice(i, i + 50).map(async (fp, j) => {
        const { error } = await sb.rpc("register_or_get_investor", { p_fingerprint: fp, p_nickname: `${tag}-${i + j}` });
        if (error) throw new Error(`register: ${error.message}`);
      }),
    );
  }
  return fps;
}

interface CallResult {
  ok: boolean;
  error?: string;
  ms: number;
  amount: number;
}

async function investOnce(fp: string, startupId: string, amount: number): Promise<CallResult> {
  const t0 = performance.now();
  const { error } = await sb.rpc("execute_investment_for_device", { p_fingerprint: fp, p_startup_id: startupId, p_amount: amount });
  const ms = performance.now() - t0;
  const code = error?.message.match(/[A-Z_]{6,}/)?.[0] ?? error?.message;
  return { ok: !error, error: code, ms, amount };
}

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

async function main() {
  console.log(`\n⚡ Stres testi — ${N_INVESTORS} sıcak-satır yatırımcısı, ${N_RACERS} yarışçı × ${BURST} eşzamanlı istek\n`);

  // Ön kontroller
  const { count: realCount, error: countError } = await sb
    .from("investors")
    .select("id", { count: "exact", head: true })
    .not("device_fingerprint", "like", `${PREFIX}%`);
  if (countError || realCount === null) {
    // Sayım okunamadıysa gerçek yatırımcı olmadığını varsayma: test sonunda her şey silinir.
    console.error(`✖ Gerçek yatırımcı sayısı okunamadı (${countError?.message ?? "sayım boş döndü"}). Veri silinmesin diye durduruldu.`);
    process.exit(1);
  }
  if (realCount > 0) {
    if (!FORCE) {
      console.error(`✖ Veritabanında ${realCount} gerçek yatırımcı var. Test sonunda tüm veriler sıfırlanacağı için durduruldu (--force ile geç).`);
      process.exit(1);
    }
    if (!(await confirmDestructive(`${realCount} gerçek yatırımcı ve tüm yatırımlar silinecek`))) {
      console.log("• Vazgeçildi, hiçbir şey silinmedi.");
      process.exit(1);
    }
  }
  const { data: startups } = await sb.from("startups").select("id, name").order("pitch_order");
  if (!startups || startups.length < 2) throw new Error("En az 2 girişim gerekli (npm run seed).");
  const { data: saved } = await sb.from("event_config").select("*").eq("id", 1).single();
  if (!saved) throw new Error("event_config okunamadı");
  const budget = saved.initial_budget;

  const restore = async (cfg: EventConfig) => {
    await sb.rpc("reset_event_data", { p_delete_investors: true });
    // reset_event_data kaydı yeniden açar; önceki durumu sıfırlamadan SONRA geri yaz.
    await sb
      .from("event_config")
      .update({
        stage_mode: cfg.stage_mode,
        investment_scope: cfg.investment_scope,
        active_startup_id: cfg.active_startup_id,
        registration_open: cfg.registration_open,
      })
      .eq("id", 1);
  };

  try {
    await sb.rpc("reset_event_data", { p_delete_investors: true });
    await sb.from("event_config").update({ stage_mode: "PITCHING", investment_scope: "ALL_STARTUPS" }).eq("id", 1);

    /* ───────────── A. Sıcak satır ───────────── */
    const hot = startups[0]!;
    console.log(`A) ${N_INVESTORS} yatırımcı aynı anda "${hot.name}" girişimine yatırıyor…`);
    const hotFps = await register(N_INVESTORS, "hot");
    const amounts = hotFps.map(() => [50_000, 100_000, 250_000, 500_000][Math.floor(Math.random() * 4)]!);
    const tA = performance.now();
    const resA = await Promise.all(hotFps.map((fp, i) => investOnce(fp, hot.id, amounts[i]!)));
    const wallA = performance.now() - tA;
    const okA = resA.filter((r) => r.ok);
    const errA = resA.filter((r) => !r.ok).reduce<Record<string, number>>((m, r) => ((m[r.error!] = (m[r.error!] ?? 0) + 1), m), {});
    const latA = resA.map((r) => r.ms).sort((a, b) => a - b);
    const { data: hotRow } = await sb.from("startups").select("total_raised").eq("id", hot.id).single();
    const sumA = okA.reduce((s, r) => s + r.amount, 0);
    console.log(
      `   ${okA.length}/${resA.length} başarılı · ${(resA.length / (wallA / 1000)).toFixed(0)} istek/sn · ` +
        `gecikme p50 ${pct(latA, 50).toFixed(0)} ms, p95 ${pct(latA, 95).toFixed(0)} ms, p99 ${pct(latA, 99).toFixed(0)} ms · toplam ${(wallA / 1000).toFixed(1)} sn`,
    );
    if (Object.keys(errA).length) console.log(`   hatalar: ${JSON.stringify(errA)}`);
    check(okA.length === resA.length, "Tüm sıcak-satır yatırımları başarılı (kayıp güncelleme / kilitlenme yok)");
    check(hotRow?.total_raised === sumA, `total_raised = Σ başarılı yatırımlar (${fmt(hotRow?.total_raised ?? -1)} = ${fmt(sumA)})`);

    /* ───────────── B. Çifte harcama yarışı ───────────── */
    const raceAmount = Math.floor(budget * 0.6);
    console.log(`\nB) ${N_RACERS} yarışçı, her biri aynı anda ${BURST} × ${fmt(raceAmount)} $IC (bakiye ${fmt(budget)})…`);
    const racers = await register(N_RACERS, "race");
    const target = startups[1]!;
    const tB = performance.now();
    const resB = await Promise.all(
      racers.map((fp) => Promise.all(Array.from({ length: BURST }, () => investOnce(fp, target.id, raceAmount)))),
    );
    const wallB = performance.now() - tB;
    const perRacer = resB.map((rs) => rs.filter((r) => r.ok).length);
    const errB = resB.flat().filter((r) => !r.ok).reduce<Record<string, number>>((m, r) => ((m[r.error!] = (m[r.error!] ?? 0) + 1), m), {});
    console.log(`   ${resB.flat().length} istek ${(wallB / 1000).toFixed(1)} sn'de · başarılı/yarışçı: ${JSON.stringify(perRacer)}`);
    console.log(`   reddedilenler: ${JSON.stringify(errB)}`);
    check(perRacer.every((n) => n <= 1), "Hiçbir yarışçı bakiyesini aşmadı (yarışçı başına ≤ 1 başarı) — FOR UPDATE çifte harcamayı engelledi");
    check(perRacer.every((n) => n === 1), "Her yarışçının tam 1 isteği başarılı oldu (kilit istekleri kaybetmedi)");

    /* ───────────── C. Tutarlılık ───────────── */
    console.log("\nC) Tutarlılık denetimi…");
    const investors = await fetchAll((f, t) =>
      sb.from("investors").select("id, remaining_budget, total_invested").like("device_fingerprint", `${PREFIX}%`).range(f, t),
    );
    const investments = await fetchAll((f, t) => sb.from("investments").select("investor_id, startup_id, amount").range(f, t));
    const byInvestor = new Map<string, number>();
    const byStartup = new Map<string, number>();
    for (const v of investments) {
      byInvestor.set(v.investor_id, (byInvestor.get(v.investor_id) ?? 0) + v.amount);
      byStartup.set(v.startup_id, (byStartup.get(v.startup_id) ?? 0) + v.amount);
    }
    const negative = investors.filter((i) => i.remaining_budget < 0).length;
    const badSum = investors.filter((i) => i.remaining_budget + i.total_invested !== budget).length;
    const badLedger = investors.filter((i) => i.total_invested !== (byInvestor.get(i.id) ?? 0)).length;
    const { data: allStartups } = await sb.from("startups").select("id, name, total_raised");
    const badStartups = (allStartups ?? []).filter((s) => s.total_raised !== (byStartup.get(s.id) ?? 0));
    check(investors.length === N_INVESTORS + N_RACERS, `${investors.length} test yatırımcısı okundu`);
    check(negative === 0, "Negatif bakiye yok");
    check(badSum === 0, `Her yatırımcı için kalan + yatırılan = ${fmt(budget)} (${badSum} ihlal)`);
    check(badLedger === 0, `Her yatırımcı için total_invested = Σ yatırımları (${badLedger} ihlal)`);
    check(badStartups.length === 0, `Her girişim için total_raised = Σ yatırımlar (${badStartups.map((s) => s.name).join(", ") || "ihlal yok"})`);
  } finally {
    await restore(saved);
    console.log("\n🧹 Test verisi temizlendi, sahne ayarları geri yüklendi.");
  }

  console.log(failures === 0 ? "\n✅ TÜM KONTROLLER GEÇTİ\n" : `\n❌ ${failures} KONTROL BAŞARISIZ\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("✖ Hata:", e instanceof Error ? e.message : e);
  process.exit(1);
});

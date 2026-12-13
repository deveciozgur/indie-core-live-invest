/**
 * Indie Core Live Invest — okuma + yazma yük testi (sağlık denetimi PERF-06)
 *
 *   npm run load                                   → 500 telefon, 60 sn, ~40 yatırım/sn
 *   npm run load -- --phones 300 --duration 30 --invest-rate 20
 *
 * Etkinlik anını taklit eder:
 *   • OKUMA : her "telefon" uygulamadaki gibi ANON anahtarla `event_config`'i ~2,5 sn'de bir
 *             (jitter'lı) yoklar → 500 telefon ≈ 200 istek/sn. Telefonlar Supabase'i doğrudan
 *             yoklar (Vercel üzerinden değil), test de öyle.
 *   • SAHNE : 1 istemci `startups` listesini saniyede bir çeker (sahne/admin gibi).
 *   • YAZMA : aynı anda saniyede ~N yatırım, Server Action'ın kullandığı RPC ile
 *             (execute_investment_for_device + istek kimliği). Vercel katmanı ölçülmez.
 * Sonunda gecikme yüzdelikleri, hata sayıları ve tutarlılık (Σ yatırımlar = toplamlar) yazılır.
 *
 * GÜVENLİK: stress-test ile aynı kural — yalnızca "load:" önekli test yatırımcıları oluşturur,
 * veritabanında gerçek yatırımcı varsa ÇALIŞMAZ (geçiş yok). Bitince sahne ayarlarını geri
 * yükler ve test verisini siler (reset_event_data). CANLI veritabanına yük bindirir:
 * etkinlik sırasında çalıştırmayın.
 */
import { config } from "dotenv";
import { performance } from "node:perf_hooks";
import { createClient } from "@supabase/supabase-js";
import type { Database, EventConfig } from "../src/types/database";

config({ path: ".env.local" });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !serviceKey || !anonKey) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY ve SUPABASE_SERVICE_ROLE_KEY gerekli (.env.local).");
  process.exit(1);
}
const admin = createClient<Database>(url, serviceKey, { auth: { persistSession: false } });
const anon = createClient<Database>(url, anonKey, { auth: { persistSession: false } });

const args = process.argv.slice(2);
const opt = (n: string, d: number) => {
  const i = args.indexOf(`--${n}`);
  const v = i >= 0 ? Number(args[i + 1]) : NaN;
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : d;
};
const PHONES = opt("phones", 500);
const DURATION_S = opt("duration", 60);
const INVEST_RATE = opt("invest-rate", 40);
const POLL_MS = 2500;
const PREFIX = "load:";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
const fmt = (n: number) => Math.round(n).toLocaleString("tr-TR");

class Stat {
  ms: number[] = [];
  errors: Record<string, number> = {};
  add(ms: number, error?: string) {
    this.ms.push(ms);
    if (error) this.errors[error] = (this.errors[error] ?? 0) + 1;
  }
  get failed() {
    return Object.values(this.errors).reduce((a, b) => a + b, 0);
  }
  line(label: string, seconds: number) {
    const s = [...this.ms].sort((a, b) => a - b);
    const err = this.failed ? ` · hatalar ${JSON.stringify(this.errors)}` : "";
    return `${label}: ${fmt(s.length)} istek (${(s.length / seconds).toFixed(0)}/sn) · p50 ${fmt(pct(s, 50))} ms · p95 ${fmt(pct(s, 95))} ms · p99 ${fmt(pct(s, 99))} ms · en uzun ${fmt(s[s.length - 1] ?? 0)} ms${err}`;
  }
}

async function timed(stat: Stat, fn: () => PromiseLike<{ error: { message: string; code?: string } | null }>) {
  const t0 = performance.now();
  try {
    const { error } = await fn();
    stat.add(performance.now() - t0, error ? (error.message.match(/[A-Z_]{6,}/)?.[0] ?? error.code ?? "error") : undefined);
  } catch (e) {
    stat.add(performance.now() - t0, e instanceof Error ? e.name : "throw");
  }
}

async function main() {
  console.log(`\n⚡ Yük testi — ${PHONES} telefon (≈${Math.round(PHONES / (POLL_MS / 1000))} okuma/sn), ${INVEST_RATE} yatırım/sn, ${DURATION_S} sn\n`);

  const { count: realCount, error: countError } = await admin
    .from("investors")
    .select("id", { count: "exact", head: true })
    .not("device_fingerprint", "like", `${PREFIX}%`);
  if (countError || realCount === null) throw new Error(`Gerçek yatırımcı sayısı okunamadı: ${countError?.message ?? "boş"}`);
  if (realCount > 0) {
    console.error(`✖ Veritabanında ${realCount} gerçek yatırımcı var. Test sonunda veriler silineceği için durduruldu.`);
    process.exit(1);
  }
  const { data: startups } = await admin.from("startups").select("id").order("pitch_order");
  if (!startups?.length) throw new Error("Girişim yok (npm run seed).");
  const { data: saved } = await admin.from("event_config").select("*").eq("id", 1).single();
  if (!saved) throw new Error("event_config okunamadı");

  const restore = async (cfg: EventConfig) => {
    await admin.rpc("reset_event_data", { p_delete_investors: true });
    await admin
      .from("event_config")
      .update({
        stage_mode: cfg.stage_mode,
        investment_scope: cfg.investment_scope,
        active_startup_id: cfg.active_startup_id,
        registration_open: cfg.registration_open,
      })
      .eq("id", 1);
  };

  const reads = new Stat();
  const stage = new Stat();
  const writes = new Stat();
  let failures = 0;
  const check = (ok: boolean, msg: string) => {
    console.log(`  ${ok ? "✔" : "✖"} ${msg}`);
    if (!ok) failures++;
  };

  try {
    await admin.rpc("reset_event_data", { p_delete_investors: true });
    await admin.from("event_config").update({ stage_mode: "PITCHING", investment_scope: "ALL_STARTUPS" }).eq("id", 1);

    console.log(`• ${PHONES} test yatırımcısı kaydediliyor…`);
    const fps = Array.from({ length: PHONES }, (_, i) => `${PREFIX}${i}-${crypto.randomUUID()}`);
    for (let i = 0; i < fps.length; i += 50) {
      await Promise.all(
        fps.slice(i, i + 50).map(async (fp, j) => {
          const { error } = await admin.rpc("register_or_get_investor", { p_fingerprint: fp, p_nickname: `load-${i + j}` });
          if (error) throw new Error(`register: ${error.message}`);
        }),
      );
    }

    console.log(`• ${DURATION_S} sn yük uygulanıyor…`);
    const t0 = performance.now();
    const end = t0 + DURATION_S * 1000;
    const pending: Promise<void>[] = [];

    // Telefonlar: her biri kendi döngüsünde, jitter'lı (uygulamadaki gibi ±%20)
    const phone = async () => {
      await sleep(Math.random() * POLL_MS);
      while (performance.now() < end) {
        await timed(reads, () => anon.from("event_config").select("*").eq("id", 1).single());
        await sleep(POLL_MS * (0.8 + Math.random() * 0.4));
      }
    };
    for (let i = 0; i < PHONES; i++) pending.push(phone());

    // Sahne: saniyede bir toplu startups okuması
    pending.push(
      (async () => {
        while (performance.now() < end) {
          await timed(stage, () => anon.from("startups").select("*").order("pitch_order"));
          await sleep(1000);
        }
      })(),
    );

    // Yatırımlar: saniyede INVEST_RATE, rastgele telefon → rastgele girişim (beklemeden ateşlenir)
    const gap = 1000 / INVEST_RATE;
    for (let n = 0; performance.now() < end; n++) {
      const fp = fps[Math.floor(Math.random() * fps.length)]!;
      const sid = startups[Math.floor(Math.random() * startups.length)]!.id;
      pending.push(
        timed(writes, () =>
          admin.rpc("execute_investment_for_device", {
            p_fingerprint: fp,
            p_startup_id: sid,
            p_amount: 10_000,
            p_request_id: crypto.randomUUID(),
          }),
        ),
      );
      const next = t0 + (n + 1) * gap;
      await sleep(Math.max(0, next - performance.now()));
    }
    await Promise.all(pending);
    const seconds = (performance.now() - t0) / 1000;

    console.log("\nSonuçlar");
    console.log("  " + reads.line("Telefon yoklaması (event_config)", seconds));
    console.log("  " + stage.line("Sahne (startups)", seconds));
    console.log("  " + writes.line("Yatırım (RPC)", seconds));

    console.log("\nKontroller");
    // RATE_LIMITED / INSUFFICIENT_FUNDS iş kuralıdır (aynı telefon 100 ms içinde iki kez seçildi) — hata sayılmaz
    const rule = (writes.errors.RATE_LIMITED ?? 0) + (writes.errors.INSUFFICIENT_FUNDS ?? 0);
    check(reads.failed === 0, `okuma hatası yok (${reads.failed})`);
    check(stage.failed === 0, `sahne okuma hatası yok (${stage.failed})`);
    check(writes.failed - rule === 0, `beklenmeyen yatırım hatası yok (${writes.failed - rule}; kural reddi ${rule})`);
    const sortedReads = [...reads.ms].sort((a, b) => a - b);
    check(pct(sortedReads, 95) < POLL_MS, `okuma p95 yoklama aralığının altında (${fmt(pct(sortedReads, 95))} ms < ${POLL_MS} ms)`);

    const { data: sums } = await admin.from("startups").select("total_raised");
    const { data: inv } = await admin.from("investors").select("total_invested, remaining_budget");
    const { count: rows } = await admin.from("investments").select("id", { count: "exact", head: true });
    const raised = (sums ?? []).reduce((a, s) => a + s.total_raised, 0);
    const invested = (inv ?? []).reduce((a, i) => a + i.total_invested, 0);
    const okWrites = writes.ms.length - writes.failed;
    check(raised === invested && raised === okWrites * 10_000, `tutarlılık: girişim toplamı = yatırımcı toplamı = ${fmt(okWrites)} × 10.000 (${fmt(raised)})`);
    check(rows === okWrites, `yatırım satırı sayısı = başarılı istek (${rows})`);
    check((inv ?? []).every((i) => i.remaining_budget + i.total_invested === saved.initial_budget), "her yatırımcıda kalan + yatırılan = başlangıç bütçesi");
  } finally {
    await restore(saved);
    console.log("\n• Test verisi silindi, sahne ayarları geri yüklendi.");
  }

  console.log(failures === 0 ? "\n✔ Yük testi geçti.\n" : `\n✖ ${failures} kontrol başarısız.\n`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error("✖", e instanceof Error ? e.message : e);
  process.exit(1);
});

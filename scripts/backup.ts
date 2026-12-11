/**
 * Veri yedeği: tüm tabloları JSON olarak `backups/<zaman>/` altına indirir.
 *
 *   npm run backup
 *
 * Supabase Free'de indirilebilir yedek / PITR yok; bu betik veritabanı parolası gerektirmeden
 * (.env.local'daki service_role anahtarıyla) VERİYİ yedekler. Şema migration dosyalarındadır.
 * Tam bir pg_dump (fonksiyonlar dahil) için README → Backups.
 *
 * Yalnızca OKUR. Çıktıda takma adlar ve cihaz parmak izleri vardır → `backups/` gitignore'da;
 * dosyaları paylaşmayın. Geri yükleme: aynı şemalı (001–008 uygulanmış) bir projeye tablo
 * sırasıyla (event_config → startups → investors → investments) insert edilir.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY .env.local içinde tanımlı olmalı.");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

const TABLES = ["event_config", "startups", "investors", "investments"] as const;
const PAGE = 1000; // PostgREST en fazla 1000 satır döner → sayfalı oku

async function dumpTable(table: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from(table).select("*").order("id").range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

(async () => {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = join("backups", stamp);
  mkdirSync(dir, { recursive: true });
  const summary: Record<string, number> = {};
  for (const t of TABLES) {
    const rows = await dumpTable(t);
    writeFileSync(join(dir, `${t}.json`), JSON.stringify(rows, null, 2));
    summary[t] = rows.length;
  }
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ created_at: new Date().toISOString(), host: new URL(url).host, rows: summary }, null, 2));
  console.log(`✔ Yedek: ${dir}`, summary);
})().catch((e) => {
  console.error("✖ Yedek alınamadı:", e instanceof Error ? e.message : e);
  process.exit(1);
});

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

/**
 * Veritabanı kural testleri için bellek içi Postgres (PGlite, WASM). Canlı Supabase'e
 * BAĞLANMAZ: `supabase/migrations/` altındaki numaralı dosyaları sırayla boş bir
 * veritabanına yükler. Yeni bir migration eklendiğinde kendiliğinden kapsama girer.
 *
 * Supabase'in hazır getirdiği ve migration'ların varsaydığı şeyler burada taklit edilir:
 * `anon` / `authenticated` / `service_role` rolleri, yeni tablo ve fonksiyonlara verilen
 * varsayılan yetkiler (migration'lardaki revoke satırlarının gerçekten işe yaradığı böyle
 * sınanır) ve boş bir `supabase_realtime` yayını.
 *
 * Tek bağlantı vardır; eşzamanlılık (kilit sırası, çifte harcama) burada SINANMAZ —
 * o iş `npm run stress` betiğindedir.
 */
const MIGRATIONS_DIR = fileURLToPath(new URL("../../supabase/migrations/", import.meta.url));

const SUPABASE_DEFAULTS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

export type Role = "anon" | "service_role";

export interface TestDb {
  /** Sorguyu verilen rolle çalıştırır (varsayılan: uygulamanın kullandığı `service_role`). */
  rows<T = Record<string, unknown>>(sql: string, params?: unknown[], role?: Role): Promise<T[]>;
  /** Tek satır bekleyen sorgular için. */
  one<T = Record<string, unknown>>(sql: string, params?: unknown[], role?: Role): Promise<T>;
  /** Sorgu hata verirse mesajını (RPC hata kodu), vermezse `null` döner. */
  errorOf(sql: string, params?: unknown[], role?: Role): Promise<string | null>;
  close(): Promise<void>;
}

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{3}_.+\.sql$/.test(f))
    .sort();
}

/** Boş bir bellek içi Postgres açar ve tüm migration'ları yükler (uçtan uca testlerin sahte Supabase'i de bunu kullanır). */
export async function openMigratedDb(): Promise<PGlite> {
  const pg = new PGlite();
  await pg.exec(SUPABASE_DEFAULTS);
  for (const file of migrationFiles()) {
    try {
      await pg.exec(readFileSync(MIGRATIONS_DIR + file, "utf8"));
    } catch (e) {
      throw new Error(`${file} yüklenemedi: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return pg;
}

export async function createTestDb(): Promise<TestDb> {
  const pg = await openMigratedDb();

  async function rows<T>(sql: string, params: unknown[] = [], role: Role = "service_role"): Promise<T[]> {
    await pg.exec(`set role ${role}`);
    try {
      return (await pg.query<T>(sql, params)).rows;
    } finally {
      await pg.exec("reset role");
    }
  }

  return {
    rows,
    async one<T>(sql: string, params?: unknown[], role?: Role) {
      const r = await rows<T>(sql, params, role);
      if (r.length !== 1) throw new Error(`Tek satır bekleniyordu, ${r.length} geldi: ${sql}`);
      return r[0];
    },
    async errorOf(sql, params, role) {
      try {
        await rows(sql, params, role);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    close: () => pg.close(),
  };
}

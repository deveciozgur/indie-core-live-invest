import "server-only";

import { scrubError } from "@/lib/error-scrub";
import { getServiceClient } from "@/lib/supabase/admin";

/**
 * Hata kaydı (migration 010) — sunucu tarafı yazıcı.
 *
 * Kurallar:
 *  - ASLA hata fırlatmaz ve çağıranı bekletmez derecede uzun sürmez: kayıt, asıl işin önüne geçmez.
 *  - Metin yazılmadan önce temizlenir (kişisel veri / anahtar / tutar yok) — src/lib/error-scrub.ts.
 *  - Tekrar, üst sınır ve dakika sınırı veritabanındadır (log_error_event); buradaki bellek freni
 *    yalnızca bir hata fırtınasında veritabanına gereksiz istek gitmesini önler.
 *  - Tablo yoksa (migration henüz uygulanmadıysa) ya da veritabanı yanıt vermiyorsa sessizce atlar.
 */

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 40;
let windowStart = 0;
let windowCount = 0;

function allowed(): boolean {
  const now = Date.now();
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    windowCount = 0;
  }
  windowCount += 1;
  return windowCount <= MAX_PER_WINDOW;
}

/** Sürüm kimliği (Vercel'de commit özeti); yerelde boş. */
function buildId(): string {
  return (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);
}

export interface ErrorReport {
  message?: unknown;
  stack?: unknown;
  route?: unknown;
}

export async function logError(source: "client" | "server", report: ErrorReport): Promise<void> {
  try {
    const clean = scrubError(report);
    if (!clean || !allowed()) return;
    const { error } = await getServiceClient().rpc("log_error_event", {
      p_source: source,
      p_route: clean.route,
      p_message: clean.message,
      p_stack: clean.stack,
      p_build: buildId(),
    });
    // Kaydın kendi hatası kayda yazılmaz (döngü olmasın); yalnızca sunucu günlüğüne düşer
    if (error) console.error("[error-log] yazılamadı:", error.code, error.message);
  } catch (e) {
    console.error("[error-log] yazılamadı:", e instanceof Error ? e.message : e);
  }
}

/** Yakalanan bir değeri (Error ya da başka bir şey) kayda uygun hale getirir. */
export function describeError(e: unknown): { message: string; stack?: string } {
  if (e instanceof Error) return { message: `${e.name}: ${e.message}`, stack: e.stack };
  return { message: typeof e === "string" ? e : "Bilinmeyen hata" };
}

export interface ErrorEventRow {
  id: string;
  source: "client" | "server";
  route: string;
  message: string;
  stack: string;
  build: string;
  count: number;
  first_seen: string;
  last_seen: string;
}

/** Admin kartı için son hatalar (en son görülen önce). Yetki kontrolü ÇAĞIRANA aittir. */
export async function fetchRecentErrors(limit = 50): Promise<ErrorEventRow[]> {
  const { data, error } = await getServiceClient()
    .from("error_events")
    .select("id, source, route, message, stack, build, count, first_seen, last_seen")
    .order("last_seen", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as ErrorEventRow[];
}

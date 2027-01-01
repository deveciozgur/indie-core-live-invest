import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { getServiceClient } from "@/lib/supabase/admin";

/**
 * Admin girişi için ortak hatalı deneme sayacı (migration 011) — tüm sunucu örnekleri aynı
 * veritabanı satırını sayar (bellekteki fren örnek başınadır, bkz. admin-session.ts).
 *
 * - Veritabanına IP yazılmaz: IP, ADMIN_SECRET_KEY'den türetilen anahtarla özetlenir.
 * - HER DURUMDA AÇIK KALIR (fail-open): tablo yoksa, veritabanı yanıt vermiyorsa ya da anahtar
 *   tanımlı değilse kilit yok sayılır. Giriş, bu sayacın arızası yüzünden asla engellenmez.
 * - Çağıran (loginAdmin) doğru anahtarı kilit varken de kabul eder; bu modül yalnızca sayar.
 */
const TIMEOUT_MS = 1500;

async function throttleKey(): Promise<string | null> {
  const secret = process.env.ADMIN_SECRET_KEY;
  if (!secret) return null;
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return createHmac("sha256", secret).update(`indie-core/login-throttle/v1|${ip}`).digest("hex");
}

/** Sorguyu kısa bir zaman aşımıyla çalıştırır; hata ya da gecikmede `fallback` döner. */
async function guarded<T>(label: string, fallback: T, fn: (key: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  try {
    const key = await throttleKey();
    if (!key) return fallback;
    const res = await Promise.race([
      fn(key),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS)),
    ]);
    if (!res || res.error) {
      if (res?.error) console.error(`[login-throttle] ${label} başarısız:`, res.error.message);
      return fallback;
    }
    return res.data as T;
  } catch (e) {
    console.error(`[login-throttle] ${label} başarısız:`, e instanceof Error ? e.message : e);
    return fallback;
  }
}

/** Bu istemci için kilit var mı (saymadan). */
export const isLoginLockedShared = () =>
  guarded<boolean>("kilit okuma", false, (key) => getServiceClient().rpc("admin_login_locked", { p_key: key }));

/** Hatalı denemeyi sayar; bu denemeyle birlikte kilitlendiyse `true`. */
export const recordFailedLoginShared = () =>
  guarded<boolean>("sayma", false, (key) => getServiceClient().rpc("admin_login_failed", { p_key: key }));

/** Başarılı girişte sayaç sıfırlanır. */
export const clearFailedLoginsShared = () =>
  guarded<null>("sıfırlama", null, (key) => getServiceClient().rpc("admin_login_clear", { p_key: key }));

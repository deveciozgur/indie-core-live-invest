import "server-only";

import { checkRateLimit } from "@vercel/firewall";
import { headers } from "next/headers";

/**
 * Yeni katılım (joinEvent) için Vercel Firewall hız sınırı — YALNIZCA katılım.
 *
 * Neden sayfa yolu (POST /) değil: tüm Server Action'lar aynı yola POST eder; yol
 * bazlı bir kural yatırımları da keserdi. Bu kontrol yalnızca joinEvent içinden çağrılır.
 *
 * Kural Vercel panelinde (Firewall → Rate limit, koşul "@vercel/firewall" = JOIN_RATE_LIMIT_ID)
 * tanımlanır; anahtar varsayılan olarak istemci IP'sidir. Salondaki herkes tek bir Wi-Fi
 * IP'sinden çıkabileceği için eşik yüksek tutulmalıdır (mekân dışı toplu saldırıyı keser).
 *
 * HER DURUMDA AÇIK KALIR (fail-open): kural tanımlı değilse, yerel geliştirmede, zaman
 * aşımında veya beklenmeyen bir hatada katılım engellenmez — sınır gerçek misafiri asla
 * yanlışlıkla dışarıda bırakmamalı.
 */
export const JOIN_RATE_LIMIT_ID = "join";
/**
 * Admin girişi (loginAdmin) için aynı desen: süreç belleğindeki deneme freni her serverless
 * örneğinde ayrı sayar; bu kural tüm örnekler için ortak sayaçtır. Panelde düşük tutulur
 * (ör. IP başına 10 / 60 sn). Yalnızca loginAdmin çağırır — diğer admin aksiyonları etkilenmez.
 */
export const ADMIN_LOGIN_RATE_LIMIT_ID = "admin-login";
const CHECK_TIMEOUT_MS = 1500;

async function isRateLimited(id: string): Promise<boolean> {
  // Yerelde (next dev) paket kontrolü zaten atlar; uyarı basmasın diye burada kısa devre
  if (process.env.NODE_ENV !== "production") return false;
  try {
    const { rateLimited, error } = await checkRateLimit(id, {
      headers: await headers(),
      timeout: CHECK_TIMEOUT_MS,
    });
    if (error === "not-found") return false;
    return rateLimited;
  } catch (e) {
    console.error(`[rate-limit:${id}] kontrol başarısız, isteğe izin verildi:`, e);
    return false;
  }
}

export const isJoinRateLimited = () => isRateLimited(JOIN_RATE_LIMIT_ID);
export const isAdminLoginRateLimited = () => isRateLimited(ADMIN_LOGIN_RATE_LIMIT_ID);

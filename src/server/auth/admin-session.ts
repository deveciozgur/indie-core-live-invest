import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { readSessionsValidAfter } from "./admin-epoch";

/**
 * Admin oturumu — imzalı, süresi dolan, httpOnly cookie.
 *
 * Token biçimi:  base64url(payload) "." base64url(HMAC-SHA256(sessionKey, payload))
 * payload     :  { v, sid, iat, exp }
 *
 * - sessionKey, ADMIN_SECRET_KEY'den türetilir (giriş anahtarının kendisi imza
 *   anahtarı olarak kullanılmaz). ADMIN_SECRET_KEY değişirse tüm oturumlar düşer.
 * - Sunucu tarafında oturum listesi tutulmaz (serverless uyumlu); süre `exp` ile sınırlıdır.
 * - İptal: event_config.admin_sessions_valid_after'dan önce açılmış (`iat`) oturumlar geçersizdir
 *   ("diğer tüm oturumları kapat", migration 007). Karşılaştırma saniye çözünürlüğündedir.
 */

const SESSION_TTL_SECONDS = 16 * 60 * 60; // 16 saat — prova + etkinlik aynı güne sığsın
const MIN_SECRET_LENGTH = 16;
const IS_PROD = process.env.NODE_ENV === "production";
// __Host- öneki: yalnızca HTTPS, path=/, domain yok → alt alan adlarından ezilemez.
const COOKIE_NAME = IS_PROD ? "__Host-ic_admin" : "ic_admin";

interface SessionPayload {
  v: 1;
  sid: string;
  iat: number;
  exp: number;
}

export class AdminConfigError extends Error {}

function getSecret(): string {
  const secret = process.env.ADMIN_SECRET_KEY;
  if (!secret) throw new AdminConfigError("ADMIN_SECRET_KEY tanımlı değil.");
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new AdminConfigError(`ADMIN_SECRET_KEY en az ${MIN_SECRET_LENGTH} karakter olmalı.`);
  }
  // .env.example'daki yer tutucu canlıya kopyalanmışsa paneli açma
  if (IS_PROD && /change-me/i.test(secret)) {
    throw new AdminConfigError("ADMIN_SECRET_KEY hâlâ örnek değerde; güçlü rastgele bir anahtar tanımlayın.");
  }
  return secret;
}

function sessionKey(): Buffer {
  return createHmac("sha256", getSecret()).update("indie-core/admin-session/v1").digest();
}

function sign(data: string): string {
  return createHmac("sha256", sessionKey()).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Girilen anahtarı sabit zamanlı karşılaştırır (uzunluk sızdırmamak için önce hash'lenir). */
export function isValidAdminSecret(input: string): boolean {
  const secret = getSecret();
  const h = (s: string) => createHmac("sha256", "indie-core/admin-compare").update(s).digest();
  return timingSafeEqual(h(input), h(secret));
}

function encode(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(token: string): SessionPayload | null {
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  if (!safeEqual(sig, sign(body))) return null;

  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<SessionPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (p.v !== 1 || typeof p.sid !== "string" || typeof p.iat !== "number" || typeof p.exp !== "number") return null;
    if (p.exp <= now || p.iat > now + 60) return null;
    return p as SessionPayload;
  } catch {
    return null;
  }
}

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: IS_PROD,
  sameSite: "strict",
  path: "/",
} as const;

export async function createAdminSession(): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const token = encode({ v: 1, sid: randomBytes(12).toString("base64url"), iat: now, exp: now + SESSION_TTL_SECONDS });
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge: SESSION_TTL_SECONDS });
}

/**
 * Çıkış: jar.delete() Secure eklemez; tarayıcılar __Host- çerezini Secure
 * olmadan set eden yanıtı yok sayar. Bu yüzden aynı seçeneklerle maxAge:0 yazılır.
 */
export async function destroyAdminSession(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, "", { ...COOKIE_OPTIONS, maxAge: 0 });
}

/**
 * Data Access Layer: geçerli bir admin oturumu var mı?
 * React `cache` ile aynı istek içinde tekrar tekrar doğrulanmaz.
 * Yapılandırma hatasında (anahtar yok/kısa) false döner — admin girişi kapalı kalır.
 */
export const verifyAdminSession = cache(async (): Promise<boolean> => {
  try {
    const token = (await cookies()).get(COOKIE_NAME)?.value;
    const payload = token ? decode(token) : null;
    if (!payload) return false;
    const validAfter = await readSessionsValidAfter();
    return validAfter === null || payload.iat >= Math.floor(validAfter / 1000);
  } catch (e) {
    if (e instanceof AdminConfigError) console.error("[admin]", e.message);
    return false;
  }
});

/* ───────────────────────── Giriş denemesi freni ─────────────────────────
 * Kaba kuvvete karşı IP başına 5 deneme / 10 dakika.
 * Not: Bellekte tutulur → serverless'ta her sunucu örneği kendi sayacını tutar.
 * Gerçek koruma uzun, rastgele ADMIN_SECRET_KEY'dir; bu fren ek bir katmandır.
 */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const attempts = new Map<string, { count: number; resetAt: number }>();

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function isLoginLocked(): Promise<boolean> {
  const rec = attempts.get(await clientIp());
  return !!rec && rec.resetAt > Date.now() && rec.count >= MAX_ATTEMPTS;
}

export async function recordFailedLogin(): Promise<void> {
  const ip = await clientIp();
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || rec.resetAt <= now) attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  else rec.count++;

  // Bellek sızıntısını önle: süresi dolan kayıtları temizle
  if (attempts.size > 1_000) {
    for (const [key, value] of attempts) if (value.resetAt <= now) attempts.delete(key);
  }
}

export async function clearFailedLogins(): Promise<void> {
  attempts.delete(await clientIp());
}

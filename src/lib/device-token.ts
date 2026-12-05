"use client";

import { DEVICE_TOKEN_STORAGE_KEY } from "@/lib/constants";
import { uuid } from "@/lib/uuid";

/**
 * Cihaz anahtarı — yatırımcının "parolası". `uuid()` ile üretilir (randomUUID yoksa getRandomValues);
 * sunucuda yalnızca SHA-256 özeti tutulur.
 *
 * Saklama: localStorage + aynı değerin 30 günlük cookie yedeği. Kullanıcı yalnızca
 * birini temizlerse kimliği (ve bakiyesi) kaybolmaz. İkisi de kullanılamıyorsa
 * (bazı gizli sekmeler) bellekte tutulur ve `persistent: false` döner → arayüz uyarır.
 *
 * Not: Kayıtsız sistemin doğası gereği, tüm site verisini silen ya da yeni gizli
 * sekme açan biri yeni bir yatırımcı olarak katılabilir. Salonda herkes aynı NAT/IP
 * arkasında olduğundan IP bazlı sınır uygulanamaz; bu bilinçli kabul edilmiş bir risktir.
 */

let memoryToken: string | null = null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

function readCookie(): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${DEVICE_TOKEN_STORAGE_KEY}=([^;]+)`));
  const v = m?.[1] ? decodeURIComponent(m[1]) : null;
  return v && UUID_RE.test(v) ? v : null;
}

function writeCookie(token: string) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${DEVICE_TOKEN_STORAGE_KEY}=${token}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
}

export function getDeviceToken(): { token: string; persistent: boolean } {
  let stored: string | null = null;
  try {
    const v = window.localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
    stored = v && UUID_RE.test(v) ? v : null;
  } catch {
    /* localStorage erişilemiyor */
  }
  const cookie = (() => {
    try {
      return readCookie();
    } catch {
      return null;
    }
  })();

  const token = stored ?? cookie ?? memoryToken ?? uuid();
  let persistent = false;
  try {
    window.localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, token);
    persistent = window.localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY) === token;
  } catch {
    /* gizli sekme / kota */
  }
  try {
    writeCookie(token);
    persistent ||= readCookie() === token;
  } catch {
    /* cookie engelli */
  }
  if (!persistent) memoryToken = token;
  return { token, persistent };
}

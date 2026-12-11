"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";

/**
 * Sürüm kayması (deploy skew) kurtarması.
 *
 * Her deploy Server Action kimliklerini değiştirir. Açık sayfada eski kodu tutan bir telefon
 * yeni sunucuya eski kimlikle istek atarsa Next.js `UnrecognizedActionError` fırlatır ve o
 * telefonda hiçbir aksiyon (yatırım, katılım, oturum) çalışmaz. Vercel Hobby'de Skew
 * Protection yok; bu yüzden hata görülünce sayfa yeniden yüklenir ve güncel koda geçilir.
 *
 * Döngü koruması: aynı sekmede RELOAD_GUARD_MS içinde ikinci kez yenilemez; sessionStorage
 * yoksa hiç yenilemez (yenileme sorunu çözmezse kullanıcı normal hata mesajını görür).
 */
const STORAGE_KEY = "ic_skew_reload_at";
const RELOAD_GUARD_MS = 60_000;

/** Hata sürüm kaymasıysa sayfayı yeniler ve `true` döner; değilse `false`. */
export function reloadIfStaleDeploy(error: unknown): boolean {
  if (!unstable_isUnrecognizedActionError(error)) return false;
  try {
    const last = Number(sessionStorage.getItem(STORAGE_KEY) ?? 0);
    if (Date.now() - last < RELOAD_GUARD_MS) return false;
    sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    // sessionStorage kullanılamıyor (eski iOS gizli mod vb.) → döngü korumasız yenileme yapma
    return false;
  }
  window.location.reload();
  return true;
}

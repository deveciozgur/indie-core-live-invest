"use server";

import type { ActionResult } from "@/lib/action-result";
import {
  clearFailedLogins,
  createAdminSession,
  destroyAdminSession,
  isLoginLocked,
  isValidAdminSecret,
  recordFailedLogin,
} from "@/server/auth/admin-session";
import { revokeSessionsBefore } from "@/server/auth/admin-epoch";
import { clearFailedLoginsShared, isLoginLockedShared, recordFailedLoginShared } from "@/server/auth/login-throttle";
import { isAdminLoginRateLimited } from "@/server/join-rate-limit";
import { ActionError, run, runAdmin } from "./_runner";

const FAILED_LOGIN_DELAY_MS = 600;

/**
 * `useActionState` ile kullanılır: <form action={loginAdmin}>.
 * Başarılı girişte cookie set edilir; Next.js mevcut sayfayı aynı yanıtta yeniden çizer.
 *
 * Hız sınırı (üç katman: Vercel Firewall kuralı varsa o, örnek başına bellek freni, ve tüm
 * örnekler için ortak veritabanı sayacı — migration 011) yalnızca HATALI denemeleri reddeder.
 * Anahtar her istekte sabit zamanlı karşılaştırılır ve DOĞRU anahtar kilit varken de kabul
 * edilir: salondaki herkes tek IP'den çıkarken birinin hatalı denemeleri yönetmeni dışarıda
 * bırakmamalı. Kaba kuvvete karşı asıl koruma uzun, rastgele ADMIN_SECRET_KEY'dir; sayaçlar
 * deneme hacmini ve maliyetini sınırlar.
 */
export async function loginAdmin(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return run(async () => {
    const secret = formData.get("secret");
    const valid = typeof secret === "string" && secret.length > 0 && secret.length <= 512 && isValidAdminSecret(secret);

    if (valid) {
      await Promise.all([clearFailedLogins(), clearFailedLoginsShared()]);
      await createAdminSession();
      return null;
    }

    // Hatalı deneme: önce mevcut kilit durumu okunur, sonra bu deneme sayılır
    const [limited, lockedHere, lockedShared] = await Promise.all([isAdminLoginRateLimited(), isLoginLocked(), isLoginLockedShared()]);
    await Promise.all([recordFailedLogin(), recordFailedLoginShared()]);
    // Sabit gecikme: otomatik denemeleri yavaşlatır, zamanlama farkı bırakmaz.
    await new Promise((r) => setTimeout(r, FAILED_LOGIN_DELAY_MS));
    throw new ActionError(limited || lockedHere || lockedShared ? "LOGIN_LOCKED" : "INVALID_CREDENTIALS");
  });
}

export async function logoutAdmin(): Promise<ActionResult> {
  return run(async () => {
    await destroyAdminSession();
    return null;
  });
}

/**
 * "Diğer tüm admin oturumlarını kapat": bu andan önce açılmış oturumlar geçersizleşir
 * (ör. anahtar paylaşılan bir cihaz kayboldu). Bu cihaz için hemen yeni oturum açılır.
 * Not: anahtar sızdıysa bu yetmez — ADMIN_SECRET_KEY'i Vercel'de değiştirip yeniden deploy edin.
 */
export async function revokeOtherAdminSessions(): Promise<ActionResult> {
  return runAdmin(async () => {
    const now = new Date();
    await revokeSessionsBefore(now);
    await createAdminSession();
    return null;
  });
}


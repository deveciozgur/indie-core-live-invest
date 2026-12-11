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
import { isAdminLoginRateLimited } from "@/server/join-rate-limit";
import { ActionError, run, runAdmin } from "./_runner";

const FAILED_LOGIN_DELAY_MS = 600;

/**
 * `useActionState` ile kullanılır: <form action={loginAdmin}>.
 * Başarılı girişte cookie set edilir; Next.js mevcut sayfayı aynı yanıtta yeniden çizer.
 */
export async function loginAdmin(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return run(async () => {
    // Ortak (tüm sunucu örnekleri) Vercel Firewall sayacı + örnek başına bellek freni
    if ((await isAdminLoginRateLimited()) || (await isLoginLocked())) throw new ActionError("LOGIN_LOCKED");

    const secret = formData.get("secret");
    if (typeof secret !== "string" || secret.length === 0 || secret.length > 512 || !isValidAdminSecret(secret)) {
      await recordFailedLogin();
      // Sabit gecikme: otomatik denemeleri yavaşlatır, zamanlama farkı bırakmaz.
      await new Promise((r) => setTimeout(r, FAILED_LOGIN_DELAY_MS));
      throw new ActionError("INVALID_CREDENTIALS");
    }

    await clearFailedLogins();
    await createAdminSession();
    return null;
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


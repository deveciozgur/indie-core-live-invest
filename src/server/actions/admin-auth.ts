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
import { ActionError, run } from "./_runner";

const FAILED_LOGIN_DELAY_MS = 600;

/**
 * `useActionState` ile kullanılır: <form action={loginAdmin}>.
 * Başarılı girişte cookie set edilir; Next.js mevcut sayfayı aynı yanıtta yeniden çizer.
 */
export async function loginAdmin(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return run(async () => {
    if (await isLoginLocked()) throw new ActionError("LOGIN_LOCKED");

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

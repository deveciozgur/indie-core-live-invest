import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import type { ActionErrorCode, ActionResult } from "@/lib/action-result";
import { toRpcErrorCode } from "@/lib/supabase/admin";
import { AdminConfigError, verifyAdminSession } from "@/server/auth/admin-session";
import { describeError, logError } from "@/server/error-log";
import { fieldErrors } from "@/server/validation";

/** Action içinden bilinçli olarak fırlatılan, istemciye kodu iletilecek hata. */
export class ActionError extends Error {
  constructor(
    public readonly code: ActionErrorCode,
    public readonly fields?: Record<string, string>,
    /** Yalnızca sunucu günlüğü / hata kaydı için ayrıntı; istemciye GİTMEZ. */
    public readonly detail?: string,
  ) {
    super(code);
  }
}

/**
 * Supabase yanıtındaki hatayı ActionError'a çevirir; başarıda `data`yı döner.
 * Dönüş tipi yanıtın BAŞARI dalından alınır: `.single()` → satır, `.maybeSingle()` → satır | null.
 */
export function unwrap<R extends { data: unknown; error: PostgrestError | null }>(
  res: R,
): Extract<R, { error: null }>["data"] {
  if (res.error) {
    const code = toRpcErrorCode(res.error);
    if (code === "UNKNOWN") {
      console.error("[supabase]", res.error.code, res.error.message);
      throw new ActionError(code, undefined, `Supabase ${res.error.code}: ${res.error.message}`);
    }
    throw new ActionError(code);
  }
  return res.data as Extract<R, { error: null }>["data"];
}

function toResult(e: unknown): ActionResult<never> {
  if (e instanceof ActionError) return { ok: false, error: e.code, fieldErrors: e.fields };
  if (e instanceof z.ZodError) return { ok: false, error: "VALIDATION_FAILED", fieldErrors: fieldErrors(e) };
  if (e instanceof AdminConfigError) {
    console.error("[admin]", e.message);
    return { ok: false, error: "ADMIN_NOT_CONFIGURED" };
  }
  console.error("[action] beklenmeyen hata:", e);
  return { ok: false, error: "UNKNOWN" };
}

/** Her action'ı saran ortak çalıştırıcı — hiçbir hata istemciye ham haliyle sızmaz. */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    const result = toResult(e);
    if (!result.ok && result.error === "UNKNOWN") await recordUnexpected(e);
    return result;
  }
}

/**
 * Beklenmeyen hatayı hata kaydına yazar (migration 010). Yanıtı en fazla ~1,5 sn geciktirir ve
 * asla hata fırlatmaz; beklenen hatalar (kural ihlalleri, doğrulama) kayda YAZILMAZ.
 */
async function recordUnexpected(e: unknown): Promise<void> {
  const report = e instanceof ActionError ? { message: e.detail ?? "ActionError: UNKNOWN" } : describeError(e);
  await Promise.race([
    logError("server", { ...report, route: "/action" }),
    new Promise<void>((resolve) => setTimeout(resolve, 1500)),
  ]);
}

/** Admin oturumu doğrulanmadan gövde ÇALIŞMAZ. Her admin action'ı bunu kullanmalıdır. */
export async function runAdmin<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  return run(async () => {
    if (!(await verifyAdminSession())) throw new ActionError("UNAUTHORIZED");
    return fn();
  });
}

"use client";

import { toast } from "sonner";
import { errorMessage, type ActionResult } from "@/lib/action-result";
import { reloadIfStaleDeploy } from "@/lib/deploy-skew";

/**
 * Bir Server Action'ı çağırır; hata olursa Türkçe toast gösterir.
 * Başarıda veriyi, hatada `undefined` döner — çağıran sadece başarı yolunu yazar.
 */
export async function runAction<T>(
  action: () => Promise<ActionResult<T>>,
  opts: { success?: string; onError?: (r: Extract<ActionResult<T>, { ok: false }>) => void } = {},
): Promise<T | undefined> {
  let result: ActionResult<T>;
  try {
    result = await action();
  } catch (e) {
    // Yeni deploy sonrası eski kod → sayfa yenilenir
    if (reloadIfStaleDeploy(e)) return undefined;
    // Ağ kopması vb. — Server Action yanıtı hiç gelmedi
    toast.error("Sunucuya ulaşılamadı. Lütfen internet bağlantınızı kontrol edin.");
    return undefined;
  }

  if (result.ok) {
    if (opts.success) toast.success(opts.success);
    return result.data;
  }

  opts.onError?.(result);
  toast.error(errorMessage(result.error));
  if (result.error === "UNAUTHORIZED") {
    // Oturum süresi doldu → giriş ekranına dön
    window.location.reload();
  }
  return undefined;
}

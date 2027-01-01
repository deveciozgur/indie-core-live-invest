import { unstable_isUnrecognizedActionError } from "next/navigation";
import { scrubError } from "@/lib/error-scrub";

/**
 * Tarayıcıdaki bir hatayı hata kaydına bildirir (POST /api/errors, migration 010).
 *
 * - Metin cihazdan çıkmadan temizlenir (kişisel veri / anahtar / tutar yok).
 * - Sayfa yüklemesi başına en çok MAX_REPORTS bildirim; aynı hata bir kez gönderilir.
 *   500 telefonda aynı anda oluşan bir hata en fazla 500 × MAX_REPORTS istek üretir.
 * - ASLA hata fırlatmaz: bildirim, sayfanın kendi hata kurtarmasını engellememeli.
 */
const MAX_REPORTS = 3;
const sent = new Set<string>();

// Uygulamadan kaynaklanmayan ya da zaten ele alınan gürültü
const IGNORED = [/^Script error\.?$/i, /ResizeObserver loop/i, /Load failed|Failed to fetch|NetworkError/i, /AbortError/i];

export function reportError(error: unknown): void {
  try {
    if (typeof window === "undefined") return;
    // Sürüm kayması: reloadIfStaleDeploy sayfayı yeniliyor, hata değil
    if (unstable_isUnrecognizedActionError(error)) return;

    const message = error instanceof Error ? `${error.name}: ${error.message}` : typeof error === "string" ? error : "";
    if (!message || IGNORED.some((re) => re.test(message))) return;

    const clean = scrubError({
      message,
      stack: error instanceof Error ? error.stack : undefined,
      route: window.location.pathname,
    });
    if (!clean) return;

    const key = `${clean.message}|${clean.stack.slice(0, 200)}`;
    if (sent.has(key) || sent.size >= MAX_REPORTS) return;
    sent.add(key);

    const body = JSON.stringify(clean);
    const queued = typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/errors", body);
    if (!queued) void fetch("/api/errors", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    /* bildirim başarısız — yok say */
  }
}

/** Yalnızca testler için: sayfa başına sınırı sıfırlar. */
export function resetReportedErrors(): void {
  sent.clear();
}

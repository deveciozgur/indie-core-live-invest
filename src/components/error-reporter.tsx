"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/**
 * Hata sınırlarına ulaşmayan tarayıcı hatalarını (olay işleyicileri, zamanlayıcılar, yakalanmamış
 * promise'ler) hata kaydına bildirir. Hiçbir şey çizmez; kök layout'ta bir kez bulunur.
 * Sayfa etkileşime hazır olmadan (hydration öncesi) oluşan hatalar yakalanmaz.
 */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => reportError(event.error ?? event.message);
    const onRejection = (event: PromiseRejectionEvent) => reportError(event.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    // Dinleyicilerin bağlandığını gösterir (tarayıcı testleri hatayı bundan sonra üretir)
    document.documentElement.dataset.errorReporter = "on";
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}

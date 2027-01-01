"use client";

import { useEffect, useRef } from "react";
import {
  AUTO_RELOAD_ENABLED,
  BUILD_ID,
  canReloadNow,
  claimReload,
  FETCH_TIMEOUT_MS,
  isDifferentBuild,
  TIMINGS,
} from "@/lib/version-check";

interface Options {
  /** Ekrana özel "şu an yenilenebilir" koşulu; her denetimde yeniden okunur. */
  screenAllows: () => boolean;
  /** false: asla kendiliğinden yenilenmez, yalnızca `onStale` çağrılır (admin). */
  autoReload?: boolean;
  /** Yeni sürüm doğrulandığında bir kez çağrılır. */
  onStale?: () => void;
}

/**
 * Açık sayfanın sürümünü sunucununkiyle karşılaştırır; yeni bir dağıtım varsa güvenli bir anda
 * sayfayı yeniler. Kurallar ve gerekçeler: src/lib/version-check.ts.
 *
 * Yük: telefon başına ~4–6 dakikada bir küçük istek (veritabanına gitmez) ve sekme öne
 * gelince en çok 30 sn'de bir. Sürüm kimliği boşsa (yerel geliştirme) hiçbir şey yapmaz.
 */
export function useVersionCheck({ screenAllows, autoReload = true, onStale }: Options): void {
  // En güncel geri çağrılar (effect yeniden kurulmasın)
  const allowsRef = useRef(screenAllows);
  const onStaleRef = useRef(onStale);
  useEffect(() => {
    allowsRef.current = screenAllows;
    onStaleRef.current = onStale;
  }, [screenAllows, onStale]);

  useEffect(() => {
    if (!BUILD_ID) return;

    let disposed = false;
    let stale = false;
    let firstMismatchAt = 0;
    let lastCheckAt = 0;
    let lastActivityAt = Date.now();
    let reloadAt = 0; // 0: henüz planlanmadı
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!disposed) fn();
      }, ms);
      timers.add(id);
    };

    const onActivity = () => {
      lastActivityAt = Date.now();
      reloadAt = 0; // kullanıcı geri döndü: planlanan yenilemeyi iptal et, yeniden sakinleşmeyi bekle
    };

    const typing = () => {
      const el = document.activeElement;
      return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable);
    };

    const waitForSafeMoment = () => {
      if (disposed) return;
      const now = Date.now();
      const safe = canReloadNow({
        screenAllows: allowsRef.current(),
        visible: document.visibilityState === "visible",
        typing: typing(),
        idleForMs: now - lastActivityAt,
      });
      if (!safe) reloadAt = 0;
      else if (reloadAt === 0) reloadAt = now + Math.random() * TIMINGS.spreadMs;
      else if (now >= reloadAt) {
        let storage: Storage | null = null;
        try {
          storage = window.sessionStorage;
        } catch {
          storage = null;
        }
        // İzin yoksa (yakın zamanda yenilendi / sınır doldu) bu sekmede bir daha denenmez
        if (claimReload(storage, now)) window.location.reload();
        return;
      }
      schedule(waitForSafeMoment, TIMINGS.tickMs);
    };

    const check = async () => {
      if (disposed || stale || document.visibilityState !== "visible") return;
      lastCheckAt = Date.now();
      try {
        const res = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
        if (!res.ok) return;
        const body = (await res.json()) as { build?: unknown };
        if (disposed) return;
        if (!isDifferentBuild(BUILD_ID, body.build)) {
          firstMismatchAt = 0;
          return;
        }
        // Tek yanıta güvenme: aralıklı ikinci bir denetim de farklı sürüm göstermeli
        const now = Date.now();
        if (firstMismatchAt === 0) {
          firstMismatchAt = now;
          schedule(() => void check(), TIMINGS.confirmGapMs);
          return;
        }
        if (now - firstMismatchAt < TIMINGS.confirmGapMs) return;
        stale = true;
        onStaleRef.current?.();
        if (autoReload && AUTO_RELOAD_ENABLED) waitForSafeMoment();
      } catch {
        /* ağ hatası / zaman aşımı — sonraki turda yeniden denenir */
      }
    };

    const loop = () => {
      void check();
      if (!stale) schedule(loop, TIMINGS.intervalMs + Math.random() * TIMINGS.intervalJitterMs);
    };
    schedule(loop, TIMINGS.firstCheckMinMs + Math.random() * TIMINGS.firstCheckSpreadMs);

    const onResume = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastCheckAt < TIMINGS.resumeMinGapMs) return;
      void check();
    };

    const activityEvents = ["pointerdown", "keydown", "touchstart", "input"] as const;
    for (const name of activityEvents) window.addEventListener(name, onActivity, { passive: true });
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onResume);
    window.addEventListener("online", onResume);

    return () => {
      disposed = true;
      timers.forEach(clearTimeout);
      for (const name of activityEvents) window.removeEventListener(name, onActivity);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onResume);
      window.removeEventListener("online", onResume);
    };
  }, [autoReload]);
}
